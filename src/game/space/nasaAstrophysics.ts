/**
 * Camada Real NASA Eyes on the Solar System & Física Orbital / Missão Espacial:
 * - Dados astronômicos reais do Sistema Solar (Sol, Mercúrio, Vênus, Terra, Lua Artemis, Marte,
 *   1 Ceres, Júpiter, Europa, Saturno, Titã, Urano, Netuno e Plutão) + sondas ativas da NASA
 *   (Parker Solar Probe, JWST, Juno, Europa Clipper, Lucy, Psyche, Voyager 1/2, New Horizons)
 *   e sistemas de exoplanetas catalogados pela NASA (TRAPPIST-1 e Próxima Centauri).
 * - Elementos Keplerianos J2000.0 (a, e, i, Ω, ω, M0), IDs NAIF/SPICE, Equação Vis-Viva,
 *   Equação de foguete de Tsiolkovsky, balanço solar e latência DSN.
 */

import {
  createCosmicGenerationDescriptor,
  createCosmicIdentity,
  formatCompactCosmicCode,
} from '../cosmology/cosmologyIdentity';
import type { UniverseGenealogyNode } from '../cosmology/mcrEngine';
import type {
  BiomeArchetype,
  KeplerianElements,
  NasaSpacecraftProbe,
  PlanetDefinition,
  PlanetPalette,
  ResourceId,
  StarSpectralClass,
  StarSystemDefinition,
  WeatherState,
  WorldClass,
} from '../expansion/contracts';
import { encodeAddress64, formatSeed64Hex } from '../expansion/procedural64Engine';
import {
  computeHabitableZoneAu,
  computeOrbitSummaryMetrics,
} from './keplerianPhysics';
import { enrichPlanetWithCausalScience } from '../planet/planetAssembler';
import { generateStarProfile } from '../universe/starGenerator';
import type { SpacecraftState } from './spacecraftSystem';

export interface NasaSystemSpec {
  id: string;
  naifId: string;
  name: string;
  spectralClass: StarSpectralClass;
  spectralTempK: number;
  starColor: number;
  coordinates: { x: number; y: number; z: number };
  stellarLuminosityLsun: number;
  stellarMassSolar: number;
  distanceFromEarthLy: number;
  warpDistanceLy: number;
  dominantFaction: StarSystemDefinition['dominantFaction'];
}

export interface NasaBodySpec {
  id: string;
  naifId: string;
  systemId: string;
  name: string;
  subtitle: string;
  description: string;
  nasaMissionTag: string;
  worldClass: WorldClass;
  biome: BiomeArchetype;
  weather: WeatherState;
  temperatureC: number;
  radiationLevel: number;
  toxicityLevel: number;
  distanceAu: number;
  orbitalPeriodDays: number;
  orbitalInclinationDeg: number;
  eccentricity: number;
  longitudeAscendingNodeDeg: number;
  argumentPeriapsisDeg: number;
  meanAnomalyEpochDeg: number;
  gravityG: number;
  escapeVelocityKms: number;
  habitabilityScore: number;
  visualSize: number;
  resources: { primary: ResourceId; secondary: ResourceId; exotic: ResourceId };
  isMoon?: boolean;
  parentPlanetName?: string;
}

export const NASA_REAL_SYSTEM_SPECS: readonly NasaSystemSpec[] = [
  {
    id: 'sys-nasa-solar',
    naifId: 'NAIF 10',
    name: 'Sistema Solar Real (Sol · G2V)',
    spectralClass: 'G2 Yellow',
    spectralTempK: 5778,
    starColor: 0xfef08a,
    coordinates: { x: -12, y: 3, z: -8 },
    stellarLuminosityLsun: 1.0,
    stellarMassSolar: 1.0,
    distanceFromEarthLy: 0,
    warpDistanceLy: 12,
    dominantFaction: 'Comissão Científica',
  },
  {
    id: 'sys-nasa-trappist1',
    naifId: 'TIC 278892590',
    name: 'Sistema TRAPPIST-1 (NASA/JWST)',
    spectralClass: 'K5 Amber',
    spectralTempK: 2566,
    starColor: 0xfb7185,
    coordinates: { x: 14, y: -4, z: -24 },
    stellarLuminosityLsun: 0.00055,
    stellarMassSolar: 0.09,
    distanceFromEarthLy: 40.7,
    warpDistanceLy: 41,
    dominantFaction: 'Comissão Científica',
  },
  {
    id: 'sys-nasa-proxima',
    naifId: 'HIP 70890',
    name: 'Sistema Próxima Centauri (NASA)',
    spectralClass: 'K5 Amber',
    spectralTempK: 3042,
    starColor: 0xf97316,
    coordinates: { x: -8, y: 6, z: 16 },
    stellarLuminosityLsun: 0.0017,
    stellarMassSolar: 0.122,
    distanceFromEarthLy: 4.24,
    warpDistanceLy: 4,
    dominantFaction: 'Comissão Científica',
  },
];

