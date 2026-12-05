/**
 * Contratos da Expansão Cósmica Tomas Vagabundo × No Man's Sky × MCR.
 * Alinhado à narrativa canônica do Mundo Virtual (PR #98, #104, #108, #109, #110, #112).
 */

import type { CosmicIdentity } from '../cosmology/cosmologyIdentity';
import type { OrganicFormId } from '../opening/openingFlow';

export const EXPANSION_SCHEMA_VERSION = 3 as const;

export type WorldId = string;
export type StarSystemId = string;
export type GalaxyId = string;

export interface WorldPoint {
  x: number;
  z: number;
}

export type WeatherState =
  | 'clear'
  | 'rain'
  | 'snow'
  | 'cold_wind'
  | 'freezing'
  | 'acid_warning'
  | 'acid_rain';

export type StarSpectralClass =
  | 'M5 Red Dwarf'
  | 'K5 Amber'
  | 'G2 Yellow'
  | 'F4 White-Gold'
  | 'E8 Emerald'
  | 'A2 Blue-White'
  | 'O1 Blue'
  | 'M2 Red Giant';

export type StarEvolutionStage =
  | 'Pré-Sequência'
  | 'Sequência Principal'
  | 'Subgigante'
  | 'Gigante Vermelha'
  | 'Anã Branca';

export interface StarProfile {
  spectralCode: string;
  spectralClass: StarSpectralClass;
  massSolar: number;
  luminositySolar: number;
  effectiveTempK: number;
  radiusSolar: number;
  ageGyr: number;
  evolutionStage: StarEvolutionStage;
  flareActivityIndex: number; // 0..1
  isBinary: boolean;
  companionSpectral?: string;
  companionLuminositySolar?: number;
  starColorHex: number;
  orbitArchitectureLabel: string;
  lunarArchitectureLabel: string;
}

export type PlanetInternalComposition =
  | 'Ferro-Silicato'
  | 'Basalto-Metálico'
  | 'Oceânico-Volátil'
  | 'Criogênico-Gelo'
  | 'Gigante H₂/He';

export interface PlanetPhysicalProfile {
  massEarth: number;
  radiusEarth: number;
  densityGcm3: number;
  gravityG: number;
  escapeVelocityKms: number;
  rotationPeriodHours: number;
  axialTiltDeg: number;
  tidallyLocked: boolean;
  magneticFieldGauss: number;
  internalComposition: PlanetInternalComposition;
  geologicalActivity: number; // 0..1
  isGasGiant: boolean;
}

export interface AtmosphereGasMix {
  nitrogen: number;
  oxygen: number;
  co2: number;
  methane: number;
  waterVapor: number;
  hydrogen: number;
  helium: number;
}

export type AtmosphereRetentionStatus =
  | 'Densa Retida'
  | 'Moderada Estável'
  | 'Rarefeita / Parcial'
  | 'Erodida por Vento Estelar'
  | 'Vácuo / Traço';

export interface AtmosphereProfile {
  gases: AtmosphereGasMix;
  pressureBar: number;
  airDensityKgM3: number;
  greenhouseDeltaK: number;
  retentionScore: number; // 0..1
  retentionStatus: AtmosphereRetentionStatus;
  radiationShieldingPct: number;
  cloudCoverPct: number;
  windSpeedKmh: number;
  precipitationKind: 'Nenhuma' | 'Chuva Líquida' | 'Neve / Cristais' | 'Chuva Ácida' | 'Chuva de Metano' | 'Tempestade de Amônia';
  stormIntensityPct: number;
  skyTopHex: number;
  skyHorizonHex: number;
  fogColorHex: number;
  dominantGasLabel: string;
}

export interface RegionalClimateBand {
  region: 'Equador' | 'Temperada' | 'Polar';
  minC: number;
  meanC: number;
  maxC: number;
}

export interface ClimateProfile {
  stellarFluxWm2: number;
  relativeInsolationEarth: number;
  bondAlbedo: number;
  equilibriumTempK: number;
  surfaceMeanTempK: number;
  surfaceMeanTempC: number;
  surfaceMinTempC: number;
  surfaceMaxTempC: number;
  seasonalSwingC: number;
  humidityPct: number;
  climateZoneLabel: string;
  regionalBands: RegionalClimateBand[];
}

