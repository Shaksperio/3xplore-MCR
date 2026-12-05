/**
 * Sistema de Nave, Frota, Categorias Físicas e Árvore Tecnológica (Módulos 1, 7 e 9 + Fase 5.1).
 * Define os 3 arquétipos físicos de nave (Exploração, Pesada, Científica),
 * os 10 componentes independentes com integridade própria e os helpers de reparo/troca.
 */

import type { ResourceId } from '../expansion/contracts';

export type TechNodeId =
  | 'ship-thruster-mk1'
  | 'scanner-bio-array'
  | 'hyperdrive-core'
  | 'hazard-rebreather'
  | 'cargo-manifold'
  | 'cowila-solar-truss'
  | 'cowila-autopilot';

export interface TechNodeDefinition {
  id: TechNodeId;
  tier: 1 | 2 | 3;
  name: string;
  category: 'Nave & Propulsão' | 'Visor & Ecologia' | 'Frota & Cowila';
  description: string;
  costCredits: number;
  costNanites: number;
  costResources: Partial<Record<ResourceId, number>>;
  requires?: TechNodeId;
}

export const TECH_TREE_CATALOG: readonly TechNodeDefinition[] = [
  {
    id: 'ship-thruster-mk1',
    tier: 1,
    name: 'Propulsor de Impulso Mk-I',
    category: 'Nave & Propulsão',
    description: 'Eleva o Isp para 460s+ (mais Δv), reduz em 35% o consumo de propelente e amplia empuxo orbital.',
    costCredits: 320,
    costNanites: 40,
    costResources: { ferrite: 25, chromatic: 10 },
  },
  {
    id: 'scanner-bio-array',
    tier: 1,
    name: 'Matriz Biológica do Visor',
    category: 'Visor & Ecologia',
    description: 'Aumenta +35% nas recompensas científicas por escaneamento de flora e fauna.',
    costCredits: 280,
    costNanites: 50,
    costResources: { carbon: 20, crystal: 12 },
  },
  {
    id: 'cowila-solar-truss',
    tier: 1,
    name: 'Matriz Solar ISS & Radiadores',
    category: 'Nave & Propulsão',
    description: 'Painéis fotovoltaicos e radiadores dobram a energia orbital e elevam a dissipação térmica em +35%.',
    costCredits: 360,
    costNanites: 55,
    costResources: { ferrite: 25, crystal: 15 },
  },
  {
    id: 'hazard-rebreather',
    tier: 2,
    name: 'Blindagem & Suporte à Vida Dual',
    category: 'Visor & Ecologia',
    description: 'Amplia o Escudo de Risco Ambiental em +30 e reforça proteção contra radiação e corrosão.',
    costCredits: 480,
    costNanites: 85,
    costResources: { sodium: 25, oxygen: 25 },
    requires: 'scanner-bio-array',
  },
  {
    id: 'hyperdrive-core',
    tier: 2,
    name: 'Núcleo Hiperpropulsor MCR',
    category: 'Nave & Propulsão',
    description: 'Habilita dobras interestelares diretas e eleva +260s no Isp para missões de longo alcance (TRAPPIST-1 / 2⁶⁴).',
    costCredits: 650,
    costNanites: 110,
    costResources: { chromatic: 28, crystal: 24 },
    requires: 'ship-thruster-mk1',
  },
  {
    id: 'cargo-manifold',
    tier: 2,
    name: 'Estágio Tanque & Porão Quântico',
    category: 'Nave & Propulsão',
    description: 'Expande tanques de combustível para 140% e reforça capacidade de carga e estrutura.',
    costCredits: 540,
    costNanites: 90,
    costResources: { ferrite: 40, stone: 20 },
    requires: 'ship-thruster-mk1',
  },
  {
    id: 'cowila-autopilot',
    tier: 3,
    name: 'Protocolo Frota Autônoma Cowila',
    category: 'Frota & Cowila',
    description: 'Permite que agentes da Cowila operem expedições paralelas e gerem bônus passivo.',
    costCredits: 950,
    costNanites: 160,
    costResources: { chromatic: 40, crystal: 35 },
    requires: 'hyperdrive-core',
  },
];

export type SpacecraftClassId = 'explorer' | 'heavy' | 'scientific';

export interface SpacecraftClassSpec {
  id: SpacecraftClassId;
  label: string;
  defaultShipName: string;
  roleSummary: string;
  dryMassKg: number;
  maxFuelMassKg: number;
  cargoCapacityKg: number;
  maxThrustN: number;
  ispSeconds: number;
  turnRateRadS: number;
  inertiaKgM2: number;
  structuralResistance: number; // multiplicador de resistência estrutural
  armorRating: number; // 0..0.85 fração de atenuação de impacto
  maxShields: number;
  thermalShieldLimitK: number;
  engineThermalLimitK: number;
  radiatorCoolingW: number;
  radiationProtection: number; // 0..0.95
  sensorRangeUnits: number;
  atmosphericStability: number; // 0..1
  canAtmosphericLand: boolean;
  lifeSupportCapacity: number;
  accentHex: number;
}

