import type { DeepSpaceCatalogObject, DeepSpaceCategory } from '../expansion/contracts';
import {
  encodeAddress64,
  formatSeed64Hex,
  mixUint64,
} from '../expansion/procedural64Engine';
import { deepSpaceReferenceProvenance, proceduralAstronomyProvenance } from './astronomyProvenance';

const NAMED_DEEP_STARS: ReadonlyArray<{
  name: string;
  category: DeepSpaceCategory;
  spectralClass: string;
  x: number;
  y: number;
  z: number;
  colorHex: number;
  distanceLy: number;
  luminositySolar: number;
  visualRadius: number;
}> = [
  {
    name: 'Galáxia Espiral Andrômeda-M31',
    category: 'Galáxia Satélite',
    spectralClass: 'SA(s)b · Espiral Gigante',
    x: 185,
    y: 34,
    z: -205,
    colorHex: 0x93c5fd,
    distanceLy: 2_537_000,
    luminositySolar: 2.6e10,
    visualRadius: 16,
  },
  {
    name: 'Grande Nuvem de Magalhães',
    category: 'Galáxia Satélite',
    spectralClass: 'SB(s)m · Satélite',
    x: -195,
    y: -24,
    z: 165,
    colorHex: 0xc084fc,
    distanceLy: 163_000,
    luminositySolar: 3.0e9,
    visualRadius: 13,
  },
  {
    name: 'Galáxia Triângulo-M33',
    category: 'Galáxia Satélite',
    spectralClass: 'SA(s)cd · Espiral',
    x: 92,
    y: -42,
    z: 235,
    colorHex: 0x38bdf8,
    distanceLy: 2_730_000,
    luminositySolar: 4.5e9,
    visualRadius: 12,
  },
  {
    name: 'Nebulosa de Órion (M42)',
    category: 'Nebulosa Profunda',
    spectralClass: 'Região H II Ionizada',
    x: -54,
    y: 12,
    z: -48,
    colorHex: 0xf472b6,
    distanceLy: 1344,
    luminositySolar: 85_000,
    visualRadius: 6.5,
  },
  {
    name: 'Aglomerado Plêiades (M45)',
    category: 'Aglomerado Estelar',
    spectralClass: 'B6 IV · Estrelas Jovens',
    x: 48,
    y: -9,
    z: 58,
    colorHex: 0x60a5fa,
    distanceLy: 444,
    luminositySolar: 12_400,
    visualRadius: 5.2,
  },
  {
    name: 'Nebulosa da Carina (NGC 3372)',
    category: 'Nebulosa Profunda',
    spectralClass: 'O2 · Berçário Estelar',
    x: -72,
    y: -14,
    z: 44,
    colorHex: 0x22d3ee,
    distanceLy: 8500,
    luminositySolar: 2_400_000,
    visualRadius: 6.8,
  },
  {
    name: 'Betelgeuse (Alpha Orionis)',
    category: 'Supergigante',
    spectralClass: 'M1-M2 Ia · Supergigante Vermelha',
    x: 64,
    y: 15,
    z: -38,
    colorHex: 0xfb7185,
    distanceLy: 548,
    luminositySolar: 126_000,
    visualRadius: 2.2,
  },
  {
    name: 'Vega (Alpha Lyrae)',
    category: 'Estrela Distante',
    spectralClass: 'A0 Va · Azul-Branca',
    x: -22,
    y: 18,
    z: 42,
    colorHex: 0xa5f3fc,
    distanceLy: 25,
    luminositySolar: 40,
    visualRadius: 1.5,
  },
  {
    name: 'Rigel (Beta Orionis)',
    category: 'Supergigante',
    spectralClass: 'B8 Ia · Supergigante Azul',
    x: 78,
    y: -11,
    z: 22,
    colorHex: 0x38bdf8,
    distanceLy: 863,
    luminositySolar: 120_000,
    visualRadius: 2.1,
  },
  {
    name: 'Antares (Alpha Scorpii)',
    category: 'Supergigante',
    spectralClass: 'M1.5 Iab · Supergigante',
    x: -44,
    y: -19,
    z: -64,
    colorHex: 0xf97316,
    distanceLy: 550,
    luminositySolar: 75_900,
    visualRadius: 2.0,
  },
  {
    name: 'Sirius (Alpha Canis Majoris)',
    category: 'Estrela Distante',
    spectralClass: 'A1 V · Binária Brilhante',
    x: 18,
    y: -16,
    z: -52,
    colorHex: 0xe0f2fe,
    distanceLy: 8.6,
    luminositySolar: 25.4,
    visualRadius: 1.4,
  },
  {
    name: 'Aglomerado Ômega Centauri',
    category: 'Aglomerado Estelar',
    spectralClass: 'Globular · 10M Estrelas',
    x: -115,
    y: 36,
    z: -88,
    colorHex: 0xfef08a,
    distanceLy: 17_090,
    luminositySolar: 1_100_000,
    visualRadius: 7.2,
  },
  {
    name: 'Pilares da Criação (M16 · JWST)',
    category: 'Nebulosa Profunda',
    spectralClass: 'NIRCam/MIRI · Berçário M16',
    x: 94,
    y: 22,
    z: 82,
    colorHex: 0xf59e0b,
    distanceLy: 6500,
    luminositySolar: 420_000,
    visualRadius: 6.4,
  },
  {
    name: 'Galáxia Messier 87 (M87)',
    category: 'Galáxia Satélite',
    spectralClass: 'E0p · Supermassivo 6,5B M☉',
    x: -245,
    y: 52,
    z: -145,
    colorHex: 0xfb923c,
    distanceLy: 53_500_000,
    luminositySolar: 1.2e11,
    visualRadius: 15,
  },
  {
    name: 'Campo Profundo SMACS 0723 (JWST)',
    category: 'Campo Profundo JWST',
    spectralClass: 'Aglomerado-lente; galáxias de fundo até z ≈ 8,5',
    x: 245,
    y: -48,
    z: 190,
    colorHex: 0xe879f9,
    distanceLy: 4_600_000_000,
    luminositySolar: 8.4e12,
    visualRadius: 14,
  },
  {
    name: 'Superaglomerado de Laniakea (NED)',
    category: 'Superaglomerado',
    spectralClass: 'Grande Atrator · 100k Galáxias',
    x: -140,
    y: -62,
    z: -260,
    colorHex: 0x60a5fa,
    distanceLy: 250_000_000,
    luminositySolar: 4.0e14,
    visualRadius: 18,
  },
];

