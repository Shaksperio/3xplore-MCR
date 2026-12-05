/**
 * Arquitetura Central de Personagens Humanos Realistas (AAA Character System).
 * Unifica Personagens Prontos e Criador Personalizado em uma única estrutura
 * compatível com física, sobrevivência, inventário, combate e salvamento.
 */

import type { ResourceId } from '../../expansion/contracts';
import type { OrganicFormId } from '../../opening/openingFlow';

export type CharacterClassId =
  | 'warrior'
  | 'explorer'
  | 'scientist'
  | 'mercenary'
  | 'engineer'
  | 'pilot'
  | 'planetary-scout'
  | 'survivalist';

export type ArtStylePreset =
  | 'realismo-cinematografico'
  | 'ficcao-cientifica'
  | 'fantasia-medieval'
  | 'hibrido-fantasia-scifi';

export type GenderPresentation = 'masculino' | 'feminino';

export type HairStyleId =
  | 'curto-tatico'
  | 'longo-vento'
  | 'ondulado-medio'
  | 'cacheado-natural'
  | 'tranca-guerreira'
  | 'coque-cientista'
  | 'undercut-scifi'
  | 'raspado-militar';

export type BeardStyleId = 'nenhuma' | 'barba-cerrada' | 'barba-completa' | 'cavanhaque' | 'bigode-tatico';

export type FaceShapeId = 'oval' | 'angular' | 'quadrado' | 'coracao';

export type BodyBuildId = 'esguio' | 'atletico' | 'robusto';

export type OutfitId =
  | 'weathered-plate'
  | 'frontier-explorer'
  | 'bio-scientist'
  | 'mercenary-exo'
  | 'engineer-rig'
  | 'pilot-flightsuit'
  | 'orbital-scout'
  | 'crimson-mantle';

export type EnvironmentalSuitId =
  | 'standard-hybrid'
  | 'thermal-cryo'
  | 'heat-shield-magma'
  | 'vacuum-exo'
  | 'bio-hazmat';

export type HelmetId = 'none' | 'open-visor' | 'eva-sealed' | 'tactical-hood' | 'knight-sallet';

export type GlovesId = 'leather-bracers' | 'tactical-gauntlets' | 'eva-gloves';

export type BootsId = 'mud-greaves' | 'mag-boots' | 'ranger-boots';

export type AccessoryId = 'none' | 'fur-mantle' | 'exo-jetpack' | 'scanner-rig' | 'flight-wings';

export type WeaponToolId = 'multi-tool' | 'plasma-carbine' | 'tempered-blade' | 'arc-lance';

export interface FaceCustomization {
  shape: FaceShapeId;
  foreheadHeight: number; // -1..1
  jawWidth: number; // -1..1
  chinLength: number; // -1..1
  cheekboneProminence: number; // -1..1
  noseWidth: number; // -1..1
  noseBridge: number; // -1..1
  mouthWidth: number; // -1..1
  browTilt: number; // -1..1
  eyeSize: number; // 0.85..1.18
  apparentAge: number; // 20..65
}

export interface SkinCustomization {
  toneHex: string;
  freckles: number; // 0..1
  scars: number; // 0..1
  weathering: number; // 0..1
  facialMark: 'nenhuma' | 'cicatriz-sobrancelha' | 'pintura-tatica' | 'implante-neural';
}

export interface EyeCustomization {
  colorHex: string;
  shape: 'amendoado' | 'profundo' | 'firme' | 'expressivo';
  size: number; // 0.85..1.15
  irisIntensity: number; // 0.5..1.4
}

export interface HairCustomization {
  style: HairStyleId;
  colorHex: string;
  beardStyle: BeardStyleId;
  density: number; // 0.6..1.2
}

export interface BodyCustomization {
  build: BodyBuildId;
  heightMeters: number; // 1.62..1.96
  shoulderScale: number; // 0.88..1.18
  torsoScale: number; // 0.88..1.16
  limbScale: number; // 0.90..1.12
}

export interface CharacterAppearance {
  gender: GenderPresentation;
  face: FaceCustomization;
  skin: SkinCustomization;
  eyes: EyeCustomization;
  hair: HairCustomization;
  body: BodyCustomization;
}

export interface CharacterEquipment {
  outfitId: OutfitId;
  suitEnvId: EnvironmentalSuitId;
  helmetId: HelmetId;
  glovesId: GlovesId;
  bootsId: BootsId;
  accessoryId: AccessoryId;
  weaponToolId: WeaponToolId;
  armorTintHex: string;
  clothTintHex: string;
  accentHex: string;
  visorClosed: boolean;
}