export const SPACECRAFT_CLASS_CATALOG: Record<SpacecraftClassId, SpacecraftClassSpec> = {
  explorer: {
    id: 'explorer',
    label: 'Exploração',
    defaultShipName: 'Vagabundo Alfa-01',
    roleSummary: 'Rápida, leve e ágil para manobras orbitais; blindagem e proteção térmica moderadas.',
    dryMassKg: 28_000,
    maxFuelMassKg: 42_000,
    cargoCapacityKg: 14_000,
    maxThrustN: 560_000,
    ispSeconds: 360,
    turnRateRadS: 2.35,
    inertiaKgM2: 180_000,
    structuralResistance: 1.0,
    armorRating: 0.25,
    maxShields: 100,
    thermalShieldLimitK: 1380,
    engineThermalLimitK: 1650,
    radiatorCoolingW: 48_000,
    radiationProtection: 0.35,
    sensorRangeUnits: 140,
    atmosphericStability: 0.88,
    canAtmosphericLand: true,
    lifeSupportCapacity: 100,
    accentHex: 0x0284c7,
  },
  heavy: {
    id: 'heavy',
    label: 'Pesada',
    defaultShipName: 'Bastião Titã-IV',
    roleSummary: 'Blindagem reforçada, alta resistência a impactos e reentrada extrema; menor agilidade.',
    dryMassKg: 74_000,
    maxFuelMassKg: 96_000,
    cargoCapacityKg: 48_000,
    maxThrustN: 1_020_000,
    ispSeconds: 315,
    turnRateRadS: 1.35,
    inertiaKgM2: 640_000,
    structuralResistance: 2.35,
    armorRating: 0.68,
    maxShields: 210,
    thermalShieldLimitK: 1850,
    engineThermalLimitK: 1920,
    radiatorCoolingW: 64_000,
    radiationProtection: 0.55,
    sensorRangeUnits: 105,
    atmosphericStability: 0.94,
    canAtmosphericLand: true,
    lifeSupportCapacity: 140,
    accentHex: 0xd97706,
  },
  scientific: {
    id: 'scientific',
    label: 'Científica',
    defaultShipName: 'Observatório Kepler-IX',
    roleSummary: 'Sensores de longo alcance, radiadores criogênicos e proteção avançada contra radiação e clima.',
    dryMassKg: 38_000,
    maxFuelMassKg: 58_000,
    cargoCapacityKg: 22_000,
    maxThrustN: 630_000,
    ispSeconds: 440,
    turnRateRadS: 1.85,
    inertiaKgM2: 290_000,
    structuralResistance: 1.35,
    armorRating: 0.38,
    maxShields: 160,
    thermalShieldLimitK: 1560,
    engineThermalLimitK: 1760,
    radiatorCoolingW: 94_000,
    radiationProtection: 0.88,
    sensorRangeUnits: 260,
    atmosphericStability: 0.96,
    canAtmosphericLand: true,
    lifeSupportCapacity: 160,
    accentHex: 0x06b6d4,
  },
};

export interface SpacecraftComponentsHealth {
  hull: number;
  engines: number;
  reactor: number;
  shields: number;
  cockpit: number;
  sensors: number;
  radiators: number;
  fuelTanks: number;
  navigation: number;
  lifeSupport: number;
}

export type SpacecraftComponentKey = keyof SpacecraftComponentsHealth;

export type ThermalState =
  | 'NORMAL'
  | 'AQUECIMENTO'
  | 'SUPERAQUECIMENTO'
  | 'TEMPERATURA CRITICA'
  | 'CONGELAMENTO'
  | 'DESTRUICAO';

export interface SpacecraftState {
  shipName: string;
  shipClass?: SpacecraftClassId;
  tierLevel: number;
  fuel: number;
  maxFuel: number;
  hullIntegrity: number;
  shieldsPct?: number;
  lifeSupportPct?: number;
  components?: SpacecraftComponentsHealth;
  warpCharges: number;
  mode: 'landed' | 'in-flight';
  flightsCompleted: number;
  unlockedTechIds: TechNodeId[];
}

export function createFullComponentsHealth(): SpacecraftComponentsHealth {
  return {
    hull: 100,
    engines: 100,
    reactor: 100,
    shields: 100,
    cockpit: 100,
    sensors: 100,
    radiators: 100,
    fuelTanks: 100,
    navigation: 100,
    lifeSupport: 100,
  };
}