const STAR_PREFIXES = [
  'Altair', 'Deneb', 'Aldebarã', 'Fomalhaut', 'Capella', 'Arcturus',
  'Polaris', 'Canopus', 'Spica', 'Castor', 'Pólux', 'Procyon',
  'Mirfak', 'Bellatrix', 'Alnilam', 'Achernar', 'Hadar', 'Shaula',
  'Kaus', 'Vega', 'Cygnus', 'Lyra', 'Draco', 'Perseus',
];

const SPECTRAL_SPECS: ReadonlyArray<{ label: string; color: number; lum: number }> = [
  { label: 'O3 V · Azul Extrema', color: 0x38bdf8, lum: 48000 },
  { label: 'B2 V · Azul-Branca', color: 0x60a5fa, lum: 5200 },
  { label: 'A0 V · Branca Cristalina', color: 0xe0f2fe, lum: 42 },
  { label: 'F5 V · Branco-Dourada', color: 0xfef9c3, lum: 3.4 },
  { label: 'G2 V · Análoga Solar', color: 0xfde047, lum: 1.0 },
  { label: 'K4 III · Gigante Laranja', color: 0xfdba74, lum: 165 },
  { label: 'M2 Ia · Supergigante Vermelha', color: 0xfb7185, lum: 18500 },
];