export interface CharacterAttributes {
  vitality: number; // 1..10
  strength: number; // 1..10
  agility: number; // 1..10
  science: number; // 1..10
  engineering: number; // 1..10
  piloting: number; // 1..10
}

export interface CharacterClassDefinition {
  id: CharacterClassId;
  name: string;
  subtitle: string;
  description: string;
  startingAbilities: string[];
  attributes: CharacterAttributes;
  combatPowerBonus: number;
  defenseMitigation: number; // 0..0.4
  moveSpeedBonus: number; // 0.92..1.22
  jetpackBonus: number; // 0.95..1.25
  scanRewardBonus: number; // 1.0..1.45
  buildDiscountPct: number; // 0..0.3
  shipControlBonus: number; // 1.0..1.35
  environmentalBonus: number; // 0..0.25
}

export interface EnvironmentalSuitDefinition {
  id: EnvironmentalSuitId;
  name: string;
  tierLabel: string;
  description: string;
  protection: {
    heat: number; // 0..0.95
    cold: number; // 0..0.95
    vacuum: number; // 0..0.95
    radiation: number; // 0..0.95
    toxic: number; // 0..0.95
  };
  unlockRequirement?: string;
}

export interface CharacterProfile {
  id: string;
  sourceKind: 'preset' | 'custom';
  presetOriginId?: string;
  name: string;
  origin: string;
  biography: string;
  classId: CharacterClassId;
  appearance: CharacterAppearance;
  equipment: CharacterEquipment;
  attributes: CharacterAttributes;
  unlockedAbilities: string[];
  saveSlotVersion: number;
  createdAt: number;
  updatedAt: number;
  /** Opcional: URL/DataURI de modelo GLTF/GLB humano importado pelo jogador. */
  customGltfUrl?: string;
}

export interface PresetCharacterEntry {
  id: string;
  unlockRequirement?: string;
  profile: CharacterProfile;
}

export interface CharacterCombatContext {
  classId: CharacterClassId;
  combatPowerBonus: number;
  defenseMitigation: number;
  attackLabel: string;
  speedBonus: number;
}

export interface CharacterGameplayBonuses {
  combatPowerBonus: number;
  defenseMitigation: number;
  moveSpeedMultiplier: number;
  jetpackMultiplier: number;
  scanRewardMultiplier: number;
  buildDiscountPct: number;
  shipFuelEfficiencyMultiplier: number;
  shipControlMultiplier: number;
  exoFormCompatible: OrganicFormId;
}

