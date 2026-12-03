/**
 * Fluxo determinístico da primeira chegada de Tomas ao Planeta 001 (Mundo Virtual),
 * sistema de Formas Orgânicas adaptativas e Marcos A–J do Plano Mestre.
 *
 * Alinhado às PRs #98, #99, #104 e #108:
 * - Tomas chega do espaço em sua nave inicial no Planeta 001 (inicialmente inabitável).
 * - Cowila (IA da nave / Axioma Alfa) inicia o protocolo de exploração.
 * - Tomas começa como explorador híbrido androide.
 * - O mapeamento de organismos nativos desbloqueia formas orgânicas funcionais
 *   sem copiar consciência, memória ou identidade do organismo mapeado.
 */

export type OpeningPhase =
  | 'awaiting_landing'
  | 'awaiting_protocol'
  | 'awaiting_ship_exit'
  | 'awaiting_first_contact'
  | 'mapping_ready'
  | 'combat_in_progress'
  | 'form_unlock_ready'
  | 'exploration_ready'
  | 'exploration_started';

export interface OpeningProgress {
  phase: OpeningPhase;
  landingSiteId: string | null;
  nativeOrganismId: string | null;
  combatId: string | null;
  scanId: string | null;
  unlockedFormId: string | null;
  combatOutcome: 'won' | 'lost' | null;
  /** A forma de Tomas não recebe consciência, memória ou identidade do nativo. */
  preservesNativeIdentity: true;
  eventIds: string[];
}

export type OpeningEvent =
  | { type: 'ship_landed'; eventId: string; landingSiteId: string }
  | { type: 'exploration_protocol_started'; eventId: string }
  | { type: 'ship_exited'; eventId: string }
  | { type: 'organism_observed'; eventId: string; organismId: string }
  | { type: 'combat_started'; eventId: string; combatId: string }
  | { type: 'combat_won'; eventId: string; combatId: string }
  | { type: 'combat_lost'; eventId: string; combatId: string }
  | { type: 'mapping_completed'; eventId: string; scanId: string; organismId: string }
  | { type: 'form_unlocked'; eventId: string; formId: string }
  | { type: 'exploration_started'; eventId: string; landingSiteId: string };

export interface OpeningTransition {
  accepted: boolean;
  duplicate: boolean;
  reason?: string;
  progress: OpeningProgress;
}

export type OrganicFormId = 'android' | 'feline' | 'aquatic' | 'glider' | 'armored';

export interface OrganicFormDefinition {
  id: OrganicFormId;
  name: string;
  originSpecies: string;
  unlockRequirement: string;
  speedMultiplier: number;
  jetpackMultiplier: number;
  hazardResistance: number; // 0..0.75 reduction
  notes: string;
}

export const ORGANIC_FORMS_CATALOG: readonly OrganicFormDefinition[] = [
  {
    id: 'android',
    name: 'Androide Híbrido (Origem)',
    originSpecies: 'Chassi Sintético da Nave Alfa',
    unlockRequirement: 'Disponível desde a chegada à superfície do Planeta 001.',
    speedMultiplier: 1.0,
    jetpackMultiplier: 1.0,
    hazardResistance: 0.25,
    notes: 'Identidade original de Tomas; integra sensores de bordo e diagnóstico da Cowila.',
  },
  {
    id: 'feline',
    name: 'Forma Felina Adaptativa',
    originSpecies: 'Felis Vagabundus (Planeta 001)',
    unlockRequirement: 'Mapear o primeiro organismo felino nativo no Planeta 001.',
    speedMultiplier: 1.32,
    jetpackMultiplier: 1.12,
    hazardResistance: 0.2,
    notes: 'Agilidade elevada, corrida veloz e aproximação discreta aos habitats nativos.',
  },
  {
    id: 'aquatic',
    name: 'Forma Anfíbia Nautilus',
    originSpecies: 'Nautilus Lumina (Arquipélago de Cristal)',
    unlockRequirement: 'Catalogar fauna ou flora em bioma oceânico/cristalino.',
    speedMultiplier: 1.15,
    jetpackMultiplier: 1.25,
    hazardResistance: 0.4,
    notes: 'Propulsão estabilizada em ambientes úmidos e menor desgaste de oxigênio.',
  },
  {
    id: 'glider',
    name: 'Forma Planadora Éter',
    originSpecies: 'Velo-Aether (Selva Bioluminescente)',
    unlockRequirement: 'Catalogar 5 organismos distintos no Catálogo Científico.',
    speedMultiplier: 1.18,
    jetpackMultiplier: 1.55,
    hazardResistance: 0.22,
    notes: 'Aletas laminares estendem a sustentação do Jetpack em falésias e crateras.',
  },
  {
    id: 'armored',
    name: 'Forma Blindada Basalto',
    originSpecies: 'Pyro-Carapace (Mundial Vulcânico/Tóxico)',
    unlockRequirement: 'Catalogar organismo ou mineral em planeta tóxico, glacial ou vulcânico.',
    speedMultiplier: 0.94,
    jetpackMultiplier: 0.95,
    hazardResistance: 0.65,
    notes: 'Carapaça mineral refratária que reduz severamente dano ácido, térmico e radioativo.',
  },
];

