import assert from 'node:assert/strict';
import test from 'node:test';
import {
  catchUpAutonomousExpansion24h,
  createInitialAutonomousExpansionState,
  stepAutonomousExpansion64,
} from './autonomousExpansion64';
import {
  advanceWorldSocietyTicks,
  buildWorldContentPackage,
  computeCivilizationEra,
  computePlanetMarketPrices,
  createInitialWorldSociety,
  executeMarketTrade,
  generateCowilaCrewReport,
  proposeAndStartExpansion,
  setSocietyGovernanceLaw,
  validateWorldExpansionProposal,
} from './cowilaCosmicPlanner';
import {
  createAtbEncounter,
  executeAtbPlayerAction,
  stepAtbTimers,
} from '../combat/atbCombat';
import {
  advancePlanetEcology,
  createInitialPlanetEcology,
} from '../ecology/ecologyEngine';
import { EXPANDED_MODULE_CATALOG } from './expandedCatalog';
import {
  assembleCoherentPlanetFromConditions,
  buildExploredWorldRecord,
  decodeAddress64,
  encodeAddress64,
  formatPlanetQuantumCoord,
  formatQuantumCoordString,
  generateProceduralSystem64,
  generateSectorSystems64,
  NMS_PLANET_CAPACITY,
  parseQuantumJumpInput,
  resolveWorldBySeed64,
} from './procedural64Engine';
import {
  generateStarProfile,
  generateUniqueSystemOrbitalLayout,
} from '../universe/starGenerator';
import * as THREE from 'three';
import {
  ChunkContentStreamer,
  ChunkGridManager,
  ColliderRegistry,
  SphericalPlanetController,
  createChunkRng,
  makeChunkObjectId,
} from '../world/chunkCollisionManager';
import {
  FixedStepAccumulator,
  computeGravityJumpMetrics,
  createPlanetCameraSyncState,
  syncUnifiedPlanetCamera,
} from '../world/planetCameraController';
import { sampleGeologyAwareTerrainHeight } from '../planets/planetTerrain';
import { simulateAtmosphere } from '../planet/atmosphereSimulator';
import {
  evaluateDynamicWeatherAndTempAtDay,
  simulateClimate,
} from '../planet/climateSimulator';
import { buildPlanetScene } from '../three/planetSceneBuilder';
import { getModuleColliderSpecs } from '../three/moduleMeshes';
import {
  buildExpandedUniverseCatalog,
  buildProceduralUniverse,
  resolveGlyphTarget,
} from './proceduralUniverse';
import { createInitialMcrState } from '../cosmology/mcrEngine';
import { createOpeningProgress } from '../opening/openingFlow';
import {
  exportSaveSnapshotJson,
  importSaveSnapshotJson,
  migrateSavePayload,
} from '../saves/saveStore';
import {
  buildDeepSpaceCatalog,
  findClosestSpatialCandidateAlongRay,
} from '../space/deepSpaceCatalog';
import {
  computeHabitableZoneAu,
  computeStellarFluxAtAu,
  evaluateKeplerianState,
  solveEccentricAnomaly,
} from '../space/keplerianPhysics';
import {
  buildPhysicsEnvironmentFromSystem,
  createSpacecraftSimulationState,
  stepSpacecraftPhysics,
  type SpacecraftPhysicsEnvironment,
} from '../space/spacecraftPhysics';
import { buildNasaRealSystems, calculateOrbitalMissionPlan, NASA_EYES_SPACECRAFT_PROBES } from '../space/nasaAstrophysics';
import { createInitialSpacecraftState } from '../space/spacecraftSystem';
import {
  applyBuildCostDiscount,
  CHARACTER_CLASSES,
  computeCharacterGameplayBonuses,
  ENVIRONMENTAL_SUITS_CATALOG,
} from '../characters/core/characterTypes';
import { PRESET_CHARACTERS } from '../characters/presets/presetCharacters';
import {
  applyEquipmentPiece,
  createCustomCharacter,
  normalizeAndValidateCharacter,
  randomizeCharacterAppearance,
} from '../characters/creator/characterCreator';
import {
  buildCharacterCombatContext,
  computeEnvironmentalSuitMitigation,
} from '../characters/integration/characterAdapters';
import {
  DEFAULT_AAA_GRAPHICS_SETTINGS,
  resolveAaaGraphicsProfile,
  stepDownQualityPreset,
  type GraphicsCapabilities,
} from '../rendering/cng';
import { HumanCharacterRig, type HumanAnimState } from '../three/humanCharacterRig';

test('universe catalog includes planet-001, quarantine-city, moons, and crystal-archipelago with 12-char glyphs', () => {
  const universe = buildProceduralUniverse();
  assert.equal(universe.systems.length, 6);
  assert.equal(universe.planetsById.size, 13);

  const planet001 = universe.planetsById.get('planet-001');
  const quarantine = universe.planetsById.get('quarantine-city');
  const crystal = universe.planetsById.get('crystal-archipelago');
  assert.ok(planet001);
  assert.ok(quarantine);
  assert.ok(crystal);
  assert.equal(planet001.availability, 'playable');
  assert.equal(crystal.availability, 'playable');

  for (const planet of universe.planetsById.values()) {
    assert.match(planet.glyphAddress, /^[0-9A-F]{12}$/);
    const resolved = resolveGlyphTarget(planet.glyphAddress, universe);
    assert.equal(resolved?.id, planet.id);
  }
});

test('64-bit procedural engine scales to 2^64 (18.4 quintillion) with 1..6 bodies per star system and reconstructs saved explored worlds', () => {
  assert.equal(NMS_PLANET_CAPACITY, 18446744073709551616n);

  const addr = encodeAddress64({
    galaxyIndex: 3,
    voxelX: 412,
    voxelY: -18,
    voxelZ: -905,
    systemIndex: 1337,
    bodySlot: 2,
  });
  const decoded = decodeAddress64(addr);
  assert.equal(decoded.galaxyIndex, 3);
  assert.equal(decoded.voxelX, 412);
  assert.equal(decoded.voxelY, -18);
  assert.equal(decoded.voxelZ, -905);
  assert.equal(decoded.systemIndex, 1337);
  assert.equal(decoded.bodySlot, 2);
  assert.match(decoded.glyphAddress, /^[0-9A-F]{12}$/);

  const sectorSystems = generateSectorSystems64({ galaxyIndex: 0, x: 42, y: 1, z: -88 }, undefined, 6);
  assert.equal(sectorSystems.length, 6);
  for (const sys of sectorSystems) {
    assert.ok(sys.planets.length >= 1 && sys.planets.length <= 6);
    assert.ok(sys.seed64);
  }

  // Qualquer endereço de 12 glifos gera um planeta determinístico sob demanda
  const baseCatalog = buildProceduralUniverse();
  const dynamicTarget = resolveGlyphTarget('1A4F09B22C30', baseCatalog);
  assert.ok(dynamicTarget);
  assert.equal(dynamicTarget.isProcedural64, true);

  // Salvar mundo & universo explorado e reconstruir após migração/load do save
  const { system: genSys, planet: genPlanet } = resolveWorldBySeed64({ seed64: addr });
  const rootMcr = createInitialMcrState();
  const rootNode = rootMcr.universes[rootMcr.activeUniverseId];
  const record = buildExploredWorldRecord(genPlanet, genSys, rootNode.name);

  const saved = migrateSavePayload(
    {
      schemaVersion: 3,
      exploredUniverseIds: [rootNode.universeId],
      travelState: {
        activeWorldId: genPlanet.id,
        currentSector: { galaxyIndex: 0, x: 42, y: 1, z: -88 },
        worlds: {
          [genPlanet.id]: {
            visited: true,
            playerPosition: { x: 0, z: 10 },
            unlockedPortalIds: [],
            discoveriesCount: 0,
            lastTickProcessed: 1,
          },
        },
        exploredWorlds: { [genPlanet.id]: record },
      },
    },
    {
      cngMode: 'auto',
      opening: createOpeningProgress(true),
      telemetry: {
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
          ferrite: 50,
          carbon: 50,
          crystal: 20,
          chromatic: 10,
          oxygen: 40,
          sodium: 20,
          wood: 10,
          stone: 10,
          planks: 5,
        },
      },
      spacecraft: createInitialSpacecraftState(),
      travelState: { activeWorldId: 'planet-001', worlds: {} },
      mcr: rootMcr,
      exploredUniverseIds: [rootNode.universeId],
      discoveries: [],
      societiesByWorld: {},
    },
  );
  assert.ok(saved);
  assert.ok(saved.travelState.exploredWorlds?.[genPlanet.id]);
  assert.equal(saved.exploredUniverseIds?.[0], rootNode.universeId);

  const reconstructed = buildExpandedUniverseCatalog({
    baseCatalog,
    sector: { galaxyIndex: 0, x: 0, y: 0, z: 0 },
    exploredWorlds: saved.travelState.exploredWorlds,
    universeNode: rootNode,
  });
  const reloadedPlanet = reconstructed.planetsById.get(genPlanet.id);
  assert.ok(reloadedPlanet);
  assert.equal(reloadedPlanet.seed64, genPlanet.seed64);
  assert.equal(reloadedPlanet.name, genPlanet.name);
});

test('expanded catalog preserves 8 original Tomas modules plus 6 No Man\'s Sky modules', () => {
  assert.equal(EXPANDED_MODULE_CATALOG.length, 14);
  const ids = new Set(EXPANDED_MODULE_CATALOG.map((m) => m.assetId));
  assert.ok(ids.has('module_shelter_basic'));
  assert.ok(ids.has('module_portal_gate'));
  assert.ok(ids.has('module_bio_dome'));
  assert.ok(ids.has('module_solar_array'));
});

test('cowila planner rejects unauthorized assets, completes valid 5-stage builds, and emits WorldContentPackage', () => {
  const universe = buildProceduralUniverse();
  const planet = universe.planetsById.get('crystal-archipelago')!;
  const initial = createInitialWorldSociety(planet);

  const invalid = validateWorldExpansionProposal(initial, 'Invalid Module Test', 'nms-frontier-outpost', [
    { assetId: 'hacked_mesh', position: { x: 20, z: 20, sectorId: 'crystal-archipelago:sector-alpha' }, rotationY: 0 },
  ]);
  assert.equal(invalid.valid, false);

  const started = proposeAndStartExpansion(initial, 'Observatório Solar', 'crystal-archipelago-sanctuary', [
    {
      assetId: 'module_scanner_beacon',
      position: { x: 24, z: 24, sectorId: 'crystal-archipelago:sector-alpha' },
      rotationY: 0,
    },
  ]);
  assert.ok(started.project);
  assert.equal(started.nextState.projects.length, 1);

  const finished = advanceWorldSocietyTicks(started.nextState, planet, 12);
  assert.equal(finished.projects[0].status, 'completed');
  assert.ok(finished.placements.some((p) => p.assetId === 'module_scanner_beacon'));

  const pkg = buildWorldContentPackage(planet, finished, finished.projects[0]);
  assert.equal(pkg.manifest.schemaVersion, 1);
  assert.equal(pkg.manifest.glyphAddress, planet.glyphAddress);
  assert.equal(pkg.placements[0].assetId, 'module_scanner_beacon');
});

