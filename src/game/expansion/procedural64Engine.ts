/**
 * Motor Procedural de 64 Bits (2^64 = 18.446.744.073.709.551.616 mundos possíveis),
 * inspirado na arquitetura matemática de No Man's Sky integrada à cosmologia Tomas × MCR.
 *
 * - Base matemática: aritmética exata unsigned de 64 bits (BigInt).
 * - Empacotamento de endereço em 64 bits:
 *   [16 bits Galáxia/Universo][12 bits X][12 bits Z][8 bits Y][12 bits Sistema][4 bits Corpo 1..6]
 * - Geração sob demanda: mundos não visitados ocupam 0 bytes em disco e são calculados
 *   no instante da aproximação, dobra estelar ou discagem de portal de 12 glifos.
 * - Cada sistema estelar possui determinísticamente de 1 a 6 corpos celestes (planetas e luas).
 */

import {
  createCosmicGenerationDescriptor,
  createCosmicIdentity,
  formatCompactCosmicCode,
} from '../cosmology/cosmologyIdentity';
import { proceduralAstronomyProvenance } from '../space/astronomyProvenance';
import type { UniverseGenealogyNode } from '../cosmology/mcrEngine';
import type {
  BiomeArchetype,
  ConflictLevel,
  EconomyTier,
  EconomyType,
  ExploredWorldRecord,
  GalacticSectorCoords,
  PlanetDefinition,
  PlanetPalette,
  ResourceId,
  SentinelActivity,
  StarSpectralClass,
  StarSystemDefinition,
  WeatherState,
} from './contracts';

export const UINT64_MASK = (1n << 64n) - 1n;
export const NMS_PLANET_CAPACITY = 1n << 64n; // 18_446_744_073_709_551_616n
export const NMS_CAPACITY_FORMATTED = '18.446.744.073.709.551.616';
export const EXPLORATION_YEARS_AT_1_SEC_FORMATTED = '584.942.417.355';

const BIOME_LIST: readonly BiomeArchetype[] = [
  'crystal-archipelago',
  'toxic-mire',
  'glacial-biodome',
  'obsidian-forge',
  'bioluminescent-canopy',
  'quarantine-metropolis',
  'planet-001-frontier',
];

const BIOME_PALETTES_64: Record<BiomeArchetype, PlanetPalette> = {
  'planet-001-frontier': {
    skyTop: 0x1a1e30,
    skyHorizon: 0x4f566e,
    fogColor: 0x353c50,
    ground: 0x464852,
    groundAccent: 0x6e685f,
    water: 0x164e63,
    floraPrimary: 0x3f7d63,
    crystalEmissive: 0x38bdf8,
    sunColor: 0xfef08a,
  },
  'quarantine-metropolis': {
    skyTop: 0x16243a,
    skyHorizon: 0x3b4d63,
    fogColor: 0x263547,
    ground: 0x2b3340,
    groundAccent: 0x4b5563,
    water: 0x0e4d64,
    floraPrimary: 0x2e6f52,
    crystalEmissive: 0x38bdf8,
    sunColor: 0xfde68a,
  },
  'crystal-archipelago': {
    skyTop: 0x1e5b88,
    skyHorizon: 0x8bc9e8,
    fogColor: 0x6eb8d9,
    ground: 0x536d67,
    groundAccent: 0x819b82,
    water: 0x0b6478,
    floraPrimary: 0x2f855a,
    crystalEmissive: 0x65e7f2,
    sunColor: 0xfff3c4,
  },
  'toxic-mire': {
    skyTop: 0x1d2b16,
    skyHorizon: 0x658038,
    fogColor: 0x4d6628,
    ground: 0x3d4222,
    groundAccent: 0x6b702c,
    water: 0x65a30d,
    floraPrimary: 0x84cc16,
    crystalEmissive: 0xa3e635,
    sunColor: 0xd9f99d,
  },
  'glacial-biodome': {
    skyTop: 0x1b365d,
    skyHorizon: 0xb9d9eb,
    fogColor: 0x9bc4dd,
    ground: 0xcbd5e1,
    groundAccent: 0x94a3b8,
    water: 0x0284c7,
    floraPrimary: 0x0d9488,
    crystalEmissive: 0x7dd3fc,
    sunColor: 0xf8fafc,
  },
  'obsidian-forge': {
    skyTop: 0x220c08,
    skyHorizon: 0x7c2d12,
    fogColor: 0x4d1d0c,
    ground: 0x261c1a,
    groundAccent: 0x573326,
    water: 0xea580c,
    floraPrimary: 0xf97316,
    crystalEmissive: 0xfb923c,
    sunColor: 0xfdba74,
  },
  'bioluminescent-canopy': {
    skyTop: 0x17123b,
    skyHorizon: 0x4c287a,
    fogColor: 0x321c59,
    ground: 0x212947,
    groundAccent: 0x3730a3,
    water: 0x0891b2,
    floraPrimary: 0x2dd4bf,
    crystalEmissive: 0xc084fc,
    sunColor: 0xe9d5ff,
  },
};

