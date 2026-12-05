/**
 * Motor de Combate Cinematográfico ATB (Active Time Battle) & Pacificação Científica (Fase 5.4).
 * Suporta encontros planetários (predadores de bioma, Sentinelas) e encontros orbitais no espaço.
 */

import type { CharacterCombatContext } from '../characters/core/characterTypes';
import type { BiomeArchetype, PlanetDefinition } from '../expansion/contracts';
import type { OrganicFormId } from '../opening/openingFlow';

export type AtbContextKind = 'planet' | 'space';

export interface AtbEnemyProfile {
  id: string;
  name: string;
  title: string;
  context: AtbContextKind;
  maxHp: number;
  attackPower: number;
  speedRate: number;
  pacifyDifficulty: number;
  rewardCredits: number;
  rewardNanites: number;
}

export interface AtbCombatState {
  enemy: AtbEnemyProfile;
  enemyHp: number;
  playerHp: number;
  playerMaxHp: number;
  playerShield: number;
  playerAtb: number; // 0..100
  enemyAtb: number; // 0..100
  pacificationProgress: number; // 0..100
  defending: boolean;
  status: 'active' | 'victory-combat' | 'victory-pacified' | 'retreated' | 'defeated';
  turnCount: number;
  combatLog: string[];
}

const PLANET_ENEMIES: Record<BiomeArchetype, Omit<AtbEnemyProfile, 'id' | 'context'>> = {
  'planet-001-frontier': {
    name: 'Sentinela Etéreo',
    title: 'Guardião de Ruínas de Planeta 001',
    maxHp: 110,
    attackPower: 14,
    speedRate: 24,
    pacifyDifficulty: 1.0,
    rewardCredits: 320,
    rewardNanites: 35,
  },
  'quarantine-metropolis': {
    name: 'Drone Autômato de Quarentena',
    title: 'Patrulha de Setor Restrito',
    maxHp: 125,
    attackPower: 16,
    speedRate: 26,
    pacifyDifficulty: 1.05,
    rewardCredits: 360,
    rewardNanites: 40,
  },
  'crystal-archipelago': {
    name: 'Golem Prismático',
    title: 'Entidade Ressonante de Quartzo',
    maxHp: 140,
    attackPower: 17,
    speedRate: 21,
    pacifyDifficulty: 0.95,
    rewardCredits: 420,
    rewardNanites: 48,
  },
  'toxic-mire': {
    name: 'Hidra de Esporos',
    title: 'Predador Anfíbio Mutagênico',
    maxHp: 135,
    attackPower: 18,
    speedRate: 25,
    pacifyDifficulty: 1.15,
    rewardCredits: 390,
    rewardNanites: 44,
  },
  'glacial-biodome': {
    name: 'Stalker Criogênico',
    title: 'Caçador de Tundra Orbital',
    maxHp: 130,
    attackPower: 16,
    speedRate: 27,
    pacifyDifficulty: 1.0,
    rewardCredits: 380,
    rewardNanites: 42,
  },
  'obsidian-forge': {
    name: 'Colosso de Basalto',
    title: 'Anomalia Termal Subterrânea',
    maxHp: 165,
    attackPower: 21,
    speedRate: 19,
    pacifyDifficulty: 1.2,
    rewardCredits: 490,
    rewardNanites: 58,
  },
  'bioluminescent-canopy': {
    name: 'Pantera Neon',
    title: 'Predador Ágil de Dossel',
    maxHp: 120,
    attackPower: 17,
    speedRate: 30,
    pacifyDifficulty: 0.9,
    rewardCredits: 350,
    rewardNanites: 45,
  },
};

export function createAtbEncounter(params: {
  context: AtbContextKind;
  planet?: PlanetDefinition;
  playerHp: number;
  playerMaxHp: number;
  playerShield: number;
}): AtbCombatState {
  const { context, planet, playerHp, playerMaxHp, playerShield } = params;
  const enemy: AtbEnemyProfile =
    context === 'space'
      ? {
          id: `space-sentinel-${Date.now()}`,
          name: 'Corsário do Vazio MCR',
          title: 'Interceptador Orbital Desalinhado',
          context: 'space',
          maxHp: 150,
          attackPower: 19,
          speedRate: 25,
          pacifyDifficulty: 1.05,
          rewardCredits: 520,
          rewardNanites: 65,
        }
      : {
          id: `planet-threat-${planet?.id ?? '001'}`,
          context: 'planet',
          ...(PLANET_ENEMIES[planet?.biome ?? 'planet-001-frontier'] ?? PLANET_ENEMIES['planet-001-frontier']),
        };

  return {
    enemy,
    enemyHp: enemy.maxHp,
    playerHp: Math.max(25, playerHp),
    playerMaxHp,
    playerShield,
    playerAtb: 65,
    enemyAtb: 22,
    pacificationProgress: 0,
    defending: false,
    status: 'active',
    turnCount: 0,
    combatLog: [
      `${enemy.name} (${enemy.title}) detectado! Barra ATB inicializada — combata ou pacifique cientificamente.`,
    ],
  };
}

