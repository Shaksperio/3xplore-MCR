/**
 * Motor Astrodinâmico Kepleriano & Metodologia NASA JPL Horizons / NAIF SPICE (Época J2000.0),
 * modelado a partir do simulador NASA's Eyes on the Solar System.
 *
 * - Referência temporal: Época J2000.0 (2000-01-01T12:00:00Z, JD 2451545.0).
 * - Resolve a Equação de Kepler M = E - e·sin(E) via Newton-Raphson.
 * - Calcula posição orbital 3D (x, y, z) no referencial eclíptico com inclinação i,
 *   nó ascendente Ω e argumento do periélio ω.
 * - Calcula velocidade orbital instantânea pela Equação Vis-Viva:
 *   v = sqrt(μ · (2/r - 1/a)), onde μ☉ = 887.128 km²/s² · UA.
 * - Calcula Zona Habitável Estelar (Kopparapu et al.) e equilíbrio radiativo planetário.
 */

import type { KeplerianElements } from '../expansion/contracts';

/** Timestamp Unix (ms) da Época padrão J2000.0 (1 de janeiro de 2000, 12:00:00 UTC). */
export const J2000_EPOCH_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const MS_PER_DAY = 86_400_000;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/** Parâmetro gravitacional padrão do Sol em unidades (km/s)² · UA (GM_sun / 1 AU). */
export const MU_SUN_KMS2_AU = 887.128_04;
/** Distância média Terra–Sol em km (IAU 2012 exact). */
export const AU_IN_KM = 149_597_870.7;

export function daysSinceJ2000(unixMs: number): number {
  return (unixMs - J2000_EPOCH_MS) / MS_PER_DAY;
}

export function j2000DaysToIsoDate(daysJ2000: number): string {
  const d = new Date(J2000_EPOCH_MS + daysJ2000 * MS_PER_DAY);
  if (Number.isNaN(d.getTime())) return '2000-01-01';
  return d.toISOString().slice(0, 10);
}

/**
 * Resolve a Equação de Kepler M = E - e·sin(E) para a Anomalia Excêntrica E (rad).
 */
export function solveEccentricAnomaly(meanAnomalyRad: number, eccentricity: number): number {
  const e = Math.max(0, Math.min(0.96, eccentricity));
  let m = meanAnomalyRad % (Math.PI * 2);
  if (m < 0) m += Math.PI * 2;

  let E = e < 0.8 ? m + e * Math.sin(m) : Math.PI;
  for (let iter = 0; iter < 6; iter++) {
    const f = E - e * Math.sin(E) - m;
    const fp = 1 - e * Math.cos(E);
    const delta = f / Math.max(1e-6, fp);
    E -= delta;
    if (Math.abs(delta) < 1e-7) break;
  }
  return E;
}

export interface KeplerianOrbitState {
  /** Posição 3D eclíptica em UA (ou escalonada por visualRadiusScale). */
  x: number;
  y: number;
  z: number;
  /** Distância radial instantânea ao foco (UA). */
  radiusAu: number;
  /** Velocidade orbital instantânea pela Equação Vis-Viva (km/s). */
  velocityKms: number;
  /** Anomalia verdadeira ν em graus (0..360°). */
  trueAnomalyDeg: number;
}

/**
 * Avalia o estado orbital Kepleriano completo em 3D no instante daysSinceJ2000,
 * escalando o raio semi-maior `a` para `visualSemiMajorUnits` na cena 3D (com y como eixo vertical).
 */
export function evaluateKeplerianState(
  elements: KeplerianElements,
  daysJ2000: number,
  stellarMassSolar = 1.0,
  visualSemiMajorUnits = elements.semiMajorAxisAu,
): KeplerianOrbitState {
  const a = Math.max(0.01, elements.semiMajorAxisAu);
  const e = Math.max(0, Math.min(0.94, elements.eccentricity));
  const period = Math.max(0.5, elements.orbitalPeriodDays);

  const meanMotionDegPerDay = 360 / period;
  const M = (elements.meanAnomalyEpochDeg + meanMotionDegPerDay * daysJ2000) * DEG_TO_RAD;
  const E = solveEccentricAnomaly(M, e);

  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const sqrtOneMinusESq = Math.sqrt(1 - e * e);

  // Anomalia verdadeira ν e distância radial r em UA
  const nu = Math.atan2(sqrtOneMinusESq * sinE, cosE - e);
  const rFactor = 1 - e * cosE;
  const radiusAu = a * rFactor;

  // Coordenadas no plano orbital (em UA)
  const rVis = visualSemiMajorUnits * rFactor;
  const orbX = rVis * Math.cos(nu);
  const orbZ = rVis * Math.sin(nu);

  // Rotações Eulerianas (ω, i, Ω) no referencial 3D Three.js (Y = polo norte eclíptico)
  const omega = elements.argumentPeriapsisDeg * DEG_TO_RAD;
  const inc = elements.inclinationDeg * DEG_TO_RAD;
  const asc = elements.longitudeAscendingNodeDeg * DEG_TO_RAD;

  const cosO = Math.cos(asc);
  const sinO = Math.sin(asc);
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);
  const cosW = Math.cos(omega);
  const sinW = Math.sin(omega);

  // Rotação por argumento do periélio ω no plano (X, Z)
  const px = orbX * cosW - orbZ * sinW;
  const pz = orbX * sinW + orbZ * cosW;

  // Inclinação i em torno da linha dos nós
  const iy = pz * sinI;
  const iz = pz * cosI;

  // Rotação pela longitude do nó ascendente Ω
  const x = px * cosO - iz * sinO;
  const y = iy;
  const z = px * sinO + iz * cosO;

  // Equação Vis-Viva: v = sqrt(μ_star · (2/r - 1/a))
  const mu = MU_SUN_KMS2_AU * Math.max(0.05, stellarMassSolar);
  const visViva = Math.sqrt(Math.max(0.01, mu * (2 / Math.max(0.01, radiusAu) - 1 / a)));

  let degNu = (nu * RAD_TO_DEG) % 360;
  if (degNu < 0) degNu += 360;

  return {
    x,
    y,
    z,
    radiusAu,
    velocityKms: Number(visViva.toFixed(2)),
    trueAnomalyDeg: Number(degNu.toFixed(1)),
  };
}