export const CHARACTER_CLASSES: Record<CharacterClassId, CharacterClassDefinition> = {
  warrior: {
    id: 'warrior',
    name: 'Guerreiro',
    subtitle: 'Vanguarda Blindada',
    description:
      'Especialista em combate corpo a corpo, armaduras de placas desgastadas e resistência física contra predadores e Sentinelas.',
    startingAbilities: ['Golpe Sideral Pesado', 'Postura de Aegis (+Defesa)', 'Marcha em Alta Gravidade'],
    attributes: { vitality: 9, strength: 9, agility: 6, science: 4, engineering: 5, piloting: 5 },
    combatPowerBonus: 14,
    defenseMitigation: 0.24,
    moveSpeedBonus: 0.98,
    jetpackBonus: 1.0,
    scanRewardBonus: 1.0,
    buildDiscountPct: 0.05,
    shipControlBonus: 1.0,
    environmentalBonus: 0.1,
  },
  explorer: {
    id: 'explorer',
    name: 'Exploradora',
    subtitle: 'Batedora de Fronteira',
    description:
      'Alta mobilidade, salto prolongado e resistência climática para mapear biomas inóspitos e cadeias montanhosas.',
    startingAbilities: ['Corrida de Longa Distância', 'Propulsão Tática de Jetpack', 'Leitura Rápida de Terreno'],
    attributes: { vitality: 7, strength: 6, agility: 10, science: 7, engineering: 5, piloting: 7 },
    combatPowerBonus: 6,
    defenseMitigation: 0.12,
    moveSpeedBonus: 1.18,
    jetpackBonus: 1.22,
    scanRewardBonus: 1.15,
    buildDiscountPct: 0.05,
    shipControlBonus: 1.1,
    environmentalBonus: 0.16,
  },
  scientist: {
    id: 'scientist',
    name: 'Cientista',
    subtitle: 'Astrobiologia & MCR',
    description:
      'Especialista em análise espectral, genética alienígena e tecnologia Cowila com bônus em descobertas e pacificação.',
    startingAbilities: ['Visor Espectral Avançado', 'Pacificação Bio-Harmônica', 'Refinamento de Nanites'],
    attributes: { vitality: 6, strength: 4, agility: 6, science: 10, engineering: 8, piloting: 6 },
    combatPowerBonus: 4,
    defenseMitigation: 0.1,
    moveSpeedBonus: 1.02,
    jetpackBonus: 1.08,
    scanRewardBonus: 1.38,
    buildDiscountPct: 0.12,
    shipControlBonus: 1.05,
    environmentalBonus: 0.14,
  },
  mercenary: {
    id: 'mercenary',
    name: 'Mercenário Espacial',
    subtitle: 'Operações Táticas Profundas',
    description:
      'Veterano de setores hostis combinando armamento de plasma, traje selado de combate e tolerância a radiação.',
    startingAbilities: ['Disparo Tático de Plasma', 'Blindagem Balística Selada', 'Sobrevivência em Zona Hostil'],
    attributes: { vitality: 8, strength: 8, agility: 8, science: 5, engineering: 6, piloting: 7 },
    combatPowerBonus: 12,
    defenseMitigation: 0.2,
    moveSpeedBonus: 1.08,
    jetpackBonus: 1.1,
    scanRewardBonus: 1.05,
    buildDiscountPct: 0.05,
    shipControlBonus: 1.08,
    environmentalBonus: 0.18,
  },
  engineer: {
    id: 'engineer',
    name: 'Engenheira',
    subtitle: 'Infraestrutura & Reparo',
    description:
      'Reduz custos de construção de colônias, acelera mineração e mantém escudos e cascos operacionais sob pressão.',
    startingAbilities: ['Construção Otimizada (-22% Custo)', 'Multi-Tool Sobrecarregada', 'Reparo Estrutural de Campo'],
    attributes: { vitality: 7, strength: 7, agility: 5, science: 8, engineering: 10, piloting: 6 },
    combatPowerBonus: 7,
    defenseMitigation: 0.16,
    moveSpeedBonus: 1.0,
    jetpackBonus: 1.05,
    scanRewardBonus: 1.1,
    buildDiscountPct: 0.22,
    shipControlBonus: 1.12,
    environmentalBonus: 0.15,
  },
  pilot: {
    id: 'pilot',
    name: 'Piloto',
    subtitle: 'Navegação Orbital & Dobra',
    description:
      'Domínio absoluto de manobras keplerianas, redução de consumo de combustível e controle preciso em voo atmosférico.',
    startingAbilities: ['Queima Kepleriana Econômica', 'Estabilização de Reentrada', 'Acesso Prioritário de Dobra'],
    attributes: { vitality: 6, strength: 5, agility: 9, science: 6, engineering: 7, piloting: 10 },
    combatPowerBonus: 6,
    defenseMitigation: 0.12,
    moveSpeedBonus: 1.1,
    jetpackBonus: 1.16,
    scanRewardBonus: 1.08,
    buildDiscountPct: 0.05,
    shipControlBonus: 1.32,
    environmentalBonus: 0.12,
  },
  'planetary-scout': {
    id: 'planetary-scout',
    name: 'Explorador Planetário',
    subtitle: 'Cartografia de Superfície',
    description:
      'Mapeador de cânions, geleiras e arquipélagos oceânicos com equilíbrio entre fôlego aquático e visão de campo.',
    startingAbilities: ['Propulsão Subaquática Estável', 'Salto em Baixa Gravidade', 'Localização Mineral'],
    attributes: { vitality: 7, strength: 6, agility: 9, science: 8, engineering: 6, piloting: 6 },
    combatPowerBonus: 7,
    defenseMitigation: 0.14,
    moveSpeedBonus: 1.14,
    jetpackBonus: 1.18,
    scanRewardBonus: 1.24,
    buildDiscountPct: 0.08,
    shipControlBonus: 1.08,
    environmentalBonus: 0.16,
  },
  survivalist: {
    id: 'survivalist',
    name: 'Especialista em Sobrevivência',
    subtitle: 'Resiliência Extrema',
    description:
      'Treinado para mundos criogênicos, vulcânicos e tóxicos onde a atmosfera tenta destruir qualquer colono comum.',
    startingAbilities: ['Regulação Térmica Corporal', 'Filtragem Respiratória', 'Reserva Metabólica'],
    attributes: { vitality: 10, strength: 7, agility: 7, science: 6, engineering: 7, piloting: 5 },
    combatPowerBonus: 9,
    defenseMitigation: 0.22,
    moveSpeedBonus: 1.05,
    jetpackBonus: 1.06,
    scanRewardBonus: 1.12,
    buildDiscountPct: 0.1,
    shipControlBonus: 1.04,
    environmentalBonus: 0.25,
  },
};