export interface GeologyHydrologyProfile {
  liquidWaterPossible: boolean;
  oceanCoveragePct: number;
  iceCoveragePct: number;
  continentCount: number;
  tectonicIndex: number; // 0..1
  volcanismIndex: number; // 0..1
  craterDensity: number; // 0..1
  canyonDepthKm: number;
  caveNetworkRichness: number; // 0..1
  riverBasinCount: number;
  glacierCoveragePct: number;
  dominantTerrainFeature: string;
  liquidPhaseNote: string;
}

export type BiosphereSpeciesKind =
  | 'planta'
  | 'arvore'
  | 'fungo'
  | 'terrestre'
  | 'voador'
  | 'aquatico'
  | 'subterraneo'
  | 'extremofilo';

export interface ProceduralSpeciesEntry {
  id: string;
  name: string;
  kind: BiosphereSpeciesKind;
  habitat: string;
  diet: string;
  tempRangeC: [number, number];
  waterNeed: 'Nenhuma' | 'Baixa' | 'Moderada' | 'Total (Aquática)';
  adaptation: string;
}

export interface BiosphereProfile {
  inHabitableZone: boolean;
  habitableZoneStatus: 'Zona Quente (Interna)' | 'Zona Habitável' | 'Zona Fria (Externa)';
  habitabilityScore: number; // 0..100
  lifeProbability: number; // 0..1
  lifeExists: boolean;
  biodiversityIndex: number; // 0..1
  species: ProceduralSpeciesEntry[];
  limitingFactors: string[];
}

export type CivilizationFacilityKind =
  | 'povoado'
  | 'cidade'
  | 'base-cientifica'
  | 'estacao-mineracao'
  | 'ruinas-antigas'
  | 'instalacao-tecnologica'
  | 'transporte-orbital'
  | 'infraestrutura-subterranea';

export interface CivilizationProfile {
  hasCivilization: boolean;
  hasIntelligentLife: boolean;
  settlementType: string;
  developmentReason: string;
  facilities: CivilizationFacilityKind[];
  techTier: number;
}

export interface ScientificValidationCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface ScientificValidationReport {
  passed: boolean;
  checks: ScientificValidationCheck[];
  warnings: string[];
}

export type EconomyType = 'Mercantil' | 'Extração' | 'Científica' | 'Manufatura';
export type EconomyTier = 'Baixa' | 'Média' | 'Próspera';
export type ConflictLevel = 'Tranquilo' | 'Moderado' | 'Hostil';
export type SentinelActivity = 'Passivo' | 'Patrulha' | 'Agressivo';

export type BiomeArchetype =
  | 'planet-001-frontier'
  | 'quarantine-metropolis'
  | 'crystal-archipelago'
  | 'toxic-mire'
  | 'glacial-biodome'
  | 'obsidian-forge'
  | 'bioluminescent-canopy';

export type CivilizationEra =
  | 'Selvagem'
  | 'Posto Avançado'
  | 'Colônia'
  | 'Metrópole'
  | 'Ascendida';

export type SimulationScale = 'near' | 'distant' | 'cosmic';

export type ResourceId =
  | 'ferrite'
  | 'carbon'
  | 'crystal'
  | 'chromatic'
  | 'oxygen'
  | 'sodium'
  | 'wood'
  | 'stone'
  | 'planks';

export interface PlanetResourceProfile {
  primary: ResourceId;
  secondary: ResourceId;
  exotic: ResourceId;
}

export interface PlanetPalette {
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  ground: number;
  groundAccent: number;
  water: number;
  floraPrimary: number;
  crystalEmissive: number;
  sunColor: number;
}

export type UniverseLayer = 'nasa-real' | 'tomas-canon' | 'procedural-64';

export type WorldClass =
  | 'Rochoso'
  | 'Gigante Gasoso'
  | 'Gigante de Gelo'
  | 'Planeta Anão'
  | 'Lua Oceânica'
  | 'Exoplaneta Habitável'
  | 'Deserto Vulcânico'
  | 'Criogênico';