test('NASA real layer models Solar System, TRAPPIST-1 and Proxima Centauri with real astrophysics and Tsiolkovsky orbital budget', () => {
  const { systems, planets } = buildNasaRealSystems();
  assert.equal(systems.length, 3);
  assert.ok(planets.length >= 10);

  const byId = new Map(planets.map((p) => [p.id, p]));
  const earth = byId.get('nasa-earth')!;
  const moon = byId.get('nasa-moon')!;
  const mars = byId.get('nasa-mars')!;
  const trappist1e = byId.get('nasa-trappist-1e')!;
  const proximaB = byId.get('nasa-proxima-b')!;

  assert.ok(earth && moon && mars && trappist1e && proximaB);
  assert.equal(moon.gravityG, 0.165);
  assert.equal(mars.gravityG, 0.38);
  assert.ok((trappist1e.habitabilityScore ?? 0) >= 90);
  assert.ok((earth.distanceAu ?? 0) === 1.0);
  assert.ok((mars.orbitalPeriodDays ?? 0) > 680);
  assert.ok((moon.orbitalInclinationDeg ?? 0) > 5);

  const solarSys = systems.find((s) => s.id === 'sys-nasa-solar')!;
  const trappistSys = systems.find((s) => s.id === 'sys-nasa-trappist1')!;

  const baseShip = createInitialSpacecraftState();
  const upgradedShip = {
    ...baseShip,
    unlockedTechIds: ['ship-thruster-mk1', 'hyperdrive-core', 'cowila-solar-truss'] as typeof baseShip.unlockedTechIds,
  };

  const moonPlanBase = calculateOrbitalMissionPlan({
    origin: earth,
    destination: moon,
    originSystem: solarSys,
    destinationSystem: solarSys,
    spacecraft: baseShip,
  });
  const moonPlanUpgraded = calculateOrbitalMissionPlan({
    origin: earth,
    destination: moon,
    originSystem: solarSys,
    destinationSystem: solarSys,
    spacecraft: upgradedShip,
  });
  const exoPlan = calculateOrbitalMissionPlan({
    origin: earth,
    destination: trappist1e,
    originSystem: solarSys,
    destinationSystem: trappistSys,
    spacecraft: upgradedShip,
  });

  assert.ok(moonPlanUpgraded.availableDeltaVMs > moonPlanBase.availableDeltaVMs);
  assert.ok(moonPlanUpgraded.solarPowerWatts > moonPlanBase.solarPowerWatts);
  assert.ok(exoPlan.commLatencySec > moonPlanBase.commLatencySec);
  assert.equal(exoPlan.isInterstellar, true);
});

test('autonomous 64-bit engine continuously expands multiverse, universes, galaxies, astros, systems and worlds with bounded save footprint', () => {
  const baseCatalog = buildProceduralUniverse();
  let mcr = createInitialMcrState();
  let autoState = createInitialAutonomousExpansionState();
  assert.equal(autoState.enabled, true);

  const initialCursor = autoState.cursorSeed64;
  const p0 = baseCatalog.planetsById.get('planet-001')!;
  let societies = { [p0.id]: createInitialWorldSociety(p0) };
  const initialSocTick = societies[p0.id].tick;

  for (let i = 0; i < 35; i++) {
    const res = stepAutonomousExpansion64({
      state: autoState,
      mcr,
      societiesByWorld: societies,
      knownPlanets: baseCatalog.planetsById.values(),
      exploredUniverseIds: [mcr.activeUniverseId],
      activeWorldId: p0.id,
      now: 1_700_000_000_000 + i * 1000,
    });
    autoState = res.nextAutonomous;
    mcr = res.nextMcr;
    societies = res.nextSocietiesByWorld;
  }

  assert.notEqual(autoState.cursorSeed64, initialCursor);
  assert.equal(autoState.tickCount, 35);
  assert.equal(autoState.totalSystemsGenerated, 35);
  assert.equal(autoState.totalAstrosGenerated, 35);
  assert.ok(autoState.totalWorldsGenerated >= 35);
  assert.ok(autoState.totalGalaxiesCharted >= 5);
  assert.ok(autoState.totalUniversesExpanded >= 10);
  assert.ok(mcr.universeOrder.length <= 28);
  assert.ok(autoState.recentFrontier.length <= 8);
  assert.ok(autoState.recentAstros.length <= 16);
  assert.ok(societies[p0.id].tick > initialSocTick);

  const expanded = buildExpandedUniverseCatalog({
    baseCatalog,
    sector: autoState.currentSector,
    universeNode: mcr.universes[mcr.activeUniverseId],
    autonomousFrontier: autoState.recentFrontier,
  });
  assert.ok(expanded.planetsById.size > baseCatalog.planetsById.size);

  const migrated = migrateSavePayload(
    {
      schemaVersion: 3,
      autonomous: autoState,
      mcr,
    },
    {
      cngMode: 'auto',
      opening: createOpeningProgress(true),
      telemetry: {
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
          ferrite: 50,
          carbon: 50,
          crystal: 20,
          chromatic: 10,
          oxygen: 40,
          sodium: 20,
          wood: 10,
          stone: 10,
          planks: 5,
        },
      },
      spacecraft: createInitialSpacecraftState(),
      travelState: { activeWorldId: 'planet-001', worlds: {} },
      mcr,
      autonomous: createInitialAutonomousExpansionState(),
      discoveries: [],
      societiesByWorld: societies,
    },
  );
  assert.ok(migrated?.autonomous);
  assert.equal(migrated.autonomous.totalSystemsGenerated, 35);
  assert.equal(migrated.autonomous.cursorSeed64, autoState.cursorSeed64);
});

test('quantum coordinates format and parse cross-universe, galaxy, system, planet, glyph12, and seed64 targets', () => {
  const formatted = formatQuantumCoordString({
    universeIndex: 2,
    galaxyIndex: 2,
    voxelX: 120,
    voxelY: -4,
    voxelZ: 300,
    systemIndex: 41,
    bodySlot: 1,
  });
  assert.equal(formatted, 'U2·G3·(120,-4,300)·S42·P2');

  const parsedCross = parseQuantumJumpInput(formatted, 1, 0);
  assert.ok(parsedCross);
  assert.equal(parsedCross.universeIndex, 2);
  assert.equal(parsedCross.decoded.galaxyIndex, 2);
  assert.equal(parsedCross.decoded.voxelX, 120);
  assert.equal(parsedCross.decoded.voxelY, -4);
  assert.equal(parsedCross.decoded.voxelZ, 300);
  assert.equal(parsedCross.decoded.systemIndex, 41);
  assert.equal(parsedCross.decoded.bodySlot, 1);

  const { planet } = resolveWorldBySeed64({ seed64: parsedCross.seed64 });
  const planetCoord = formatPlanetQuantumCoord(planet, 2);
  assert.equal(planetCoord, 'U2·G3·(120,-4,300)·S42·P2');

  const parsedGlyph = parseQuantumJumpInput(planet.glyphAddress, 3, 2);
  assert.ok(parsedGlyph);
  assert.equal(parsedGlyph.universeIndex, 3);
  assert.equal(parsedGlyph.decoded.glyphAddress, planet.glyphAddress);

  const parsedHex = parseQuantumJumpInput(`0x${parsedCross.decoded.seed64Hex}`, 4, 0);
  assert.ok(parsedHex);
  assert.equal(parsedHex.universeIndex, 4);
  assert.equal(parsedHex.seed64, parsedCross.seed64);
});

test('deep space catalog deterministically charts 172 named galaxies, JWST deep fields, Laniakea, nebulae and field stars with ray-cone zoom seek', () => {
  const catalogA = buildDeepSpaceCatalog('univ-root', 0, 156);
  const catalogB = buildDeepSpaceCatalog('univ-root', 0, 156);
  assert.equal(catalogA.length, 172);
  assert.equal(catalogA[0].seed64, catalogB[0].seed64);
  assert.equal(catalogA[171].seed64, catalogB[171].seed64);

  const satGalaxies = catalogA.filter((item) => item.category === 'Galáxia Satélite');
  assert.equal(satGalaxies.length, 4);
  assert.ok(satGalaxies.some((g) => g.name.includes('Andrômeda')));
  assert.ok(catalogA.some((g) => g.name.includes('SMACS 0723')));
  assert.ok(catalogA.some((g) => g.name.includes('Laniakea')));

  const targetStar = catalogA[20];
  const origin = {
    x: targetStar.coordinates.x - 1.5,
    y: targetStar.coordinates.y + 0.4,
    z: targetStar.coordinates.z + 2.0,
  };
  const dx = targetStar.coordinates.x - origin.x;
  const dy = targetStar.coordinates.y - origin.y;
  const dz = targetStar.coordinates.z - origin.z;
  const len = Math.hypot(dx, dy, dz);

  const candidates = catalogA.map((item) => ({
    payload: item,
    x: item.coordinates.x,
    y: item.coordinates.y,
    z: item.coordinates.z,
    radius: item.visualRadius,
  }));

  const hit = findClosestSpatialCandidateAlongRay(
    origin,
    { x: dx / len, y: dy / len, z: dz / len },
    candidates,
    0.095,
  );
  assert.ok(hit);
  assert.equal(hit.payload.id, targetStar.id);

  // Opposite ray should ignore behind-camera targets
  const behindHit = findClosestSpatialCandidateAlongRay(
    origin,
    { x: -dx / len, y: -dy / len, z: -dz / len },
    [candidates[20]],
    0.095,
  );
  assert.equal(behindHit, null);
});

test('NASA Eyes Keplerian physics, Vis-Viva, full Solar System NAIF IDs, active probes, and procedural 2^64 orbits are consistent', () => {
  // Kepler equation convergence M = E - e sin(E)
  const M = 1.15;
  const ecc = 0.2056; // Mercury eccentricity
  const E = solveEccentricAnomaly(M, ecc);
  assert.ok(Math.abs(E - ecc * Math.sin(E) - M) < 1e-6);

  const { systems, planets } = buildNasaRealSystems();
  const byId = new Map(planets.map((p) => [p.id, p]));
  const mercury = byId.get('nasa-mercury')!;
  const pluto = byId.get('nasa-pluto')!;
  const ceres = byId.get('nasa-ceres')!;
  assert.ok(mercury && pluto && ceres);
  assert.equal(mercury.naifId, 'NAIF 199');
  assert.equal(pluto.naifId, 'NAIF 999');
  assert.ok(mercury.keplerian && pluto.keplerian);

  // Vis-Viva: speed at perihelion (M=0) > speed at aphelion (M=pi)
  const epochDaysZeroAnomaly = -mercury.keplerian!.meanAnomalyEpochDeg / (360 / mercury.keplerian!.orbitalPeriodDays);
  const atPeri = evaluateKeplerianState(mercury.keplerian!, epochDaysZeroAnomaly, 1.0);
  const atAph = evaluateKeplerianState(mercury.keplerian!, epochDaysZeroAnomaly + mercury.keplerian!.orbitalPeriodDays * 0.5, 1.0);
  assert.ok(atPeri.velocityKms > atAph.velocityKms + 15);
  assert.ok(atPeri.radiusAu < atAph.radiusAu);

  // Kopparapu HZ for Sun (1.0 Lsun)
  const solarSys = systems.find((s) => s.id === 'sys-nasa-solar')!;
  assert.ok(solarSys.habitableZoneAu);
  const hz = computeHabitableZoneAu(1.0);
  assert.ok(hz.inner > 0.9 && hz.inner < 1.0);
  assert.ok(hz.outer > 1.3 && hz.outer < 1.45);

  // Active NASA spacecraft probes (JWST, Voyager 1, Parker, Juno, etc.)
  assert.ok(NASA_EYES_SPACECRAFT_PROBES.length >= 7);
  assert.ok(NASA_EYES_SPACECRAFT_PROBES.some((pr) => pr.naifId === -31));
  assert.ok(NASA_EYES_SPACECRAFT_PROBES.some((pr) => pr.naifId === -170));

  // Procedural 2^64 system also produces valid Keplerian orbital elements
  const procSys = generateProceduralSystem64({
    seed64: encodeAddress64({
      galaxyIndex: 1,
      voxelX: 12,
      voxelY: 0,
      voxelZ: -8,
      systemIndex: 5,
      bodySlot: 0,
    }),
  });
  assert.ok(procSys.habitableZoneAu);
  assert.ok(procSys.planets[0].keplerian);
  assert.ok((procSys.planets[0].meanOrbitalVelocityKms ?? 0) > 0);
});

