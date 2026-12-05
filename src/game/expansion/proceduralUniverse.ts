import {
  createCosmicGenerationDescriptor,
  createCosmicIdentity,
  formatCompactCosmicCode,
} from '../cosmology/cosmologyIdentity';
import type { UniverseGenealogyNode } from '../cosmology/mcrEngine';
import { ProceduralRandom } from '../cosmology/proceduralRandom';
import type {
  AutonomousFrontierRecord,
  BiomeArchetype,
  ConflictLevel,
  EconomyTier,
  EconomyType,
  ExploredWorldRecord,
  GalacticSectorCoords,
  GalaxyId,
  PlanetDefinition,
  PlanetPalette,
  ResourceId,
  SentinelActivity,
  StarSpectralClass,
  StarSystemDefinition,
  WeatherState,
} from './contracts';
import {
  encodeAddress64,
  formatSeed64Hex,
  generateSectorSystems64,
  glyph12ToSeed64,
  parseSeed64Hex,
  resolveWorldBySeed64,
} from './procedural64Engine';
import {
  buildNasaRealSystems,
} from '../space/nasaAstrophysics';
import {
  computeHabitableZoneAu,
  computeOrbitSummaryMetrics,
} from '../space/keplerianPhysics';
import { enrichPlanetWithCausalScience } from '../planet/planetAssembler';
import { generateStarProfile } from '../universe/starGenerator';

export interface PortalGlyphDef {
  hex: string;
  index: number;
  name: string;
  symbol: string;
}

export const PORTAL_GLYPHS: readonly PortalGlyphDef[] = [
  { hex: '0', index: 0, name: 'Estrela', symbol: '✦' },
  { hex: '1', index: 1, name: 'Pata', symbol: '🐾' },
  { hex: '2', index: 2, name: 'Lua', symbol: '☽' },
  { hex: '3', index: 3, name: 'Onda', symbol: '≈' },
  { hex: '4', index: 4, name: 'Cristal', symbol: '◈' },
  { hex: '5', index: 5, name: 'Olho', symbol: '◉' },
  { hex: '6', index: 6, name: 'Torre', symbol: '⛨' },
  { hex: '7', index: 7, name: 'Portal', symbol: '◎' },
  { hex: '8', index: 8, name: 'Vórtice', symbol: '◌' },
  { hex: '9', index: 9, name: 'Árvore', symbol: '♣' },
  { hex: 'A', index: 10, name: 'Chama', symbol: '▲' },
  { hex: 'B', index: 11, name: 'Folha', symbol: '❖' },
  { hex: 'C', index: 12, name: 'Órbita', symbol: '⊕' },
  { hex: 'D', index: 13, name: 'Cometa', symbol: '☄' },
  { hex: 'E', index: 14, name: 'Prisma', symbol: '◇' },
  { hex: 'F', index: 15, name: 'Coroa Alfa', symbol: '♛' },
];