export function createInitialSpacecraftState(shipClass: SpacecraftClassId = 'explorer'): SpacecraftState {
  const spec = SPACECRAFT_CLASS_CATALOG[shipClass];
  return {
    shipName: spec.defaultShipName,
    shipClass,
    tierLevel: 1,
    fuel: 100,
    maxFuel: 100,
    hullIntegrity: 100,
    shieldsPct: 100,
    lifeSupportPct: 100,
    components: createFullComponentsHealth(),
    warpCharges: 3,
    mode: 'landed',
    flightsCompleted: 0,
    unlockedTechIds: [],
  };
}

export function normalizeSpacecraftState(raw: Partial<SpacecraftState> | undefined): SpacecraftState {
  const base = createInitialSpacecraftState(
    raw?.shipClass === 'heavy' || raw?.shipClass === 'scientific' ? raw.shipClass : 'explorer',
  );
  const fullComp = createFullComponentsHealth();
  return {
    ...base,
    ...raw,
    shipClass:
      raw?.shipClass === 'heavy' || raw?.shipClass === 'scientific' || raw?.shipClass === 'explorer'
        ? raw.shipClass
        : 'explorer',
    shieldsPct: typeof raw?.shieldsPct === 'number' ? raw.shieldsPct : 100,
    lifeSupportPct: typeof raw?.lifeSupportPct === 'number' ? raw.lifeSupportPct : 100,
    components: {
      ...fullComp,
      ...(raw?.components ?? {}),
    },
    unlockedTechIds: Array.isArray(raw?.unlockedTechIds) ? raw.unlockedTechIds : [],
  };
}

export function switchSpacecraftClass(state: SpacecraftState, nextClass: SpacecraftClassId): SpacecraftState {
  const normalized = normalizeSpacecraftState(state);
  const prevSpec = SPACECRAFT_CLASS_CATALOG[normalized.shipClass ?? 'explorer'];
  const nextSpec = SPACECRAFT_CLASS_CATALOG[nextClass];
  const usesDefaultName =
    normalized.shipName === prevSpec.defaultShipName ||
    normalized.shipName === 'Vagabundo Alfa-01' ||
    normalized.shipName === 'Bastião Titã-IV' ||
    normalized.shipName === 'Observatório Kepler-IX';
  return {
    ...normalized,
    shipClass: nextClass,
    shipName: usesDefaultName ? nextSpec.defaultShipName : normalized.shipName,
  };
}

export function repairSpacecraftState(state: SpacecraftState): SpacecraftState {
  const normalized = normalizeSpacecraftState(state);
  return {
    ...normalized,
    hullIntegrity: 100,
    shieldsPct: 100,
    lifeSupportPct: 100,
    components: createFullComponentsHealth(),
  };
}

export function getShipTierTitle(tierLevel: number): string {
  if (tierLevel >= 6) return 'Nave Capital de Frota Cowila';
  if (tierLevel >= 4) return 'Nave Exploradora Hiperespacial';
  if (tierLevel >= 2) return 'Nave Adaptada com Hiperpropulsor';
  return 'Nave Inicial de Sobrevivência (Planeta 001)';
}

export type FleetMissionKind = 'recon-64' | 'mining-belt' | 'telemetry-nasa';

export interface FleetExpedition {
  id: string;
  vesselName: string;
  targetName: string;
  kind: FleetMissionKind;
  startedAt: number;
  durationMs: number;
  rewardCredits: number;
  rewardNanites: number;
  rewardResource: ResourceId;
  rewardAmount: number;
  claimed: boolean;
}

const FLEET_VESSEL_NAMES = [
  'Fragata Cowila-Iris',
  'Sonda Autônoma Lúmen-4',
  'Cargueiro Delta-V',
  'Vanguarda Kepler-IX',
];

export function dispatchFleetExpedition(
  spacecraft: SpacecraftState,
  targetName: string,
  kind: FleetMissionKind,
  now = Date.now(),
): FleetExpedition {
  const tierBonus = 1 + (spacecraft.tierLevel - 1) * 0.25;
  const vesselName =
    FLEET_VESSEL_NAMES[(spacecraft.flightsCompleted + Math.floor(now / 1000)) % FLEET_VESSEL_NAMES.length];
  const base =
    kind === 'mining-belt'
      ? { durationMs: 14000, credits: 280, nanites: 18, resource: 'chromatic' as ResourceId, amount: 18 }
      : kind === 'telemetry-nasa'
        ? { durationMs: 12000, credits: 240, nanites: 36, resource: 'crystal' as ResourceId, amount: 14 }
        : { durationMs: 10000, credits: 320, nanites: 28, resource: 'ferrite' as ResourceId, amount: 24 };

  return {
    id: `fleet-${now}-${Math.floor(Math.random() * 999)}`,
    vesselName,
    targetName,
    kind,
    startedAt: now,
    durationMs: base.durationMs,
    rewardCredits: Math.round(base.credits * tierBonus),
    rewardNanites: Math.round(base.nanites * tierBonus),
    rewardResource: base.resource,
    rewardAmount: Math.round(base.amount * tierBonus),
    claimed: false,
  };
}