test('24/7 multiverse engine cycles all 9 cosmic astro classes, constellations, lunar systems, Big Bangs, and offline catch-up', () => {
  const baseCatalog = buildProceduralUniverse();
  const p0 = baseCatalog.planetsById.get('planet-001')!;
  let mcr = createInitialMcrState();
  let autoState = createInitialAutonomousExpansionState(1_700_000_000_000);
  let societies = { [p0.id]: createInitialWorldSociety(p0) };

  const seenKinds = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const step = stepAutonomousExpansion64({
      state: autoState,
      mcr,
      societiesByWorld: societies,
      knownPlanets: baseCatalog.planetsById.values(),
      exploredUniverseIds: [mcr.activeUniverseId],
      activeWorldId: p0.id,
      now: 1_700_000_000_000 + (i + 1) * 1400,
    });
    autoState = step.nextAutonomous;
    mcr = step.nextMcr;
    societies = step.nextSocietiesByWorld;
    seenKinds.add(step.generatedAstro.kind);
    if (step.generatedAstro.kind === 'constellation') {
      assert.ok((step.generatedAstro.constellationStars?.length ?? 0) >= 5);
    }
  }

  for (const required of [
    'quasar',
    'black-hole',
    'white-hole',
    'constellation',
    'comet',
    'meteor',
    'nebula',
    'pulsar',
    'asteroid-belt',
  ]) {
    assert.ok(seenKinds.has(required), `Expected astro kind ${required}`);
  }
  assert.ok((autoState.totalBigBangsGenerated ?? 0) >= 1);
  assert.ok((autoState.totalWhiteHolesGenerated ?? 0) >= 1);
  assert.ok((autoState.totalConstellationsGenerated ?? 0) >= 1);
  assert.ok((autoState.totalCometsGenerated ?? 0) >= 1);
  assert.ok((autoState.totalMeteorsGenerated ?? 0) >= 1);
  assert.ok((autoState.trillionPossibilitiesScanned ?? 0) > 100);

  // Simula 6 horas offline sem interrupção
  const sixHoursMs = 6 * 60 * 60 * 1000;
  const resumed = catchUpAutonomousExpansion24h({
    state: autoState,
    mcr,
    societiesByWorld: societies,
    knownPlanets: baseCatalog.planetsById.values(),
    exploredUniverseIds: [mcr.activeUniverseId],
    activeWorldId: p0.id,
    now: (autoState.lastTickTimestampMs ?? 1_700_000_000_000) + sixHoursMs,
  });
  assert.ok(resumed.caughtUpTicks > 10_000);
  assert.ok((resumed.nextAutonomous.totalLunarSystemsGenerated ?? 0) > (autoState.totalLunarSystemsGenerated ?? 0));
  assert.ok((resumed.nextAutonomous.totalRealitiesGenerated ?? 0) > (autoState.totalRealitiesGenerated ?? 0));
  assert.ok((resumed.nextAutonomous.trillionPossibilitiesScanned ?? 0) > 100_000);
});

test('planetary ecology, ATB combat & scientific pacification, Cowila market/laws, and JSON save roundtrip', () => {
  const universe = buildProceduralUniverse();
  const planet = universe.planetsById.get('planet-001')!;
  const society0 = createInitialWorldSociety(planet);
  const societyEco = setSocietyGovernanceLaw(society0, 'ecologica');
  assert.equal(societyEco.governanceLaw, 'ecologica');
  const crewReport = generateCowilaCrewReport(societyEco, planet);
  assert.ok(crewReport.includes(planet.name));

  const eco0 = createInitialPlanetEcology(planet);
  const eco1 = advancePlanetEcology(eco0, planet, societyEco, 4, 2);
  assert.ok(eco1.floraBiomass >= eco0.floraBiomass);
  assert.ok(eco1.terraformingPct > eco0.terraformingPct);
  assert.equal(eco1.pacificatedCount, 2);

  // ATB Combat: ofensivo e pacificação científica
  let combat = createAtbEncounter({
    context: 'planet',
    planet,
    playerHp: 100,
    playerMaxHp: 100,
    playerShield: 60,
  });
  for (let i = 0; i < 6 && combat.status === 'active'; i++) {
    combat = stepAtbTimers(combat, 1.2, 'feline');
    if (combat.playerAtb >= 100) {
      combat = executeAtbPlayerAction(combat, 'strike', 'feline');
    }
  }
  assert.equal(combat.status, 'victory-combat');

  let pacifyBattle = createAtbEncounter({
    context: 'space',
    playerHp: 100,
    playerMaxHp: 100,
    playerShield: 80,
  });
  for (let i = 0; i < 8 && pacifyBattle.status === 'active'; i++) {
    pacifyBattle = stepAtbTimers(pacifyBattle, 1.2, 'android');
    if (pacifyBattle.playerAtb >= 100) {
      pacifyBattle = executeAtbPlayerAction(pacifyBattle, 'pacify', 'android');
    }
  }
  assert.equal(pacifyBattle.status, 'victory-pacified');

  // Mercado interplanetário Cowila
  const era = computeCivilizationEra(societyEco.placements.length);
  const quotes = computePlanetMarketPrices(planet, era);
  assert.ok(quotes.length >= 6);
  const crystalQuote = quotes.find((q) => q.resource === 'crystal')!;
  const inventory = {
    ferrite: 50,
    carbon: 50,
    crystal: 10,
    chromatic: 10,
    oxygen: 40,
    sodium: 20,
    wood: 10,
    stone: 10,
    planks: 5,
  };
  const bought = executeMarketTrade({
    action: 'buy',
    resource: 'crystal',
    amount: 2,
    quote: crystalQuote,
    credits: 500,
    inventory,
  });
  assert.equal(bought.ok, true);
  assert.equal(bought.nextInventory.crystal, 12);
  assert.ok(bought.nextCredits < 500);

  // JSON Cross-Device Save Snapshot Roundtrip
  const mcr = createInitialMcrState();
  const basePayload = {
    cngMode: 'auto' as const,
    opening: createOpeningProgress(true),
    telemetry: {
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
      level: 2,
      stars: 1,
      rankTitle: 'Explorador Androide Híbrido',
      credits: bought.nextCredits,
      nanites: 90,
      activeFormId: 'android' as const,
      unlockedForms: ['android' as const],
      inventory: bought.nextInventory,
    },
    spacecraft: createInitialSpacecraftState(),
    travelState: { activeWorldId: planet.id, worlds: {} },
    mcr,
    exploredUniverseIds: [mcr.activeUniverseId],
    autonomous: createInitialAutonomousExpansionState(1_700_000_000_000),
    discoveries: [],
    societiesByWorld: { [planet.id]: societyEco },
    ecologyByWorld: { [planet.id]: eco1 },
    combatStats: { battlesWon: 1, peacefulPacifications: 1, retreats: 0 },
  };
  const exported = exportSaveSnapshotJson(basePayload);
  const restored = importSaveSnapshotJson(exported, basePayload);
  assert.ok(restored);
  assert.equal(restored.telemetry.credits, bought.nextCredits);
  assert.equal(restored.ecologyByWorld?.[planet.id]?.pacificatedCount, 2);
  assert.equal(restored.combatStats?.peacefulPacifications, 1);
  assert.equal(restored.societiesByWorld[planet.id].governanceLaw, 'ecologica');
});

test('coupled planetary simulation passes Reference Targets Planetas A-E and Scientific Validator', () => {
  const hotStar = generateStarProfile(0x101010n, {
    spectralClass: 'O1 Blue',
    massSolar: 2.8,
    luminositySolar: 12.0,
    effectiveTempK: 16500,
    flareActivityIndex: 0.8,
  });
  const sunStar = generateStarProfile(0x202020n, {
    spectralClass: 'G2 Yellow',
    massSolar: 1.0,
    luminositySolar: 1.0,
    effectiveTempK: 5778,
    flareActivityIndex: 0.2,
  });

  // Planeta A: Muito próximo de estrela quente (fluxo intenso, sem água líquida superficial, sem florestas)
  const planetA = assembleCoherentPlanetFromConditions({
    id: 'test-planet-a',
    name: 'Planeta A (Escaldante)',
    systemId: 'sys-test-a',
    galaxyId: 'gal-test',
    universeId: 'u-test',
    bodyHash: 0xaaaa1111n,
    star: hotStar,
    slot: {
      distanceAu: 0.25,
      eccentricity: 0.04,
      inclinationDeg: 1.2,
      isMoon: false,
      preferGasGiant: false,
      preferIceGiant: false,
      moonFlavor: 'dry-cratered',
    },
  });
  assert.ok((planetA.climate?.surfaceMeanTempC ?? 0) > 150);
  assert.equal(planetA.geology?.liquidWaterPossible, false);
  assert.equal(planetA.biosphere?.species.some((s) => s.kind === 'arvore'), false);
  assert.equal(planetA.scientificValidation?.passed, true);

  // Planeta B: Zona temperada (oceanos, vegetação e ecossistema complexo)
  const planetB = assembleCoherentPlanetFromConditions({
    id: 'test-planet-b',
    name: 'Planeta B (Temperado)',
    systemId: 'sys-test-b',
    galaxyId: 'gal-test',
    universeId: 'u-test',
    bodyHash: 0xbbbb2222n,
    star: sunStar,
    slot: {
      distanceAu: 1.0,
      eccentricity: 0.017,
      inclinationDeg: 0.5,
      isMoon: false,
      preferGasGiant: false,
      preferIceGiant: false,
      moonFlavor: 'dry-cratered',
    },
    physicalOverride: {
      massEarth: 1.05,
      densityGcm3: 5.4,
      magneticFieldGauss: 0.48,
      tidallyLocked: false,
    },
    biosphereOverride: { lifeExists: true },
  });
  assert.ok((planetB.climate?.surfaceMeanTempC ?? -999) > -5 && (planetB.climate?.surfaceMeanTempC ?? 999) < 48);
  assert.equal(planetB.geology?.liquidWaterPossible, true);
  assert.ok((planetB.geology?.oceanCoveragePct ?? 0) >= 20);
  assert.equal(planetB.biosphere?.lifeExists, true);
  assert.ok(planetB.biosphere?.species.some((s) => s.kind === 'planta' || s.kind === 'arvore'));
  assert.equal(planetB.scientificValidation?.passed, true);

  // Planeta C: Muito distante da estrela (frio extremo, gelo/glaciares)
  const planetC = assembleCoherentPlanetFromConditions({
    id: 'test-planet-c',
    name: 'Planeta C (Criogênico)',
    systemId: 'sys-test-b',
    galaxyId: 'gal-test',
    universeId: 'u-test',
    bodyHash: 0xcccc3333n,
    star: sunStar,
    slot: {
      distanceAu: 14.0,
      eccentricity: 0.05,
      inclinationDeg: 2.1,
      isMoon: false,
      preferGasGiant: false,
      preferIceGiant: false,
      moonFlavor: 'dry-cratered',
    },
  });
  assert.ok((planetC.climate?.surfaceMeanTempC ?? 999) < -70);
  assert.ok((planetC.geology?.iceCoveragePct ?? 0) >= 50);
  assert.equal(planetC.biome, 'glacial-biodome');
  assert.equal(planetC.scientificValidation?.passed, true);

  // Planeta D: Gigante Gasoso (sem solo sólido, H2/He, sem árvores ou cidades)
  const planetD = assembleCoherentPlanetFromConditions({
    id: 'test-planet-d',
    name: 'Planeta D (Gigante Gasoso)',
    systemId: 'sys-test-b',
    galaxyId: 'gal-test',
    universeId: 'u-test',
    bodyHash: 0xdddd4444n,
    star: sunStar,
    slot: {
      distanceAu: 5.2,
      eccentricity: 0.04,
      inclinationDeg: 1.3,
      isMoon: false,
      preferGasGiant: true,
      preferIceGiant: false,
      moonFlavor: 'dry-cratered',
    },
  });
  assert.equal(planetD.physical?.isGasGiant, true);
  assert.ok((planetD.atmosphere?.gases.hydrogen ?? 0) >= 0.6);
  assert.equal(planetD.geology?.oceanCoveragePct, 0);
  assert.equal(planetD.biosphere?.lifeExists, false);
  assert.equal(planetD.civilizationProfile?.hasIntelligentLife, false);
  assert.equal(planetD.scientificValidation?.passed, true);

  // Planeta E: Mundo Oceânico (água líquida dominante > 65% + fauna aquática)
  const planetE = assembleCoherentPlanetFromConditions({
    id: 'test-planet-e',
    name: 'Planeta E (Oceânico)',
    systemId: 'sys-test-b',
    galaxyId: 'gal-test',
    universeId: 'u-test',
    bodyHash: 0xeeee5555n,
    star: sunStar,
    slot: {
      distanceAu: 1.04,
      eccentricity: 0.01,
      inclinationDeg: 0.8,
      isMoon: false,
      preferGasGiant: false,
      preferIceGiant: false,
      moonFlavor: 'dry-cratered',
    },
    physicalOverride: {
      massEarth: 1.35,
      internalComposition: 'Oceânico-Volátil',
      densityGcm3: 3.9,
      magneticFieldGauss: 0.55,
    },
    biosphereOverride: { lifeExists: true },
  });
  assert.equal(planetE.geology?.liquidWaterPossible, true);
  assert.ok((planetE.geology?.oceanCoveragePct ?? 0) >= 65);
  assert.ok(planetE.biosphere?.species.some((s) => s.kind === 'aquatico'));
  assert.equal(planetE.scientificValidation?.passed, true);
});

