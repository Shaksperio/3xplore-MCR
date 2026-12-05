/**
 * Motor Completo de Física, Sobrevivência e Destruição de Naves Espaciais (Módulos 1–12).
 * Simulação determinística com passo de tempo controlado (sub-stepping), inércia newtoniana 3D,
 * gravidade multi-corpo (estrela, planetas, luas), termodinâmica radiativa por luminosidade estelar,
 * reentrada atmosférica com arrasto/pressão dinâmica, clima espacial/planetário,
 * detecção contínua de colisão (segment-sphere swept) e danos progressivos em 10 componentes.
 */

import type { PlanetDefinition, StarSystemDefinition, WeatherState } from '../expansion/contracts';
import {
  createFullComponentsHealth,
  normalizeSpacecraftState,
  SPACECRAFT_CLASS_CATALOG,
  type SpacecraftClassId,
  type SpacecraftComponentKey,
  type SpacecraftComponentsHealth,
  type SpacecraftState,
  type ThermalState,
} from './spacecraftSystem';

const STEFAN_BOLTZMANN = 5.670374419e-8;
const SOLAR_CONSTANT_WM2 = 1361;
const G0_MS2 = 9.80665;
const SCENE_TO_MS = 45; // 1 u/s de cena = 45 m/s físicos (voo de 25 u/s ≈ 1.125 km/s)
const SCENE_UNIT_TO_KM = 1_200; // para exibição de distância orbital próxima ao planeta
const MAX_SUBSTEP_DT = 0.02;

export type PropulsionMode = 'chemical' | 'ion' | 'hyper';

export type OrbitalStatus =
  | 'Espaço Profundo'
  | 'Aproximação'
  | 'Órbita Estável'
  | 'Órbita Instável'
  | 'Captura Gravitacional'
  | 'Assistência Gravitacional'
  | 'Escape';

export type CollisionRiskLevel = 'NONE' | 'LOW' | 'HIGH' | 'CRITICAL';

export type DamageEffectFlag =
  | 'amassamento'
  | 'perfuracao'
  | 'vazamento'
  | 'incendio'
  | 'falha_motores'
  | 'despressurizacao'
  | 'perda_energia'
  | 'congelamento'
  | 'fragmentacao'
  | 'explosao';

export interface CelestialGravBody {
  id: string;
  name: string;
  kind: 'star' | 'planet' | 'moon';
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  radius: number;
  massKg: number;
  muScene: number;
  gravityG: number;
  luminositySolar?: number;
  atmospherePressureBar?: number;
  airDensityKgM3?: number;
  surfaceTempC?: number;
  windSpeedKmh?: number;
  stormIntensityPct?: number;
  weather?: WeatherState;
  isGasGiant?: boolean;
  isCorrosive?: boolean;
  magneticFieldGauss?: number;
  planetDef?: PlanetDefinition;
}

export interface SolidObstacleBody {
  id: string;
  name: string;
  kind: 'asteroid' | 'meteorite' | 'moon' | 'planet' | 'station' | 'ship' | 'debris' | 'structure' | 'star';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  massKg: number;
  materialHardness: number; // 0.4 (detrito leve) .. 2.0 (rocha/estrutura metálica)
}

export interface SpaceWeatherEnvironment {
  solarStormIntensity: number; // 0..1
  radiationFluxWm2: number;
  energeticParticleDensity: number; // 0..1
  dustDensity: number; // 0..1
  debrisDensity: number; // 0..1
  magneticFieldMicroTesla: number;
}

export interface PlanetWeatherEffect {
  active: boolean;
  hurricane: boolean;
  windKmh: number;
  lightningIntensity: number; // 0..1
  sandstormIntensity: number; // 0..1
  turbulence: number; // 0..1
  precipitationKind: string;
  corrosiveClouds: boolean;
  denseClouds: boolean;
}

export interface SpacecraftPhysicsEnvironment {
  starLuminositySolar: number;
  starTempK: number;
  starFlareActivity: number; // 0..1
  sceneUnitsPerAu: number;
  gravBodies: CelestialGravBody[];
  obstacles: SolidObstacleBody[];
  spaceWeatherOverride?: Partial<SpaceWeatherEnvironment>;
  planetWeatherOverride?: Partial<PlanetWeatherEffect>;
  elapsedSec: number;
  dustBeltInnerRadius?: number;
  dustBeltOuterRadius?: number;
}

export interface SpacecraftControlInput {
  forward: number; // -1..1
  yawInput: number; // -1..1
  vertical: number; // -1..1
  boost: boolean;
  brake?: boolean;
  propulsionMode?: PropulsionMode;
}

export interface SpacecraftSimulationState {
  shipClass: SpacecraftClassId;
  shipName: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ax: number;
  ay: number;
  az: number;
  yaw: number;
  angularVelocity: number;
  rollBank: number;
  pitchBank: number;

  // Módulo 1: Massas e Inércia
  dryMassKg: number;
  fuelMassKg: number;
  maxFuelMassKg: number;
  cargoMassKg: number;
  cargoCapacityKg: number;
  totalMassKg: number;
  momentOfInertia: number;
  structuralResistance: number;
  armorRating: number;

  // Módulo 2: Propulsão
  propulsionMode: PropulsionMode;
  throttle: number;
  effectiveThrustN: number;
  enginePowerPct: number;
  fuelPct: number;
  maxFuelPct: number;
  fuelLeakRatePctS: number;
  isDriftingNoFuel: boolean;

  // Módulo 3: Gravidade & Órbita
  speedUnitsS: number;
  speedMs: number;
  relativeSpeedUnitsS: number;
  relativeSpeedMs: number;
  nearestPlanet: PlanetDefinition | null;
  nearestBodyName: string;
  nearestBodyDistUnits: number;
  nearestPlanetDistKm: number;
  starDistUnits: number;
  starDistAu: number;
  localGravityG: number;
  orbitalVelocityKms: number;
  escapeVelocityKms: number;
  orbitalPeriodHours: number;
  orbitalStatus: OrbitalStatus;
  eccentricityApprox: number;

  // Módulo 4: Térmico & Radiação
  receivedSolarFluxWm2: number;
  hullTempK: number;
  internalTempK: number;
  engineTempK: number;
  radiativeCoolingW: number;
  thermalShieldIntegrityPct: number;
  thermalState: ThermalState;
  isFrozen: boolean;

  // Módulo 5: Atmosfera & Reentrada
  inAtmosphere: boolean;
  atmosphericDensityKgM3: number;
  externalPressureBar: number;
  dynamicPressureKpa: number;
  dragForceN: number;
  liftForceN: number;
  aerodynamicHeatW: number;
  flightStabilityPct: number;
  reentryIntensity: number; // 0..1
  safeToLand: boolean;
  landingAdvisory: string;

  // Módulos 8 & 9: Clima Espacial & Planetário
  spaceWeather: SpaceWeatherEnvironment;
  planetWeather: PlanetWeatherEffect;
  sensorEfficiencyPct: number;
  navigationEfficiencyPct: number;
  communicationLossPct: number;
  activeAlerts: string[];
  collisionRisk: CollisionRiskLevel;
  nearestObstacleDistUnits: number;

  // Módulo 7: Integridade, Componentes & Destruição
  components: SpacecraftComponentsHealth;
  hullIntegrityPct: number;
  shieldsPct: number;
  maxShields: number;
  lifeSupportPct: number;
  damageFlags: DamageEffectFlag[];
  fireIntensity: number; // 0..1
  frostIntensity: number; // 0..1
  shieldImpactFlash: number; // 0..1
  explosionFlash: number; // 0..1
  destroyed: boolean;
  fragmented: boolean;
  lastImpactEnergyMJ: number;
  lastImpactBodyName: string | null;
  shipCollisionRadius: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function kelvinToCelsius(k: number): number {
  return k - 273.15;
}

/**
 * Detecção contínua (swept segment-sphere) entre o deslocamento p0 -> p1 da nave e um corpo sólido.
 * Retorna o parâmetro t em [0, 1] da primeira interseção, ou null se não houver colisão.
 */
export function sweptSegmentSphereHit(
  p0x: number,
  p0y: number,
  p0z: number,
  p1x: number,
  p1y: number,
  p1z: number,
  cx: number,
  cy: number,
  cz: number,
  combinedRadius: number,
): number | null {
  const dx = p1x - p0x;
  const dy = p1y - p0y;
  const dz = p1z - p0z;

  const fx = p0x - cx;
  const fy = p0y - cy;
  const fz = p0z - cz;

  const rSq = combinedRadius * combinedRadius;
  const c = fx * fx + fy * fy + fz * fz - rSq;
  if (c <= 0) {
    return 0; // já em contato/interseção no início do subpasso
  }

  const a = dx * dx + dy * dy + dz * dz;
  if (a < 1e-10) return null;

  const b = 2 * (fx * dx + fy * dy + fz * dz);
  if (b >= 0) return null; // afastando-se do obstáculo

  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;

  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t >= 0 && t <= 1) return t;
  return null;
}