export function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BIOME_PALETTES: Record<BiomeArchetype, PlanetPalette> = {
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

export function getBiomeLabel(biome: BiomeArchetype): string {
  switch (biome) {
    case 'planet-001-frontier':
      return 'Fronteira Inóspita (Planeta 001)';
    case 'quarantine-metropolis':
      return 'Metrópole Urbana';
    case 'crystal-archipelago':
      return 'Arquipélago Oceânico de Cristal';
    case 'toxic-mire':
      return 'Pântano Ácido';
    case 'glacial-biodome':
      return 'Tundra Glacial';
    case 'obsidian-forge':
      return 'Forja Vulcânica';
    case 'bioluminescent-canopy':
      return 'Selva Bioluminescente';
  }
}

export function encodeGlyphAddress(systemIndex: number, planetIndex: number, galaxyIndex = 0): string {
  const g = (galaxyIndex & 0xf).toString(16).toUpperCase();
  const p = (planetIndex & 0xf).toString(16).toUpperCase();
  const s = ((systemIndex + 1) & 0xff).toString(16).toUpperCase().padStart(3, '0');
  const seedPart = (((systemIndex * 37 + planetIndex * 13 + galaxyIndex * 5 + 7) & 0xfffffff) >>> 0)
    .toString(16)
    .toUpperCase()
    .padStart(7, '0')
    .slice(0, 7);
  return `${p}${s}${g}${seedPart}`.slice(0, 12);
}

const SYSTEM_TEMPLATES: Array<{
  id: string;
  name: string;
  spectralClass: StarSpectralClass;
  starColor: number;
  coordinates: { x: number; y: number; z: number };
  economyType: EconomyType;
  economyTier: EconomyTier;
  conflictLevel: ConflictLevel;
  dominantFaction: StarSystemDefinition['dominantFaction'];
  warpDistanceLy: number;
}> = [
  {
    id: 'sys-sol-alfa',
    name: 'Sistema Sol-Alfa (Origem)',
    spectralClass: 'G2 Yellow',
    starColor: 0xfde047,
    coordinates: { x: 0, y: 0, z: 0 },
    economyType: 'Científica',
    economyTier: 'Média',
    conflictLevel: 'Moderado',
    dominantFaction: 'Sociedade Cowila',
    warpDistanceLy: 0,
  },
  {
    id: 'sys-lux-crystalli',
    name: 'Sistema Lux-Crystalli',
    spectralClass: 'O1 Blue',
    starColor: 0x38bdf8,
    coordinates: { x: 18, y: 4, z: -14 },
    economyType: 'Científica',
    economyTier: 'Próspera',
    conflictLevel: 'Tranquilo',
    dominantFaction: 'Autônomos de Cristal',
    warpDistanceLy: 142,
  },
  {
    id: 'sys-mycelia-prime',
    name: 'Sistema Micélia Prime',
    spectralClass: 'E8 Emerald',
    starColor: 0x34d399,
    coordinates: { x: -22, y: -5, z: -18 },
    economyType: 'Extração',
    economyTier: 'Média',
    conflictLevel: 'Moderado',
    dominantFaction: 'Sociedade Cowila',
    warpDistanceLy: 285,
  },
  {
    id: 'sys-kryos-borealis',
    name: 'Sistema Kryos Borealis',
    spectralClass: 'O1 Blue',
    starColor: 0x93c5fd,
    coordinates: { x: 26, y: 9, z: 16 },
    economyType: 'Científica',
    economyTier: 'Próspera',
    conflictLevel: 'Tranquilo',
    dominantFaction: 'Comissão Científica',
    warpDistanceLy: 390,
  },
  {
    id: 'sys-pyro-obsidian',
    name: 'Sistema Pyro-Obsidiana',
    spectralClass: 'K5 Amber',
    starColor: 0xf97316,
    coordinates: { x: -16, y: 8, z: 24 },
    economyType: 'Extração',
    economyTier: 'Próspera',
    conflictLevel: 'Hostil',
    dominantFaction: 'Clã dos Telhados',
    warpDistanceLy: 512,
  },
  {
    id: 'sys-aether-nebula',
    name: 'Sistema Éter-Nébula',
    spectralClass: 'E8 Emerald',
    starColor: 0xa78bfa,
    coordinates: { x: 6, y: -10, z: 32 },
    economyType: 'Mercantil',
    economyTier: 'Próspera',
    conflictLevel: 'Tranquilo',
    dominantFaction: 'Sociedade Cowila',
    warpDistanceLy: 640,
  },
];

const PLANET_SPECS: Array<{
  id: string;
  systemIndex: number;
  name: string;
  subtitle: string;
  description: string;
  biome: BiomeArchetype;
  weather: WeatherState;
  temperatureC: number;
  radiationLevel: number;
  toxicityLevel: number;
  sentinelActivity: SentinelActivity;
  civilizationEra: PlanetDefinition['civilizationEra'];
  resources: { primary: ResourceId; secondary: ResourceId; exotic: ResourceId };
  isMoon?: boolean;
  parentPlanetName?: string;
  isCanonicalTomasWorld?: boolean;
}> = [
  {
    id: 'planet-001',
    systemIndex: 0,
    name: 'Planeta 001 · Cratera Alfa',
    subtitle: 'Local do Primeiro Pouso · Mundo Virtual',
    description:
      'Planeta inicialmente inabitável onde a nave de Tomas pousa sob orientação da Cowila. Abriga o primeiro organismo felino nativo pronto para mapeamento biológico.',
    biome: 'planet-001-frontier',
    weather: 'cold_wind',
    temperatureC: -14,
    radiationLevel: 1.2,
    toxicityLevel: 1.8,
    sentinelActivity: 'Patrulha',
    civilizationEra: 'Selvagem',
    resources: { primary: 'ferrite', secondary: 'carbon', exotic: 'chromatic' },
    isCanonicalTomasWorld: true,
  },
  {
    id: 'quarantine-city',
    systemIndex: 0,
    name: 'Cidade da Quarentena',
    subtitle: 'Mundo Histórico · Fases 1–4 & Nova Iorque Oculta',
    description:
      'Metrópole construída em ciclos anteriores de colonização: avenidas, telhados disputados e laboratórios da Sociedade Cowila.',
    biome: 'quarantine-metropolis',
    weather: 'clear',
    temperatureC: 21,
    radiationLevel: 0.4,
    toxicityLevel: 0.8,
    sentinelActivity: 'Patrulha',
    civilizationEra: 'Colônia',
    resources: { primary: 'ferrite', secondary: 'wood', exotic: 'chromatic' },
    isCanonicalTomasWorld: true,
  },
  {
    id: 'quarantine-moon-rust',
    systemIndex: 0,
    name: 'Lua Orbital Selene-II',
    subtitle: 'Lua Explorável · Órbita do Planeta 001',
    description:
      'Satélite natural de baixa gravidade rico em ferrita, sódio e vestígios geofísicos do primeiro ciclo MCR.',
    biome: 'obsidian-forge',
    weather: 'cold_wind',
    temperatureC: -32,
    radiationLevel: 1.9,
    toxicityLevel: 0.5,
    sentinelActivity: 'Passivo',
    civilizationEra: 'Posto Avançado',
    resources: { primary: 'ferrite', secondary: 'stone', exotic: 'sodium' },
    isMoon: true,
    parentPlanetName: 'Planeta 001 · Cratera Alfa',
  },
  {
    id: 'crystal-archipelago',
    systemIndex: 1,
    name: 'Arquipélago de Cristal',
    subtitle: 'Mundo Promovido · 5 Ilhas & Pontes Antigas',
    description:
      'Bioma oceânico cristalino totalmente jogável: ilhas ligadas por pontes antigas e fauna anfíbia Nautilus adaptada.',
    biome: 'crystal-archipelago',
    weather: 'clear',
    temperatureC: 24,
    radiationLevel: 0.2,
    toxicityLevel: 0.1,
    sentinelActivity: 'Passivo',
    civilizationEra: 'Colônia',
    resources: { primary: 'crystal', secondary: 'carbon', exotic: 'chromatic' },
    isCanonicalTomasWorld: true,
  },
  {
    id: 'lux-prism-haven',
    systemIndex: 1,
    name: 'Vespera Bioluminescente',
    subtitle: 'Planeta Exótico · Flora Noturna',
    description:
      'Florestas de fungos luminescentes sob névoa violeta, ricas em oxigênio e correntes térmicas para voo planado.',
    biome: 'bioluminescent-canopy',
    weather: 'rain',
    temperatureC: 19,
    radiationLevel: 0.9,
    toxicityLevel: 0.4,
    sentinelActivity: 'Passivo',
    civilizationEra: 'Posto Avançado',
    resources: { primary: 'carbon', secondary: 'oxygen', exotic: 'chromatic' },
  },
  {
    id: 'mycelia-acid-basin',
    systemIndex: 2,
    name: 'Bacia Ácida de Micélia',
    subtitle: 'Mundo Tóxico · Chuvas Corrosivas',
    description:
      'Pântanos sulfurosos e tempestades ácidas que exigem Bio-Domos ou Forma Blindada Basalto.',
    biome: 'toxic-mire',
    weather: 'acid_rain',
    temperatureC: 31,
    radiationLevel: 1.1,
    toxicityLevel: 4.6,
    sentinelActivity: 'Patrulha',
    civilizationEra: 'Selvagem',
    resources: { primary: 'carbon', secondary: 'sodium', exotic: 'crystal' },
  },
  {
    id: 'mycelia-canopy-delta',
    systemIndex: 2,
    name: 'Delta Esporulado',
    subtitle: 'Mundo Úmido · Reserva Agrícola Cowila',
    description: 'Planícies férteis com flora gigante para cultivos experimentais da Cowila.',
    biome: 'bioluminescent-canopy',
    weather: 'rain',
    temperatureC: 26,
    radiationLevel: 0.6,
    toxicityLevel: 1.4,
    sentinelActivity: 'Passivo',
    civilizationEra: 'Posto Avançado',
    resources: { primary: 'wood', secondary: 'oxygen', exotic: 'carbon' },
  },
  {
    id: 'kryos-glacier-prime',
    systemIndex: 3,
    name: 'Kryos Glacial IV',
    subtitle: 'Mundo Congelante · Nevascas Extremas',
    description: 'Desertos de gelo com nevascas e depósitos puros de cristal criogênico e sódio.',
    biome: 'glacial-biodome',
    weather: 'snow',
    temperatureC: -42,
    radiationLevel: 0.7,
    toxicityLevel: 0.2,
    sentinelActivity: 'Passivo',
    civilizationEra: 'Posto Avançado',
    resources: { primary: 'crystal', secondary: 'sodium', exotic: 'ferrite' },
  },
  {
    id: 'kryos-moon-frost',
    systemIndex: 3,
    name: 'Lua Espelhada Boreal',
    subtitle: 'Lua Explorável · Observatório Polar',
    description: 'Pequena lua glacial onde sensores da Cowila monitoram ecos do Vazio Eterno.',
    biome: 'glacial-biodome',
    weather: 'freezing',
    temperatureC: -68,
    radiationLevel: 1.3,
    toxicityLevel: 0.1,
    sentinelActivity: 'Patrulha',
    civilizationEra: 'Colônia',
    resources: { primary: 'chromatic', secondary: 'crystal', exotic: 'oxygen' },
    isMoon: true,
    parentPlanetName: 'Kryos Glacial IV',
  },
  {
    id: 'pyro-caldera-nine',
    systemIndex: 4,
    name: 'Caldeira Obsidiana IX',
    subtitle: 'Mundo Vulcânico · Alta Atividade',
    description:
      'Solo basáltico aquecido por caldeiras vulcânicas; excelente fonte de metal cromático e organismos blindados.',
    biome: 'obsidian-forge',
    weather: 'acid_warning',
    temperatureC: 74,
    radiationLevel: 3.1,
    toxicityLevel: 2.2,
    sentinelActivity: 'Agressivo',
    civilizationEra: 'Selvagem',
    resources: { primary: 'chromatic', secondary: 'ferrite', exotic: 'crystal' },
  },
  {
    id: 'pyro-cinder-ward',
    systemIndex: 4,
    name: 'Bastião das Cinzas',
    subtitle: 'Fronteira Mineral · Sentinelas Ativos',
    description: 'Planeta rochoso sob céu âmbar, fonte industrial de pedra e ferrita.',
    biome: 'obsidian-forge',
    weather: 'clear',
    temperatureC: 48,
    radiationLevel: 2.4,
    toxicityLevel: 1.5,
    sentinelActivity: 'Agressivo',
    civilizationEra: 'Posto Avançado',
    resources: { primary: 'stone', secondary: 'ferrite', exotic: 'chromatic' },
  },
  {
    id: 'aether-crown-oasis',
    systemIndex: 5,
    name: 'Oásis Coroa de Éter',
    subtitle: 'Mundo Paradisíaco · Capital Galáctica',
    description: 'Arquipélago sereno sob céu esmeralda-violeta ideal para metrópoles autônomas da Cowila.',
    biome: 'crystal-archipelago',
    weather: 'clear',
    temperatureC: 23,
    radiationLevel: 0.1,
    toxicityLevel: 0.1,
    sentinelActivity: 'Passivo',
    civilizationEra: 'Metrópole',
    resources: { primary: 'chromatic', secondary: 'crystal', exotic: 'oxygen' },
  },
  {
    id: 'aether-emerald-spire',
    systemIndex: 5,
    name: 'Pináculo Esmeralda',
    subtitle: 'Santuário Luminescente · Rota Comercial',
    description: 'Planeta florestal bioluminescente conectado à rede externa de portais de glifos.',
    biome: 'bioluminescent-canopy',
    weather: 'clear',
    temperatureC: 20,
    radiationLevel: 0.3,
    toxicityLevel: 0.2,
    sentinelActivity: 'Passivo',
    civilizationEra: 'Colônia',
    resources: { primary: 'carbon', secondary: 'crystal', exotic: 'chromatic' },
  },
];

export interface UniverseCatalog {
  universeId: string;
  universeName: string;
  compactCode: string;
  galaxyId: GalaxyId;
  galaxyName: string;
  systems: StarSystemDefinition[];
  planetsById: Map<string, PlanetDefinition>;
  planetsByGlyph: Map<string, PlanetDefinition>;
}

export function buildProceduralUniverse(universeNode?: UniverseGenealogyNode): UniverseCatalog {
  const uIdentity = universeNode?.identity ?? createCosmicIdentity('universe', 'alfa-001');
  const uNumber = (universeNode?.generationDepth ?? 0) + 1;
  const gSlot = universeNode ? `g-${universeNode.branchPolarization}` : 'euclides-felis';
  const galaxyIdentity = createCosmicIdentity('galaxy', gSlot, uIdentity);
  const galaxyId = galaxyIdentity.id;
  const universeRng = new ProceduralRandom(
    universeNode?.seed128 ?? createCosmicGenerationDescriptor(uIdentity, 'v1').seed,
  );
  const branchBias = universeNode?.repulsiveBias ?? 1;
  const uSuffix =
    universeNode && universeNode.generationDepth > 0
      ? ` · ${universeNode.name.split(' ')[0]}`
      : '';

  const systems: StarSystemDefinition[] = SYSTEM_TEMPLATES.map((tpl, sysIdx) => {
    const sysIdentity = createCosmicIdentity('system', tpl.id, galaxyIdentity);
    const sysSeed64 = encodeAddress64({
      galaxyIndex: universeNode?.generationDepth ?? 0,
      voxelX: tpl.coordinates.x,
      voxelY: tpl.coordinates.y,
      voxelZ: tpl.coordinates.z,
      systemIndex: sysIdx + 1,
      bodySlot: 0,
    });
    const lum = tpl.spectralClass === 'O1 Blue' ? 2.4 : tpl.spectralClass === 'E8 Emerald' ? 1.55 : tpl.spectralClass === 'K5 Amber' ? 0.55 : 1.0;
    const tempK = tpl.spectralClass === 'O1 Blue' ? 11200 : tpl.spectralClass === 'E8 Emerald' ? 6600 : tpl.spectralClass === 'K5 Amber' ? 4350 : 5778;
    const starProfile = generateStarProfile(sysSeed64, {
      spectralClass: tpl.spectralClass,
      luminositySolar: lum,
      effectiveTempK: tempK,
      starColorHex: tpl.starColor,
    });
    return {
      ...tpl,
      universeLayer: 'tomas-canon',
      seed64: formatSeed64Hex(sysSeed64),
      naifId: `TOMAS-SYS-${sysIdx + 1}`,
      name: `${tpl.name}${uSuffix}`,
      galaxyId,
      cosmicIdentity: sysIdentity,
      planets: [],
      stellarLuminosityLsun: lum,
      spectralTempK: tempK,
      habitableZoneAu: computeHabitableZoneAu(lum),
      distanceFromEarthLy: tpl.warpDistanceLy,
      starProfile,
      lunarSystemSignature: `${starProfile.orbitArchitectureLabel} · ${starProfile.lunarArchitectureLabel}`,
    };
  });

  const planetsById = new Map<string, PlanetDefinition>();
  const planetsByGlyph = new Map<string, PlanetDefinition>();

  const perSystemCount = new Map<number, number>();
  for (const spec of PLANET_SPECS) {
    const pIdx = perSystemCount.get(spec.systemIndex) ?? 0;
    perSystemCount.set(spec.systemIndex, pIdx + 1);

    const sys = systems[spec.systemIndex];
    const starIdentity = createCosmicIdentity('star', `star-${spec.systemIndex + 1}`, sys.cosmicIdentity);
    const planetIdentity = createCosmicIdentity('planet', spec.id, starIdentity);
    const nodeIdentity = spec.isMoon
      ? createCosmicIdentity('moon', `${spec.id}-orbit`, planetIdentity)
      : planetIdentity;

    const desc = createCosmicGenerationDescriptor(nodeIdentity, 'v1');
    const planetRng = universeRng.fork(`planet:${spec.id}`);
    const glyphAddress = encodeGlyphAddress(spec.systemIndex, pIdx, universeNode?.generationDepth ?? 0);
    const seed = hashString(`${uIdentity.id}:${spec.id}:${glyphAddress}`);
    const seed64Big = encodeAddress64({
      galaxyIndex: universeNode?.generationDepth ?? 0,
      voxelX: sys.coordinates.x,
      voxelY: sys.coordinates.y,
      voxelZ: sys.coordinates.z,
      systemIndex: spec.systemIndex + 1,
      bodySlot: pIdx,
    });

    const tempOffset =
      universeNode && universeNode.generationDepth > 0
        ? Math.round((planetRng.nextFloat() - 0.5) * 18 * branchBias)
        : 0;

    const starMassSolar = sys.starProfile?.massSolar ?? 1.0;
    const distanceAu = Number((0.45 + pIdx * 0.65).toFixed(2));
    const orbitalPeriodDays = Number(
      (Math.sqrt(Math.pow(distanceAu, 3) / Math.max(0.08, starMassSolar)) * 365.256).toFixed(2),
    );
    const orbitalInclinationDeg = Number(((pIdx - 1) * 1.4).toFixed(2));
    const keplerian = {
      semiMajorAxisAu: distanceAu,
      eccentricity: Number((0.018 + (seed % 7) * 0.014).toFixed(4)),
      inclinationDeg: orbitalInclinationDeg,
      longitudeAscendingNodeDeg: Number(((seed % 360)).toFixed(1)),
      argumentPeriapsisDeg: Number((((seed >> 8) % 360)).toFixed(1)),
      meanAnomalyEpochDeg: Number((((seed >> 16) % 360)).toFixed(1)),
      orbitalPeriodDays,
    };
    const orbitMetrics = computeOrbitSummaryMetrics(keplerian, starMassSolar);
    const gravityG = spec.isMoon ? 0.24 : spec.id === 'planet-001' ? 0.92 : 1.0;

    const planet: PlanetDefinition = {
      id: spec.id,
      systemId: sys.id,
      galaxyId,
      universeId: uIdentity.id,
      universeLayer: 'tomas-canon',
      cosmicIdentity: nodeIdentity,
      compactCode: formatCompactCosmicCode({
        universeIndex: uNumber,
        galaxyIndex: 1,
        systemIndex: spec.systemIndex + 1,
        planetIndex: pIdx + 1,
        ...(spec.isMoon ? { moonIndex: 1 } : {}),
      }),
      seed128: desc.seed,
      seed64: formatSeed64Hex(seed64Big),
      naifId: `TOMAS-${spec.id.toUpperCase()}`,
      keplerian,
      perihelionAu: orbitMetrics.perihelionAu,
      aphelionAu: orbitMetrics.aphelionAu,
      meanOrbitalVelocityKms: orbitMetrics.meanVelocityKms,
      name: `${spec.name}${universeNode && universeNode.generationDepth > 0 ? ` [${universeNode.branchPolarization.split('-')[0].toUpperCase()}]` : ''}`,
      subtitle: spec.subtitle,
      description: spec.description,
      glyphAddress,
      biome: spec.biome,
      worldClass: spec.isMoon ? 'Rochoso' : 'Exoplaneta Habitável',
      availability: 'playable',
      spawn:
        spec.id === 'crystal-archipelago'
          ? { x: 0, z: 18 }
          : spec.id === 'planet-001'
            ? { x: 0, z: 4 }
            : { x: 0, z: 10 },
      shipLandingPad:
        spec.id === 'planet-001'
          ? { x: 0, z: -3.5 }
          : spec.id === 'crystal-archipelago'
            ? { x: 8, z: 12 }
            : { x: 9, z: 4 },
      portalPosition: spec.id === 'crystal-archipelago' ? { x: -16, z: 14 } : { x: -16, z: -13 },
      seed,
      weather: spec.weather,
      temperatureC: spec.temperatureC + tempOffset,
      radiationLevel: spec.radiationLevel,
      toxicityLevel: spec.toxicityLevel,
      sentinelActivity: spec.sentinelActivity,
      civilizationEra: spec.civilizationEra,
      resources: spec.resources,
      palette: BIOME_PALETTES[spec.biome],
      orbitRadius: 2.2 + pIdx * 1.45,
      orbitSpeed: (0.34 / (1 + pIdx * 0.45)) * branchBias,
      planetRadius: 0.34 + (seed % 3) * 0.08,
      distanceAu,
      orbitalPeriodDays,
      orbitalInclinationDeg,
      gravityG,
      escapeVelocityKms: Number((Math.sqrt(gravityG) * (spec.isMoon ? 3.5 : 10.6)).toFixed(2)),
      habitabilityScore: spec.id === 'crystal-archipelago' ? 91 : spec.id === 'quarantine-city' ? 88 : 62,
      isMoon: spec.isMoon,
      parentPlanetName: spec.parentPlanetName,
      isCanonicalTomasWorld: spec.isCanonicalTomasWorld,
    };

    const enrichedPlanet = enrichPlanetWithCausalScience(planet, sys);
    sys.planets.push(enrichedPlanet);
    planetsById.set(enrichedPlanet.id, enrichedPlanet);
    planetsByGlyph.set(enrichedPlanet.glyphAddress, enrichedPlanet);
  }

  for (const sys of systems) {
    for (const p of sys.planets) {
      p.bodiesInSystem = sys.planets.length;
    }
  }

  return {
    universeId: uIdentity.id,
    universeName: universeNode?.name ?? 'Universo Alfa-001 (Origem)',
    compactCode: universeNode?.compactCode ?? 'u-000001',
    galaxyId,
    galaxyName: universeNode
      ? `Galáxia ${universeNode.name.split(' ')[0]} · G1`
      : 'Galáxia Euclides-Felis',
    systems,
    planetsById,
    planetsByGlyph,
  };
}

/**
 * Expande o catálogo base com:
 * 1) Sistemas procedurais gerados sob demanda para o setor galáctico atual (escala 2^64, 1..6 corpos).
 * 2) Mundos procedurais já explorados/salvos no save do jogador (reconstruídos pela seed64).
 */
export function buildExpandedUniverseCatalog(params: {
  baseCatalog: UniverseCatalog;
  sector: GalacticSectorCoords;
  exploredWorlds?: Record<string, ExploredWorldRecord>;
  universeNode?: UniverseGenealogyNode;
  autonomousFrontier?: readonly AutonomousFrontierRecord[];
}): UniverseCatalog {
  const { baseCatalog, sector, exploredWorlds, universeNode, autonomousFrontier } = params;
  const systems: StarSystemDefinition[] = [...baseCatalog.systems];
  const planetsById = new Map(baseCatalog.planetsById);
  const planetsByGlyph = new Map(baseCatalog.planetsByGlyph);
  const systemIds = new Set(systems.map((s) => s.id));

  // Camada 1 (Real NASA): Sistema Solar Real, TRAPPIST-1 e Próxima Centauri
  const nasaLayer = buildNasaRealSystems(universeNode);
  for (const sys of nasaLayer.systems) {
    if (!systemIds.has(sys.id)) {
      systems.push(sys);
      systemIds.add(sys.id);
    }
    for (const p of sys.planets) {
      if (!planetsById.has(p.id)) planetsById.set(p.id, p);
      if (!planetsByGlyph.has(p.glyphAddress)) planetsByGlyph.set(p.glyphAddress, p);
    }
  }

  // Reconstroi mundos procedurais salvos deste universo (sem ocupar espaço infinito)
  if (exploredWorlds) {
    for (const rec of Object.values(exploredWorlds)) {
      if (!rec || rec.universeId !== baseCatalog.universeId) continue;
      if (planetsById.has(rec.worldId)) continue;
      const parsed = parseSeed64Hex(rec.planetSeed64);
      if (parsed === null) continue;
      const { system } = resolveWorldBySeed64({
        seed64: parsed,
        universeNode,
        sceneCoordsOverride: rec.systemCoords,
      });
      if (!systemIds.has(system.id)) {
        systems.push(system);
        systemIds.add(system.id);
      }
      for (const p of system.planets) {
        if (!planetsById.has(p.id)) planetsById.set(p.id, p);
        if (!planetsByGlyph.has(p.glyphAddress)) planetsByGlyph.set(p.glyphAddress, p);
      }
    }
  }

  // Gera sistemas procedurais sob demanda para o setor galáctico atual
  const sectorSystems = generateSectorSystems64(sector, universeNode, 4);
  for (const sys of sectorSystems) {
    if (!systemIds.has(sys.id)) {
      systems.push(sys);
      systemIds.add(sys.id);
    }
    for (const p of sys.planets) {
      if (!planetsById.has(p.id)) planetsById.set(p.id, p);
      if (!planetsByGlyph.has(p.glyphAddress)) planetsByGlyph.set(p.glyphAddress, p);
    }
  }

  // Integra os sistemas estelares mais recentes gerados pelo motor autônomo contínuo 2^64
  if (autonomousFrontier && autonomousFrontier.length > 0) {
    for (const rec of autonomousFrontier.slice(0, 4)) {
      const parsed = parseSeed64Hex(rec.planetSeed64);
      if (parsed === null) continue;
      const { system } = resolveWorldBySeed64({
        seed64: parsed,
        universeNode,
        sceneCoordsOverride: rec.coordinates,
      });
      if (!systemIds.has(system.id)) {
        systems.push(system);
        systemIds.add(system.id);
      }
      for (const p of system.planets) {
        if (!planetsById.has(p.id)) planetsById.set(p.id, p);
        if (!planetsByGlyph.has(p.glyphAddress)) planetsByGlyph.set(p.glyphAddress, p);
      }
    }
  }

  return {
    ...baseCatalog,
    systems,
    planetsById,
    planetsByGlyph,
  };
}

export function resolveGlyphTarget(
  glyphCode: string,
  catalog: UniverseCatalog,
  universeNode?: UniverseGenealogyNode,
): PlanetDefinition | undefined {
  const normalized = glyphCode.trim().toUpperCase();
  const exact = catalog.planetsByGlyph.get(normalized);
  if (exact) return exact;
  if (/^[0-9A-F]{12}$/.test(normalized)) {
    const galaxyIdx = universeNode?.generationDepth ?? 0;
    const seed64 = glyph12ToSeed64(normalized, galaxyIdx);
    if (seed64 !== null) {
      return resolveWorldBySeed64({ seed64, universeNode }).planet;
    }
  }
  return undefined;
}