test('orbital distance alone never classifies planets: cool M5 Red Dwarf close orbit stays temperate while bright O1 Blue scorches', () => {
  const redDwarf = generateStarProfile(0x55551111n, {
    spectralClass: 'M5 Red Dwarf',
    massSolar: 0.14,
    luminositySolar: 0.0022,
    effectiveTempK: 2950,
    flareActivityIndex: 0.45,
  });
  const blueStar = generateStarProfile(0x55552222n, {
    spectralClass: 'O1 Blue',
    massSolar: 3.1,
    luminositySolar: 14.0,
    effectiveTempK: 17000,
    flareActivityIndex: 0.7,
  });

  const closeDwarfWorld = assembleCoherentPlanetFromConditions({
    id: 'dwarf-hz',
    name: 'Anã Vermelha b',
    systemId: 'sys-m5',
    galaxyId: 'gal-1',
    universeId: 'u-1',
    bodyHash: 0x11223344n,
    star: redDwarf,
    slot: {
      distanceAu: 0.045,
      eccentricity: 0.01,
      inclinationDeg: 0.4,
      isMoon: false,
      preferGasGiant: false,
      preferIceGiant: false,
      moonFlavor: 'dry-cratered',
    },
    physicalOverride: { massEarth: 1.1, magneticFieldGauss: 0.45 },
  });

  const blueStarWorld = assembleCoherentPlanetFromConditions({
    id: 'blue-scorched',
    name: 'Azul O1 b',
    systemId: 'sys-o1',
    galaxyId: 'gal-1',
    universeId: 'u-1',
    bodyHash: 0x11223344n,
    star: blueStar,
    slot: {
      distanceAu: 0.35,
      eccentricity: 0.01,
      inclinationDeg: 0.4,
      isMoon: false,
      preferGasGiant: false,
      preferIceGiant: false,
      moonFlavor: 'dry-cratered',
    },
    physicalOverride: { massEarth: 1.1, magneticFieldGauss: 0.45 },
  });

  assert.ok((closeDwarfWorld.climate?.surfaceMeanTempC ?? 999) < 60);
  assert.ok((blueStarWorld.climate?.surfaceMeanTempC ?? 0) > 220);
  assert.equal(closeDwarfWorld.biosphere?.inHabitableZone, true);
  assert.equal(blueStarWorld.biosphere?.inHabitableZone, false);
});

test('every procedural star system generates its own unique solar & lunar orbital architecture and passes validation', () => {
  const sys1 = generateProceduralSystem64({ seed64: 0x0001001200040010n });
  const sys2 = generateProceduralSystem64({ seed64: 0x0001007a00090080n });
  const layout1 = generateUniqueSystemOrbitalLayout(0x0001001200040010n, sys1.starProfile!, 5);
  const layout2 = generateUniqueSystemOrbitalLayout(0x0001007a00090080n, sys2.starProfile!, 5);

  const sig1 = layout1.map((s) => `${s.distanceAu}:${s.isMoon}`).join('|');
  const sig2 = layout2.map((s) => `${s.distanceAu}:${s.isMoon}`).join('|');
  assert.notEqual(sig1, sig2);

  for (const body of [...sys1.planets, ...sys2.planets]) {
    assert.ok(body.starProfile && body.physical && body.atmosphere && body.climate && body.geology && body.biosphere);
    assert.equal(body.scientificValidation?.passed, true, `Validation failed on ${body.name}`);
  }
});

test('solid colliders block trees/rocks/buildings, support bridges, trigger water buoyancy, and ecology respects 0..100 habitability scale', () => {
  const registry = new ColliderRegistry();
  registry.addCylinder({
    id: 'tree-1',
    tag: 'flora',
    x: 10,
    z: 0,
    radius: 0.8,
    minY: -0.5,
    maxY: 4.5,
  });
  registry.addBox({
    id: 'bridge-1',
    tag: 'bridge',
    x: 0,
    z: 20,
    halfW: 3,
    halfD: 8,
    minY: -0.6,
    maxY: 0.2,
    walkableTop: true,
  });

  // Walking straight into tree center (10, 0) must push player outside radius + playerRadius
  const blocked = registry.resolveMovement({
    nextX: 10.0,
    nextY: 0,
    nextZ: 0,
    vy: 0,
    terrainYAt: () => 0,
    waterLevelY: null,
    playerRadius: 0.45,
  });
  assert.equal(blocked.collided, true);
  assert.ok(Math.hypot(blocked.x - 10, blocked.z) >= 1.24);

  // Walking across elevated bridge over -2.4 deep water stays dry at bridge top (0.2)
  const onBridge = registry.resolveMovement({
    nextX: 0,
    nextY: 0.1,
    nextZ: 20,
    vy: -1,
    terrainYAt: () => -2.4,
    waterLevelY: -1.1,
  });
  assert.equal(onBridge.inWater, false);
  assert.ok(onBridge.y >= 0.2);

  // Stepping off bridge into open ocean activates water buoyancy
  const inOcean = registry.resolveMovement({
    nextX: 25,
    nextY: -2.0,
    nextZ: 20,
    vy: -2,
    terrainYAt: () => -2.4,
    waterLevelY: -1.1,
  });
  assert.equal(inOcean.inWater, true);
  assert.ok(inOcean.y >= -1.46);

  // Ecology scale check (0..100 habitability + sterile gas giant)
  const universe = buildProceduralUniverse();
  const qCity = universe.planetsById.get('quarantine-city')!;
  const ecoCity = createInitialPlanetEcology(qCity);
  assert.ok(ecoCity.floraBiomass >= 20 && ecoCity.floraBiomass <= 100);

  const { planets: nasaPlanets } = buildNasaRealSystems();
  const jupiter = nasaPlanets.find((p) => p.id === 'nasa-jupiter')!;
  const ecoJup = createInitialPlanetEcology(jupiter);
  assert.equal(ecoJup.floraBiomass, 0);
  assert.equal(ecoJup.herbivorePopulation, 0);
});

test('physics & collision suite Tests A-J: trees, rocks, terrain/slopes, buildings, jump/land, spherical gravity, chunk reload, scaling, anti-tunneling, and chunk seams', () => {
  const registry = new ColliderRegistry();

  // TESTE A: Árvore bloqueia tronco sólido (camada vegetation)
  registry.addCylinder({
    id: 'test-tree-a',
    tag: 'flora',
    x: 8,
    z: 0,
    radius: 0.55,
    minY: -0.5,
    maxY: 4.0,
  });
  const hitTree = registry.resolveMovement({
    prevX: 5,
    prevZ: 0,
    nextX: 8,
    nextY: 0,
    nextZ: 0,
    vy: 0,
    terrainYAt: () => 0,
    waterLevelY: null,
    playerRadius: 0.45,
  });
  assert.equal(hitTree.collided, true);
  assert.ok(hitTree.x <= 8 - 0.55 - 0.45 + 0.02);

  // TESTE B: Rocha bloqueia passagem (camada solidObject)
  registry.addCylinder({
    id: 'test-rock-b',
    tag: 'rock',
    x: -10,
    z: 0,
    radius: 2.1,
    minY: -0.5,
    maxY: 3.2,
  });
  const hitRock = registry.resolveMovement({
    prevX: -6,
    prevZ: 0,
    nextX: -9.5,
    nextY: 0,
    nextZ: 0,
    vy: 0,
    terrainYAt: () => 0,
    waterLevelY: null,
    playerRadius: 0.45,
  });
  assert.equal(hitRock.collided, true);
  assert.ok(Math.hypot(hitRock.x - -10, hitRock.z) >= 2.54);

  // TESTE C: Terreno mantém o personagem apoiado + penhasco íngreme bloqueia escalada vertical
  const cliffTerrain = (x: number, _z: number) => (x > 20 ? 12 : x > 18 ? (x - 18) * 6 : 0);
  const onFlat = registry.resolveMovement({
    prevX: 2,
    prevZ: 0,
    prevGrounded: true,
    nextX: 3,
    nextY: -3.0,
    nextZ: 0,
    vy: -4,
    terrainYAt: cliffTerrain,
    waterLevelY: null,
  });
  assert.equal(onFlat.grounded, true);
  assert.equal(onFlat.y, 0);

  const hitCliff = registry.resolveMovement({
    prevX: 17.8,
    prevZ: 0,
    prevGrounded: true,
    nextX: 19.2,
    nextY: 0,
    nextZ: 0,
    vy: 0,
    terrainYAt: cliffTerrain,
    waterLevelY: null,
    maxSlopeDeg: 48,
  });
  assert.equal(hitCliff.slopeBlocked, true);
  assert.ok(hitCliff.x < 19.0);

  // TESTE D: Paredes/construções bloqueiam passagem; estradas planas são caminháveis
  const roadSpec = getModuleColliderSpecs('module_road_segment');
  assert.equal(roadSpec.layer, 'terrain');
  assert.equal(roadSpec.walkableTop, true);
  const warehouseSpec = getModuleColliderSpecs('module_warehouse');
  assert.equal(warehouseSpec.layer, 'solidObject');

  registry.addBox({
    id: 'test-building-d',
    tag: 'building',
    x: 0,
    z: 14,
    halfW: 3,
    halfD: 3,
    minY: 0,
    maxY: 6,
    walkableTop: true,
  });
  const hitWall = registry.resolveMovement({
    prevX: 0,
    prevZ: 9,
    nextX: 0,
    nextY: 0,
    nextZ: 12.5,
    vy: 0,
    terrainYAt: () => 0,
    waterLevelY: null,
    playerRadius: 0.45,
  });
  assert.equal(hitWall.collided, true);
  assert.ok(hitWall.z <= 11 - 0.44);

  // TESTE E: Pulo e aterrissagem sob gravidade
  let jy = 0;
  let jvy = 7.4;
  let maxH = 0;
  for (let i = 0; i < 45; i++) {
    jvy -= 9.81 * 0.05;
    jy += jvy * 0.05;
    const step = registry.resolveMovement({
      nextX: 0,
      nextY: jy,
      nextZ: 0,
      vy: jvy,
      terrainYAt: () => 0,
      waterLevelY: null,
    });
    jy = step.y;
    jvy = step.vy;
    if (jy > maxH) maxH = jy;
  }
  assert.ok(maxH > 1.8);
  assert.equal(jy, 0);

  // TESTE F: Gravidade planetária esférica (vetor aponta para o centro + caminha na curvatura + colisão)
  const sphereCtrl = new SphericalPlanetController({
    planetRadius: 36,
    gravityG: 1.0,
    initialDirection: new THREE.Vector3(0, 1, 0),
  });
  sphereCtrl.addSurfaceObstacle(
    'sphere-rock',
    new THREE.Vector3(0.28, 0.96, 0).normalize(),
    1.8,
    3.5,
  );
  const gDir = sphereCtrl.getGravityDirection();
  assert.ok(gDir.y < -0.99);
  for (let i = 0; i < 20; i++) {
    sphereCtrl.step(0.05, { forward: 1, strafe: 0, jump: i === 2 });
  }
  const localUp = sphereCtrl.getLocalUp();
  assert.ok(Math.abs(localUp.length() - 1) < 1e-5);
  assert.ok(localUp.z < -0.05); // Deslocou-se sobre a superfície curva esférica

  // TESTE G & J: Descarregamento/recarregamento de chunks preserva estado + sem duplicação
  registry.addCylinder({
    id: 'far-rock-g',
    tag: 'rock',
    x: 160,
    z: 160,
    radius: 1.5,
    minY: 0,
    maxY: 3,
  });
  // Duplicação com mesmo id na fronteira do chunk deve ser ignorada
  const countBeforeDup = registry.getAll().length;
  registry.addCylinder({
    id: 'far-rock-g',
    tag: 'rock',
    x: 160,
    z: 160,
    radius: 1.5,
    minY: 0,
    maxY: 3,
  });
  assert.equal(registry.getAll().length, countBeforeDup);

  registry.updateChunkColliders(0, 0, 36, 108);
  assert.equal(registry.getById('far-rock-g')?.enabled, false);
  assert.equal(registry.getById('test-tree-a')?.enabled, true);

  registry.updateChunkColliders(158, 158, 36, 108);
  assert.equal(registry.getById('far-rock-g')?.enabled, true);

  // TESTE H: Objetos escalados mantêm colisores proporcionais & coleta desativa colisor
  registry.setColliderScale('test-tree-a', 2.0, 2.0, 2.0);
  const scaledTree = registry.getById('test-tree-a')!;
  assert.equal(scaledTree.kind, 'cylinder');
  if (scaledTree.kind === 'cylinder') {
    assert.ok(Math.abs(scaledTree.radius - 1.1) < 1e-5);
  }
  assert.ok(scaledTree.maxY > 8.0);
  registry.markPermanentlyDisabled('test-tree-a');
  registry.updateChunkColliders(0, 0, 36, 108);
  assert.equal(registry.getById('test-tree-a')?.enabled, false);

  // TESTE I: Movimento rápido com sub-stepping não atravessa parede fina
  registry.addBox({
    id: 'thin-wall-i',
    tag: 'wall',
    x: 0,
    z: -20,
    halfW: 5,
    halfD: 0.25,
    minY: 0,
    maxY: 4,
  });
  const fastMove = registry.resolveMovement({
    prevX: 0,
    prevZ: -16,
    nextX: 0,
    nextY: 0,
    nextZ: -28, // Salto de 12m em único frame
    vy: 0,
    terrainYAt: () => 0,
    waterLevelY: null,
    playerRadius: 0.45,
  });
  assert.equal(fastMove.collided, true);
  assert.ok(fastMove.z > -20, `Expected player stopped before wall z=-20, got z=${fastMove.z}`);

  // TESTE J: ChunkGridManager gera malhas com saias de vedação (sem buracos entre LODs diferentes)
  const mat = new THREE.MeshStandardMaterial();
  const grid = new ChunkGridManager({
    worldHalfExtent: 72,
    chunkSize: 36,
    material: mat,
    heightAt: (x, z) => Math.sin(x * 0.1) + Math.cos(z * 0.1),
  });
  grid.update(0, 0);
  const chunks = grid.getChunks();
  assert.ok(chunks.length >= 16);
  const firstPosCount = chunks[0].mesh.geometry.attributes.position.count;
  const segs = chunks[0].lodSegments;
  // N*N + 4*N vértices (grade + saias nas 4 bordas)
  assert.equal(firstPosCount, (segs + 1) * (segs + 1) + (segs + 1) * 4);
  grid.dispose();
  mat.dispose();
});

