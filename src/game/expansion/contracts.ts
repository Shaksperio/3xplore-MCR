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

export type StarSpectralClass = 'G2 Yellow' | 'K5 Amber' | 'E8 Emerald' | 'O1 Blue' | 'M8 Red Dwarf' | 'M5 Red Dwarf';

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

export interface AstronomicalDataProvenance {
  origin: 'observational-catalog' | 'procedural' | 'fictional-mcr';
  sourceId: string;
  sourceUrl?: string;
  validation: 'curated-unverified' | 'deterministic-generated' | 'design-canon';
  referenceEpoch?: string;
  coordinateFrame: 'visualization-local' | 'heliocentric-ecliptic' | 'catalog-sky' | 'procedural-galactic-grid' | 'mcr-logical-space';
  limitations: string[];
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
  dataProvenance?: AstronomicalDataProvenance;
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
  dataProvenance?: AstronomicalDataProvenance;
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
  | 'nebula'
  | 'pulsar'
  | 'asteroid-belt';

export interface AutonomousAstroRecord {
  dataProvenance?: AstronomicalDataProvenance;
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
}

export type DeepSpaceCategory =
  | 'Galáxia'
  | 'Estrela Distante'
  | 'Supergigante'
  | 'Aglomerado Estelar'
  | 'Nebulosa Profunda'
  | 'Galáxia Satélite'
  | 'Campo Profundo JWST'
  | 'Superaglomerado';

export interface DeepSpaceCatalogObject {
  dataProvenance?: AstronomicalDataProvenance;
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
