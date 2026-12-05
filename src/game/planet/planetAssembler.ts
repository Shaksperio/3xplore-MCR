/**
 * Orquestrador Causal Planetário:
 * Conecta Estrela → Órbita → Física → Atmosfera → Clima → Geologia/Hidrologia →
 * Bioma → Biosfera Probabilística → Civilização → Validador Científico.
 */

import {
  createCosmicGenerationDescriptor,
  createCosmicIdentity,
  formatCompactCosmicCode,
  type CosmicIdentity,
} from '../cosmology/cosmologyIdentity';
import type {
  AtmosphereProfile,
  BiomeArchetype,
  BiosphereProfile,
  ClimateProfile,
  EconomyType,
  GeologyHydrologyProfile,
  KeplerianElements,
  PlanetDefinition,
  PlanetPhysicalProfile,
  StarProfile,
  StarSystemDefinition,
  WorldClass,
} from '../expansion/contracts';
import {
  computeEllipticalRelativeInsolation,
  computeHabitableZoneAu,
  computeOrbitSummaryMetrics,
} from '../space/keplerianPhysics';
import { generateStarProfile, type UniqueSystemOrbitalSlot } from '../universe/starGenerator';
import { simulateAtmosphere } from './atmosphereSimulator';
import { generateBiomeAndBiosphere } from './biomeEcosystemGenerator';
import { generateCivilizationProfile } from './civilizationGenerator';
import { simulateClimate } from './climateSimulator';
import { deriveMineralResourcesFromGeology, generateGeologyAndHydrology } from './geologyHydrologyGenerator';
import { generatePlanetPhysicalProfile } from './planetPhysics';
import { validatePlanetCoherence } from './planetValidator';

export interface AssembleCoherentPlanetOptions {
  id: string;
  name: string;
  subtitle?: string;
  description?: string;
  systemId: string;
  galaxyId: string;
  universeId: string;
  bodyHash: bigint;
  star: StarProfile;
  slot: UniqueSystemOrbitalSlot;
  economyType?: EconomyType;
  seed64Hex?: string;
  glyphAddress?: string;
  compactCode?: string;
  cosmicIdentity?: CosmicIdentity;
  isCanonicalWorld?: boolean;
  preferredBiome?: BiomeArchetype;
  preferredWorldClass?: WorldClass;
  physicalOverride?: Partial<PlanetPhysicalProfile>;
  atmosphereOverride?: Partial<AtmosphereProfile>;
  climateOverride?: Partial<ClimateProfile>;
  geologyOverride?: Partial<GeologyHydrologyProfile>;
  biosphereOverride?: Partial<BiosphereProfile>;
}

/**
 * Monta um planeta completo seguindo estritamente a cadeia causal científica.
 * Útil tanto para o motor 2^64 quanto para cenários de referência (Planetas A–E).
 */