test('Spacecraft Physics & Survival System passes all 14 physical verification scenarios (Module 13)', () => {
  const zeroInput = { forward: 0, yawInput: 0, vertical: 0, boost: false };

  function makeStarEnv(luminositySolar: number, flare = 0): SpacecraftPhysicsEnvironment {
    return {
      starLuminositySolar: luminositySolar,
      starTempK: luminositySolar > 10 ? 28000 : 3100,
      starFlareActivity: flare,
      sceneUnitsPerAu: 44,
      elapsedSec: 1,
      gravBodies: [
        {
          id: 'star',
          name: 'Estrela Teste',
          kind: 'star',
          x: 0,
          y: 0,
          z: 0,
          radius: 6.2,
          massKg: 1.989e30,
          muScene: 220,
          gravityG: 27.9,
          luminositySolar,
        },
      ],
      obstacles: [],
      spaceWeatherOverride: { solarStormIntensity: flare, energeticParticleDensity: flare * 0.8 },
    };
  }

  // 1. Nave próxima de uma estrela luminosa (O1 Blue, L = 1800)
  const hotSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), {
    x: 0,
    y: 0,
    z: 18,
  });
  const hotEnv = makeStarEnv(1800, 0);
  for (let i = 0; i < 60; i++) stepSpacecraftPhysics(hotSim, hotEnv, zeroInput, 0.25);
  assert.ok(hotSim.receivedSolarFluxWm2 > 5_000_000);
  assert.ok(hotSim.hullTempK > 1200, `Expected extreme hull heating near luminous star, got ${hotSim.hullTempK}K`);
  assert.ok(
    hotSim.thermalState === 'SUPERAQUECIMENTO' ||
      hotSim.thermalState === 'TEMPERATURA CRITICA' ||
      hotSim.thermalState === 'DESTRUICAO',
  );

  // 2. Nave próxima de uma estrela pouco luminosa (M5 Red Dwarf, L = 0.008) à mesma distância (z=18)
  const dimSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), {
    x: 0,
    y: 0,
    z: 18,
  });
  const dimEnv = makeStarEnv(0.008, 0);
  for (let i = 0; i < 60; i++) stepSpacecraftPhysics(dimSim, dimEnv, zeroInput, 0.25);
  assert.ok(dimSim.receivedSolarFluxWm2 < 1200, `Expected mild flux from M5 Red Dwarf, got ${dimSim.receivedSolarFluxWm2}`);
  assert.ok(
    dimSim.hullTempK < 320,
    `Expected low-luminosity star at same distance not to overheat hull, got ${dimSim.hullTempK}K`,
  );
  assert.notEqual(dimSim.thermalState, 'SUPERAQUECIMENTO');
  assert.notEqual(dimSim.thermalState, 'TEMPERATURA CRITICA');

  // 3. Nave em região extremamente fria (longe da estrela)
  const coldSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), {
    x: 0,
    y: 0,
    z: 420,
  });
  const coldEnv = makeStarEnv(0.5, 0);
  for (let i = 0; i < 320; i++) stepSpacecraftPhysics(coldSim, coldEnv, zeroInput, 0.25);
  assert.equal(coldSim.thermalState, 'CONGELAMENTO');
  assert.equal(coldSim.isFrozen, true);
  assert.ok(coldSim.frostIntensity > 0.1);
  assert.ok(coldSim.enginePowerPct < 70);

  // 4. Nave entrando em atmosfera densa em alta velocidade
  const denseAtmoSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), {
    x: 0,
    y: 0,
    z: 36.2,
  });
  denseAtmoSim.vx = 0;
  denseAtmoSim.vz = -28; // Alta velocidade de reentrada
  const denseEnv: SpacecraftPhysicsEnvironment = {
    starLuminositySolar: 1,
    starTempK: 5778,
    starFlareActivity: 0,
    sceneUnitsPerAu: 44,
    elapsedSec: 2,
    gravBodies: [
      {
        id: 'dense-planet',
        name: 'Mundo Denso',
        kind: 'planet',
        x: 0,
        y: 0,
        z: 30,
        radius: 5,
        massKg: 1.2e25,
        muScene: 120,
        gravityG: 1.6,
        atmospherePressureBar: 6.5,
        airDensityKgM3: 7.5,
        windSpeedKmh: 45,
        stormIntensityPct: 20,
      },
    ],
    obstacles: [],
  };
  for (let i = 0; i < 12; i++) stepSpacecraftPhysics(denseAtmoSim, denseEnv, zeroInput, 0.05);
  assert.equal(denseAtmoSim.inAtmosphere, true);
  assert.ok(denseAtmoSim.dynamicPressureKpa > 50, `Expected high dynamic pressure, got ${denseAtmoSim.dynamicPressureKpa}`);
  assert.ok(denseAtmoSim.dragForceN > 100_000);
  assert.ok(denseAtmoSim.aerodynamicHeatW > 50_000);
  assert.ok(denseAtmoSim.speedUnitsS < 28, 'Atmospheric drag must decelerate vessel');

  // 5. Nave atravessando atmosfera rarefeita (mesma velocidade inicial -> muito menos arrasto/calor)
  const thinAtmoSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), {
    x: 0,
    y: 0,
    z: 36.2,
  });
  thinAtmoSim.vx = 0;
  thinAtmoSim.vz = -28;
  const thinEnv: SpacecraftPhysicsEnvironment = {
    ...denseEnv,
    gravBodies: [
      {
        ...denseEnv.gravBodies[0],
        atmospherePressureBar: 0.02,
        airDensityKgM3: 0.02,
      },
    ],
  };
  for (let i = 0; i < 12; i++) stepSpacecraftPhysics(thinAtmoSim, thinEnv, zeroInput, 0.05);
  assert.equal(thinAtmoSim.inAtmosphere, true);
  assert.ok(thinAtmoSim.dragForceN < denseAtmoSim.dragForceN * 0.05);
  assert.ok(thinAtmoSim.aerodynamicHeatW < denseAtmoSim.aerodynamicHeatW * 0.05);
  assert.ok(thinAtmoSim.speedUnitsS > denseAtmoSim.speedUnitsS);

  // 6. Nave em órbita planetária (sem controles ativos, conserva inércia e gravidade curva trajetória)
  const orbitSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), {
    x: 10,
    y: 0,
    z: 0,
  });
  // Velocidade tangencial circular v = sqrt(mu / r) = sqrt(100 / 10) = 3.162
  orbitSim.vx = 0;
  orbitSim.vz = 3.162;
  const orbitEnv: SpacecraftPhysicsEnvironment = {
    starLuminositySolar: 1,
    starTempK: 5778,
    starFlareActivity: 0,
    sceneUnitsPerAu: 44,
    elapsedSec: 0,
    gravBodies: [
      {
        id: 'orb-planet',
        name: 'Planeta Orbital',
        kind: 'planet',
        x: 0,
        y: 0,
        z: 0,
        radius: 3.5,
        massKg: 5.97e24,
        muScene: 100,
        gravityG: 1.0,
        atmospherePressureBar: 0,
      },
    ],
    obstacles: [],
  };
  for (let i = 0; i < 80; i++) stepSpacecraftPhysics(orbitSim, orbitEnv, zeroInput, 0.05);
  assert.ok(orbitSim.vx < -0.5, `Gravity should curve velocity vector into negative X, got vx=${orbitSim.vx}`);
  assert.ok(orbitSim.orbitalVelocityKms > 0);
  assert.ok(orbitSim.escapeVelocityKms > orbitSim.orbitalVelocityKms);
  assert.ok(
    orbitSim.orbitalStatus === 'Órbita Estável' || orbitSim.orbitalStatus === 'Órbita Instável',
    `Expected bound orbit status, got ${orbitSim.orbitalStatus}`,
  );

  // 7. Nave próxima de uma lua (influência gravitacional lunar)
  const moonSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), {
    x: 6,
    y: 0,
    z: 0,
  });
  moonSim.vx = 0;
  moonSim.vz = 2.0;
  const moonEnv: SpacecraftPhysicsEnvironment = {
    starLuminositySolar: 1,
    starTempK: 5778,
    starFlareActivity: 0,
    sceneUnitsPerAu: 44,
    elapsedSec: 0,
    gravBodies: [
      {
        id: 'lunar-body',
        name: 'Lua Teste',
        kind: 'moon',
        x: 0,
        y: 0,
        z: 0,
        radius: 1.8,
        massKg: 7.34e22,
        muScene: 32,
        gravityG: 0.17,
      },
    ],
    obstacles: [],
  };
  for (let i = 0; i < 30; i++) stepSpacecraftPhysics(moonSim, moonEnv, zeroInput, 0.05);
  assert.ok(moonSim.vx < -0.4, 'Lunar gravity must pull and bend spacecraft trajectory');
  assert.equal(moonSim.nearestBodyName, 'Lua Teste');

  // 8. Nave atingida por asteroide (swept collision, Ec, sem atravessar, dano progressivo vs explosão)
  const astModSim = createSpacecraftSimulationState(createInitialSpacecraftState('heavy'), {
    x: 0,
    y: 0,
    z: -6,
  });
  astModSim.vz = 14;
  const astEnv: SpacecraftPhysicsEnvironment = {
    starLuminositySolar: 1,
    starTempK: 5778,
    starFlareActivity: 0,
    sceneUnitsPerAu: 44,
    elapsedSec: 0,
    gravBodies: [],
    obstacles: [
      {
        id: 'ast-1',
        name: 'Asteroide Médio',
        kind: 'asteroid',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: 1.5,
        massKg: 18_000,
        materialHardness: 1.35,
      },
    ],
  };
  for (let i = 0; i < 20; i++) stepSpacecraftPhysics(astModSim, astEnv, zeroInput, 0.05);
  assert.ok(astModSim.z < 0, 'Heavy ship must NOT tunnel through asteroid');
  assert.ok(astModSim.lastImpactEnergyMJ > 0);
  assert.ok(astModSim.shieldsPct < 100 || astModSim.hullIntegrityPct < 100);
  assert.equal(astModSim.destroyed, false, 'Moderate asteroid hit on Heavy ship should damage progressively, not insta-explode');

  // 9. Nave colidindo com estação espacial (colisão sólida bloqueia passagem e danifica componentes)
  const stationSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), {
    x: 0,
    y: 0,
    z: -10,
  });
  stationSim.vz = 32; // alta velocidade atravessando em único passo -> detecção contínua pega
  const stationEnv: SpacecraftPhysicsEnvironment = {
    starLuminositySolar: 1,
    starTempK: 5778,
    starFlareActivity: 0,
    sceneUnitsPerAu: 44,
    elapsedSec: 0,
    gravBodies: [],
    obstacles: [
      {
        id: 'station-gw',
        name: 'Estação Gateway',
        kind: 'station',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: 3.4,
        massKg: 420_000,
        materialHardness: 1.75,
      },
    ],
  };
  stepSpacecraftPhysics(stationSim, stationEnv, zeroInput, 0.25);
  assert.ok(stationSim.z <= -3.4, `Continuous collision must stop ship outside station radius, got z=${stationSim.z}`);
  assert.equal(stationSim.lastImpactBodyName, 'Estação Gateway');
  assert.ok(stationSim.lastImpactEnergyMJ > 1000);
  assert.ok(stationSim.components.hull < 100 || stationSim.shieldsPct < 100);

  // 10. Nave sem combustível (propulsores não aceleram, mas conserva movimento à deriva)
  const noFuelState = { ...createInitialSpacecraftState('explorer'), fuel: 0 };
  const driftSim = createSpacecraftSimulationState(noFuelState, { x: 0, y: 0, z: 0 });
  driftSim.vx = 5;
  driftSim.vz = 0;
  const emptyEnv: SpacecraftPhysicsEnvironment = {
    starLuminositySolar: 0.5,
    starTempK: 4500,
    starFlareActivity: 0,
    sceneUnitsPerAu: 44,
    elapsedSec: 0,
    gravBodies: [],
    obstacles: [],
  };
  for (let i = 0; i < 10; i++) {
    stepSpacecraftPhysics(driftSim, emptyEnv, { forward: 1, yawInput: 0, vertical: 0, boost: true }, 0.1);
  }
  assert.equal(driftSim.isDriftingNoFuel, true);
  assert.equal(driftSim.enginePowerPct, 0);
  assert.ok(Math.abs(driftSim.vx - 5) < 0.01, 'Without fuel, velocity must stay conserved');
  assert.ok(driftSim.x > 4.5, 'Vessel must continue drifting forward by inertia');

  // 11. Nave com motores danificados (potência e aceleração reduzidas)
  const intactSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), { x: 0, y: 0, z: 0, yaw: 0 });
  const damagedEngSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), { x: 0, y: 0, z: 0, yaw: 0 });
  damagedEngSim.components.engines = 25;
  for (let i = 0; i < 10; i++) {
    stepSpacecraftPhysics(intactSim, emptyEnv, { forward: 1, yawInput: 0, vertical: 0, boost: false }, 0.1);
    stepSpacecraftPhysics(damagedEngSim, emptyEnv, { forward: 1, yawInput: 0, vertical: 0, boost: false }, 0.1);
  }
  assert.ok(damagedEngSim.enginePowerPct < 35);
  assert.ok(damagedEngSim.vz < intactSim.vz * 0.4, 'Damaged engines must deliver proportionally less thrust');

  // 12. Nave com blindagem térmica comprometida (sofre aquecimento crítico/dano antes de nave íntegra)
  const goodShieldSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), { x: 0, y: 0, z: 22 });
  const badShieldSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), { x: 0, y: 0, z: 22 });
  badShieldSim.thermalShieldIntegrityPct = 12;
  goodShieldSim.hullTempK = 850;
  badShieldSim.hullTempK = 850;
  const warmStarEnv = makeStarEnv(950, 0);
  for (let i = 0; i < 20; i++) {
    stepSpacecraftPhysics(goodShieldSim, warmStarEnv, zeroInput, 0.2);
    stepSpacecraftPhysics(badShieldSim, warmStarEnv, zeroInput, 0.2);
  }
  assert.ok(
    badShieldSim.hullIntegrityPct < goodShieldSim.hullIntegrityPct ||
      badShieldSim.thermalState === 'TEMPERATURA CRITICA' ||
      badShieldSim.thermalState === 'DESTRUICAO',
  );

  // 13. Nave exposta a tempestade solar (degrada sensores/escudos; Científica protege mais que Exploradora)
  const expStormSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), { x: 0, y: 0, z: 28 });
  const sciStormSim = createSpacecraftSimulationState(createInitialSpacecraftState('scientific'), { x: 0, y: 0, z: 28 });
  const stormEnv = makeStarEnv(1.5, 0.98);
  for (let i = 0; i < 30; i++) {
    stepSpacecraftPhysics(expStormSim, stormEnv, zeroInput, 0.2);
    stepSpacecraftPhysics(sciStormSim, stormEnv, zeroInput, 0.2);
  }
  assert.ok(expStormSim.sensorEfficiencyPct < 80);
  assert.ok(expStormSim.shieldsPct < 98);
  assert.ok(
    sciStormSim.sensorEfficiencyPct > expStormSim.sensorEfficiencyPct,
    'Scientific class must resist solar storms better than Explorer',
  );

  // 14. Nave atravessando tempestade planetária (ventos extremos, turbulência e nuvens corrosivas)
  const planetStormSim = createSpacecraftSimulationState(createInitialSpacecraftState('explorer'), {
    x: 0,
    y: 0,
    z: 36,
  });
  planetStormSim.vx = 0;
  planetStormSim.vz = -4;
  const planetStormEnv: SpacecraftPhysicsEnvironment = {
    starLuminositySolar: 1,
    starTempK: 5778,
    starFlareActivity: 0,
    sceneUnitsPerAu: 44,
    elapsedSec: 3.2,
    gravBodies: [
      {
        id: 'storm-world',
        name: 'Mundo Tempestuoso',
        kind: 'planet',
        x: 0,
        y: 0,
        z: 30,
        radius: 5,
        massKg: 6e24,
        muScene: 95,
        gravityG: 1.0,
        atmospherePressureBar: 2.2,
        airDensityKgM3: 2.6,
        windSpeedKmh: 240,
        stormIntensityPct: 92,
        weather: 'acid_rain',
        isCorrosive: true,
      },
    ],
    obstacles: [],
    planetWeatherOverride: {
      hurricane: true,
      windKmh: 240,
      turbulence: 0.9,
      corrosiveClouds: true,
      lightningIntensity: 0.85,
    },
  };
  for (let i = 0; i < 25; i++) {
    planetStormEnv.elapsedSec += 0.1;
    stepSpacecraftPhysics(planetStormSim, planetStormEnv, zeroInput, 0.1);
  }
  assert.equal(planetStormSim.planetWeather.hurricane, true);
  assert.equal(planetStormSim.planetWeather.corrosiveClouds, true);
  assert.ok(planetStormSim.flightStabilityPct < 70);
  assert.ok(planetStormSim.shieldsPct < 96 || planetStormSim.hullIntegrityPct < 100);

  // Integração com sistema estelar completo
  const baseCatalog = buildProceduralUniverse();
  const sys0 = baseCatalog.systems[0];
  const fullEnv = buildPhysicsEnvironmentFromSystem(sys0, 0);
  assert.ok(fullEnv.gravBodies.length >= 2);
  assert.ok(fullEnv.obstacles.length >= 2);
});

