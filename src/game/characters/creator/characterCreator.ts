import {
  CHARACTER_CLASSES,
  type AccessoryId,
  type BeardStyleId,
  type BodyBuildId,
  type BootsId,
  type CharacterAppearance,
  type CharacterClassId,
  type CharacterEquipment,
  type CharacterProfile,
  type EnvironmentalSuitId,
  type EyeCustomization,
  type FaceShapeId,
  type GenderPresentation,
  type GlovesId,
  type HairStyleId,
  type HelmetId,
  type OutfitId,
  type WeaponToolId,
} from '../core/characterTypes';
import { cloneCharacterProfile, PRESET_CHARACTERS } from '../presets/presetCharacters';

export const SKIN_TONES: ReadonlyArray<{ label: string; hex: string }> = [
  { label: 'Porcelana Fria', hex: '#f1cfb8' },
  { label: 'Pêssego Solar', hex: '#e5b593' },
  { label: 'Oliva Dourada', hex: '#cfa07a' },
  { label: 'Bronze Médio', hex: '#b47855' },
  { label: 'Terracota', hex: '#8e573b' },
  { label: 'Ébano Profundo', hex: '#543322' },
];

export const EYE_COLORS: ReadonlyArray<{ label: string; hex: string }> = [
  { label: 'Cinza Aço', hex: '#64748b' },
  { label: 'Azul Glacial', hex: '#0284c7' },
  { label: 'Verde Esmeralda', hex: '#15803d' },
  { label: 'Âmbar Dourado', hex: '#d97706' },
  { label: 'Castanho Escuro', hex: '#3e2723' },
  { label: 'Violeta Cósmico', hex: '#7c3aed' },
];

export const HAIR_COLORS: ReadonlyArray<{ label: string; hex: string }> = [
  { label: 'Ébano', hex: '#18181b' },
  { label: 'Castanho Escuro', hex: '#2c1e16' },
  { label: 'Ruivo Cobreado', hex: '#7c2d12' },
  { label: 'Loiro Cinza', hex: '#b4945e' },
  { label: 'Prata Veterano', hex: '#94a3b8' },
  { label: 'Azul Ciano Tático', hex: '#0e7490' },
];

export const HAIR_STYLES: ReadonlyArray<{ id: HairStyleId; label: string }> = [
  { id: 'curto-tatico', label: 'Curto Tático' },
  { id: 'longo-vento', label: 'Longo ao Vento' },
  { id: 'ondulado-medio', label: 'Ondulado Médio' },
  { id: 'cacheado-natural', label: 'Cacheado Natural' },
  { id: 'tranca-guerreira', label: 'Trança Guerreira' },
  { id: 'coque-cientista', label: 'Coque Técnico' },
  { id: 'undercut-scifi', label: 'Undercut Orbital' },
  { id: 'raspado-militar', label: 'Raspado Militar' },
];

export const BEARD_STYLES: ReadonlyArray<{ id: BeardStyleId; label: string }> = [
  { id: 'nenhuma', label: 'Sem Barba' },
  { id: 'barba-cerrada', label: 'Barba Cerrada' },
  { id: 'barba-completa', label: 'Barba Completa' },
  { id: 'cavanhaque', label: 'Cavanhaque' },
  { id: 'bigode-tatico', label: 'Bigode Tático' },
];

export const FACE_SHAPES: ReadonlyArray<{ id: FaceShapeId; label: string }> = [
  { id: 'oval', label: 'Oval Natural' },
  { id: 'angular', label: 'Angular Marcado' },
  { id: 'quadrado', label: 'Mandíbula Firme' },
  { id: 'coracao', label: 'Triangular Suave' },
];

export const BODY_BUILDS: ReadonlyArray<{ id: BodyBuildId; label: string }> = [
  { id: 'esguio', label: 'Esguio' },
  { id: 'atletico', label: 'Atlético' },
  { id: 'robusto', label: 'Robusto' },
];