export interface PlanetDefinition {
  id: WorldId;
  systemId: StarSystemId;
  galaxyId: GalaxyId;
  universeId: string;
  universeLayer?: UniverseLayer;
  cosmicIdentity: CosmicIdentity;
  compactCode: string;
  seed128: string;
  /** Endereço/seed de 64 bits (16 caracteres hex, escala 2^64 estilo No Man's Sky). */
  seed64?: string;
  /** Quantidade de corpos celestes (1..6 entre planetas e luas) no sistema estelar deste mundo. */
  bodiesInSystem?: number;
  name: string;
  subtitle: string;
  description: string;
  /** Código de 12 glifos hexadecimais (0-F) compatível com Portal Estelar estilo NMS. */
  glyphAddress: string;
  biome: BiomeArchetype;
  worldClass?: WorldClass;
  availability: 'playable' | 'charted';
  spawn: WorldPoint;
  shipLandingPad: WorldPoint;
  portalPosition: WorldPoint;
  seed: number;
  weather: WeatherState;
  temperatureC: number;
  radiationLevel: number;
  toxicityLevel: number;
  sentinelActivity: SentinelActivity;
  civilizationEra: CivilizationEra;
  resources: PlanetResourceProfile;
  palette: PlanetPalette;
  orbitRadius: number;
  orbitSpeed: number;
  planetRadius: number;
  /** Parâmetros astrofísicos reais / orbitais (Camada NASA Eyes & JPL Horizons/SPICE). */
  naifId?: string;
  keplerian?: KeplerianElements;
  perihelionAu?: number;
  aphelionAu?: number;
  meanOrbitalVelocityKms?: number;
  distanceAu?: number;
  orbitalPeriodDays?: number;
  orbitalInclinationDeg?: number;
  gravityG?: number;
  escapeVelocityKms?: number;
  habitabilityScore?: number;
  nasaMissionTag?: string;
  isMoon?: boolean;
  parentPlanetName?: string;
  isCanonicalTomasWorld?: boolean;
  isProcedural64?: boolean;
  /** Perfis acoplados de simulação astronômica, física, atmosfera, clima, geologia e biosfera. */
  starProfile?: StarProfile;
  physical?: PlanetPhysicalProfile;
  atmosphere?: AtmosphereProfile;
  climate?: ClimateProfile;
  geology?: GeologyHydrologyProfile;
  biosphere?: BiosphereProfile;
  civilizationProfile?: CivilizationProfile;
  scientificValidation?: ScientificValidationReport;
}

export interface KeplerianElements {
  /** Semi-eixo maior a em Unidades Astronômicas (UA). */
  semiMajorAxisAu: number;
  /** Excentricidade orbital e (0 = circular, <1 = elipse). */
  eccentricity: number;
  /** Inclinação orbital i (graus). */
  inclinationDeg: number;
  /** Longitude do nó ascendente Ω (graus). */
  longitudeAscendingNodeDeg: number;
  /** Argumento do periélio ω (graus). */
  argumentPeriapsisDeg: number;
  /** Anomalia média M0 na Época J2000.0 (graus). */
  meanAnomalyEpochDeg: number;
  /** Período orbital T em dias terrestres. */
  orbitalPeriodDays: number;
}

export interface StarSystemDefinition {
  id: StarSystemId;
  galaxyId: GalaxyId;
  universeLayer?: UniverseLayer;
  cosmicIdentity: CosmicIdentity;
  seed64?: string;
  naifId?: string;
  name: string;
  spectralClass: StarSpectralClass;
  spectralTempK?: number;
  starColor: number;
  coordinates: { x: number; y: number; z: number };
  economyType: EconomyType;
  economyTier: EconomyTier;
  conflictLevel: ConflictLevel;
  dominantFaction:
    | 'Sociedade Cowila'
    | 'Clã dos Telhados'
    | 'Autônomos de Cristal'
    | 'Comissão Científica';
  planets: PlanetDefinition[];
  warpDistanceLy: number;
  stellarLuminosityLsun?: number;
  habitableZoneAu?: { inner: number; outer: number };
  distanceFromEarthLy?: number;
  isProcedural64?: boolean;
  starProfile?: StarProfile;
  lunarSystemSignature?: string;
}

export type DiscoveryKind = 'flora' | 'mineral' | 'fauna' | 'landmark' | 'phenomenon';

export interface DiscoveryEntry {
  id: string;
  worldId: WorldId;
  worldName: string;
  compactCode: string;
  kind: DiscoveryKind;
  name: string;
  scientificName: string;
  notes: string;
  discoveredBy: string;
  /** Regra do Plano Mestre: Descoberta privada nunca se torna pública sem autorização do jogador. */
  visibility: 'private' | 'public';
  unlocksFormId?: OrganicFormId;
  rewardCredits: number;
  rewardResource: ResourceId;
  rewardAmount: number;
  scannedAt: number;
}

