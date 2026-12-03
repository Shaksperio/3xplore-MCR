import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createCosmicGenerationDescriptor,
  createCosmicIdentity,
  formatCompactCosmicCode,
} from './cosmologyIdentity';
import {
  createInitialMcrState,
  toggleDualGravityPrototype,
  triggerMcrBounce,
  triggerMcrSuperBlast,
} from './mcrEngine';
import { ProceduralRandom } from './proceduralRandom';
import { applyOpeningEvent, createOpeningProgress } from '../opening/openingFlow';
import { classifyGraphicsTier, resolveGraphicsProfile } from '../rendering/cng';
import { migrateSavePayload } from '../saves/saveStore';
import { createInitialSpacecraftState } from '../space/spacecraftSystem';
import { buildProceduralUniverse } from '../expansion/proceduralUniverse';
import { createInitialWorldSociety } from '../expansion/cowilaCosmicPlanner';

test('cosmic identity & ProceduralRandom produce deterministic forked streams (T-225 & T-227)', () => {
  const u = createCosmicIdentity('universe', 'alfa-001');
  const g = createCosmicIdentity('galaxy', 'euclides-felis', u);
  const s = createCosmicIdentity('system', 'sol-alfa', g);
  const st = createCosmicIdentity('star', 'star-1', s);
  const p = createCosmicIdentity('planet', 'planet-001', st);
  const m = createCosmicIdentity('moon', 'selene-2', p);

  assert.equal(formatCompactCosmicCode({ universeIndex: 1, galaxyIndex: 1, planetIndex: 1, moonIndex: 1 }), 'u-000001-g-000001-p-000001-m-000001');

  const d1 = createCosmicGenerationDescriptor(m, 'v1');
  const d2 = createCosmicGenerationDescriptor(m, 'v1');
  assert.equal(d1.seed, d2.seed);

  const rngA = new ProceduralRandom(d1.seed);
  const rngB = new ProceduralRandom(d2.seed);
  assert.equal(rngA.fork('terrain').nextInt(1, 1000), rngB.fork('terrain').nextInt(1, 1000));
  assert.notEqual(rngA.fork('terrain').nextUint64(), rngA.fork('climate').nextUint64());
});

test('MCR engine executes Dual Gravity, Bounce transmutation, and ternary Super Blast genealogy only on cosmic event', () => {
  let mcr = createInitialMcrState();
  assert.equal(mcr.universeOrder.length, 1);

  mcr = toggleDualGravityPrototype(mcr);
  assert.equal(mcr.dualGravityMode, 'dual-repulsivo');

  const bounce = triggerMcrBounce(mcr, 'ferrite', 20);
  assert.equal(bounce.yieldedResource, 'chromatic');
  assert.ok(bounce.yieldedAmount > 0);

  const blast = triggerMcrSuperBlast(bounce.nextState);
  assert.equal(blast.children.length, 3);
  assert.equal(blast.nextState.universeOrder.length, 4);
  for (const child of blast.children) {
    assert.equal(child.parentUniverseId, mcr.activeUniverseId);
    assert.equal(child.generationDepth, 1);
  }
});

test('opening flow on Planeta 001 unlocks organic feline form without altering native identity (PR #104)', () => {
  let progress = createOpeningProgress(true);
  assert.equal(progress.phase, 'awaiting_ship_exit');
  assert.equal(progress.preservesNativeIdentity, true);

  progress = applyOpeningEvent(progress, { type: 'ship_exited', eventId: 'e1' }).progress;
  progress = applyOpeningEvent(progress, { type: 'organism_observed', eventId: 'e2', organismId: 'cat-001' }).progress;
  progress = applyOpeningEvent(progress, { type: 'mapping_completed', eventId: 'e3', scanId: 'scan-001', organismId: 'cat-001' }).progress;
  progress = applyOpeningEvent(progress, { type: 'form_unlocked', eventId: 'e4', formId: 'feline' }).progress;
  progress = applyOpeningEvent(progress, { type: 'exploration_started', eventId: 'e5', landingSiteId: 'planet-001:cratera-alfa' }).progress;

  assert.equal(progress.phase, 'exploration_started');
  assert.equal(progress.unlockedFormId, 'feline');
  assert.equal(progress.preservesNativeIdentity, true);
});

test('CNG safety floor forces compatibility mode on software WebGL and preserves private-by-default discoveries in save migration', () => {
  const swCaps = {
    webgl: true,
    webgl2: true,
    softwareRenderer: true,
    rendererName: 'Google SwiftShader',
    maxTextureSize: 8192,
    maxSamples: 4,
    hardwareConcurrency: 8,
    devicePixelRatio: 1,
    isMobile: false,
    prefersReducedMotion: false,
  };
  assert.equal(classifyGraphicsTier(swCaps), 'compatibility');
  const profile = resolveGraphicsProfile('enhanced', swCaps);
  assert.equal(profile.activeTier, 'compatibility');
  assert.ok(profile.fallbackReason);

  const universe = buildProceduralUniverse();
  const p0 = universe.planetsById.get('planet-001')!;
  const migrated = migrateSavePayload(
    {
      schemaVersion: 1,
      discoveries: [{ id: 'd1', name: 'Amostra 01' }],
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
      travelState: { activeWorldId: p0.id, worlds: {} },
      mcr: createInitialMcrState(),
      discoveries: [],
      societiesByWorld: { [p0.id]: createInitialWorldSociety(p0) },
    },
  );
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, 3);
  assert.equal(migrated.discoveries[0].visibility, 'private');
});
