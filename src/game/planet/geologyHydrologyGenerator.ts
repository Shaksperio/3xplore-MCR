/**
 * Módulo 6 — Gerador de Geologia, Hidrologia & Recursos Minerais.
 * Verifica o diagrama de fase da água líquida com base em pressão e temperatura,
 * calcula oceanos, gelo, continentes, tectônica, vulcanismo, crateras, cânions,
 * cavernas e deriva os recursos minerais coerentes.
 */

import type {
  AtmosphereProfile,
  ClimateProfile,
  GeologyHydrologyProfile,
  PlanetPhysicalProfile,
  PlanetResourceProfile,
  ResourceId,
} from '../expansion/contracts';
import type { UniqueSystemOrbitalSlot } from '../universe/starGenerator';

function frac(hash: bigint, shift: bigint): number {
  return Number((hash >> shift) & 0xfffn) / 4095;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function generateGeologyAndHydrology(params: {
  bodyHash: bigint;
  physical: PlanetPhysicalProfile;
  atmosphere: AtmosphereProfile;
  climate: ClimateProfile;
  slot: UniqueSystemOrbitalSlot;
  override?: Partial<GeologyHydrologyProfile>;
}): GeologyHydrologyProfile {
  const { bodyHash, physical, atmosphere, climate, slot, override } = params;

  if (physical.isGasGiant) {
    return {
      liquidWaterPossible: false,
      oceanCoveragePct: 0,
      iceCoveragePct: 0,
      continentCount: 0,
      tectonicIndex: 0,
      volcanismIndex: 0.15,
      craterDensity: 0,
      canyonDepthKm: 0,
      caveNetworkRichness: 0,
      riverBasinCount: 0,
      glacierCoveragePct: 0,
      dominantTerrainFeature: override?.dominantTerrainFeature ?? 'Núcleo Denso Sob Oceano Metálico de H₂/He',
      liquidPhaseNote: override?.liquidPhaseNote ?? 'Sem crosta sólida; pressão atmosférica extrema impede oceano superficial padrão.',
      ...override,
    };
  }

  // Diagrama de fase aproximado: ponto triplo da água ~0.006 bar; ebulição cresce logaritmicamente com a pressão
  const boilingPointC =
    atmosphere.pressureBar >= 0.006
      ? Math.min(280, 100 + 36 * Math.log10(Math.max(0.006, atmosphere.pressureBar)))
      : -273;
  const freezingPointC = -3.5;

  const liquidWaterPossible =
    override?.liquidWaterPossible ??
    (atmosphere.pressureBar >= 0.006 &&
      ((climate.surfaceMeanTempC >= freezingPointC && climate.surfaceMeanTempC <= boilingPointC) ||
        (climate.surfaceMaxTempC >= 1 &&
          climate.surfaceMinTempC <= boilingPointC &&
          atmosphere.pressureBar >= 0.02)));

  let oceanCoveragePct = 0;
  if (override?.oceanCoveragePct !== undefined) {
    oceanCoveragePct = override.oceanCoveragePct;
  } else if (liquidWaterPossible) {
    if (physical.internalComposition === 'Oceânico-Volátil') {
      oceanCoveragePct = Math.round(68 + frac(bodyHash, 8n) * 26);
    } else if (climate.surfaceMeanTempC < 2) {
      oceanCoveragePct = Math.round(12 + frac(bodyHash, 8n) * 28);
    } else if (climate.surfaceMeanTempC > 65) {
      oceanCoveragePct = Math.round(4 + frac(bodyHash, 8n) * 24);
    } else {
      oceanCoveragePct = Math.round(28 + frac(bodyHash, 8n) * 48);
    }
  }

  let iceCoveragePct = 0;
  if (override?.iceCoveragePct !== undefined) {
    iceCoveragePct = override.iceCoveragePct;
  } else if (climate.surfaceMeanTempC <= -25) {
    iceCoveragePct = Math.round(clamp(55 + frac(bodyHash, 14n) * 42, 0, 100 - oceanCoveragePct));
  } else if (climate.surfaceMeanTempC <= 18 && (oceanCoveragePct > 0 || atmosphere.gases.waterVapor > 0.005)) {
    const coldShare = clamp((18 - climate.surfaceMeanTempC) / 38, 0.04, 0.72);
    iceCoveragePct = Math.round(clamp(coldShare * 55, 2, 100 - oceanCoveragePct));
  } else if (climate.regionalBands[2] && climate.regionalBands[2].meanC < -5) {
    iceCoveragePct = Math.round(clamp(4 + frac(bodyHash, 14n) * 10, 0, 100 - oceanCoveragePct));
  }

  const glacierCoveragePct = Math.round(override?.glacierCoveragePct ?? iceCoveragePct * 0.78);

  const tectonicIndex = Number(
    (
      override?.tectonicIndex ??
      clamp(
        physical.geologicalActivity * 0.82 +
          (oceanCoveragePct > 10 ? 0.16 : 0) +
          (frac(bodyHash, 20n) - 0.5) * 0.15,
        0.04,
        0.98,
      )
    ).toFixed(2),
  );

  const volcanismIndex = Number(
    (
      override?.volcanismIndex ??
      clamp(
        physical.geologicalActivity * 0.75 +
          (slot.moonFlavor === 'volcanic-io' ? 0.35 : 0) +
          (climate.surfaceMeanTempC > 140 ? 0.18 : 0),
        0.03,
        0.99,
      )
    ).toFixed(2),
  );

  // Crateras se apagam onde há atmosfera densa, oceanos ou tectônica ativa
  const erosionFactor = clamp(
    atmosphere.pressureBar * 0.45 + (oceanCoveragePct / 100) * 0.4 + tectonicIndex * 0.45,
    0,
    0.92,
  );
  const craterDensity = Number(
    (override?.craterDensity ?? clamp(0.88 - erosionFactor + frac(bodyHash, 26n) * 0.18, 0.04, 0.96)).toFixed(2),
  );

  const continentCount =
    override?.continentCount ??
    (oceanCoveragePct >= 88
      ? 1
      : oceanCoveragePct === 0
        ? 0
        : Math.max(1, Math.min(7, Math.round(2 + (100 - oceanCoveragePct) / 18 + tectonicIndex * 2))));

  const canyonDepthKm = Number(
    (override?.canyonDepthKm ?? clamp(0.6 + tectonicIndex * 5.2 + frac(bodyHash, 32n) * 2.8, 0.3, 11.5)).toFixed(1),
  );

  const caveNetworkRichness = Number(
    (
      override?.caveNetworkRichness ??
      clamp(0.25 + volcanismIndex * 0.38 + (oceanCoveragePct > 15 ? 0.25 : 0) + frac(bodyHash, 36n) * 0.16, 0.1, 0.95)
    ).toFixed(2),
  );

  const riverBasinCount =
    override?.riverBasinCount ??
    (liquidWaterPossible && oceanCoveragePct > 5
      ? Math.max(2, Math.round(continentCount * 4 + atmosphere.cloudCoverPct * 0.12))
      : 0);

  let dominantTerrainFeature = 'Planícies Basálticas & Crateras';
  if (oceanCoveragePct >= 65) {
    dominantTerrainFeature = 'Arquipélagos Vulcânicos & Fossas Abissais';
  } else if (iceCoveragePct >= 45) {
    dominantTerrainFeature = 'Calotas Glaciais & Fendas Criotectônicas';
  } else if (volcanismIndex >= 0.7 && climate.surfaceMeanTempC > 90) {
    dominantTerrainFeature = 'Caldeiras Magmáticas & Escarpas de Obsidiana';
  } else if (liquidWaterPossible && oceanCoveragePct >= 20) {
    dominantTerrainFeature = 'Cordilheiras Tectônicas & Bacias Fluviais';
  } else if (atmosphere.pressureBar < 0.05) {
    dominantTerrainFeature = 'Regolito Estéril & Bacias de Impacto';
  }

  let liquidPhaseNote = 'Água superficial estável em fase líquida.';
  if (!liquidWaterPossible) {
    if (atmosphere.pressureBar < 0.006) {
      liquidPhaseNote = 'Pressão abaixo do ponto triplo (0.006 bar): gelo sublima direto para vapor.';
    } else if (climate.surfaceMeanTempC > boilingPointC) {
      liquidPhaseNote = `Temperatura (${climate.surfaceMeanTempC.toFixed(0)}°C) excede o ponto de ebulição (${boilingPointC.toFixed(0)}°C): água vaporizada.`;
    } else {
      liquidPhaseNote = `Temperatura glacial (${climate.surfaceMeanTempC.toFixed(0)}°C): água retida como gelo sólido${slot.moonFlavor === 'ice-ocean' ? ' com possível oceano subsuperficial' : ''}.`;
    }
  } else if (oceanCoveragePct >= 65) {
    liquidPhaseNote = `Oceano global dominante (${oceanCoveragePct}% da superfície) em equilíbrio de pressão (${atmosphere.pressureBar.toFixed(2)} bar).`;
  }

  return {
    liquidWaterPossible,
    oceanCoveragePct,
    iceCoveragePct,
    continentCount,
    tectonicIndex,
    volcanismIndex,
    craterDensity,
    canyonDepthKm,
    caveNetworkRichness,
    riverBasinCount,
    glacierCoveragePct,
    dominantTerrainFeature: override?.dominantTerrainFeature ?? dominantTerrainFeature,
    liquidPhaseNote: override?.liquidPhaseNote ?? liquidPhaseNote,
  };
}

export function deriveMineralResourcesFromGeology(
  geology: GeologyHydrologyProfile,
  physical: PlanetPhysicalProfile,
  atmosphere: AtmosphereProfile,
): PlanetResourceProfile {
  if (physical.isGasGiant) {
    return {
      primary: 'sodium',
      secondary: 'oxygen',
      exotic: 'chromatic',
    };
  }
  const primary: ResourceId =
    geology.volcanismIndex > 0.65 || physical.internalComposition === 'Basalto-Metálico'
      ? 'stone'
      : geology.oceanCoveragePct > 55
        ? 'oxygen'
        : 'ferrite';
  const secondary: ResourceId =
    atmosphere.gases.oxygen > 0.08 && geology.liquidWaterPossible
      ? 'carbon'
      : geology.iceCoveragePct > 35
        ? 'sodium'
        : 'ferrite';
  const exotic: ResourceId =
    geology.canyonDepthKm > 4.5 || geology.caveNetworkRichness > 0.6
      ? 'crystal'
      : 'chromatic';

  return { primary, secondary, exotic };
}
