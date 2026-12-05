/**
 * Fundação procedural determinística inspirada na PR #108 (`planetTerrain.ts`).
 * Amostragem coerente infinita/em grade para Planeta 001 e planetas de biomas variados
 * (crateras distribuídas por célula, dunas eólicas, calotas glaciais, cânions e bacias oceânicas)
 * sem alocar geometria inteira na memória durante geração estelar.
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

const CRATER_CELL_SIZE = 44;

/**
 * Amostra altura geológica determinística e contínua em escala infinita:
 * - Zona segura plana perto do pouso (dist < 14m)
 * - Crateras em células espaciais 3x3 sem limite radial
 * - Dunas eólicas em mundos áridos com atmosfera
 * - Platôs glaciais em mundos criogênicos
 * - Bacias oceânicas e cânions tectônicos contínuos
 */
export function sampleGeologyAwareTerrainHeight(
  seed: number,
  x: number,
  z: number,
  options?: {
    reliefAmplitude?: number;
    tectonicIndex?: number;
    craterDensity?: number;
    volcanismIndex?: number;
    oceanCoveragePct?: number;
    iceCoveragePct?: number;
    hasWaterPlane?: boolean;
    hasWindDunes?: boolean;
  },
): number {
  const dist = Math.hypot(x, z);
  if (dist < 14) return 0;
  const blend = Math.min(1, (dist - 14) / 14);

  const tectonic = options?.tectonicIndex ?? 0.45;
  const craters = options?.craterDensity ?? 0.3;
  const volcanism = options?.volcanismIndex ?? 0.25;
  const icePct = options?.iceCoveragePct ?? 0;
  const amp = (options?.reliefAmplitude ?? 1.85) * (0.75 + tectonic * 0.95);

  const baseNoise = valueNoise3D(seed ^ 0x9e3779b9, x * 0.032, 0.4, z * 0.032) * 2 - 1;
  const detailNoise = valueNoise3D(seed ^ 0x85ebca6b, x * 0.095, 2.1, z * 0.095) * 2 - 1;
  const ridgeRaw = 1 - Math.abs(valueNoise3D(seed ^ 0x27d4eb2f, x * 0.058, 1.1, z * 0.058) * 2 - 1);
  const ridge = (ridgeRaw - 0.5) * 2 * tectonic * 1.15;

  // Crateras distribuídas infinitamente por células espaciais (vizinhança 3x3 evita corte de borda)
  let craterDelta = 0;
  if (craters > 0.14) {
    const gx = Math.floor(x / CRATER_CELL_SIZE);
    const gz = Math.floor(z / CRATER_CELL_SIZE);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cellX = gx + dx;
        const cellZ = gz + dz;
        const chance = hashCoords(seed ^ 0x45d9f3b, cellX, 0, cellZ);
        if (chance > Math.min(0.88, 0.24 + craters * 0.68)) continue;
        const cx = (cellX + 0.2 + hashCoords(seed ^ 0x45d9f3b, cellX, 1, cellZ) * 0.6) * CRATER_CELL_SIZE;
        const cz = (cellZ + 0.2 + hashCoords(seed ^ 0x45d9f3b, cellX, 2, cellZ) * 0.6) * CRATER_CELL_SIZE;
        if (Math.hypot(cx, cz) < 22) continue;
        const cr = 5.5 + hashCoords(seed ^ 0x45d9f3b, cellX, 3, cellZ) * 8.5;
        const d = Math.hypot(x - cx, z - cz) / cr;
        if (d < 1.38) {
          const bowl = d < 1 ? -(1 - d * d) * 1.75 : 0;
          const rim = Math.exp(-Math.pow((d - 1.0) * 5.2, 2)) * 0.92;
          craterDelta += (bowl + rim) * craters;
        }
      }
    }
  }

  // Cânions escavados ao longo de falhas tectônicas contínuas
  let canyonDelta = 0;
  if (tectonic > 0.32 && dist > 20) {
    const canyonBand = Math.abs(valueNoise3D(seed ^ 0x165667b1, x * 0.022, 0.2, z * 0.022) * 2 - 1);
    if (canyonBand < 0.14) {
      const t = 1 - canyonBand / 0.14;
      canyonDelta = -t * t * (1.45 + tectonic * 1.65);
    }
  }

  // Dunas eólicas em desertos secos com atmosfera
  let duneDelta = 0;
  if (options?.hasWindDunes) {
    const windPhase = x * 0.14 + z * 0.09 + baseNoise * 1.8;
    const ripple = Math.sin(windPhase) * 0.5 + Math.sin(windPhase * 2.1 + 0.7) * 0.22;
    duneDelta = ripple * 0.52;
  }

  // Platôs glaciais escalonados em mundos congelados
  let glacierDelta = 0;
  if (icePct >= 42) {
    const shelf = valueNoise3D(seed ^ 0x6c078965, x * 0.026, 0.7, z * 0.026);
    glacierDelta = (Math.round(shelf * 4) / 4 - 0.5) * (icePct / 100) * 2.2;
  }

  const caldera = volcanism > 0.65 ? Math.max(0, ridgeRaw - 0.62) * volcanism * 2.5 : 0;

  let h =
    (baseNoise * 0.62 + detailNoise * 0.14 + ridge * 0.34 + caldera) * amp * blend +
    (craterDelta + canyonDelta + duneDelta + glacierDelta) * blend;

  // Em planetas oceânicos procedurais (fora do arquipélago canônico), alterna bacias oceânicas e arquipélagos ao longo do mapa
  if (options?.hasWaterPlane && (options.oceanCoveragePct ?? 0) >= 28) {
    const continentField = valueNoise3D(seed ^ 0x3c6ef372, x * 0.015, 0.9, z * 0.015);
    const oceanWeight = Math.min(1, (options.oceanCoveragePct ?? 40) / 100);
    const basinShift = (continentField - oceanWeight * 0.92) * 3.4;
    const spawnShelf = Math.max(0, 1 - Math.max(0, dist - 22) / 18) * 1.1;
    h += basinShift * blend + spawnShelf * 0.25;
  }

  return h;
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