export function assembleCoherentPlanetFromConditions(
  opts: AssembleCoherentPlanetOptions,
): PlanetDefinition {
  const {
    id,
    name,
    subtitle,
    description,
    systemId,
    galaxyId,
    universeId,
    bodyHash,
    star,
    slot,
    economyType = 'Científica',
    seed64Hex = bodyHash.toString(16).toUpperCase().padStart(16, '0'),
    glyphAddress = seed64Hex.slice(4, 16),
    compactCode,
    isCanonicalWorld,
    preferredBiome,
    preferredWorldClass,
    physicalOverride,
    atmosphereOverride,
    climateOverride,
    geologyOverride,
    biosphereOverride,
  } = opts;

  const orbitalPeriodDays = Number(
    (slot.isMoon
      ? 6 + Number(bodyHash % 38n)
      : Math.sqrt(Math.pow(Math.max(0.015, slot.distanceAu), 3) / Math.max(0.08, star.massSolar)) * 365.256
    ).toFixed(2),
  );

  const keplerian: KeplerianElements = {
    semiMajorAxisAu: slot.distanceAu,
    eccentricity: slot.eccentricity,
    inclinationDeg: slot.inclinationDeg,
    longitudeAscendingNodeDeg: Number((bodyHash % 360n).toString()),
    argumentPeriapsisDeg: Number(((bodyHash >> 9n) % 360n).toString()),
    meanAnomalyEpochDeg: Number(((bodyHash >> 18n) % 360n).toString()),
    orbitalPeriodDays,
  };
  const orbitMetrics = computeOrbitSummaryMetrics(keplerian, star.massSolar);
  const habitableZoneAu = computeHabitableZoneAu(star.luminositySolar);

  const physical = generatePlanetPhysicalProfile({
    bodyHash,
    star,
    slot,
    orbitalPeriodDays,
    override: physicalOverride,
  });

  const relInsolation = computeEllipticalRelativeInsolation(
    star.luminositySolar,
    slot.distanceAu,
    slot.eccentricity,
  );

  const atmosphere = simulateAtmosphere({
    bodyHash,
    star,
    physical,
    relativeInsolationEarth: relInsolation,
    override: atmosphereOverride,
  });

  const oceanHint =
    geologyOverride?.oceanCoveragePct ??
    (physical.internalComposition === 'Oceânico-Volátil' ? 76 : 0);

  const climate = simulateClimate({
    star,
    distanceAu: slot.distanceAu,
    eccentricity: slot.eccentricity,
    physical,
    atmosphere,
    oceanHintPct: oceanHint,
    override: climateOverride,
  });

  const geology = generateGeologyAndHydrology({
    bodyHash,
    physical,
    atmosphere,
    climate,
    slot,
    override: geologyOverride,
  });

  const resources = deriveMineralResourcesFromGeology(geology, physical, atmosphere);

  const bioBundle = generateBiomeAndBiosphere({
    bodyHash,
    star,
    distanceAu: slot.distanceAu,
    habitableZoneAu,
    physical,
    atmosphere,
    climate,
    geology,
    isMoon: slot.isMoon,
    moonFlavor: slot.moonFlavor,
    preferredBiome,
    preferredWorldClass,
    isCanonicalWorld,
    overrideBiosphere: biosphereOverride,
  });

  const civ = generateCivilizationProfile({
    bodyHash,
    physical,
    atmosphere,
    geology,
    biosphere: bioBundle.biosphere,
    economyType,
    isCanonicalWorld,
  });

  const sanitizeSlot = (raw: string, fallback: string) => {
    const clean = raw
      .split('/')
      .pop()!
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[^a-z0-9]+|-+$/g, '')
      .slice(0, 48);
    return clean || fallback;
  };

  let nodeIdentity = opts.cosmicIdentity;
  if (!nodeIdentity) {
    const uIdentity = createCosmicIdentity('universe', sanitizeSlot(universeId, 'u-1'));
    const gIdentity = createCosmicIdentity('galaxy', sanitizeSlot(galaxyId, 'g-1'), uIdentity);
    const sIdentity = createCosmicIdentity('system', sanitizeSlot(systemId, 'sys-1'), gIdentity);
    const starIdentity = createCosmicIdentity('star', 'primary', sIdentity);
    const pIdentity = createCosmicIdentity('planet', sanitizeSlot(id, 'body-1'), starIdentity);
    nodeIdentity = slot.isMoon
      ? createCosmicIdentity('moon', sanitizeSlot(`${id}-moon`, 'moon-1'), pIdentity)
      : pIdentity;
  }
  const desc128 = createCosmicGenerationDescriptor(nodeIdentity, 'v1');

  const planet: PlanetDefinition = {
    id,
    systemId,
    galaxyId,
    universeId,
    universeLayer: 'procedural-64',
    cosmicIdentity: nodeIdentity,
    compactCode:
      compactCode ??
      formatCompactCosmicCode({
        universeIndex: 1,
        galaxyIndex: 1,
        systemIndex: 1,
        planetIndex: 1,
        ...(slot.isMoon ? { moonIndex: 1 } : {}),
      }),
    seed128: desc128.seed,
    seed64: seed64Hex,
    naifId: `SIM-${seed64Hex.slice(-8)}`,
    keplerian,
    perihelionAu: orbitMetrics.perihelionAu,
    aphelionAu: orbitMetrics.aphelionAu,
    meanOrbitalVelocityKms: orbitMetrics.meanVelocityKms,
    name,
    subtitle: subtitle ?? `${bioBundle.worldClass} · ${slot.distanceAu.toFixed(2)} UA`,
    description:
      description ??
      `${bioBundle.worldClass} sob estrela ${star.spectralClass} (${star.luminositySolar.toFixed(3)} L☉), ${climate.surfaceMeanTempC.toFixed(1)}°C, ${atmosphere.pressureBar.toFixed(2)} bar (${atmosphere.dominantGasLabel}).`,
    glyphAddress,
    biome: bioBundle.biome,
    worldClass: bioBundle.worldClass,
    availability: 'playable',
    spawn: { x: 0, z: 10 },
    shipLandingPad: { x: 8.5, z: 4.5 },
    portalPosition: { x: -16, z: -13 },
    seed: Number(bodyHash & 0xffffffffn) >>> 0,
    weather: bioBundle.weather,
    temperatureC: Math.round(climate.surfaceMeanTempC),
    radiationLevel: bioBundle.radiationLevel,
    toxicityLevel: bioBundle.toxicityLevel,
    sentinelActivity: civ.civilizationProfile.hasCivilization ? 'Patrulha' : 'Passivo',
    civilizationEra: civ.civilizationEra,
    resources,
    palette: bioBundle.palette,
    orbitRadius: 2.3,
    orbitSpeed: 0.34,
    planetRadius: physical.isGasGiant ? 0.64 : slot.isMoon ? 0.28 : 0.4,
    distanceAu: slot.distanceAu,
    orbitalPeriodDays,
    orbitalInclinationDeg: slot.inclinationDeg,
    gravityG: physical.gravityG,
    escapeVelocityKms: physical.escapeVelocityKms,
    habitabilityScore: bioBundle.biosphere.habitabilityScore,
    isMoon: slot.isMoon,
    starProfile: star,
    physical,
    atmosphere,
    climate,
    geology,
    biosphere: bioBundle.biosphere,
    civilizationProfile: civ.civilizationProfile,
  };

  planet.scientificValidation = validatePlanetCoherence(planet);
  return planet;
}

