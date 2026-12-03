/**
 * Motor Cosmológico MCR (Modelo Cosmológico Repulsivo — Ficção Cosmológica do Jogo).
 *
 * Regras do Plano Mestre:
 * - Geração ternária de universos-filhos ocorre SOMENTE em evento cosmológico Super Blast.
 * - Nenhuma equação física real não validada é inventada; conceitos MCR (Alfa-Axioma Cowila,
 *   Meta-Axioma M', Beta-Axioma B', Gravidade Dual, Bounce/Reciclagem, Super Blast e
 *   Axioma Oculto / Vazio Eterno) operam como eventos jogáveis e genealogia determinística.
 */

import {
  createCosmicGenerationDescriptor,
  createCosmicIdentity,
  formatCompactCosmicCode,
  type CosmicIdentity,
} from './cosmologyIdentity';
import { ProceduralRandom } from './proceduralRandom';
import type { AstronomicalDataProvenance, ResourceId } from '../expansion/contracts';
import { mcrCosmologyProvenance } from '../space/astronomyProvenance';

export type McrCausalPhase =
  | 'axioma-alfa-vigilancia'
  | 'expansao-repulsiva'
  | 'tensao-vazio-eterno'
  | 'gravidade-dual-ativa'
  | 'transicao-bounce'
  | 'super-blast-ternario'
  | 'vestigios-ciclo-anterior';

export type TernaryBranchPolarization = 'alfa-lumen' | 'meta-equilibrio' | 'beta-sombra';

export interface UniverseGenealogyNode {
  dataProvenance: AstronomicalDataProvenance;
  universeId: string;
  compactCode: string;
  identity: CosmicIdentity;
  seed128: string;
  name: string;
  generationDepth: number;
  parentUniverseId: string | null;
  branchPolarization: TernaryBranchPolarization;
  cycleNumber: number;
  repulsiveBias: number;
  echoVestigeNote: string;
  createdAt: number;
}

export interface McrCosmologyState {
  activeUniverseId: string;
  cycleCount: number;
  causalPhase: McrCausalPhase;
  dualGravityMode: 'padrao' | 'dual-repulsivo';
  eternalVoidPressure: number; // 0..100
  cowilaShieldIntegrity: number; // 0..100
  universes: Record<string, UniverseGenealogyNode>;
  universeOrder: string[];
  cosmicLog: Array<{ cycle: number; phase: McrCausalPhase; summary: string }>;
}

const BRANCH_LABELS: Record<
  TernaryBranchPolarization,
  { suffix: string; namePrefix: string; note: string; bias: number }
> = {
  'alfa-lumen': {
    suffix: 'alfa',
    namePrefix: 'Núcleo Alfa',
    note: 'Ramo expansivo sob supervisão direta do Axioma Alfa (Cowila); maior densidade cromática.',
    bias: 1.18,
  },
  'meta-equilibrio': {
    suffix: 'meta',
    namePrefix: 'Ramo Meta-M′',
    note: 'Ramo harmônico calibrado pelo Meta-Axioma M′; tempestades moderadas e alta coesão social.',
    bias: 1.0,
  },
  'beta-sombra': {
    suffix: 'beta',
    namePrefix: 'Fronteira B′',
    note: 'Ramo periférico próximo ao Vazio Eterno; cristais exóticos raros e pressão de borda.',
    bias: 0.84,
  },
};

export const MCR_CAUSAL_PHASE_LABELS: Record<McrCausalPhase, string> = {
  'axioma-alfa-vigilancia': '1 · Axioma Alfa (Cowila)',
  'expansao-repulsiva': '2 · Expansão Repulsiva MCR',
  'tensao-vazio-eterno': '3 · Pressão do Vazio Eterno',
  'gravidade-dual-ativa': '4 · Protótipo de Gravidade Dual',
  'transicao-bounce': '5 · Transição Bounce & Reciclagem',
  'super-blast-ternario': '6 · Super Blast Ternário',
  'vestigios-ciclo-anterior': '7 · Vestígios de Ciclo Anterior',
};

export function createInitialMcrState(): McrCosmologyState {
  const rootSlot = 'alfa-001';
  const identity = createCosmicIdentity('universe', rootSlot);
  const descriptor = createCosmicGenerationDescriptor(identity, 'v1');
  const rootId = identity.id;

  const rootNode: UniverseGenealogyNode = {
    dataProvenance: mcrCosmologyProvenance(),
    universeId: rootId,
    compactCode: formatCompactCosmicCode({ universeIndex: 1 }),
    identity,
    seed128: descriptor.seed,
    name: 'Universo Alfa-001 (Origem)',
    generationDepth: 0,
    parentUniverseId: null,
    branchPolarization: 'alfa-lumen',
    cycleNumber: 1,
    repulsiveBias: 1.0,
    echoVestigeNote: 'Universo primário do Mundo Virtual onde a nave de Tomas pousa no Planeta 001.',
    createdAt: 1,
  };

  return {
    activeUniverseId: rootId,
    cycleCount: 1,
    causalPhase: 'axioma-alfa-vigilancia',
    dualGravityMode: 'padrao',
    eternalVoidPressure: 14,
    cowilaShieldIntegrity: 96,
    universes: { [rootId]: rootNode },
    universeOrder: [rootId],
    cosmicLog: [
      {
        cycle: 1,
        phase: 'axioma-alfa-vigilancia',
        summary: 'Cowila (Axioma Alfa) estabilizou o Universo Alfa-001 e calibrou sensores do Vazio Eterno.',
      },
    ],
  };
}

