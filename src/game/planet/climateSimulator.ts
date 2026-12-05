/**
 * Módulo 5 — Simulador Climático & Sazonal.
 * Integra fluxo estelar, insolação elíptica, albedo de Bond, equilíbrio radiativo
 * de Stefan-Boltzmann, efeito estufa, redistribuição atmosférica, faixas regionais
 * (Equador / Temperada / Polar) e variação orbital em J2000.
 */

import type {
  AtmosphereProfile,
  ClimateProfile,
  PlanetDefinition,
  PlanetPhysicalProfile,
  RegionalClimateBand,
  StarProfile,
  WeatherState,
} from '../expansion/contracts';
import {
  computeEllipticalRelativeInsolation,
  computeRadiativeEquilibriumTempK,
  computeStellarFluxAtAu,
  evaluateKeplerianState,
  evaluateSeasonalInsolationDeltaC,
} from '../space/keplerianPhysics';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function simulateClimate(params: {
  star: StarProfile;
  distanceAu: number;
  eccentricity: number;
  physical: PlanetPhysicalProfile;
  atmosphere: AtmosphereProfile;
  oceanHintPct?: number;
  override?: Partial<ClimateProfile>;
}): ClimateProfile {
  const { star, distanceAu, eccentricity, physical, atmosphere, oceanHintPct = 0, override } = params;

  const stellarFluxWm2 = Number(
    (override?.stellarFluxWm2 ?? computeStellarFluxAtAu(star.luminositySolar, distanceAu)).toFixed(1),
  );
  const relativeInsolationEarth = Number(
    (
      override?.relativeInsolationEarth ??
      computeEllipticalRelativeInsolation(star.luminositySolar, distanceAu, eccentricity)
    ).toFixed(3),
  );

  // Albedo de Bond depende de nuvens, cobertura de gelo prevista, oceanos e composição
  const prelimCold = computeRadiativeEquilibriumTempK(stellarFluxWm2, 0.3) + atmosphere.greenhouseDeltaK < 260;
  const surfaceBaseAlbedo = physical.isGasGiant
    ? physical.internalComposition === 'Criogênico-Gelo'
      ? 0.44
      : 0.36
    : prelimCold && atmosphere.pressureBar > 0.01
      ? 0.56
      : physical.internalComposition === 'Oceânico-Volátil' || oceanHintPct > 45
        ? 0.21
        : physical.internalComposition === 'Basalto-Metálico'
          ? 0.12
          : 0.22;
  const cloudContribution = (atmosphere.cloudCoverPct / 100) * 0.34;
  const bondAlbedo = Number(
    (override?.bondAlbedo ?? clamp(surfaceBaseAlbedo * 0.72 + cloudContribution, 0.06, 0.82)).toFixed(2),
  );

  const effectiveOrbitFluxWm2 =
    stellarFluxWm2 / Math.sqrt(Math.max(0.05, 1 - Math.min(0.95, eccentricity) ** 2));
  const equilibriumTempK = Number(
    (override?.equilibriumTempK ?? computeRadiativeEquilibriumTempK(effectiveOrbitFluxWm2, bondAlbedo)).toFixed(1),
  );

  // Calor interno residual importante em gigantes gasosos e luas vulcânicas
  const internalHeatK = physical.isGasGiant
    ? 38 + physical.massEarth * 0.08
    : physical.geologicalActivity * 6.5;

  const surfaceMeanTempK = Number(
    (override?.surfaceMeanTempK ?? clamp(equilibriumTempK + atmosphere.greenhouseDeltaK + internalHeatK, 22, 2400)).toFixed(1),
  );
  const surfaceMeanTempC = Number((override?.surfaceMeanTempC ?? surfaceMeanTempK - 273.15).toFixed(1));

  // Redistribuição térmica: atmosferas densas reduzem extremos dia/noite e equador/polo
  const atmDamping = clamp(1 / (1 + atmosphere.pressureBar * 0.9), 0.14, 1);
  const tidalContrast = physical.tidallyLocked ? 85 * atmDamping : 14 * atmDamping;
  const seasonalSwingC = Number(
    (
      override?.seasonalSwingC ??
      clamp(
        physical.axialTiltDeg * 0.75 * (0.45 + 0.55 * atmDamping) + eccentricity * 110,
        1.5,
        140,
      )
    ).toFixed(1),
  );

  const equatorMean = Number((surfaceMeanTempC + 14 * atmDamping).toFixed(1));
  const temperateMean = surfaceMeanTempC;
  const polarMean = Number((surfaceMeanTempC - 28 * (0.4 + 0.6 * atmDamping)).toFixed(1));

  const regionalBands: RegionalClimateBand[] = override?.regionalBands ?? [
    {
      region: 'Equador',
      minC: Number((equatorMean - tidalContrast * 0.55 - seasonalSwingC * 0.2).toFixed(1)),
      meanC: equatorMean,
      maxC: Number((equatorMean + tidalContrast * 0.65 + seasonalSwingC * 0.25).toFixed(1)),
    },
    {
      region: 'Temperada',
      minC: Number((temperateMean - tidalContrast * 0.5 - seasonalSwingC * 0.55).toFixed(1)),
      meanC: temperateMean,
      maxC: Number((temperateMean + tidalContrast * 0.5 + seasonalSwingC * 0.55).toFixed(1)),
    },
    {
      region: 'Polar',
      minC: Number((polarMean - tidalContrast * 0.45 - seasonalSwingC * 0.8).toFixed(1)),
      meanC: polarMean,
      maxC: Number((polarMean + tidalContrast * 0.35 + seasonalSwingC * 0.65).toFixed(1)),
    },
  ];

  const surfaceMinTempC = Number(
    (override?.surfaceMinTempC ?? Math.min(...regionalBands.map((b) => b.minC))).toFixed(1),
  );
  const surfaceMaxTempC = Number(
    (override?.surfaceMaxTempC ?? Math.max(...regionalBands.map((b) => b.maxC))).toFixed(1),
  );

  const humidityPct = Math.round(
    override?.humidityPct ??
      (physical.isGasGiant
        ? 45
        : atmosphere.pressureBar < 0.01 || surfaceMeanTempC > 130
          ? 2
          : clamp(atmosphere.gases.waterVapor * 1650 + oceanHintPct * 0.55, 4, 98)),
  );

  let climateZoneLabel = 'Temperado Equilibrado';
  if (physical.isGasGiant) {
    climateZoneLabel = surfaceMeanTempC > 120 ? 'Gigante Quente Turbulento' : 'Troposfera Bandada Criogênica';
  } else if (surfaceMeanTempC >= 120) {
    climateZoneLabel = 'Tórrido / Escaldante';
  } else if (surfaceMeanTempC >= 42) {
    climateZoneLabel = 'Árido Hipertermal';
  } else if (surfaceMeanTempC >= 4) {
    climateZoneLabel = humidityPct >= 55 ? 'Temperado Oceânico' : 'Temperado Continental';
  } else if (surfaceMeanTempC >= -38) {
    climateZoneLabel = 'Boreal / Subglacial';
  } else {
    climateZoneLabel = 'Criogênico Extremo';
  }

  return {
    stellarFluxWm2,
    relativeInsolationEarth,
    bondAlbedo,
    equilibriumTempK,
    surfaceMeanTempK,
    surfaceMeanTempC,
    surfaceMinTempC,
    surfaceMaxTempC,
    seasonalSwingC,
    humidityPct,
    climateZoneLabel: override?.climateZoneLabel ?? climateZoneLabel,
    regionalBands,
  };
}