/**
 * Enriquece planetas canônicos ou reais (NASA / Tomas Canon) com perfis científicos completos
 * preservando seus parâmetros icônicos originais (temperatura, gravidade, bioma, paleta, spawn).
 */
export function enrichPlanetWithCausalScience(
  planet: PlanetDefinition,
  system: StarSystemDefinition,
): PlanetDefinition {
  const star: StarProfile =
    system.starProfile ??
    generateStarProfile(BigInt(planet.seed >>> 0) ^ 0x123456789abcdef0n, {
      spectralClass: system.spectralClass,
      luminositySolar: system.stellarLuminosityLsun ?? 1.0,
      effectiveTempK: system.spectralTempK ?? 5778,
      starColorHex: system.starColor,
    });

  const isGasGiant =
    planet.worldClass === 'Gigante Gasoso' || planet.worldClass === 'Gigante de Gelo';
  const distanceAu = planet.distanceAu ?? 1.0;
  const eccentricity = planet.keplerian?.eccentricity ?? 0.02;
  const bodyHash = BigInt(planet.seed >>> 0) ^ 0x9e3779b97f4a7c15n;

  const slot: UniqueSystemOrbitalSlot = {
    distanceAu,
    eccentricity,
    inclinationDeg: planet.orbitalInclinationDeg ?? 1.5,
    isMoon: Boolean(planet.isMoon),
    preferGasGiant: planet.worldClass === 'Gigante Gasoso',
    preferIceGiant: planet.worldClass === 'Gigante de Gelo',
    moonFlavor:
      planet.worldClass === 'Lua Oceânica'
        ? 'ice-ocean'
        : planet.biome === 'obsidian-forge'
          ? 'volcanic-io'
          : 'dry-cratered',
  };

  const physical = generatePlanetPhysicalProfile({
    bodyHash,
    star,
    slot,
    orbitalPeriodDays: planet.orbitalPeriodDays ?? 365.25,
    override: {
      gravityG: planet.gravityG ?? 1.0,
      escapeVelocityKms: planet.escapeVelocityKms ?? 11.19,
      isGasGiant,
      internalComposition:
        planet.worldClass === 'Gigante Gasoso'
          ? 'Gigante H₂/He'
          : planet.worldClass === 'Gigante de Gelo'
            ? 'Criogênico-Gelo'
            : planet.biome === 'crystal-archipelago' || planet.worldClass === 'Lua Oceânica'
              ? 'Oceânico-Volátil'
              : 'Ferro-Silicato',
    },
  });

  const relInsolation = computeEllipticalRelativeInsolation(
    star.luminositySolar,
    distanceAu,
    eccentricity,
  );

  // Ajusta pressão/estufa coerente para casos famosos (ex: Vênus, Terra, Marte, Titã)
  const atmOverride: Partial<AtmosphereProfile> = {};
  if (planet.id === 'nasa-earth' || planet.id === 'quarantine-city') {
    atmOverride.pressureBar = 1.013;
    atmOverride.greenhouseDeltaK = 33;
    atmOverride.retentionStatus = 'Moderada Estável';
    atmOverride.gases = {
      nitrogen: 0.78,
      oxygen: 0.21,
      co2: 0.0004,
      methane: 0.0001,
      waterVapor: 0.0095,
      hydrogen: 0,
      helium: 0,
    };
  } else if (planet.id === 'nasa-venus') {
    atmOverride.pressureBar = 92;
    atmOverride.greenhouseDeltaK = 510;
    atmOverride.retentionStatus = 'Densa Retida';
    atmOverride.precipitationKind = 'Chuva Ácida';
    atmOverride.gases = {
      nitrogen: 0.035,
      oxygen: 0,
      co2: 0.964,
      methane: 0,
      waterVapor: 0.001,
      hydrogen: 0,
      helium: 0,
    };
  } else if (planet.id === 'nasa-mars') {
    atmOverride.pressureBar = 0.0063;
    atmOverride.greenhouseDeltaK = 4.5;
    atmOverride.retentionStatus = 'Rarefeita / Parcial';
  } else if (planet.id === 'nasa-moon' || planet.id === 'nasa-mercury') {
    atmOverride.pressureBar = 0.0001;
    atmOverride.greenhouseDeltaK = 0;
    atmOverride.retentionStatus = 'Vácuo / Traço';
  } else if (planet.id === 'nasa-titan') {
    atmOverride.pressureBar = 1.45;
    atmOverride.retentionStatus = 'Densa Retida';
    atmOverride.precipitationKind = 'Chuva de Metano';
  }

  const atmosphere = simulateAtmosphere({
    bodyHash,
    star,
    physical,
    relativeInsolationEarth: relInsolation,
    override: atmOverride,
  });

  const climate = simulateClimate({
    star,
    distanceAu,
    eccentricity,
    physical,
    atmosphere,
    oceanHintPct: planet.biome === 'crystal-archipelago' ? 74 : 0,
    override: {
      surfaceMeanTempC: planet.temperatureC,
      surfaceMeanTempK: Number((planet.temperatureC + 273.15).toFixed(1)),
    },
  });

  const geoOverride: Partial<GeologyHydrologyProfile> = {};
  if (planet.id === 'nasa-earth') geoOverride.oceanCoveragePct = 71;
  if (planet.biome === 'crystal-archipelago') geoOverride.oceanCoveragePct = 74;
  if (isGasGiant) {
    geoOverride.oceanCoveragePct = 0;
    geoOverride.iceCoveragePct = 0;
    geoOverride.continentCount = 0;
    geoOverride.craterDensity = 0;
  }

  const geology = generateGeologyAndHydrology({
    bodyHash,
    physical,
    atmosphere,
    climate,
    slot,
    override: geoOverride,
  });

  const habOverride = planet.habitabilityScore;
  const bioBundle = generateBiomeAndBiosphere({
    bodyHash,
    star,
    distanceAu,
    habitableZoneAu: system.habitableZoneAu ?? computeHabitableZoneAu(star.luminositySolar),
    physical,
    atmosphere,
    climate,
    geology,
    isMoon: Boolean(planet.isMoon),
    moonFlavor: slot.moonFlavor,
    preferredBiome: planet.biome,
    preferredWorldClass: planet.worldClass,
    isCanonicalWorld: planet.isCanonicalTomasWorld || planet.id === 'nasa-earth',
    overrideBiosphere: {
      ...(habOverride !== undefined ? { habitabilityScore: habOverride } : {}),
      ...(isGasGiant ? { lifeExists: false, species: [], biodiversityIndex: 0 } : {}),
    },
  });

  const civ = generateCivilizationProfile({
    bodyHash,
    physical,
    atmosphere,
    geology,
    biosphere: bioBundle.biosphere,
    economyType: system.economyType,
    isCanonicalWorld: planet.isCanonicalTomasWorld || planet.id === 'nasa-earth',
    preferredEra: planet.civilizationEra,
  });

  const enriched: PlanetDefinition = {
    ...planet,
    starProfile: star,
    physical,
    atmosphere,
    climate,
    geology,
    biosphere: bioBundle.biosphere,
    civilizationProfile: civ.civilizationProfile,
  };
  enriched.scientificValidation = validatePlanetCoherence(enriched);
  return enriched;
}