export const NASA_REAL_BODY_SPECS: readonly NasaBodySpec[] = [
  {
    id: 'nasa-mercury',
    naifId: 'NAIF 199',
    systemId: 'sys-nasa-solar',
    name: 'Mercúrio',
    subtitle: 'Planeta Interior · 0,39 UA · Excentricidade 0,206',
    description:
      'Planeta mais próximo do Sol no simulador NASA Eyes: órbita fortemente elíptica (e = 0,2056) e superfície rica em silicatos e ferro mapeada pela MESSENGER.',
    nasaMissionTag: 'NASA MESSENGER · ESA/JAXA BepiColombo',
    worldClass: 'Rochoso',
    biome: 'obsidian-forge',
    weather: 'clear',
    temperatureC: 167,
    radiationLevel: 4.2,
    toxicityLevel: 0.1,
    distanceAu: 0.387,
    orbitalPeriodDays: 87.97,
    orbitalInclinationDeg: 7.0,
    eccentricity: 0.2056,
    longitudeAscendingNodeDeg: 48.3,
    argumentPeriapsisDeg: 29.1,
    meanAnomalyEpochDeg: 174.8,
    gravityG: 0.38,
    escapeVelocityKms: 4.25,
    habitabilityScore: 18,
    visualSize: 0.32,
    resources: { primary: 'ferrite', secondary: 'stone', exotic: 'chromatic' },
  },
  {
    id: 'nasa-venus',
    naifId: 'NAIF 299',
    systemId: 'sys-nasa-solar',
    name: 'Vênus',
    subtitle: 'Planeta Rochoso · 0,72 UA · Efeito Estufa Denso',
    description:
      'Gêmeo estrutural da Terra com atmosfera supercrítica de CO₂ e nuvens ácidas; alvo das futuras missões NASA VERITAS e DAVINCI.',
    nasaMissionTag: 'NASA VERITAS & DAVINCI · Magellan',
    worldClass: 'Deserto Vulcânico',
    biome: 'toxic-mire',
    weather: 'acid_warning',
    temperatureC: 464,
    radiationLevel: 0.5,
    toxicityLevel: 4.8,
    distanceAu: 0.723,
    orbitalPeriodDays: 224.7,
    orbitalInclinationDeg: 3.39,
    eccentricity: 0.0068,
    longitudeAscendingNodeDeg: 76.7,
    argumentPeriapsisDeg: 54.9,
    meanAnomalyEpochDeg: 50.1,
    gravityG: 0.904,
    escapeVelocityKms: 10.36,
    habitabilityScore: 14,
    visualSize: 0.42,
    resources: { primary: 'carbon', secondary: 'sodium', exotic: 'chromatic' },
  },
  {
    id: 'nasa-earth',
    naifId: 'NAIF 399',
    systemId: 'sys-nasa-solar',
    name: 'Terra · Estação Gateway',
    subtitle: 'Sistema Solar Real · 1,00 UA · Zona Habitável',
    description:
      'Referência 1,00g e centro de controle da Deep Space Network (DSN). Órbita de partida para missões Artemis e interplanetárias.',
    nasaMissionTag: 'ISS / DSN · Referência 1,00g',
    worldClass: 'Exoplaneta Habitável',
    biome: 'crystal-archipelago',
    weather: 'clear',
    temperatureC: 15,
    radiationLevel: 0.2,
    toxicityLevel: 0.1,
    distanceAu: 1.0,
    orbitalPeriodDays: 365.256,
    orbitalInclinationDeg: 0.0,
    eccentricity: 0.0167,
    longitudeAscendingNodeDeg: -11.26,
    argumentPeriapsisDeg: 114.2,
    meanAnomalyEpochDeg: 357.5,
    gravityG: 1.0,
    escapeVelocityKms: 11.19,
    habitabilityScore: 100,
    visualSize: 0.45,
    resources: { primary: 'oxygen', secondary: 'ferrite', exotic: 'chromatic' },
  },
  {
    id: 'nasa-moon',
    naifId: 'NAIF 301',
    systemId: 'sys-nasa-solar',
    name: 'Lua · Base Artemis',
    subtitle: 'Satélite Real · 0,165g · Cratera Shackleton',
    description:
      'Alvo real do programa NASA Artemis: baixa gravidade (0,165g), gelo polar em crateras permanentemente sombreadas e ponto de apoio para Marte.',
    nasaMissionTag: 'NASA Artemis · Polo Sul Lunar',
    worldClass: 'Rochoso',
    biome: 'planet-001-frontier',
    weather: 'clear',
    temperatureC: -23,
    radiationLevel: 2.1,
    toxicityLevel: 0.1,
    distanceAu: 1.0026,
    orbitalPeriodDays: 27.32,
    orbitalInclinationDeg: 5.14,
    eccentricity: 0.0549,
    longitudeAscendingNodeDeg: 125.08,
    argumentPeriapsisDeg: 318.15,
    meanAnomalyEpochDeg: 135.27,
    gravityG: 0.165,
    escapeVelocityKms: 2.38,
    habitabilityScore: 28,
    visualSize: 0.28,
    resources: { primary: 'ferrite', secondary: 'stone', exotic: 'crystal' },
    isMoon: true,
    parentPlanetName: 'Terra',
  },
  {
    id: 'nasa-mars',
    naifId: 'NAIF 499',
    systemId: 'sys-nasa-solar',
    name: 'Marte · Cratera Jezero',
    subtitle: 'Sistema Solar Real · 1,52 UA · 0,38g',
    description:
      'Sítio do rover Perseverance e helicóptero Ingenuity: delta fluvial antigo com atmosfera rarefeita de CO₂ e gravidade 0,38g.',
    nasaMissionTag: 'Mars 2020 · Perseverance & Ingenuity',
    worldClass: 'Deserto Vulcânico',
    biome: 'obsidian-forge',
    weather: 'cold_wind',
    temperatureC: -63,
    radiationLevel: 1.8,
    toxicityLevel: 0.6,
    distanceAu: 1.524,
    orbitalPeriodDays: 686.98,
    orbitalInclinationDeg: 1.85,
    eccentricity: 0.0934,
    longitudeAscendingNodeDeg: 49.56,
    argumentPeriapsisDeg: 286.5,
    meanAnomalyEpochDeg: 19.37,
    gravityG: 0.38,
    escapeVelocityKms: 5.03,
    habitabilityScore: 64,
    visualSize: 0.36,
    resources: { primary: 'ferrite', secondary: 'carbon', exotic: 'sodium' },
  },
  {
    id: 'nasa-ceres',
    naifId: 'NAIF 2000001',
    systemId: 'sys-nasa-solar',
    name: '1 Ceres · Planeta Anão',
    subtitle: 'Cinturão de Asteroides · 2,77 UA · Cratera Occator',
    description:
      'Maior corpo do Cinturão Principal de Asteroides entre Marte e Júpiter, mapeado pela sonda NASA Dawn com depósitos brilhantes de salmoura criovulcânica.',
    nasaMissionTag: 'NASA Dawn Mission · Cinturão Principal',
    worldClass: 'Planeta Anão',
    biome: 'planet-001-frontier',
    weather: 'clear',
    temperatureC: -105,
    radiationLevel: 0.9,
    toxicityLevel: 0.2,
    distanceAu: 2.767,
    orbitalPeriodDays: 1681.6,
    orbitalInclinationDeg: 10.59,
    eccentricity: 0.0758,
    longitudeAscendingNodeDeg: 80.3,
    argumentPeriapsisDeg: 73.6,
    meanAnomalyEpochDeg: 95.99,
    gravityG: 0.029,
    escapeVelocityKms: 0.51,
    habitabilityScore: 22,
    visualSize: 0.26,
    resources: { primary: 'stone', secondary: 'crystal', exotic: 'sodium' },
  },
  {
    id: 'nasa-jupiter',
    naifId: 'NAIF 599',
    systemId: 'sys-nasa-solar',
    name: 'Júpiter · Grande Mancha',
    subtitle: 'Gigante Gasoso · 5,20 UA · 2,53g',
    description:
      'Maior planeta do Sistema Solar, estudado em órbita polar pela sonda NASA Juno; magnetosfera colossal e cinturões de tempestades de amônia.',
    nasaMissionTag: 'NASA Juno · Grande Mancha Vermelha',
    worldClass: 'Gigante Gasoso',
    biome: 'toxic-mire',
    weather: 'acid_warning',
    temperatureC: -110,
    radiationLevel: 4.9,
    toxicityLevel: 2.5,
    distanceAu: 5.204,
    orbitalPeriodDays: 4332.59,
    orbitalInclinationDeg: 1.304,
    eccentricity: 0.0489,
    longitudeAscendingNodeDeg: 100.46,
    argumentPeriapsisDeg: 273.87,
    meanAnomalyEpochDeg: 20.02,
    gravityG: 2.528,
    escapeVelocityKms: 59.5,
    habitabilityScore: 15,
    visualSize: 0.68,
    resources: { primary: 'chromatic', secondary: 'sodium', exotic: 'carbon' },
  },
  {
    id: 'nasa-europa',
    naifId: 'NAIF 502',
    systemId: 'sys-nasa-solar',
    name: 'Europa · Crosta Oceânica',
    subtitle: 'Lua de Júpiter · 5,20 UA · 0,134g',
    description:
      'Lua glacial mapeada pela missão Europa Clipper da NASA, ocultando um oceano líquido salino sob quilômetros de gelo fraturado.',
    nasaMissionTag: 'NASA Europa Clipper · Júpiter',
    worldClass: 'Lua Oceânica',
    biome: 'glacial-biodome',
    weather: 'freezing',
    temperatureC: -171,
    radiationLevel: 4.5,
    toxicityLevel: 0.2,
    distanceAu: 5.203,
    orbitalPeriodDays: 4332.6,
    orbitalInclinationDeg: 1.31,
    eccentricity: 0.0489,
    longitudeAscendingNodeDeg: 100.46,
    argumentPeriapsisDeg: 273.87,
    meanAnomalyEpochDeg: 32.0,
    gravityG: 0.134,
    escapeVelocityKms: 2.02,
    habitabilityScore: 46,
    visualSize: 0.3,
    resources: { primary: 'crystal', secondary: 'oxygen', exotic: 'chromatic' },
    isMoon: true,
    parentPlanetName: 'Júpiter',
  },
  {
    id: 'nasa-saturn',
    naifId: 'NAIF 699',
    systemId: 'sys-nasa-solar',
    name: 'Saturno · Anéis Principais',
    subtitle: 'Gigante Gasoso · 9,58 UA · 1,07g',
    description:
      'Sistema de anéis gelados e hexágono polar documentado pela missão Cassini-Huygens no catálogo NASA Eyes.',
    nasaMissionTag: 'NASA/ESA Cassini-Huygens · Anéis',
    worldClass: 'Gigante Gasoso',
    biome: 'crystal-archipelago',
    weather: 'cold_wind',
    temperatureC: -140,
    radiationLevel: 0.9,
    toxicityLevel: 1.8,
    distanceAu: 9.582,
    orbitalPeriodDays: 10759.22,
    orbitalInclinationDeg: 2.485,
    eccentricity: 0.0565,
    longitudeAscendingNodeDeg: 113.66,
    argumentPeriapsisDeg: 339.39,
    meanAnomalyEpochDeg: 317.02,
    gravityG: 1.065,
    escapeVelocityKms: 35.5,
    habitabilityScore: 16,
    visualSize: 0.6,
    resources: { primary: 'crystal', secondary: 'chromatic', exotic: 'sodium' },
  },
  {
    id: 'nasa-titan',
    naifId: 'NAIF 606',
    systemId: 'sys-nasa-solar',
    name: 'Titã · Kraken Mare',
    subtitle: 'Lua de Saturno · 9,54 UA · 0,138g',
    description:
      'Destino da sonda Dragonfly: única lua com atmosfera densa e lagos superficiais de metano e etano líquidos.',
    nasaMissionTag: 'NASA Dragonfly · Saturno',
    worldClass: 'Criogênico',
    biome: 'toxic-mire',
    weather: 'rain',
    temperatureC: -179,
    radiationLevel: 0.4,
    toxicityLevel: 3.1,
    distanceAu: 9.537,
    orbitalPeriodDays: 10759.2,
    orbitalInclinationDeg: 2.49,
    eccentricity: 0.0565,
    longitudeAscendingNodeDeg: 113.66,
    argumentPeriapsisDeg: 339.39,
    meanAnomalyEpochDeg: 326.5,
    gravityG: 0.138,
    escapeVelocityKms: 2.64,
    habitabilityScore: 42,
    visualSize: 0.3,
    resources: { primary: 'carbon', secondary: 'sodium', exotic: 'crystal' },
    isMoon: true,
    parentPlanetName: 'Saturno',
  },
  {
    id: 'nasa-uranus',
    naifId: 'NAIF 799',
    systemId: 'sys-nasa-solar',
    name: 'Urano · Gigante de Gelo',
    subtitle: 'Gigante de Gelo · 19,22 UA · Inclinação Axial 97,8°',
    description:
      'Gigante de gelo rico em água, amônia e metano sobrevoado pela Voyager 2; gira de lado ao longo de uma órbita de 84 anos.',
    nasaMissionTag: 'NASA Voyager 2 · Ice Giant',
    worldClass: 'Gigante de Gelo',
    biome: 'glacial-biodome',
    weather: 'freezing',
    temperatureC: -195,
    radiationLevel: 0.4,
    toxicityLevel: 1.5,
    distanceAu: 19.218,
    orbitalPeriodDays: 30688.5,
    orbitalInclinationDeg: 0.773,
    eccentricity: 0.0472,
    longitudeAscendingNodeDeg: 74.0,
    argumentPeriapsisDeg: 96.99,
    meanAnomalyEpochDeg: 142.24,
    gravityG: 0.886,
    escapeVelocityKms: 21.3,
    habitabilityScore: 14,
    visualSize: 0.52,
    resources: { primary: 'crystal', secondary: 'oxygen', exotic: 'chromatic' },
  },
  {
    id: 'nasa-neptune',
    naifId: 'NAIF 899',
    systemId: 'sys-nasa-solar',
    name: 'Netuno · Ventos Supersônicos',
    subtitle: 'Gigante de Gelo · 30,11 UA · 1,14g',
    description:
      'Planeta mais distante dos oito principais: ventos supersônicos acima de 2.000 km/h e nuvens azuis de metano mapeadas pela Voyager 2.',
    nasaMissionTag: 'NASA Voyager 2 · Sistema Netuniano',
    worldClass: 'Gigante de Gelo',
    biome: 'glacial-biodome',
    weather: 'freezing',
    temperatureC: -201,
    radiationLevel: 0.3,
    toxicityLevel: 1.6,
    distanceAu: 30.11,
    orbitalPeriodDays: 60195,
    orbitalInclinationDeg: 1.77,
    eccentricity: 0.0086,
    longitudeAscendingNodeDeg: 131.78,
    argumentPeriapsisDeg: 273.19,
    meanAnomalyEpochDeg: 256.23,
    gravityG: 1.137,
    escapeVelocityKms: 23.5,
    habitabilityScore: 12,
    visualSize: 0.5,
    resources: { primary: 'crystal', secondary: 'chromatic', exotic: 'ferrite' },
  },
  {
    id: 'nasa-pluto',
    naifId: 'NAIF 999',
    systemId: 'sys-nasa-solar',
    name: 'Plutão · Sputnik Planitia',
    subtitle: 'Planeta Anão (Kuiper) · 39,48 UA · e = 0,249 · i = 17,2°',
    description:
      'Mundo do Cinturão de Kuiper fotografado de perto pela NASA New Horizons: geleiras de nitrogênio sólido em Sputnik Planitia e órbita fortemente inclinada.',
    nasaMissionTag: 'NASA New Horizons · Cinturão de Kuiper',
    worldClass: 'Planeta Anão',
    biome: 'glacial-biodome',
    weather: 'snow',
    temperatureC: -229,
    radiationLevel: 0.2,
    toxicityLevel: 0.3,
    distanceAu: 39.482,
    orbitalPeriodDays: 90560,
    orbitalInclinationDeg: 17.16,
    eccentricity: 0.2488,
    longitudeAscendingNodeDeg: 110.3,
    argumentPeriapsisDeg: 113.8,
    meanAnomalyEpochDeg: 14.53,
    gravityG: 0.063,
    escapeVelocityKms: 1.21,
    habitabilityScore: 15,
    visualSize: 0.27,
    resources: { primary: 'crystal', secondary: 'stone', exotic: 'chromatic' },
  },
  {
    id: 'nasa-trappist-1d',
    naifId: 'EXO TRAPPIST-1 d',
    systemId: 'sys-nasa-trappist1',
    name: 'TRAPPIST-1d',
    subtitle: 'Exoplaneta NASA · 0,022 UA · 4,05 dias',
    description:
      'Mundo compacto rochoso na borda interna da zona habitável da estrela anã ultrafria TRAPPIST-1.',
    nasaMissionTag: 'NASA Exoplanet Archive · JWST',
    worldClass: 'Rochoso',
    biome: 'obsidian-forge',
    weather: 'clear',
    temperatureC: 12,
    radiationLevel: 1.4,
    toxicityLevel: 0.5,
    distanceAu: 0.0223,
    orbitalPeriodDays: 4.05,
    orbitalInclinationDeg: 0.33,
    eccentricity: 0.0084,
    longitudeAscendingNodeDeg: 14.2,
    argumentPeriapsisDeg: 45.0,
    meanAnomalyEpochDeg: 35.0,
    gravityG: 0.48,
    escapeVelocityKms: 7.4,
    habitabilityScore: 74,
    visualSize: 0.38,
    resources: { primary: 'ferrite', secondary: 'crystal', exotic: 'chromatic' },
  },
  {
    id: 'nasa-trappist-1e',
    naifId: 'EXO TRAPPIST-1 e',
    systemId: 'sys-nasa-trappist1',
    name: 'TRAPPIST-1e',
    subtitle: 'Exoplaneta Habitável · 0,029 UA · 0,93g',
    description:
      'Um dos exoplanetas terrestres mais promissores catalogados pela NASA: massa e gravidade quase idênticas às da Terra em zona temperada.',
    nasaMissionTag: 'JWST · Alvo Prioritário Zona Habitável',
    worldClass: 'Exoplaneta Habitável',
    biome: 'crystal-archipelago',
    weather: 'clear',
    temperatureC: 18,
    radiationLevel: 1.1,
    toxicityLevel: 0.2,
    distanceAu: 0.0293,
    orbitalPeriodDays: 6.1,
    orbitalInclinationDeg: 0.21,
    eccentricity: 0.0051,
    longitudeAscendingNodeDeg: 28.0,
    argumentPeriapsisDeg: 108.0,
    meanAnomalyEpochDeg: 140.0,
    gravityG: 0.93,
    escapeVelocityKms: 10.5,
    habitabilityScore: 95,
    visualSize: 0.44,
    resources: { primary: 'oxygen', secondary: 'crystal', exotic: 'chromatic' },
  },
  {
    id: 'nasa-trappist-1f',
    naifId: 'EXO TRAPPIST-1 f',
    systemId: 'sys-nasa-trappist1',
    name: 'TRAPPIST-1f',
    subtitle: 'Exoplaneta Oceânico · 0,038 UA · 0,85g',
    description:
      'Mundo rico em água congelada e atmosfera espessa sob luz rubra da estrela TRAPPIST-1.',
    nasaMissionTag: 'NASA Exoplanet Archive · Spitzer/JWST',
    worldClass: 'Lua Oceânica',
    biome: 'glacial-biodome',
    weather: 'snow',
    temperatureC: -54,
    radiationLevel: 0.9,
    toxicityLevel: 0.3,
    distanceAu: 0.0385,
    orbitalPeriodDays: 9.21,
    orbitalInclinationDeg: 0.14,
    eccentricity: 0.0101,
    longitudeAscendingNodeDeg: 42.0,
    argumentPeriapsisDeg: 195.0,
    meanAnomalyEpochDeg: 255.0,
    gravityG: 0.85,
    escapeVelocityKms: 10.1,
    habitabilityScore: 68,
    visualSize: 0.42,
    resources: { primary: 'crystal', secondary: 'oxygen', exotic: 'sodium' },
  },
  {
    id: 'nasa-proxima-b',
    naifId: 'EXO Proxima Cen b',
    systemId: 'sys-nasa-proxima',
    name: 'Próxima Centauri b',
    subtitle: 'Exoplaneta Mais Próximo · 4,24 AL · 1,07g',
    description:
      'Exoplaneta rochoso confirmado na zona habitável da estrela mais próxima do Sol, com órbita compacta de 11,2 dias.',
    nasaMissionTag: 'ESO / NASA Exoplanet Catalog · 4,24 AL',
    worldClass: 'Exoplaneta Habitável',
    biome: 'bioluminescent-canopy',
    weather: 'cold_wind',
    temperatureC: 11,
    radiationLevel: 2.3,
    toxicityLevel: 0.4,
    distanceAu: 0.0485,
    orbitalPeriodDays: 11.19,
    orbitalInclinationDeg: 1.2,
    eccentricity: 0.02,
    longitudeAscendingNodeDeg: 64.0,
    argumentPeriapsisDeg: 310.0,
    meanAnomalyEpochDeg: 90.0,
    gravityG: 1.07,
    escapeVelocityKms: 11.8,
    habitabilityScore: 87,
    visualSize: 0.44,
    resources: { primary: 'chromatic', secondary: 'carbon', exotic: 'oxygen' },
  },
  {
    id: 'nasa-proxima-d',
    naifId: 'EXO Proxima Cen d',
    systemId: 'sys-nasa-proxima',
    name: 'Próxima Centauri d',
    subtitle: 'Sub-Terra Rochosa · 0,029 UA · 0,58g',
    description:
      'Planeta rochoso sub-terrestre quente próximo à estrela Próxima Centauri, rico em silicatos e metais refratários.',
    nasaMissionTag: 'NASA Exoplanet Catalog · Sub-Terra',
    worldClass: 'Rochoso',
    biome: 'obsidian-forge',
    weather: 'clear',
    temperatureC: 87,
    radiationLevel: 3.0,
    toxicityLevel: 0.7,
    distanceAu: 0.0289,
    orbitalPeriodDays: 5.12,
    orbitalInclinationDeg: 1.8,
    eccentricity: 0.04,
    longitudeAscendingNodeDeg: 112.0,
    argumentPeriapsisDeg: 155.0,
    meanAnomalyEpochDeg: 215.0,
    gravityG: 0.58,
    escapeVelocityKms: 7.9,
    habitabilityScore: 34,
    visualSize: 0.34,
    resources: { primary: 'ferrite', secondary: 'chromatic', exotic: 'stone' },
  },
];

