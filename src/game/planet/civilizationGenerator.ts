/**
 * Módulo 9 — Gerador Condicional de Civilizações & Infraestrutura.
 * Não gera cidades automaticamente em todo planeta: analisa habitabilidade,
 * recursos raros, presença de vida complexa ou interesse científico/mineral
 * para justificar povoados, postos, bases científicas ou ausência total de ocupação.
 */

import type {
  AtmosphereProfile,
  BiosphereProfile,
  CivilizationEra,
  CivilizationFacilityKind,
  CivilizationProfile,
  EconomyType,
  GeologyHydrologyProfile,
  PlanetPhysicalProfile,
} from '../expansion/contracts';

function frac(hash: bigint, shift: bigint): number {
  return Number((hash >> shift) & 0xfffn) / 4095;
}

export interface CivilizationResult {
  civilizationEra: CivilizationEra;
  civilizationProfile: CivilizationProfile;
}

export function generateCivilizationProfile(params: {
  bodyHash: bigint;
  physical: PlanetPhysicalProfile;
  atmosphere: AtmosphereProfile;
  geology: GeologyHydrologyProfile;
  biosphere: BiosphereProfile;
  economyType: EconomyType;
  isCanonicalWorld?: boolean;
  preferredEra?: CivilizationEra;
}): CivilizationResult {
  const {
    bodyHash,
    physical,
    atmosphere,
    geology,
    biosphere,
    economyType,
    isCanonicalWorld,
    preferredEra,
  } = params;

  const facilities: CivilizationFacilityKind[] = [];
  const roll = frac(bodyHash, 34n);

  // Gigantes gasosos raramente mantêm ocupação (somente plataforma orbital se economia científica/extrativa e não for Selvagem)
  if (physical.isGasGiant) {
    const orbitalOutpost = preferredEra !== 'Selvagem' && economyType === 'Extração' && roll > 0.72;
    if (orbitalOutpost) {
      facilities.push('transporte-orbital', 'estacao-mineracao');
      return {
        civilizationEra: preferredEra ?? 'Posto Avançado',
        civilizationProfile: {
          hasCivilization: true,
          hasIntelligentLife: false,
          settlementType: 'Plataforma Coletora Orbital de H₂/He',
          developmentReason: 'Extração atmosférica de gases nobres e combustível em órbita alta.',
          facilities,
          techTier: 3,
        },
      };
    }
    return {
      civilizationEra: preferredEra ?? 'Selvagem',
      civilizationProfile: {
        hasCivilization: false,
        hasIntelligentLife: false,
        settlementType: 'Mundo Inabitado (Gigante Gasoso)',
        developmentReason: 'Pressão extrema e ausência de crosta sólida inviabilizam colonização superficial.',
        facilities: [],
        techTier: 0,
      },
    };
  }

  if (preferredEra === 'Selvagem') {
    const ancientRuins = roll > 0.88;
    if (ancientRuins) facilities.push('ruinas-antigas');
    return {
      civilizationEra: 'Selvagem',
      civilizationProfile: {
        hasCivilization: false,
        hasIntelligentLife: false,
        settlementType: ancientRuins ? 'Ruínas Antigas Abandonadas' : 'Mundo Virgem Sem Civilização',
        developmentReason: ancientRuins
          ? 'Vestígios arqueológicos detectados; nenhuma população ativa.'
          : 'Mundo selvagem preservado sem assentamentos ou colônias ativas.',
        facilities,
        techTier: ancientRuins ? 1 : 0,
      },
    };
  }

  const highHab = biosphere.habitabilityScore >= 62 && atmosphere.pressureBar >= 0.25 && geology.liquidWaterPossible;
  const extremeScientificInterest =
    (biosphere.lifeExists && !highHab) || geology.caveNetworkRichness > 0.72 || economyType === 'Científica';
  const highMiningPotential =
    physical.internalComposition === 'Basalto-Metálico' ||
    geology.volcanismIndex > 0.65 ||
    geology.craterDensity > 0.65;

  if (highHab && (isCanonicalWorld || roll > 0.34)) {
    const isMetropolis = preferredEra === 'Metrópole' || preferredEra === 'Ascendida' || roll > 0.82;
    facilities.push(isMetropolis ? 'cidade' : 'povoado', 'base-cientifica', 'transporte-orbital');
    if (geology.volcanismIndex > 0.4) facilities.push('estacao-mineracao');

    return {
      civilizationEra: preferredEra ?? (isMetropolis ? 'Metrópole' : 'Colônia'),
      civilizationProfile: {
        hasCivilization: true,
        hasIntelligentLife: isMetropolis || roll > 0.6,
        settlementType: isMetropolis ? 'Metrópole Planetária & Espaçoporto' : 'Colônia Autossustentável',
        developmentReason: `Habitabilidade elevada (${biosphere.habitabilityScore}/100), água líquida estável e atmosfera protetora.`,
        facilities,
        techTier: isMetropolis ? 4 : 3,
      },
    };
  }

  if (extremeScientificInterest && roll > 0.56) {
    facilities.push('base-cientifica');
    if (geology.caveNetworkRichness > 0.6) facilities.push('infraestrutura-subterranea');
    if (roll > 0.8) facilities.push('ruinas-antigas');

    return {
      civilizationEra: preferredEra ?? 'Posto Avançado',
      civilizationProfile: {
        hasCivilization: true,
        hasIntelligentLife: false,
        settlementType: 'Estação de Pesquisa Exobiológica / Subterrânea',
        developmentReason: 'Ambiente hostil compensado por nichos extremófilos e redes de cavernas protegidas.',
        facilities,
        techTier: 3,
      },
    };
  }

  if (highMiningPotential && roll > 0.68) {
    facilities.push('estacao-mineracao', 'instalacao-tecnologica');
    return {
      civilizationEra: preferredEra ?? 'Posto Avançado',
      civilizationProfile: {
        hasCivilization: true,
        hasIntelligentLife: false,
        settlementType: 'Complexo Automatizado de Mineração',
        developmentReason: 'Alta concentração metálica basáltica e atividade tectônica justificam extração remota.',
        facilities,
        techTier: 2,
      },
    };
  }

  const ancientRuins = roll > 0.88;
  if (ancientRuins) facilities.push('ruinas-antigas');

  return {
    civilizationEra: preferredEra ?? 'Selvagem',
    civilizationProfile: {
      hasCivilization: false,
      hasIntelligentLife: false,
      settlementType: ancientRuins ? 'Ruínas Antigas Abandonadas' : 'Mundo Virgem Sem Civilização',
      developmentReason: ancientRuins
        ? 'Vestígios arqueológicos detectados; nenhuma população ativa.'
        : 'Condições ambientais ou econômicas não favoreceram assentamentos permanentes.',
      facilities,
      techTier: ancientRuins ? 1 : 0,
    },
  };
}