const STAR_CLASSES: ReadonlyArray<{ spectral: StarSpectralClass; color: number }> = [
  { spectral: 'G2 Yellow', color: 0xfde047 },
  { spectral: 'K5 Amber', color: 0xf97316 },
  { spectral: 'E8 Emerald', color: 0x34d399 },
  { spectral: 'O1 Blue', color: 0x38bdf8 },
];

const ECONOMIES: readonly EconomyType[] = ['Mercantil', 'Extração', 'Científica', 'Manufatura'];
const ECONOMY_TIERS: readonly EconomyTier[] = ['Baixa', 'Média', 'Próspera'];
const CONFLICTS: readonly ConflictLevel[] = ['Tranquilo', 'Moderado', 'Hostil'];
const SENTINELS: readonly SentinelActivity[] = ['Passivo', 'Patrulha', 'Agressivo'];
const ERAS: readonly PlanetDefinition['civilizationEra'][] = [
  'Selvagem',
  'Posto Avançado',
  'Colônia',
  'Metrópole',
  'Ascendida',
];
const FACTIONS: readonly StarSystemDefinition['dominantFaction'][] = [
  'Sociedade Cowila',
  'Clã dos Telhados',
  'Autônomos de Cristal',
  'Comissão Científica',
];
const RESOURCES: readonly ResourceId[] = [
  'ferrite',
  'carbon',
  'crystal',
  'chromatic',
  'oxygen',
  'sodium',
  'wood',
  'stone',
];