export const NASA_EYES_SPACECRAFT_PROBES: readonly NasaSpacecraftProbe[] = [
  {
    id: 'probe-parker-solar',
    naifId: -96,
    name: 'Parker Solar Probe',
    missionClass: 'Heliofísica',
    status: 'Ativa · DSN',
    targetSystemId: 'sys-nasa-solar',
    targetBodyName: 'Sol (Coroa Solar)',
    dsnStation: 'Goldstone · DSS-14',
    keplerian: {
      semiMajorAxisAu: 0.388,
      eccentricity: 0.86,
      inclinationDeg: 3.39,
      longitudeAscendingNodeDeg: 15.0,
      argumentPeriapsisDeg: 82.0,
      meanAnomalyEpochDeg: 28.0,
      orbitalPeriodDays: 88.0,
    },
    distanceAu: 0.046,
    speedKms: 191.0,
    colorHex: 0xfacc15,
    summary: 'Sonda mais rápida já construída, mergulhando na coroa solar usando escudo térmico de carbono.',
  },
  {
    id: 'probe-jwst',
    naifId: -170,
    name: 'Telescópio James Webb (JWST)',
    missionClass: 'Observatório L2',
    status: 'Ativa · DSN',
    targetSystemId: 'sys-nasa-solar',
    targetBodyName: 'Ponto Lagrange Sol-Terra L2',
    dsnStation: 'Madrid · DSS-63',
    keplerian: {
      semiMajorAxisAu: 1.01,
      eccentricity: 0.017,
      inclinationDeg: 0.6,
      longitudeAscendingNodeDeg: -11.2,
      argumentPeriapsisDeg: 114.2,
      meanAnomalyEpochDeg: 358.2,
      orbitalPeriodDays: 365.256,
    },
    distanceAu: 1.01,
    speedKms: 29.8,
    colorHex: 0xfbbf24,
    summary: 'Espelho segmentado de ouro em órbita halo L2 observando exoplanetas TRAPPIST-1 e primeiras galáxias.',
  },
  {
    id: 'probe-juno',
    naifId: -61,
    name: 'Sonda Juno (Júpiter)',
    missionClass: 'Orbitador Planetário',
    status: 'Ativa · DSN',
    targetSystemId: 'sys-nasa-solar',
    targetBodyName: 'Júpiter',
    dsnStation: 'Goldstone · DSS-14',
    keplerian: {
      semiMajorAxisAu: 5.204,
      eccentricity: 0.049,
      inclinationDeg: 2.1,
      longitudeAscendingNodeDeg: 100.5,
      argumentPeriapsisDeg: 274.0,
      meanAnomalyEpochDeg: 21.5,
      orbitalPeriodDays: 4332.6,
    },
    distanceAu: 5.2,
    speedKms: 13.1,
    colorHex: 0x38bdf8,
    summary: 'Sonda movida a energia solar estudando campo gravitacional, auroras e interior profundo de Júpiter.',
  },
  {
    id: 'probe-europa-clipper',
    naifId: -159,
    name: 'Europa Clipper',
    missionClass: 'Orbitador Planetário',
    status: 'Cruzeiro',
    targetSystemId: 'sys-nasa-solar',
    targetBodyName: 'Europa (Júpiter)',
    dsnStation: 'Canberra · DSS-43',
    keplerian: {
      semiMajorAxisAu: 3.15,
      eccentricity: 0.42,
      inclinationDeg: 1.9,
      longitudeAscendingNodeDeg: 88.0,
      argumentPeriapsisDeg: 210.0,
      meanAnomalyEpochDeg: 145.0,
      orbitalPeriodDays: 2040.0,
    },
    distanceAu: 2.4,
    speedKms: 21.4,
    colorHex: 0x22d3ee,
    summary: 'Missão para investigar o oceano subterrâneo de Europa por dezenas de sobrevoos rasantes.',
  },
  {
    id: 'probe-psyche',
    naifId: -255,
    name: 'Sonda Psyche (16 Psyche)',
    missionClass: 'Corpos Menores',
    status: 'Cruzeiro',
    targetSystemId: 'sys-nasa-solar',
    targetBodyName: 'Asteroide Metálico 16 Psyche',
    dsnStation: 'Goldstone · DSS-14',
    keplerian: {
      semiMajorAxisAu: 2.92,
      eccentricity: 0.134,
      inclinationDeg: 3.1,
      longitudeAscendingNodeDeg: 150.2,
      argumentPeriapsisDeg: 228.0,
      meanAnomalyEpochDeg: 62.0,
      orbitalPeriodDays: 1824.0,
    },
    distanceAu: 2.55,
    speedKms: 17.9,
    colorHex: 0xc084fc,
    summary: 'Propulsão iônica Hall rumo ao asteroide metálico de ferro-níquel no Cinturão Principal.',
  },
  {
    id: 'probe-new-horizons',
    naifId: -98,
    name: 'New Horizons (Kuiper)',
    missionClass: 'Espaço Interestelar',
    status: 'Ativa · DSN',
    targetSystemId: 'sys-nasa-solar',
    targetBodyName: 'Cinturão de Kuiper',
    dsnStation: 'Canberra · DSS-43',
    keplerian: {
      semiMajorAxisAu: 44.5,
      eccentricity: 0.25,
      inclinationDeg: 14.8,
      longitudeAscendingNodeDeg: 112.0,
      argumentPeriapsisDeg: 118.0,
      meanAnomalyEpochDeg: 22.0,
      orbitalPeriodDays: 108400,
    },
    distanceAu: 61.2,
    speedKms: 13.7,
    colorHex: 0xa5f3fc,
    summary: 'Exploradora de Plutão e Arrokoth navegando agora pelo Cinturão de Kuiper exterior.',
  },
  {
    id: 'probe-voyager-1',
    naifId: -31,
    name: 'Voyager 1 (Espaço Interestelar)',
    missionClass: 'Espaço Interestelar',
    status: 'Interestelar',
    targetSystemId: 'sys-nasa-solar',
    targetBodyName: 'Heliopausa / Meio Interestelar',
    dsnStation: 'Canberra · DSS-43',
    keplerian: {
      semiMajorAxisAu: 68.0,
      eccentricity: 0.34,
      inclinationDeg: 35.7,
      longitudeAscendingNodeDeg: 178.0,
      argumentPeriapsisDeg: 265.0,
      meanAnomalyEpochDeg: 48.0,
      orbitalPeriodDays: 204000,
    },
    distanceAu: 166.4,
    speedKms: 17.0,
    colorHex: 0x34d399,
    summary: 'Objeto humano mais distante da Terra (>166 UA), medindo o plasma e raios cósmicos além da heliopausa.',
  },
];

