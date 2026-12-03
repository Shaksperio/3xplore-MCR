import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createInitialAutonomousExpansionState,
  stepAutonomousExpansion64,
} from './autonomousExpansion64';
import {
  advanceWorldSocietyTicks,
  buildWorldContentPackage,
  createInitialWorldSociety,
  proposeAndStartExpansion,
  validateWorldExpansionProposal,
} from './cowilaCosmicPlanner';
import { EXPANDED_MODULE_CATALOG } from './expandedCatalog';
import {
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
  buildExpandedUniverseCatalog,
  buildProceduralUniverse,
  resolveGlyphTarget,
} from './proceduralUniverse';
import { createInitialMcrState } from '../cosmology/mcrEngine';
import { createOpeningProgress } from '../opening/openingFlow';
import { migrateSavePayload } from '../saves/saveStore';
import {
  buildDeepSpaceCatalog,
  findClosestSpatialCandidateAlongRay,
} from '../space/deepSpaceCatalog';
import {
  buildNasaRealSystems,
  calculateOrbitalMissionPlan,
} from '../space/nasaAstrophysics';
import { createInitialSpacecraftState } from '../space/spacecraftSystem';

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

test('autonomous 64-bit engine expands galaxies, astros, systems and worlds without triggering unvalidated MCR universe events', () => {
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
  assert.equal(autoState.totalUniversesExpanded, 1);
  assert.equal(mcr.universeOrder.length, 1);
  assert.equal(autoState.totalUniversesExpanded, mcr.universeOrder.length);
  assert.ok(autoState.recentFrontier.length <= 8);
  assert.ok(autoState.recentAstros.length <= 12);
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

test('deep space catalog deterministically charts 172 named galaxies, nebulae and field stars with ray-cone zoom seek', () => {
  const catalogA = buildDeepSpaceCatalog('univ-root', 0, 156);
  const catalogB = buildDeepSpaceCatalog('univ-root', 0, 156);
  assert.equal(catalogA.length, 172);
  assert.equal(catalogA[0].seed64, catalogB[0].seed64);
  assert.equal(catalogA[171].seed64, catalogB[171].seed64);

  const satGalaxies = catalogA.filter((item) => item.category === 'Galáxia Satélite');
  assert.equal(satGalaxies.length, 1);
  assert.ok(satGalaxies.some((g) => g.name.includes('Magalhães')));
  const independentGalaxies = catalogA.filter((item) => item.category === 'Galáxia');
  assert.equal(independentGalaxies.length, 3);
  assert.ok(independentGalaxies.some((g) => g.name.includes('Andrômeda')));
  assert.ok(independentGalaxies.some((g) => g.name.includes('Triângulo')));
  assert.ok(independentGalaxies.some((g) => g.name.includes('Messier 87')));

  const targetStar = catalogA[20];
  const origin = { x: 0, y: 10, z: 40 };
  const dx = targetStar.coordinates.x - origin.x;
  const dy = targetStar.coordinates.y - origin.y;
  const dz = targetStar.coordinates.z - origin.z;
  const len = Math.hypot(dx, dy, dz);

  const targetCandidate = {
    payload: targetStar,
    x: targetStar.coordinates.x,
    y: targetStar.coordinates.y,
    z: targetStar.coordinates.z,
    radius: targetStar.visualRadius,
  };
  const candidates = [targetCandidate];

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
    [targetCandidate],
    0.095,
  );
  assert.equal(behindHit, null);
});