export function stepAtbTimers(
  state: AtbCombatState,
  deltaSec: number,
  activeFormId: OrganicFormId,
  characterCombat?: CharacterCombatContext,
): AtbCombatState {
  if (state.status !== 'active') return state;

  const formSpeedBonus =
    activeFormId === 'feline' ? 1.32 : activeFormId === 'glider' ? 1.24 : activeFormId === 'armored' ? 0.92 : 1.08;
  const charSpeedMult = characterCombat?.speedBonus ?? 1.0;
  const playerAtb = Math.min(100, state.playerAtb + deltaSec * 36 * formSpeedBonus * charSpeedMult);
  let enemyAtb = state.enemyAtb + deltaSec * state.enemy.speedRate;

  let playerHp = state.playerHp;
  let playerShield = state.playerShield;
  let defending = state.defending;
  let status: AtbCombatState['status'] = state.status;
  const combatLog = [...state.combatLog];

  if (enemyAtb >= 100) {
    enemyAtb = 0;
    const armorMitigation = characterCombat?.defenseMitigation ?? 0;
    const rawDmg = Math.max(2, Math.round(state.enemy.attackPower * (1 - armorMitigation)));
    const mitigated = defending ? Math.max(2, Math.round(rawDmg * 0.35)) : rawDmg;
    defending = false;

    if (playerShield > 0) {
      const absorbed = Math.min(playerShield, Math.ceil(mitigated * 0.65));
      playerShield -= absorbed;
      const hullDmg = mitigated - absorbed;
      playerHp = Math.max(0, playerHp - hullDmg);
      combatLog.unshift(
        `${state.enemy.name} atacou (${absorbed} no escudo, ${hullDmg} no casco).`,
      );
    } else {
      playerHp = Math.max(0, playerHp - mitigated);
      combatLog.unshift(`${state.enemy.name} causou ${mitigated} de dano!`);
    }

    if (playerHp <= 0) {
      status = 'defeated';
      combatLog.unshift('Sistema de emergência Cowila ativado — retorno seguro à base.');
    }
  }

  return {
    ...state,
    playerHp,
    playerShield,
    playerAtb,
    enemyAtb: Math.min(100, enemyAtb),
    defending,
    status,
    combatLog: combatLog.slice(0, 6),
  };
}

export type AtbPlayerAction = 'strike' | 'defend' | 'pacify' | 'retreat';

const FORM_ATTACK_LABELS: Record<OrganicFormId, { label: string; power: number }> = {
  android: { label: 'Pulso de Plasma Androide', power: 34 },
  feline: { label: 'Investida Ágil Felina', power: 38 },
  aquatic: { label: 'Onda Criônica Aquática', power: 32 },
  glider: { label: 'Mergulho Sônico Planador', power: 36 },
  armored: { label: 'Impacto Sísmico Blindado', power: 44 },
};

export function executeAtbPlayerAction(
  state: AtbCombatState,
  action: AtbPlayerAction,
  activeFormId: OrganicFormId,
  characterCombat?: CharacterCombatContext,
): AtbCombatState {
  if (state.status !== 'active') return state;

  if (action === 'retreat') {
    return {
      ...state,
      status: 'retreated',
      turnCount: state.turnCount + 1,
      combatLog: ['Retirada tática executada com propulsores de evasão.', ...state.combatLog].slice(0, 6),
    };
  }

  if (state.playerAtb < 100) {
    return state;
  }

  const combatLog = [...state.combatLog];
  let enemyHp = state.enemyHp;
  let playerShield = state.playerShield;
  let defending = state.defending;
  let pacificationProgress = state.pacificationProgress;
  let enemyAtb = state.enemyAtb;
  let status: AtbCombatState['status'] = 'active';

  if (action === 'strike') {
    const move = FORM_ATTACK_LABELS[activeFormId] ?? FORM_ATTACK_LABELS.android;
    const totalPower = move.power + (characterCombat?.combatPowerBonus ?? 0);
    const label = characterCombat ? `${characterCombat.attackLabel}` : move.label;
    enemyHp = Math.max(0, enemyHp - totalPower);
    combatLog.unshift(`${label} causou ${totalPower} de dano em ${state.enemy.name}!`);
    if (enemyHp <= 0) {
      status = 'victory-combat';
      combatLog.unshift(`Ameaça neutralizada! +${state.enemy.rewardCredits} Cr e +${state.enemy.rewardNanites} Nanites.`);
    }
  } else if (action === 'defend') {
    defending = true;
    playerShield = Math.min(100, playerShield + 24);
    combatLog.unshift('Barreira defletora reforçada (+24 Escudo · -65% próximo dano).');
  } else if (action === 'pacify') {
    const pacifyGain = Math.round(42 / state.enemy.pacifyDifficulty);
    pacificationProgress = Math.min(100, pacificationProgress + pacifyGain);
    enemyAtb = Math.max(0, enemyAtb - 28);
    combatLog.unshift(
      `Varredura de Pacificação Científica (${pacificationProgress}% de harmonia com ${state.enemy.name}).`,
    );
    if (pacificationProgress >= 100) {
      status = 'victory-pacified';
      combatLog.unshift(
        `${state.enemy.name} pacificado! Bônus ecológico +${state.enemy.rewardCredits + 120} Cr e +${state.enemy.rewardNanites + 15} Nanites.`,
      );
    }
  }

  return {
    ...state,
    enemyHp,
    playerShield,
    playerAtb: 0,
    enemyAtb,
    pacificationProgress,
    defending,
    status,
    turnCount: state.turnCount + 1,
    combatLog: combatLog.slice(0, 6),
  };
}