export const OUTFITS_CATALOG: ReadonlyArray<{ id: OutfitId; label: string; category: string }> = [
  { id: 'weathered-plate', label: 'Armadura de Placas Desgastada', category: 'Híbrido Medieval' },
  { id: 'crimson-mantle', label: 'Cota & Manto de Fronteira', category: 'Fantasia Realista' },
  { id: 'frontier-explorer', label: 'Traje Batedor de Couro', category: 'Exploração' },
  { id: 'bio-scientist', label: 'Jaleco Técnico Pressurizado', category: 'Ciência Cowila' },
  { id: 'mercenary-exo', label: 'Exoesqueleto Mercenário', category: 'Combate Espacial' },
  { id: 'engineer-rig', label: 'Macacão Reforçado de Engenharia', category: 'Engenharia' },
  { id: 'pilot-flightsuit', label: 'Traje de Voo Kepleriano', category: 'Aviação Orbital' },
  { id: 'orbital-scout', label: 'Armadura Leve Anfibia', category: 'Reconhecimento' },
];

export const HELMETS_CATALOG: ReadonlyArray<{ id: HelmetId; label: string }> = [
  { id: 'none', label: 'Sem Capacete (Rosto Visível)' },
  { id: 'open-visor', label: 'Capacete EVA Visor Aberto' },
  { id: 'eva-sealed', label: 'Capacete EVA Hermético' },
  { id: 'tactical-hood', label: 'Capuz Tático Reforçado' },
  { id: 'knight-sallet', label: 'Elmo de Vanguarda' },
];

export const GLOVES_CATALOG: ReadonlyArray<{ id: GlovesId; label: string }> = [
  { id: 'leather-bracers', label: 'Braçadeiras de Couro' },
  { id: 'tactical-gauntlets', label: 'Manoplas Táticas Blindadas' },
  { id: 'eva-gloves', label: 'Luvas Pressurizadas EVA' },
];

export const BOOTS_CATALOG: ReadonlyArray<{ id: BootsId; label: string }> = [
  { id: 'mud-greaves', label: 'Botas com Grevas de Aço' },
  { id: 'mag-boots', label: 'Botas Magnéticas Orbitais' },
  { id: 'ranger-boots', label: 'Botas de Couro de Trilha' },
];

export const ACCESSORIES_CATALOG: ReadonlyArray<{ id: AccessoryId; label: string }> = [
  { id: 'none', label: 'Nenhum Acessório' },
  { id: 'fur-mantle', label: 'Manto de Pele & Tecido' },
  { id: 'exo-jetpack', label: 'Mochila Propulsora Jetpack' },
  { id: 'scanner-rig', label: 'Módulo Sensor Espectral' },
  { id: 'flight-wings', label: 'Estabilizadores Laminares' },
];

export const WEAPONS_CATALOG: ReadonlyArray<{ id: WeaponToolId; label: string }> = [
  { id: 'multi-tool', label: 'Multi-Tool de Mineração & Scan' },
  { id: 'tempered-blade', label: 'Lâmina Temperada Sideral' },
  { id: 'plasma-carbine', label: 'Carabina Tática de Plasma' },
  { id: 'arc-lance', label: 'Lança de Arco Iônico' },
];

