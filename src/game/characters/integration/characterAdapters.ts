import type { PlanetDefinition } from '../../expansion/contracts';
import {
  getCharacterClassDef,
  getEnvironmentalSuitDef,
  type CharacterCombatContext,
  type CharacterProfile,
} from '../core/characterTypes';

export interface EnvironmentalSuitMitigationResult {
  /** Redução fracionária do desgaste de escudo / vida por risco ambiental (0..0.95). */
  hazardMitigation: number;
  /** Redução fracionária de perda térmica (frio/calor). */
  thermalProtection: number;
  /** Redução fracionária de drenagem de oxigênio em vácuo ou atmosfera rarefeita/tóxica. */
  oxygenRetention: number;
  /** Alerta legível caso o traje atual seja inadequado para o planeta atual. */
  warningLabel: string | null;
  suitAdequate: boolean;
}

/**
 * CharacterEnvironmentAdapter:
 * Calcula proteção real do traje ambiental, capacete fechado e bônus de classe
 * de acordo com a física planetária (pressão barométrica, temperatura, toxicidade e radiação).
 */
export function computeEnvironmentalSuitMitigation(
  profile: CharacterProfile,
  planet: PlanetDefinition,
): EnvironmentalSuitMitigationResult {
  const suit = getEnvironmentalSuitDef(profile.equipment.suitEnvId);
  const cls = getCharacterClassDef(profile.classId);

  const pressureBar = planet.atmosphere?.pressureBar ?? 1.0;
  const isVacuum = pressureBar < 0.05;
  const isFreezing = planet.temperatureC <= -15 || planet.weather === 'freezing' || planet.weather === 'snow';
  const isScorching = planet.temperatureC >= 55;
  const isToxic = planet.toxicityLevel >= 40 || planet.weather === 'acid_rain' || planet.weather === 'acid_warning';
  const isHighRad = planet.radiationLevel >= 45;

  const sealedHelmetBonus =
    profile.equipment.helmetId === 'eva-sealed' || profile.equipment.helmetId === 'knight-sallet'
      ? 0.14
      : profile.equipment.helmetId === 'open-visor' && profile.equipment.visorClosed
        ? 0.1
        : 0;

  const thermalBase = isFreezing
    ? suit.protection.cold
    : isScorching
      ? suit.protection.heat
      : Math.max(suit.protection.cold, suit.protection.heat) * 0.8;

  const vacuumBase = isVacuum ? suit.protection.vacuum + sealedHelmetBonus : 0.75;
  const toxicBase = isToxic ? suit.protection.toxic + sealedHelmetBonus * 0.6 : 0.75;
  const radBase = isHighRad ? suit.protection.radiation + sealedHelmetBonus * 0.4 : 0.7;

  let activeFactor = 0.7;
  let warningLabel: string | null = null;

  if (isVacuum) {
    activeFactor = vacuumBase;
    if (activeFactor < 0.72) {
      warningLabel = 'Alerta de Vácuo: equipe Traje EVA de Vácuo ou capacete fechado para evitar perda rápida de O₂.';
    }
  } else if (isToxic) {
    activeFactor = toxicBase;
    if (activeFactor < 0.68) {
      warningLabel = 'Atmosfera Tóxica/Ácida: recomenda-se Traje Bio-Tóxico ou capacete vedado.';
    }
  } else if (isFreezing) {
    activeFactor = thermalBase;
    if (activeFactor < 0.65) {
      warningLabel = 'Frio Extremo: equipe Traje Isolante Criogênico para conter hipotermia.';
    }
  } else if (isScorching) {
    activeFactor = thermalBase;
    if (activeFactor < 0.65) {
      warningLabel = 'Calor Extremo: equipe Traje Refratário Basalto para blindagem térmica.';
    }
  } else if (isHighRad) {
    activeFactor = radBase;
    if (activeFactor < 0.65) {
      warningLabel = 'Radiação Elevada: traje de vácuo ou bio-tóxico oferece maior blindagem.';
    }
  }

  const combinedHazard = Math.min(0.95, Math.max(0.15, activeFactor + cls.environmentalBonus * 0.65));
  const thermalProtection = Math.min(0.95, Math.max(0.15, thermalBase + cls.environmentalBonus * 0.5));
  const activeO2Base =
    isVacuum && isToxic
      ? Math.min(vacuumBase, toxicBase)
      : isVacuum
        ? vacuumBase
        : isToxic
          ? toxicBase
          : Math.max(suit.protection.vacuum, suit.protection.toxic, 0.72);
  const oxygenRetention = Math.min(0.96, Math.max(0.2, activeO2Base + cls.environmentalBonus * 0.45));

  return {
    hazardMitigation: combinedHazard,
    thermalProtection,
    oxygenRetention,
    warningLabel,
    suitAdequate: warningLabel === null,
  };
}

export function buildCharacterCombatContext(profile: CharacterProfile): CharacterCombatContext {
  const cls = getCharacterClassDef(profile.classId);
  const strengthMod = 1 + (profile.attributes.strength - 5) * 0.04;
  const weaponLabelMap = {
    'multi-tool': 'Pulso de Multi-Tool',
    'tempered-blade': 'Corte Sideral Temperado',
    'plasma-carbine': 'Rajada de Carabina Plasma',
    'arc-lance': 'Descarga de Lança Iônica',
  } as const;
  return {
    classId: profile.classId,
    combatPowerBonus: Math.round(cls.combatPowerBonus * strengthMod),
    defenseMitigation: cls.defenseMitigation,
    attackLabel: weaponLabelMap[profile.equipment.weaponToolId] ?? 'Ataque Tático',
    speedBonus: 1 + (profile.attributes.agility - 5) * 0.025,
  };
}