export function buildPhysicsEnvironmentFromSystem(
  system: StarSystemDefinition,
  elapsedSec = 0,
): SpacecraftPhysicsEnvironment {
  const starLum = system.starProfile?.luminositySolar ?? system.stellarLuminosityLsun ?? 1.0;
  const starTempK = system.starProfile?.effectiveTempK ?? system.spectralTempK ?? 5778;
  const flare = system.starProfile?.flareActivityIndex ?? 0.22;

  const starRadius = 6.2;
  const gravBodies: CelestialGravBody[] = [
    {
      id: `star:${system.id}`,
      name: `Estrela ${system.name}`,
      kind: 'star',
      x: 0,
      y: 0,
      z: 0,
      radius: starRadius,
      massKg: (system.starProfile?.massSolar ?? 1.0) * 1.989e30,
      muScene: 220 * (system.starProfile?.massSolar ?? 1.0),
      gravityG: 27.9 * (system.starProfile?.massSolar ?? 1.0),
      luminositySolar: starLum,
      surfaceTempC: starTempK - 273.15,
    },
  ];

  const obstacles: SolidObstacleBody[] = [
    {
      id: `obs-star:${system.id}`,
      name: `Estrela ${system.name}`,
      kind: 'star',
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: starRadius,
      massKg: (system.starProfile?.massSolar ?? 1.0) * 1.989e30,
      materialHardness: 2.0,
    },
  ];

  system.planets.forEach((p, idx) => {
    const dist = 24 + idx * 20;
    const angle = (p.seed % 628) / 100;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;
    const radius = p.isMoon ? 2.6 : 4.2 + (p.seed % 3) * 0.7;
    const incY = Math.sin(((p.orbitalInclinationDeg ?? 0) * Math.PI) / 180 * 2.2) * dist * 0.25;
    const py = (p.isMoon ? 3.5 : 0) + incY;
    const g = p.gravityG ?? 1.0;
    const massKg = (p.physical?.massEarth ?? g) * 5.972e24;
    const mu = 95 * g * (radius / 4.2);

    const dominantGas = p.atmosphere?.dominantGasLabel?.toLowerCase() ?? '';
    const isCorrosive =
      p.weather === 'acid_rain' ||
      p.weather === 'acid_warning' ||
      dominantGas.includes('ácid') ||
      dominantGas.includes('enxofre');

    gravBodies.push({
      id: p.id,
      name: p.name,
      kind: p.isMoon ? 'moon' : 'planet',
      x: px,
      y: py,
      z: pz,
      radius,
      massKg,
      muScene: mu,
      gravityG: g,
      atmospherePressureBar: p.atmosphere?.pressureBar ?? (p.isMoon ? 0.04 : 0.9),
      airDensityKgM3: p.atmosphere?.airDensityKgM3 ?? (p.isMoon ? 0.05 : 1.05),
      surfaceTempC: p.temperatureC,
      windSpeedKmh: p.atmosphere?.windSpeedKmh ?? 22,
      stormIntensityPct: p.atmosphere?.stormIntensityPct ?? 18,
      weather: p.weather,
      isGasGiant: p.physical?.isGasGiant ?? p.worldClass === 'Gigante Gasoso',
      isCorrosive,
      magneticFieldGauss: p.physical?.magneticFieldGauss ?? 0.4,
      planetDef: p,
    });

    obstacles.push({
      id: `obs-planet:${p.id}`,
      name: p.name,
      kind: p.isMoon ? 'moon' : 'planet',
      x: px,
      y: py,
      z: pz,
      vx: 0,
      vy: 0,
      vz: 0,
      radius,
      massKg,
      materialHardness: p.physical?.isGasGiant ? 0.55 : 1.8,
    });
  });

  return {
    starLuminositySolar: starLum,
    starTempK,
    starFlareActivity: flare,
    sceneUnitsPerAu: 44,
    gravBodies,
    obstacles,
    elapsedSec,
    dustBeltInnerRadius: 16,
    dustBeltOuterRadius: 79,
  };
}

export function createSpacecraftSimulationState(
  spacecraft: SpacecraftState,
  startPos: { x: number; y: number; z: number; yaw?: number } = { x: 0, y: 2, z: 44, yaw: Math.PI },
): SpacecraftSimulationState {
  const norm = normalizeSpacecraftState(spacecraft);
  const shipClass = norm.shipClass ?? 'explorer';
  const spec = SPACECRAFT_CLASS_CATALOG[shipClass];

  const hasThruster = norm.unlockedTechIds.includes('ship-thruster-mk1');
  const hasCargo = norm.unlockedTechIds.includes('cargo-manifold');
  const maxFuelMassKg = spec.maxFuelMassKg * (hasCargo ? 1.4 : 1.0);
  const fuelRatio = clamp(norm.fuel / Math.max(1, norm.maxFuel), 0, 1);
  const fuelMassKg = fuelRatio * maxFuelMassKg;
  const dryMassKg = spec.dryMassKg * (hasThruster ? 0.94 : 1.0);
  const cargoMassKg = Math.round(spec.cargoCapacityKg * 0.15);

  const components: SpacecraftComponentsHealth = {
    ...(norm.components ?? createFullComponentsHealth()),
    hull: clamp(norm.hullIntegrity, 0, 100),
  };

  return {
    shipClass,
    shipName: norm.shipName,
    x: startPos.x,
    y: startPos.y,
    z: startPos.z,
    vx: 0,
    vy: 0,
    vz: 0,
    ax: 0,
    ay: 0,
    az: 0,
    yaw: startPos.yaw ?? Math.PI,
    angularVelocity: 0,
    rollBank: 0,
    pitchBank: 0,

    dryMassKg,
    fuelMassKg,
    maxFuelMassKg,
    cargoMassKg,
    cargoCapacityKg: spec.cargoCapacityKg,
    totalMassKg: dryMassKg + fuelMassKg + cargoMassKg,
    momentOfInertia: spec.inertiaKgM2,
    structuralResistance: spec.structuralResistance,
    armorRating: spec.armorRating,

    propulsionMode: norm.unlockedTechIds.includes('hyperdrive-core') ? 'hyper' : 'chemical',
    throttle: 0,
    effectiveThrustN: 0,
    enginePowerPct: 100,
    fuelPct: norm.fuel,
    maxFuelPct: norm.maxFuel,
    fuelLeakRatePctS: 0,
    isDriftingNoFuel: norm.fuel <= 0.01,

    speedUnitsS: 0,
    speedMs: 0,
    relativeSpeedUnitsS: 0,
    relativeSpeedMs: 0,
    nearestPlanet: null,
    nearestBodyName: 'Espaço Profundo',
    nearestBodyDistUnits: 999,
    nearestPlanetDistKm: 999_999,
    starDistUnits: Math.hypot(startPos.x, startPos.y, startPos.z),
    starDistAu: Math.max(0.05, Math.hypot(startPos.x, startPos.y, startPos.z) / 44),
    localGravityG: 0,
    orbitalVelocityKms: 0,
    escapeVelocityKms: 0,
    orbitalPeriodHours: 0,
    orbitalStatus: 'Espaço Profundo',
    eccentricityApprox: 0,

    receivedSolarFluxWm2: SOLAR_CONSTANT_WM2,
    hullTempK: 288,
    internalTempK: 294,
    engineTempK: 340,
    radiativeCoolingW: spec.radiatorCoolingW,
    thermalShieldIntegrityPct: 100,
    thermalState: 'NORMAL',
    isFrozen: false,

    inAtmosphere: false,
    atmosphericDensityKgM3: 0,
    externalPressureBar: 0,
    dynamicPressureKpa: 0,
    dragForceN: 0,
    liftForceN: 0,
    aerodynamicHeatW: 0,
    flightStabilityPct: 100,
    reentryIntensity: 0,
    safeToLand: true,
    landingAdvisory: 'Órbita Livre',

    spaceWeather: {
      solarStormIntensity: 0,
      radiationFluxWm2: 0,
      energeticParticleDensity: 0,
      dustDensity: 0,
      debrisDensity: 0,
      magneticFieldMicroTesla: 0,
    },
    planetWeather: {
      active: false,
      hurricane: false,
      windKmh: 0,
      lightningIntensity: 0,
      sandstormIntensity: 0,
      turbulence: 0,
      precipitationKind: 'Nenhuma',
      corrosiveClouds: false,
      denseClouds: false,
    },
    sensorEfficiencyPct: 100,
    navigationEfficiencyPct: 100,
    communicationLossPct: 0,
    activeAlerts: [],
    collisionRisk: 'NONE',
    nearestObstacleDistUnits: 999,

    components,
    hullIntegrityPct: components.hull,
    shieldsPct: norm.shieldsPct ?? 100,
    maxShields: spec.maxShields,
    lifeSupportPct: norm.lifeSupportPct ?? 100,
    damageFlags: [],
    fireIntensity: 0,
    frostIntensity: 0,
    shieldImpactFlash: 0,
    explosionFlash: 0,
    destroyed: components.hull <= 0,
    fragmented: components.hull <= 0,
    lastImpactEnergyMJ: 0,
    lastImpactBodyName: null,
    shipCollisionRadius: shipClass === 'heavy' ? 1.95 : shipClass === 'scientific' ? 1.65 : 1.45,
  };
}

