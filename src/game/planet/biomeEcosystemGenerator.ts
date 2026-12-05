/**
 * Módulo 7 & 8 — Gerador de Biomas, Paleta Física & Biosfera Probabilística.
 * Seleciona bioma e classe do mundo exclusivamente a partir das condições estelares,
 * climáticas, atmosféricas e hidrológicas, e gera espécies adaptadas (ou mundo estéril).
 */

import type {
  AtmosphereProfile,
  BiomeArchetype,
  BiosphereProfile,
  BiosphereSpeciesKind,
  ClimateProfile,
  GeologyHydrologyProfile,
  PlanetPalette,
  PlanetPhysicalProfile,
  ProceduralSpeciesEntry,
  StarProfile,
  WeatherState,
  WorldClass,
} from '../expansion/contracts';

function frac(hash: bigint, shift: bigint): number {
  return Number((hash >> shift) & 0xfffn) / 4095;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export interface BiomeBiosphereResult {
  worldClass: WorldClass;
  biome: BiomeArchetype;
  weather: WeatherState;
  palette: PlanetPalette;
  radiationLevel: number;
  toxicityLevel: number;
  biosphere: BiosphereProfile;
}

const PLANT_ROOTS = ['Briófita', 'Samambaia', 'Gramínea', 'Heliófita', 'Alga Prismática', 'Líquen'];
const TREE_ROOTS = ['Sequoia Etérea', 'Pinheiro Estelar', 'Mangue Cristalino', 'Baobá Dourado', 'Cedro Azul'];
const FUNGUS_ROOTS = ['Micélio Luminescente', 'Cogumelo de Basalto', 'Esporo Nebular', 'Trufa Térmica'];
const LAND_ROOTS = ['Cervídeo Ágil', 'QuadrúpedeBlindado', 'Herbívoro Sismográfico', 'Lêmure Silvestre', 'Felino de Tundra'];
const FLY_ROOTS = ['Arraia Atmosférica', 'Planador Oceânico', 'Pássaro-Vela', 'Libélula de Alta Pressão'];
const AQUA_ROOTS = ['Leviatã Filtrador', 'Cardume Bioluminescente', 'Nautilus Abissal', 'Enguia Térmica'];
const SUB_ROOTS = ['Toupeira Cega de Quartzo', 'Anfíbio Cavernícola', 'Verme Geofágico'];
const EXT_ROOTS = ['Arqueia Quimiossintética', 'Termófilo Sulfuroso', 'Criobactéria Subglacial', 'Radiotrófico Mineral'];

const SUFFIXES = ['Alfa', 'Boreal', 'Austral', 'Prismática', 'de Maré', 'Silicática', 'Orbital', 'Termal'];

function makeSpeciesName(root: string, hash: bigint, salt: number): string {
  const idx = Number((hash >> BigInt((salt * 7) % 44)) % BigInt(SUFFIXES.length));
  return `${root} ${SUFFIXES[idx]}`;
}

export function generateBiomeAndBiosphere(params: {
  bodyHash: bigint;
  star: StarProfile;
  distanceAu: number;
  habitableZoneAu: { inner: number; outer: number };
  physical: PlanetPhysicalProfile;
  atmosphere: AtmosphereProfile;
  climate: ClimateProfile;
  geology: GeologyHydrologyProfile;
  isMoon: boolean;
  moonFlavor?: 'ice-ocean' | 'volcanic-io' | 'dry-cratered' | 'captured';
  preferredBiome?: BiomeArchetype;
  preferredWorldClass?: WorldClass;
  isCanonicalWorld?: boolean;
  overrideBiosphere?: Partial<BiosphereProfile>;
}): BiomeBiosphereResult {
  const {
    bodyHash,
    star,
    distanceAu,
    habitableZoneAu,
    physical,
    atmosphere,
    climate,
    geology,
    isMoon,
    moonFlavor,
    preferredBiome,
    preferredWorldClass,
    isCanonicalWorld,
    overrideBiosphere,
  } = params;

  const tC = climate.surfaceMeanTempC;
  const pBar = atmosphere.pressureBar;
  const inHabitableZone =
    distanceAu >= habitableZoneAu.inner * 0.88 && distanceAu <= habitableZoneAu.outer * 1.12;
  const habitableZoneStatus: BiosphereProfile['habitableZoneStatus'] =
    distanceAu < habitableZoneAu.inner * 0.88
      ? 'Zona Quente (Interna)'
      : distanceAu > habitableZoneAu.outer * 1.12
        ? 'Zona Fria (Externa)'
        : 'Zona Habitável';

  // 1. Classe do Mundo
  let worldClass: WorldClass = 'Rochoso';
  if (preferredWorldClass) {
    worldClass = preferredWorldClass;
  } else if (physical.isGasGiant) {
    worldClass = physical.internalComposition === 'Criogênico-Gelo' ? 'Gigante de Gelo' : 'Gigante Gasoso';
  } else if (isMoon && (geology.oceanCoveragePct >= 35 || moonFlavor === 'ice-ocean')) {
    worldClass = 'Lua Oceânica';
  } else if (physical.massEarth < 0.08) {
    worldClass = 'Planeta Anão';
  } else if (tC >= 95 || (geology.volcanismIndex >= 0.72 && !geology.liquidWaterPossible)) {
    worldClass = 'Deserto Vulcânico';
  } else if (tC <= -22 || geology.iceCoveragePct >= 50) {
    worldClass = 'Criogênico';
  } else if (geology.liquidWaterPossible && pBar >= 0.25 && tC >= -6 && tC <= 45) {
    worldClass = 'Exoplaneta Habitável';
  }

  // 2. Níveis de radiação e toxicidade derivados fisicamente
  const radiationLevel = Number(
    clamp(
      (star.flareActivityIndex * 0.8 + (distanceAu < habitableZoneAu.inner ? 0.35 : 0.05)) *
        (1 - atmosphere.radiationShieldingPct / 115),
      0.02,
      0.98,
    ).toFixed(2),
  );
  const toxicityLevel = Number(
    clamp(
      (atmosphere.gases.co2 > 0.35 ? 0.45 : atmosphere.gases.co2 * 0.8) +
        (atmosphere.gases.methane > 0.03 ? 0.28 : 0) +
        (atmosphere.precipitationKind === 'Chuva Ácida' ? 0.32 : 0),
      0.02,
      0.96,
    ).toFixed(2),
  );

  // 3. Bioma coerente com clima, água, vulcanismo e atmosfera
  let biome: BiomeArchetype = 'planet-001-frontier';
  if (preferredBiome) {
    biome = preferredBiome;
  } else if (physical.isGasGiant) {
    biome = physical.internalComposition === 'Criogênico-Gelo' ? 'glacial-biodome' : 'toxic-mire';
  } else if (tC >= 95 || geology.volcanismIndex >= 0.75) {
    biome = 'obsidian-forge';
  } else if (tC <= -18 || geology.iceCoveragePct >= 48) {
    biome = 'glacial-biodome';
  } else if (geology.oceanCoveragePct >= 52 && geology.liquidWaterPossible) {
    biome = 'crystal-archipelago';
  } else if (toxicityLevel >= 0.52 || atmosphere.precipitationKind === 'Chuva Ácida') {
    biome = 'toxic-mire';
  } else if (atmosphere.gases.oxygen >= 0.14 && geology.liquidWaterPossible && climate.humidityPct >= 55) {
    biome = frac(bodyHash, 10n) > 0.48 ? 'bioluminescent-canopy' : 'planet-001-frontier';
  } else {
    biome = 'planet-001-frontier';
  }

  // 4. Clima / Tempo superficial
  let weather: WeatherState = 'clear';
  if (pBar < 0.015) {
    weather = tC < -20 ? 'freezing' : 'clear';
  } else if (atmosphere.precipitationKind === 'Chuva Ácida') {
    weather = atmosphere.stormIntensityPct > 55 ? 'acid_rain' : 'acid_warning';
  } else if (tC <= -24) {
    weather = atmosphere.windSpeedKmh > 65 ? 'freezing' : 'snow';
  } else if (tC <= 1) {
    weather = atmosphere.cloudCoverPct > 45 ? 'snow' : 'cold_wind';
  } else if (atmosphere.precipitationKind === 'Chuva Líquida' && atmosphere.stormIntensityPct > 45) {
    weather = 'rain';
  }

  // 5. Habitabilidade (0..100) vs Probabilidade de Vida (0..1) — separadas cientificamente
  const limitingFactors: string[] = [];
  if (physical.isGasGiant) limitingFactors.push('Ausência de superfície sólida (gigante fluido)');
  if (pBar < 0.05) limitingFactors.push('Atmosfera extremamente rarefeita / vácuo');
  if (tC > 90) limitingFactors.push(`Calor extremo (${tC.toFixed(0)}°C) desnatura biomoléculas`);
  if (tC < -45) limitingFactors.push(`Criogenia severa (${tC.toFixed(0)}°C) congela solventes superficiais`);
  if (!geology.liquidWaterPossible && !physical.isGasGiant) {
    limitingFactors.push('Sem água líquida estável na superfície');
  }
  if (radiationLevel > 0.55) limitingFactors.push('Radiação estelar elevada');
  if (toxicityLevel > 0.55) limitingFactors.push('Atmosfera ácida ou rica em gases tóxicos');

  let habitabilityScore = 0;
  if (physical.isGasGiant) {
    habitabilityScore = Math.round(4 + frac(bodyHash, 16n) * 8);
  } else {
    const tempScore = clamp(1 - Math.abs(tC - 16) / 85, 0, 1) * 34;
    const pressureScore = pBar >= 0.25 && pBar <= 4.5 ? 22 : clamp(pBar / 0.25, 0, 1) * 14;
    const waterScore = geology.liquidWaterPossible ? 24 : isMoon && moonFlavor === 'ice-ocean' ? 8 : 0;
    const shieldScore = clamp(1 - radiationLevel, 0, 1) * 10 + clamp(1 - toxicityLevel, 0, 1) * 10;
    habitabilityScore = Math.round(clamp(tempScore + pressureScore + waterScore + shieldScore, 2, 98));
  }
  if (overrideBiosphere?.habitabilityScore !== undefined) {
    habitabilityScore = overrideBiosphere.habitabilityScore;
  }

  // Probabilidade de vida inclui nichos extremófilos / subsuperficiais
  let lifeProbability = 0.02;
  if (physical.isGasGiant) {
    lifeProbability = 0.02 + frac(bodyHash, 22n) * 0.04;
  } else if (geology.liquidWaterPossible && tC >= -12 && tC <= 78 && pBar >= 0.05) {
    lifeProbability = clamp(0.45 + (habitabilityScore / 100) * 0.52, 0.25, 0.98);
  } else if (isMoon && moonFlavor === 'ice-ocean' && physical.geologicalActivity > 0.22) {
    lifeProbability = 0.58;
  } else if (pBar >= 0.03 && tC >= -65 && tC <= 135 && geology.caveNetworkRichness > 0.45) {
    lifeProbability = clamp(0.14 + geology.caveNetworkRichness * 0.22, 0.08, 0.42);
  } else {
    lifeProbability = clamp(0.01 + frac(bodyHash, 24n) * 0.04, 0.01, 0.06);
  }
  lifeProbability = Number((overrideBiosphere?.lifeProbability ?? lifeProbability).toFixed(2));

  const lifeRoll = frac(bodyHash, 30n);
  const lifeExists =
    overrideBiosphere?.lifeExists ??
    (!physical.isGasGiant && (isCanonicalWorld || lifeRoll <= lifeProbability));

  // 6. Espécies geradas com validação ecológica estrita
  const species: ProceduralSpeciesEntry[] = [];
  if (lifeExists && !physical.isGasGiant) {
    const complexSurfaceAllowed =
      geology.liquidWaterPossible && pBar >= 0.15 && tC >= -18 && tC <= 65 && toxicityLevel < 0.72;

    if (complexSurfaceAllowed) {
      if (geology.oceanCoveragePct < 90) {
        species.push({
          id: `sp-${bodyHash.toString(16).slice(-6)}-planta`,
          name: makeSpeciesName(PLANT_ROOTS[Number(bodyHash % BigInt(PLANT_ROOTS.length))], bodyHash, 1),
          kind: 'planta',
          habitat: geology.oceanCoveragePct > 65 ? 'Ilhotas e costões úmidos' : 'Planícies temperadas',
          diet: 'Fotossíntese estelar',
          tempRangeC: [Math.round(tC - 18), Math.round(tC + 22)],
          waterNeed: 'Moderada',
          adaptation: star.effectiveTempK < 4200 ? 'Pigmentos escuros para luz vermelha' : 'Clorofila de espectro amplo',
        });
      }

      if (geology.oceanCoveragePct < 78 && pBar >= 0.35 && tC >= -6 && tC <= 48 && atmosphere.windSpeedKmh < 140) {
        species.push({
          id: `sp-${bodyHash.toString(16).slice(-6)}-arvore`,
          name: makeSpeciesName(TREE_ROOTS[Number((bodyHash >> 4n) % BigInt(TREE_ROOTS.length))], bodyHash, 2),
          kind: 'arvore',
          habitat: 'Florestas continentais e vales fluviais',
          diet: 'Fotossíntese e absorção mineral',
          tempRangeC: [Math.round(tC - 14), Math.round(tC + 18)],
          waterNeed: 'Moderada',
          adaptation: physical.gravityG > 1.35 ? 'Tronco baixo reforçado contra gravidade alta' : 'Copa ampla captadora de luz',
        });
      }

      if (geology.oceanCoveragePct >= 18) {
        species.push({
          id: `sp-${bodyHash.toString(16).slice(-6)}-aquatico`,
          name: makeSpeciesName(AQUA_ROOTS[Number((bodyHash >> 8n) % BigInt(AQUA_ROOTS.length))], bodyHash, 3),
          kind: 'aquatico',
          habitat: geology.oceanCoveragePct >= 65 ? 'Oceano global e fossas pelágicas' : 'Mares e bacias oceânicas',
          diet: 'Fitoplâncton e filtração orgânica',
          tempRangeC: [-2, 46],
          waterNeed: 'Total (Aquática)',
          adaptation: 'Bexiga hidrostática regulada à pressão oceânica',
        });
      }

      if (geology.oceanCoveragePct < 82 && atmosphere.gases.oxygen >= 0.08) {
        species.push({
          id: `sp-${bodyHash.toString(16).slice(-6)}-terrestre`,
          name: makeSpeciesName(LAND_ROOTS[Number((bodyHash >> 12n) % BigInt(LAND_ROOTS.length))], bodyHash, 4),
          kind: 'terrestre',
          habitat: 'Savanas, bosques e encostas continentais',
          diet: 'Herbívoro / Onívoro',
          tempRangeC: [Math.round(tC - 16), Math.round(tC + 20)],
          waterNeed: 'Moderada',
          adaptation:
            physical.gravityG > 1.4
              ? 'Musculatura densa e seis apoios'
              : 'Metabolismo termorregulador sazonal',
        });
      }

      if (pBar >= 0.45 && atmosphere.airDensityKgM3 >= 0.4) {
        species.push({
          id: `sp-${bodyHash.toString(16).slice(-6)}-voador`,
          name: makeSpeciesName(FLY_ROOTS[Number((bodyHash >> 16n) % BigInt(FLY_ROOTS.length))], bodyHash, 5),
          kind: 'voador',
          habitat: 'Correntes aéreas e falésias costeiras',
          diet: 'Insetívoro / Planador aeróbico',
          tempRangeC: [Math.round(tC - 15), Math.round(tC + 22)],
          waterNeed: 'Baixa',
          adaptation: `Envergadura calibrada para densidade do ar (${atmosphere.airDensityKgM3.toFixed(2)} kg/m³)`,
        });
      }

      if (geology.caveNetworkRichness >= 0.35 || biome === 'bioluminescent-canopy') {
        species.push({
          id: `sp-${bodyHash.toString(16).slice(-6)}-fungo`,
          name: makeSpeciesName(FUNGUS_ROOTS[Number((bodyHash >> 20n) % BigInt(FUNGUS_ROOTS.length))], bodyHash, 6),
          kind: 'fungo',
          habitat: 'Sub-bosques úmidos e grutas minerais',
          diet: 'Decompositor simbiótico',
          tempRangeC: [-5, 52],
          waterNeed: 'Baixa',
          adaptation: 'Bioluminescência para atração de dispersores',
        });
      }
    } else {
      // Nichos extremos / subsuperficiais sem florestas ou árvores superficiais impossíveis
      if (isMoon && moonFlavor === 'ice-ocean') {
        species.push({
          id: `sp-${bodyHash.toString(16).slice(-6)}-aquatico-sub`,
          name: makeSpeciesName(AQUA_ROOTS[Number((bodyHash >> 8n) % BigInt(AQUA_ROOTS.length))], bodyHash, 3),
          kind: 'aquatico',
          habitat: 'Oceano líquido subsuperficial sob crosta glacial',
          diet: 'Quimiossíntese hidrotermal',
          tempRangeC: [-4, 38],
          waterNeed: 'Total (Aquática)',
          adaptation: 'Ecolocalização em escuridão abissal',
        });
      }
      if (geology.caveNetworkRichness >= 0.4) {
        species.push({
          id: `sp-${bodyHash.toString(16).slice(-6)}-sub`,
          name: makeSpeciesName(SUB_ROOTS[Number((bodyHash >> 24n) % BigInt(SUB_ROOTS.length))], bodyHash, 7),
          kind: 'subterraneo',
          habitat: 'Redes de cavernas geotérmicas protegidas',
          diet: 'Tapetes microbianos litotróficos',
          tempRangeC: [-15, 65],
          waterNeed: 'Baixa',
          adaptation: 'Isolamento contra radiação superficial',
        });
      }
      species.push({
        id: `sp-${bodyHash.toString(16).slice(-6)}-ext`,
        name: makeSpeciesName(EXT_ROOTS[Number((bodyHash >> 28n) % BigInt(EXT_ROOTS.length))], bodyHash, 8),
        kind: 'extremofilo',
        habitat: 'Fendas minerais e fontes hidrotermais/criovulcânicas',
        diet: 'Quimiolitotrofia (enxofre/ferro/metano)',
        tempRangeC: [Math.round(Math.min(-60, tC - 20)), Math.round(Math.max(120, tC + 30))],
        waterNeed: 'Nenhuma',
        adaptation: 'Membrana lipídica resistente a extremos térmicos e radiação',
      });
    }
  }

  const finalSpecies = overrideBiosphere?.species ?? species;
  const biodiversityIndex = Number(
    (
      overrideBiosphere?.biodiversityIndex ??
      (lifeExists ? clamp(finalSpecies.length / 6, 0.08, 1) : 0)
    ).toFixed(2),
  );

  // 7. Paleta 3D derivada fisicamente
  let ground = 0x5c5346;
  let groundAccent = 0x857863;
  let water = 0x1e6091;
  let floraPrimary = 0x38a169;
  let crystalEmissive = 0x38bdf8;

  if (physical.isGasGiant) {
    ground = physical.internalComposition === 'Criogênico-Gelo' ? 0x1e40af : 0x9a3412;
    groundAccent = physical.internalComposition === 'Criogênico-Gelo' ? 0x38bdf8 : 0xf59e0b;
    water = ground;
    floraPrimary = groundAccent;
    crystalEmissive = groundAccent;
  } else if (biome === 'obsidian-forge') {
    ground = 0x261d22;
    groundAccent = 0x7c2d12;
    water = 0xea580c;
    floraPrimary = 0xfb923c;
    crystalEmissive = 0xf97316;
  } else if (biome === 'glacial-biodome') {
    ground = 0xcbd5e1;
    groundAccent = 0x64748b;
    water = 0x0284c7;
    floraPrimary = 0x5eead4;
    crystalEmissive = 0x67e8f9;
  } else if (biome === 'crystal-archipelago') {
    ground = 0xd6b888;
    groundAccent = 0x4d9078;
    water = 0x0e7490;
    floraPrimary = 0x10b981;
    crystalEmissive = 0x22d3ee;
  } else if (biome === 'toxic-mire') {
    ground = 0x3f4f2b;
    groundAccent = 0x6b705c;
    water = 0x84cc16;
    floraPrimary = 0xa3e635;
    crystalEmissive = 0xbef264;
  } else if (biome === 'bioluminescent-canopy') {
    ground = 0x1f3a3d;
    groundAccent = 0x315c58;
    water = 0x0f766e;
    floraPrimary = 0x2dd4bf;
    crystalEmissive = 0xc084fc;
  } else {
    ground = lifeExists ? 0x3f623d : 0x645d55;
    groundAccent = lifeExists ? 0x6b8e4e : 0x8c8276;
    water = geology.liquidWaterPossible ? 0x1d4ed8 : 0x475569;
    floraPrimary = star.effectiveTempK < 4000 ? 0x991b1b : 0x22c55e;
    crystalEmissive = star.starColorHex;
  }

  const palette: PlanetPalette = {
    skyTop: atmosphere.skyTopHex,
    skyHorizon: atmosphere.skyHorizonHex,
    fogColor: atmosphere.fogColorHex,
    ground,
    groundAccent,
    water,
    floraPrimary,
    crystalEmissive,
    sunColor: star.starColorHex,
  };

  return {
    worldClass,
    biome,
    weather,
    palette,
    radiationLevel,
    toxicityLevel,
    biosphere: {
      inHabitableZone,
      habitableZoneStatus,
      habitabilityScore,
      lifeProbability,
      lifeExists,
      biodiversityIndex,
      species: finalSpecies,
      limitingFactors,
      ...overrideBiosphere,
    },
  };
}