/**
 * Gera uma amostra de pontos 3D fechada ao longo da elipse Kepleriana completa para desenhar
 * trajetórias orbitais inclinadas e excêntricas na cena 3D.
 */
export function sampleKeplerianOrbitCurve(
  elements: KeplerianElements,
  visualSemiMajorUnits: number,
  segments = 72,
): Array<{ x: number; y: number; z: number }> {
  const pts: Array<{ x: number; y: number; z: number }> = [];
  const period = Math.max(1, elements.orbitalPeriodDays);
  for (let s = 0; s < segments; s++) {
    const sampleDay = (s / segments) * period;
    const st = evaluateKeplerianState(elements, sampleDay, 1.0, visualSemiMajorUnits);
    pts.push({ x: st.x, y: st.y, z: st.z });
  }
  return pts;
}

/** Constante solar a 1 UA para 1 L☉ (W/m²). */
export const SOLAR_CONSTANT_WM2 = 1361;
/** Constante de Stefan-Boltzmann σ (W·m⁻²·K⁻⁴). */
export const STEFAN_BOLTZMANN = 5.670_374_419e-8;

/**
 * Fluxo estelar incidente F = L / (4πr²) normalizado à constante solar da Terra (1361 W/m² a 1 UA e 1 L☉).
 */
export function computeStellarFluxAtAu(luminositySolar: number, distanceAu: number): number {
  const L = Math.max(0.0001, luminositySolar);
  const r = Math.max(0.015, distanceAu);
  return (SOLAR_CONSTANT_WM2 * L) / (r * r);
}

/**
 * Insolação média relativa à Terra em órbita elíptica:
 * S_rel = (L / L☉) / ((a / AU)² · sqrt(1 - e²))
 */
export function computeEllipticalRelativeInsolation(
  luminositySolar: number,
  semiMajorAxisAu: number,
  eccentricity: number,
): number {
  const L = Math.max(0.0001, luminositySolar);
  const a = Math.max(0.015, semiMajorAxisAu);
  const e = Math.max(0, Math.min(0.95, eccentricity));
  return L / (a * a * Math.sqrt(Math.max(0.05, 1 - e * e)));
}

/**
 * Temperatura de equilíbrio radiativo (Kelvin):
 * T_eq = ((1 - A) · F / (4σ))^(1/4)
 */
export function computeRadiativeEquilibriumTempK(fluxWm2: number, bondAlbedo: number): number {
  const albedo = Math.max(0.02, Math.min(0.92, bondAlbedo));
  const f = Math.max(0.05, fluxWm2);
  return Math.pow(((1 - albedo) * f) / (4 * STEFAN_BOLTZMANN), 0.25);
}

/**
 * Variação sazonal simplificada por inclinação axial e anomalia verdadeira orbital.
 */
export function evaluateSeasonalInsolationDeltaC(
  axialTiltDeg: number,
  trueAnomalyDeg: number,
  latitudeDeg: number,
): number {
  const tiltRad = Math.min(85, Math.abs(axialTiltDeg)) * DEG_TO_RAD;
  const seasonPhase = Math.sin(trueAnomalyDeg * DEG_TO_RAD);
  const latFactor = Math.sin(Math.min(88, Math.abs(latitudeDeg)) * DEG_TO_RAD);
  return Number((Math.sin(tiltRad) * seasonPhase * (14 + 28 * latFactor)).toFixed(1));
}

/**
 * Calcula limites da Zona Habitável Conservadora (Kopparapu / NASA Exoplanet Archive) em UA.
 */
export function computeHabitableZoneAu(luminositySolar: number): { inner: number; outer: number } {
  const L = Math.max(0.0002, luminositySolar);
  return {
    inner: Number(Math.sqrt(L / 1.1).toFixed(3)),
    outer: Number(Math.sqrt(L / 0.53).toFixed(3)),
  };
}

/**
 * Calcula periélio q = a(1-e), afélio Q = a(1+e) e velocidade orbital média (km/s).
 */
export function computeOrbitSummaryMetrics(
  elements: KeplerianElements,
  stellarMassSolar = 1.0,
): { perihelionAu: number; aphelionAu: number; meanVelocityKms: number } {
  const a = Math.max(0.01, elements.semiMajorAxisAu);
  const e = Math.max(0, Math.min(0.95, elements.eccentricity));
  const mu = MU_SUN_KMS2_AU * Math.max(0.05, stellarMassSolar);
  return {
    perihelionAu: Number((a * (1 - e)).toFixed(3)),
    aphelionAu: Number((a * (1 + e)).toFixed(3)),
    meanVelocityKms: Number(Math.sqrt(mu / a).toFixed(2)),
  };
}