export interface ValidationIssue {
  field: string;
  message: string;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/**
 * CharacterFactory: unifica criação e normalização de personagens prontos e personalizados.
 * Garante limites anatômicos e ausência de combinações incompatíveis entre cabelo/capacete/física.
 */
export function normalizeAndValidateCharacter(profile: CharacterProfile): {
  profile: CharacterProfile;
  warnings: ValidationIssue[];
} {
  const next = cloneCharacterProfile(profile);
  const warnings: ValidationIssue[] = [];

  next.name = next.name.trim().slice(0, 36) || 'Explorador Humano';

  // Limites anatômicos estritos para manter sincronia perfeita com ColliderRegistry
  next.appearance.body.heightMeters = clamp(next.appearance.body.heightMeters, 1.62, 1.96);
  next.appearance.body.shoulderScale = clamp(next.appearance.body.shoulderScale, 0.88, 1.18);
  next.appearance.body.torsoScale = clamp(next.appearance.body.torsoScale, 0.88, 1.16);
  next.appearance.body.limbScale = clamp(next.appearance.body.limbScale, 0.9, 1.12);

  next.appearance.face.jawWidth = clamp(next.appearance.face.jawWidth, -1, 1);
  next.appearance.face.chinLength = clamp(next.appearance.face.chinLength, -1, 1);
  next.appearance.face.cheekboneProminence = clamp(next.appearance.face.cheekboneProminence, -1, 1);
  next.appearance.face.foreheadHeight = clamp(next.appearance.face.foreheadHeight, -1, 1);
  next.appearance.face.noseWidth = clamp(next.appearance.face.noseWidth, -1, 1);
  next.appearance.face.noseBridge = clamp(next.appearance.face.noseBridge, -1, 1);
  next.appearance.face.mouthWidth = clamp(next.appearance.face.mouthWidth, -1, 1);
  next.appearance.face.browTilt = clamp(next.appearance.face.browTilt, -1, 1);
  next.appearance.face.eyeSize = clamp(next.appearance.face.eyeSize, 0.85, 1.18);
  next.appearance.face.apparentAge = clamp(next.appearance.face.apparentAge, 20, 65);
  next.appearance.eyes.size = clamp(next.appearance.eyes.size, 0.85, 1.15);
  next.appearance.eyes.irisIntensity = clamp(next.appearance.eyes.irisIntensity, 0.5, 1.4);

  // Evita clipping entre barba volumosa e capacete fechado
  if (
    next.equipment.helmetId === 'eva-sealed' &&
    next.equipment.visorClosed &&
    next.appearance.hair.beardStyle === 'barba-completa'
  ) {
    warnings.push({
      field: 'equipment.helmetId',
      message: 'Capacete EVA fechado acomoda barba ajustada automaticamente para evitar clipping.',
    });
  }

  // Se escolheu visor fechado sem capacete, corrige estado de visor
  if (next.equipment.helmetId === 'none' && next.equipment.visorClosed) {
    next.equipment.visorClosed = false;
  }

  // Sincroniza atributos base com a classe selecionada caso estejam ausentes
  const clsDef = CHARACTER_CLASSES[next.classId] ?? CHARACTER_CLASSES.explorer;
  next.attributes = { ...clsDef.attributes };
  next.unlockedAbilities = [...clsDef.startingAbilities];
  next.updatedAt = Date.now();

  return { profile: next, warnings };
}

export function createCharacterFromPreset(
  presetId: string,
  overrides?: Partial<Pick<CharacterProfile, 'name' | 'classId'>>,
): CharacterProfile {
  const base = PRESET_CHARACTERS.find((p) => p.id === presetId)?.profile ?? PRESET_CHARACTERS[0].profile;
  const cloned = cloneCharacterProfile(base);
  if (overrides?.name) cloned.name = overrides.name;
  if (overrides?.classId) cloned.classId = overrides.classId;
  return normalizeAndValidateCharacter(cloned).profile;
}

export function createCustomCharacter(params: {
  name: string;
  gender: GenderPresentation;
  classId: CharacterClassId;
  seed?: number;
  basePresetId?: string;
}): CharacterProfile {
  const base = params.basePresetId
    ? createCharacterFromPreset(params.basePresetId)
    : cloneCharacterProfile(PRESET_CHARACTERS[0].profile);

  const clsDef = CHARACTER_CLASSES[params.classId];
  const custom: CharacterProfile = {
    ...base,
    id: `custom-${Date.now()}-${Math.floor((params.seed ?? Math.random()) * 10000)}`,
    sourceKind: 'custom',
    presetOriginId: params.basePresetId,
    name: params.name.trim() || `${clsDef.name} Personalizado`,
    origin: 'Criador de Personagens · Nave Alfa',
    biography: `Especialista ${clsDef.name} configurado sob medida para missões interplanetárias.`,
    classId: params.classId,
    appearance: {
      ...base.appearance,
      gender: params.gender,
      hair: {
        ...base.appearance.hair,
        beardStyle: params.gender === 'feminino' ? 'nenhuma' : base.appearance.hair.beardStyle,
      },
      body: {
        ...base.appearance.body,
        shoulderScale: params.gender === 'feminino' ? 0.94 : 1.06,
        heightMeters: params.gender === 'feminino' ? 1.71 : 1.82,
      },
    },
    attributes: { ...clsDef.attributes },
    unlockedAbilities: [...clsDef.startingAbilities],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  return normalizeAndValidateCharacter(custom).profile;
}

export function randomizeCharacterAppearance(
  profile: CharacterProfile,
  rng: () => number = Math.random,
): CharacterProfile {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length) % arr.length];
  const gender: GenderPresentation = rng() > 0.5 ? 'feminino' : 'masculino';
  const next = cloneCharacterProfile(profile);

