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

import {
  computeMcrBeta,
  computeMcrGtcTernarySplit,
  createInitialMcrDynamicalState,
  DEFAULT_MCR_PARAMS,
  MCR_EQUATION_RECONCILIATIONS,
  simulateMcrCycles,
} from './mcrMathKernel';

test('MCR mathematical kernel validates all 7 axioms: ciclo, bounce a>0, continuidade, GTC 3 filhos, assimetria, determinismo e conservação', () => {
  assert.equal(MCR_EQUATION_RECONCILIATIONS.length, 4);
  assert.ok(
    Math.abs(computeMcrBeta(DEFAULT_MCR_PARAMS) - 8 * Math.PI * DEFAULT_MCR_PARAMS.G * DEFAULT_MCR_PARAMS.alpha) < 1e-12,
  );

  // 1. Ciclo: universo fechado (k=+1) com torção repulsiva oscila continuamente por múltiplos bounces
  const sim = simulateMcrCycles(30000, 0.001, DEFAULT_MCR_PARAMS, 1.18);
  assert.ok(sim.final.bounceCount >= 2, `Expected >=2 bounces, got ${sim.final.bounceCount}`);
  assert.ok(sim.final.cycleCount >= 3);

  // 2. Bounce (a(t) > 0): fator de escala jamais colapsa à singularidade zero
  for (const st of sim.trajectory) {
    assert.ok(st.a > 0.05, `Scale factor collapsed to ${st.a}`);
    assert.ok(Number.isFinite(st.theta));
    assert.ok(Number.isFinite(st.rho));
  }
  assert.ok(sim.final.minScaleObserved > 0.05);
  assert.ok(sim.final.maxScaleObserved > sim.final.minScaleObserved);

  // 3. Continuidade: evolução suave em a(t), theta(t) e n(t) sem saltos ou NaNs
  for (let i = 1; i < sim.trajectory.length; i++) {
    const prev = sim.trajectory[i - 1];
    const curr = sim.trajectory[i];
    assert.ok(Math.abs(curr.a - prev.a) < 0.02);
    const maxExpectedDeltaTheta = Math.max(Math.abs(prev.thetaDot), Math.abs(curr.thetaDot)) * 0.001 * 1.25 + 1e-3;
    assert.ok(Math.abs(curr.theta - prev.theta) <= maxExpectedDeltaTheta);
  }
  assert.ok(sim.maxThetaResidual < 1e-3, `Theta derivative mismatch: ${sim.maxThetaResidual}`);

  // 4. GTC 3 universos-filhos: apenas 3 ramos por evento GTC, jamais 2 ou 4
  const mcr = createInitialMcrState();
  const rootNode = mcr.universes[mcr.activeUniverseId];
  const split = computeMcrGtcTernarySplit(rootNode.seed128, 2, DEFAULT_MCR_PARAMS);
  assert.equal(split.length, 3);
  assert.deepEqual(
    split.map((s) => s.branchPolarization),
    ['alfa-lumen', 'meta-equilibrio', 'beta-sombra'],
  );

  // 5. Assimetria: nenhum dos 3 universos-filhos possui parâmetros idênticos
  assert.notEqual(split[0].alpha, split[1].alpha);
  assert.notEqual(split[1].alpha, split[2].alpha);
  assert.notEqual(split[0].n0, split[2].n0);
  assert.notEqual(split[0].rho0, split[1].rho0);

  // 6. Determinismo: mesma semente/estado inicial produz trajetória e GTC bit-idênticos
  const simB = simulateMcrCycles(30000, 0.001, DEFAULT_MCR_PARAMS, 1.18);
  assert.equal(sim.final.a, simB.final.a);
  assert.equal(sim.final.theta, simB.final.theta);
  assert.equal(sim.final.bounceCount, simB.final.bounceCount);
  const splitB = computeMcrGtcTernarySplit(rootNode.seed128, 2, DEFAULT_MCR_PARAMS);
  assert.deepEqual(split, splitB);

  // 7. Conservação: resíduo de Friedmann 1 e desvio de continuidade permanecem limitados ao longo dos ciclos
  const init0 = createInitialMcrDynamicalState(DEFAULT_MCR_PARAMS, 1.18, 'contracting');
  assert.ok(init0.friedmannResidual < 1e-10);
  assert.ok(sim.maxFriedmannResidual < 2e-2, `Friedmann residual too high: ${sim.maxFriedmannResidual}`);
  assert.ok(sim.maxConservationDrift < 2e-2, `Conservation drift too high: ${sim.maxConservationDrift}`);
});