export interface WorldProgress {
  visited: boolean;
  playerPosition: WorldPoint;
  unlockedPortalIds: string[];
  discoveriesCount: number;
  lastTickProcessed: number;
}

export interface GalacticSectorCoords {
  galaxyIndex: number;
  x: number;
  y: number;
  z: number;
}

export interface ExploredWorldRecord {
  worldId: WorldId;
  universeId: string;
  universeName: string;
  galaxyIndex: number;
  systemId: StarSystemId;
  systemName: string;
  systemSeed64: string;
  planetSeed64: string;
  bodyIndex: number;
  bodiesInSystem: number;
  glyphAddress: string;
  compactCode: string;
  worldName: string;
  biome: BiomeArchetype;
  isMoon: boolean;
  systemCoords: { x: number; y: number; z: number };
  discoveredAt: number;
  lastVisitedAt: number;
  visitCount: number;
}

export interface WorldReturnAnchor {
  worldId: WorldId;
  position: WorldPoint;
  portalId: string;
}

export type AutonomousAstroKind =
  | 'quasar'
  | 'black-hole'
  | 'white-hole'
  | 'constellation'
  | 'comet'
  | 'meteor'
  | 'nebula'
  | 'pulsar'
  | 'asteroid-belt';

export interface AutonomousAstroRecord {
  id: string;
  name: string;
  kind: AutonomousAstroKind;
  universeId: string;
  galaxyIndex: number;
  seed64: string;
  coordinates: { x: number; y: number; z: number };
  colorHex: number;
  luminositySolar: number;
  discoveredAt: number;
  /** Deslocamentos locais 3D das estrelas que compõem constelações procedurais. */
  constellationStars?: Array<{ x: number; y: number; z: number }>;
}

export type GovernanceLaw = 'cientifica' | 'expansao' | 'ecologica';

export interface CombatLogStats {
  battlesWon: number;
  peacefulPacifications: number;
  retreats: number;
  lastEnemyName?: string;
}

export type DeepSpaceCategory =
  | 'Estrela Distante'
  | 'Supergigante'
  | 'Aglomerado Estelar'
  | 'Nebulosa Profunda'
  | 'Galáxia Satélite'
  | 'Campo Profundo JWST'
  | 'Superaglomerado';

export interface DeepSpaceCatalogObject {
  id: string;
  name: string;
  category: DeepSpaceCategory;
  spectralClass: string;
  universeId: string;
  galaxyIndex: number;
  seed64: string;
  coordinates: { x: number; y: number; z: number };
  colorHex: number;
  distanceLy: number;
  luminositySolar: number;
  visualRadius: number;
}

export interface NasaSpacecraftProbe {
  id: string;
  naifId: number;
  name: string;
  missionClass:
    | 'Heliofísica'
    | 'Observatório L2'
    | 'Orbitador Planetário'
    | 'Corpos Menores'
    | 'Espaço Interestelar';
  status: 'Ativa · DSN' | 'Cruzeiro' | 'Interestelar';
  targetSystemId: string;
  targetBodyName: string;
  dsnStation: 'Goldstone · DSS-14' | 'Madrid · DSS-63' | 'Canberra · DSS-43';
  keplerian: KeplerianElements;
  distanceAu: number;
  speedKms: number;
  colorHex: number;
  summary: string;
}

export type SpaceTrackableTarget =
  | { kind: 'planet'; id: string; planet: PlanetDefinition; system: StarSystemDefinition }
  | { kind: 'star-system'; id: string; system: StarSystemDefinition }
  | { kind: 'astro'; id: string; astro: AutonomousAstroRecord }
  | { kind: 'deep-star'; id: string; deepObject: DeepSpaceCatalogObject }
  | { kind: 'probe'; id: string; probe: NasaSpacecraftProbe; system: StarSystemDefinition }
  | { kind: 'ship'; id: 'active-ship'; name: string; planet: PlanetDefinition; system: StarSystemDefinition };