test('Audit Tests A-L: chunk deduplication, deterministic revisit, cleanup, stutter-free & spherical camera sync, physics-coupled worlds, gating, and >400m exploration', () => {
  // TEST A: Exploration without object duplication (even across chunk borders & repeated updates)
  const collidersA = new ColliderRegistry();
  const streamerA = new ChunkContentStreamer<{ count: number }>({
    chunkSize: 36,
    loadRadiusChunks: 2,
    unloadRadiusChunks: 3,
    colliders: collidersA,
  });
  const loadChunkA = (ctx: Parameters<Parameters<typeof streamerA.update>[2]['onLoadChunk']>[0]) => {
    let count = 0;
    for (let s = 0; s < 4; s++) {
      const r = createChunkRng(777, ctx.cx, ctx.cz, s);
      const x = ctx.minX + 2 + r() * 32;
      const z = ctx.minZ + 2 + r() * 32;
      const id = makeChunkObjectId('world-a', ctx.cx, ctx.cz, 'rock', s);
      if (ctx.tryClaimObject(id, x, z)) {
        count++;
        collidersA.addCylinder({
          id,
          tag: 'rock',
          chunkKey: ctx.chunkKey,
          x,
          z,
          radius: 1.2,
          minY: 0,
          maxY: 2.5,
        });
      }
    }
    // Attempt out-of-bounds & duplicate object claims -> must be rejected
    assert.equal(ctx.tryClaimObject('out-of-bounds-obj', ctx.maxX + 1, ctx.minZ + 5), false);
    const dupId = makeChunkObjectId('world-a', ctx.cx, ctx.cz, 'rock', 0);
    assert.equal(ctx.tryClaimObject(dupId, ctx.minX + 5, ctx.minZ + 5), false);
    return { count };
  };
  streamerA.update(0, 0, { onLoadChunk: loadChunkA }, { force: true });
  const initialActiveCount = streamerA.getActiveObjectIds().size;
  assert.ok(initialActiveCount > 0);
  // Repeated updates at adjacent positions must never duplicate IDs or colliders
  streamerA.update(18, 12, { onLoadChunk: loadChunkA });
  streamerA.update(0, 0, { onLoadChunk: loadChunkA });
  const idsA = Array.from(streamerA.getActiveObjectIds());
  assert.equal(new Set(idsA).size, idsA.length);
  assert.equal(collidersA.getAll().length, idsA.length);

  // TEST B: Determinism across exploration & revisit + depleted object persistence
  const colB1 = new ColliderRegistry();
  const sB1 = new ChunkContentStreamer<string[]>({
    chunkSize: 36,
    loadRadiusChunks: 1,
    unloadRadiusChunks: 2,
    colliders: colB1,
  });
  const colB2 = new ColliderRegistry();
  const sB2 = new ChunkContentStreamer<string[]>({
    chunkSize: 36,
    loadRadiusChunks: 1,
    unloadRadiusChunks: 2,
    colliders: colB2,
  });
  const loadChunkDet = (ctx: Parameters<Parameters<typeof sB1.update>[2]['onLoadChunk']>[0]) => {
    const out: string[] = [];
    for (let s = 0; s < 3; s++) {
      const r = createChunkRng(9911, ctx.cx, ctx.cz, s);
      const x = ctx.minX + 2 + r() * 32;
      const z = ctx.minZ + 2 + r() * 32;
      const id = makeChunkObjectId('det', ctx.cx, ctx.cz, 'mineral', s);
      if (ctx.tryClaimObject(id, x, z)) {
        out.push(`${id}@${x.toFixed(2)},${z.toFixed(2)}`);
      }
    }
    return out;
  };
  // Path 1 walks directly to (144, 0); Path 2 detours via (0, 144) then (144, 0)
  sB1.update(144, 0, { onLoadChunk: loadChunkDet }, { force: true });
  sB2.update(0, 144, { onLoadChunk: loadChunkDet }, { force: true });
  sB2.update(144, 0, { onLoadChunk: loadChunkDet }, { force: true });
  assert.deepEqual(
    sB1.getLoadedChunk('4:0')?.payload,
    sB2.getLoadedChunk('4:0')?.payload,
  );
  // Deplete object in chunk 4:0, walk far away to unload 4:0, walk back -> depleted stays gone
  const depletedId = makeChunkObjectId('det', 4, 0, 'mineral', 0);
  sB1.markDepleted(depletedId);
  sB1.update(500, 500, { onLoadChunk: loadChunkDet }, { force: true });
  assert.equal(sB1.getLoadedChunk('4:0'), undefined);
  sB1.update(144, 0, { onLoadChunk: loadChunkDet }, { force: true });
  assert.equal(sB1.getActiveObjectIds().has(depletedId), false);
  assert.equal(sB1.getLoadedChunk('4:0')?.payload.some((p) => p.startsWith(depletedId)), false);

  // TEST C: Safe chunk load/unload & collider/memory cleanup
  const matC = new THREE.MeshStandardMaterial();
  const gridC = new ChunkGridManager({
    chunkSize: 36,
    material: matC,
    heightAt: (x, z) => sampleGeologyAwareTerrainHeight(1234, x, z),
    streaming: true,
    loadRadiusMeters: 90,
    unloadRadiusMeters: 130,
  });
  gridC.update(0, 0, true);
  const countAtOrigin = gridC.getChunkCount();
  assert.ok(countAtOrigin > 4 && countAtOrigin < 40);
  gridC.update(600, 600, true);
  assert.ok(gridC.getChunks().every((c) => Math.hypot(c.centerX - 600, c.centerZ - 600) <= 130));
  gridC.dispose();
  matC.dispose();
  assert.equal(gridC.getChunkCount(), 0);
  sB1.dispose();
  assert.equal(sB1.getLoadedChunkKeys().length, 0);

  // TEST D: Smooth, stutter-free camera & target sync via FixedStepAccumulator + syncUnifiedPlanetCamera
  const camD = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1000);
  camD.position.set(2.1, 2.8, 6.4);
  const ctrlD = { target: new THREE.Vector3(0, 0.9, 0), updateCalls: 0, update() { this.updateCalls++; } };
  const syncStateD = createPlanetCameraSyncState();
  const accD = new FixedStepAccumulator();
  const pD = { x: 0, y: 0, z: 0, vy: 0, yaw: Math.PI };
  let totalStepsD = 0;
  let maxHorizLagD = 0;
  for (let frame = 0; frame < 600; frame++) {
    const varDt = frame % 3 === 0 ? 0.011 : frame % 3 === 1 ? 0.024 : 0.0166;
    const stepRes = accD.advance(varDt, (fDt) => {
      pD.x += 8.5 * fDt;
      pD.z += 4.2 * fDt;
      pD.y = Math.sin(pD.x * 0.15) * 1.4; // slopes & bridges
    });
    totalStepsD += stepRes.stepsExecuted;
    syncUnifiedPlanetCamera({
      state: syncStateD,
      camera: camD,
      controls: ctrlD,
      playerPos: pD,
      dt: varDt,
    });
    const horizLag = Math.hypot(ctrlD.target.x - pD.x, ctrlD.target.z - pD.z);
    if (horizLag > maxHorizLagD) maxHorizLagD = horizLag;
  }
  assert.ok(totalStepsD >= 550);
  assert.ok(maxHorizLagD < 1e-6, `Expected zero horizontal camera lag, got ${maxHorizLagD}`);
  assert.ok(ctrlD.target.distanceTo(new THREE.Vector3(pD.x, pD.y + 0.9, pD.z)) < 0.35);

  // TEST E: Camera & movement compatibility with SphericalPlanetController spherical gravity
  const sphereCam = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1000);
  const sphereCtrl = new SphericalPlanetController({
    planetRadius: 42,
    gravityG: 1.0,
    initialDirection: new THREE.Vector3(0, 1, 0),
  });
  const initPosE = sphereCtrl.position.clone();
  sphereCam.position.copy(initPosE).add(new THREE.Vector3(0, 3, 7));
  const ctrlE = { target: initPosE.clone(), update() {} };
  const syncStateE = createPlanetCameraSyncState();
  for (let i = 0; i < 40; i++) {
    sphereCtrl.step(0.05, { forward: 1, strafe: 0, jump: false, speed: 9 });
    const up = sphereCtrl.getLocalUp();
    syncUnifiedPlanetCamera({
      state: syncStateE,
      camera: sphereCam,
      controls: ctrlE,
      playerPos: sphereCtrl.position,
      dt: 0.05,
      focusHeightOffset: 0,
      upVector: up,
    });
  }
  assert.ok(sphereCam.up.dot(sphereCtrl.getLocalUp()) > 0.99);
  assert.ok(ctrlE.target.distanceTo(sphereCtrl.position) < 0.5);

  // TEST F: Physically coupled atmosphere & climate (vacuum vs dense greenhouse)
  const sunStarF = generateStarProfile(0xabc111n, {
    spectralClass: 'G2 Yellow',
    massSolar: 1.0,
    luminositySolar: 1.0,
    effectiveTempK: 5778,
  });
  const airlessAtm = simulateAtmosphere({
    bodyHash: 0x1111n,
    star: sunStarF,
    physical: {
      massEarth: 0.02,
      radiusEarth: 0.28,
      densityGcm3: 3.3,
      gravityG: 0.17,
      escapeVelocityKms: 2.4,
      magneticFieldGauss: 0,
      axialTiltDeg: 5,
      rotationPeriodHours: 240,
      tidallyLocked: false,
      geologicalActivity: 0.1,
      internalComposition: 'Ferro-Silicato',
      isGasGiant: false,
    },
    relativeInsolationEarth: 1.0,
    override: { pressureBar: 0.0001 },
  });
  assert.equal(airlessAtm.cloudCoverPct, 0);
  assert.equal(airlessAtm.windSpeedKmh, 0);
  assert.equal(airlessAtm.precipitationKind, 'Nenhuma');

  const denseCo2Atm = simulateAtmosphere({
    bodyHash: 0x2222n,
    star: sunStarF,
    physical: {
      massEarth: 0.9,
      radiusEarth: 0.95,
      densityGcm3: 5.2,
      gravityG: 0.9,
      escapeVelocityKms: 10.3,
      magneticFieldGauss: 0.3,
      axialTiltDeg: 8,
      rotationPeriodHours: 36,
      tidallyLocked: false,
      geologicalActivity: 0.6,
      internalComposition: 'Ferro-Silicato',
      isGasGiant: false,
    },
    relativeInsolationEarth: 1.85,
  });
  assert.ok(denseCo2Atm.greenhouseDeltaK > 45);
  const airlessCli = simulateClimate({
    star: sunStarF,
    distanceAu: 1.0,
    eccentricity: 0.01,
    physical: {
      massEarth: 0.02,
      radiusEarth: 0.28,
      densityGcm3: 3.3,
      gravityG: 0.17,
      escapeVelocityKms: 2.4,
      magneticFieldGauss: 0,
      axialTiltDeg: 5,
      rotationPeriodHours: 240,
      tidallyLocked: false,
      geologicalActivity: 0.1,
      internalComposition: 'Ferro-Silicato',
      isGasGiant: false,
    },
    atmosphere: airlessAtm,
  });
  const denseCli = simulateClimate({
    star: sunStarF,
    distanceAu: 1.0,
    eccentricity: 0.01,
    physical: {
      massEarth: 0.9,
      radiusEarth: 0.95,
      densityGcm3: 5.2,
      gravityG: 0.9,
      escapeVelocityKms: 10.3,
      magneticFieldGauss: 0.3,
      axialTiltDeg: 8,
      rotationPeriodHours: 36,
      tidallyLocked: false,
      geologicalActivity: 0.6,
      internalComposition: 'Ferro-Silicato',
      isGasGiant: false,
    },
    atmosphere: denseCo2Atm,
  });
  assert.ok(denseCli.surfaceMeanTempC > airlessCli.surfaceMeanTempC + 35);

  const vacPlanet = assembleCoherentPlanetFromConditions({
    id: 'vac-test',
    name: 'Vácuo Teste',
    systemId: 'sys-vac',
    galaxyId: 'gal-1',
    universeId: 'u-1',
    bodyHash: 0x3333n,
    star: sunStarF,
    slot: {
      distanceAu: 1.0,
      eccentricity: 0.02,
      inclinationDeg: 1,
      isMoon: true,
      preferGasGiant: false,
      preferIceGiant: false,
      moonFlavor: 'dry-cratered',
    },
    atmosphereOverride: { pressureBar: 0.0001, cloudCoverPct: 0, windSpeedKmh: 0 },
  });
  const dynVac = evaluateDynamicWeatherAndTempAtDay(vacPlanet, 120, 25);
  assert.equal(dynVac.weather, 'clear');

  // TEST G: Distance × stellar luminosity F = L / (4πr²) & elliptical orbit perihelion/aphelion flux swing
  const aEcc = 1.0;
  const ecc = 0.45;
  const periFlux = computeStellarFluxAtAu(1.0, aEcc * (1 - ecc));
  const aphFlux = computeStellarFluxAtAu(1.0, aEcc * (1 + ecc));
  assert.ok(periFlux > aphFlux * 6.5);

  // TEST H: Gravity g = GM / R² drives jump height/air-time physics consistently
  const lowGJump = computeGravityJumpMetrics(0.165);
  const highGJump = computeGravityJumpMetrics(1.9);
  assert.ok(lowGJump.expectedMaxJumpHeightM > highGJump.expectedMaxJumpHeightM * 4);
  assert.ok(lowGJump.expectedAirTimeSec > highGJump.expectedAirTimeSec * 4);

  // TEST I: Sterile planet gating (no flora/fauna while keeping geological rocks & colliders)
  const sterileWorld = assembleCoherentPlanetFromConditions({
    id: 'sterile-geo-world',
    name: 'Rocha Estéril',
    systemId: 'sys-s',
    galaxyId: 'gal-1',
    universeId: 'u-1',
    bodyHash: 0x4444n,
    star: sunStarF,
    slot: {
      distanceAu: 0.45,
      eccentricity: 0.03,
      inclinationDeg: 1,
      isMoon: false,
      preferGasGiant: false,
      preferIceGiant: false,
      moonFlavor: 'dry-cratered',
    },
    atmosphereOverride: { pressureBar: 0.0001 },
    biosphereOverride: { lifeExists: false, species: [], biodiversityIndex: 0 },
  });
  const sterileBuilt = buildPlanetScene(sterileWorld);
  const floraDiscs = sterileBuilt.scannableMeshes.filter(
    (m) => (m.userData.scannable as { discovery?: { kind?: string } } | undefined)?.discovery?.kind === 'flora',
  );
  assert.equal(floraDiscs.length, 0);
  assert.equal(sterileBuilt.creatures.filter((c) => !c.isSentinel).length, 0);
  assert.equal(sterileBuilt.hazardParticles, null);
  assert.ok(sterileBuilt.colliders.getAll().some((c) => c.tag === 'rock' || c.tag === 'mineral'));
  sterileBuilt.dispose();

  // TEST J: Non-civilized planet gating (zero random houses/shelters)
  const virginWorld = assembleCoherentPlanetFromConditions({
    id: 'virgin-nonciv',
    name: 'Mundo Virgem',
    systemId: 'sys-v',
    galaxyId: 'gal-1',
    universeId: 'u-1',
    bodyHash: 0x5555n,
    star: sunStarF,
    slot: {
      distanceAu: 1.9,
      eccentricity: 0.04,
      inclinationDeg: 2,
      isMoon: false,
      preferGasGiant: false,
      preferIceGiant: false,
      moonFlavor: 'dry-cratered',
    },
  });
  assert.equal(virginWorld.civilizationProfile?.hasCivilization, false);
  const virginSoc = createInitialWorldSociety(virginWorld);
  assert.equal(virginSoc.placements.length, 0);

  // TEST K: Single physics & single camera controller invariant (no competing state drift)
  const accK = new FixedStepAccumulator();
  const ctrlK = new ColliderRegistry();
  const camK = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1000);
  camK.position.set(0, 2.8, 6.4);
  const orbitK = { target: new THREE.Vector3(0, 0.9, 0), update() {} };
  const syncK = createPlanetCameraSyncState();
  const stateK = { x: 0, y: 0, z: 0, vy: 0 };
  for (let i = 0; i < 60; i++) {
    accK.advance(1 / 60, (fDt) => {
      const res = ctrlK.resolveMovement({
        prevX: stateK.x,
        prevY: stateK.y,
        prevZ: stateK.z,
        nextX: stateK.x + 6 * fDt,
        nextY: stateK.y,
        nextZ: stateK.z,
        vy: 0,
        terrainYAt: (x) => Math.sin(x * 0.2),
        waterLevelY: null,
        worldBounds: 1400,
      });
      stateK.x = res.x;
      stateK.y = res.y;
      stateK.z = res.z;
    });
    syncUnifiedPlanetCamera({ state: syncK, camera: camK, controls: orbitK, playerPos: stateK, dt: 1 / 60 });
  }
  assert.ok(Math.abs(orbitK.target.x - stateK.x) < 1e-6);

  // TEST L: Sustained >400m exploration on a large planet with bounded active chunks & zero collider leaks
  const baseUniv = buildProceduralUniverse();
  const p001 = baseUniv.planetsById.get('planet-001')!;
  const built001 = buildPlanetScene(p001);
  assert.ok(built001.worldBounds >= 1000);
  const colliderCounts: number[] = [];
  for (let x = 0; x <= 468; x += 36) {
    built001.updateChunks(x, 0, true);
    colliderCounts.push(built001.colliders.getAll().length);
  }
  const hAt468 = built001.heightAt(468, 0);
  assert.ok(Number.isFinite(hAt468));
  assert.ok(
    built001.loadedChunkCount() <= 64,
    `Chunk streamer must unload distant chunks to keep memory bounded (got ${built001.loadedChunkCount()})`,
  );
  assert.equal(
    built001.colliders.getAll().some((c) => c.chunkKey === '0:0'),
    false,
    'Origin chunk 0:0 colliders must be removed after walking 468m away',
  );
  const maxCols = Math.max(...colliderCounts);
  assert.ok(maxCols < 1200, `Expected bounded colliders across 468m walk, got ${maxCols}`);
  built001.dispose();
});

