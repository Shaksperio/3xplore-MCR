/**
 * Sistema de Nave, Frota e Árvore Tecnológica (Fase 5.1 do Plano Mestre).
 * Evolui a nave inicial de Tomas de pouso único até exploração interestelar com
 * combustível, energia de escudo, módulos de dobra e pesquisa tecnológica.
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
    description: 'Eleva o Isp de 345s para 460s (mais Δv), reduz em 35% o consumo de propelente e acelera o voo orbital.',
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
    name: 'Matriz Solar ISS & Antena DSN',
    category: 'Nave & Propulsão',
    description: 'Painéis fotovoltaicos estilo Gateway/ISS dobram a energia orbital (4.600 W base) e estabilizam telemetria Deep Space.',
    costCredits: 360,
    costNanites: 55,
    costResources: { ferrite: 25, crystal: 15 },
  },
  {
    id: 'hazard-rebreather',
    tier: 2,
    name: 'Modulagem Climática Dual',
    category: 'Visor & Ecologia',
    description: 'Amplia o Escudo de Risco Ambiental em +30 pontos e estabiliza oxigênio em mundos hostis.',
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
    description: 'Expande tanques de combustível para 140% (+28t de propelente) e dobra rendimento da Multi-Tool.',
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

export interface SpacecraftState {
  shipName: string;
  tierLevel: number;
  fuel: number;
  maxFuel: number;
  hullIntegrity: number;
  warpCharges: number;
  mode: 'landed' | 'in-flight';
  flightsCompleted: number;
  unlockedTechIds: TechNodeId[];
}

export function createInitialSpacecraftState(): SpacecraftState {
  return {
    shipName: 'Vagabundo Alfa-01',
    tierLevel: 1,
    fuel: 100,
    maxFuel: 100,
    hullIntegrity: 100,
    warpCharges: 3,
    mode: 'landed',
    flightsCompleted: 0,
    unlockedTechIds: [],
  };
}

export function getShipTierTitle(tierLevel: number): string {
  if (tierLevel >= 6) return 'Nave Capital de Frota Cowila';
  if (tierLevel >= 4) return 'Nave Exploradora Hiperespacial';
  if (tierLevel >= 2) return 'Nave Adaptada com Hiperpropulsor';
  return 'Nave Inicial de Sobrevivência (Planeta 001)';
}