export function getOrganicFormDef(id: OrganicFormId): OrganicFormDefinition {
  return ORGANIC_FORMS_CATALOG.find((f) => f.id === id) ?? ORGANIC_FORMS_CATALOG[0];
}

export interface ProductMilestone {
  code: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
  title: string;
  summary: string;
  completed: boolean;
}

const cleanId = (value: string): string => value.trim();

export function createOpeningProgress(alreadyLanded = true): OpeningProgress {
  if (!alreadyLanded) {
    return {
      phase: 'awaiting_landing',
      landingSiteId: null,
      nativeOrganismId: null,
      combatId: null,
      scanId: null,
      unlockedFormId: null,
      combatOutcome: null,
      preservesNativeIdentity: true,
      eventIds: [],
    };
  }
  // Nave já pousou no Planeta 001; Cowila aguarda protocolo e saída da nave
  return {
    phase: 'awaiting_ship_exit',
    landingSiteId: 'planet-001:cratera-alfa',
    nativeOrganismId: null,
    combatId: null,
    scanId: null,
    unlockedFormId: null,
    combatOutcome: null,
    preservesNativeIdentity: true,
    eventIds: ['init:landed', 'init:protocol'],
  };
}

function reject(progress: OpeningProgress, reason: string): OpeningTransition {
  return { accepted: false, duplicate: false, reason, progress };
}

export function applyOpeningEvent(
  current: OpeningProgress,
  event: OpeningEvent,
): OpeningTransition {
  const eventId = cleanId(event.eventId);
  if (!eventId) return reject(current, 'O evento precisa de um ID estável.');
  if (current.eventIds.includes(eventId)) {
    return { accepted: true, duplicate: true, progress: current };
  }

  const next: OpeningProgress = { ...current, eventIds: [...current.eventIds, eventId] };
  const id = (value: string): string | null => cleanId(value) || null;

  switch (event.type) {
    case 'ship_landed': {
      const landingSiteId = id(event.landingSiteId);
      if (current.phase !== 'awaiting_landing') return reject(current, 'A nave já registrou o pouso.');
      if (!landingSiteId) return reject(current, 'O local de pouso precisa de um ID.');
      next.phase = 'awaiting_protocol';
      next.landingSiteId = landingSiteId;
      break;
    }
    case 'exploration_protocol_started':
      if (current.phase !== 'awaiting_protocol') return reject(current, 'O protocolo exige o pouso confirmado.');
      next.phase = 'awaiting_ship_exit';
      break;
    case 'ship_exited':
      if (current.phase !== 'awaiting_ship_exit') return reject(current, 'Tomas só pode sair após o protocolo da Cowila.');
      next.phase = 'awaiting_first_contact';
      break;
    case 'organism_observed': {
      const organismId = id(event.organismId);
      if (current.phase !== 'awaiting_first_contact') return reject(current, 'O primeiro contato exige que Tomas saia da nave.');
      if (!organismId) return reject(current, 'O organismo precisa de um ID.');
      next.phase = 'mapping_ready';
      next.nativeOrganismId = organismId;
      break;
    }
    case 'combat_started': {
      const combatId = id(event.combatId);
      if (current.phase !== 'mapping_ready') return reject(current, 'O combate opcional exige um organismo observado.');
      if (!combatId) return reject(current, 'O combate precisa de um ID.');
      next.phase = 'combat_in_progress';
      next.combatId = combatId;
      next.combatOutcome = null;
      break;
    }
    case 'combat_won':
    case 'combat_lost': {
      if (current.phase !== 'combat_in_progress' || event.combatId !== current.combatId) {
        return reject(current, 'O resultado precisa corresponder ao combate em andamento.');
      }
      next.combatOutcome = event.type === 'combat_won' ? 'won' : 'lost';
      next.phase = 'mapping_ready';
      break;
    }
    case 'mapping_completed': {
      const scanId = id(event.scanId);
      if (current.phase !== 'mapping_ready') return reject(current, 'O mapeamento exige o primeiro contato.');
      if (!scanId || event.organismId !== current.nativeOrganismId) {
        return reject(current, 'O mapeamento precisa identificar o organismo encontrado.');
      }
      next.phase = 'form_unlock_ready';
      next.scanId = scanId;
      break;
    }
    case 'form_unlocked': {
      const formId = id(event.formId);
      if (current.phase !== 'form_unlock_ready' || !current.scanId) {
        return reject(current, 'A forma só pode ser desbloqueada após concluir o mapeamento.');
      }
      if (!formId) return reject(current, 'A forma desbloqueada precisa de um ID.');
      next.phase = 'exploration_ready';
      next.unlockedFormId = formId;
      break;
    }
    case 'exploration_started':
      if (current.phase !== 'exploration_ready' || !current.unlockedFormId) {
        return reject(current, 'A exploração livre começa após o desbloqueio da forma.');
      }
      next.phase = 'exploration_started';
      break;
  }

  return { accepted: true, duplicate: false, progress: next };
}