test('AAA Realistic Human Character System: 8 presets, creator clamping, clipping guards, 16-state animations, suits, perks, and save roundtrip', () => {
  // 1. 8 personagens humanos prontos (masculino e feminino cobrindo todas as 8 classes)
  assert.equal(PRESET_CHARACTERS.length, 8);
  const genders = new Set(PRESET_CHARACTERS.map((p) => p.profile.appearance.gender));
  assert.equal(genders.has('masculino'), true);
  assert.equal(genders.has('feminino'), true);
  const classIds = new Set(PRESET_CHARACTERS.map((p) => p.profile.classId));
  assert.equal(classIds.size, Object.keys(CHARACTER_CLASSES).length);

  // 2. Criador de personagem, limites anatômicos e proteção contra clipping
  const custom = createCustomCharacter({
    name: '  Comandante Elena  ',
    gender: 'feminino',
    classId: 'engineer',
    seed: 0.42,
    basePresetId: 'preset-maya-engineer',
  });
  assert.equal(custom.name, 'Comandante Elena');
  assert.equal(custom.sourceKind, 'custom');
  assert.equal(custom.classId, 'engineer');

  custom.appearance.body.heightMeters = 2.8;
  custom.appearance.body.shoulderScale = 0.2;
  const clamped = normalizeAndValidateCharacter(custom);
  assert.equal(clamped.profile.appearance.body.heightMeters, 1.96);
  assert.equal(clamped.profile.appearance.body.shoulderScale, 0.88);

  const randomProf = randomizeCharacterAppearance(clamped.profile, () => 0.37);
  assert.ok(randomProf.appearance.body.heightMeters >= 1.62 && randomProf.appearance.body.heightMeters <= 1.96);

  const bearded = normalizeAndValidateCharacter({
    ...clamped.profile,
    appearance: {
      ...clamped.profile.appearance,
      gender: 'masculino',
      hair: { ...clamped.profile.appearance.hair, beardStyle: 'barba-completa' },
    },
  }).profile;
  const clippingCheck = applyEquipmentPiece(bearded, {
    helmetId: 'eva-sealed',
    visorClosed: true,
  });
  assert.ok(clippingCheck.warnings.some((w) => w.field === 'equipment.helmetId'));

  // 3. Rig humano 3D em modo headless Node + máquina de 16 estados + Exo-Modos + descarte
  const rig = new HumanCharacterRig(PRESET_CHARACTERS[0].profile);
  const all16States: HumanAnimState[] = [
    'idle',
    'walk',
    'run',
    'jump',
    'fall',
    'land',
    'crouch',
    'climb',
    'swim',
    'low_grav_swim',
    'combat',
    'mine',
    'build',
    'pilot',
    'hit_react',
    'die',
  ];
  for (let i = 0; i < all16States.length; i++) {
    const st = all16States[i];
    rig.update(0.016, { speed: st === 'run' ? 8 : st === 'walk' ? 3.5 : 0, overrideState: st });
    assert.equal(rig.getAnimState(), st);
  }
  // Assinatura legada compatível
  rig.update(0.016, 4.5, false, 1.2);
  assert.equal(rig.getAnimState(), 'walk');
  rig.update(0.016, 0, true, 1.4);
  assert.equal(rig.getAnimState(), 'jump');

  rig.setForm('aquatic');
  assert.equal(rig.getForm(), 'aquatic');
  rig.applyProfile(randomProf);
  assert.equal(rig.getProfile().id, randomProf.id);
  rig.dispose();

  // 4. Trajes ambientais + mitigação real + vantagens de classe
  assert.equal(ENVIRONMENTAL_SUITS_CATALOG.length, 5);
  const universe = buildProceduralUniverse();
  const baseP001 = universe.planetsById.get('planet-001')!;
  const scorchingWorld = { ...baseP001, temperatureC: 110, weather: 'clear' as const };
  const vacuumWorld = {
    ...baseP001,
    atmosphere: { ...baseP001.atmosphere!, pressureBar: 0.001 },
  };
  const stdSuitProfile = PRESET_CHARACTERS[0].profile;
  const magmaSuitProfile = applyEquipmentPiece(stdSuitProfile, {
    suitEnvId: 'heat-shield-magma',
    helmetId: 'eva-sealed',
    visorClosed: true,
  }).profile;
  const stdHeatMit = computeEnvironmentalSuitMitigation(stdSuitProfile, scorchingWorld);
  const magmaHeatMit = computeEnvironmentalSuitMitigation(magmaSuitProfile, scorchingWorld);
  assert.ok(magmaHeatMit.thermalProtection > stdHeatMit.thermalProtection);
  assert.equal(magmaHeatMit.suitAdequate, true);
  assert.ok(stdHeatMit.warningLabel);

  const vacSuitProfile = applyEquipmentPiece(stdSuitProfile, {
    suitEnvId: 'vacuum-exo',
    helmetId: 'eva-sealed',
    visorClosed: true,
  }).profile;
  const vacMit = computeEnvironmentalSuitMitigation(vacSuitProfile, vacuumWorld);
  assert.ok(vacMit.oxygenRetention >= 0.9);
  assert.equal(vacMit.suitAdequate, true);

  // Vantagens de classe: Engenheira reduz custo de construção, Guerreiro melhora ATB, Piloto melhora nave
  const engineerBonuses = computeCharacterGameplayBonuses(custom);
  assert.ok(engineerBonuses.buildDiscountPct > 0.2);
  const discounted = applyBuildCostDiscount({ ferrite: 50, carbon: 20 }, custom);
  assert.ok((discounted.ferrite ?? 50) < 50);

  const warriorCombatCtx = buildCharacterCombatContext(PRESET_CHARACTERS[0].profile);
  const scientistCombatCtx = buildCharacterCombatContext(PRESET_CHARACTERS[2].profile);
  assert.ok(warriorCombatCtx.combatPowerBonus > scientistCombatCtx.combatPowerBonus);
  assert.ok(warriorCombatCtx.defenseMitigation > scientistCombatCtx.defenseMitigation);

  let atbBattle = createAtbEncounter({
    context: 'planet',
    planet: baseP001,
    playerHp: 100,
    playerMaxHp: 100,
    playerShield: 60,
  });
  atbBattle.playerAtb = 100;
  const struckWithWarrior = executeAtbPlayerAction(atbBattle, 'strike', 'android', warriorCombatCtx);
  assert.ok(struckWithWarrior.enemyHp < atbBattle.enemyHp);

  // 5. Persistência de personagem, elenco salvo e configurações gráficas no SaveStore
  const mcr = createInitialMcrState();
  const saveBase = {
    cngMode: 'enhanced' as const,
    aaaGraphics: { ...DEFAULT_AAA_GRAPHICS_SETTINGS, quality: 'alto' as const },
    characterProfile: custom,
    savedCharacters: [custom, PRESET_CHARACTERS[0].profile],
    unlockedCharacterIds: PRESET_CHARACTERS.map((p) => p.id),
    opening: createOpeningProgress(true),
    telemetry: {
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
      rankTitle: 'Explorador Humano',
      credits: 450,
      nanites: 60,
      activeFormId: 'android' as const,
      unlockedForms: ['android' as const],
      inventory: {
        ferrite: 50,
        carbon: 50,
        crystal: 20,
        chromatic: 10,
        oxygen: 40,
        sodium: 20,
        wood: 10,
        stone: 10,
        planks: 5,
      },
    },
    spacecraft: createInitialSpacecraftState(),
    travelState: { activeWorldId: 'planet-001', worlds: {} },
    mcr,
    exploredUniverseIds: [mcr.activeUniverseId],
    discoveries: [],
    societiesByWorld: {},
  };
  const json = exportSaveSnapshotJson(saveBase);
  const loadedSave = importSaveSnapshotJson(json, saveBase);
  assert.ok(loadedSave);
  assert.equal(loadedSave.characterProfile?.name, 'Comandante Elena');
  assert.equal(loadedSave.savedCharacters?.length, 2);
  assert.equal(loadedSave.aaaGraphics?.quality, 'alto');
});