export function toggleDualGravityPrototype(state: McrCosmologyState): McrCosmologyState {
  const nextMode = state.dualGravityMode === 'padrao' ? 'dual-repulsivo' : 'padrao';
  const nextPhase: McrCausalPhase =
    nextMode === 'dual-repulsivo' ? 'gravidade-dual-ativa' : 'expansao-repulsiva';
  return {
    ...state,
    dualGravityMode: nextMode,
    causalPhase: nextPhase,
    cosmicLog: [
      {
        cycle: state.cycleCount,
        phase: nextPhase,
        summary:
          nextMode === 'dual-repulsivo'
            ? 'Protótipo de Gravidade Dual ativado: redução de custo de propulsão e salto em 22%.'
            : 'Gravidade padrão restaurada pelo estabilizador da nave.',
      },
      ...state.cosmicLog.slice(0, 14),
    ],
  };
}

export function reinforceCowilaEternalVoidShield(state: McrCosmologyState): McrCosmologyState {
  const nextShield = Math.min(100, state.cowilaShieldIntegrity + 22);
  const nextPressure = Math.max(4, state.eternalVoidPressure - 18);
  return {
    ...state,
    cowilaShieldIntegrity: nextShield,
    eternalVoidPressure: nextPressure,
    cosmicLog: [
      {
        cycle: state.cycleCount,
        phase: 'axioma-alfa-vigilancia',
        summary: `Guardiões da Cowila reforçaram a barreira contra o Vazio Eterno (Integridade ${nextShield}%).`,
      },
      ...state.cosmicLog.slice(0, 14),
    ],
  };
}

/**
 * Evento de Bounce & Transmutação: recicla matéria comum em energia/cromático e registra ciclo.
 */
export function triggerMcrBounce(
  state: McrCosmologyState,
  sourceResource: ResourceId,
  sourceAmount: number,
): {
  nextState: McrCosmologyState;
  yieldedResource: ResourceId;
  yieldedAmount: number;
  vestigeSummary: string;
} {
  const safeAmt = Math.max(10, Math.floor(sourceAmount));
  const yieldedAmount = Math.max(4, Math.floor(safeAmt * 0.45));
  const yieldedResource: ResourceId = sourceResource === 'chromatic' ? 'crystal' : 'chromatic';
  const nextCycle = state.cycleCount + 1;
  const nextPressure = Math.min(92, state.eternalVoidPressure + 11);
  const nextShield = Math.max(25, state.cowilaShieldIntegrity - (nextPressure > 65 ? 8 : 2));
  const vestigeSummary = `Ciclo #${nextCycle}: Bounce transmutou ${safeAmt} ${sourceResource} em +${yieldedAmount} ${yieldedResource}.`;

  return {
    yieldedResource,
    yieldedAmount,
    vestigeSummary,
    nextState: {
      ...state,
      cycleCount: nextCycle,
      causalPhase: 'transicao-bounce',
      eternalVoidPressure: nextPressure,
      cowilaShieldIntegrity: nextShield,
      cosmicLog: [
        { cycle: nextCycle, phase: 'transicao-bounce', summary: vestigeSummary },
        ...state.cosmicLog.slice(0, 14),
      ],
    },
  };
}

/**
 * Super Blast MCR: ÚNICO evento que realiza geração ternária de 3 universos-filhos.
 */
export function triggerMcrSuperBlast(state: McrCosmologyState): {
  nextState: McrCosmologyState;
  children: UniverseGenealogyNode[];
} {
  const parent = state.universes[state.activeUniverseId];
  const baseIdx = state.universeOrder.length;
  const branches: TernaryBranchPolarization[] = ['alfa-lumen', 'meta-equilibrio', 'beta-sombra'];
  const nextCycle = state.cycleCount + 1;
  const rng = new ProceduralRandom(parent.seed128).fork(`superblast-cycle-${nextCycle}`);

  const children: UniverseGenealogyNode[] = branches.map((pol, offset) => {
    const spec = BRANCH_LABELS[pol];
    const uNumber = baseIdx + offset + 1;
    const slot = `u-${String(uNumber).padStart(3, '0')}-${spec.suffix}-c${nextCycle}`;
    const identity = createCosmicIdentity('universe', slot);
    const desc = createCosmicGenerationDescriptor(identity, 'v1');
    const drift = rng.nextInt(10, 99);

    return {
      dataProvenance: mcrCosmologyProvenance(),
      universeId: identity.id,
      compactCode: formatCompactCosmicCode({ universeIndex: uNumber }),
      identity,
      seed128: desc.seed,
      name: `${spec.namePrefix}-${drift} (C${nextCycle})`,
      generationDepth: parent.generationDepth + 1,
      parentUniverseId: parent.universeId,
      branchPolarization: pol,
      cycleNumber: nextCycle,
      repulsiveBias: spec.bias,
      echoVestigeNote: `${spec.note} Vestígio herdado de ${parent.name}.`,
      createdAt: Date.now() + offset,
    };
  });

  const nextUniverses = { ...state.universes };
  const nextOrder = [...state.universeOrder];
  for (const child of children) {
    nextUniverses[child.universeId] = child;
    nextOrder.push(child.universeId);
  }

  return {
    children,
    nextState: {
      ...state,
      cycleCount: nextCycle,
      causalPhase: 'super-blast-ternario',
      eternalVoidPressure: Math.max(18, state.eternalVoidPressure - 15),
      universes: nextUniverses,
      universeOrder: nextOrder,
      cosmicLog: [
        {
          cycle: nextCycle,
          phase: 'super-blast-ternario',
          summary: `Super Blast em ${parent.name} gerou 3 universos-filhos (${children.map((c) => c.compactCode).join(', ')}).`,
        },
        ...state.cosmicLog.slice(0, 14),
      ],
    },
  };
}