export const ENVIRONMENTAL_SUITS_CATALOG: readonly EnvironmentalSuitDefinition[] = [
  {
    id: 'standard-hybrid',
    name: 'Traje Expedicionário Híbrido',
    tierLabel: 'Padrão Cowila',
    description: 'Equilíbrio versátil de mobilidade com vedação leve para mundos temperados e exploração inicial.',
    protection: { heat: 0.35, cold: 0.35, vacuum: 0.45, radiation: 0.32, toxic: 0.35 },
  },
  {
    id: 'thermal-cryo',
    name: 'Traje Isolante Criogênico',
    tierLabel: 'Termo-Blindagem Subzero',
    description: 'Camadas aerogel aquecidas contra nevascas, ventos glaciais e luas congeladas abaixo de -80°C.',
    protection: { heat: 0.25, cold: 0.9, vacuum: 0.65, radiation: 0.45, toxic: 0.4 },
  },
  {
    id: 'heat-shield-magma',
    name: 'Traje Refratário Basalto',
    tierLabel: 'Escudo Térmico Extremo',
    description: 'Revestimento cerâmico-metálico que reflete fluxo estelar intenso e calor vulcânico extremo.',
    protection: { heat: 0.92, cold: 0.22, vacuum: 0.68, radiation: 0.68, toxic: 0.52 },
  },
  {
    id: 'vacuum-exo',
    name: 'Traje Pressurizado de Vácuo EVA',
    tierLabel: 'Vedação Orbital Completa',
    description: 'Pressurização hermética de circuito fechado com blindagem contra radiação estelar em mundos sem ar.',
    protection: { heat: 0.62, cold: 0.68, vacuum: 0.95, radiation: 0.85, toxic: 0.78 },
  },
  {
    id: 'bio-hazmat',
    name: 'Traje Hermético Bio-Tóxico',
    tierLabel: 'Filtragem Ácida Multiestágio',
    description: 'Membrana anticorrosiva projetada para chuvas ácidas, pântanos mutagênicos e esporos hostis.',
    protection: { heat: 0.48, cold: 0.48, vacuum: 0.72, radiation: 0.7, toxic: 0.94 },
    unlockRequirement: 'Disponível para seleção imediata ou via avanço científico.',
  },
];

export function getEnvironmentalSuitDef(id: EnvironmentalSuitId): EnvironmentalSuitDefinition {
  return ENVIRONMENTAL_SUITS_CATALOG.find((s) => s.id === id) ?? ENVIRONMENTAL_SUITS_CATALOG[0];
}

export function getCharacterClassDef(id: CharacterClassId): CharacterClassDefinition {
  return CHARACTER_CLASSES[id] ?? CHARACTER_CLASSES.explorer;
}

export function computeCharacterGameplayBonuses(profile: CharacterProfile): CharacterGameplayBonuses {
  const cls = getCharacterClassDef(profile.classId);
  const strengthScale = 1 + (profile.attributes.strength - 5) * 0.03;
  const agilityScale = 1 + (profile.attributes.agility - 5) * 0.015;
  return {
    combatPowerBonus: Math.round(cls.combatPowerBonus * strengthScale),
    defenseMitigation: cls.defenseMitigation,
    moveSpeedMultiplier: Number((cls.moveSpeedBonus * agilityScale).toFixed(3)),
    jetpackMultiplier: cls.jetpackBonus,
    scanRewardMultiplier: cls.scanRewardBonus,
    buildDiscountPct: cls.buildDiscountPct,
    shipFuelEfficiencyMultiplier: cls.shipControlBonus,
    shipControlMultiplier: cls.shipControlBonus,
    exoFormCompatible: 'android',
  };
}

export function applyBuildCostDiscount(
  cost: Partial<Record<ResourceId, number>>,
  profile: CharacterProfile,
): Partial<Record<ResourceId, number>> {
  const discount = getCharacterClassDef(profile.classId).buildDiscountPct;
  if (discount <= 0) return cost;
  const result: Partial<Record<ResourceId, number>> = {};
  for (const [key, val] of Object.entries(cost) as Array<[ResourceId, number]>) {
    result[key] = Math.max(1, Math.round(val * (1 - discount)));
  }
  return result;
}
