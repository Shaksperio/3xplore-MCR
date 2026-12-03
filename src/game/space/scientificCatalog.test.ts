import assert from 'node:assert/strict';
import test from 'node:test';
import { generateProceduralSystem64, encodeAddress64 } from '../expansion/procedural64Engine';
import { createInitialMcrState, triggerMcrSuperBlast } from '../cosmology/mcrEngine';
import { buildNasaRealSystems, NASA_REAL_BODY_SPECS, NASA_REAL_SYSTEM_SPECS } from './nasaAstrophysics';
import { buildDeepSpaceCatalog } from './deepSpaceCatalog';
import { auditNasaCatalog, MCR_PROCEDURAL_COSMOLOGY_POLICY, NASA_EYES_SIMULATION_METHOD } from './scientificCatalog';

test('NASA-curated records have explicit source provenance and are not marked live-verified', () => {
  const { systems, planets } = buildNasaRealSystems();
  assert.equal(systems.length, NASA_REAL_SYSTEM_SPECS.length);
  assert.equal(planets.length, NASA_REAL_BODY_SPECS.length);

  for (const system of systems) {
    assert.equal(system.dataProvenance?.origin, 'observational-catalog');
    assert.equal(system.dataProvenance?.validation, 'curated-unverified');
    assert.equal(system.dataProvenance?.coordinateFrame, 'visualization-local');
  }

  for (const planet of planets) {
    assert.equal(planet.dataProvenance?.origin, 'observational-catalog');
    assert.equal(planet.dataProvenance?.validation, 'curated-unverified');
    assert.ok(planet.dataProvenance?.limitations.some((item) => item.includes('gameplay')));
  }
});

test('procedural systems and planets are labeled synthetic and reproducible', () => {
  const seed64 = encodeAddress64({
    galaxyIndex: 4,
    voxelX: 12,
    voxelY: -3,
    voxelZ: 8,
    systemIndex: 27,
    bodySlot: 0,
  });
  const a = generateProceduralSystem64({ seed64 });
  const b = generateProceduralSystem64({ seed64 });

  assert.equal(a.id, b.id);
  assert.equal(a.seed64, b.seed64);
  assert.equal(a.dataProvenance?.origin, 'procedural');
  assert.equal(a.dataProvenance?.validation, 'deterministic-generated');
  assert.ok(a.planets.length >= 1 && a.planets.length <= 6);
  for (const planet of a.planets) {
    assert.equal(planet.dataProvenance?.origin, 'procedural');
    assert.equal(planet.dataProvenance?.sourceId, '3xplore-mcr-generator-v1');
  }
});

test('NASA catalog passes structural checks while retaining unverified scientific warnings', () => {
  const audit = auditNasaCatalog();
  assert.equal(audit.systemsChecked, NASA_REAL_SYSTEM_SPECS.length);
  assert.equal(audit.bodiesChecked, NASA_REAL_BODY_SPECS.length);
  assert.deepEqual(audit.errors, []);
  assert.ok(Array.isArray(audit.warnings));
});

test('NASA Eyes method and MCR universe generation remain separate responsibilities', () => {
  assert.ok(NASA_EYES_SIMULATION_METHOD.some((item) => item.includes('ephemerides')));
  assert.match(MCR_PROCEDURAL_COSMOLOGY_POLICY.mcrCosmicEvent, /exactly three child universes/);
  assert.match(MCR_PROCEDURAL_COSMOLOGY_POLICY.scientificBoundary, /not presented as established astrophysics/);
});

test('deep-space catalog distinguishes reference objects from synthetic stars', () => {
  const catalog = buildDeepSpaceCatalog('universe-test', 0, 8);
  const namedGalaxy = catalog.find((item) => item.name.includes('Andrômeda'));
  const generated = catalog.find((item) => item.id.startsWith('deep-star-'));
  assert.equal(namedGalaxy?.dataProvenance?.origin, 'observational-catalog');
  assert.equal(namedGalaxy?.dataProvenance?.validation, 'curated-unverified');
  assert.equal(generated?.dataProvenance?.origin, 'procedural');
  assert.equal(generated?.dataProvenance?.validation, 'deterministic-generated');
});

test('MCR universes are marked as fictional canon and ternary creation remains event-gated', () => {
  const initial = createInitialMcrState();
  assert.equal(initial.universes[initial.activeUniverseId].dataProvenance.origin, 'fictional-mcr');
  assert.equal(initial.universes[initial.activeUniverseId].dataProvenance.validation, 'design-canon');

  const result = triggerMcrSuperBlast(initial);
  assert.equal(result.children.length, 3);
  assert.ok(result.children.every((child) => child.dataProvenance.origin === 'fictional-mcr'));
  assert.equal(result.nextState.universeOrder.length, 4);
});
