/**
 * Módulo 4 — Simulador Atmosférico.
 * Calcula retenção gravitacional, erosão por vento estelar/flares, pressão em bar,
 * densidade do ar, mistura gasosa normalizada, efeito estufa, nuvens, ventos,
 * precipitação e cores atmosféricas derivadas fisicamente (Rayleigh / CO2 / Metano / Vácuo).
 */

import type {
  AtmosphereGasMix,
  AtmosphereProfile,
  AtmosphereRetentionStatus,
  PlanetPhysicalProfile,
  StarProfile,
} from '../expansion/contracts';
import { computeRadiativeEquilibriumTempK, SOLAR_CONSTANT_WM2 } from '../space/keplerianPhysics';

function frac(hash: bigint, shift: bigint): number {
  return Number((hash >> shift) & 0xfffn) / 4095;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeGasMix(raw: AtmosphereGasMix): AtmosphereGasMix {
  const sum =
    raw.nitrogen +
    raw.oxygen +
    raw.co2 +
    raw.methane +
    raw.waterVapor +
    raw.hydrogen +
    raw.helium;
  if (sum <= 1e-6) {
    return {
      nitrogen: 0,
      oxygen: 0,
      co2: 0,
      methane: 0,
      waterVapor: 0,
      hydrogen: 0,
      helium: 0,
    };
  }
  return {
    nitrogen: Number((raw.nitrogen / sum).toFixed(4)),
    oxygen: Number((raw.oxygen / sum).toFixed(4)),
    co2: Number((raw.co2 / sum).toFixed(4)),
    methane: Number((raw.methane / sum).toFixed(4)),
    waterVapor: Number((raw.waterVapor / sum).toFixed(4)),
    hydrogen: Number((raw.hydrogen / sum).toFixed(4)),
    helium: Number((raw.helium / sum).toFixed(4)),
  };
}

function dominantGasLabel(gases: AtmosphereGasMix, pressureBar: number): string {
  if (pressureBar < 0.002) return 'Exosfera / Traço';
  const pairs: Array<[string, number]> = [
    ['Nitrogênio (N₂)', gases.nitrogen],
    ['Oxigênio (O₂)', gases.oxygen],
    ['Dióxido de Carbono (CO₂)', gases.co2],
    ['Metano (CH₄)', gases.methane],
    ['Vapor d’Água (H₂O)', gases.waterVapor],
    ['Hidrogênio (H₂)', gases.hydrogen],
    ['Hélio (He)', gases.helium],
  ];
  pairs.sort((a, b) => b[1] - a[1]);
  return pairs[0][0];
}

export function simulateAtmosphere(params: {
  bodyHash: bigint;
  star: StarProfile;
  physical: PlanetPhysicalProfile;
  relativeInsolationEarth: number;
  override?: Partial<AtmosphereProfile>;
}): AtmosphereProfile {
  const { bodyHash, star, physical, relativeInsolationEarth, override } = params;

  const fluxWm2 = SOLAR_CONSTANT_WM2 * Math.max(0.0001, relativeInsolationEarth);
  const baseTeqK = computeRadiativeEquilibriumTempK(fluxWm2, 0.28);

  // Escape térmico simplificado: quanto menor v_esc e maior T_eq + flares, menor a retenção
  const thermalDrive = Math.sqrt(Math.max(40, baseTeqK) / 255) * (1 + star.flareActivityIndex * 0.45);
  const magneticShield = clamp(physical.magneticFieldGauss / 0.35, 0.15, 1.35);
  const rawRetention = physical.isGasGiant
    ? 0.98
    : clamp((physical.escapeVelocityKms / (6.8 * thermalDrive)) * (0.62 + 0.38 * magneticShield), 0, 1);
  const retentionScore = Number((override?.retentionScore ?? rawRetention).toFixed(2));

  let retentionStatus: AtmosphereRetentionStatus;
  if (physical.isGasGiant || retentionScore >= 0.8) {
    retentionStatus = 'Densa Retida';
  } else if (retentionScore >= 0.5) {
    retentionStatus = 'Moderada Estável';
  } else if (retentionScore >= 0.25) {
    retentionStatus = 'Rarefeita / Parcial';
  } else if (relativeInsolationEarth > 2.2) {
    retentionStatus = 'Erodida por Vento Estelar';
  } else {
    retentionStatus = 'Vácuo / Traço';
  }
  if (override?.retentionStatus) retentionStatus = override.retentionStatus;

  let pressureBar: number;
  let gases: AtmosphereGasMix;

  if (physical.isGasGiant) {
    pressureBar = override?.pressureBar ?? Number((140 + frac(bodyHash, 8n) * 680).toFixed(1));
    const h2 = 0.74 + frac(bodyHash, 14n) * 0.12;
    const he = 0.12 + frac(bodyHash, 22n) * 0.11;
    const ch4 = physical.internalComposition === 'Criogênico-Gelo' ? 0.045 : 0.012;
    const h2o = 0.012 + frac(bodyHash, 30n) * 0.015;
    gases = normalizeGasMix({
      nitrogen: 0.008,
      oxygen: 0,
      co2: 0.004,
      methane: ch4,
      waterVapor: h2o,
      hydrogen: h2,
      helium: he,
    });
  } else if (retentionStatus === 'Vácuo / Traço' || retentionStatus === 'Erodida por Vento Estelar') {
    pressureBar =
      override?.pressureBar ??
      Number((retentionScore < 0.14 ? 0.0001 : 0.001 + frac(bodyHash, 8n) * 0.018).toFixed(4));
    gases = normalizeGasMix({
      nitrogen: 0.22,
      oxygen: 0.02,
      co2: 0.62,
      methane: 0.04,
      waterVapor: 0.01,
      hydrogen: 0.05,
      helium: 0.04,
    });
  } else if (relativeInsolationEarth > 1.55) {
    // Mundo muito próximo da estrela com massa suficiente -> estufa extrema de CO2 ou rarefação quente
    pressureBar =
      override?.pressureBar ??
      Number(((0.8 + frac(bodyHash, 8n) * 42) * retentionScore).toFixed(2));
    gases = normalizeGasMix({
      nitrogen: 0.06 + frac(bodyHash, 14n) * 0.06,
      oxygen: 0.005,
      co2: 0.84,
      methane: 0.01,
      waterVapor: 0.045,
      hydrogen: 0,
      helium: 0.01,
    });
  } else if (relativeInsolationEarth >= 0.42 && relativeInsolationEarth <= 1.55) {
    // Faixa temperada/oceânica: N2 + O2/CO2 + H2O conforme massa e campo magnético
    const baseP =
      physical.internalComposition === 'Oceânico-Volátil'
        ? 0.95 + frac(bodyHash, 8n) * 1.6
        : 0.45 + frac(bodyHash, 8n) * 1.45;
    pressureBar = override?.pressureBar ?? Number((baseP * clamp(retentionScore * 1.15, 0.35, 1.35)).toFixed(2));
    const bioO2Factor = magneticShield > 0.65 && retentionScore > 0.55 ? 0.14 + frac(bodyHash, 18n) * 0.12 : 0.02;
    gases = normalizeGasMix({
      nitrogen: 0.62 + frac(bodyHash, 12n) * 0.16,
      oxygen: bioO2Factor,
      co2: 0.025 + frac(bodyHash, 22n) * 0.09,
      methane: 0.006,
      waterVapor: 0.018 + (physical.internalComposition === 'Oceânico-Volátil' ? 0.035 : 0.012),
      hydrogen: 0,
      helium: 0.004,
    });
  } else {
    // Região externa fria: N2 + CH4 + CO2
    const coldP = retentionStatus === 'Rarefeita / Parcial' ? 0.015 + frac(bodyHash, 8n) * 0.18 : 0.4 + frac(bodyHash, 8n) * 1.8;
    pressureBar = override?.pressureBar ?? Number(coldP.toFixed(3));
    gases = normalizeGasMix({
      nitrogen: 0.58 + frac(bodyHash, 12n) * 0.24,
      oxygen: 0.005,
      co2: 0.16 + frac(bodyHash, 20n) * 0.18,
      methane: 0.05 + frac(bodyHash, 28n) * 0.12,
      waterVapor: 0.003,
      hydrogen: 0.01,
      helium: 0.01,
    });
  }

  if (override?.gases) {
    gases = normalizeGasMix(override.gases);
  }

  // Massa molar média aproximada (g/mol)
  const molarMassG =
    gases.nitrogen * 28.01 +
    gases.oxygen * 32.0 +
    gases.co2 * 44.01 +
    gases.methane * 16.04 +
    gases.waterVapor * 18.02 +
    gases.hydrogen * 2.02 +
    gases.helium * 4.0;
  const airDensityKgM3 = Number(
    (
      override?.airDensityKgM3 ??
      clamp((pressureBar * 100_000 * (molarMassG / 1000)) / (8.314 * Math.max(85, baseTeqK)), 0, 85)
    ).toFixed(3),
  );

  // Efeito estufa ΔT_gh (K): função de pressão, CO2, CH4, H2O e H2/He
  const opticalDepth =
    Math.log1p(pressureBar * 2.4) *
    (0.45 + gases.co2 * 2.3 + gases.methane * 2.8 + gases.waterVapor * 3.1 + gases.hydrogen * 0.55);
  const rawGreenhouseK = physical.isGasGiant
    ? 65 + Math.min(180, pressureBar * 0.22)
    : clamp(opticalDepth * 26, 0, 440);
  const greenhouseDeltaK = Number((override?.greenhouseDeltaK ?? rawGreenhouseK).toFixed(1));

  const radiationShieldingPct = Math.round(
    override?.radiationShieldingPct ??
      clamp(pressureBar * 36 + physical.magneticFieldGauss * 95, 2, 99),
  );

  const cloudCoverPct = Math.round(
    override?.cloudCoverPct ??
      (pressureBar < 0.02
        ? 0
        : physical.isGasGiant
          ? 85 + frac(bodyHash, 34n) * 15
          : clamp(18 + gases.waterVapor * 480 + pressureBar * 11 + frac(bodyHash, 34n) * 28, 4, 96)),
  );

  const windSpeedKmh = Math.round(
    override?.windSpeedKmh ??
      (pressureBar < 0.01
        ? 0
        : physical.isGasGiant
          ? 240 + frac(bodyHash, 40n) * 420
          : clamp(
              (24 / Math.max(8, physical.rotationPeriodHours)) * 22 +
                (physical.tidallyLocked ? 45 : 12) +
                relativeInsolationEarth * 14 +
                frac(bodyHash, 40n) * 24,
              6,
              320,
            )),
  );

  let precipitationKind: AtmosphereProfile['precipitationKind'] = 'Nenhuma';
  if (pressureBar >= 0.03) {
    if (physical.isGasGiant) {
      precipitationKind = 'Tempestade de Amônia';
    } else if (gases.co2 > 0.65 && pressureBar > 3) {
      precipitationKind = 'Chuva Ácida';
    } else if (relativeInsolationEarth < 0.25 && gases.methane > 0.04) {
      precipitationKind = 'Chuva de Metano';
    } else if (baseTeqK + greenhouseDeltaK < 270) {
      precipitationKind = 'Neve / Cristais';
    } else if (gases.waterVapor > 0.012 && cloudCoverPct > 25) {
      precipitationKind = 'Chuva Líquida';
    }
  }
  if (override?.precipitationKind) precipitationKind = override.precipitationKind;

  const stormIntensityPct = Math.round(
    override?.stormIntensityPct ??
      (pressureBar < 0.02
        ? 0
        : clamp(windSpeedKmh * 0.24 + cloudCoverPct * 0.32, 4, 98)),
  );

  // Cores atmosféricas coerentes com composição e pressão
  let skyTopHex = 0x050914;
  let skyHorizonHex = 0x101b33;
  let fogColorHex = 0x0b1222;

  if (pressureBar < 0.02) {
    skyTopHex = 0x03060f;
    skyHorizonHex = 0x0a1120;
    fogColorHex = 0x070c18;
  } else if (physical.isGasGiant) {
    if (physical.internalComposition === 'Criogênico-Gelo') {
      skyTopHex = 0x164e63;
      skyHorizonHex = 0x38bdf8;
      fogColorHex = 0x1e3a5f;
    } else {
      skyTopHex = 0x7c2d12;
      skyHorizonHex = 0xf59e0b;
      fogColorHex = 0x92400e;
    }
  } else if (gases.co2 > 0.5 && pressureBar > 1.5) {
    skyTopHex = 0x78350f;
    skyHorizonHex = 0xfbbf24;
    fogColorHex = 0xb45309;
  } else if (gases.co2 > 0.5 && pressureBar <= 1.5) {
    skyTopHex = 0x451a03;
    skyHorizonHex = 0xd97706;
    fogColorHex = 0x7c2d12;
  } else if (gases.methane > 0.04) {
    skyTopHex = 0x1e3a5f;
    skyHorizonHex = 0x67e8f9;
    fogColorHex = 0x164e63;
  } else {
    // Dispersão Rayleigh clássica (N2/O2) modulada pela cor da estrela
    skyTopHex = star.effectiveTempK < 3900 ? 0x2e1f33 : 0x0b3a6e;
    skyHorizonHex = star.effectiveTempK < 3900 ? 0xfb923c : 0x67c3f3;
    fogColorHex = star.effectiveTempK < 3900 ? 0x6b3a4b : 0x2f6a9e;
  }

  return {
    gases,
    pressureBar,
    airDensityKgM3,
    greenhouseDeltaK,
    retentionScore,
    retentionStatus,
    radiationShieldingPct,
    cloudCoverPct,
    windSpeedKmh,
    precipitationKind,
    stormIntensityPct,
    skyTopHex: override?.skyTopHex ?? skyTopHex,
    skyHorizonHex: override?.skyHorizonHex ?? skyHorizonHex,
    fogColorHex: override?.fogColorHex ?? fogColorHex,
    dominantGasLabel: override?.dominantGasLabel ?? dominantGasLabel(gases, pressureBar),
  };
}