export function buildDeepSpaceCatalog(
  universeId: string,
  galaxyIndex: number,
  proceduralStarCount = 156,
): DeepSpaceCatalogObject[] {
  const items: DeepSpaceCatalogObject[] = NAMED_DEEP_STARS.map((item, idx) => {
    const seed = encodeAddress64({
      galaxyIndex,
      voxelX: Math.round(item.x),
      voxelY: Math.round(item.y),
      voxelZ: Math.round(item.z),
      systemIndex: 900 + idx,
      bodySlot: 0,
    });
    return {
      id: `deep-named-${galaxyIndex}-${idx}`,
      dataProvenance: deepSpaceReferenceProvenance(item.category),
      name: item.name,
      category: item.category,
      spectralClass: item.spectralClass,
      universeId,
      galaxyIndex,
      seed64: formatSeed64Hex(seed),
      coordinates: { x: item.x, y: item.y, z: item.z },
      colorHex: item.colorHex,
      distanceLy: item.distanceLy,
      luminositySolar: item.luminositySolar,
      visualRadius: item.visualRadius,
    };
  });

  for (let i = 0; i < proceduralStarCount; i++) {
    const mix = mixUint64(
      BigInt(galaxyIndex + 1) * 0x9e3779b97f4a7c15n,
      BigInt(i + 1) * 0xbf58476d1ce4e5b9n,
    );
    const arm = i % 4;
    const isHalo = i >= proceduralStarCount - 36;
    const radius = isHalo
      ? 92 + (Number(mix & 0xffn) / 255) * 125
      : 18 + (Number(mix & 0xffn) / 255) * 68;
    const branchAngle = (arm / 4) * Math.PI * 2;
    const spin = radius * 0.135;
    const scatterAngle = (((Number((mix >> 8n) & 0xffn) / 255) - 0.5) * (isHalo ? Math.PI * 2 : 0.72));
    const angle = branchAngle + spin + scatterAngle;

    const x = Number((Math.cos(angle) * radius).toFixed(1));
    const z = Number((Math.sin(angle) * radius).toFixed(1));
    const y = Number((((Number((mix >> 16n) & 0xffn) / 255) - 0.5) * (isHalo ? 72 : 20)).toFixed(1));

    const spec = SPECTRAL_SPECS[Number((mix >> 24n) % BigInt(SPECTRAL_SPECS.length))];
    const prefix = STAR_PREFIXES[Number((mix >> 32n) % BigInt(STAR_PREFIXES.length))];
    const sectorNum = 100 + Number((mix >> 40n) % 899n);
    const category: DeepSpaceCategory =
      spec.lum >= 10000 ? 'Supergigante' : 'Estrela Distante';

    const seed = encodeAddress64({
      galaxyIndex,
      voxelX: Math.round(x),
      voxelY: Math.round(y),
      voxelZ: Math.round(z),
      systemIndex: 100 + (i % 3900),
      bodySlot: 0,
    });

    items.push({
      id: `deep-star-${galaxyIndex}-${i}`,
      dataProvenance: proceduralAstronomyProvenance('deep-space-v1'),
      name: `${prefix}-${sectorNum}`,
      category,
      spectralClass: spec.label,
      universeId,
      galaxyIndex,
      seed64: formatSeed64Hex(seed),
      coordinates: { x, y, z },
      colorHex: spec.color,
      distanceLy: Math.round(Math.hypot(x, y, z) * 42 + 12),
      luminositySolar: spec.lum,
      visualRadius: spec.lum >= 10000 ? 1.5 : 1.0,
    });
  }

  return items;
}

export interface SpatialSeekCandidate<T> {
  payload: T;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface SpatialSeekMatch<T> {
  payload: T;
  angularErrorRad: number;
  distanceAlongRay: number;
}

/**
 * Encontra o objeto espacial mais alinhado com um raio 3D (dedos fazendo pinça / cursor do mouse),
 * permitindo dar zoom diretamente para qualquer estrela distante, planeta, astro ou galáxia.
 */
export function findClosestSpatialCandidateAlongRay<T>(
  origin: { x: number; y: number; z: number },
  dirNormalized: { x: number; y: number; z: number },
  candidates: readonly SpatialSeekCandidate<T>[],
  maxAngularRad = 0.095,
): SpatialSeekMatch<T> | null {
  let best: SpatialSeekMatch<T> | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const vx = c.x - origin.x;
    const vy = c.y - origin.y;
    const vz = c.z - origin.z;

    const proj = vx * dirNormalized.x + vy * dirNormalized.y + vz * dirNormalized.z;
    if (proj <= 0.45) continue;

    const lenSq = vx * vx + vy * vy + vz * vz;
    const perpSq = Math.max(0, lenSq - proj * proj);
    const perp = Math.sqrt(perpSq);

    const rawAngle = Math.atan2(perp, proj);
    const radiusAngle = Math.atan2(Math.max(0.5, c.radius * 1.45), proj);
    const effectiveAngle = Math.max(0, rawAngle - radiusAngle);

    if (effectiveAngle > maxAngularRad) continue;

    // Prioriza alinhamento angular preciso sob o cursor/pinça, usando distância como desempate leve
    const score = effectiveAngle + proj * 0.00004;
    if (score < bestScore) {
      bestScore = score;
      best = {
        payload: c.payload,
        angularErrorRad: effectiveAngle,
        distanceAlongRay: proj,
      };
    }
  }

  return best;
}
