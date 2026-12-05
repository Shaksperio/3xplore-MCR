import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Eye,
  Focus,
  Globe2,
  Hammer,
  Map as MapIcon,
  Menu,
  Pickaxe,
  PlaneLanding,
  PlaneTakeoff,
  Rocket,
  Search,
  Sparkles,
  Swords,
  UserCheck,
  Volume2,
  VolumeX,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AtbCombatModal } from './components/AtbCombatModal';
import { CatalogMorphsPanel } from './components/CatalogMorphsPanel';
import { CharacterSelectionScreen } from './components/CharacterSelectionScreen';
import { CowilaSocietyPanel } from './components/CowilaSocietyPanel';
import { FleetPortalPanel } from './components/FleetPortalPanel';
import { MasterPlanGovernancePanel } from './components/MasterPlanGovernancePanel';
import { PlanetControlPanel } from './components/PlanetControlPanel';
import { SpacecraftDiagnosticsPanel } from './components/SpacecraftDiagnosticsPanel';
import {
  SpaceViewport,
  type GalaxyZoomCommand,
  type TouchControlState,
  type ViewportMode,
} from './components/SpaceViewport';
import {
  applyBuildCostDiscount,
  computeCharacterGameplayBonuses,
  getCharacterClassDef,
  getEnvironmentalSuitDef,
  type CharacterProfile,
} from './game/characters/core/characterTypes';
import { createDefaultCharacterProfile } from './game/characters/creator/characterCreator';
import { computeEnvironmentalSuitMitigation } from './game/characters/integration/characterAdapters';
import {
  createAtbEncounter,
  type AtbCombatState,
  type AtbContextKind,
} from './game/combat/atbCombat';
import {
  createCosmicGenerationDescriptor,
  createCosmicIdentity,
  formatCompactCosmicCode,
} from './game/cosmology/cosmologyIdentity';
import {
  createInitialMcrState,
  reinforceCowilaEternalVoidShield,
  toggleDualGravityPrototype,
  triggerMcrBounce,
  triggerMcrSuperBlast,
  type McrCosmologyState,
  type UniverseGenealogyNode,
} from './game/cosmology/mcrEngine';
import {
  advancePlanetEcology,
  createInitialPlanetEcology,
  type PlanetEcologyState,
} from './game/ecology/ecologyEngine';
import type {
  AutonomousAstroRecord,
  AutonomousExpansionState,
  CombatLogStats,
  ConstructionModule,
  DeepSpaceCatalogObject,
  DiscoveryEntry,
  ExploredWorldRecord,
  GalacticSectorCoords,
  GovernanceLaw,
  NasaSpacecraftProbe,
  PlanetDefinition,
  ReadyConstructionPlacement,
  ResourceId,
  SpaceTrackableTarget,
  SpaceTrackerTelemetry,
  StarSystemDefinition,
  TomasPlayerTelemetry,
  WorldTravelSaveState,
} from './game/expansion/contracts';
import {
  catchUpAutonomousExpansion24h,
  createInitialAutonomousExpansionState,
  stepAutonomousExpansion64,
} from './game/expansion/autonomousExpansion64';
import {
  advanceWorldSocietyTicks,
  createInitialWorldSociety,
  executeMarketTrade,
  proposeAndStartExpansion,
  setSocietyGovernanceLaw,
  type PlanetMarketQuote,
  type WorldSocietyState,
} from './game/expansion/cowilaCosmicPlanner';
import { EXPANDED_MODULE_CATALOG, getModuleDef } from './game/expansion/expandedCatalog';
import {
  buildExploredWorldRecord,
  formatPlanetQuantumCoord,
  formatQuantumCoordString,
  parseQuantumJumpInput,
  parseSeed64Hex,
  pickRandomSeed64,
  resolveWorldBySeed64,
} from './game/expansion/procedural64Engine';
import {
  buildExpandedUniverseCatalog,
  buildProceduralUniverse,
  getBiomeLabel,
  type UniverseCatalog,
} from './game/expansion/proceduralUniverse';
import {
  applyOpeningEvent,
  createOpeningProgress,
  evaluateMilestones,
  getOpeningStepPrompt,
  getOrganicFormDef,
  type OpeningProgress,
  type OrganicFormId,
} from './game/opening/openingFlow';
import {
  DEFAULT_AAA_GRAPHICS_SETTINGS,
  probeGraphicsCapabilities,
  qualityPresetToCngMode,
  resolveAaaGraphicsProfile,
  stepDownQualityPreset,
  type AaaGraphicsSettings,
  type CngMode,
} from './game/rendering/cng';
import {
  clearSavedGameState,
  exportSaveSnapshotJson,
  importSaveSnapshotJson,
  loadSavedGameState,
  saveGameState,
} from './game/saves/saveStore';
import { buildDeepSpaceCatalog } from './game/space/deepSpaceCatalog';
import {
  calculateOrbitalMissionPlan,
  formatDsnLatency,
  NASA_EYES_SPACECRAFT_PROBES,
} from './game/space/nasaAstrophysics';
import {
  kelvinToCelsius,
  type PropulsionMode,
  type SpacecraftSimulationState,
} from './game/space/spacecraftPhysics';
import {
  createInitialSpacecraftState,
  dispatchFleetExpedition,
  repairSpacecraftState,
  SPACECRAFT_CLASS_CATALOG,
  switchSpacecraftClass,
  type FleetExpedition,
  type FleetMissionKind,
  type SpacecraftClassId,
  type SpacecraftState,
  type TechNodeDefinition,
} from './game/space/spacecraftSystem';
import { cosmicAudio } from './game/three/audio';

type AppTab = 'explore' | 'planet' | 'fleet' | 'catalog' | 'cowila' | 'masterplan';

const INITIAL_TELEMETRY: TomasPlayerTelemetry = {
  health: 100,
  maxHealth: 100,
  hazardShield: 100,
  maxHazardShield: 100,
  oxygen: 100,
  maxOxygen: 100,
  stamina: 100,
  maxStamina: 100,
  warmth: 95,
  maxWarmth: 100,
  level: 1,
  stars: 0,
  rankTitle: 'Explorador Androide Híbrido',
  credits: 450,
  nanites: 60,
  activeFormId: 'android',
  unlockedForms: ['android'],
  inventory: {
    ferrite: 95,
    carbon: 80,
    crystal: 30,
    chromatic: 25,
    oxygen: 60,
    sodium: 45,
    wood: 25,
    stone: 25,
    planks: 12,
  },
};

function createFreshSocieties(catalog: UniverseCatalog): Record<string, WorldSocietyState> {
  const map: Record<string, WorldSocietyState> = {};
  catalog.planetsById.forEach((planet) => {
    map[planet.id] = createInitialWorldSociety(planet);
  });
  return map;
}

function createFreshTravelState(
  catalog: UniverseCatalog,
  universeName: string,
): WorldTravelSaveState {
  const startId = catalog.planetsById.has('planet-001') ? 'planet-001' : 'quarantine-city';
  const startPlanet = catalog.planetsById.get(startId)!;
  const startSystem =
    catalog.systems.find((s) => s.id === startPlanet.systemId) ?? catalog.systems[0];
  return {
    activeWorldId: startId,
    currentSector: { galaxyIndex: 0, x: 0, y: 0, z: 0 },
    worlds: {
      [startId]: {
        visited: true,
        playerPosition: { ...startPlanet.spawn },
        unlockedPortalIds: ['portal-origin'],
        discoveriesCount: 0,
        lastTickProcessed: 1,
      },
    },
    exploredWorlds: {
      [startId]: buildExploredWorldRecord(startPlanet, startSystem, universeName),
    },
  };
}