const SYLLABLES_A = [
  'Aet', 'Bel', 'Cor', 'Dra', 'Eos', 'Fel', 'Gal', 'Hel', 'Iri', 'Jov',
  'Kry', 'Lux', 'Myc', 'Nyx', 'Orb', 'Pyr', 'Qua', 'Ryn', 'Sol', 'Thal',
  'Umb', 'Vex', 'Xan', 'Yll', 'Zeph', 'Cow',
];
const SYLLABLES_B = [
  'ar', 'el', 'is', 'on', 'um', 'ia', 'os', 'yx', 'ae', 'or', 'an', 'ir',
];
const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** SplitMix64 exato (64 bits unsigned) usado para derivar streams sem viés. */
export function splitMix64(state: bigint): { value: bigint; nextState: bigint } {
  const nextState = BigInt.asUintN(64, state + 0x9e3779b97f4a7c15n);
  let z = nextState;
  z = BigInt.asUintN(64, (z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
  z = BigInt.asUintN(64, (z ^ (z >> 27n)) * 0x94d049bb133111ebn);
  z = BigInt.asUintN(64, z ^ (z >> 31n));
  return { value: z, nextState };
}

export function mixUint64(seed: bigint, salt: bigint = 0n): bigint {
  return splitMix64(BigInt.asUintN(64, seed ^ salt)).value;
}

export function formatSeed64Hex(seed64: bigint): string {
  return BigInt.asUintN(64, seed64).toString(16).toUpperCase().padStart(16, '0');
}

export function parseSeed64Hex(input: string): bigint | null {
  const clean = input.trim().replace(/^0x/i, '').toUpperCase();
  if (!/^[0-9A-F]{1,16}$/.test(clean)) return null;
  return BigInt.asUintN(64, BigInt(`0x${clean}`));
}

export interface DecodedAddress64 {
  seed64: bigint;
  seed64Hex: string;
  systemSeed64: bigint;
  systemSeed64Hex: string;
  galaxyIndex: number;
  voxelX: number;
  voxelY: number;
  voxelZ: number;
  systemIndex: number;
  bodySlot: number;
  glyphAddress: string;
}

function wrapSigned(val: number, bits: number): number {
  const mask = (1 << bits) - 1;
  const u = val & mask;
  const half = 1 << (bits - 1);
  return u >= half ? u - (1 << bits) : u;
}

/**
 * Empacota coordenadas galácticas em exatamente 64 bits:
 * [16 bits Galáxia][12 bits X][12 bits Z][8 bits Y][12 bits Sistema][4 bits Corpo]
 */
export function encodeAddress64(params: {
  galaxyIndex: number;
  voxelX: number;
  voxelY: number;
  voxelZ: number;
  systemIndex: number;
  bodySlot: number;
}): bigint {
  const g = BigInt(params.galaxyIndex & 0xffff);
  const x = BigInt(params.voxelX & 0xfff);
  const z = BigInt(params.voxelZ & 0xfff);
  const y = BigInt(params.voxelY & 0xff);
  const s = BigInt(params.systemIndex & 0xfff);
  const p = BigInt(params.bodySlot & 0xf);
  return (g << 48n) | (x << 36n) | (z << 24n) | (y << 16n) | (s << 4n) | p;
}

export function decodeAddress64(seed64Input: bigint): DecodedAddress64 {
  const seed64 = BigInt.asUintN(64, seed64Input);
  const galaxyIndex = Number((seed64 >> 48n) & 0xffffn);
  const voxelX = wrapSigned(Number((seed64 >> 36n) & 0xfffn), 12);
  const voxelZ = wrapSigned(Number((seed64 >> 24n) & 0xfffn), 12);
  const voxelY = wrapSigned(Number((seed64 >> 16n) & 0xffn), 8);
  const systemIndex = Number((seed64 >> 4n) & 0xfffn);
  const bodySlot = Number(seed64 & 0xfn);

  const pHex = bodySlot.toString(16).toUpperCase();
  const sHex = systemIndex.toString(16).toUpperCase().padStart(3, '0');
  const yHex = (voxelY & 0xff).toString(16).toUpperCase().padStart(2, '0');
  const zHex = (voxelZ & 0xfff).toString(16).toUpperCase().padStart(3, '0');
  const xHex = (voxelX & 0xfff).toString(16).toUpperCase().padStart(3, '0');
  const glyphAddress = `${pHex}${sHex}${yHex}${zHex}${xHex}`;

  const systemSeed64 = seed64 & ~0xfn;
  return {
    seed64,
    seed64Hex: formatSeed64Hex(seed64),
    systemSeed64,
    systemSeed64Hex: formatSeed64Hex(systemSeed64),
    galaxyIndex,
    voxelX,
    voxelY,
    voxelZ,
    systemIndex,
    bodySlot,
    glyphAddress,
  };
}

/**
 * Converte um endereço de Portal de 12 Glifos [P][SSS][YY][ZZZ][XXX] + Galáxia em seed 64-bit.
 */
export function glyph12ToSeed64(glyph12: string, galaxyIndex = 0): bigint | null {
  const norm = glyph12.trim().toUpperCase();
  if (!/^[0-9A-F]{12}$/.test(norm)) return null;
  const p = BigInt(parseInt(norm.slice(0, 1), 16));
  const s = BigInt(parseInt(norm.slice(1, 4), 16));
  const y = BigInt(parseInt(norm.slice(4, 6), 16));
  const z = BigInt(parseInt(norm.slice(6, 9), 16));
  const x = BigInt(parseInt(norm.slice(9, 12), 16));
  const g = BigInt(galaxyIndex & 0xffff);
  return (g << 48n) | (x << 36n) | (z << 24n) | (y << 16n) | (s << 4n) | p;
}

export function formatQuantumCoordString(params: {
  universeIndex: number;
  galaxyIndex: number;
  voxelX: number;
  voxelY: number;
  voxelZ: number;
  systemIndex: number;
  bodySlot: number;
}): string {
  const u = Math.max(1, Math.floor(params.universeIndex));
  const g = Math.max(1, Math.floor(params.galaxyIndex) + 1);
  const x = Math.round(params.voxelX);
  const y = Math.round(params.voxelY);
  const z = Math.round(params.voxelZ);
  const s = Math.max(1, Math.floor(params.systemIndex) + 1);
  const p = Math.max(1, Math.floor(params.bodySlot) + 1);
  return `U${u}·G${g}·(${x},${y},${z})·S${s}·P${p}`;
}

export function formatPlanetQuantumCoord(
  planet: Pick<PlanetDefinition, 'seed64' | 'seed' | 'compactCode'>,
  universeIndexOverride?: number,
): string {
  const parsed = planet.seed64 ? parseSeed64Hex(planet.seed64) : null;
  const uMatch = planet.compactCode?.match(/u-(\d+)/i);
  const uIndex = universeIndexOverride ?? (uMatch ? Math.max(1, parseInt(uMatch[1], 10)) : 1);
  if (parsed !== null) {
    const d = decodeAddress64(parsed);
    return formatQuantumCoordString({
      universeIndex: uIndex,
      galaxyIndex: d.galaxyIndex,
      voxelX: d.voxelX,
      voxelY: d.voxelY,
      voxelZ: d.voxelZ,
      systemIndex: d.systemIndex,
      bodySlot: d.bodySlot,
    });
  }
  return `U${uIndex}·G1·(0,0,0)·S1·P1`;
}

export interface ParsedQuantumJumpTarget {
  universeIndex: number;
  seed64: bigint;
  decoded: DecodedAddress64;
  quantumCoord: string;
}

/**
 * Interpreta qualquer coordenada quântica para salto da nave entre universos, galáxias, sistemas e planetas:
 * - Coordenada legível: `U2·G3·(120,-4,300)·S42·P2` ou `U2:G3:120,-4,300:S42:P2`
 * - Seed 64 bits (16 hex): `0x13A947C200100001`
 * - Endereço de 12 glifos: `0A4F12C088E1`
 */
export function parseQuantumJumpInput(
  rawInput: string,
  defaultUniverseIndex = 1,
  defaultGalaxyIndex = 0,
): ParsedQuantumJumpTarget | null {
  const text = rawInput.trim();
  if (!text) return null;

  // 1. Formato legível U#·G#·(X,Y,Z)·S#·P#
  const qMatch = text.match(
    /^U\s*(\d+)\s*[:·.\s-]+\s*G\s*(\d+)\s*[:·.\s-]+\s*\(?\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*\)?(?:\s*[:·.\s-]+\s*S\s*(\d+))?(?:\s*[:·.\s-]+\s*P\s*(\d+))?$/i,
  );
  if (qMatch) {
    const universeIndex = Math.max(1, parseInt(qMatch[1], 10));
    const galaxyIndex = Math.max(0, parseInt(qMatch[2], 10) - 1);
    const voxelX = wrapSigned(parseInt(qMatch[3], 10), 12);
    const voxelY = wrapSigned(parseInt(qMatch[4], 10), 8);
    const voxelZ = wrapSigned(parseInt(qMatch[5], 10), 12);
    const systemIndex = qMatch[6] ? Math.max(0, parseInt(qMatch[6], 10) - 1) & 0xfff : 0;
    const bodySlot = qMatch[7] ? Math.max(0, (parseInt(qMatch[7], 10) - 1) % 6) : 0;

    const seed64 = encodeAddress64({
      galaxyIndex,
      voxelX,
      voxelY,
      voxelZ,
      systemIndex,
      bodySlot,
    });
    const decoded = decodeAddress64(seed64);
    return {
      universeIndex,
      seed64,
      decoded,
      quantumCoord: formatQuantumCoordString({
        universeIndex,
        galaxyIndex: decoded.galaxyIndex,
        voxelX: decoded.voxelX,
        voxelY: decoded.voxelY,
        voxelZ: decoded.voxelZ,
        systemIndex: decoded.systemIndex,
        bodySlot: decoded.bodySlot,
      }),
    };
  }

  // 2. Endereço de 12 glifos
  if (/^[0-9A-F]{12}$/i.test(text)) {
    const seed64 = glyph12ToSeed64(text, defaultGalaxyIndex);
    if (seed64 !== null) {
      const decoded = decodeAddress64(seed64);
      return {
        universeIndex: defaultUniverseIndex,
        seed64,
        decoded,
        quantumCoord: formatQuantumCoordString({
          universeIndex: defaultUniverseIndex,
          galaxyIndex: decoded.galaxyIndex,
          voxelX: decoded.voxelX,
          voxelY: decoded.voxelY,
          voxelZ: decoded.voxelZ,
          systemIndex: decoded.systemIndex,
          bodySlot: decoded.bodySlot,
        }),
      };
    }
  }

  // 3. Seed 64-bit hexadecimal (com ou sem 0x)
  const hexSeed = parseSeed64Hex(text);
  if (hexSeed !== null) {
    const decoded = decodeAddress64(hexSeed);
    return {
      universeIndex: defaultUniverseIndex,
      seed64: hexSeed,
      decoded,
      quantumCoord: formatQuantumCoordString({
        universeIndex: defaultUniverseIndex,
        galaxyIndex: decoded.galaxyIndex,
        voxelX: decoded.voxelX,
        voxelY: decoded.voxelY,
        voxelZ: decoded.voxelZ,
        systemIndex: decoded.systemIndex,
        bodySlot: decoded.bodySlot,
      }),
    };
  }

  return null;
}

function makeProceduralName(seed: bigint, fallbackSuffix: string): string {
  const m1 = mixUint64(seed, 0x1111n);
  const m2 = mixUint64(m1, 0x2222n);
  const m3 = mixUint64(m2, 0x3333n);
  const a = SYLLABLES_A[Number(m1 % BigInt(SYLLABLES_A.length))];
  const b = SYLLABLES_B[Number(m2 % BigInt(SYLLABLES_B.length))];
  const c = SYLLABLES_B[Number(m3 % BigInt(SYLLABLES_B.length))];
  const useThird = Number((m3 >> 8n) & 1n) === 1;
  return `${a}${b}${useThird ? c : ''}-${fallbackSuffix}`;
}

function pickWeatherForBiome(biome: BiomeArchetype, mixVal: bigint): WeatherState {
  switch (biome) {
    case 'toxic-mire':
      return Number(mixVal & 1n) === 0 ? 'acid_rain' : 'acid_warning';
    case 'glacial-biodome':
      return Number(mixVal & 1n) === 0 ? 'snow' : 'freezing';
    case 'obsidian-forge':
      return Number(mixVal & 1n) === 0 ? 'acid_warning' : 'cold_wind';
    case 'bioluminescent-canopy':
      return Number(mixVal & 1n) === 0 ? 'rain' : 'clear';
    case 'crystal-archipelago':
      return 'clear';
    default:
      return Number(mixVal & 1n) === 0 ? 'cold_wind' : 'clear';
  }
}

function shiftColorHex(hex: number, deltaMix: bigint): number {
  const r = Math.min(255, Math.max(12, ((hex >> 16) & 0xff) + Number((deltaMix & 0x1fn) - 16n)));
  const g = Math.min(255, Math.max(12, ((hex >> 8) & 0xff) + Number(((deltaMix >> 5n) & 0x1fn) - 16n)));
  const b = Math.min(255, Math.max(12, (hex & 0xff) + Number(((deltaMix >> 10n) & 0x1fn) - 16n)));
  return (r << 16) | (g << 8) | b;
}

/**
 * Calcula sob demanda um Sistema Estelar completo (com 1 a 6 corpos celestes)
 * diretamente de um endereço/seed de 64 bits.
 */
export function generateProceduralSystem64(params: {
  seed64: bigint;
  universeNode?: UniverseGenealogyNode;
  sceneCoordsOverride?: { x: number; y: number; z: number };
}): StarSystemDefinition {
  const decoded = decodeAddress64(params.seed64);
  const sysSeed64 = decoded.systemSeed64;
  const sysHash = mixUint64(sysSeed64, 0x517cc1b727220a95n);

  const uIdentity = params.universeNode?.identity ?? createCosmicIdentity('universe', 'alfa-001');
  const uDepth = params.universeNode?.generationDepth ?? 0;
  const branchBias = params.universeNode?.repulsiveBias ?? 1;
  const galaxySlot = `g64-${decoded.galaxyIndex.toString(16).padStart(4, '0')}`;
  const galaxyIdentity = createCosmicIdentity('galaxy', galaxySlot, uIdentity);

  const sysSlot = `sys64-${decoded.systemSeed64Hex.toLowerCase()}`;
  const sysIdentity = createCosmicIdentity('system', sysSlot, galaxyIdentity);
  const starIdentity = createCosmicIdentity('star', 'primary', sysIdentity);

  // Regra No Man's Sky: 1 a 6 corpos celestes por sistema estelar (entre planetas e luas)
  const bodiesCount = 1 + Number(sysHash % 6n);

  const starSpec = STAR_CLASSES[Number((sysHash >> 4n) % BigInt(STAR_CLASSES.length))];
  const economyType = ECONOMIES[Number((sysHash >> 8n) % BigInt(ECONOMIES.length))];
  const economyTier = ECONOMY_TIERS[Number((sysHash >> 12n) % BigInt(ECONOMY_TIERS.length))];
  const conflictLevel = CONFLICTS[Number((sysHash >> 16n) % BigInt(CONFLICTS.length))];
  const dominantFaction = FACTIONS[Number((sysHash >> 20n) % BigInt(FACTIONS.length))];

  const sysName = makeProceduralName(
    sysHash,
    decoded.systemSeed64Hex.slice(10, 14),
  );

  // Posição no mapa galáctico 3D ao redor do bojo espiral
  const coordAngle = (Number((sysHash >> 24n) & 0xfffn) / 4096) * Math.PI * 2;
  const coordRadius = 18 + (Number((sysHash >> 36n) & 0x3ffn) / 1024) * 34;
  const coordY = ((Number((sysHash >> 46n) & 0xffn) / 255) - 0.5) * 18;
  const coordinates = params.sceneCoordsOverride ?? {
    x: Number((Math.cos(coordAngle) * coordRadius).toFixed(1)),
    y: Number(coordY.toFixed(1)),
    z: Number((Math.sin(coordAngle) * coordRadius).toFixed(1)),
  };

  const warpDistanceLy = Math.round(
    120 + Math.hypot(decoded.voxelX, decoded.voxelY, decoded.voxelZ) * 4.2 + (decoded.systemIndex % 400),
  );

  const planets: PlanetDefinition[] = [];
  let lastMainPlanetName = sysName;

  for (let bodyIdx = 0; bodyIdx < bodiesCount; bodyIdx++) {
    const bodySeed64 = sysSeed64 | BigInt(bodyIdx & 0xf);
    const bodyHash = mixUint64(bodySeed64, BigInt(bodyIdx + 1) * 0x9e3779b97f4a7c15n);
    const bodyDecoded = decodeAddress64(bodySeed64);

    // O primeiro corpo é sempre planeta; os seguintes têm chance de serem luas do planeta anterior
    const isMoon = bodyIdx > 0 && Number((bodyHash >> 6n) % 4n) === 0;
    const biome = BIOME_LIST[Number((bodyHash >> 10n) % BigInt(BIOME_LIST.length))];
    const basePalette = BIOME_PALETTES_64[biome];

    const palette: PlanetPalette = {
      skyTop: shiftColorHex(basePalette.skyTop, bodyHash >> 14n),
      skyHorizon: shiftColorHex(basePalette.skyHorizon, bodyHash >> 20n),
      fogColor: shiftColorHex(basePalette.fogColor, bodyHash >> 26n),
      ground: shiftColorHex(basePalette.ground, bodyHash >> 32n),
      groundAccent: shiftColorHex(basePalette.groundAccent, bodyHash >> 38n),
      water: basePalette.water,
      floraPrimary: shiftColorHex(basePalette.floraPrimary, bodyHash >> 44n),
      crystalEmissive: basePalette.crystalEmissive,
      sunColor: starSpec.color,
    };

    const bodyCode = bodyDecoded.seed64Hex;
    const pIdentity = createCosmicIdentity('planet', `p-${bodyCode.toLowerCase()}`, starIdentity);
    const nodeIdentity = isMoon
      ? createCosmicIdentity('moon', `m-${bodyCode.toLowerCase()}`, pIdentity)
      : pIdentity;
    const desc128 = createCosmicGenerationDescriptor(nodeIdentity, 'v1');

    const bodyName = isMoon
      ? `Lua ${lastMainPlanetName.split(' ')[0]}-${ROMAN_NUMERALS[bodyIdx] ?? bodyIdx + 1}`
      : `${sysName.split('-')[0]} ${ROMAN_NUMERALS[bodyIdx] ?? bodyIdx + 1}`;
    if (!isMoon) lastMainPlanetName = bodyName;

    const baseTemp =
      biome === 'glacial-biodome'
        ? -45
        : biome === 'obsidian-forge'
          ? 64
          : biome === 'toxic-mire'
            ? 32
            : 20;
    const temperatureC = baseTemp + (Number((bodyHash >> 18n) & 0x1fn) - 15) + uDepth * 2;
    const sentinel = SENTINELS[Number((bodyHash >> 28n) % BigInt(SENTINELS.length))];
    const era = ERAS[Number((bodyHash >> 34n) % BigInt(ERAS.length))];

    const resA = RESOURCES[Number((bodyHash >> 40n) % BigInt(RESOURCES.length))];
    const resB = RESOURCES[Number(((bodyHash >> 44n) + 1n) % BigInt(RESOURCES.length))];
    const resC = RESOURCES[Number(((bodyHash >> 48n) + 3n) % BigInt(RESOURCES.length))];

    const seed32 = Number(bodyHash & 0xffffffffn) >>> 0;
    const worldId =
      uDepth === 0
        ? `proc64-${bodyCode.toLowerCase()}`
        : `u${uDepth + 1}-proc64-${bodyCode.toLowerCase()}`;

    const distanceAu = Number((0.18 + bodyIdx * 0.65 + (Number((bodyHash >> 12n) & 0xffn) / 255) * 1.4).toFixed(2));
    const orbitalPeriodDays = Math.round(Math.pow(distanceAu, 1.5) * 365.25);
    const orbitalInclinationDeg = Number((((Number((bodyHash >> 16n) & 0x3fn) / 63) - 0.5) * 14).toFixed(2));
    const gravityG = Number(
      (isMoon
        ? 0.14 + (Number((bodyHash >> 20n) & 0x1fn) / 31) * 0.28
        : 0.52 + (Number((bodyHash >> 20n) & 0x3fn) / 63) * 1.15
      ).toFixed(2),
    );
    const escapeVelocityKms = Number((Math.sqrt(gravityG) * (isMoon ? 3.8 : 11.1)).toFixed(2));
    const habitabilityScore = Math.max(
      12,
      Math.min(
        96,
        Math.round(
          92 - Math.abs(temperatureC - 18) * 0.65 - (biome === 'toxic-mire' ? 24 : 0) - (isMoon ? 18 : 0),
        ),
      ),
    );
    const worldClass = isMoon
      ? 'Lua Oceânica'
      : biome === 'obsidian-forge'
        ? 'Deserto Vulcânico'
        : biome === 'glacial-biodome'
          ? 'Criogênico'
          : habitabilityScore >= 72
            ? 'Exoplaneta Habitável'
            : 'Rochoso';

    planets.push({
      id: worldId,
      systemId: sysIdentity.id,
      galaxyId: galaxyIdentity.id,
      universeId: uIdentity.id,
      universeLayer: 'procedural-64',
      dataProvenance: proceduralAstronomyProvenance('v1'),
      cosmicIdentity: nodeIdentity,
      compactCode: formatCompactCosmicCode({
        universeIndex: uDepth + 1,
        galaxyIndex: decoded.galaxyIndex + 1,
        systemIndex: decoded.systemIndex + 1,
        planetIndex: bodyIdx + 1,
        ...(isMoon ? { moonIndex: 1 } : {}),
      }),
      seed128: desc128.seed,
      seed64: bodyCode,
      bodiesInSystem: bodiesCount,
      name: bodyName,
      subtitle: `${isMoon ? 'Lua' : 'Planeta'} Procedural 2⁶⁴ (${bodyIdx + 1}/${bodiesCount} corpos)`,
      description: `Corpo celeste calculado em tempo real da seed 0x${bodyCode} (${distanceAu} UA · ${gravityG}g · ${bodiesCount} ${bodiesCount === 1 ? 'corpo' : 'corpos'}).`,
      glyphAddress: bodyDecoded.glyphAddress,
      biome,
      worldClass,
      availability: 'playable',
      spawn: { x: 0, z: 10 },
      shipLandingPad: { x: 8.5, z: 4.5 },
      portalPosition: { x: -16, z: -13 },
      seed: seed32,
      weather: pickWeatherForBiome(biome, bodyHash >> 8n),
      temperatureC,
      radiationLevel: Number(((Number((bodyHash >> 22n) & 0x1fn) / 10) + 0.2).toFixed(1)),
      toxicityLevel: Number(((Number((bodyHash >> 27n) & 0x1fn) / 10) + 0.1).toFixed(1)),
      sentinelActivity: sentinel,
      civilizationEra: era,
      resources: { primary: resA, secondary: resB, exotic: resC },
      palette,
      orbitRadius: 2.3 + bodyIdx * 1.4,
      orbitSpeed: (0.34 / (1 + bodyIdx * 0.4)) * branchBias,
      planetRadius: isMoon ? 0.28 : 0.38 + (seed32 % 3) * 0.08,
      distanceAu,
      orbitalPeriodDays,
      orbitalInclinationDeg,
      gravityG,
      escapeVelocityKms,
      habitabilityScore,
      isMoon,
      parentPlanetName: isMoon ? lastMainPlanetName : undefined,
      isProcedural64: true,
    });
  }

  const stellarLuminosityLsun = Number(
    (starSpec.spectral === 'O1 Blue'
      ? 4.2
      : starSpec.spectral === 'E8 Emerald'
        ? 1.65
        : starSpec.spectral === 'G2 Yellow'
          ? 1.0
          : 0.45
    ).toFixed(2),
  );

  return {
    id: sysIdentity.id,
    galaxyId: galaxyIdentity.id,
    universeLayer: 'procedural-64',
    dataProvenance: proceduralAstronomyProvenance('v1'),
    cosmicIdentity: sysIdentity,
    seed64: decoded.systemSeed64Hex,
    name: `Sistema ${sysName}`,
    spectralClass: starSpec.spectral,
    starColor: starSpec.color,
    coordinates,
    economyType,
    economyTier,
    conflictLevel,
    dominantFaction,
    planets,
    warpDistanceLy,
    stellarLuminosityLsun,
    distanceFromEarthLy: warpDistanceLy,
    isProcedural64: true,
  };
}

/**
 * Resolve uma seed64 completa (incluindo o índice do corpo celeste 0..5)
 * devolvendo o Sistema Estelar completo e o Planeta/Lua alvo.
 */
export function resolveWorldBySeed64(params: {
  seed64: bigint;
  universeNode?: UniverseGenealogyNode;
  sceneCoordsOverride?: { x: number; y: number; z: number };
}): { system: StarSystemDefinition; planet: PlanetDefinition } {
  const system = generateProceduralSystem64(params);
  const slot = Number(BigInt.asUintN(64, params.seed64) & 0xfn);
  const planet = system.planets[slot % system.planets.length] ?? system.planets[0];
  return { system, planet };
}

/**
 * Gera os sistemas estelares vizinhos de um setor galáctico 3D (x, y, z) sob demanda
 * sem armazenar os mundos não visitados em disco.
 */
export function generateSectorSystems64(
  sector: GalacticSectorCoords,
  universeNode?: UniverseGenealogyNode,
  count = 4,
): StarSystemDefinition[] {
  const systems: StarSystemDefinition[] = [];
  const sectorAnchorHash = mixUint64(
    encodeAddress64({
      galaxyIndex: sector.galaxyIndex,
      voxelX: sector.x,
      voxelY: sector.y,
      voxelZ: sector.z,
      systemIndex: 0,
      bodySlot: 0,
    }),
    0xa0761d6478bd642fn,
  );

  // Posiciona os sistemas deste setor em quadrantes visíveis ao redor da Via Láctea
  const quadrantAngles = [0.65, 2.25, 3.85, 5.45];

  for (let i = 0; i < count; i++) {
    const slotMix = mixUint64(sectorAnchorHash, BigInt(i + 1) * 0xe7037ed1a0b428dbn);
    const sysIdx = Number(slotMix & 0xfffn);
    const seed64 = encodeAddress64({
      galaxyIndex: sector.galaxyIndex,
      voxelX: sector.x,
      voxelY: sector.y,
      voxelZ: sector.z,
      systemIndex: sysIdx,
      bodySlot: 0,
    });

    const ang = quadrantAngles[i % quadrantAngles.length] + ((Number(slotMix & 0xffn) / 255) - 0.5) * 0.45;
    const rad = 28 + (Number((slotMix >> 12n) & 0xffn) / 255) * 20;
    const cy = ((Number((slotMix >> 20n) & 0xffn) / 255) - 0.5) * 14;

    systems.push(
      generateProceduralSystem64({
        seed64,
        universeNode,
        sceneCoordsOverride: {
          x: Number((Math.cos(ang) * rad).toFixed(1)),
          y: Number(cy.toFixed(1)),
          z: Number((Math.sin(ang) * rad).toFixed(1)),
        },
      }),
    );
  }

  return systems;
}

/**
 * Gera uma coordenada de 64 bits aleatória válida no espaço 2^64.
 */
export function pickRandomSeed64(entropySalt: number, galaxyIndex = 0): bigint {
  const mixed = mixUint64(
    BigInt(Math.floor(Math.abs(entropySalt))) ^ (BigInt(galaxyIndex) << 48n),
    0x6a09e667f3bcc909n,
  );
  const g = BigInt(galaxyIndex & 0xffff) << 48n;
  return g | (mixed & ((1n << 48n) - 1n));
}

/**
 * Converte um PlanetDefinition explorado em registro compacto para o save do jogador.
 */
export function buildExploredWorldRecord(
  planet: PlanetDefinition,
  system: StarSystemDefinition,
  universeName: string,
  prevRecord?: ExploredWorldRecord,
  now = Date.now(),
): ExploredWorldRecord {
  const seedHex = planet.seed64 ?? formatSeed64Hex(BigInt(planet.seed >>> 0));
  const sysSeedHex = system.seed64 ?? formatSeed64Hex(BigInt(planet.seed >>> 0) & ~0xfn);
  const parsedPlanet = parseSeed64Hex(seedHex) ?? 0n;
  const bodySlot = Number(parsedPlanet & 0xfn);
  const bodiesCount = planet.bodiesInSystem ?? system.planets.length;
  const decoded = decodeAddress64(parsedPlanet);

  return {
    worldId: planet.id,
    universeId: planet.universeId,
    universeName,
    galaxyIndex: decoded.galaxyIndex,
    systemId: system.id,
    systemName: system.name,
    systemSeed64: sysSeedHex,
    planetSeed64: seedHex,
    bodyIndex: bodySlot % Math.max(1, bodiesCount),
    bodiesInSystem: bodiesCount,
    glyphAddress: planet.glyphAddress,
    compactCode: planet.compactCode,
    worldName: planet.name,
    biome: planet.biome,
    isMoon: Boolean(planet.isMoon),
    systemCoords: { ...system.coordinates },
    discoveredAt: prevRecord?.discoveredAt ?? now,
    lastVisitedAt: now,
    visitCount: (prevRecord?.visitCount ?? 0) + 1,
  };
}