test('AAA Graphics CNG Profiles, InstancedMesh Micro-Details, Dynamic Day/Night Lighting & Resource Disposal', () => {
  const highEndCaps: GraphicsCapabilities = {
    webgl: true,
    webgl2: true,
    softwareRenderer: false,
    rendererName: 'NVIDIA GeForce RTX 4080',
    maxTextureSize: 16384,
    maxSamples: 8,
    deviceMemoryGiB: 16,
    hardwareConcurrency: 12,
    devicePixelRatio: 2,
    isMobile: false,
    prefersReducedMotion: false,
  };
  const softCaps: GraphicsCapabilities = {
    ...highEndCaps,
    webgl2: false,
    softwareRenderer: true,
    rendererName: 'SwiftShader',
  };

  const ultraProfile = resolveAaaGraphicsProfile(
    { ...DEFAULT_AAA_GRAPHICS_SETTINGS, quality: 'ultra', enableBloom: true, enableDof: true },
    highEndCaps,
  );
  assert.equal(ultraProfile.qualityPresetLabel, 'ULTRA');
  assert.equal(ultraProfile.postProcessing, true);
  assert.equal(ultraProfile.bloomEnabled, true);
  assert.equal(ultraProfile.dofEnabled, true);
  assert.ok(ultraProfile.instancedFoliageMultiplier > 1.0);

  const safeSoftProfile = resolveAaaGraphicsProfile(
    { ...DEFAULT_AAA_GRAPHICS_SETTINGS, quality: 'ultra', enableBloom: true, enableDof: true },
    softCaps,
  );
  assert.equal(safeSoftProfile.qualityPresetLabel, 'BAIXO');
  assert.equal(safeSoftProfile.postProcessing, false);
  assert.equal(safeSoftProfile.dofEnabled, false);
  assert.equal(stepDownQualityPreset('ultra'), 'alto');
  assert.equal(stepDownQualityPreset('alto'), 'medio');
  assert.equal(stepDownQualityPreset('medio'), 'baixo');

  // Cena planetária AAA com InstancedMesh micro-detalhes e ciclo dinâmico dia/noite
  const baseUniv = buildProceduralUniverse();
  const p001 = baseUniv.planetsById.get('planet-001')!;
  const built = buildPlanetScene(p001, ultraProfile);
  assert.ok(built.microDetailMesh, 'Expected InstancedMesh micro-details on terrestrial biome');
  assert.ok(built.microDetailMesh.count > 0);

  const sunLight = new THREE.DirectionalLight(0xffffff, 1.5);
  const hemiLight = new THREE.HemisphereLight(0x88ccff, 0x223344, 0.8);
  const rimLight = new THREE.DirectionalLight(0xffffff, 0.7);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x112233);
  const fog = new THREE.FogExp2(0x112233, 0.01);

  built.update(0.016, 1.0, { sunLight, hemiLight, rimLight, scene, fog, dayNightEnabled: true });
  const daySunY = sunLight.position.y;
  built.update(0.016, 70.0, { sunLight, hemiLight, rimLight, scene, fog, dayNightEnabled: true });
  assert.notEqual(sunLight.position.y, daySunY);
  built.dispose();
});