export interface SpaceTrackerTelemetry {
  cameraDistance: number;
  cameraPosition: { x: number; y: number; z: number };
  targetPosition: { x: number; y: number; z: number };
  trackingLocked: boolean;
  scaleLabel: string;
  simEpochIso?: string;
  simDaysJ2000?: number;
}

export interface AutonomousFrontierRecord {
  systemSeed64: string;
  planetSeed64: string;
  universeId: string;
  galaxyIndex: number;
  systemName: string;
  leadWorldName: string;
  bodiesCount: number;
  glyphAddress: string;
  coordinates: { x: number; y: number; z: number };
  generatedAt: number;
}

export interface AutonomousExpansionState {
  enabled: boolean;
  intervalMs: number;
  cursorSeed64: string;
  tickCount: number;
  totalUniversesExpanded: number;
  totalGalaxiesCharted: number;
  totalSystemsGenerated: number;
  totalAstrosGenerated: number;
  totalWorldsGenerated: number;
  currentGalaxyIndex: number;
  currentSector: GalacticSectorCoords;
  recentFrontier: AutonomousFrontierRecord[];
  recentAstros: AutonomousAstroRecord[];
  lastEventSummary: string;
  /** Timestamp do último ciclo 24/7 (permite catch-up contínuo ao retomar sessão). */
  lastTickTimestampMs?: number;
  totalLunarSystemsGenerated?: number;
  totalRealitiesGenerated?: number;
  totalBigBangsGenerated?: number;
  totalBlackHolesGenerated?: number;
  totalWhiteHolesGenerated?: number;
  totalQuasarsGenerated?: number;
  totalConstellationsGenerated?: number;
  totalCometsGenerated?: number;
  totalMeteorsGenerated?: number;
  /** Quantidade acumulada (em trilhões) de possibilidades de mundos/realidades varridas no espaço 2^64. */
  trillionPossibilitiesScanned?: number;
  workerActive?: boolean;
}

export interface WorldTravelSaveState {
  activeWorldId: WorldId;
  worlds: Record<WorldId, WorldProgress>;
  exploredWorlds?: Record<WorldId, ExploredWorldRecord>;
  currentSector?: GalacticSectorCoords;
  returnAnchor?: WorldReturnAnchor;
}

export type AgentProfession =
  | 'engineer'
  | 'worker'
  | 'agent'
  | 'farmer'
  | 'lumberjack'
  | 'miner'
  | 'carpenter'
  | 'merchant';

export type ConstructionProjectStatus =
  | 'proposed'
  | 'validated'
  | 'active'
  | 'completed'
  | 'rejected';

export interface ConstructionModule {
  assetId: string;
  position: { x: number; z: number; sectorId: string };
  rotationY: number;
}

export interface ConstructionProject {
  id: string;
  name: string;
  status: ConstructionProjectStatus;
  worldId: WorldId;
  sectorId: string;
  modules: ConstructionModule[];
  requiredResources: Partial<Record<ResourceId, number>>;
  taskIds: string[];
  createdByAgentId: string;
  createdAtTick: number;
  completedTasks: number;
  version: number;
}

export interface ReadyConstructionPlacement {
  projectId: string;
  placementIndex: number;
  assetId: string;
  worldId: WorldId;
  sectorId: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface WorldContentPackage {
  manifest: {
    schemaVersion: 1;
    contentId: string;
    contentVersion: number;
    worldId: string;
    compactCode: string;
    scenarioTemplateId: string;
    minimumEngineVersion: string;
    moduleCount: number;
    glyphAddress: string;
  };
  district: {
    projectId: string;
    name: string;
    sectorId: string;
    createdAtTick: number;
  };
  placements: Array<{
    placementId: string;
    assetId: string;
    x: number;
    z: number;
    rotationY: number;
  }>;
  provenance: {
    createdByAgentId: string;
    sourceProjectVersion: number;
    sourceTaskIds: string[];
  };
}

export interface TomasPlayerTelemetry {
  health: number;
  maxHealth: number;
  hazardShield: number;
  maxHazardShield: number;
  oxygen: number;
  maxOxygen: number;
  stamina: number;
  maxStamina: number;
  warmth: number;
  maxWarmth: number;
  level: number;
  stars: number;
  rankTitle: string;
  credits: number;
  nanites: number;
  activeFormId: OrganicFormId;
  unlockedForms: OrganicFormId[];
  inventory: Record<ResourceId, number>;
}