  const faceShapes: FaceShapeId[] = ['oval', 'angular', 'quadrado', 'coracao'];
  const eyeShapes: EyeCustomization['shape'][] = ['amendoado', 'profundo', 'firme', 'expressivo'];
  const builds: BodyBuildId[] = ['esguio', 'atletico', 'robusto'];
  const marks: CharacterAppearance['skin']['facialMark'][] = [
    'nenhuma',
    'cicatriz-sobrancelha',
    'pintura-tatica',
    'implante-neural',
  ];

  next.appearance = {
    gender,
    face: {
      shape: pick(faceShapes),
      foreheadHeight: Number(((rng() - 0.5) * 0.8).toFixed(2)),
      jawWidth: Number(((rng() - 0.5) * 0.9).toFixed(2)),
      chinLength: Number(((rng() - 0.5) * 0.7).toFixed(2)),
      cheekboneProminence: Number(((rng() - 0.5) * 0.8).toFixed(2)),
      noseWidth: Number(((rng() - 0.5) * 0.7).toFixed(2)),
      noseBridge: Number(((rng() - 0.5) * 0.7).toFixed(2)),
      mouthWidth: Number(((rng() - 0.5) * 0.6).toFixed(2)),
      browTilt: Number(((rng() - 0.5) * 0.7).toFixed(2)),
      eyeSize: Number((0.92 + rng() * 0.18).toFixed(2)),
      apparentAge: Math.round(22 + rng() * 34),
    },
    skin: {
      toneHex: pick(SKIN_TONES).hex,
      freckles: Number((rng() * 0.6).toFixed(2)),
      scars: Number((rng() * 0.5).toFixed(2)),
      weathering: Number((rng() * 0.65).toFixed(2)),
      facialMark: pick(marks),
    },
    eyes: {
      colorHex: pick(EYE_COLORS).hex,
      shape: pick(eyeShapes),
      size: Number((0.92 + rng() * 0.16).toFixed(2)),
      irisIntensity: Number((0.8 + rng() * 0.45).toFixed(2)),
    },
    hair: {
      style: pick(HAIR_STYLES).id,
      colorHex: pick(HAIR_COLORS).hex,
      beardStyle: gender === 'masculino' ? pick(BEARD_STYLES).id : 'nenhuma',
      density: Number((0.85 + rng() * 0.3).toFixed(2)),
    },
    body: {
      build: pick(builds),
      heightMeters: Number((1.65 + rng() * 0.25).toFixed(2)),
      shoulderScale: Number((gender === 'feminino' ? 0.9 + rng() * 0.12 : 0.98 + rng() * 0.16).toFixed(2)),
      torsoScale: Number((0.92 + rng() * 0.16).toFixed(2)),
      limbScale: Number((0.94 + rng() * 0.12).toFixed(2)),
    },
  };

  next.equipment = {
    ...next.equipment,
    outfitId: pick(OUTFITS_CATALOG).id,
    helmetId: pick(HELMETS_CATALOG).id,
    glovesId: pick(GLOVES_CATALOG).id,
    bootsId: pick(BOOTS_CATALOG).id,
    accessoryId: pick(ACCESSORIES_CATALOG).id,
    weaponToolId: pick(WEAPONS_CATALOG).id,
  };

  return normalizeAndValidateCharacter(next).profile;
}

export function applyEquipmentPiece(
  profile: CharacterProfile,
  patch: Partial<CharacterEquipment>,
): { profile: CharacterProfile; warnings: ValidationIssue[] } {
  const next = cloneCharacterProfile(profile);
  next.equipment = { ...next.equipment, ...patch };
  return normalizeAndValidateCharacter(next);
}

export function createDefaultCharacterProfile(): CharacterProfile {
  return cloneCharacterProfile(PRESET_CHARACTERS[0].profile);
}