const NASA_PALETTES: Record<BiomeArchetype, PlanetPalette> = {
  'planet-001-frontier': {
    skyTop: 0x05070d,
    skyHorizon: 0x1e293b,
    fogColor: 0x0f172a,
    ground: 0x64748b,
    groundAccent: 0x94a3b8,
    water: 0x334155,
    floraPrimary: 0x475569,
    crystalEmissive: 0x38bdf8,
    sunColor: 0xffffff,
  },
  'quarantine-metropolis': {
    skyTop: 0x16243a,
    skyHorizon: 0x3b4d63,
    fogColor: 0x263547,
    ground: 0x2b3340,
    groundAccent: 0x4b5563,
    water: 0x0e4d64,
    floraPrimary: 0x2e6f52,
    crystalEmissive: 0x38bdf8,
    sunColor: 0xfde68a,
  },
  'crystal-archipelago': {
    skyTop: 0x0f4c81,
    skyHorizon: 0x7dd3fc,
    fogColor: 0x56a3c7,
    ground: 0x3f6a58,
    groundAccent: 0x769478,
    water: 0x0369a1,
    floraPrimary: 0x15803d,
    crystalEmissive: 0x38bdf8,
    sunColor: 0xfef9c3,
  },
  'toxic-mire': {
    skyTop: 0x422006,
    skyHorizon: 0xd97706,
    fogColor: 0x92400e,
    ground: 0x78350f,
    groundAccent: 0xb45309,
    water: 0xf59e0b,
    floraPrimary: 0xfbbf24,
    crystalEmissive: 0xfde047,
    sunColor: 0xfef3c7,
  },
  'glacial-biodome': {
    skyTop: 0x0b172a,
    skyHorizon: 0xbae6fd,
    fogColor: 0x7dd3fc,
    ground: 0xe2e8f0,
    groundAccent: 0x94a3b8,
    water: 0x0284c7,
    floraPrimary: 0x0ea5e9,
    crystalEmissive: 0x38bdf8,
    sunColor: 0xf8fafc,
  },
  'obsidian-forge': {
    skyTop: 0x2d100a,
    skyHorizon: 0xc26d4a,
    fogColor: 0x9a4e32,
    ground: 0x9c4d32,
    groundAccent: 0xc46d49,
    water: 0x7c2d12,
    floraPrimary: 0xea580c,
    crystalEmissive: 0xfb923c,
    sunColor: 0xfed7aa,
  },
  'bioluminescent-canopy': {
    skyTop: 0x26081a,
    skyHorizon: 0x70264c,
    fogColor: 0x4a1936,
    ground: 0x3b1d36,
    groundAccent: 0x6b2c5a,
    water: 0x0e7490,
    floraPrimary: 0xf472b6,
    crystalEmissive: 0xfb7185,
    sunColor: 0xfda4af,
  },
};