/**
 * Avalia temperatura instantânea e clima dinâmico conforme a posição orbital em daysJ2000.
 */
export function evaluateDynamicWeatherAndTempAtDay(
  planet: PlanetDefinition,
  daysJ2000: number,
  latitudeDeg = 28,
): {
  instantTempC: number;
  weather: WeatherState;
  trueAnomalyDeg: number;
  instantFluxWm2: number;
} {
  const baseTemp = planet.climate?.surfaceMeanTempC ?? planet.temperatureC;
  const starLum = planet.starProfile?.luminositySolar ?? 1.0;
  const starMass = planet.starProfile?.massSolar ?? 1.0;
  const axialTilt = planet.physical?.axialTiltDeg ?? 22;

  if (!planet.keplerian) {
    return {
      instantTempC: baseTemp,
      weather: planet.weather,
      trueAnomalyDeg: 0,
      instantFluxWm2: planet.climate?.stellarFluxWm2 ?? 1361,
    };
  }

  const orb = evaluateKeplerianState(planet.keplerian, daysJ2000, starMass);
  const instantFluxWm2 = Number(computeStellarFluxAtAu(starLum, orb.radiusAu).toFixed(1));
  const fluxRatio = instantFluxWm2 / Math.max(1, planet.climate?.stellarFluxWm2 ?? instantFluxWm2);
  const fluxDeltaC = (Math.pow(fluxRatio, 0.25) - 1) * (baseTemp + 273.15) * 0.65;
  const seasonDeltaC = evaluateSeasonalInsolationDeltaC(axialTilt, orb.trueAnomalyDeg, latitudeDeg);

  const instantTempC = Number((baseTemp + fluxDeltaC + seasonDeltaC).toFixed(1));

  let weather: WeatherState = planet.weather;
  const atm = planet.atmosphere;
  if (atm && atm.pressureBar < 0.02) {
    weather = 'clear';
  } else if (atm && atm.pressureBar >= 0.02) {
    if (atm.precipitationKind === 'Chuva Ácida') {
      weather = orb.trueAnomalyDeg % 180 > 85 ? 'acid_rain' : 'acid_warning';
    } else if (instantTempC <= -18) {
      weather = atm.windSpeedKmh > 60 ? 'freezing' : 'snow';
    } else if (instantTempC <= 2) {
      weather = atm.cloudCoverPct > 45 ? 'snow' : 'cold_wind';
    } else if (atm.cloudCoverPct > 55 && Math.sin((orb.trueAnomalyDeg * Math.PI) / 180) > 0.2) {
      weather = 'rain';
    } else {
      weather = 'clear';
    }
  }

  return {
    instantTempC,
    weather,
    trueAnomalyDeg: orb.trueAnomalyDeg,
    instantFluxWm2,
  };
}