export function getOpeningStepPrompt(progress: OpeningProgress): string {
  switch (progress.phase) {
    case 'awaiting_landing':
      return 'Nave em aproximação orbital do Planeta 001. Inicie o pouso.';
    case 'awaiting_protocol':
      return 'Pouso confirmado. Ative o protocolo inicial com Cowila.';
    case 'awaiting_ship_exit':
      return 'Você chegou na Nave Alfa no Planeta 001 como Androide Híbrido. Dê seus primeiros passos (WASD) ou clique em Sair da Nave para explorar.';
    case 'awaiting_first_contact':
      return 'Cowila detectou o primeiro organismo nativo próximo à cratera! Aproxime-se e clique para escanear com o Visor (V).';
    case 'mapping_ready':
    case 'combat_in_progress':
      return 'Organismo observado! Complete o mapeamento biológico com o scanner.';
    case 'form_unlock_ready':
      return 'Mapeamento biológico pronto: desbloqueie sua Forma Felina Adaptativa sem alterar a consciência do nativo.';
    case 'exploration_ready':
    case 'exploration_started':
      return 'Ciclo inicial concluído! Construa abrigo/base, evolua a nave e explore sistemas estelares.';
  }
}

export function evaluateMilestones(input: {
  opening: OpeningProgress;
  discoveriesCount: number;
  hasFlownSpacecraft: boolean;
  visitedPlanetsCount: number;
  visitedSystemsCount: number;
  totalPlacements: number;
  publishedDiscoveriesCount: number;
  activeProjectsOrWorkers: number;
  mcrCycleCount: number;
  universeCount: number;
}): ProductMilestone[] {
  const {
    opening,
    discoveriesCount,
    hasFlownSpacecraft,
    visitedPlanetsCount,
    visitedSystemsCount,
    totalPlacements,
    publishedDiscoveriesCount,
    activeProjectsOrWorkers,
    mcrCycleCount,
    universeCount,
  } = input;

  const cycleDone = opening.phase === 'exploration_ready' || opening.phase === 'exploration_started';

  return [
    {
      code: 'A',
      title: 'Primeiro Pouso (Planeta 001)',
      summary: 'Chegar na nave, sair como Androide Híbrido e mapear o 1º organismo.',
      completed: cycleDone,
    },
    {
      code: 'B',
      title: 'Primeiro Planeta Completo',
      summary: 'Catalogar pelo menos 3 descobertas (fauna, flora, mineral) com o Visor.',
      completed: discoveriesCount >= 3,
    },
    {
      code: 'C',
      title: 'Primeira Nave Funcional',
      summary: 'Decolar da superfície, pilotar em voo espacial 3D e pousar.',
      completed: hasFlownSpacecraft,
    },
    {
      code: 'D',
      title: 'Segundo Mundo',
      summary: 'Viajar para outro planeta/lua com bioma e seed próprios.',
      completed: visitedPlanetsCount >= 2,
    },
    {
      code: 'E',
      title: 'Primeiro Sistema Estelar',
      summary: 'Navegar entre múltiplos planetas e sistemas no Mapa Galáctico.',
      completed: visitedSystemsCount >= 2,
    },
    {
      code: 'F',
      title: 'Primeira Colônia',
      summary: 'Implantar base sustentável com 4+ módulos aprovados pela Cowila.',
      completed: totalPlacements >= 4,
    },
    {
      code: 'G',
      title: 'Galáxia Explorável',
      summary: 'Registrar descobertas e publicar ao menos 1 registro científico voluntário.',
      completed: publishedDiscoveriesCount >= 1 && visitedPlanetsCount >= 3,
    },
    {
      code: 'H',
      title: 'Civilizações Autônomas',
      summary: 'Operar projetos da Sociedade Cowila com especialistas em atividade.',
      completed: activeProjectsOrWorkers >= 1,
    },
    {
      code: 'I',
      title: 'Multiverso MCR',
      summary: 'Executar Bounce ou Super Blast gerando genealogia ternária de universos.',
      completed: mcrCycleCount >= 2 || universeCount >= 4,
    },
    {
      code: 'J',
      title: 'Ecossistema Completo',
      summary: 'Unir exploração, naves, sociedades, formas orgânicas e persistência.',
      completed:
        cycleDone &&
        hasFlownSpacecraft &&
        visitedSystemsCount >= 2 &&
        totalPlacements >= 4 &&
        universeCount >= 4,
    },
  ];
}