export function buildNasaRealSystems(
  universeNode?: UniverseGenealogyNode,
): { systems: StarSystemDefinition[]; planets: PlanetDefinition[] } {
  const uIdentity = universeNode?.identity ?? createCosmicIdentity('universe', 'alfa-001');
  const uNumber = (universeNode?.generationDepth ?? 0) + 1;
  const gSlot = universeNode ? `nasa-${universeNode.branchPolarization}` : 'nasa-via-lactea';
  const galaxyIdentity = createCosmicIdentity('galaxy', gSlot, uIdentity);

  const systems: StarSystemDefinition[] = [];
  const allPlanets: PlanetDefinition[] = [];

  NASA_REAL_SYSTEM_SPECS.forEach((sysSpec, sysIdx) => {
    const sysIdentity = createCosmicIdentity('system', sysSpec.id, galaxyIdentity);
    const starIdentity = createCosmicIdentity('star', `${sysSpec.id}-star`, sysIdentity);
    const sysSeed64 = encodeAddress64({
      galaxyIndex: universeNode?.generationDepth ?? 0,
      voxelX: sysSpec.coordinates.x,
      voxelY: sysSpec.coordinates.y,
      voxelZ: sysSpec.coordinates.z,
      systemIndex: 900 + sysIdx,
      bodySlot: 0,
    });

    const bodies = NASA_REAL_BODY_SPECS.filter((b) => b.systemId === sysSpec.id);
    const systemPlanets: PlanetDefinition[] = [];

    bodies.forEach((b, pIdx) => {
      const pIdentity = createCosmicIdentity('planet', b.id, starIdentity);
      const nodeIdentity = b.isMoon
        ? createCosmicIdentity('moon', `${b.id}-orbit`, pIdentity)
        : pIdentity;
      const desc = createCosmicGenerationDescriptor(nodeIdentity, 'v1');
      const bodySeed64 = sysSeed64 | BigInt(pIdx & 0xf);
      const hex64 = formatSeed64Hex(bodySeed64);
      const glyphAddress = hex64.slice(4, 16);

      const keplerian: KeplerianElements = {
        semiMajorAxisAu: b.distanceAu,
        eccentricity: b.eccentricity,
        inclinationDeg: b.orbitalInclinationDeg,
        longitudeAscendingNodeDeg: b.longitudeAscendingNodeDeg,
        argumentPeriapsisDeg: b.argumentPeriapsisDeg,
        meanAnomalyEpochDeg: b.meanAnomalyEpochDeg,
        orbitalPeriodDays: b.orbitalPeriodDays,
      };
      const orbitMetrics = computeOrbitSummaryMetrics(keplerian, sysSpec.stellarMassSolar);

      const planet: PlanetDefinition = {
        id: b.id,
        systemId: sysSpec.id,
        galaxyId: galaxyIdentity.id,
        universeId: uIdentity.id,
        universeLayer: 'nasa-real',
        cosmicIdentity: nodeIdentity,
        compactCode: formatCompactCosmicCode({
          universeIndex: uNumber,
          galaxyIndex: 1,
          systemIndex: 100 + sysIdx,
          planetIndex: pIdx + 1,
          ...(b.isMoon ? { moonIndex: 1 } : {}),
        }),
        seed128: desc.seed,
        seed64: hex64,
        bodiesInSystem: bodies.length,
        naifId: b.naifId,
        keplerian,
        perihelionAu: orbitMetrics.perihelionAu,
        aphelionAu: orbitMetrics.aphelionAu,
        meanOrbitalVelocityKms: orbitMetrics.meanVelocityKms,
        name: b.name,
        subtitle: b.subtitle,
        description: b.description,
        glyphAddress,
        biome: b.biome,
        worldClass: b.worldClass,
        availability: 'playable',
        spawn: { x: 0, z: 8 },
        shipLandingPad: { x: 8, z: 3 },
        portalPosition: { x: -16, z: -13 },
        seed: parseInt(hex64.slice(8, 16), 16) >>> 0,
        weather: b.weather,
        temperatureC: b.temperatureC,
        radiationLevel: b.radiationLevel,
        toxicityLevel: b.toxicityLevel,
        sentinelActivity: 'Passivo',
        civilizationEra: b.id === 'nasa-earth' ? 'Metrópole' : 'Posto Avançado',
        resources: b.resources,
        palette: NASA_PALETTES[b.biome],
        orbitRadius: 2.0 + pIdx * 1.15,
        orbitSpeed: 0.34 / (1 + pIdx * 0.32),
        planetRadius: b.visualSize,
        distanceAu: b.distanceAu,
        orbitalPeriodDays: b.orbitalPeriodDays,
        orbitalInclinationDeg: b.orbitalInclinationDeg,
        gravityG: b.gravityG,
        escapeVelocityKms: b.escapeVelocityKms,
        habitabilityScore: b.habitabilityScore,
        nasaMissionTag: b.nasaMissionTag,
        isMoon: b.isMoon,
        parentPlanetName: b.parentPlanetName,
      };
      systemPlanets.push(planet);
    });
    const starProfile = generateStarProfile(sysSeed64, {
      spectralClass: sysSpec.spectralClass,
      massSolar: sysSpec.stellarMassSolar,
      luminositySolar: sysSpec.stellarLuminosityLsun,
      effectiveTempK: sysSpec.spectralTempK,
      starColorHex: sysSpec.starColor,
    });

    const sysObj: StarSystemDefinition = {
      id: sysSpec.id,
      galaxyId: galaxyIdentity.id,
      universeLayer: 'nasa-real',
      cosmicIdentity: sysIdentity,
      seed64: formatSeed64Hex(sysSeed64),
      naifId: sysSpec.naifId,
      name: sysSpec.name,
      spectralClass: sysSpec.spectralClass,
      spectralTempK: sysSpec.spectralTempK,
      starColor: sysSpec.starColor,
      coordinates: sysSpec.coordinates,
      economyType: 'Científica',
      economyTier: 'Próspera',
      conflictLevel: 'Tranquilo',
      dominantFaction: sysSpec.dominantFaction,
      planets: [],
      warpDistanceLy: sysSpec.warpDistanceLy,
      stellarLuminosityLsun: sysSpec.stellarLuminosityLsun,
      habitableZoneAu: computeHabitableZoneAu(sysSpec.stellarLuminosityLsun),
      distanceFromEarthLy: sysSpec.distanceFromEarthLy,
      starProfile,
      lunarSystemSignature: `${starProfile.orbitArchitectureLabel} · ${starProfile.lunarArchitectureLabel}`,
    };

    for (const rawP of systemPlanets) {
      const enriched = enrichPlanetWithCausalScience(rawP, sysObj);
      sysObj.planets.push(enriched);
      allPlanets.push(enriched);
    }

    systems.push(sysObj);
  });

  return { systems, planets: allPlanets };
}