export function syncSimWithSpacecraftMeta(
  sim: SpacecraftSimulationState,
  spacecraft: SpacecraftState,
): void {
  const norm = normalizeSpacecraftState(spacecraft);
  const nextClass = norm.shipClass ?? 'explorer';
  const spec = SPACECRAFT_CLASS_CATALOG[nextClass];
  const hasThruster = norm.unlockedTechIds.includes('ship-thruster-mk1');
  const hasCargo = norm.unlockedTechIds.includes('cargo-manifold');

  sim.shipClass = nextClass;
  sim.shipName = norm.shipName;
  sim.maxFuelPct = norm.maxFuel;
  sim.maxFuelMassKg = spec.maxFuelMassKg * (hasCargo ? 1.4 : 1.0);
  sim.dryMassKg = spec.dryMassKg * (hasThruster ? 0.94 : 1.0);
  sim.cargoCapacityKg = spec.cargoCapacityKg;
  sim.momentOfInertia = spec.inertiaKgM2;
  sim.structuralResistance = spec.structuralResistance;
  sim.armorRating = spec.armorRating;
  sim.maxShields = spec.maxShields;
  sim.shipCollisionRadius = nextClass === 'heavy' ? 1.95 : nextClass === 'scientific' ? 1.65 : 1.45;

  // Se o jogador abasteceu ou reparou pela UI externa, sincroniza
  if (norm.fuel > sim.fuelPct + 0.5) {
    sim.fuelPct = norm.fuel;
    sim.fuelMassKg = (norm.fuel / Math.max(1, norm.maxFuel)) * sim.maxFuelMassKg;
    sim.isDriftingNoFuel = false;
  }
  if (norm.hullIntegrity > sim.hullIntegrityPct + 1) {
    sim.hullIntegrityPct = norm.hullIntegrity;
    sim.components = { ...(norm.components ?? createFullComponentsHealth()) };
    sim.shieldsPct = norm.shieldsPct ?? 100;
    sim.lifeSupportPct = norm.lifeSupportPct ?? 100;
    sim.thermalShieldIntegrityPct = 100;
    sim.hullTempK = 288;
    sim.internalTempK = 294;
    sim.engineTempK = 340;
    sim.thermalState = 'NORMAL';
    sim.fireIntensity = 0;
    sim.frostIntensity = 0;
    sim.destroyed = false;
    sim.fragmented = false;
    sim.explosionFlash = 0;
    sim.damageFlags = [];
  }
}

function addDamageFlag(flags: DamageEffectFlag[], flag: DamageEffectFlag): void {
  if (!flags.includes(flag)) flags.push(flag);
}

function applyComponentDamage(
  sim: SpacecraftSimulationState,
  key: SpacecraftComponentKey,
  amount: number,
): void {
  sim.components[key] = clamp(sim.components[key] - amount, 0, 100);
}