export default function App() {
  const capabilities = useMemo(() => probeGraphicsCapabilities(), []);
  const initialMcr = useMemo(() => createInitialMcrState(), []);
  const initialRootNode = initialMcr.universes[initialMcr.activeUniverseId];
  const initialUniverse = useMemo(
    () => buildProceduralUniverse(initialRootNode),
    [initialRootNode],
  );

  const savedBoot = useMemo(() => {
    const defaults = {
      cngMode: 'auto' as CngMode,
      opening: createOpeningProgress(true),
      telemetry: INITIAL_TELEMETRY,
      spacecraft: createInitialSpacecraftState(),
      travelState: createFreshTravelState(initialUniverse, initialRootNode.name),
      mcr: initialMcr,
      exploredUniverseIds: [initialMcr.activeUniverseId],
      autonomous: createInitialAutonomousExpansionState(),
      discoveries: [] as DiscoveryEntry[],
      societiesByWorld: createFreshSocieties(initialUniverse),
      ecologyByWorld: {} as Record<string, PlanetEcologyState>,
      fleetExpeditions: [] as FleetExpedition[],
      combatStats: { battlesWon: 0, peacefulPacifications: 0, retreats: 0 } as CombatLogStats,
      characterProfile: createDefaultCharacterProfile(),
      savedCharacters: [] as CharacterProfile[],
      aaaGraphics: DEFAULT_AAA_GRAPHICS_SETTINGS,
    };
    const loaded = loadSavedGameState(defaults) ?? { ...defaults, schemaVersion: 3, savedAt: 0 };
    if (loaded.autonomous?.enabled && loaded.savedAt > 0) {
      const caught = catchUpAutonomousExpansion24h({
        state: loaded.autonomous,
        mcr: loaded.mcr,
        societiesByWorld: loaded.societiesByWorld,
        knownPlanets: initialUniverse.planetsById.values(),
        exploredUniverseIds: loaded.exploredUniverseIds ?? [loaded.mcr.activeUniverseId],
        activeWorldId: loaded.travelState.activeWorldId,
      });
      return {
        ...loaded,
        autonomous: caught.nextAutonomous,
        mcr: caught.nextMcr,
        societiesByWorld: caught.nextSocietiesByWorld,
      };
    }
    return loaded;
  }, [initialMcr, initialRootNode.name, initialUniverse]);

  const [activeTab, setActiveTab] = useState<AppTab>('explore');
  const [viewportSubMode, setViewportSubMode] = useState<ViewportMode>('planet');
  const [cngMode, setCngMode] = useState<CngMode>(savedBoot.cngMode);
  const [aaaGraphics, setAaaGraphics] = useState<AaaGraphicsSettings>(
    savedBoot.aaaGraphics ?? DEFAULT_AAA_GRAPHICS_SETTINGS,
  );
  const [characterProfile, setCharacterProfile] = useState<CharacterProfile>(
    () => savedBoot.characterProfile ?? createDefaultCharacterProfile(),
  );
  const [savedCharacters, setSavedCharacters] = useState<CharacterProfile[]>(
    () => savedBoot.savedCharacters ?? [],
  );
  const [characterScreenOpen, setCharacterScreenOpen] = useState<boolean>(
    () => savedBoot.savedAt === 0,
  );
  const [suitWarning, setSuitWarning] = useState<string | null>(null);
  const lowFpsStreakRef = useRef(0);
  const [mcr, setMcr] = useState<McrCosmologyState>(savedBoot.mcr);
  const [exploredUniverseIds, setExploredUniverseIds] = useState<string[]>(
    savedBoot.exploredUniverseIds ?? [savedBoot.mcr.activeUniverseId],
  );
  const [autonomous, setAutonomous] = useState<AutonomousExpansionState>(
    savedBoot.autonomous ?? createInitialAutonomousExpansionState(),
  );
  const [opening, setOpening] = useState<OpeningProgress>(savedBoot.opening);
  const [telemetry, setTelemetry] = useState<TomasPlayerTelemetry>(savedBoot.telemetry);
  const [spacecraft, setSpacecraft] = useState<SpacecraftState>(savedBoot.spacecraft);
  const [travelState, setTravelState] = useState<WorldTravelSaveState>(savedBoot.travelState);
  const [discoveries, setDiscoveries] = useState<DiscoveryEntry[]>(savedBoot.discoveries);
  const [societiesByWorld, setSocietiesByWorld] = useState<Record<string, WorldSocietyState>>(
    savedBoot.societiesByWorld,
  );
  const [ecologyByWorld, setEcologyByWorld] = useState<Record<string, PlanetEcologyState>>(
    savedBoot.ecologyByWorld ?? {},
  );
  const [fleetExpeditions, setFleetExpeditions] = useState<FleetExpedition[]>(
    savedBoot.fleetExpeditions ?? [],
  );
  const [combatStats, setCombatStats] = useState<CombatLogStats>(
    savedBoot.combatStats ?? { battlesWon: 0, peacefulPacifications: 0, retreats: 0 },
  );
  const [activeCombat, setActiveCombat] = useState<AtbCombatState | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(
    savedBoot.savedAt > 0 ? savedBoot.savedAt : null,
  );

  const [visorActive, setVisorActive] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<'chase' | 'orbit' | 'top'>('chase');
  const [cameraPresetTrigger, setCameraPresetTrigger] = useState(0);
  const [galaxyFocusSystemId, setGalaxyFocusSystemId] = useState<string | null>(null);
  const [galaxyFocusTrigger, setGalaxyFocusTrigger] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hudExpanded, setHudExpanded] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 768 : true),
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickBuildOpen, setQuickBuildOpen] = useState(false);
  const [selectedQuickModule, setSelectedQuickModule] = useState<string>('module_bio_dome');
  const [galaxySelection, setGalaxySelection] = useState<PlanetDefinition | null>(null);
  const [galaxyAstroSelection, setGalaxyAstroSelection] = useState<AutonomousAstroRecord | null>(null);
  const [deepCatalogSelection, setDeepCatalogSelection] = useState<DeepSpaceCatalogObject | null>(null);
  const [nasaProbeSelection, setNasaProbeSelection] = useState<NasaSpacecraftProbe | null>(null);
  const [trackedTarget, setTrackedTarget] = useState<SpaceTrackableTarget | null>(null);
  const [trackingEnabled, setTrackingEnabled] = useState(true);
  const [simTimeSpeedDaysPerSec, setSimTimeSpeedDaysPerSec] = useState<number>(1);
  const [resetEpochNonce, setResetEpochNonce] = useState<number>(0);
  const [spaceTrackerTelemetry, setSpaceTrackerTelemetry] = useState<SpaceTrackerTelemetry | null>(null);
  const [galaxyZoomCommand, setGalaxyZoomCommand] = useState<GalaxyZoomCommand | null>(null);
  const [spaceSearchQuery, setSpaceSearchQuery] = useState('');
  const [spaceSearchOpen, setSpaceSearchOpen] = useState(false);
  const [quantumDrawerOpen, setQuantumDrawerOpen] = useState(false);
  const [quantumCoordInput, setQuantumCoordInput] = useState('');
  const [quantumDirFilter, setQuantumDirFilter] = useState<
    'systems' | 'planets' | 'astros' | 'galaxies' | 'universes'
  >('systems');
  const [sheltered, setSheltered] = useState(false);
  const [nearShip, setNearShip] = useState(true);
  const [muted, setMuted] = useState(false);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [jetActive, setJetActive] = useState(false);
  const touchInputRef = useRef<TouchControlState>({ moveX: 0, moveZ: 0, jetpack: false });
  const joyPointerIdRef = useRef<number | null>(null);
  const joystickRef = useRef<HTMLDivElement | null>(null);
  const [playerCoords, setPlayerCoords] = useState<{ x: number; z: number }>({ x: 0, z: 4 });
  const [flightNearest, setFlightNearest] = useState<{
    planet: PlanetDefinition | null;
    dist: number;
    speed: number;
  }>({ planet: null, dist: 99, speed: 0 });
  const [flightSimTelemetry, setFlightSimTelemetry] = useState<SpacecraftSimulationState | null>(null);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [propulsionMode, setPropulsionMode] = useState<PropulsionMode>('chemical');
  const [fpsStats, setFpsStats] = useState<{ fps: number; ms: number }>({ fps: 60, ms: 16.7 });
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'success' | 'warn' } | null>(
    null,
  );

  const characterBonuses = useMemo(
    () => computeCharacterGameplayBonuses(characterProfile),
    [characterProfile],
  );

  const cngProfile = useMemo(
    () => resolveAaaGraphicsProfile(aaaGraphics, capabilities),
    [aaaGraphics, capabilities],
  );

  const activeUniverseNode = mcr.universes[mcr.activeUniverseId];
  const currentSector: GalacticSectorCoords = useMemo(
    () =>
      travelState.currentSector ?? {
        galaxyIndex: activeUniverseNode.generationDepth,
        x: 0,
        y: 0,
        z: 0,
      },
    [activeUniverseNode.generationDepth, travelState.currentSector],
  );

  const baseUniverse = useMemo(
    () => buildProceduralUniverse(activeUniverseNode),
    [activeUniverseNode],
  );

  const universe = useMemo(
    () =>
      buildExpandedUniverseCatalog({
        baseCatalog: baseUniverse,
        sector: currentSector,
        exploredWorlds: travelState.exploredWorlds,
        universeNode: activeUniverseNode,
        autonomousFrontier: autonomous.recentFrontier,
      }),
    [
      activeUniverseNode,
      autonomous.recentFrontier,
      baseUniverse,
      currentSector,
      travelState.exploredWorlds,
    ],
  );

  const activePlanet =
    universe.planetsById.get(travelState.activeWorldId) ??
    universe.planetsById.get('planet-001') ??
    Array.from(universe.planetsById.values())[0];

  const activeSystem =
    universe.systems.find((s) => s.id === activePlanet.systemId) ?? universe.systems[0];

  const activeUniverseIndex = useMemo(() => {
    const idx = mcr.universeOrder.indexOf(activeUniverseNode.universeId);
    if (idx >= 0) return idx + 1;
    const m = activeUniverseNode.compactCode.match(/u-(\d+)/i);
    return m ? Math.max(1, parseInt(m[1], 10)) : 1;
  }, [activeUniverseNode.compactCode, activeUniverseNode.universeId, mcr.universeOrder]);

  const activeQuantumCoord = useMemo(
    () => formatPlanetQuantumCoord(activePlanet, activeUniverseIndex),
    [activePlanet, activeUniverseIndex],
  );

  const galaxySelectionSystem: StarSystemDefinition | null = useMemo(() => {
    if (!galaxySelection) return null;
    return (
      universe.systems.find((s) => s.id === galaxySelection.systemId) ??
      (galaxySelection.seed64
        ? resolveWorldBySeed64({
            seed64: BigInt(`0x${galaxySelection.seed64}`),
            universeNode: activeUniverseNode,
          }).system
        : activeSystem)
    );
  }, [activeSystem, activeUniverseNode, galaxySelection, universe.systems]);

  const galaxySelectionPlan = useMemo(() => {
    if (!galaxySelection || !galaxySelectionSystem) return null;
    return calculateOrbitalMissionPlan({
      origin: activePlanet,
      destination: galaxySelection,
      originSystem: activeSystem,
      destinationSystem: galaxySelectionSystem,
      spacecraft,
      viaPortal: false,
    });
  }, [activePlanet, activeSystem, galaxySelection, galaxySelectionSystem, spacecraft]);

  const exploredUniverses = useMemo(
    () =>
      exploredUniverseIds
        .map((id) => mcr.universes[id])
        .filter((u): u is NonNullable<typeof u> => Boolean(u)),
    [exploredUniverseIds, mcr.universes],
  );

  const allUniverseNodes = useMemo(
    () =>
      mcr.universeOrder
        .map((id) => mcr.universes[id])
        .filter((u): u is UniverseGenealogyNode => Boolean(u)),
    [mcr.universeOrder, mcr.universes],
  );

  const directoryAstros = useMemo(() => {
    const statics: AutonomousAstroRecord[] = [
      {
        id: 'astro-static-sgr-a',
        name: 'Buraco Negro Sagitário-Alfa',
        kind: 'black-hole',
        universeId: activeUniverseNode.universeId,
        galaxyIndex: currentSector.galaxyIndex,
        seed64: '000000000000A001',
        coordinates: { x: -4, y: 2, z: -20 },
        colorHex: 0xf97316,
        luminositySolar: 4.1e6,
        discoveredAt: 1,
      },
      {
        id: 'astro-static-lyra-x9',
        name: 'Quasar Lyra-X9',
        kind: 'quasar',
        universeId: activeUniverseNode.universeId,
        galaxyIndex: currentSector.galaxyIndex,
        seed64: '000100020003B009',
        coordinates: { x: -34, y: 9, z: 22 },
        colorHex: 0x38bdf8,
        luminositySolar: 2.8e11,
        discoveredAt: 1,
      },
      {
        id: 'astro-static-cygnus-v2',
        name: 'Pulsar Cygnus-V2',
        kind: 'pulsar',
        universeId: activeUniverseNode.universeId,
        galaxyIndex: currentSector.galaxyIndex,
        seed64: '0002FFE00014C002',
        coordinates: { x: 38, y: -6, z: -28 },
        colorHex: 0xa78bfa,
        luminositySolar: 5200,
        discoveredAt: 1,
      },
      {
        id: 'astro-static-carina-prime',
        name: 'Quasar Carina-Prime',
        kind: 'quasar',
        universeId: activeUniverseNode.universeId,
        galaxyIndex: currentSector.galaxyIndex,
        seed64: '00030018FFD0D004',
        coordinates: { x: 10, y: 12, z: 42 },
        colorHex: 0xf472b6,
        luminositySolar: 1.9e11,
        discoveredAt: 1,
      },
      {
        id: 'astro-static-aurion-wh',
        name: 'Buraco Branco Aurion-WH1',
        kind: 'white-hole',
        universeId: activeUniverseNode.universeId,
        galaxyIndex: currentSector.galaxyIndex,
        seed64: '00040020FFE8E101',
        coordinates: { x: -24, y: 14, z: -36 },
        colorHex: 0xe0f2fe,
        luminositySolar: 34000,
        discoveredAt: 1,
      },
      {
        id: 'astro-static-lyra-felis-cst',
        name: 'Constelação Lyra-Felis',
        kind: 'constellation',
        universeId: activeUniverseNode.universeId,
        galaxyIndex: currentSector.galaxyIndex,
        seed64: '000500150022C202',
        coordinates: { x: 28, y: 16, z: 26 },
        colorHex: 0xfde047,
        luminositySolar: 4120,
        discoveredAt: 1,
        constellationStars: [
          { x: -1.9, y: 0.6, z: -0.7 },
          { x: -0.3, y: 1.5, z: 0.8 },
          { x: 1.4, y: 0.9, z: 1.2 },
          { x: 2.0, y: -0.7, z: -0.5 },
          { x: 0.2, y: -1.4, z: -1.1 },
        ],
      },
      {
        id: 'astro-static-halley-cmt',
        name: 'Cometa Halley-2061',
        kind: 'comet',
        universeId: activeUniverseNode.universeId,
        galaxyIndex: currentSector.galaxyIndex,
        seed64: '00060004FFFA0303',
        coordinates: { x: -18, y: -7, z: 32 },
        colorHex: 0x67e8f9,
        luminositySolar: 8.5,
        discoveredAt: 1,
      },
      {
        id: 'astro-static-perseid-mtr',
        name: 'Meteoro Perseidas-M4',
        kind: 'meteor',
        universeId: activeUniverseNode.universeId,
        galaxyIndex: currentSector.galaxyIndex,
        seed64: '0007FFF000120404',
        coordinates: { x: 24, y: -9, z: -12 },
        colorHex: 0xfb923c,
        luminositySolar: 0.95,
        discoveredAt: 1,
      },
    ];
    return [...statics, ...autonomous.recentAstros];
  }, [activeUniverseNode.universeId, autonomous.recentAstros, currentSector.galaxyIndex]);

  const deepSpaceObjects = useMemo(
    () => buildDeepSpaceCatalog(activeUniverseNode.universeId, currentSector.galaxyIndex, 156),
    [activeUniverseNode.universeId, currentSector.galaxyIndex],
  );

  const spaceSearchResults = useMemo(() => {
    const q = spaceSearchQuery.trim().toLowerCase();
    const entries: Array<{
      id: string;
      label: string;
      subtitle: string;
      badge: string;
      target: SpaceTrackableTarget;
    }> = [];

    entries.push({
      id: 'ship-active',
      label: `Nave Alfa (${activePlanet.name})`,
      subtitle: `Em órbita · ${activeSystem.name}`,
      badge: 'Nave',
      target: {
        kind: 'ship',
        id: 'active-ship',
        name: 'Nave Alfa',
        planet: activePlanet,
        system: activeSystem,
      },
    });

    for (const sys of universe.systems) {
      entries.push({
        id: `search-sys-${sys.id}`,
        label: sys.name,
        subtitle: `${sys.spectralClass} · (${sys.coordinates.x}, ${sys.coordinates.y}, ${sys.coordinates.z})`,
        badge: 'Estrela',
        target: { kind: 'star-system', id: sys.id, system: sys },
      });
      for (const p of sys.planets) {
        entries.push({
          id: `search-planet-${p.id}`,
          label: p.name,
          subtitle: `${getBiomeLabel(p.biome)} · ${sys.name}`,
          badge: p.isMoon ? 'Lua' : 'Planeta',
          target: { kind: 'planet', id: p.id, planet: p, system: sys },
        });
      }
    }

    const solarSys = universe.systems.find((s) => s.id === 'sys-nasa-solar');
    if (solarSys) {
      for (const probe of NASA_EYES_SPACECRAFT_PROBES) {
        entries.push({
          id: `search-probe-${probe.id}`,
          label: probe.name,
          subtitle: `NAIF ${probe.naifId} · ${probe.targetBodyName} · ${probe.dsnStation}`,
          badge: 'Sonda NASA',
          target: { kind: 'probe', id: probe.id, probe, system: solarSys },
        });
      }
    }

    for (const astro of directoryAstros) {
      entries.push({
        id: `search-astro-${astro.id}`,
        label: astro.name,
        subtitle: `(${astro.coordinates.x}, ${astro.coordinates.y}, ${astro.coordinates.z}) · ${astro.luminositySolar.toLocaleString('pt-BR')} L☉`,
        badge:
          astro.kind === 'black-hole'
            ? 'Buraco Negro'
            : astro.kind === 'white-hole'
              ? 'Buraco Branco'
              : astro.kind === 'quasar'
                ? 'Quasar'
                : astro.kind === 'constellation'
                  ? 'Constelação'
                  : astro.kind === 'comet'
                    ? 'Cometa'
                    : astro.kind === 'meteor'
                      ? 'Meteoro'
                      : astro.kind === 'pulsar'
                        ? 'Pulsar'
                        : astro.kind === 'nebula'
                          ? 'Nebulosa'
                          : 'Cinturão',
        target: { kind: 'astro', id: astro.id, astro },
      });
    }

    for (const deepObj of deepSpaceObjects) {
      entries.push({
        id: `search-deep-${deepObj.id}`,
        label: deepObj.name,
        subtitle: `${deepObj.spectralClass} · ${deepObj.distanceLy.toLocaleString('pt-BR')} a.l.`,
        badge: deepObj.category,
        target: { kind: 'deep-star', id: deepObj.id, deepObject: deepObj },
      });
    }

    if (!q) {
      return entries.slice(0, 14);
    }
    return entries
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.badge.toLowerCase().includes(q),
      )
      .slice(0, 18);
  }, [activePlanet, activeSystem, deepSpaceObjects, directoryAstros, spaceSearchQuery, universe.systems]);

  const trackedTargetLabel = useMemo(() => {
    if (!trackedTarget) return null;
    if (trackedTarget.kind === 'planet') return trackedTarget.planet.name;
    if (trackedTarget.kind === 'probe') return trackedTarget.probe.name;
    if (trackedTarget.kind === 'star-system') return trackedTarget.system.name;
    if (trackedTarget.kind === 'astro') return trackedTarget.astro.name;
    if (trackedTarget.kind === 'deep-star') return trackedTarget.deepObject.name;
    return trackedTarget.name;
  }, [trackedTarget]);

  const activeSociety =
    societiesByWorld[activePlanet.id] ?? createInitialWorldSociety(activePlanet);
  const activeEcology =
    ecologyByWorld[activePlanet.id] ?? createInitialPlanetEcology(activePlanet);

  const visitedWorldIds = useMemo(
    () => new Set(Object.keys(travelState.worlds)),
    [travelState.worlds],
  );

  const visitedSystemsCount = useMemo(() => {
    const sysIds = new Set<string>();
    visitedWorldIds.forEach((wId) => {
      const p = universe.planetsById.get(wId);
      if (p) sysIds.add(p.systemId);
    });
    return sysIds.size;
  }, [universe.planetsById, visitedWorldIds]);

  const allPlacements: ReadyConstructionPlacement[] = useMemo(
    () => activeSociety?.placements ?? [],
    [activeSociety],
  );

  const totalPlacementsAcrossWorlds = useMemo(
    () =>
      Object.values(societiesByWorld).reduce((sum, s) => sum + (s?.placements.length ?? 0), 0),
    [societiesByWorld],
  );

  const totalProjectsAcrossWorlds = useMemo(
    () =>
      Object.values(societiesByWorld).reduce((sum, s) => sum + (s?.projects.length ?? 0), 0),
    [societiesByWorld],
  );

  const milestones = useMemo(
    () =>
      evaluateMilestones({
        opening,
        discoveriesCount: discoveries.length,
        hasFlownSpacecraft: spacecraft.flightsCompleted > 0,
        visitedPlanetsCount: visitedWorldIds.size,
        visitedSystemsCount,
        totalPlacements: totalPlacementsAcrossWorlds,
        publishedDiscoveriesCount: discoveries.filter((d) => d.visibility === 'public').length,
        activeProjectsOrWorkers: totalProjectsAcrossWorlds,
        mcrCycleCount: mcr.cycleCount,
        universeCount: mcr.universeOrder.length,
      }),
    [
      opening,
      discoveries,
      spacecraft.flightsCompleted,
      visitedWorldIds.size,
      visitedSystemsCount,
      totalPlacementsAcrossWorlds,
      totalProjectsAcrossWorlds,
      mcr.cycleCount,
      mcr.universeOrder.length,
    ],
  );

  const pushNotice = useCallback((text: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3800);
  }, []);

  // Auto-save contínuo
  const saveTimerRef = useRef<number | null>(null);
  const buildCurrentSaveData = useCallback(
    () => ({
      cngMode,
      opening,
      telemetry,
      spacecraft,
      travelState,
      mcr,
      exploredUniverseIds,
      autonomous,
      discoveries,
      societiesByWorld,
      ecologyByWorld,
      fleetExpeditions,
      combatStats,
      characterProfile,
      savedCharacters,
      aaaGraphics,
    }),
    [
      aaaGraphics,
      autonomous,
      characterProfile,
      cngMode,
      combatStats,
      discoveries,
      ecologyByWorld,
      exploredUniverseIds,
      fleetExpeditions,
      mcr,
      opening,
      savedCharacters,
      societiesByWorld,
      spacecraft,
      telemetry,
      travelState,
    ],
  );

  const persistCurrentState = useCallback(() => {
    const ok = saveGameState(buildCurrentSaveData());
    if (ok) setLastSavedAt(Date.now());
  }, [buildCurrentSaveData]);

  useEffect(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      persistCurrentState();
    }, 650);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [persistCurrentState]);

  // Motor autônomo contínuo 24/7 de 64 bits (Web Worker + Catch-Up 24h)
  const autonomousRuntimeRef = useRef({
    autonomous,
    mcr,
    societiesByWorld,
    universePlanets: universe.planetsById,
    exploredUniverseIds,
    activeWorldId: activePlanet.id,
  });
  autonomousRuntimeRef.current = {
    autonomous,
    mcr,
    societiesByWorld,
    universePlanets: universe.planetsById,
    exploredUniverseIds,
    activeWorldId: activePlanet.id,
  };

  const runAutonomousCycles = useCallback((steps = 1) => {
    const snap = autonomousRuntimeRef.current;
    let curAuto = snap.autonomous;
    let curMcr = snap.mcr;
    let curSocieties = snap.societiesByWorld;
    for (let i = 0; i < steps; i++) {
      const res = stepAutonomousExpansion64({
        state: curAuto,
        mcr: curMcr,
        societiesByWorld: curSocieties,
        knownPlanets: snap.universePlanets.values(),
        exploredUniverseIds: snap.exploredUniverseIds,
        activeWorldId: snap.activeWorldId,
      });
      curAuto = res.nextAutonomous;
      curMcr = res.nextMcr;
      curSocieties = res.nextSocietiesByWorld;
    }
    autonomousRuntimeRef.current.autonomous = curAuto;
    autonomousRuntimeRef.current.mcr = curMcr;
    autonomousRuntimeRef.current.societiesByWorld = curSocieties;
    setAutonomous(curAuto);
    setMcr(curMcr);
    setSocietiesByWorld(curSocieties);
  }, []);

  useEffect(() => {
    if (!autonomous.enabled) return;

    let worker: Worker | null = null;
    let fallbackInterval: number | null = null;

    try {
      if (typeof Worker !== 'undefined') {
        worker = new Worker(new URL('./game/expansion/multiverse24h.worker.ts', import.meta.url), {
          type: 'module',
        });
        worker.onmessage = (evt: MessageEvent<{ type?: string; steps?: number }>) => {
          if (evt.data?.type === 'tick') {
            runAutonomousCycles(evt.data.steps ?? 1);
          }
        };
        worker.postMessage({ type: 'start', intervalMs: Math.max(450, autonomous.intervalMs) });
      } else {
        fallbackInterval = window.setInterval(() => {
          runAutonomousCycles(1);
        }, Math.max(450, autonomous.intervalMs));
      }
    } catch {
      fallbackInterval = window.setInterval(() => {
        runAutonomousCycles(1);
      }, Math.max(450, autonomous.intervalMs));
    }

    const handleVisibilityResume = () => {
      if (document.visibilityState !== 'visible') return;
      const snap = autonomousRuntimeRef.current;
      const caught = catchUpAutonomousExpansion24h({
        state: snap.autonomous,
        mcr: snap.mcr,
        societiesByWorld: snap.societiesByWorld,
        knownPlanets: snap.universePlanets.values(),
        exploredUniverseIds: snap.exploredUniverseIds,
        activeWorldId: snap.activeWorldId,
      });
      if (caught.caughtUpTicks > 0) {
        autonomousRuntimeRef.current.autonomous = caught.nextAutonomous;
        autonomousRuntimeRef.current.mcr = caught.nextMcr;
        autonomousRuntimeRef.current.societiesByWorld = caught.nextSocietiesByWorld;
        setAutonomous(caught.nextAutonomous);
        setMcr(caught.nextMcr);
        setSocietiesByWorld(caught.nextSocietiesByWorld);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityResume);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityResume);
      if (worker) {
        worker.postMessage({ type: 'stop' });
        worker.terminate();
      }
      if (fallbackInterval !== null) {
        window.clearInterval(fallbackInterval);
      }
    };
  }, [autonomous.enabled, autonomous.intervalMs, runAutonomousCycles]);

  const show3DViewport = activeTab === 'explore';

  // Sair da nave (avança opening PR #104 quando player dá os primeiros passos ou clica botão)
  const handleExitShipProtocol = useCallback(() => {
    setOpening((prev) => {
      if (prev.phase !== 'awaiting_ship_exit') return prev;
      const res = applyOpeningEvent(prev, {
        type: 'ship_exited',
        eventId: 'opening:ship-exited',
      });
      return res.accepted ? res.progress : prev;
    });
    pushNotice('Cowila: Tomas saiu da Nave Alfa. Aproxime-se do organismo nativo com o Visor (V)!', 'info');
  }, [pushNotice]);

  // Viajar entre planetas/luas e gravar no save os mundos e universos explorados
  const handleTravelToPlanet = useCallback(
    (destination: PlanetDefinition, viaPortal: boolean) => {
      cosmicAudio.playPortalWarp();

      const targetUniverseNode = mcr.universes[destination.universeId] ?? activeUniverseNode;
      if (targetUniverseNode.universeId !== mcr.activeUniverseId) {
        setMcr((prev) => ({ ...prev, activeUniverseId: targetUniverseNode.universeId }));
      }

      const destSystem =
        universe.systems.find((s) => s.id === destination.systemId) ??
        (destination.seed64
          ? resolveWorldBySeed64({
              seed64: BigInt(`0x${destination.seed64}`),
              universeNode: targetUniverseNode,
            }).system
          : activeSystem);

      if (!viaPortal && destination.id !== activePlanet.id) {
        const missionPlan = calculateOrbitalMissionPlan({
          origin: activePlanet,
          destination,
          originSystem: activeSystem,
          destinationSystem: destSystem,
          spacecraft,
          viaPortal: false,
        });
        const orbitalBurn = Math.max(2, Math.round(missionPlan.fuelCostPct * 0.4));
        setSpacecraft((prev) => ({
          ...prev,
          fuel: Math.max(4, prev.fuel - Math.min(prev.fuel - 4, orbitalBurn)),
          warpCharges:
            missionPlan.isInterstellar && prev.warpCharges > 0
              ? prev.warpCharges - 1
              : prev.warpCharges,
        }));
      }

      setSocietiesByWorld((prev) => {
        const next = { ...prev };
        for (const worldId of Object.keys(travelState.worlds)) {
          const p = universe.planetsById.get(worldId);
          if (p && next[worldId]) {
            next[worldId] = advanceWorldSocietyTicks(next[worldId], p, 3);
          }
        }
        if (!next[destination.id]) {
          next[destination.id] = createInitialWorldSociety(destination);
        }
        return next;
      });

      setExploredUniverseIds((prev) =>
        prev.includes(targetUniverseNode.universeId)
          ? prev
          : [...prev, targetUniverseNode.universeId],
      );

      setTravelState((prev) => {
        const prevWorld = universe.planetsById.get(prev.activeWorldId);
        const prevExplored = prev.exploredWorlds ?? {};
        const nextRecord = buildExploredWorldRecord(
          destination,
          destSystem,
          targetUniverseNode.name,
          prevExplored[destination.id],
        );
        return {
          activeWorldId: destination.id,
          currentSector: prev.currentSector ?? currentSector,
          worlds: {
            ...prev.worlds,
            [destination.id]: prev.worlds[destination.id] ?? {
              visited: true,
              playerPosition: { ...destination.spawn },
              unlockedPortalIds: [],
              discoveriesCount: 0,
              lastTickProcessed: 1,
            },
          },
          exploredWorlds: {
            ...prevExplored,
            [destination.id]: nextRecord,
          },
          returnAnchor:
            viaPortal && prevWorld
              ? {
                  worldId: prevWorld.id,
                  position: { ...playerCoords },
                  portalId: `${prevWorld.id}:portal`,
                }
              : prev.returnAnchor,
        };
      });

      setGalaxySelection(null);
      setViewportSubMode('planet');
      setActiveTab('explore');
      pushNotice(
        `${viaPortal ? 'Salto por Portal 2⁶⁴' : 'Pouso concluído'}: ${destination.name} (salvo no Diário)`,
        'success',
      );
    },
    [
      activePlanet,
      activeSystem,
      activeUniverseNode,
      currentSector,
      mcr.activeUniverseId,
      mcr.universes,
      playerCoords,
      pushNotice,
      spacecraft,
      travelState.worlds,
      universe.planetsById,
      universe.systems,
    ],
  );

  const handleReturnToAnchor = useCallback(() => {
    if (!travelState.returnAnchor) return;
    const target = universe.planetsById.get(travelState.returnAnchor.worldId);
    if (!target) return;
    handleTravelToPlanet(target, false);
  }, [handleTravelToPlanet, travelState.returnAnchor, universe.planetsById]);

  // Decolagem para Voo Espacial Orbital
  const handleTakeoffSpacecraft = useCallback(() => {
    const rawFuelCost = spacecraft.unlockedTechIds.includes('ship-thruster-mk1') ? 6 : 10;
    const fuelCost = Math.max(3, Math.round(rawFuelCost / characterBonuses.shipFuelEfficiencyMultiplier));
    if (spacecraft.fuel < fuelCost) {
      pushNotice('Combustível insuficiente para decolagem! Reabasteça no painel Nave & Portais.', 'warn');
      return;
    }
    cosmicAudio.playPortalWarp();
    setSpacecraft((prev) => ({
      ...prev,
      fuel: Math.max(0, prev.fuel - fuelCost),
      mode: 'in-flight',
      flightsCompleted: prev.flightsCompleted + 1,
    }));
    setViewportSubMode('flight');
    setActiveTab('explore');
    pushNotice(
      `Decolagem de ${activePlanet.name} confirmada! Use WASD para pilotar e clique em um planeta para pousar.`,
      'success',
    );
  }, [
    activePlanet.name,
    characterBonuses.shipFuelEfficiencyMultiplier,
    pushNotice,
    spacecraft.fuel,
    spacecraft.unlockedTechIds,
  ]);

  const handleLandFromFlight = useCallback(
    (targetPlanet: PlanetDefinition) => {
      setSpacecraft((prev) => ({ ...prev, mode: 'landed' }));
      handleTravelToPlanet(targetPlanet, false);
    },
    [handleTravelToPlanet],
  );

  // Catalogação científica + desbloqueio automático de Exo-Modos e Ciclo Inicial
  const handleScanDiscovery = useCallback(
    (entry: Omit<DiscoveryEntry, 'scannedAt'>) => {
      let newlyAdded = false;
      let totalCountAfter = discoveries.length;

      setDiscoveries((prev) => {
        if (prev.some((d) => d.id === entry.id)) return prev;
        newlyAdded = true;
        totalCountAfter = prev.length + 1;
        return [{ ...entry, scannedAt: Date.now() }, ...prev];
      });

      const bioMultiplier = spacecraft.unlockedTechIds.includes('scanner-bio-array') ? 1.35 : 1.0;
      const bonusCredits = Math.round(
        entry.rewardCredits * bioMultiplier * characterBonuses.scanRewardMultiplier,
      );

      // Verifica se conclui o ciclo de abertura no Planeta 001 ou desbloqueia nova forma orgânica
      let unlockedNow: OrganicFormId | undefined = entry.unlocksFormId;
      if (!unlockedNow && totalCountAfter >= 5 && !telemetry.unlockedForms.includes('glider')) {
        unlockedNow = 'glider';
      }

      if (entry.kind === 'fauna') {
        setOpening((prevOpening) => {
          let cur = prevOpening;
          if (cur.phase === 'awaiting_ship_exit') {
            const t0 = applyOpeningEvent(cur, { type: 'ship_exited', eventId: 'auto:ship-exited' });
            if (t0.accepted) cur = t0.progress;
          }
          if (cur.phase === 'awaiting_first_contact') {
            const t1 = applyOpeningEvent(cur, {
              type: 'organism_observed',
              eventId: `obs:${entry.id}`,
              organismId: entry.id,
            });
            if (t1.accepted) cur = t1.progress;
          }
          if (cur.phase === 'mapping_ready') {
            const t2 = applyOpeningEvent(cur, {
              type: 'mapping_completed',
              eventId: `scan:${entry.id}`,
              scanId: `scan:${entry.id}`,
              organismId: entry.id,
            });
            if (t2.accepted) cur = t2.progress;
          }
          if (cur.phase === 'form_unlock_ready') {
            const t3 = applyOpeningEvent(cur, {
              type: 'form_unlocked',
              eventId: 'form:feline',
              formId: unlockedNow ?? 'feline',
            });
            if (t3.accepted) cur = t3.progress;
          }
          if (cur.phase === 'exploration_ready' && cur.landingSiteId) {
            const t4 = applyOpeningEvent(cur, {
              type: 'exploration_started',
              eventId: 'explore:started',
              landingSiteId: cur.landingSiteId,
            });
            if (t4.accepted) cur = t4.progress;
          }
          return cur;
        });
      }

      setTelemetry((prev) => {
        const nextForms = [...prev.unlockedForms];
        let nextActive = prev.activeFormId;
        if (unlockedNow && !nextForms.includes(unlockedNow)) {
          nextForms.push(unlockedNow);
          nextActive = unlockedNow;
        }
        return {
          ...prev,
          credits: prev.credits + bonusCredits,
          nanites: prev.nanites + 25,
          stars: prev.stars + 15,
          activeFormId: nextActive,
          unlockedForms: nextForms,
          rankTitle: nextForms.includes('feline') ? 'Explorador Multiforma' : prev.rankTitle,
          inventory: {
            ...prev.inventory,
            [entry.rewardResource]:
              (prev.inventory[entry.rewardResource] ?? 0) + entry.rewardAmount,
          },
        };
      });

      if (unlockedNow && !telemetry.unlockedForms.includes(unlockedNow)) {
        const fDef = getOrganicFormDef(unlockedNow);
        pushNotice(
          `${entry.name} mapeado! Novo Exo-Modo desbloqueado: ${fDef.name} (privado até publicação voluntária).`,
          'success',
        );
      } else if (newlyAdded || entry.kind === 'fauna') {
        pushNotice(
          `Catalogado (Privado): ${entry.name} (+${bonusCredits} u · +${entry.rewardAmount} ${entry.rewardResource})`,
          'success',
        );
      }
    },
    [
      characterBonuses.scanRewardMultiplier,
      discoveries.length,
      pushNotice,
      spacecraft.unlockedTechIds,
      telemetry.unlockedForms,
    ],
  );

  const handleHarvestResource = useCallback(
    (resourceId: ResourceId, amount: number) => {
      const bonus = spacecraft.unlockedTechIds.includes('cargo-manifold') ? Math.round(amount * 1.5) : amount;
      setTelemetry((prev) => ({
        ...prev,
        inventory: {
          ...prev.inventory,
          [resourceId]: (prev.inventory[resourceId] ?? 0) + bonus,
        },
      }));
      setSocietiesByWorld((prev) => {
        const cur = prev[activePlanet.id] ?? createInitialWorldSociety(activePlanet);
        return {
          ...prev,
          [activePlanet.id]: {
            ...cur,
            stockpile: {
              ...cur.stockpile,
              [resourceId]: (cur.stockpile[resourceId] ?? 0) + Math.floor(bonus / 2),
            },
          },
        };
      });
      pushNotice(`Extraído +${bonus} ${resourceId} via Multi-Tool`, 'info');
    },
    [activePlanet, pushNotice, spacecraft.unlockedTechIds],
  );

  const handlePlayerMove = useCallback(
    (x: number, z: number, hazardActive: boolean, isSheltered: boolean, isNearShip: boolean) => {
      setPlayerCoords({ x, z });
      setSheltered(isSheltered);
      setNearShip(isNearShip);

      if (opening.phase === 'awaiting_ship_exit' && Math.hypot(x - activePlanet.spawn.x, z - activePlanet.spawn.z) > 2.2) {
        setOpening((prev) => {
          const res = applyOpeningEvent(prev, {
            type: 'ship_exited',
            eventId: 'walk:ship-exited',
          });
          return res.accepted ? res.progress : prev;
        });
      }

      const formSpec = getOrganicFormDef(telemetry.activeFormId);
      const suitMitigation = computeEnvironmentalSuitMitigation(characterProfile, activePlanet);
      const pressureBar = activePlanet.atmosphere?.pressureBar ?? 1.0;
      const isVacuumOrToxic =
        pressureBar < 0.05 ||
        activePlanet.toxicityLevel >= 40 ||
        activePlanet.weather === 'acid_rain' ||
        activePlanet.weather === 'acid_warning';
      const isExtremeThermal =
        activePlanet.temperatureC <= -15 ||
        activePlanet.temperatureC >= 55 ||
        activePlanet.weather === 'freezing' ||
        activePlanet.weather === 'snow';
      const warmthDelta = isExtremeThermal ? -0.95 * (1 - suitMitigation.thermalProtection) : 0.45;
      const oxygenDelta = isVacuumOrToxic ? -1.1 * (1 - suitMitigation.oxygenRetention) : 0.65;
      setSuitWarning(isSheltered ? null : suitMitigation.warningLabel);

      setTelemetry((prev) => {
        const envHazard = hazardActive || Boolean(suitMitigation.warningLabel);
        const rawShieldDrop =
          (hazardActive ? 1.15 : 0.75) *
          (1 - formSpec.hazardResistance * 0.5) *
          (1 - suitMitigation.hazardMitigation);
        const deltaShield = isSheltered ? 4.2 : envHazard ? -rawShieldDrop : 1.8;
        const nextShield = Math.max(
          0,
          Math.min(prev.maxHazardShield, prev.hazardShield + deltaShield),
        );

        const nextWarmth = Math.max(
          0,
          Math.min(prev.maxWarmth, prev.warmth + (isSheltered ? 3.5 : warmthDelta)),
        );
        const nextOxygen = Math.max(
          0,
          Math.min(prev.maxOxygen, prev.oxygen + (isSheltered ? 5.0 : oxygenDelta)),
        );

        let nextHealth = prev.health;
        if (!isSheltered && (nextOxygen <= 0 || nextWarmth <= 0 || (envHazard && nextShield <= 0))) {
          nextHealth = Math.max(0, prev.health - 2.2);
        } else if (isSheltered) {
          nextHealth = Math.min(prev.maxHealth, prev.health + 4.0);
        }

        if (nextHealth <= 0) {
          nextHealth = prev.maxHealth;
        }

        return {
          ...prev,
          hazardShield: Number(nextShield.toFixed(1)),
          warmth: Number(nextWarmth.toFixed(1)),
          oxygen: Number(nextOxygen.toFixed(1)),
          health: Number(nextHealth.toFixed(1)),
        };
      });
    },
    [activePlanet, characterProfile, opening.phase, telemetry.activeFormId],
  );

  const handleQuickBuildPlace = useCallback(() => {
    const def = getModuleDef(selectedQuickModule);
    if (!def) return;
    const effectiveCost = applyBuildCostDiscount(def.cost, characterProfile);

    for (const [res, amt] of Object.entries(effectiveCost) as Array<[ResourceId, number]>) {
      if ((telemetry.inventory[res] ?? 0) < amt) {
        pushNotice(`Recursos insuficientes: precisa ${amt} ${res}.`, 'warn');
        return;
      }
    }

    const angle = (activeSociety.placements.length * 1.15) % (Math.PI * 2);
    const placeX = Number((playerCoords.x + Math.cos(angle) * 5.2).toFixed(1));
    const placeZ = Number((playerCoords.z + Math.sin(angle) * 5.2).toFixed(1));

    const mod: ConstructionModule = {
      assetId: def.assetId,
      position: { x: placeX, z: placeZ, sectorId: `${activePlanet.id}:sector-alpha` },
      rotationY: 0,
    };

    const result = proposeAndStartExpansion(
      activeSociety,
      `${def.displayName} (Campo)`,
      'nms-frontier-outpost',
      [mod],
    );
    if (result.error) {
      pushNotice(result.error, 'warn');
      return;
    }

    const completedState = advanceWorldSocietyTicks(result.nextState, activePlanet, 10);
    setSocietiesByWorld((prev) => ({ ...prev, [activePlanet.id]: completedState }));
    setTelemetry((prev) => {
      const nextInv = { ...prev.inventory };
      for (const [res, amt] of Object.entries(effectiveCost) as Array<[ResourceId, number]>) {
        nextInv[res] = Math.max(0, (nextInv[res] ?? 0) - amt);
      }
      return { ...prev, inventory: nextInv };
    });
    cosmicAudio.playBuildPlace();
    setQuickBuildOpen(false);
    setEcologyByWorld((prev) => ({
      ...prev,
      [activePlanet.id]: advancePlanetEcology(
        prev[activePlanet.id] ?? createInitialPlanetEcology(activePlanet),
        activePlanet,
        completedState,
        discoveries.length,
      ),
    }));
    pushNotice(`${def.displayName} implantado na cena 3D de ${activePlanet.name}.`, 'success');
  }, [activePlanet, activeSociety, characterProfile, discoveries.length, playerCoords.x, playerCoords.z, pushNotice, selectedQuickModule, telemetry.inventory]);

  const handleAdvanceTicks = useCallback(
    (ticks: number) => {
      const nextSoc = advanceWorldSocietyTicks(
        societiesByWorld[activePlanet.id] ?? createInitialWorldSociety(activePlanet),
        activePlanet,
        ticks,
      );
      setSocietiesByWorld((prev) => ({
        ...prev,
        [activePlanet.id]: nextSoc,
      }));
      setEcologyByWorld((prev) => ({
        ...prev,
        [activePlanet.id]: advancePlanetEcology(
          prev[activePlanet.id] ?? createInitialPlanetEcology(activePlanet),
          activePlanet,
          nextSoc,
          discoveries.length,
        ),
      }));
      pushNotice(`Simulação avançada +${ticks} ticks em ${activePlanet.name}.`, 'info');
    },
    [activePlanet, discoveries.length, pushNotice, societiesByWorld],
  );

  const handleChangeGovernanceLaw = useCallback(
    (law: GovernanceLaw) => {
      setSocietiesByWorld((prev) => {
        const cur = prev[activePlanet.id] ?? createInitialWorldSociety(activePlanet);
        return { ...prev, [activePlanet.id]: setSocietyGovernanceLaw(cur, law) };
      });
      pushNotice(`Diretriz de Governança Cowila atualizada em ${activePlanet.name}.`, 'success');
    },
    [activePlanet, pushNotice],
  );

  const handleMarketTrade = useCallback(
    (action: 'buy' | 'sell', quote: PlanetMarketQuote, amount: number) => {
      const res = executeMarketTrade({
        action,
        resource: quote.resource,
        amount,
        quote,
        credits: telemetry.credits,
        inventory: telemetry.inventory,
      });
      if (!res.ok) {
        pushNotice(res.summary, 'warn');
        return;
      }
      setTelemetry((prev) => ({
        ...prev,
        credits: res.nextCredits,
        inventory: res.nextInventory,
      }));
      cosmicAudio.playBuildPlace();
      pushNotice(res.summary, 'success');
    },
    [pushNotice, telemetry.credits, telemetry.inventory],
  );

  const handleDispatchFleet = useCallback(
    (kind: FleetMissionKind) => {
      const targetName =
        kind === 'telemetry-nasa'
          ? 'Rede NASA Deep Space Network'
          : kind === 'mining-belt'
            ? `Cinturão de ${activeSystem.name}`
            : `Setor 2⁶⁴ G${autonomous.currentGalaxyIndex + 1}`;
      const exp = dispatchFleetExpedition(spacecraft, targetName, kind);
      setFleetExpeditions((prev) => [exp, ...prev].slice(0, 6));
      pushNotice(`Frota Cowila: ${exp.vesselName} despachada para ${targetName}.`, 'info');
    },
    [activeSystem.name, autonomous.currentGalaxyIndex, pushNotice, spacecraft],
  );

  const handleClaimFleetExpedition = useCallback(
    (expeditionId: string) => {
      const exp = fleetExpeditions.find((e) => e.id === expeditionId);
      if (!exp || exp.claimed) return;
      setFleetExpeditions((prev) =>
        prev.map((e) => (e.id === expeditionId ? { ...e, claimed: true } : e)),
      );
      setTelemetry((prev) => ({
        ...prev,
        credits: prev.credits + exp.rewardCredits,
        nanites: prev.nanites + exp.rewardNanites,
        inventory: {
          ...prev.inventory,
          [exp.rewardResource]: (prev.inventory[exp.rewardResource] ?? 0) + exp.rewardAmount,
        },
      }));
      cosmicAudio.playDiscoveryChime();
      pushNotice(
        `${exp.vesselName} retornou: +${exp.rewardCredits} Cr, +${exp.rewardNanites} Na e +${exp.rewardAmount} ${exp.rewardResource}!`,
        'success',
      );
    },
    [fleetExpeditions, pushNotice],
  );

  const handleOpenAtbEncounter = useCallback(
    (context: AtbContextKind) => {
      setActiveCombat(
        createAtbEncounter({
          context,
          planet: activePlanet,
          playerHp: telemetry.health,
          playerMaxHp: telemetry.maxHealth,
          playerShield: telemetry.hazardShield,
        }),
      );
    },
    [activePlanet, telemetry.hazardShield, telemetry.health, telemetry.maxHealth],
  );

  const handleFinishAtbCombat = useCallback(
    (outcome: AtbCombatState) => {
      setActiveCombat(null);
      if (outcome.status === 'victory-combat' || outcome.status === 'victory-pacified') {
        const isPacified = outcome.status === 'victory-pacified';
        const bonusCredits = outcome.enemy.rewardCredits + (isPacified ? 120 : 0);
        const bonusNanites = outcome.enemy.rewardNanites + (isPacified ? 15 : 0);
        setTelemetry((prev) => ({
          ...prev,
          credits: prev.credits + bonusCredits,
          nanites: prev.nanites + bonusNanites,
          health: Math.max(20, outcome.playerHp),
          hazardShield: Math.max(15, outcome.playerShield),
        }));
        setCombatStats((prev) => ({
          ...prev,
          battlesWon: prev.battlesWon + (isPacified ? 0 : 1),
          peacefulPacifications: prev.peacefulPacifications + (isPacified ? 1 : 0),
          lastEnemyName: outcome.enemy.name,
        }));
        if (isPacified) {
          setEcologyByWorld((prev) => ({
            ...prev,
            [activePlanet.id]: advancePlanetEcology(
              prev[activePlanet.id] ?? createInitialPlanetEcology(activePlanet),
              activePlanet,
              activeSociety,
              discoveries.length,
              1,
            ),
          }));
        }
        cosmicAudio.playDiscoveryChime();
        pushNotice(
          `${isPacified ? 'Pacificação científica' : 'Vitória ATB'} vs ${outcome.enemy.name}: +${bonusCredits} Cr · +${bonusNanites} Na.`,
          'success',
        );
      } else {
        setCombatStats((prev) => ({
          ...prev,
          retreats: prev.retreats + 1,
          lastEnemyName: outcome.enemy.name,
        }));
        pushNotice('Retorno tático concluído sem perdas críticas.', 'info');
      }
    },
    [activePlanet, activeSociety, discoveries.length, pushNotice],
  );

  const handleSimulateDistantGalaxy = useCallback(() => {
    setSocietiesByWorld((prev) => {
      const next = { ...prev };
      universe.planetsById.forEach((p, id) => {
        next[id] = advanceWorldSocietyTicks(next[id] ?? createInitialWorldSociety(p), p, 10);
      });
      return next;
    });
    pushNotice('Escala Distante: +10 ticks determinísticos simulados em todos os mundos.', 'success');
  }, [pushNotice, universe.planetsById]);

  const handleProposeSocietyExpansion = useCallback(
    (title: string, templateId: string, modules: ConstructionModule[]) => {
      const cur = societiesByWorld[activePlanet.id] ?? createInitialWorldSociety(activePlanet);
      const res = proposeAndStartExpansion(cur, title, templateId, modules);
      if (res.error) return { ok: false, message: res.error };
      setSocietiesByWorld((prev) => ({ ...prev, [activePlanet.id]: res.nextState }));
      return {
        ok: true,
        message: 'Projeto aprovado pela Cowila e enviado à fila de 5 etapas dos operários.',
      };
    },
    [activePlanet, societiesByWorld],
  );

  const handleUnlockTech = useCallback(
    (node: TechNodeDefinition) => {
      setTelemetry((prev) => {
        const nextInv = { ...prev.inventory };
        for (const [res, amt] of Object.entries(node.costResources) as Array<[ResourceId, number]>) {
          nextInv[res] = Math.max(0, (nextInv[res] ?? 0) - amt);
        }
        return {
          ...prev,
          credits: Math.max(0, prev.credits - node.costCredits),
          nanites: Math.max(0, prev.nanites - node.costNanites),
          maxHazardShield: node.id === 'hazard-rebreather' ? prev.maxHazardShield + 30 : prev.maxHazardShield,
          hazardShield: node.id === 'hazard-rebreather' ? prev.maxHazardShield + 30 : prev.hazardShield,
          inventory: nextInv,
        };
      });
      setSpacecraft((prev) => ({
        ...prev,
        tierLevel: prev.tierLevel + 1,
        maxFuel: node.id === 'cargo-manifold' ? 140 : prev.maxFuel,
        fuel: node.id === 'cargo-manifold' ? 140 : prev.fuel,
        warpCharges: node.id === 'hyperdrive-core' ? prev.warpCharges + 5 : prev.warpCharges,
        unlockedTechIds: prev.unlockedTechIds.includes(node.id)
          ? prev.unlockedTechIds
          : [...prev.unlockedTechIds, node.id],
      }));
      cosmicAudio.playDiscoveryChime();
      pushNotice(`Tecnologia instalada na Nave: ${node.name}`, 'success');
    },
    [pushNotice],
  );

  const handleRefuelShip = useCallback(() => {
    if ((telemetry.inventory.carbon ?? 0) < 15 || (telemetry.inventory.sodium ?? 0) < 10) {
      pushNotice('Precisa 15 Carbono e 10 Sódio para abastecer a nave.', 'warn');
      return;
    }
    setTelemetry((prev) => ({
      ...prev,
      inventory: {
        ...prev.inventory,
        carbon: prev.inventory.carbon - 15,
        sodium: prev.inventory.sodium - 10,
      },
    }));
    setSpacecraft((prev) => ({ ...prev, fuel: prev.maxFuel, warpCharges: prev.warpCharges + 1 }));
    cosmicAudio.playBuildPlace();
    pushNotice('Tanques da nave abastecidos para 100% e +1 carga de dobra.', 'success');
  }, [pushNotice, telemetry.inventory.carbon, telemetry.inventory.sodium]);

  const handleSelectShipClass = useCallback(
    (shipClass: SpacecraftClassId) => {
      setSpacecraft((prev) => switchSpacecraftClass(prev, shipClass));
      const spec = SPACECRAFT_CLASS_CATALOG[shipClass];
      cosmicAudio.playBuildPlace();
      pushNotice(`Nave configurada: ${spec.defaultShipName} (${spec.label}).`, 'success');
    },
    [pushNotice],
  );

  const handleRepairShip = useCallback(() => {
    const isDestroyed = Boolean(flightSimTelemetry?.destroyed) || spacecraft.hullIntegrity <= 0;
    const ferriteCost = isDestroyed ? 25 : 15;
    const crystalCost = isDestroyed ? 10 : 0;
    if ((telemetry.inventory.ferrite ?? 0) < ferriteCost || (telemetry.inventory.crystal ?? 0) < crystalCost) {
      pushNotice(
        isDestroyed
          ? 'Precisa 25 Ferrita e 10 Cristal para reconstruir a nave.'
          : 'Precisa 15 Ferrita para reparar os sistemas da nave.',
        'warn',
      );
      return;
    }
    setTelemetry((prev) => ({
      ...prev,
      inventory: {
        ...prev.inventory,
        ferrite: prev.inventory.ferrite - ferriteCost,
        crystal: prev.inventory.crystal - crystalCost,
      },
    }));
    setSpacecraft((prev) => repairSpacecraftState(prev));
    cosmicAudio.playDiscoveryChime();
    pushNotice(
      isDestroyed
        ? 'Fuselagem reconstruída e todos os 10 sistemas restaurados para 100%.'
        : 'Reparo estrutural concluído em todos os componentes da nave.',
      'success',
    );
  }, [flightSimTelemetry?.destroyed, pushNotice, spacecraft.hullIntegrity, telemetry.inventory.crystal, telemetry.inventory.ferrite]);

  const handleFlightSimTelemetry = useCallback((sim: SpacecraftSimulationState) => {
    setFlightSimTelemetry(sim);
    setSpacecraft((prev) => {
      if (
        Math.abs(prev.fuel - sim.fuelPct) < 0.8 &&
        Math.abs(prev.hullIntegrity - sim.hullIntegrityPct) < 0.8 &&
        Math.abs((prev.shieldsPct ?? 100) - sim.shieldsPct) < 2 &&
        prev.hullIntegrity > 0 === !sim.destroyed
      ) {
        return prev;
      }
      return {
        ...prev,
        fuel: sim.fuelPct,
        hullIntegrity: sim.hullIntegrityPct,
        shieldsPct: sim.shieldsPct,
        lifeSupportPct: sim.lifeSupportPct,
        components: { ...sim.components },
      };
    });
  }, []);

  const handleTogglePublishDiscovery = useCallback((id: string) => {
    setDiscoveries((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, visibility: d.visibility === 'private' ? 'public' : 'private' } : d,
      ),
    );
  }, []);

  const handleTriggerBounce = useCallback(
    (source: ResourceId) => {
      if ((telemetry.inventory[source] ?? 0) < 20) {
        pushNotice(`Precisa de pelo menos 20 ${source} para executar a transição Bounce.`, 'warn');
        return;
      }
      const res = triggerMcrBounce(mcr, source, 20);
      setMcr(res.nextState);
      setTelemetry((prev) => ({
        ...prev,
        inventory: {
          ...prev.inventory,
          [source]: prev.inventory[source] - 20,
          [res.yieldedResource]: (prev.inventory[res.yieldedResource] ?? 0) + res.yieldedAmount,
        },
      }));
      cosmicAudio.playPortalWarp();
      pushNotice(res.vestigeSummary, 'success');
    },
    [mcr, pushNotice, telemetry.inventory],
  );

  const handleTriggerSuperBlast = useCallback(() => {
    const res = triggerMcrSuperBlast(mcr);
    setMcr(res.nextState);
    cosmicAudio.playDiscoveryChime();
    pushNotice(
      `Super Blast MCR concluído! 3 universos-filhos gerados na árvore genealógica.`,
      'success',
    );
  }, [mcr, pushNotice]);

  const handleSwitchUniverse = useCallback(
    (universeId: string) => {
      if (!mcr.universes[universeId]) return;
      const targetNode = mcr.universes[universeId];
      setMcr((prev) => ({ ...prev, activeUniverseId: universeId }));
      setExploredUniverseIds((prev) => (prev.includes(universeId) ? prev : [...prev, universeId]));
      setTravelState((prev) => ({
        ...prev,
        currentSector: {
          galaxyIndex: targetNode.generationDepth,
          x: prev.currentSector?.x ?? 0,
          y: prev.currentSector?.y ?? 0,
          z: prev.currentSector?.z ?? 0,
        },
      }));
      const nextCatalog = buildProceduralUniverse(targetNode);
      setSocietiesByWorld((prev) => {
        const next = { ...prev };
        nextCatalog.planetsById.forEach((p, id) => {
          if (!next[id]) next[id] = createInitialWorldSociety(p);
        });
        return next;
      });
      setActiveTab('explore');
      setViewportSubMode('galaxy');
      setGalaxyFocusSystemId(null);
      setGalaxyFocusTrigger((n) => n + 1);
      pushNotice(`Sintonizado no ${targetNode.name} (salvo em Universos Explorados).`, 'success');
    },
    [mcr.universes, pushNotice],
  );

  const handleShiftGalacticSector = useCallback(
    (mode: 'origin' | 'next' | 'random64') => {
      if (mode === 'origin') {
        setTravelState((prev) => ({
          ...prev,
          currentSector: { galaxyIndex: activeUniverseNode.generationDepth, x: 0, y: 0, z: 0 },
        }));
        setGalaxyFocusSystemId(activeSystem.id);
        setGalaxyFocusTrigger((n) => n + 1);
        pushNotice('Retornado ao Setor Origem (0, 0, 0) da Via Láctea.', 'info');
        return;
      }
      if (mode === 'next') {
        const nextX = ((currentSector.x + 17 + 2048) % 4096) - 2048;
        const nextZ = ((currentSector.z - 23 + 2048) % 4096) - 2048;
        const nextY = ((currentSector.y + 5 + 128) % 256) - 128;
        setTravelState((prev) => ({
          ...prev,
          currentSector: {
            galaxyIndex: activeUniverseNode.generationDepth,
            x: nextX,
            y: nextY,
            z: nextZ,
          },
        }));
        setGalaxyFocusSystemId(null);
        setGalaxyFocusTrigger((n) => n + 1);
        pushNotice(
          `Setor 2⁶⁴ (${nextX}, ${nextY}, ${nextZ}): novos sistemas estelares calculados sob demanda.`,
          'success',
        );
        return;
      }
      const randSeed = pickRandomSeed64(
        Math.floor(Date.now() ^ (Math.random() * 0xffffffff)),
        activeUniverseNode.generationDepth,
      );
      const { system, planet } = resolveWorldBySeed64({
        seed64: randSeed,
        universeNode: activeUniverseNode,
      });
      setGalaxyAstroSelection(null);
      setGalaxySelection(planet);
      pushNotice(
        `Mundo 2⁶⁴ calculado: ${planet.name} (${system.planets.length} corpos · Seed 0x${planet.seed64}).`,
        'success',
      );
    },
    [activeSystem.id, activeUniverseNode, currentSector.x, currentSector.y, currentSector.z, pushNotice],
  );

  const handleQuantumJump = useCallback(
    (
      rawCoordOrSeed: string,
      opts?: { toFlightOrbit?: boolean; targetUniverseId?: string; labelOverride?: string },
    ) => {
      const parsed = parseQuantumJumpInput(
        rawCoordOrSeed,
        activeUniverseIndex,
        currentSector.galaxyIndex,
      );
      if (!parsed) {
        pushNotice(
          'Coordenada inválida. Use U#·G#·(X,Y,Z)·S#·P#, 12 glifos ou Seed 64-bit.',
          'warn',
        );
        return false;
      }

      cosmicAudio.playPortalWarp();

      // Resolver ou materializar nó de universo alvo
      let nextMcr = mcr;
      let targetNode: UniverseGenealogyNode | undefined =
        opts?.targetUniverseId ? mcr.universes[opts.targetUniverseId] : undefined;

      if (!targetNode) {
        const existingId = mcr.universeOrder[parsed.universeIndex - 1];
        if (existingId && mcr.universes[existingId]) {
          targetNode = mcr.universes[existingId];
        } else {
          const code = formatCompactCosmicCode({ universeIndex: parsed.universeIndex });
          const matchedByCode = Object.values(mcr.universes).find((u) => u.compactCode === code);
          if (matchedByCode) {
            targetNode = matchedByCode;
          } else {
            const pols = ['alfa-lumen', 'meta-equilibrio', 'beta-sombra'] as const;
            const pol = pols[(parsed.universeIndex - 1) % pols.length];
            const slot = `u-${String(parsed.universeIndex).padStart(3, '0')}-quantum`;
            const identity = createCosmicIdentity('universe', slot);
            const desc = createCosmicGenerationDescriptor(identity, 'v1');
            targetNode = {
              universeId: identity.id,
              compactCode: code,
              identity,
              seed128: desc.seed,
              name: `Universo Quântico-${parsed.universeIndex} (Q${parsed.decoded.galaxyIndex + 1})`,
              generationDepth: Math.min(8, Math.max(1, parsed.universeIndex - 1)),
              parentUniverseId: mcr.activeUniverseId,
              branchPolarization: pol,
              cycleNumber: mcr.cycleCount + 1,
              repulsiveBias: pol === 'alfa-lumen' ? 1.15 : pol === 'beta-sombra' ? 0.86 : 1.0,
              echoVestigeNote: `Alcançado por Salto Quântico direto para ${parsed.quantumCoord}.`,
              createdAt: Date.now(),
            };
            nextMcr = {
              ...mcr,
              universes: { ...mcr.universes, [targetNode.universeId]: targetNode },
              universeOrder: [...mcr.universeOrder, targetNode.universeId],
            };
          }
        }
      }

      const resolvedUniverseIndex =
        nextMcr.universeOrder.indexOf(targetNode.universeId) >= 0
          ? nextMcr.universeOrder.indexOf(targetNode.universeId) + 1
          : parsed.universeIndex;

      // Verifica primeiro se a seed pertence a um mundo já conhecido no universo alvo
      const targetBaseCatalog = buildProceduralUniverse(targetNode);
      const targetSeedHex = parsed.decoded.seed64Hex;
      let destPlanet = Array.from(targetBaseCatalog.planetsById.values()).find(
        (p) => p.seed64 === targetSeedHex,
      );
      let destSystem = destPlanet
        ? targetBaseCatalog.systems.find((s) => s.id === destPlanet!.systemId)
        : undefined;

      if (!destPlanet || !destSystem) {
        const sceneX = Number((((parsed.decoded.voxelX % 45) + 45) % 45 - 22).toFixed(1));
        const sceneY = Number((parsed.decoded.voxelY % 12).toFixed(1));
        const sceneZ = Number((((parsed.decoded.voxelZ % 45) + 45) % 45 - 22).toFixed(1));
        const resolved = resolveWorldBySeed64({
          seed64: parsed.seed64,
          universeNode: targetNode,
          sceneCoordsOverride:
            parsed.decoded.voxelX === 0 && parsed.decoded.voxelZ === 0
              ? undefined
              : { x: sceneX, y: sceneY, z: sceneZ },
        });
        destPlanet = resolved.planet;
        destSystem = resolved.system;
      }

      setMcr({ ...nextMcr, activeUniverseId: targetNode.universeId });
      setExploredUniverseIds((prev) =>
        prev.includes(targetNode!.universeId) ? prev : [...prev, targetNode!.universeId],
      );

      setSocietiesByWorld((prev) => {
        const next = { ...prev };
        if (!next[destPlanet!.id]) {
          next[destPlanet!.id] = createInitialWorldSociety(destPlanet!);
        }
        return next;
      });

      setSpacecraft((prev) => ({
        ...prev,
        mode: opts?.toFlightOrbit ? 'in-flight' : 'landed',
        warpCharges: prev.warpCharges > 0 ? prev.warpCharges - 1 : prev.warpCharges,
        flightsCompleted: opts?.toFlightOrbit ? prev.flightsCompleted + 1 : prev.flightsCompleted,
      }));

      setTravelState((prev) => {
        const prevExplored = prev.exploredWorlds ?? {};
        const nextRecord = buildExploredWorldRecord(
          destPlanet!,
          destSystem!,
          targetNode!.name,
          prevExplored[destPlanet!.id],
        );
        return {
          ...prev,
          activeWorldId: destPlanet!.id,
          currentSector: {
            galaxyIndex: parsed.decoded.galaxyIndex,
            x: parsed.decoded.voxelX,
            y: parsed.decoded.voxelY,
            z: parsed.decoded.voxelZ,
          },
          worlds: {
            ...prev.worlds,
            [destPlanet!.id]: prev.worlds[destPlanet!.id] ?? {
              visited: true,
              playerPosition: { ...destPlanet!.spawn },
              unlockedPortalIds: [],
              discoveriesCount: 0,
              lastTickProcessed: 1,
            },
          },
          exploredWorlds: {
            ...prevExplored,
            [destPlanet!.id]: nextRecord,
          },
        };
      });

      const finalCoord = formatPlanetQuantumCoord(destPlanet, resolvedUniverseIndex);
      setGalaxySelection(null);
      setGalaxyAstroSelection(null);
      setQuantumDrawerOpen(false);
      setGalaxyFocusSystemId(destSystem.id);
      setGalaxyFocusTrigger((n) => n + 1);
      setViewportSubMode(opts?.toFlightOrbit ? 'flight' : 'planet');
      setActiveTab('explore');
      pushNotice(
        `Salto Quântico ${opts?.toFlightOrbit ? '(Órbita)' : '(Pouso)'}: ${opts?.labelOverride ?? destPlanet.name} · ${finalCoord}`,
        'success',
      );
      return true;
    },
    [activeUniverseIndex, currentSector.galaxyIndex, mcr, pushNotice],
  );

  const handleJumpToAstro = useCallback(
    (astro: AutonomousAstroRecord) => {
      const targetUniverse = mcr.universes[astro.universeId] ?? activeUniverseNode;
      const uIdx = Math.max(1, mcr.universeOrder.indexOf(targetUniverse.universeId) + 1);
      const astroCoord = formatQuantumCoordString({
        universeIndex: uIdx,
        galaxyIndex: astro.galaxyIndex,
        voxelX: Math.round(astro.coordinates.x),
        voxelY: Math.round(astro.coordinates.y),
        voxelZ: Math.round(astro.coordinates.z),
        systemIndex: 1,
        bodySlot: 0,
      });
      handleQuantumJump(astroCoord, {
        toFlightOrbit: true,
        targetUniverseId: targetUniverse.universeId,
        labelOverride: `${astro.name} (${astro.coordinates.x}, ${astro.coordinates.y}, ${astro.coordinates.z})`,
      });
    },
    [activeUniverseNode, handleQuantumJump, mcr.universeOrder, mcr.universes],
  );

  const selectAndTrackTarget = useCallback((target: SpaceTrackableTarget) => {
    setTrackedTarget(target);
    setTrackingEnabled(true);
    setSpaceSearchOpen(false);

    if (target.kind === 'probe') {
      setGalaxySelection(null);
      setGalaxyAstroSelection(null);
      setDeepCatalogSelection(null);
      setNasaProbeSelection(target.probe);
      return;
    }
    if (target.kind === 'planet') {
      setGalaxyAstroSelection(null);
      setDeepCatalogSelection(null);
      setNasaProbeSelection(null);
      setGalaxySelection(target.planet);
      return;
    }
    if (target.kind === 'star-system') {
      setGalaxyAstroSelection(null);
      setDeepCatalogSelection(null);
      setNasaProbeSelection(null);
      setGalaxySelection(target.system.planets[0] ?? null);
      return;
    }
    if (target.kind === 'astro') {
      setGalaxySelection(null);
      setDeepCatalogSelection(null);
      setNasaProbeSelection(null);
      setGalaxyAstroSelection(target.astro);
      return;
    }
    if (target.kind === 'deep-star') {
      setGalaxySelection(null);
      setGalaxyAstroSelection(null);
      setNasaProbeSelection(null);
      setDeepCatalogSelection(target.deepObject);
      return;
    }
    // ship
    setGalaxyAstroSelection(null);
    setDeepCatalogSelection(null);
    setNasaProbeSelection(null);
    setGalaxySelection(target.planet);
  }, []);

  const handleJumpToDeepObject = useCallback(
    (deepObj: DeepSpaceCatalogObject, toFlightOrbit: boolean) => {
      const coord = formatQuantumCoordString({
        universeIndex: activeUniverseIndex,
        galaxyIndex: deepObj.galaxyIndex,
        voxelX: Math.round(deepObj.coordinates.x),
        voxelY: Math.round(deepObj.coordinates.y),
        voxelZ: Math.round(deepObj.coordinates.z),
        systemIndex: 1,
        bodySlot: 0,
      });
      handleQuantumJump(coord, {
        toFlightOrbit,
        labelOverride: `${deepObj.name} (${deepObj.coordinates.x}, ${deepObj.coordinates.y}, ${deepObj.coordinates.z})`,
      });
    },
    [activeUniverseIndex, handleQuantumJump],
  );

  const handleResetSave = useCallback(() => {
    clearSavedGameState();
    const freshMcr = createInitialMcrState();
    const freshRoot = freshMcr.universes[freshMcr.activeUniverseId];
    const freshCatalog = buildProceduralUniverse(freshRoot);
    setMcr(freshMcr);
    setExploredUniverseIds([freshMcr.activeUniverseId]);
    setAutonomous(createInitialAutonomousExpansionState());
    setOpening(createOpeningProgress(true));
    setTelemetry(INITIAL_TELEMETRY);
    setSpacecraft(createInitialSpacecraftState());
    setTravelState(createFreshTravelState(freshCatalog, freshRoot.name));
    setDiscoveries([]);
    setSocietiesByWorld(createFreshSocieties(freshCatalog));
    setEcologyByWorld({});
    setFleetExpeditions([]);
    setCombatStats({ battlesWon: 0, peacefulPacifications: 0, retreats: 0 });
    setViewportSubMode('planet');
    setActiveTab('explore');
    setCharacterScreenOpen(true);
    setLastSavedAt(null);
    pushNotice('Missão reiniciada no Planeta 001. Selecione ou personalize seu explorador humano.', 'info');
  }, [pushNotice]);

  const handleExportSaveJson = useCallback(
    () => exportSaveSnapshotJson(buildCurrentSaveData()),
    [buildCurrentSaveData],
  );

  const handleImportSaveJson = useCallback(
    (jsonText: string) => {
      const migrated = importSaveSnapshotJson(jsonText, buildCurrentSaveData());
      if (!migrated) return false;
      setCngMode(migrated.cngMode);
      if (migrated.aaaGraphics) setAaaGraphics(migrated.aaaGraphics);
      if (migrated.characterProfile) setCharacterProfile(migrated.characterProfile);
      if (migrated.savedCharacters) setSavedCharacters(migrated.savedCharacters);
      setOpening(migrated.opening);
      setTelemetry(migrated.telemetry);
      setSpacecraft(migrated.spacecraft);
      setTravelState(migrated.travelState);
      setMcr(migrated.mcr);
      setExploredUniverseIds(migrated.exploredUniverseIds ?? [migrated.mcr.activeUniverseId]);
      if (migrated.autonomous) setAutonomous(migrated.autonomous);
      setDiscoveries(migrated.discoveries);
      setSocietiesByWorld(migrated.societiesByWorld);
      if (migrated.ecologyByWorld) setEcologyByWorld(migrated.ecologyByWorld);
      if (migrated.fleetExpeditions) setFleetExpeditions(migrated.fleetExpeditions);
      if (migrated.combatStats) setCombatStats(migrated.combatStats);
      saveGameState(migrated);
      setLastSavedAt(Date.now());
      pushNotice('Save v3 importado e sincronizado com sucesso!', 'success');
      return true;
    },
    [buildCurrentSaveData, pushNotice],
  );

  const cycleMorphForm = useCallback(() => {
    if (telemetry.unlockedForms.length <= 1) return;
    const idx = telemetry.unlockedForms.indexOf(telemetry.activeFormId);
    const nextForm = telemetry.unlockedForms[(idx + 1) % telemetry.unlockedForms.length];
    setTelemetry((prev) => ({ ...prev, activeFormId: nextForm }));
    const def = getOrganicFormDef(nextForm);
    cosmicAudio.playScanPing();
    pushNotice(`Forma ativa alterada para: ${def.name}`, 'info');
  }, [pushNotice, telemetry.activeFormId, telemetry.unlockedForms]);

  const toggleMute = () => {
    cosmicAudio.muted = !muted;
    setMuted(!muted);
  };

  const activeFormDef = getOrganicFormDef(telemetry.activeFormId);

  const navItems: ReadonlyArray<readonly [AppTab, string]> = [
    ['explore', 'Explorar 3D'],
    ['planet', 'Painel Planetário'],
    ['fleet', 'Nave & Portais'],
    ['catalog', 'Catálogo & Formas'],
    ['cowila', 'Cowila & MCR'],
    ['masterplan', 'Plano Mestre'],
  ];

  const handleJoystickUpdate = useCallback((clientX: number, clientY: number, rect: DOMRect) => {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(18, rect.width * 0.36);
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clampedDist;
    const ky = Math.sin(angle) * clampedDist;
    setJoyKnob({ x: kx, y: ky });
    touchInputRef.current.moveX = kx / maxR;
    touchInputRef.current.moveZ = ky / maxR;
  }, []);

  const resetJoystick = useCallback(() => {
    joyPointerIdRef.current = null;
    setJoyActive(false);
    setJoyKnob({ x: 0, y: 0 });
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveZ = 0;
  }, []);

  useEffect(() => {
    if (!joyActive) return;

    const onWindowPointerMove = (e: PointerEvent) => {
      if (joyPointerIdRef.current !== null && e.pointerId !== joyPointerIdRef.current) return;
      const el = joystickRef.current;
      if (!el) return;
      handleJoystickUpdate(e.clientX, e.clientY, el.getBoundingClientRect());
    };

    const onWindowTouchMove = (e: TouchEvent) => {
      const el = joystickRef.current;
      if (!el || e.touches.length === 0) return;
      const t = e.touches[0];
      handleJoystickUpdate(t.clientX, t.clientY, el.getBoundingClientRect());
    };

    const onWindowRelease = (e: PointerEvent) => {
      if (joyPointerIdRef.current !== null && e.pointerId !== joyPointerIdRef.current) return;
      resetJoystick();
    };

    const onWindowStop = () => {
      resetJoystick();
    };

    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', onWindowRelease);
    window.addEventListener('pointercancel', onWindowRelease);
    window.addEventListener('touchmove', onWindowTouchMove, { passive: true });
    window.addEventListener('touchend', onWindowStop);
    window.addEventListener('touchcancel', onWindowStop);
    window.addEventListener('blur', onWindowStop);

    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowRelease);
      window.removeEventListener('pointercancel', onWindowRelease);
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowStop);
      window.removeEventListener('touchcancel', onWindowStop);
      window.removeEventListener('blur', onWindowStop);
    };
  }, [handleJoystickUpdate, joyActive, resetJoystick]);

  useEffect(() => {
    if (!jetActive) return;
    const stopJet = () => {
      touchInputRef.current.jetpack = false;
      setJetActive(false);
    };
    window.addEventListener('pointerup', stopJet);
    window.addEventListener('pointercancel', stopJet);
    window.addEventListener('touchend', stopJet);
    window.addEventListener('touchcancel', stopJet);
    window.addEventListener('blur', stopJet);
    return () => {
      window.removeEventListener('pointerup', stopJet);
      window.removeEventListener('pointercancel', stopJet);
      window.removeEventListener('touchend', stopJet);
      window.removeEventListener('touchcancel', stopJet);
      window.removeEventListener('blur', stopJet);
    };
  }, [jetActive]);

  useEffect(() => {
    if (!show3DViewport || dockCollapsed || viewportSubMode === 'galaxy') {
      resetJoystick();
      touchInputRef.current.jetpack = false;
      setJetActive(false);
    }
  }, [dockCollapsed, resetJoystick, show3DViewport, viewportSubMode]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#070b14] text-slate-100">
      {/* Top Bar Contract: 3 zonas estritas (Logo/Drawer Mobile | Links Desktop | Ação Primária) */}
      <header className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-slate-800/90 bg-[#070b14] px-3 sm:h-14 sm:gap-6 sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/90 text-slate-200 hover:bg-slate-800 md:hidden shrink-0"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('explore');
              setMobileMenuOpen(false);
            }}
            className="font-display truncate text-sm font-bold tracking-tight text-slate-50 sm:text-lg"
          >
            Tomas Vagabundo
          </a>
        </div>

        <nav className="hidden items-center gap-5 text-sm font-medium md:flex">
          {navItems.map(([tabId, label]) => (
            <button
              key={tabId}
              type="button"
              onClick={() => setActiveTab(tabId)}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tabId
                  ? 'border-sky-400 text-slate-50'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCharacterScreenOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-950/40 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-900/60 whitespace-nowrap shrink-0"
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{characterProfile.name.split(' ')[0]}</span>
            <span className="sm:hidden">Avatar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('explore');
              setViewportSubMode('planet');
              setMobileMenuOpen(false);
              setQuickBuildOpen((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0 sm:px-4 sm:py-2"
          >
            <Hammer className="h-3.5 w-3.5 sm:hidden" />
            <span>Construir</span>
            <span className="hidden sm:inline">Base</span>
          </button>
        </div>

        {/* Drawer Organizado Mobile */}
        {mobileMenuOpen && (
          <div className="absolute inset-x-0 top-full z-40 border-b border-slate-800 bg-[#0a0f1d] p-3 shadow-2xl md:hidden">
            <div className="grid grid-cols-1 gap-1.5">
              {navItems.map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => {
                    setActiveTab(tabId);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    activeTab === tabId
                      ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                      : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
                  }`}
                >
                  <span>{label}</span>
                  {activeTab === tabId && (
                    <span className="text-[11px] font-semibold text-sky-400">Ativo</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="relative flex-1 overflow-hidden">
        {/* Viewport 3D sempre montado quando em explorar */}
        <div className={show3DViewport ? 'h-full w-full' : 'hidden'}>
          <SpaceViewport
            mode={viewportSubMode}
            activePlanet={activePlanet}
            activeSystem={activeSystem}
            systems={universe.systems}
            galaxyIndex={currentSector.galaxyIndex}
            autonomousAstros={directoryAstros}
            placements={allPlacements}
            visorActive={visorActive}
            cameraPreset={cameraPreset}
            cameraPresetTrigger={cameraPresetTrigger}
            galaxyFocusSystemId={galaxyFocusSystemId}
            galaxyFocusTrigger={galaxyFocusTrigger}
            trackedTarget={trackedTarget}
            trackingEnabled={trackingEnabled}
            galaxyZoomCommand={galaxyZoomCommand}
            simTimeSpeedDaysPerSec={simTimeSpeedDaysPerSec}
            resetEpochNonce={resetEpochNonce}
            activeFormId={telemetry.activeFormId}
            characterProfile={characterProfile}
            activeAnimAction={activeCombat ? 'combat' : null}
            dualGravityActive={mcr.dualGravityMode === 'dual-repulsivo'}
            spacecraft={spacecraft}
            propulsionMode={propulsionMode}
            cngProfile={cngProfile}
            softwareRenderer={capabilities.softwareRenderer}
            touchInputRef={touchInputRef}
            onScanDiscovery={handleScanDiscovery}
            onHarvestResource={handleHarvestResource}
            onOpenPortalModal={() => setActiveTab('fleet')}
            onBoardSpaceship={handleTakeoffSpacecraft}
            onLandOnPlanet={handleLandFromFlight}
            onSelectGalaxyPlanet={(planet) => {
              const sys =
                universe.systems.find((s) => s.id === planet.systemId) ?? activeSystem;
              selectAndTrackTarget({
                kind: 'planet',
                id: planet.id,
                planet,
                system: sys,
              });
            }}
            onSelectGalaxyAstro={(astro) => {
              selectAndTrackTarget({ kind: 'astro', id: astro.id, astro });
            }}
            onSelectSpaceTarget={selectAndTrackTarget}
            onSpaceTrackerTelemetry={setSpaceTrackerTelemetry}
            onPlayerMove={handlePlayerMove}
            onFlightTelemetry={(planet, dist, speed) => setFlightNearest({ planet, dist, speed })}
            onFlightSimTelemetry={handleFlightSimTelemetry}
            onPerformanceSample={(fps, ms) => {
              setFpsStats({ fps, ms });
              if (aaaGraphics.adaptiveQuality && fps > 0 && fps < 24) {
                lowFpsStreakRef.current += 1;
                if (lowFpsStreakRef.current >= 4) {
                  lowFpsStreakRef.current = 0;
                  const stepped = stepDownQualityPreset(aaaGraphics.quality);
                  if (stepped !== aaaGraphics.quality) {
                    setAaaGraphics((prev) => ({ ...prev, quality: stepped }));
                  }
                }
              } else {
                lowFpsStreakRef.current = 0;
              }
            }}
            onToggleVisor={() => setVisorActive((v) => !v)}
            onToggleMap={() =>
              setViewportSubMode((m) => {
                const next = m === 'galaxy' ? 'planet' : 'galaxy';
                if (next === 'galaxy') {
                  setGalaxySelection(null);
                  setGalaxyAstroSelection(null);
                  setDeepCatalogSelection(null);
                  setNasaProbeSelection(null);
                  setGalaxyFocusSystemId(activeSystem.id);
                  setGalaxyFocusTrigger((n) => n + 1);
                  setTrackedTarget({
                    kind: 'planet',
                    id: activePlanet.id,
                    planet: activePlanet,
                    system: activeSystem,
                  });
                  setTrackingEnabled(true);
                }
                return next;
              })
            }
            onToggleHud={() => setDockCollapsed((c) => !c)}
          />
        </div>

        {/* HUD Superior Esquerdo Compacto & Recolhível */}
        {show3DViewport && (
          <div className="pointer-events-auto absolute top-2.5 left-2.5 z-10 w-[min(272px,calc(100vw-20px))] rounded-xl border border-slate-800/95 bg-[#0a0f1d]/88 px-3 py-2 shadow-lg sm:top-4 sm:left-4 sm:w-80 sm:px-3.5 sm:py-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display min-w-0 flex-1 truncate text-sm font-bold text-slate-50 sm:text-base">
                {viewportSubMode === 'galaxy'
                  ? universe.galaxyName
                  : viewportSubMode === 'flight'
                    ? `Voo · ${activeSystem.name}`
                    : activePlanet.name}
              </h2>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-mono-tabular text-[11px] font-semibold text-sky-400">
                  {Math.round(telemetry.hazardShield)}%
                </span>
                <button
                  type="button"
                  onClick={() => setHudExpanded((e) => !e)}
                  aria-label={hudExpanded ? 'Recolher detalhes' : 'Expandir detalhes'}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/80 text-slate-300 hover:text-slate-100"
                >
                  {hudExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="truncate">
                {viewportSubMode === 'galaxy'
                  ? `Em órbita: ${activeSystem.name} (${activeSystem.coordinates.x}, ${activeSystem.coordinates.y}, ${activeSystem.coordinates.z})`
                  : viewportSubMode === 'flight'
                    ? `${Math.round(flightNearest.speed)} u/s · Comb. ${Math.round(spacecraft.fuel)}%`
                    : `${getBiomeLabel(activePlanet.biome)} · ${activePlanet.temperatureC}°C · ${(activePlanet.gravityG ?? 1).toFixed(2)}g`}
              </span>
              <span className="font-mono-tabular text-amber-300 shrink-0">{telemetry.credits} u</span>
            </div>

            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-sky-400 transition-all"
                style={{
                  width: `${Math.min(100, (telemetry.hazardShield / telemetry.maxHazardShield) * 100)}%`,
                }}
              />
            </div>

            {viewportSubMode === 'galaxy' && (
              <div className="mt-1.5 space-y-1.5">
                <div className="font-mono-tabular flex items-center justify-between gap-2 text-[10px] text-cyan-300">
                  <span className="truncate">
                    {activeUniverseNode.compactCode} · {activePlanet.name} · {activeQuantumCoord}
                  </span>
                </div>

                {spaceTrackerTelemetry && (
                  <div className="space-y-1">
                    <div className="font-mono-tabular flex items-center justify-between gap-1.5 rounded-md border border-slate-800 bg-slate-950/70 px-2 py-1 text-[10px] text-slate-300">
                      <span className="truncate">
                        {spaceTrackerTelemetry.scaleLabel} · Cam ({spaceTrackerTelemetry.cameraPosition.x},{' '}
                        {spaceTrackerTelemetry.cameraPosition.y}, {spaceTrackerTelemetry.cameraPosition.z})
                      </span>
                      <button
                        type="button"
                        onClick={() => setTrackingEnabled((v) => !v)}
                        className={`rounded px-1.5 py-0.5 text-[9px] font-semibold shrink-0 ${
                          trackingEnabled && trackedTargetLabel
                            ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-500/40'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {trackingEnabled && trackedTargetLabel ? 'Rastreio ON' : 'Rastreio OFF'}
                      </button>
                    </div>
                    <div className="font-mono-tabular flex items-center justify-between gap-1 rounded-md border border-slate-800/90 bg-slate-950/75 px-2 py-1 text-[9px] text-slate-300">
                      <span className="truncate text-emerald-300">
                        J2000: {spaceTrackerTelemetry.simEpochIso ?? 'Atual'}
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {(
                          [
                            [0, '||'],
                            [1 / 86400, 'Real'],
                            [1, '1d/s'],
                            [15, '15d/s'],
                            [365, '1a/s'],
                          ] as const
                        ).map(([spd, lbl]) => (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() => setSimTimeSpeedDaysPerSec(spd)}
                            className={`rounded px-1 py-0.5 text-[9px] font-semibold ${
                              Math.abs(simTimeSpeedDaysPerSec - spd) < 1e-6
                                ? 'bg-sky-500 text-slate-950'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setResetEpochNonce((n) => n + 1)}
                          className="rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-semibold text-emerald-200 hover:bg-emerald-500/35"
                        >
                          Hoje
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {trackedTargetLabel && (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-sky-500/30 bg-sky-950/35 px-2 py-1 text-[10px] text-sky-200">
                    <span className="inline-flex min-w-0 items-center gap-1 truncate">
                      <Crosshair className="h-3 w-3 text-sky-400 shrink-0" />
                      <span className="truncate">Alvo: {trackedTargetLabel}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setGalaxyZoomCommand((prev) => ({
                          dir: 'approach',
                          nonce: (prev?.nonce ?? 0) + 1,
                        }))
                      }
                      className="rounded bg-sky-500/25 px-1.5 py-0.5 text-[9px] font-semibold text-sky-100 hover:bg-sky-500/40 shrink-0"
                    >
                      Aproximar
                    </button>
                  </div>
                )}

                {/* Busca Espacial Direta (Estrelas, Planetas, Buracos Negros, Andrômeda, Nave) */}
                <div className="relative">
                  <div className="flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-950/90 px-2 py-1">
                    <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={spaceSearchQuery}
                      onFocus={() => setSpaceSearchOpen(true)}
                      onChange={(e) => {
                        setSpaceSearchQuery(e.target.value);
                        setSpaceSearchOpen(true);
                      }}
                      placeholder="Rastrear estrela, planeta, M31, quasar..."
                      className="min-w-0 flex-1 bg-transparent text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none"
                    />
                    {spaceSearchOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setSpaceSearchOpen(false);
                          setSpaceSearchQuery('');
                        }}
                        aria-label="Fechar busca espacial"
                        className="text-slate-400 hover:text-slate-200"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {spaceSearchOpen && (
                    <div className="absolute inset-x-0 top-full z-40 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-700 bg-[#080e1c]/98 p-1 shadow-2xl">
                      {spaceSearchResults.length === 0 ? (
                        <p className="px-2 py-2 text-[11px] text-slate-400">
                          Nenhum astro encontrado neste setor.
                        </p>
                      ) : (
                        spaceSearchResults.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => selectAndTrackTarget(item.target)}
                            className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left hover:bg-slate-800/80"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[11px] font-semibold text-slate-100">
                                {item.label}
                              </p>
                              <p className="font-mono-tabular truncate text-[9px] text-slate-400">
                                {item.subtitle}
                              </p>
                            </div>
                            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-sky-300 shrink-0">
                              {item.badge}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {!hudExpanded && opening.phase === 'awaiting_ship_exit' && (
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-1.5 text-[11px] text-amber-200">
                <span className="truncate">Saia da Nave para escanear</span>
                <button
                  type="button"
                  onClick={handleExitShipProtocol}
                  className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-semibold text-slate-950 hover:bg-amber-400 shrink-0"
                >
                  Sair da Nave
                </button>
              </div>
            )}

            {hudExpanded && (
              <div className="mt-2 space-y-2 border-t border-slate-800/80 pt-2 text-xs text-slate-300">
                <div className="font-mono-tabular flex items-center justify-between text-[10px] text-slate-400">
                  <span className="truncate">{activeQuantumCoord}</span>
                  <span className="shrink-0">
                    {sheltered
                      ? 'Abrigo Ativo'
                      : activePlanet.distanceAu !== undefined
                        ? `${activePlanet.distanceAu.toFixed(2)} UA`
                        : `Sent.: ${activePlanet.sentinelActivity}`}
                  </span>
                </div>

                {activePlanet.nasaMissionTag && (
                  <div className="truncate text-[10px] font-semibold text-emerald-300">
                    {activePlanet.nasaMissionTag}
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] text-sky-300">
                  <span className="truncate">
                    {characterProfile.name} · {getCharacterClassDef(characterProfile.classId).name}
                  </span>
                  <span className="font-mono-tabular shrink-0">{discoveries.length} descobertas</span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span className="truncate">{getEnvironmentalSuitDef(characterProfile.equipment.suitEnvId).name}</span>
                  <span className="font-mono-tabular shrink-0">
                    O₂ {Math.round(telemetry.oxygen)}% · {Math.round(telemetry.warmth)}°
                  </span>
                </div>
                {suitWarning && (
                  <div className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[10px] text-amber-200">
                    {suitWarning}
                  </div>
                )}

                <div className="font-mono-tabular flex items-center justify-between gap-2 rounded-md border border-cyan-500/25 bg-cyan-950/25 px-2 py-1 text-[10px] text-cyan-200">
                  <span className="truncate">
                    2⁶⁴ Auto: {autonomous.totalWorldsGenerated} mundos · {autonomous.totalGalaxiesCharted}g · {autonomous.totalUniversesExpanded}u
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAutonomous((prev) => ({ ...prev, enabled: !prev.enabled }))
                    }
                    className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-100 hover:bg-cyan-500/40 shrink-0"
                  >
                    {autonomous.enabled ? 'Ativo' : 'Pausado'}
                  </button>
                </div>

                {opening.phase !== 'exploration_started' && (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-amber-200">
                    <span className="leading-snug">{getOpeningStepPrompt(opening)}</span>
                    {opening.phase === 'awaiting_ship_exit' && (
                      <button
                        type="button"
                        onClick={handleExitShipProtocol}
                        className="rounded bg-amber-500 px-2 py-1 text-[10px] font-semibold text-slate-950 hover:bg-amber-400 shrink-0"
                      >
                        Sair da Nave
                      </button>
                    )}
                  </div>
                )}

                <div className="font-mono-tabular flex items-center justify-between border-t border-slate-800/70 pt-1.5 text-[11px] text-slate-300">
                  <span>Fe {telemetry.inventory.ferrite}</span>
                  <span>C {telemetry.inventory.carbon}</span>
                  <span>Cr {telemetry.inventory.crystal}</span>
                  <span>Ch {telemetry.inventory.chromatic}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Toast de Eventos Discreto */}
        {notice && show3DViewport && (
          <div
            className={`pointer-events-none absolute top-2.5 right-2.5 z-20 max-w-[220px] rounded-lg border px-3 py-1.5 text-[11px] font-medium shadow-lg sm:top-4 sm:right-4 sm:max-w-sm sm:px-4 sm:py-2 sm:text-xs ${
              notice.tone === 'success'
                ? 'border-emerald-500/40 bg-[#081a15]/95 text-emerald-200'
                : notice.tone === 'warn'
                  ? 'border-amber-500/40 bg-[#1c1408]/95 text-amber-200'
                  : 'border-sky-500/40 bg-[#0a1324]/95 text-sky-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Cabine de Navegação Espacial & Sensor de Pouso (Modo Voo · Física Completa) */}
        {show3DViewport && viewportSubMode === 'flight' && (
          <div className="absolute top-16 right-3 z-20 w-72 rounded-xl border border-slate-700 bg-[#0a0f1d]/95 p-3.5 shadow-xl sm:top-20 sm:right-4 sm:w-88 sm:p-4">
            <div className="flex items-center justify-between gap-2 text-[11px] text-sky-400">
              <span className="truncate font-semibold">
                Cabine · {spacecraft.shipName}
              </span>
              <span
                className={`font-mono-tabular font-semibold ${
                  (flightSimTelemetry?.hullIntegrityPct ?? spacecraft.hullIntegrity) < 40
                    ? 'text-rose-300'
                    : 'text-emerald-300'
                }`}
              >
                Casco {Math.round(flightSimTelemetry?.hullIntegrityPct ?? spacecraft.hullIntegrity)}%
              </span>
            </div>

            <div className="font-mono-tabular mt-1.5 grid grid-cols-3 gap-1.5 rounded-lg border border-slate-800 bg-slate-950/75 p-2 text-[10px] text-slate-300">
              <div>
                Vel: {flightSimTelemetry ? `${Math.round(flightSimTelemetry.speedMs)} m/s` : `${Math.round(flightNearest.speed)} u/s`}
              </div>
              <div>
                Temp: {flightSimTelemetry ? `${Math.round(kelvinToCelsius(flightSimTelemetry.hullTempK))}°C` : '15°C'}
              </div>
              <div>
                Esc: {Math.round(flightSimTelemetry?.shieldsPct ?? spacecraft.shieldsPct ?? 100)}%
              </div>
              <div>Comb: {Math.round(flightSimTelemetry?.fuelPct ?? spacecraft.fuel)}%</div>
              <div>Motores: {Math.round(flightSimTelemetry?.enginePowerPct ?? 100)}%</div>
              <div>
                Grav: {flightSimTelemetry ? `${flightSimTelemetry.localGravityG.toFixed(2)}g` : '0.00g'}
              </div>
            </div>

            {flightSimTelemetry && flightSimTelemetry.activeAlerts.length > 0 && (
              <div className="mt-2 rounded-md border border-rose-500/45 bg-rose-950/45 px-2 py-1 font-mono text-[10px] font-semibold text-rose-200">
                ▲ {flightSimTelemetry.activeAlerts[0]}
              </div>
            )}

            {flightNearest.planet && (
              <div className="mt-2 border-t border-slate-800 pt-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-cyan-300">
                    Alvo ({flightSimTelemetry ? `${Math.round(flightSimTelemetry.nearestPlanetDistKm).toLocaleString('pt-BR')} km` : `${flightNearest.dist.toFixed(1)} ua`})
                  </span>
                  <span className="font-mono-tabular text-[10px] text-slate-400">
                    {flightSimTelemetry?.orbitalStatus ?? 'Aproximação'}
                  </span>
                </div>
                <h3 className="font-display mt-0.5 text-base font-bold text-slate-50">
                  {flightNearest.planet.name}
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {getBiomeLabel(flightNearest.planet.biome)} · {flightNearest.planet.temperatureC}°C ·{' '}
                  {flightSimTelemetry?.inAtmosphere ? `${flightSimTelemetry.externalPressureBar.toFixed(2)} bar` : 'Vácuo'}
                </p>
              </div>
            )}

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {flightSimTelemetry?.destroyed ? (
                <button
                  type="button"
                  onClick={handleRepairShip}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-rose-400"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  Reconstruir Nave
                </button>
              ) : (
                flightNearest.planet && (
                  <button
                    type="button"
                    onClick={() => handleLandFromFlight(flightNearest.planet!)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                  >
                    <PlaneLanding className="h-4 w-4" />
                    Aproximar &amp; Pousar
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => setDiagnosticsOpen((v) => !v)}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold ${
                  diagnosticsOpen
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Activity className="h-3.5 w-3.5 text-sky-300" />
                Diagnóstico
              </button>
              <button
                type="button"
                onClick={() => handleOpenAtbEncounter('space')}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-500/45 bg-rose-500/15 px-2.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                <Swords className="h-3.5 w-3.5" />
                ATB
              </button>
            </div>
          </div>
        )}

        {/* Console Completo de Diagnóstico da Nave (Módulo 10) */}
        {show3DViewport && viewportSubMode === 'flight' && diagnosticsOpen && (
          <div className="absolute inset-x-3 bottom-24 z-30 mx-auto max-h-[68vh] max-w-4xl overflow-y-auto sm:inset-x-6 sm:bottom-28">
            <SpacecraftDiagnosticsPanel
              spacecraft={spacecraft}
              sim={flightSimTelemetry}
              propulsionMode={propulsionMode}
              onChangePropulsionMode={setPropulsionMode}
              onSelectShipClass={handleSelectShipClass}
              onRepairShip={handleRepairShip}
              onRefuelShip={handleRefuelShip}
              onClose={() => setDiagnosticsOpen(false)}
              compact
            />
          </div>
        )}

        {/* Controles Rápidos de Zoom Telescópico e Rastreio de Alvo no Mapa Galáctico */}
        {show3DViewport && viewportSubMode === 'galaxy' && (
          <div className="pointer-events-auto absolute right-2.5 bottom-36 z-10 flex flex-col gap-1.5 rounded-xl border border-slate-800/95 bg-[#0a0f1d]/92 p-1.5 shadow-xl sm:right-4 sm:bottom-44">
            <button
              type="button"
              title="Aproximar Zoom"
              aria-label="Aproximar Zoom"
              onClick={() =>
                setGalaxyZoomCommand((prev) => ({ dir: 'in', nonce: (prev?.nonce ?? 0) + 1 }))
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/90 text-slate-200 hover:bg-sky-500/20 hover:text-sky-300"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              title="Afastar Zoom"
              aria-label="Afastar Zoom"
              onClick={() =>
                setGalaxyZoomCommand((prev) => ({ dir: 'out', nonce: (prev?.nonce ?? 0) + 1 }))
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/90 text-slate-200 hover:bg-sky-500/20 hover:text-sky-300"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              title="Aproximar Alvo Selecionado"
              aria-label="Aproximar Alvo Selecionado"
              onClick={() =>
                setGalaxyZoomCommand((prev) => ({ dir: 'approach', nonce: (prev?.nonce ?? 0) + 1 }))
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/50 bg-sky-500/20 text-sky-300 hover:bg-sky-500/35"
            >
              <Focus className="h-4 w-4" />
            </button>
            <button
              type="button"
              title="Rastrear Nave Alfa"
              aria-label="Rastrear Nave Alfa"
              onClick={() =>
                selectAndTrackTarget({
                  kind: 'ship',
                  id: 'active-ship',
                  name: 'Nave Alfa',
                  planet: activePlanet,
                  system: activeSystem,
                })
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/45 bg-amber-500/15 text-amber-300 hover:bg-amber-500/30"
            >
              <Rocket className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Painel de Planeta Selecionado no Mapa Galáctico 3D */}
        {show3DViewport && viewportSubMode === 'galaxy' && galaxySelection && (
          <div className="absolute top-20 right-3 z-20 w-[min(320px,calc(100vw-24px))] rounded-xl border border-slate-700 bg-[#0a0f1d]/95 p-4 shadow-xl sm:right-4 sm:w-84 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs text-sky-400">
                {getBiomeLabel(galaxySelection.biome)} · {galaxySelection.worldClass ?? galaxySelection.civilizationEra}
              </p>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold shrink-0 ${
                  galaxySelection.universeLayer === 'nasa-real'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : galaxySelection.universeLayer === 'procedural-64'
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'bg-sky-500/20 text-sky-300'
                }`}
              >
                {galaxySelection.universeLayer === 'nasa-real'
                  ? 'NASA Real'
                  : galaxySelection.universeLayer === 'procedural-64'
                    ? 'Setor 2⁶⁴'
                    : 'Canônico'}
              </span>
            </div>
            <h3 className="font-display mt-1 text-lg font-bold text-slate-50 sm:text-xl">
              {galaxySelection.name}
            </h3>
            {galaxySelectionSystem && (
              <p className="font-mono-tabular mt-0.5 text-[11px] text-amber-300">
                Estrela: {galaxySelectionSystem.name} · ({galaxySelectionSystem.coordinates.x},{' '}
                {galaxySelectionSystem.coordinates.y}, {galaxySelectionSystem.coordinates.z})
              </p>
            )}
            {galaxySelection.nasaMissionTag && (
              <p className="mt-0.5 text-[11px] font-medium text-emerald-300">
                {galaxySelection.nasaMissionTag}
              </p>
            )}
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {galaxySelection.description}
            </p>
            <div className="font-mono-tabular mt-2.5 space-y-1 border-t border-slate-800 pt-2.5 text-[11px] text-slate-300">
              <div className="text-cyan-300">
                Coord. Quântica: {formatPlanetQuantumCoord(galaxySelection, activeUniverseIndex)}
              </div>
              <div>
                {galaxySelection.naifId ? `${galaxySelection.naifId} · ` : ''}Seed 64-bit: 0x{galaxySelection.seed64 ?? '0000000000000000'}
              </div>
              <div>
                Glifos: {galaxySelection.glyphAddress} · {galaxySelection.bodiesInSystem ?? 1} corpos
              </div>
              <div>
                Gravidade: {(galaxySelection.gravityG ?? 1).toFixed(2)}g · Órbita:{' '}
                {galaxySelection.distanceAu?.toFixed(2) ?? '1.00'} UA ·{' '}
                {galaxySelection.orbitalPeriodDays ? `${Math.round(galaxySelection.orbitalPeriodDays)}d` : '—'}
              </div>
              {galaxySelection.keplerian && (
                <div className="text-emerald-300">
                  Kepler: e={galaxySelection.keplerian.eccentricity.toFixed(3)} · i={galaxySelection.keplerian.inclinationDeg.toFixed(1)}° ·{' '}
                  {galaxySelection.perihelionAu ?? '—'}–{galaxySelection.aphelionAu ?? '—'} UA ·{' '}
                  {galaxySelection.meanOrbitalVelocityKms ?? '—'} km/s
                </div>
              )}
              {galaxySelectionSystem?.habitableZoneAu && (
                <div className="text-sky-300">
                  Zona Habitável (Kopparapu): {galaxySelectionSystem.habitableZoneAu.inner}–{galaxySelectionSystem.habitableZoneAu.outer} UA
                </div>
              )}
              {galaxySelectionPlan && (
                <div className="text-cyan-300">
                  Δv Req.: {galaxySelectionPlan.requiredDeltaVMs} m/s · Comb. ~{galaxySelectionPlan.fuelCostPct}% · Janela{' '}
                  {galaxySelectionPlan.launchWindowEfficiencyPct}%
                </div>
              )}
              {galaxySelectionPlan && (
                <div className="text-amber-300">
                  Solar: {galaxySelectionPlan.solarPowerWatts} W · DSN:{' '}
                  {formatDsnLatency(galaxySelectionPlan.commLatencySec)}
                </div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleTravelToPlanet(galaxySelection, false)}
                className="flex-1 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 whitespace-nowrap"
              >
                {galaxySelection.id === activePlanet.id ? 'Pousar na Superfície' : 'Salto Quântico (Pousar)'}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleQuantumJump(
                    formatPlanetQuantumCoord(galaxySelection, activeUniverseIndex),
                    { toFlightOrbit: true, labelOverride: galaxySelection.name },
                  )
                }
                className="rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-2.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 whitespace-nowrap"
              >
                Órbita
              </button>
              <button
                type="button"
                onClick={() => {
                  selectAndTrackTarget({
                    kind: 'planet',
                    id: galaxySelection.id,
                    planet: galaxySelection,
                    system: galaxySelectionSystem ?? activeSystem,
                  });
                  setGalaxyZoomCommand((prev) => ({ dir: 'approach', nonce: (prev?.nonce ?? 0) + 1 }));
                }}
                className="rounded-lg border border-sky-500/50 bg-sky-500/15 px-2.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap"
              >
                Aproximar
              </button>
              <button
                type="button"
                onClick={() => setGalaxySelection(null)}
                className="rounded-lg border border-slate-700 px-2.5 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        {/* Painel de Astro Profundo Selecionado no Mapa Galáctico 3D */}
        {show3DViewport && viewportSubMode === 'galaxy' && galaxyAstroSelection && (
          <div className="absolute top-20 right-3 z-20 w-[min(320px,calc(100vw-24px))] rounded-xl border border-amber-500/45 bg-[#0a0f1d]/95 p-4 shadow-xl sm:right-4 sm:w-84 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300 uppercase">
                {galaxyAstroSelection.kind === 'black-hole'
                  ? 'Buraco Negro'
                  : galaxyAstroSelection.kind === 'white-hole'
                    ? 'Buraco Branco'
                    : galaxyAstroSelection.kind === 'quasar'
                      ? 'Quasar'
                      : galaxyAstroSelection.kind === 'constellation'
                        ? 'Constelação'
                        : galaxyAstroSelection.kind === 'comet'
                          ? 'Cometa'
                          : galaxyAstroSelection.kind === 'meteor'
                            ? 'Meteoro'
                            : galaxyAstroSelection.kind === 'pulsar'
                              ? 'Pulsar'
                              : galaxyAstroSelection.kind === 'nebula'
                                ? 'Nebulosa'
                                : 'Cinturão'}
              </span>
              <span className="font-mono-tabular text-[11px] text-cyan-300">
                G{galaxyAstroSelection.galaxyIndex + 1}
              </span>
            </div>
            <h3 className="font-display mt-1.5 text-lg font-bold text-slate-50">
              {galaxyAstroSelection.name}
            </h3>
            <div className="font-mono-tabular mt-2.5 space-y-1 border-t border-slate-800 pt-2.5 text-[11px] text-slate-300">
              <div className="text-amber-300">
                Coordenadas: ({galaxyAstroSelection.coordinates.x}, {galaxyAstroSelection.coordinates.y},{' '}
                {galaxyAstroSelection.coordinates.z})
              </div>
              <div>Seed 64-bit: 0x{galaxyAstroSelection.seed64}</div>
              <div>
                Luminosidade: {galaxyAstroSelection.luminositySolar.toLocaleString('pt-BR')} L☉
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleJumpToAstro(galaxyAstroSelection)}
                className="flex-1 rounded-lg bg-amber-400 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-300 whitespace-nowrap"
              >
                Salto Quântico p/ Órbita
              </button>
              <button
                type="button"
                onClick={() => {
                  selectAndTrackTarget({
                    kind: 'astro',
                    id: galaxyAstroSelection.id,
                    astro: galaxyAstroSelection,
                  });
                  setGalaxyZoomCommand((prev) => ({ dir: 'approach', nonce: (prev?.nonce ?? 0) + 1 }));
                }}
                className="rounded-lg border border-sky-500/50 bg-sky-500/15 px-2.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap"
              >
                Aproximar
              </button>
              <button
                type="button"
                onClick={() => setGalaxyAstroSelection(null)}
                className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        {/* Painel de Estrela Distante / Nebulosa / Galáxia Satélite Selecionada via Zoom ou Busca */}
        {show3DViewport && viewportSubMode === 'galaxy' && deepCatalogSelection && (
          <div className="absolute top-20 right-3 z-20 w-[min(320px,calc(100vw-24px))] rounded-xl border border-cyan-500/45 bg-[#0a0f1d]/95 p-4 shadow-xl sm:right-4 sm:w-84 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-300 uppercase">
                {deepCatalogSelection.category}
              </span>
              <span className="font-mono-tabular text-[11px] text-sky-300">
                {deepCatalogSelection.distanceLy.toLocaleString('pt-BR')} anos-luz
              </span>
            </div>
            <h3 className="font-display mt-1.5 text-lg font-bold text-slate-50">
              {deepCatalogSelection.name}
            </h3>
            <p className="mt-0.5 text-xs text-cyan-200">{deepCatalogSelection.spectralClass}</p>
            <div className="font-mono-tabular mt-2.5 space-y-1 border-t border-slate-800 pt-2.5 text-[11px] text-slate-300">
              <div className="text-amber-300">
                Coordenadas: ({deepCatalogSelection.coordinates.x}, {deepCatalogSelection.coordinates.y},{' '}
                {deepCatalogSelection.coordinates.z})
              </div>
              <div>Seed 64-bit: 0x{deepCatalogSelection.seed64}</div>
              <div>
                Luminosidade: {deepCatalogSelection.luminositySolar.toLocaleString('pt-BR')} L☉
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleJumpToDeepObject(deepCatalogSelection, true)}
                className="flex-1 rounded-lg bg-cyan-400 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 whitespace-nowrap"
              >
                Salto Quântico (Órbita)
              </button>
              <button
                type="button"
                onClick={() => handleJumpToDeepObject(deepCatalogSelection, false)}
                className="rounded-lg border border-sky-500/50 bg-sky-500/15 px-2.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap"
              >
                Pousar
              </button>
              <button
                type="button"
                onClick={() => {
                  selectAndTrackTarget({
                    kind: 'deep-star',
                    id: deepCatalogSelection.id,
                    deepObject: deepCatalogSelection,
                  });
                  setGalaxyZoomCommand((prev) => ({ dir: 'approach', nonce: (prev?.nonce ?? 0) + 1 }));
                }}
                className="rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 whitespace-nowrap"
              >
                Aproximar
              </button>
              <button
                type="button"
                onClick={() => setDeepCatalogSelection(null)}
                className="rounded-lg border border-slate-700 px-2.5 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        {/* Painel de Sonda Espacial Ativa NASA (Eyes on the Solar System) */}
        {show3DViewport && viewportSubMode === 'galaxy' && nasaProbeSelection && (
          <div className="absolute top-20 right-3 z-20 w-[min(320px,calc(100vw-24px))] rounded-xl border border-emerald-500/45 bg-[#0a0f1d]/95 p-4 shadow-xl sm:right-4 sm:w-84 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 uppercase">
                {nasaProbeSelection.missionClass}
              </span>
              <span className="font-mono-tabular text-[11px] text-amber-300">
                NAIF {nasaProbeSelection.naifId}
              </span>
            </div>
            <h3 className="font-display mt-1.5 text-lg font-bold text-slate-50">
              {nasaProbeSelection.name}
            </h3>
            <p className="mt-0.5 text-xs text-emerald-300">
              Alvo: {nasaProbeSelection.targetBodyName} · {nasaProbeSelection.status}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {nasaProbeSelection.summary}
            </p>
            <div className="font-mono-tabular mt-2.5 space-y-1 border-t border-slate-800 pt-2.5 text-[11px] text-slate-300">
              <div>Distância Heliocêntrica: {nasaProbeSelection.distanceAu.toFixed(2)} UA</div>
              <div>Velocidade Orbital: {nasaProbeSelection.speedKms.toFixed(1)} km/s</div>
              <div className="text-sky-300">Antena DSN: {nasaProbeSelection.dsnStation}</div>
              <div>
                Kepler: a={nasaProbeSelection.keplerian.semiMajorAxisAu} UA · e={nasaProbeSelection.keplerian.eccentricity} · i={nasaProbeSelection.keplerian.inclinationDeg}°
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const solarSys = universe.systems.find((s) => s.id === nasaProbeSelection.targetSystemId) ?? activeSystem;
                  selectAndTrackTarget({
                    kind: 'probe',
                    id: nasaProbeSelection.id,
                    probe: nasaProbeSelection,
                    system: solarSys,
                  });
                  setGalaxyZoomCommand((prev) => ({ dir: 'approach', nonce: (prev?.nonce ?? 0) + 1 }));
                }}
                className="flex-1 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-300 whitespace-nowrap"
              >
                Aproximar da Sonda
              </button>
              <button
                type="button"
                onClick={() => {
                  const solarSys = universe.systems.find((s) => s.id === 'sys-nasa-solar');
                  if (solarSys?.planets[0]) {
                    setNasaProbeSelection(null);
                    setGalaxySelection(solarSys.planets[0]);
                    setGalaxyFocusSystemId(solarSys.id);
                    setGalaxyFocusTrigger((n) => n + 1);
                  }
                }}
                className="rounded-lg border border-sky-500/50 bg-sky-500/15 px-2.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap"
              >
                Sistema Solar
              </button>
              <button
                type="button"
                onClick={() => setNasaProbeSelection(null)}
                className="rounded-lg border border-slate-700 px-2.5 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        {/* Painel de Coordenadas & Salto Quântico da Nave entre Universos, Galáxias, Sistemas e Astros */}
        {show3DViewport && viewportSubMode === 'galaxy' && quantumDrawerOpen && (
          <div className="absolute top-16 left-1/2 z-30 flex max-h-[calc(100vh-148px)] w-[min(680px,95vw)] -translate-x-1/2 flex-col overflow-hidden rounded-xl border border-cyan-500/45 bg-[#070d1c]/96 shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-50 sm:text-base">
                  Salto Quântico &amp; Diretório de Coordenadas 2⁶⁴
                </h3>
                <p className="font-mono-tabular text-[11px] text-cyan-300">
                  Órbita Atual: {activeSystem.name} ({activeSystem.coordinates.x},{' '}
                  {activeSystem.coordinates.y}, {activeSystem.coordinates.z}) · {activeQuantumCoord}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuantumDrawerOpen(false)}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
              >
                Fechar
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleQuantumJump(quantumCoordInput, { toFlightOrbit: false });
              }}
              className="border-b border-slate-800 bg-slate-950/60 px-4 py-3"
            >
              <label htmlFor="quantum-coord-input" className="block text-[11px] font-medium text-slate-300">
                Digite Coordenada Quântica (Ex: U2·G3·(120,-4,300)·S42·P2), Glifo (12 hex) ou Seed 64-bit:
              </label>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <input
                  id="quantum-coord-input"
                  type="text"
                  value={quantumCoordInput}
                  onChange={(e) => setQuantumCoordInput(e.target.value)}
                  placeholder={activeQuantumCoord}
                  className="font-mono-tabular min-w-[200px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setQuantumCoordInput(activeQuantumCoord)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-slate-800"
                >
                  Copiar Atual
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-300"
                >
                  Saltar &amp; Pousar
                </button>
                <button
                  type="button"
                  onClick={() => handleQuantumJump(quantumCoordInput, { toFlightOrbit: true })}
                  className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/30"
                >
                  Saltar em Órbita
                </button>
              </div>
            </form>

            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800 px-4 py-2 text-xs">
              {(
                [
                  ['systems', `Estrelas/Sistemas (${universe.systems.length})`],
                  ['planets', `Planetas (${universe.planetsById.size})`],
                  ['astros', `Astros (${directoryAstros.length})`],
                  ['galaxies', `Galáxias/Setores (${autonomous.totalGalaxiesCharted})`],
                  ['universes', `Universos (${allUniverseNodes.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setQuantumDirFilter(key)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                    quantumDirFilter === key
                      ? 'bg-sky-500 text-slate-950'
                      : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
              {quantumDirFilter === 'systems' &&
                universe.systems.map((sys) => {
                  const isOrbiting = sys.id === activeSystem.id;
                  const leadPlanet = sys.planets[0];
                  const qCoord = leadPlanet
                    ? formatPlanetQuantumCoord(leadPlanet, activeUniverseIndex)
                    : `U${activeUniverseIndex}·G${currentSector.galaxyIndex + 1}·(${sys.coordinates.x},${sys.coordinates.y},${sys.coordinates.z})`;
                  return (
                    <div
                      key={sys.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 ${
                        isOrbiting
                          ? 'border-amber-400/60 bg-amber-950/25'
                          : 'border-slate-800 bg-slate-900/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-100">
                          {isOrbiting ? '★ ' : ''}
                          {sys.name} ({sys.spectralClass}) · {sys.planets.length} corpos
                        </p>
                        <p className="font-mono-tabular truncate text-[11px] text-cyan-300">
                          Coord. ({sys.coordinates.x}, {sys.coordinates.y}, {sys.coordinates.z}) · {qCoord}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setGalaxyFocusSystemId(sys.id);
                            setGalaxyFocusTrigger((n) => n + 1);
                            setQuantumDrawerOpen(false);
                          }}
                          className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
                        >
                          Focar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuantumJump(qCoord, {
                              toFlightOrbit: false,
                              labelOverride: sys.name,
                            })
                          }
                          className="rounded bg-sky-500/25 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/35"
                        >
                          Saltar
                        </button>
                      </div>
                    </div>
                  );
                })}

              {quantumDirFilter === 'planets' &&
                Array.from(universe.planetsById.values()).map((planet) => {
                  const isCurrent = planet.id === activePlanet.id;
                  const qCoord = formatPlanetQuantumCoord(planet, activeUniverseIndex);
                  return (
                    <div
                      key={planet.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 ${
                        isCurrent
                          ? 'border-sky-400/60 bg-sky-950/30'
                          : 'border-slate-800 bg-slate-900/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-100">
                          {isCurrent ? '★ ' : ''}
                          {planet.name} · {getBiomeLabel(planet.biome)}
                        </p>
                        <p className="font-mono-tabular truncate text-[11px] text-cyan-300">
                          {qCoord} · Glifo {planet.glyphAddress}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTravelToPlanet(planet, true)}
                          className="rounded bg-sky-500/25 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/35"
                        >
                          Pousar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuantumJump(qCoord, {
                              toFlightOrbit: true,
                              labelOverride: planet.name,
                            })
                          }
                          className="rounded border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-500/25"
                        >
                          Órbita
                        </button>
                      </div>
                    </div>
                  );
                })}

              {quantumDirFilter === 'astros' &&
                directoryAstros.map((astro) => (
                  <div
                    key={astro.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-amber-200">{astro.name}</p>
                      <p className="font-mono-tabular truncate text-[11px] text-slate-300">
                        G{astro.galaxyIndex + 1} · ({astro.coordinates.x}, {astro.coordinates.y},{' '}
                        {astro.coordinates.z}) · 0x{astro.seed64}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJumpToAstro(astro)}
                      className="rounded bg-amber-500/25 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/35 shrink-0"
                    >
                      Saltar p/ Órbita
                    </button>
                  </div>
                ))}

              {quantumDirFilter === 'galaxies' && (
                <>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-500/40 bg-sky-950/25 p-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100">
                        ★ {universe.galaxyName} (Galáxia Atual)
                      </p>
                      <p className="font-mono-tabular text-[11px] text-cyan-300">
                        U{activeUniverseIndex}·G{currentSector.galaxyIndex + 1}·({currentSector.x},
                        {currentSector.y},{currentSector.z})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleShiftGalacticSector('next')}
                      className="rounded bg-cyan-500/25 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/35 shrink-0"
                    >
                      Próximo Setor 2⁶⁴
                    </button>
                  </div>
                  {autonomous.recentFrontier.map((item) => {
                    const gCoord = formatQuantumCoordString({
                      universeIndex: activeUniverseIndex,
                      galaxyIndex: item.galaxyIndex,
                      voxelX: Math.round(item.coordinates.x),
                      voxelY: Math.round(item.coordinates.y),
                      voxelZ: Math.round(item.coordinates.z),
                      systemIndex: 0,
                      bodySlot: 0,
                    });
                    return (
                      <div
                        key={item.systemSeed64}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-100">
                            Galáxia G{item.galaxyIndex + 1} · {item.systemName} ({item.bodiesCount}p)
                          </p>
                          <p className="font-mono-tabular truncate text-[11px] text-cyan-300">
                            {gCoord} · Seed 0x{item.planetSeed64.slice(-8)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuantumJump(`0x${item.planetSeed64}`, {
                              toFlightOrbit: true,
                              targetUniverseId: item.universeId,
                              labelOverride: `G${item.galaxyIndex + 1} · ${item.leadWorldName}`,
                            })
                          }
                          className="rounded bg-sky-500/25 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/35 shrink-0"
                        >
                          Saltar
                        </button>
                      </div>
                    );
                  })}
                </>
              )}

              {quantumDirFilter === 'universes' &&
                allUniverseNodes.map((uNode, idx) => {
                  const isCurrentU = uNode.universeId === activeUniverseNode.universeId;
                  const uCoord = formatQuantumCoordString({
                    universeIndex: idx + 1,
                    galaxyIndex: uNode.generationDepth,
                    voxelX: 0,
                    voxelY: 0,
                    voxelZ: 0,
                    systemIndex: 0,
                    bodySlot: 0,
                  });
                  return (
                    <div
                      key={uNode.universeId}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 ${
                        isCurrentU
                          ? 'border-violet-400/60 bg-violet-950/25'
                          : 'border-slate-800 bg-slate-900/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-100">
                          {isCurrentU ? '★ ' : ''}
                          {uNode.name} ({uNode.compactCode})
                        </p>
                        <p className="font-mono-tabular truncate text-[11px] text-violet-300">
                          {uCoord} · Ciclo #{uNode.cycleNumber} · Seed {uNode.seed128.slice(0, 14)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSwitchUniverse(uNode.universeId)}
                          className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
                        >
                          Ver Mapa
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuantumJump(uCoord, {
                              toFlightOrbit: true,
                              targetUniverseId: uNode.universeId,
                              labelOverride: uNode.name,
                            })
                          }
                          className="rounded bg-violet-500/30 px-2.5 py-1 text-[11px] font-semibold text-violet-100 hover:bg-violet-500/45"
                        >
                          Salto Quântico
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* Menu Rápido de Construção de Base */}
        {show3DViewport && quickBuildOpen && (
          <div className="absolute bottom-20 left-1/2 z-20 w-[min(560px,94vw)] -translate-x-1/2 rounded-xl border border-slate-700 bg-[#0a0f1d]/95 p-3.5 shadow-xl sm:bottom-24 sm:p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="font-display text-xs font-semibold text-slate-100 sm:text-sm">
                Construção Rápida Cowila (14 Módulos)
              </h3>
              <button
                type="button"
                onClick={() => setQuickBuildOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-100"
              >
                Fechar
              </button>
            </div>
            <div className="mt-2.5 grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:max-h-44 sm:grid-cols-3 sm:gap-2">
              {EXPANDED_MODULE_CATALOG.map((mod) => (
                <button
                  key={mod.assetId}
                  type="button"
                  onClick={() => setSelectedQuickModule(mod.assetId)}
                  className={`rounded-lg border p-2 text-left text-xs transition-colors ${
                    selectedQuickModule === mod.assetId
                      ? 'border-sky-400 bg-sky-950/50 text-sky-100'
                      : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="truncate font-semibold">{mod.displayName}</div>
                  <div className="font-mono-tabular mt-0.5 text-[10px] text-slate-400">
                    {Object.entries(mod.cost)
                      .map(([k, v]) => `${v}${k.slice(0, 2)}`)
                      .join(' · ')}
                  </div>
                </button>
              ))}
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-slate-800 pt-2.5">
              <span className="font-mono-tabular text-[11px] text-slate-400">
                Pos ({playerCoords.x.toFixed(0)}, {playerCoords.z.toFixed(0)})
              </span>
              <button
                type="button"
                onClick={handleQuickBuildPlace}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 whitespace-nowrap shrink-0 sm:px-4 sm:py-2"
              >
                <Hammer className="h-3.5 w-3.5" />
                Implantar 3D
              </button>
            </div>
          </div>
        )}

        {/* Controles Táteis Mobile (Joystick Virtual + Jetpack/Turbo) */}
        {show3DViewport && !dockCollapsed && viewportSubMode !== 'galaxy' && (
          <>
            <div
              ref={joystickRef}
              role="application"
              aria-label="Joystick tátil de movimento"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                joyPointerIdRef.current = e.pointerId;
                setJoyActive(true);
                handleJoystickUpdate(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
              }}
              onTouchStart={(e) => {
                if (e.touches.length === 0) return;
                e.stopPropagation();
                setJoyActive(true);
                const t = e.touches[0];
                handleJoystickUpdate(t.clientX, t.clientY, e.currentTarget.getBoundingClientRect());
              }}
              className={`pointer-events-auto absolute bottom-20 left-3 z-10 flex h-22 w-22 touch-none select-none items-center justify-center rounded-full border shadow-lg md:hidden ${
                joyActive
                  ? 'border-sky-400/90 bg-[#0a0f1d]/85'
                  : 'border-slate-700/80 bg-[#0a0f1d]/70'
              }`}
            >
              <div
                className="pointer-events-none h-9 w-9 rounded-full border border-sky-300/90 bg-sky-400/45"
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              />
            </div>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                touchInputRef.current.jetpack = true;
                setJetActive(true);
              }}
              onTouchStart={(e) => {
                e.stopPropagation();
                touchInputRef.current.jetpack = true;
                setJetActive(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                touchInputRef.current.jetpack = false;
                setJetActive(false);
              }}
              onPointerCancel={() => {
                touchInputRef.current.jetpack = false;
                setJetActive(false);
              }}
              className={`pointer-events-auto absolute right-3 bottom-20 z-10 flex h-14 w-14 touch-none select-none flex-col items-center justify-center rounded-full border text-[10px] font-semibold shadow-lg md:hidden ${
                jetActive
                  ? 'border-sky-300 bg-sky-500 text-slate-950'
                  : 'border-sky-500/50 bg-[#0a0f1d]/80 text-sky-300'
              }`}
            >
              <Rocket className="pointer-events-none h-4 w-4" />
              <span className="pointer-events-none">
                {viewportSubMode === 'flight' ? 'Turbo' : 'Jet'}
              </span>
            </button>
          </>
        )}

        {/* Faixa de Foco Rápido na Galáxia (Órbita Atual, Salto Quântico, Setor 2^64, Via Láctea & Sistemas) */}
        {show3DViewport && !dockCollapsed && viewportSubMode === 'galaxy' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-16 z-10 flex justify-center px-2 sm:bottom-20 sm:px-4">
            <div className="pointer-events-auto flex max-w-[min(1040px,96vw)] items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-800/95 bg-[#0a0f1d]/92 px-2.5 py-1.5 shadow-xl">
              <button
                type="button"
                onClick={() => {
                  setGalaxyFocusSystemId(activeSystem.id);
                  setGalaxyFocusTrigger((n) => n + 1);
                  selectAndTrackTarget({
                    kind: 'planet',
                    id: activePlanet.id,
                    planet: activePlanet,
                    system: activeSystem,
                  });
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  galaxyFocusSystemId === activeSystem.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'border border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                }`}
              >
                ★ Órbita Atual ({activeSystem.coordinates.x},{activeSystem.coordinates.z})
              </button>
              <button
                type="button"
                onClick={() => setQuantumDrawerOpen((v) => !v)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  quantumDrawerOpen
                    ? 'bg-cyan-400 text-slate-950'
                    : 'border border-cyan-400/55 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
                }`}
              >
                Salto Quântico &amp; Coords
              </button>
              <button
                type="button"
                onClick={() => handleShiftGalacticSector('next')}
                className="rounded-lg border border-cyan-400/40 bg-cyan-950/40 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-900/50 whitespace-nowrap shrink-0"
              >
                + Setor ({currentSector.x},{currentSector.z})
              </button>
              {(currentSector.x !== 0 || currentSector.z !== 0) && (
                <button
                  type="button"
                  onClick={() => handleShiftGalacticSector('origin')}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Origem
                </button>
              )}
              <button
                type="button"
                onClick={() => handleShiftGalacticSector('random64')}
                className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap shrink-0"
              >
                Sortear 2⁶⁴
              </button>
              <button
                type="button"
                onClick={() => {
                  setGalaxyFocusSystemId(null);
                  setGalaxyFocusTrigger((n) => n + 1);
                  setGalaxySelection(null);
                  setGalaxyAstroSelection(null);
                  setDeepCatalogSelection(null);
                  setNasaProbeSelection(null);
                  setTrackedTarget(null);
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  galaxyFocusSystemId === null
                    ? 'bg-sky-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                }`}
              >
                Via Láctea &amp; Sgr-A*
              </button>
              {universe.systems.map((sys) => {
                const isOrbiting = sys.id === activeSystem.id;
                return (
                  <button
                    key={sys.id}
                    type="button"
                    onClick={() => {
                      setGalaxyFocusSystemId(sys.id);
                      setGalaxyFocusTrigger((n) => n + 1);
                      selectAndTrackTarget({ kind: 'star-system', id: sys.id, system: sys });
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                      galaxyFocusSystemId === sys.id
                        ? 'bg-amber-400 text-slate-950'
                        : sys.universeLayer === 'nasa-real'
                          ? 'border border-emerald-400/50 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-900/45'
                          : sys.isProcedural64
                            ? 'border border-cyan-500/40 bg-cyan-950/35 text-cyan-200 hover:bg-cyan-900/40'
                            : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {isOrbiting ? '★ ' : ''}
                    {sys.name.replace(/^Sistema\s+/i, '')} ({sys.coordinates.x},{sys.coordinates.z})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Bottom Control Dock Compacto em Linha Única + Modo Cinema */}
        {show3DViewport && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2 z-10 flex flex-col items-center px-2 sm:bottom-4 sm:px-4">
            <button
              type="button"
              onClick={() => setDockCollapsed((c) => !c)}
              className="pointer-events-auto mb-1 inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-slate-800 bg-[#0a0f1d]/90 px-2.5 py-0.5 text-[10px] font-medium text-slate-300 hover:text-slate-100 sm:text-[11px]"
            >
              {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              {dockCollapsed ? 'Controles' : 'Cinema (H)'}
            </button>

            {!dockCollapsed && (
              <div className="pointer-events-auto flex max-w-[min(980px,96vw)] items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-800 bg-[#0a0f1d]/92 px-2 py-1.5 shadow-xl sm:gap-2 sm:px-3.5 sm:py-2">
                {viewportSubMode === 'planet' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setVisorActive((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 sm:text-xs ${
                        visorActive
                          ? 'bg-sky-500 text-slate-950'
                          : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Visor</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new Event('tomas:mine'))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 sm:text-xs"
                    >
                      <Pickaxe className="h-3.5 w-3.5 text-amber-400" />
                      <span>Minerar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenAtbEncounter('planet')}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 hover:bg-rose-500/25 whitespace-nowrap shrink-0 sm:text-xs"
                    >
                      <Swords className="h-3.5 w-3.5" />
                      <span>ATB</span>
                    </button>

                    {telemetry.unlockedForms.length > 1 && (
                      <button
                        type="button"
                        onClick={cycleMorphForm}
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-950/40 px-2.5 py-1.5 text-[11px] font-medium text-cyan-200 hover:bg-cyan-900/50 whitespace-nowrap shrink-0 sm:text-xs"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{activeFormDef.name.split(' ')[1] ?? activeFormDef.name}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleTakeoffSpacecraft}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-xs ${
                        nearShip
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          : 'border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <PlaneTakeoff className="h-3.5 w-3.5" />
                      <span>{nearShip ? 'Decolar' : 'Voo'}</span>
                    </button>
                  </>
                )}

                {viewportSubMode === 'flight' && (
                  <button
                    type="button"
                    onClick={() => handleLandFromFlight(flightNearest.planet ?? activePlanet)}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-sky-400 whitespace-nowrap shrink-0 sm:text-xs"
                  >
                    <PlaneLanding className="h-3.5 w-3.5" />
                    Pousar em {(flightNearest.planet ?? activePlanet).name.split(' ')[0]}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setViewportSubMode((m) => {
                      const next = m === 'galaxy' ? 'planet' : 'galaxy';
                      if (next === 'galaxy') {
                        setGalaxySelection(null);
                        setGalaxyAstroSelection(null);
                        setDeepCatalogSelection(null);
                        setNasaProbeSelection(null);
                        setGalaxyFocusSystemId(activeSystem.id);
                        setGalaxyFocusTrigger((n) => n + 1);
                        setTrackedTarget({
                          kind: 'planet',
                          id: activePlanet.id,
                          planet: activePlanet,
                          system: activeSystem,
                        });
                        setTrackingEnabled(true);
                      }
                      return next;
                    })
                  }
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 sm:text-xs ${
                    viewportSubMode === 'galaxy'
                      ? 'bg-sky-500 text-slate-950'
                      : 'border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  <span>{viewportSubMode === 'galaxy' ? 'Superfície' : 'Mapa'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('planet')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 sm:text-xs"
                >
                  <Globe2 className="h-3.5 w-3.5 text-sky-300" />
                  <span>Ciência</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('fleet')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 sm:text-xs"
                >
                  <Compass className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Glifos</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCameraPreset((p) => (p === 'chase' ? 'orbit' : p === 'orbit' ? 'top' : 'chase'));
                    setCameraPresetTrigger((n) => n + 1);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 sm:text-xs"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span className="capitalize">{cameraPreset}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Ativar áudio' : 'Silenciar áudio'}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 shrink-0"
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Views Secundárias */}
        {activeTab === 'planet' && (
          <PlanetControlPanel
            system={activeSystem}
            planet={activePlanet}
            onSelectPlanet={(p) => {
              handleTravelToPlanet(p, false);
            }}
            onTravelToPlanet={(p) => {
              handleTravelToPlanet(p, false);
              setViewportSubMode('planet');
              setActiveTab('explore');
            }}
            onCloseTo3D={() => setActiveTab('explore')}
          />
        )}

        {activeTab === 'fleet' && (
          <FleetPortalPanel
            catalog={universe}
            universeNode={activeUniverseNode}
            activePlanet={activePlanet}
            returnAnchor={travelState.returnAnchor}
            visitedWorldIds={visitedWorldIds}
            exploredWorlds={travelState.exploredWorlds ?? {}}
            exploredUniverses={exploredUniverses}
            autonomous={autonomous}
            spacecraft={spacecraft}
            telemetry={telemetry}
            fleetExpeditions={fleetExpeditions}
            onDispatchFleet={handleDispatchFleet}
            onClaimFleetExpedition={handleClaimFleetExpedition}
            onTakeoffToFlight={handleTakeoffSpacecraft}
            onRefuelShip={handleRefuelShip}
            onRepairShip={handleRepairShip}
            onSelectShipClass={handleSelectShipClass}
            onUnlockTech={handleUnlockTech}
            onTravelToPlanet={handleTravelToPlanet}
            onQuantumJump={handleQuantumJump}
            onSwitchUniverse={handleSwitchUniverse}
            onReturnToAnchor={handleReturnToAnchor}
            onToggleAutonomous={() =>
              setAutonomous((prev) => ({ ...prev, enabled: !prev.enabled }))
            }
            onChangeAutonomousSpeed={(intervalMs) =>
              setAutonomous((prev) => ({ ...prev, intervalMs, enabled: true }))
            }
            onBurstAutonomous={() => {
              runAutonomousCycles(10);
              pushNotice('Motor 2⁶⁴ avançou +10 sistemas estelares, astros e expansão no multiverso.', 'success');
            }}
            onCloseTo3D={() => {
              setViewportSubMode('planet');
              setActiveTab('explore');
            }}
          />
        )}

        {activeTab === 'catalog' && (
          <CatalogMorphsPanel
            telemetry={telemetry}
            characterProfile={characterProfile}
            discoveries={discoveries}
            milestones={milestones}
            activePlanetName={activePlanet.name}
            ecology={activeEcology}
            combatStats={combatStats}
            onEquipForm={(formId) => {
              setTelemetry((prev) => ({ ...prev, activeFormId: formId }));
              pushNotice(`Exo-Modo equipado: ${getOrganicFormDef(formId).name}`, 'success');
            }}
            onTogglePublishDiscovery={handleTogglePublishDiscovery}
            onCloseTo3D={() => setActiveTab('explore')}
          />
        )}

        {activeTab === 'cowila' && activeSociety && (
          <CowilaSocietyPanel
            planet={activePlanet}
            society={activeSociety}
            mcr={mcr}
            playerCredits={telemetry.credits}
            playerInventory={telemetry.inventory}
            onChangeGovernanceLaw={handleChangeGovernanceLaw}
            onMarketTrade={handleMarketTrade}
            onAdvanceTicks={handleAdvanceTicks}
            onSimulateDistantGalaxy={handleSimulateDistantGalaxy}
            onProposeExpansion={handleProposeSocietyExpansion}
            onToggleDualGravity={() => {
              setMcr((prev) => toggleDualGravityPrototype(prev));
              pushNotice('Estado de Gravidade Dual MCR atualizado.', 'info');
            }}
            onReinforceVoidShield={() => {
              setMcr((prev) => reinforceCowilaEternalVoidShield(prev));
              pushNotice('Barreira contra o Vazio Eterno reforçada pelos Guardiões.', 'success');
            }}
            onTriggerBounce={handleTriggerBounce}
            onTriggerSuperBlast={handleTriggerSuperBlast}
            onSwitchUniverse={handleSwitchUniverse}
            onCloseTo3D={() => setActiveTab('explore')}
          />
        )}

        {activeTab === 'masterplan' && (
          <MasterPlanGovernancePanel
            cngMode={cngMode}
            cngProfile={cngProfile}
            aaaGraphics={aaaGraphics}
            capabilities={capabilities}
            fps={fpsStats.fps}
            frameTimeMs={fpsStats.ms}
            lastSavedAt={lastSavedAt}
            mcr={mcr}
            onChangeCngMode={(m) => {
              setCngMode(m);
              const nextPreset =
                m === 'enhanced'
                  ? 'ultra'
                  : m === 'balanced'
                    ? 'alto'
                    : m === 'compatibility'
                      ? 'baixo'
                      : 'auto';
              setAaaGraphics((prev) => ({ ...prev, quality: nextPreset }));
              pushNotice(`Perfil CNG alterado para: ${m}`, 'info');
            }}
            onChangeAaaGraphics={(next) => {
              setAaaGraphics(next);
              setCngMode(qualityPresetToCngMode(next.quality));
            }}
            onSaveNow={() => {
              persistCurrentState();
              pushNotice('Save completo gravado localmente com sucesso.', 'success');
            }}
            onExportSaveJson={handleExportSaveJson}
            onImportSaveJson={handleImportSaveJson}
            onResetSave={handleResetSave}
            onCloseTo3D={() => setActiveTab('explore')}
          />
        )}

        {activeCombat && (
          <AtbCombatModal
            combat={activeCombat}
            activeFormId={telemetry.activeFormId}
            characterProfile={characterProfile}
            onUpdateCombat={setActiveCombat}
            onFinishCombat={handleFinishAtbCombat}
          />
        )}

        {characterScreenOpen && (
          <CharacterSelectionScreen
            initialProfile={characterProfile}
            savedCharacters={savedCharacters}
            aaaGraphics={aaaGraphics}
            isResumeSession={savedBoot.savedAt > 0 || discoveries.length > 0}
            onChangeAaaGraphics={(next) => {
              setAaaGraphics(next);
              setCngMode(qualityPresetToCngMode(next.quality));
            }}
            onSaveCharacterToList={(profile) => {
              setSavedCharacters((prev) => {
                const exists = prev.some((c) => c.id === profile.id);
                return exists
                  ? prev.map((c) => (c.id === profile.id ? profile : c))
                  : [profile, ...prev];
              });
            }}
            onDeleteSavedCharacter={(id) => {
              setSavedCharacters((prev) => prev.filter((c) => c.id !== id));
            }}
            onConfirmPlay={(chosen) => {
              setCharacterProfile(chosen);
              setSavedCharacters((prev) => {
                if (chosen.sourceKind !== 'custom') return prev;
                const exists = prev.some((c) => c.id === chosen.id);
                return exists ? prev.map((c) => (c.id === chosen.id ? chosen : c)) : [chosen, ...prev];
              });
              setCharacterScreenOpen(false);
              setActiveTab('explore');
              pushNotice(
                `Explorador ativo: ${chosen.name} (${getCharacterClassDef(chosen.classId).name}) · Qualidade ${cngProfile.qualityPresetLabel}`,
                'success',
              );
            }}
            onClose={() => setCharacterScreenOpen(false)}
          />
        )}
      </main>
    </div>
  );
}