export interface OrbitalMissionPlan {
  /** Delta-v disponível pela equação de Tsiolkovsky (m/s). */
  availableDeltaVMs: number;
  /** Delta-v requerido para decolagem, transferência orbital e pouso (m/s). */
  requiredDeltaVMs: number;
  /** Massa total atual com propelente (toneladas). */
  wetMassTons: number;
  /** Impulso específico efetivo (s). */
  ispSeconds: number;
  /** Custo percentual de combustível da missão (% do tanque). */
  fuelCostPct: number;
  /** Balanço de geração dos painéis solares no destino (Watts). */
  solarPowerWatts: number;
  /** Latência de sinal Deep Space Network (segundos ida). */
  commLatencySec: number;
  /** Eficiência da janela orbital atual (65%..100%). */
  launchWindowEfficiencyPct: number;
  /** Se a transferência exige salto interestelar (núcleo hiperpropulsor ou portal). */
  isInterstellar: boolean;
  feasible: boolean;
  statusMessage: string;
}

/**
 * Calcula orçamento físico real de missão espacial (Tsiolkovsky + transferência orbital + energia + DSN)
 * inspirado em NASA Space Apps e Kerbal Space Program.
 */
export function calculateOrbitalMissionPlan(params: {
  origin: PlanetDefinition;
  destination: PlanetDefinition;
  originSystem: StarSystemDefinition;
  destinationSystem: StarSystemDefinition;
  spacecraft: SpacecraftState;
  viaPortal?: boolean;
  epochMs?: number;
}): OrbitalMissionPlan {
  const { origin, destination, originSystem, destinationSystem, spacecraft, viaPortal } = params;
  const hasThruster = spacecraft.unlockedTechIds.includes('ship-thruster-mk1');
  const hasHyperdrive = spacecraft.unlockedTechIds.includes('hyperdrive-core');
  const hasCargo = spacecraft.unlockedTechIds.includes('cargo-manifold');
  const hasSolar = spacecraft.unlockedTechIds.includes('cowila-solar-truss') || hasCargo;

  const dryMassTons = hasThruster ? 36 : 42;
  const maxPropellantTons = hasCargo ? 96 : 68;
  const propellantTons = (Math.max(0, spacecraft.fuel) / 100) * maxPropellantTons;
  const wetMassTons = Number((dryMassTons + propellantTons).toFixed(1));
  const ispSeconds = 345 + (hasThruster ? 115 : 0) + (hasHyperdrive ? 260 : 0);

  // Equação de Tsiolkovsky: Δv = Isp * g0 * ln(m0 / mf)
  const g0 = 9.80665;
  const availableDeltaVMs = Math.round(
    ispSeconds * g0 * Math.log(Math.max(1.01, (dryMassTons + propellantTons) / dryMassTons)),
  );

  const sameSystem = originSystem.id === destinationSystem.id;
  const isInterstellar = !sameSystem;

  const originEsc = origin.escapeVelocityKms ?? (origin.isMoon ? 2.4 : 7.8);
  const destEsc = destination.escapeVelocityKms ?? (destination.isMoon ? 2.2 : 7.2);
  const auDelta = Math.abs((destination.distanceAu ?? 1.2) - (origin.distanceAu ?? 1.0));
  const incDelta = Math.abs((destination.orbitalInclinationDeg ?? 1.5) - (origin.orbitalInclinationDeg ?? 0.5));

  // Janela orbital baseada na fase temporal das órbitas (65%..100%)
  const phaseAngle = ((params.epochMs ?? 120000) / 18000) + auDelta * 0.8;
  const launchWindowEfficiencyPct = Math.round(82 + Math.cos(phaseAngle) * 18);
  const windowPenaltyFactor = 1 + (100 - launchWindowEfficiencyPct) * 0.004;

  // Transferência simplificada Hohmann + mudança de plano + captura
  const hohmannMs = Math.round((780 + Math.sqrt(auDelta + 0.12) * 1450 + incDelta * 45) * windowPenaltyFactor);
  const launchBurnMs = Math.round(originEsc * 180);
  const captureBurnMs = Math.round(destEsc * 140);

  const requiredDeltaVMs = viaPortal
    ? 420
    : sameSystem
      ? Math.round((launchBurnMs + hohmannMs + captureBurnMs) * 0.45)
      : Math.round((launchBurnMs + 2800 + captureBurnMs) * (hasHyperdrive ? 0.65 : 1.0));

  const fuelCostPct = viaPortal
    ? 4
    : Math.min(48, Math.max(4, Math.round(requiredDeltaVMs / (hasThruster ? 195 : 145))));

  const destLum = destinationSystem.stellarLuminosityLsun ?? 1.0;
  const destAu = Math.max(0.02, destination.distanceAu ?? 1.0);
  const basePanelWatts = hasSolar ? 4600 : 2400;
  // Lei do inverso do quadrado com piso de RTG nuclear (520W) para luas externas
  const solarPowerWatts = Math.round(
    520 + Math.min(18000, (basePanelWatts * destLum) / Math.max(0.15, destAu * destAu)),
  );

  // Latência DSN (1 UA ≈ 499s à velocidade da luz)
  const earthLy = destinationSystem.distanceFromEarthLy ?? destinationSystem.warpDistanceLy ?? 0;
  const commLatencySec =
    earthLy > 0.01
      ? Math.round(earthLy * 31_557_600)
      : Math.round(destAu * 499.005);

  const hasEnoughFuel = spacecraft.fuel >= fuelCostPct;
  const hasEnoughDv = availableDeltaVMs >= requiredDeltaVMs || Boolean(viaPortal);
  const hasWarpIfNeeded = !isInterstellar || Boolean(viaPortal) || hasHyperdrive || spacecraft.warpCharges > 0;

  let feasible = true;
  let statusMessage = 'Órbita nominal e Δv suficiente para transferência.';
  if (!hasEnoughFuel) {
    feasible = false;
    statusMessage = `Combustível insuficiente (${Math.round(spacecraft.fuel)}% < ${fuelCostPct}%). Reabasteça a nave.`;
  } else if (!hasEnoughDv) {
    feasible = false;
    statusMessage = `Δv insuficiente (${availableDeltaVMs} < ${requiredDeltaVMs} m/s). Instale propulsor ou abasteça.`;
  } else if (!hasWarpIfNeeded) {
    feasible = false;
    statusMessage = 'Salto interestelar requer Carga de Dobra, Portal de Glifos ou Núcleo Hiperpropulsor.';
  }

  return {
    availableDeltaVMs,
    requiredDeltaVMs,
    wetMassTons,
    ispSeconds,
    fuelCostPct,
    solarPowerWatts,
    commLatencySec,
    launchWindowEfficiencyPct,
    isInterstellar,
    feasible,
    statusMessage,
  };
}

export function formatDsnLatency(seconds: number): string {
  if (seconds < 120) return `${seconds}s (DSN)`;
  if (seconds < 7200) return `${(seconds / 60).toFixed(1)} min-luz`;
  const years = seconds / 31_557_600;
  if (years >= 1) return `${years.toFixed(1)} anos-luz`;
  return `${(seconds / 3600).toFixed(1)} h-luz`;
}