export function stepSpacecraftPhysics(
  sim: SpacecraftSimulationState,
  env: SpacecraftPhysicsEnvironment,
  input: SpacecraftControlInput,
  dtRaw: number,
  unlockedTechIds: readonly string[] = [],
): void {
  const dtTotal = clamp(dtRaw, 0, 0.25);
  if (dtTotal <= 0) return;

  const spec = SPACECRAFT_CLASS_CATALOG[sim.shipClass];
  const hasThruster = unlockedTechIds.includes('ship-thruster-mk1');
  const hasHyper = unlockedTechIds.includes('hyperdrive-core');
  const hasSolarTruss = unlockedTechIds.includes('cowila-solar-truss');
  const hasHazardProt = unlockedTechIds.includes('hazard-rebreather');

  const steps = Math.max(1, Math.ceil(dtTotal / MAX_SUBSTEP_DT));
  const dt = dtTotal / steps;

  sim.shieldImpactFlash = Math.max(0, sim.shieldImpactFlash - dtTotal * 2.4);
  sim.explosionFlash = Math.max(0, sim.explosionFlash - dtTotal * 0.9);

  if (input.propulsionMode) {
    sim.propulsionMode = input.propulsionMode;
  }

  for (let s = 0; s < steps; s++) {
    if (sim.destroyed) {
      // Nave destruída continua derivando com inércia residual dos destroços
      sim.x += sim.vx * dt;
      sim.y += sim.vy * dt;
      sim.z += sim.vz * dt;
      sim.throttle = 0;
      sim.effectiveThrustN = 0;
      sim.enginePowerPct = 0;
      sim.thermalState = 'DESTRUICAO';
      continue;
    }

    // 1) Atualiza massas reais
    sim.fuelMassKg = clamp((sim.fuelPct / Math.max(1, sim.maxFuelPct)) * sim.maxFuelMassKg, 0, sim.maxFuelMassKg);
    sim.totalMassKg = sim.dryMassKg + sim.fuelMassKg + sim.cargoMassKg;

    // 2) Avalia clima espacial no ponto atual (Módulo 8)
    const starDistUnits = Math.max(1.5, Math.hypot(sim.x, sim.y, sim.z));
    const starDistAu = Math.max(0.02, starDistUnits / Math.max(1, env.sceneUnitsPerAu));
    const radialDistXZ = Math.hypot(sim.x, sim.z);
    const inBelt =
      radialDistXZ >= (env.dustBeltInnerRadius ?? 16) &&
      radialDistXZ <= (env.dustBeltOuterRadius ?? 79) &&
      Math.abs(sim.y) < 12;

    const stormWave = 0.5 + 0.5 * Math.sin(env.elapsedSec * 0.25 + starDistAu * 1.4);
    const baseSolarStorm = clamp(env.starFlareActivity * (0.45 + 0.55 * stormWave) / Math.max(0.35, starDistAu), 0, 1);
    const radWm2 = (SOLAR_CONSTANT_WM2 * env.starLuminositySolar) / (starDistAu * starDistAu);

    sim.spaceWeather = {
      solarStormIntensity: clamp(env.spaceWeatherOverride?.solarStormIntensity ?? baseSolarStorm, 0, 1),
      radiationFluxWm2: env.spaceWeatherOverride?.radiationFluxWm2 ?? radWm2 * (1 + baseSolarStorm * 0.8),
      energeticParticleDensity: clamp(
        env.spaceWeatherOverride?.energeticParticleDensity ?? baseSolarStorm * 0.9,
        0,
        1,
      ),
      dustDensity: clamp(env.spaceWeatherOverride?.dustDensity ?? (inBelt ? 0.45 : 0.04), 0, 1),
      debrisDensity: clamp(env.spaceWeatherOverride?.debrisDensity ?? (inBelt ? 0.35 : 0.02), 0, 1),
      magneticFieldMicroTesla:
        env.spaceWeatherOverride?.magneticFieldMicroTesla ??
        (28 / Math.max(0.15, starDistAu * starDistAu)),
    };

    // 3) Gravidade multi-corpo (Módulo 3: Estrela, Planetas, Luas)
    let gx = 0;
    let gy = 0;
    let gz = 0;
    let nearestBody: CelestialGravBody | null = null;
    let nearestBodyDist = Infinity;
    let nearestPlanetBody: CelestialGravBody | null = null;
    let nearestPlanetDist = Infinity;

    for (const body of env.gravBodies) {
      const dx = body.x - sim.x;
      const dy = body.y - sim.y;
      const dz = body.z - sim.z;
      const d = Math.hypot(dx, dy, dz);
      const safeD = Math.max(d, body.radius * 0.92);
      const gMag = body.muScene / (safeD * safeD);
      if (d > 0.001) {
        gx += (dx / d) * gMag;
        gy += (dy / d) * gMag;
        gz += (dz / d) * gMag;
      }
      if (body.kind !== 'star' && d < nearestBodyDist) {
        nearestBodyDist = d;
        nearestBody = body;
      }
      if (body.kind === 'planet' && d < nearestPlanetDist) {
        nearestPlanetDist = d;
        nearestPlanetBody = body;
      }
    }
    if (!nearestBody && env.gravBodies[0]) {
      nearestBody = env.gravBodies[0];
      nearestBodyDist = starDistUnits;
    }

    // 4) Atmosfera, Reentrada & Clima Planetário (Módulos 5 & 9)
    let inAtmosphere = false;
    let atmoDensity = 0;
    let extPressure = 0;
    let dragAx = 0;
    let dragAy = 0;
    let dragAz = 0;
    let liftAx = 0;
    let liftAy = 0;
    let liftAz = 0;
    let dragForceN = 0;
    let liftForceN = 0;
    let dynPressureKpa = 0;
    let aeroHeatW = 0;
    let flightStability = 100;
    let reentryIntensity = 0;
    let windTurbulenceX = 0;
    let windTurbulenceY = 0;
    let windTurbulenceZ = 0;

    const planetWeather: PlanetWeatherEffect = {
      active: false,
      hurricane: false,
      windKmh: 0,
      lightningIntensity: 0,
      sandstormIntensity: 0,
      turbulence: 0,
      precipitationKind: 'Nenhuma',
      corrosiveClouds: false,
      denseClouds: false,
    };

    const atmoBody = nearestBody && nearestBody.kind !== 'star' ? nearestBody : null;
    const basePressureBar = atmoBody?.atmospherePressureBar ?? 0;
    const atmoCeilingRadius = atmoBody ? atmoBody.radius * 2.25 : 0;

    if (atmoBody && nearestBodyDist <= atmoCeilingRadius && basePressureBar > 0.002) {
      inAtmosphere = true;
      const altRatio = clamp(
        (nearestBodyDist - atmoBody.radius) / Math.max(0.5, atmoCeilingRadius - atmoBody.radius),
        0,
        1,
      );
      const scaleFalloff = Math.exp(-3.4 * altRatio);
      extPressure = basePressureBar * scaleFalloff;
      const baseRho = atmoBody.airDensityKgM3 ?? basePressureBar * 1.225;
      atmoDensity = baseRho * scaleFalloff;

      // Clima planetário (Módulo 9)
      const stormPct = atmoBody.stormIntensityPct ?? 15;
      const windKmh = env.planetWeatherOverride?.windKmh ?? (atmoBody.windSpeedKmh ?? 20);
      const isHurricane = env.planetWeatherOverride?.hurricane ?? (stormPct >= 62 || windKmh >= 120);
      const corrosive = env.planetWeatherOverride?.corrosiveClouds ?? Boolean(atmoBody.isCorrosive);
      const lightning =
        env.planetWeatherOverride?.lightningIntensity ??
        (isHurricane || atmoBody.weather === 'acid_rain' ? clamp(stormPct / 100, 0.15, 1) : 0);
      const sandstorm =
        env.planetWeatherOverride?.sandstormIntensity ??
        ((atmoBody.surfaceTempC ?? 15) > 45 && windKmh > 55 ? 0.65 : 0);
      const turb = clamp(
        env.planetWeatherOverride?.turbulence ??
          ((windKmh / 180) * 0.65 + (isHurricane ? 0.45 : 0) + (sandstorm * 0.25)) * (1 - altRatio * 0.6),
        0,
        1,
      );

      planetWeather.active = true;
      planetWeather.hurricane = isHurricane;
      planetWeather.windKmh = windKmh;
      planetWeather.lightningIntensity = lightning;
      planetWeather.sandstormIntensity = sandstorm;
      planetWeather.turbulence = turb;
      planetWeather.precipitationKind =
        atmoBody.weather === 'acid_rain'
          ? 'Chuva Ácida'
          : atmoBody.weather === 'snow' || atmoBody.weather === 'freezing'
            ? 'Granizo Criogênico'
            : atmoBody.weather === 'rain'
              ? 'Precipitação Intensa'
              : 'Nenhuma';
      planetWeather.corrosiveClouds = corrosive;
      planetWeather.denseClouds = basePressureBar >= 1.5;

      // Vento relativo ao ar
      const windUnitsS = (windKmh / 3.6) / SCENE_TO_MS;
      const windDirX = Math.cos(env.elapsedSec * 0.35 + atmoBody.x);
      const windDirZ = Math.sin(env.elapsedSec * 0.35 + atmoBody.z);
      const relAirVx = sim.vx - windDirX * windUnitsS;
      const relAirVy = sim.vy;
      const relAirVz = sim.vz - windDirZ * windUnitsS;
      const relAirSpeedUnits = Math.hypot(relAirVx, relAirVy, relAirVz);
      const relAirSpeedMs = relAirSpeedUnits * SCENE_TO_MS;

      // Pressão dinâmica q = 0.5 * rho * v^2
      const qPa = 0.5 * atmoDensity * relAirSpeedMs * relAirSpeedMs;
      dynPressureKpa = qPa / 1000;

      // Arrasto aerodinâmico: F_d = q * Cd * A
      const cdArea = sim.shipClass === 'heavy' ? 18 : sim.shipClass === 'scientific' ? 14 : 11;
      dragForceN = qPa * cdArea;
      const dragAccelMs2 = dragForceN / Math.max(1000, sim.totalMassKg);
      const dragAccelScene = dragAccelMs2 / SCENE_TO_MS;
      if (relAirSpeedUnits > 0.001) {
        dragAx = -(relAirVx / relAirSpeedUnits) * dragAccelScene;
        dragAy = -(relAirVy / relAirSpeedUnits) * dragAccelScene;
        dragAz = -(relAirVz / relAirSpeedUnits) * dragAccelScene;
      }

      // Sustentação aerodinâmica (para naves aptas a voo atmosférico)
      if (spec.canAtmosphericLand && relAirSpeedUnits > 1.5) {
        const cl = sim.shipClass === 'explorer' ? 0.55 : sim.shipClass === 'scientific' ? 0.42 : 0.25;
        liftForceN = qPa * cl * 10;
        const liftAccScene = clamp((liftForceN / Math.max(1000, sim.totalMassKg)) / SCENE_TO_MS, 0, 8);
        // Sustentação opondo à queda vertical / alinhando com vetor de voo
        liftAy = liftAccScene * clamp(-sim.vy * 0.12 + 0.15, -0.4, 0.8);
        liftAx = 0;
        liftAz = 0;
      }

      // Aquecimento aerodinâmico (proporcional a rho * v^3)
      aeroHeatW = 0.5 * atmoDensity * Math.pow(relAirSpeedMs, 3) * 0.00028 * cdArea;
      reentryIntensity = clamp((aeroHeatW - 18_000) / 140_000, 0, 1);

      // Turbulência e estabilidade de voo
      windTurbulenceX = Math.sin(env.elapsedSec * 9.3 + sim.z) * turb * 2.4;
      windTurbulenceY = Math.cos(env.elapsedSec * 7.1 + sim.x) * turb * 1.6;
      windTurbulenceZ = Math.cos(env.elapsedSec * 8.7 + sim.y) * turb * 2.4;

      const qLimitKpa = sim.shipClass === 'heavy' ? 95 : sim.shipClass === 'scientific' ? 68 : 55;
      const qStress = clamp(dynPressureKpa / qLimitKpa, 0, 2);
      flightStability = clamp(
        100 * spec.atmosphericStability - turb * 42 - Math.max(0, qStress - 0.6) * 35,
        8,
        100,
      );

      // Corrosão atmosférica / granizo / relâmpagos
      if (corrosive) {
        const prot = hasHazardProt ? 0.5 : 1.0;
        if (sim.shieldsPct > 0) {
          sim.shieldsPct = Math.max(0, sim.shieldsPct - 4.2 * prot * dt);
        } else {
          applyComponentDamage(sim, 'hull', 2.4 * prot * dt);
          applyComponentDamage(sim, 'radiators', 1.8 * prot * dt);
        }
      }
      if (lightning > 0.4 && Math.sin(env.elapsedSec * 5.7) > 0.92) {
        applyComponentDamage(sim, 'sensors', 1.2 * dt * 10);
        sim.shieldsPct = Math.max(0, sim.shieldsPct - 1.8 * dt * 10);
      }
      if (dynPressureKpa > qLimitKpa * 1.25) {
        const overQ = (dynPressureKpa - qLimitKpa * 1.25) / qLimitKpa;
        applyComponentDamage(sim, 'hull', overQ * 4.5 * dt / sim.structuralResistance);
        applyComponentDamage(sim, 'engines', overQ * 2.2 * dt / sim.structuralResistance);
      }
    }
    sim.inAtmosphere = inAtmosphere;
    sim.atmosphericDensityKgM3 = atmoDensity;
    sim.externalPressureBar = extPressure;
    sim.dynamicPressureKpa = dynPressureKpa;
    sim.dragForceN = dragForceN;
    sim.liftForceN = liftForceN;
    sim.aerodynamicHeatW = aeroHeatW;
    sim.flightStabilityPct = flightStability;
    sim.reentryIntensity = reentryIntensity;
    sim.planetWeather = planetWeather;

    // 5) Efeitos do Clima Espacial sobre sensores, navegação e escudos (Módulo 8)
    const radProtection = clamp(spec.radiationProtection + (hasHazardProt ? 0.18 : 0), 0.1, 0.96);
    const stormPenalty = sim.spaceWeather.solarStormIntensity * (1 - radProtection);
    const magDisturb = clamp(sim.spaceWeather.magneticFieldMicroTesla / 180, 0, 0.35) * (1 - radProtection);

    if (sim.spaceWeather.solarStormIntensity > 0.35) {
      const drain = (sim.spaceWeather.solarStormIntensity - 0.35) * (1 - radProtection) * 7.5;
      sim.shieldsPct = Math.max(0, sim.shieldsPct - drain * dt);
      if (sim.shieldsPct <= 1) {
        applyComponentDamage(sim, 'sensors', drain * 0.45 * dt);
        applyComponentDamage(sim, 'navigation', drain * 0.35 * dt);
      }
    } else if (sim.components.shields > 25 && sim.components.reactor > 20) {
      // Regeneração passiva de escudos fora de tempestade severa
      const regenRate = (sim.components.reactor / 100) * (sim.components.shields / 100) * 3.5;
      sim.shieldsPct = Math.min(100, sim.shieldsPct + regenRate * dt);
    }

    const sensorEff = clamp(
      sim.components.sensors * (1 - stormPenalty * 0.65 - (planetWeather.denseClouds ? 0.15 : 0) - planetWeather.sandstormIntensity * 0.35),
      0,
      100,
    );
    const navEff = clamp(
      sim.components.navigation * (1 - stormPenalty * 0.5 - magDisturb - (sim.isFrozen ? 0.25 : 0)),
      0,
      100,
    );
    sim.sensorEfficiencyPct = sensorEff;
    sim.navigationEfficiencyPct = navEff;
    sim.communicationLossPct = clamp(stormPenalty * 85 + planetWeather.lightningIntensity * 25, 0, 98);

    // 6) Propulsão Newtoniana, Inércia e Consumo de Combustível (Módulo 2)
    const cockpitFactor = clamp(0.2 + (sim.components.cockpit / 100) * 0.8, 0.1, 1);
    const navControlFactor = clamp(0.35 + (navEff / 100) * 0.65, 0.2, 1);
    const turnEfficiency = cockpitFactor * navControlFactor * (flightStability / 100);

    // Torque angular com inércia (velocidade angular sofre amortecimento de giroscópios)
    const targetAngVel = -input.yawInput * spec.turnRateRadS * turnEfficiency;
    const angAlpha = 1 - Math.exp(-(sim.shipClass === 'heavy' ? 4.5 : 8.5) * dt);
    sim.angularVelocity = sim.angularVelocity + (targetAngVel - sim.angularVelocity) * angAlpha;
    sim.yaw += sim.angularVelocity * dt;
    sim.rollBank = sim.rollBank + ((-input.yawInput * 0.44 * turnEfficiency) - sim.rollBank) * (1 - Math.exp(-6 * dt));
    sim.pitchBank = sim.pitchBank + ((input.vertical * 0.28) - sim.pitchBank) * (1 - Math.exp(-6 * dt));

    // Vazamento nos tanques de combustível se danificados
    const leakRate = sim.components.fuelTanks < 75 ? ((75 - sim.components.fuelTanks) / 75) * 1.8 : 0;
    sim.fuelLeakRatePctS = leakRate;
    if (leakRate > 0 && sim.fuelPct > 0) {
      sim.fuelPct = Math.max(0, sim.fuelPct - leakRate * dt);
    }

    const hasFuel = sim.fuelPct > 0.001;
    sim.isDriftingNoFuel = !hasFuel;

    // Potência dos motores depende de integridade dos motores, reator, limite térmico e congelamento
    const engineHealthRatio = sim.components.engines / 100;
    const reactorRatio = sim.components.reactor / 100;
    const thermalOverheatThrottle =
      sim.engineTempK > spec.engineThermalLimitK
        ? clamp(1 - (sim.engineTempK - spec.engineThermalLimitK) / 550, 0.15, 1)
        : 1;
    const freezeThrottle = sim.isFrozen ? 0.52 : 1.0;

    const modeThrustMult =
      sim.propulsionMode === 'hyper' && hasHyper
        ? 1.35
        : sim.propulsionMode === 'ion'
          ? 0.58
          : 1.0;
    const modeIspBonus =
      sim.propulsionMode === 'ion'
        ? 2.2
        : sim.propulsionMode === 'hyper' && hasHyper
          ? 1.5
          : 1.0;
    const effectiveIsp = (spec.ispSeconds + (hasThruster ? 115 : 0) + (hasHyper ? 240 : 0)) * modeIspBonus;

    const engineAvailFrac = clamp(
      engineHealthRatio * (0.25 + 0.75 * reactorRatio) * thermalOverheatThrottle * freezeThrottle,
      0,
      1,
    );
    sim.enginePowerPct = hasFuel ? engineAvailFrac * 100 : 0;

    const requestedFwd = clamp(input.forward, -1, 1);
    const requestedVert = clamp(input.vertical, -1, 1);
    const boostMult = input.boost ? 1.75 : 1.0;
    const activeThrottle =
      hasFuel && (Math.abs(requestedFwd) > 0.01 || Math.abs(requestedVert) > 0.01 || input.brake)
        ? clamp(Math.max(Math.abs(requestedFwd), Math.abs(requestedVert), input.brake ? 0.65 : 0) * (input.boost ? 1.2 : 1.0), 0, 1.2)
        : 0;
    sim.throttle = activeThrottle;

    let thrustAx = 0;
    let thrustAy = 0;
    let thrustAz = 0;
    let appliedThrustN = 0;

    if (hasFuel && engineAvailFrac > 0.01) {
      const maxThrustN = spec.maxThrustN * (hasThruster ? 1.2 : 1.0) * modeThrustMult * boostMult;
      if (input.brake) {
        const curSpd = Math.hypot(sim.vx, sim.vy, sim.vz);
        if (curSpd > 0.05) {
          appliedThrustN = maxThrustN * 0.75 * engineAvailFrac;
          const decelScene = (appliedThrustN / sim.totalMassKg) / SCENE_TO_MS;
          const stepDecel = Math.min(curSpd / dt, decelScene);
          thrustAx = -(sim.vx / curSpd) * stepDecel;
          thrustAy = -(sim.vy / curSpd) * stepDecel;
          thrustAz = -(sim.vz / curSpd) * stepDecel;
        }
      } else if (Math.abs(requestedFwd) > 0.01 || Math.abs(requestedVert) > 0.01) {
        appliedThrustN = maxThrustN * engineAvailFrac * clamp(Math.hypot(requestedFwd, requestedVert), 0, 1);
        const accelScene = (appliedThrustN / sim.totalMassKg) / SCENE_TO_MS;
        const dirX = Math.sin(sim.yaw) * requestedFwd;
        const dirZ = Math.cos(sim.yaw) * requestedFwd;
        const dirY = requestedVert * 0.68;
        const dirLen = Math.hypot(dirX, dirY, dirZ) || 1;
        thrustAx = (dirX / dirLen) * accelScene;
        thrustAy = (dirY / dirLen) * accelScene;
        thrustAz = (dirZ / dirLen) * accelScene;
      }

      // Consumo de combustível via equação de fluxo mássico: dm/dt = Thrust / (Isp * g0)
      if (appliedThrustN > 0) {
        const massFlowKgS = appliedThrustN / (effectiveIsp * G0_MS2);
        const pctBurn = (massFlowKgS / Math.max(1, sim.maxFuelMassKg)) * 100 * dt * 12; // escalado para ritmo jogável
        sim.fuelPct = Math.max(0, sim.fuelPct - pctBurn);
      }
    }
    sim.effectiveThrustN = appliedThrustN;

    // 7) Integração Newtoniana (NUNCA para sozinha sem força!)
    const totalAx = thrustAx + gx + dragAx + liftAx + windTurbulenceX;
    const totalAy = thrustAy + gy + dragAy + liftAy + windTurbulenceY;
    const totalAz = thrustAz + gz + dragAz + liftAz + windTurbulenceZ;

    sim.ax = totalAx;
    sim.ay = totalAy;
    sim.az = totalAz;

    const prevX = sim.x;
    const prevY = sim.y;
    const prevZ = sim.z;

    sim.vx += totalAx * dt;
    sim.vy += totalAy * dt;
    sim.vz += totalAz * dt;

    // Limite relativístico de segurança numérica (evita NaN/explosão numérica)
    const rawSpd = Math.hypot(sim.vx, sim.vy, sim.vz);
    if (rawSpd > 140) {
      const k = 140 / rawSpd;
      sim.vx *= k;
      sim.vy *= k;
      sim.vz *= k;
    }

    const nextX = prevX + sim.vx * dt;
    const nextY = prevY + sim.vy * dt;
    const nextZ = prevZ + sim.vz * dt;

    // 8) Detecção Contínua de Colisão (Módulo 6) contra asteroides, luas, planetas, estações, outras naves e detritos
    let earliestHit: { obs: SolidObstacleBody; t: number } | null = null;
    let nearestObsDist = Infinity;

    for (const obs of env.obstacles) {
      const d = Math.hypot(obs.x - nextX, obs.y - nextY, obs.z - nextZ) - (obs.radius + sim.shipCollisionRadius);
      if (d < nearestObsDist) nearestObsDist = d;

      const tHit = sweptSegmentSphereHit(
        prevX,
        prevY,
        prevZ,
        nextX,
        nextY,
        nextZ,
        obs.x,
        obs.y,
        obs.z,
        obs.radius + sim.shipCollisionRadius,
      );
      if (tHit !== null && (earliestHit === null || tHit < earliestHit.t)) {
        earliestHit = { obs, t: tHit };
      }
    }

    if (earliestHit) {
      const { obs, t } = earliestHit;
      // Posiciona no ponto de contato exato + pequeno recuo ao longo da normal
      const contactX = prevX + (nextX - prevX) * t;
      const contactY = prevY + (nextY - prevY) * t;
      const contactZ = prevZ + (nextZ - prevZ) * t;
      let nx = contactX - obs.x;
      let ny = contactY - obs.y;
      let nz = contactZ - obs.z;
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen > 1e-5) {
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;
      } else {
        nx = 0;
        ny = 1;
        nz = 0;
      }

      const safeSep = obs.radius + sim.shipCollisionRadius + 0.08;
      sim.x = obs.x + nx * safeSep;
      sim.y = obs.y + ny * safeSep;
      sim.z = obs.z + nz * safeSep;

      // Velocidade relativa no impacto
      const rvx = sim.vx - obs.vx;
      const rvy = sim.vy - obs.vy;
      const rvz = sim.vz - obs.vz;
      const relSpeedUnits = Math.hypot(rvx, rvy, rvz);
      const vNormal = rvx * nx + rvy * ny + rvz * nz; // < 0 indica aproximação

      if (vNormal < -0.02 || nLen < safeSep) {
        const relSpeedMs = relSpeedUnits * SCENE_TO_MS;
        const cosImpact = relSpeedUnits > 0.001 ? clamp(Math.abs(vNormal) / relSpeedUnits, 0.15, 1) : 1;
        // Massa efetiva reduzida m_eff = (m1 * m2) / (m1 + m2)
        const mEff = (sim.totalMassKg * obs.massKg) / Math.max(1, sim.totalMassKg + obs.massKg);
        const kineticEnergyJ = 0.5 * mEff * relSpeedMs * relSpeedMs * cosImpact * obs.materialHardness;
        const kineticEnergyMJ = kineticEnergyJ / 1_000_000;

        sim.lastImpactEnergyMJ = kineticEnergyMJ;
        sim.lastImpactBodyName = obs.name;

        // Dano progressivo: escudos absorvem parte, blindagem atenua o restante
        const rawDamagePoints = (kineticEnergyMJ / 420) / sim.structuralResistance;
        const shieldAbsorbCap = sim.shieldsPct * (sim.maxShields / 100) * 0.42;
        const absorbedByShields = Math.min(rawDamagePoints * 0.72, shieldAbsorbCap);

        if (sim.shieldsPct > 0) {
          sim.shieldsPct = clamp(sim.shieldsPct - (absorbedByShields / Math.max(1, sim.maxShields / 100)) * 2.1, 0, 100);
          applyComponentDamage(sim, 'shields', absorbedByShields * 0.35);
          sim.shieldImpactFlash = 1;
        }

        const penetratingDamage = Math.max(0, rawDamagePoints - absorbedByShields) * (1 - sim.armorRating * 0.65);

        if (penetratingDamage > 0.5) {
          addDamageFlag(sim.damageFlags, 'amassamento');
          applyComponentDamage(sim, 'hull', penetratingDamage * 0.85);

          // Distribuição direcional nos componentes (Módulo 7)
          const fwdX = Math.sin(sim.yaw);
          const fwdZ = Math.cos(sim.yaw);
          const noseDot = -(nx * fwdX + nz * fwdZ); // > 0 se bateu pela proa
          if (noseDot > 0.35) {
            applyComponentDamage(sim, 'cockpit', penetratingDamage * 0.75);
            applyComponentDamage(sim, 'sensors', penetratingDamage * 0.9);
            applyComponentDamage(sim, 'navigation', penetratingDamage * 0.6);
          } else if (noseDot < -0.35) {
            applyComponentDamage(sim, 'engines', penetratingDamage * 0.95);
            applyComponentDamage(sim, 'fuelTanks', penetratingDamage * 0.75);
          } else {
            applyComponentDamage(sim, 'radiators', penetratingDamage * 0.8);
            applyComponentDamage(sim, 'reactor', penetratingDamage * 0.65);
            applyComponentDamage(sim, 'lifeSupport', penetratingDamage * 0.5);
          }

          if (penetratingDamage > 12) addDamageFlag(sim.damageFlags, 'perfuracao');
          if (sim.components.fuelTanks < 75) addDamageFlag(sim.damageFlags, 'vazamento');
          if (sim.components.hull < 45) {
            addDamageFlag(sim.damageFlags, 'despressurizacao');
            sim.lifeSupportPct = Math.max(0, sim.lifeSupportPct - penetratingDamage * 0.45);
          }
          if (sim.components.engines < 35) addDamageFlag(sim.damageFlags, 'falha_motores');
          if (sim.components.reactor < 40) addDamageFlag(sim.damageFlags, 'perda_energia');
          if (penetratingDamage > 28 || kineticEnergyMJ > 26_000) {
            addDamageFlag(sim.damageFlags, 'incendio');
            sim.fireIntensity = Math.min(1, sim.fireIntensity + 0.45);
          }
        }

        // Rebote elástico parcial ao longo da normal (nunca atravessa)
        const restitution = obs.kind === 'planet' && sim.inAtmosphere && relSpeedUnits < 8 ? 0.15 : 0.42;
        if (vNormal < 0) {
          sim.vx -= (1 + restitution) * vNormal * nx;
          sim.vy -= (1 + restitution) * vNormal * ny;
          sim.vz -= (1 + restitution) * vNormal * nz;
        }

        // Explosão / fragmentação apenas em impacto extremamente energético ou falha estrutural total
        if (sim.components.hull <= 0 || kineticEnergyMJ > 65_000 / sim.structuralResistance) {
          sim.components.hull = 0;
          sim.destroyed = true;
          sim.fragmented = true;
          sim.explosionFlash = 1;
          addDamageFlag(sim.damageFlags, 'fragmentacao');
          addDamageFlag(sim.damageFlags, 'explosao');
        }
      }
    } else {
      sim.x = nextX;
      sim.y = nextY;
      sim.z = nextZ;
    }

    sim.nearestObstacleDistUnits = nearestObsDist;
    sim.collisionRisk =
      nearestObsDist < 2.2
        ? 'CRITICAL'
        : nearestObsDist < 5.5
          ? 'HIGH'
          : nearestObsDist < 11
            ? 'LOW'
            : 'NONE';

    // 9) Sistema Térmico e Radiação Estelar (Módulo 4)
    // Fluxo depende da LUMINOSIDADE e DISTÂNCIA (nunca distância isolada!)
    const toStarX = -sim.x / starDistUnits;
    const toStarZ = -sim.z / starDistUnits;
    const fwdX = Math.sin(sim.yaw);
    const fwdZ = Math.cos(sim.yaw);
    // Orientação: voar de frente reduz seção exposta (0.45) vs costado (1.0)
    const cosAspect = Math.abs(fwdX * toStarX + fwdZ * toStarZ);
    const orientationAreaFactor = 1.0 - 0.52 * cosAspect;

    const solarFluxWm2 = (SOLAR_CONSTANT_WM2 * env.starLuminositySolar) / (starDistAu * starDistAu);
    sim.receivedSolarFluxWm2 = solarFluxWm2;

    const shieldAbsorbThermal = (sim.thermalShieldIntegrityPct / 100) * (1 - spec.radiationProtection * 0.35);
    const projectedAreaM2 = sim.shipClass === 'heavy' ? 78 : sim.shipClass === 'scientific' ? 54 : 42;
    const absorptivity = 0.65 * (1.22 - shieldAbsorbThermal * 0.38);
    const qSolarW = solarFluxWm2 * projectedAreaM2 * absorptivity * orientationAreaFactor;
    const qEngineWasteW = sim.throttle * 34_000 * (2 - engineHealthRatio);
    const qReactorW = 900 * (sim.components.reactor < 50 ? 2.8 : 1.0);
    const qFireW = sim.fireIntensity * 48_000;

    // Resfriamento radiativo Stefan-Boltzmann + radiadores ativos
    const radiatingAreaM2 = projectedAreaM2 * 2.1;
    const tCmb4 = 2.725 ** 4;
    const tHull4 = Math.max(20, sim.hullTempK) ** 4;
    const qStefanW = 0.85 * STEFAN_BOLTZMANN * radiatingAreaM2 * (tHull4 - tCmb4);
    const radiatorBonus = hasSolarTruss ? 1.35 : 1.0;
    const activeCoolingCapW =
      spec.radiatorCoolingW *
      radiatorBonus *
      (sim.components.radiators / 100) *
      (0.3 + 0.7 * (sim.components.reactor / 100));
    const hotCoolingDemand = clamp((sim.hullTempK - 295) / 380, 0, 1.8);
    const qActiveCoolW = activeCoolingCapW * hotCoolingDemand;

    // Aquecimento aerodinâmico reduzido pelo escudo térmico
    const heatShieldBypass = clamp(1 - (sim.thermalShieldIntegrityPct / 100) * 0.72, 0.18, 1.0);
    const qAeroEffectiveW = aeroHeatW * heatShieldBypass;

    sim.radiativeCoolingW = qStefanW + qActiveCoolW;
    const netHeatW = qSolarW + qEngineWasteW + qReactorW + qFireW + qAeroEffectiveW - sim.radiativeCoolingW;

    // Capacidade térmica do casco externo (pele estrutural isolada da cabine)
    const thermalMassJPerK = sim.dryMassKg * 6;
    const thermalRateScale = 45;
    sim.hullTempK = clamp(sim.hullTempK + (netHeatW / thermalMassJPerK) * thermalRateScale * dt, 35, 3400);

    // Temperatura dos motores
    const targetEngineTempK =
      sim.hullTempK * 0.65 +
      160 +
      sim.throttle * 820 * (1 + (1 - engineHealthRatio) * 0.6) -
      (sim.components.radiators / 100) * 140;
    sim.engineTempK = sim.engineTempK + (targetEngineTempK - sim.engineTempK) * (1 - Math.exp(-0.9 * dt));

    // Temperatura interna (protegida pelo suporte à vida e blindagem)
    const cabinHeaterW = sim.components.lifeSupport > 20 && sim.components.reactor > 15 ? 1 : 0;
    const targetInternalK = cabinHeaterW
      ? clamp(294 + Math.max(0, sim.hullTempK - 550) * 0.16 - Math.max(0, 180 - sim.hullTempK) * 0.25, 190, 460)
      : sim.hullTempK;
    sim.internalTempK = sim.internalTempK + (targetInternalK - sim.internalTempK) * (1 - Math.exp(-0.35 * dt));

    // Degradação térmica do escudo térmico e estados térmicos
    const shieldLimitK = spec.thermalShieldLimitK * (0.35 + 0.65 * (sim.thermalShieldIntegrityPct / 100));

    if (sim.hullTempK > shieldLimitK * 0.75) {
      const ablationRate = ((sim.hullTempK - shieldLimitK * 0.75) / 280) * 6.5;
      sim.thermalShieldIntegrityPct = Math.max(0, sim.thermalShieldIntegrityPct - ablationRate * dt);
    }

    let thermalState: ThermalState = 'NORMAL';
    if (sim.hullTempK < 160) {
      thermalState = 'CONGELAMENTO';
      sim.isFrozen = true;
      sim.frostIntensity = clamp((160 - sim.hullTempK) / 80, 0.15, 1);
      addDamageFlag(sim.damageFlags, 'congelamento');
      if (sim.hullTempK < 115) {
        applyComponentDamage(sim, 'engines', 1.4 * dt);
        applyComponentDamage(sim, 'sensors', 1.2 * dt);
        applyComponentDamage(sim, 'fuelTanks', 0.8 * dt);
      }
    } else {
      sim.isFrozen = false;
      sim.frostIntensity = Math.max(0, sim.frostIntensity - dt * 0.8);

      const warnK = shieldLimitK * 0.56;
      const overheatK = shieldLimitK * 0.76;
      const critK = shieldLimitK * 0.94;
      const destroyK = shieldLimitK * 1.15;

      if (sim.hullTempK >= destroyK || sim.components.hull <= 0) {
        thermalState = 'DESTRUICAO';
        sim.components.hull = 0;
        sim.destroyed = true;
        sim.fragmented = true;
        sim.explosionFlash = 1;
        addDamageFlag(sim.damageFlags, 'explosao');
      } else if (sim.hullTempK >= critK) {
        thermalState = 'TEMPERATURA CRITICA';
        sim.fireIntensity = Math.min(1, sim.fireIntensity + 0.35 * dt);
        addDamageFlag(sim.damageFlags, 'incendio');
        const sev = (sim.hullTempK - critK) / 140 + 1.0;
        applyComponentDamage(sim, 'hull', sev * 5.2 * dt);
        applyComponentDamage(sim, 'radiators', sev * 6.0 * dt);
        applyComponentDamage(sim, 'reactor', sev * 4.5 * dt);
        applyComponentDamage(sim, 'engines', sev * 4.2 * dt);
      } else if (sim.hullTempK >= overheatK) {
        thermalState = 'SUPERAQUECIMENTO';
        const sev = (sim.hullTempK - overheatK) / 160 + 0.4;
        applyComponentDamage(sim, 'radiators', sev * 2.6 * dt);
        applyComponentDamage(sim, 'hull', sev * 1.9 * dt);
        applyComponentDamage(sim, 'sensors', sev * 1.5 * dt);
      } else if (sim.hullTempK >= warnK) {
        thermalState = 'AQUECIMENTO';
      } else {
        sim.fireIntensity = Math.max(0, sim.fireIntensity - dt * 0.2);
      }
    }
    sim.thermalState = thermalState;

    // 10) Integridade global e suporte à vida
    if (sim.components.hull < 40 || sim.components.lifeSupport < 35) {
      sim.lifeSupportPct = Math.max(0, sim.lifeSupportPct - 2.2 * dt);
    }
    sim.hullIntegrityPct = sim.components.hull;
    if (sim.hullIntegrityPct <= 0 && !sim.destroyed) {
      sim.destroyed = true;
      sim.fragmented = true;
      sim.explosionFlash = 1;
      sim.thermalState = 'DESTRUICAO';
      addDamageFlag(sim.damageFlags, 'explosao');
    }

    // 11) Telemetria Orbital (Módulo 3)
    const speedUnitsS = Math.hypot(sim.vx, sim.vy, sim.vz);
    sim.speedUnitsS = speedUnitsS;
    sim.speedMs = speedUnitsS * SCENE_TO_MS;
    sim.starDistUnits = starDistUnits;
    sim.starDistAu = starDistAu;

    const refBody = nearestBody ?? env.gravBodies[0];
    if (refBody) {
      const r = Math.max(0.5, Math.hypot(sim.x - refBody.x, sim.y - refBody.y, sim.z - refBody.z));
      const relVx = sim.vx - (refBody.vx ?? 0);
      const relVy = sim.vy - (refBody.vy ?? 0);
      const relVz = sim.vz - (refBody.vz ?? 0);
      const relSpeedUnits = Math.hypot(relVx, relVy, relVz);

      const vOrbScene = Math.sqrt(refBody.muScene / r);
      const vEscScene = Math.sqrt((2 * refBody.muScene) / r);
      const specificEnergy = 0.5 * relSpeedUnits * relSpeedUnits - refBody.muScene / r;

      const rx = sim.x - refBody.x;
      const ry = sim.y - refBody.y;
      const rz = sim.z - refBody.z;
      const radialVel = (rx * relVx + ry * relVy + rz * relVz) / r;

      // Momento angular específico h = r x v
      const hx = ry * relVz - rz * relVy;
      const hy = rz * relVx - rx * relVz;
      const hz = rx * relVy - ry * relVx;
      const hSq = hx * hx + hy * hy + hz * hz;
      const eccSq = Math.max(0, 1 + (2 * specificEnergy * hSq) / Math.max(1e-6, refBody.muScene * refBody.muScene));
      const ecc = Math.sqrt(eccSq);

      let orbStatus: OrbitalStatus = 'Espaço Profundo';
      if (r < refBody.radius * 5.8) {
        if (specificEnergy < 0) {
          if (ecc < 0.35) orbStatus = 'Órbita Estável';
          else if (radialVel < -0.6) orbStatus = 'Captura Gravitacional';
          else orbStatus = 'Órbita Instável';
        } else if (relSpeedUnits >= vEscScene && radialVel > 0.4) {
          orbStatus = 'Escape';
        } else if (radialVel < -0.4) {
          orbStatus = 'Aproximação';
        } else {
          orbStatus = 'Assistência Gravitacional';
        }
      }

      const periodHours =
        specificEnergy < -0.05
          ? (2 * Math.PI * Math.pow(-refBody.muScene / (2 * specificEnergy), 1.5)) / 45
          : 0;

      const surfaceDistUnits = Math.max(0, r - refBody.radius);
      sim.relativeSpeedUnitsS = relSpeedUnits;
      sim.relativeSpeedMs = relSpeedUnits * SCENE_TO_MS;
      sim.nearestBodyName = refBody.name;
      sim.nearestBodyDistUnits = r;
      sim.nearestPlanet = nearestPlanetBody?.planetDef ?? refBody.planetDef ?? null;
      sim.nearestPlanetDistKm = surfaceDistUnits * SCENE_UNIT_TO_KM;
      sim.localGravityG = refBody.gravityG * Math.pow(refBody.radius / Math.max(refBody.radius, r), 2);
      sim.orbitalVelocityKms = (vOrbScene * SCENE_TO_MS) / 1000;
      sim.escapeVelocityKms = (vEscScene * SCENE_TO_MS) / 1000;
      sim.orbitalPeriodHours = periodHours;
      sim.orbitalStatus = orbStatus;
      sim.eccentricityApprox = clamp(ecc, 0, 5);

      const safeAlt = surfaceDistUnits < refBody.radius * 1.4;
      const safeVel = relSpeedUnits < 14;
      sim.safeToLand = Boolean(spec.canAtmosphericLand && safeAlt && safeVel && !refBody.isGasGiant && !sim.destroyed);
      sim.landingAdvisory = refBody.isGasGiant
        ? 'Gigante Gasoso (Sem superfície sólida)'
        : !safeVel
          ? 'Desacelere para pouso seguro'
          : safeAlt
            ? 'Envelope de Pouso Nominal'
            : 'Aproxime-se do planeta para pouso';
    }
  }

  // 12) Atualiza alertas ambientais e operacionais consolidados (Módulo 10)
  const alerts: string[] = [];
  if (sim.destroyed) alerts.push('FALHA CATASTRÓFICA: NAVE DESTRUÍDA');
  if (sim.thermalState === 'SUPERAQUECIMENTO' || sim.thermalState === 'TEMPERATURA CRITICA') {
    alerts.push(`ALERTA TÉRMICO: ${sim.thermalState}`);
  } else if (sim.thermalState === 'CONGELAMENTO') {
    alerts.push('CONGELAMENTO EXTREMO: FLUIDOS & MOTORES');
  }
  if (sim.isDriftingNoFuel) alerts.push('SEM COMBUSTÍVEL: NAVE À DERIVA');
  if (sim.reentryIntensity > 0.35) alerts.push('REENTRADA ATMOSFÉRICA INTENSA');
  if (sim.planetWeather.hurricane) alerts.push('FURACÃO / VENTOS EXTREMOS PLANETÁRIOS');
  if (sim.planetWeather.corrosiveClouds) alerts.push('NUVENS CORROSIVAS ATIVAS');
  if (sim.spaceWeather.solarStormIntensity > 0.45) alerts.push('TEMPESTADE SOLAR & RADIAÇÃO');
  if (sim.collisionRisk === 'CRITICAL' || sim.collisionRisk === 'HIGH') {
    alerts.push(`RISCO DE COLISÃO (${sim.collisionRisk})`);
  }
  if (sim.components.engines < 45) alerts.push('MOTORES DANIFICADOS');
  if (sim.components.fuelTanks < 60) alerts.push('VAZAMENTO DE COMBUSTÍVEL');
  if (sim.thermalShieldIntegrityPct < 40) alerts.push('ESCUDO TÉRMICO COMPROMETIDO');
  sim.activeAlerts = alerts;
}
