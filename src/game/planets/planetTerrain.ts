/**
 * Fundação procedural determinística inspirada na PR #108 (`planetTerrain.ts`).
 * Amostragem coerente 3D para Planeta 001 e planetas de biomas variados sem alocar
 * toda a geometria em memória durante geração estelar.
 */

export type PlanetSurfaceBiome =
  | 'ocean'
  | 'highland'
  | 'polar'
  | 'tundra'
  | 'lush'
  | 'arid'
  | 'temperate';

export interface PlanetDirection {
  x: number;
  y: number;
  z: number;
}

export interface PlanetSurfaceSample {
  elevation: number;
  moisture: number;
  temperature: number;
  biome: PlanetSurfaceBiome;
}

function hashCoords(seed: number, ix: number, iy: number, iz: number): number {
  let h = (seed ^ Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(iz, 2147483647)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function valueNoise3D(seed: number, x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const fz = smooth(z - iz);

  const n000 = hashCoords(seed, ix, iy, iz);
  const n100 = hashCoords(seed, ix + 1, iy, iz);
  const n010 = hashCoords(seed, ix, iy + 1, iz);
  const n110 = hashCoords(seed, ix + 1, iy + 1, iz);
  const n001 = hashCoords(seed, ix, iy, iz + 1);
  const n101 = hashCoords(seed, ix + 1, iy, iz + 1);
  const n011 = hashCoords(seed, ix, iy + 1, iz + 1);
  const n111 = hashCoords(seed, ix + 1, iy + 1, iz + 1);

  return lerp(
    lerp(lerp(n000, n100, fx), lerp(n010, n110, fx), fy),
    lerp(lerp(n001, n101, fx), lerp(n011, n111, fx), fy),
    fz,
  );
}

export function sampleLocalTerrainHeight(
  seed: number,
  x: number,
  z: number,
  reliefAmplitude: number,
  flatRadius = 15,
): number {
  const dist = Math.hypot(x, z);
  if (dist < flatRadius) return 0;
  const blend = Math.min(1, (dist - flatRadius) / 14);
  const n1 = valueNoise3D(seed ^ 0x9e3779b9, x * 0.042, 0.5, z * 0.042) * 2 - 1;
  const n2 = valueNoise3D(seed ^ 0x85ebca6b, x * 0.11, 1.3, z * 0.11) * 2 - 1;
  const crater = Math.sin(dist * 0.09) * 0.4;
  return (n1 * 0.72 + n2 * 0.28 + crater * 0.35) * reliefAmplitude * blend;
}

export function samplePlanetSurface(
  seedNum: number,
  direction: PlanetDirection,
  waterLevel = -0.1,
): PlanetSurfaceSample {
  const len = Math.hypot(direction.x, direction.y, direction.z) || 1;
  const ux = direction.x / len;
  const uy = direction.y / len;
  const uz = direction.z / len;

  const continent = valueNoise3D(seedNum ^ 0x9e3779b9, ux * 2.15, uy * 2.15, uz * 2.15);
  const regional = valueNoise3D(seedNum ^ 0x85ebca6b, ux * 5.4, uy * 5.4, uz * 5.4);
  const ridges = 1 - Math.abs(valueNoise3D(seedNum ^ 0x27d4eb2f, ux * 8.1, uy * 8.1, uz * 8.1) * 2 - 1);
  const elevation = (continent * 0.55 + regional * 0.3 + ridges * 0.15) * 2 - 1;

  const moisture = valueNoise3D(seedNum ^ 0x517cc1b7, ux * 3.4, uy * 3.4, uz * 3.4);
  const temperature = Math.max(0, Math.min(1, 1 - Math.abs(uy) * 0.85));

  let biome: PlanetSurfaceBiome = 'temperate';
  if (elevation < waterLevel) biome = 'ocean';
  else if (elevation > 0.58) biome = 'highland';
  else if (temperature < 0.16) biome = 'polar';
  else if (temperature < 0.32) biome = 'tundra';
  else if (moisture > 0.62 && temperature > 0.3) biome = 'lush';
  else if (moisture < 0.28 && temperature > 0.48) biome = 'arid';

  return { elevation, moisture, temperature, biome };
}
