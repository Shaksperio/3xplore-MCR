/**
 * Módulo 3 — Física Planetária.
 * Calcula massa, raio, densidade, gravidade superficial, velocidade de escape,
 * rotação, travamento de maré (tidal locking), inclinação axial, campo magnético,
 * composição interna e atividade geológica a partir de parâmetros orbitais e estelares.
 */

import type {
  PlanetInternalComposition,
  PlanetPhysicalProfile,
  StarProfile,
} from '../expansion/contracts';
import type { UniqueSystemOrbitalSlot } from '../universe/starGenerator';

function frac(hash: bigint, shift: bigint): number {
  return Number((hash >> shift) & 0xfffn) / 4095;
}

export function generatePlanetPhysicalProfile(params: {
  bodyHash: bigint;
  star: StarProfile;
  slot: UniqueSystemOrbitalSlot;
  orbitalPeriodDays: number;
  override?: Partial<PlanetPhysicalProfile>;
}): PlanetPhysicalProfile {
  const { bodyHash, star, slot, orbitalPeriodDays, override } = params;

  const isGasGiant = override?.isGasGiant ?? (slot.preferGasGiant || slot.preferIceGiant);

  let massEarth: number;
  let densityGcm3: number;
  let internalComposition: PlanetInternalComposition;

  if (slot.isMoon) {
    massEarth = Number((0.008 + frac(bodyHash, 8n) * 0.085).toFixed(4));
    if (slot.moonFlavor === 'ice-ocean') {
      densityGcm3 = Number((1.75 + frac(bodyHash, 18n) * 1.1).toFixed(2));
      internalComposition = 'Criogênico-Gelo';
    } else if (slot.moonFlavor === 'volcanic-io') {
      densityGcm3 = Number((3.3 + frac(bodyHash, 18n) * 1.1).toFixed(2));
      internalComposition = 'Basalto-Metálico';
    } else {
      densityGcm3 = Number((2.6 + frac(bodyHash, 18n) * 1.5).toFixed(2));
      internalComposition = 'Ferro-Silicato';
    }
  } else if (slot.preferGasGiant) {
    massEarth = Number((45 + frac(bodyHash, 8n) * 420).toFixed(1));
    densityGcm3 = Number((0.68 + frac(bodyHash, 18n) * 0.78).toFixed(2));
    internalComposition = 'Gigante H₂/He';
  } else if (slot.preferIceGiant) {
    massEarth = Number((12 + frac(bodyHash, 8n) * 32).toFixed(1));
    densityGcm3 = Number((1.25 + frac(bodyHash, 18n) * 0.55).toFixed(2));
    internalComposition = 'Criogênico-Gelo';
  } else {
    // Rochoso ou Super-Terra: massa varia com zona orbital
    const isVeryClose = slot.distanceAu < 0.35 * Math.sqrt(star.luminositySolar);
    massEarth = Number(
      (isVeryClose
        ? 0.25 + frac(bodyHash, 8n) * 2.1
        : 0.35 + frac(bodyHash, 8n) * 3.8
      ).toFixed(3),
    );
    const volatileRich =
      slot.distanceAu > 0.95 * Math.sqrt(star.luminositySolar) && frac(bodyHash, 14n) > 0.55;
    if (volatileRich) {
      densityGcm3 = Number((3.4 + frac(bodyHash, 18n) * 1.35).toFixed(2));
      internalComposition = 'Oceânico-Volátil';
    } else if (isVeryClose) {
      densityGcm3 = Number((5.2 + frac(bodyHash, 18n) * 1.4).toFixed(2));
      internalComposition = 'Basalto-Metálico';
    } else {
      densityGcm3 = Number((4.3 + frac(bodyHash, 18n) * 1.55).toFixed(2));
      internalComposition = 'Ferro-Silicato';
    }
  }

  if (override?.massEarth !== undefined) massEarth = override.massEarth;
  if (override?.densityGcm3 !== undefined) densityGcm3 = override.densityGcm3;
  if (override?.internalComposition !== undefined) internalComposition = override.internalComposition;

  // Relação R = (M * 5.514 / ρ)^(1/3)
  const earthDensity = 5.514;
  const computedRadiusEarth = Math.pow(
    Math.max(0.002, (massEarth * earthDensity) / Math.max(0.4, densityGcm3)),
    1 / 3,
  );
  const radiusEarth = Number(
    (override?.radiusEarth ?? Math.max(0.18, Math.min(14.5, computedRadiusEarth))).toFixed(3),
  );

  // Gravidade superficial g = M / R² e Velocidade de escape v_esc = 11.186 * sqrt(M / R)
  const gravityG = Number(
    (override?.gravityG ?? Math.max(0.08, massEarth / Math.max(0.03, radiusEarth * radiusEarth))).toFixed(3),
  );
  const escapeVelocityKms = Number(
    (override?.escapeVelocityKms ?? 11.186 * Math.sqrt(massEarth / Math.max(0.1, radiusEarth))).toFixed(2),
  );

  // Travamento de maré para órbitas muito próximas da estrela (especialmente Anãs Vermelhas) ou luas
  const tidalLockThresholdAu = 0.24 * Math.pow(star.massSolar, 0.35);
  const tidallyLocked =
    override?.tidallyLocked ??
    (slot.isMoon || (!isGasGiant && slot.distanceAu <= tidalLockThresholdAu));

  const rotationPeriodHours = Number(
    (
      override?.rotationPeriodHours ??
      (tidallyLocked
        ? Math.max(18, orbitalPeriodDays * 24)
        : isGasGiant
          ? 8.5 + frac(bodyHash, 24n) * 9.5
          : 11 + frac(bodyHash, 24n) * 44)
    ).toFixed(1),
  );

  const axialTiltDeg = Number(
    (
      override?.axialTiltDeg ??
      (tidallyLocked ? frac(bodyHash, 32n) * 4.5 : frac(bodyHash, 32n) * 42)
    ).toFixed(1),
  );

  // Campo magnético depende de massa, núcleo condutor e velocidade de rotação
  const rotationBoost = tidallyLocked ? 0.35 : Math.min(1.4, 24 / Math.max(6, rotationPeriodHours));
  const coreMetallicFactor =
    internalComposition === 'Ferro-Silicato' || internalComposition === 'Basalto-Metálico'
      ? 1.0
      : internalComposition === 'Gigante H₂/He'
        ? 2.4
        : 0.45;
  const magneticFieldGauss = Number(
    (
      override?.magneticFieldGauss ??
      Math.min(4.8, Math.max(0.01, Math.pow(massEarth, 0.45) * 0.32 * rotationBoost * coreMetallicFactor))
    ).toFixed(3),
  );

  // Atividade geológica: maior em planetas jovens/massivos, próximos (maré) ou luas ressonantes
  const tidalHeating = slot.isMoon && slot.moonFlavor === 'volcanic-io' ? 0.52 : slot.isMoon ? 0.22 : 0;
  const thermalRetention = Math.min(0.85, Math.pow(massEarth, 0.35) * 0.42) * (1 / Math.max(0.6, star.ageGyr * 0.25));
  const geologicalActivity = Number(
    (
      override?.geologicalActivity ??
      Math.min(1, Math.max(0.05, thermalRetention + tidalHeating + (frac(bodyHash, 40n) - 0.5) * 0.16))
    ).toFixed(2),
  );

  return {
    massEarth,
    radiusEarth,
    densityGcm3,
    gravityG,
    escapeVelocityKms,
    rotationPeriodHours,
    axialTiltDeg,
    tidallyLocked,
    magneticFieldGauss,
    internalComposition,
    geologicalActivity,
    isGasGiant,
  };
}
