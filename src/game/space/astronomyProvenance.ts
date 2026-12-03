import type { AstronomicalDataProvenance } from '../expansion/contracts';

export const NASA_EYES_SOLAR_SYSTEM_URL =
  'https://eyes.nasa.gov/apps/solar-system/#/sun';

export const ASTRONOMY_SOURCE_REGISTRY = {
  jplHorizons: {
    id: 'jpl-horizons',
    label: 'NASA/JPL Horizons',
    url: 'https://ssd.jpl.nasa.gov/horizons/',
    scope: 'Ephemerides and physical data for Solar System bodies',
  },
  naifSpice: {
    id: 'naif-spice',
    label: 'NASA/JPL NAIF SPICE',
    url: 'https://naif.jpl.nasa.gov/naif/',
    scope: 'Reference frames, kernels, spacecraft and target identifiers',
  },
  nasaEyes: {
    id: 'nasa-eyes-solar-system',
    label: 'NASA Eyes on the Solar System',
    url: NASA_EYES_SOLAR_SYSTEM_URL,
    scope: 'Interactive visualization and exploration methodology for the Solar System',
  },
  exoplanetArchive: {
    id: 'nasa-exoplanet-archive',
    label: 'NASA Exoplanet Archive',
    url: 'https://exoplanetarchive.ipac.caltech.edu/',
    scope: 'Confirmed exoplanets, host stars and catalog parameters',
  },
  ned: {
    id: 'nasa-ipac-ned',
    label: 'NASA/IPAC Extragalactic Database',
    url: 'https://ned.ipac.caltech.edu/',
    scope: 'Extragalactic objects, redshifts and bibliographic provenance',
  },
  hubble: {
    id: 'nasa-hubble',
    label: 'NASA Hubble',
    url: 'https://science.nasa.gov/mission/hubble/',
    scope: 'Images and scientific context for galaxies, nebulae and clusters',
  },
  webb: {
    id: 'nasa-webb',
    label: 'NASA James Webb Space Telescope',
    url: 'https://science.nasa.gov/mission/webb/',
    scope: 'Infrared observations, early galaxies and star-forming regions',
  },
  simbad: {
    id: 'simbad',
    label: 'SIMBAD Astronomical Database',
    url: 'https://simbad.cds.unistra.fr/simbad/',
    scope: 'Cross-identification and properties of stars and astronomical objects',
  },
} as const;

export function nasaProvenanceForSystem(systemId: string): AstronomicalDataProvenance {
  if (systemId === 'sys-nasa-solar') {
    return {
      origin: 'observational-catalog',
      sourceId: 'jpl-horizons+naif-spice',
      sourceUrl: ASTRONOMY_SOURCE_REGISTRY.jplHorizons.url,
      validation: 'curated-unverified',
      referenceEpoch: 'J2000.0 declarado pela implementação atual; conferir por corpo e kernel',
      coordinateFrame: 'visualization-local',
      limitations: [
        'Valores estáticos da implementação; não são uma consulta ao vivo do NASA Eyes.',
        'Coordenadas x/y/z da cena são âncoras visuais, não posições astrométricas.',
        'Elementos orbitais, IDs, época e unidades exigem conferência com Horizons/SPICE antes de serem tratados como efemérides de precisão.',
        'Temperatura, bioma, recursos e habitabilidade são abstrações de gameplay, não observações NASA.',
      ],
    };
  }

  return {
    origin: 'observational-catalog',
    sourceId: 'nasa-exoplanet-archive',
    sourceUrl: ASTRONOMY_SOURCE_REGISTRY.exoplanetArchive.url,
    validation: 'curated-unverified',
    referenceEpoch: 'Época de cada solução orbital ainda precisa ser conferida no registro-fonte',
    coordinateFrame: 'visualization-local',
    limitations: [
      'O NASA Eyes do link fornecido é um visualizador do Sistema Solar; não é a fonte primária desses exoplanetas.',
      'Parâmetros estáticos atuais ainda não foram confrontados registro a registro com o NASA Exoplanet Archive.',
      'Coordenadas x/y/z são posições de apresentação e não astrometria.',
      'Biomas, clima, recursos e habitabilidade são camadas ficcionais de gameplay.',
    ],
  };
}

export function proceduralAstronomyProvenance(generatorVersion: string): AstronomicalDataProvenance {
  return {
    origin: 'procedural',
    sourceId: `3xplore-mcr-generator-${generatorVersion}`,
    validation: 'deterministic-generated',
    coordinateFrame: 'procedural-galactic-grid',
    limitations: [
      'Objeto sintético do simulador; não representa uma descoberta astronômica.',
      'Parâmetros físicos são aproximações de gameplay até serem substituídos por modelos calibrados.',
      'A reprodutibilidade depende da seed, da identidade e da versão declarada do gerador.',
    ],
  };
}

export function deepSpaceReferenceProvenance(category: string): AstronomicalDataProvenance {
  const isGalaxyScale = /galáxia|aglomerado|campo profundo|superaglomerado/i.test(category);
  const source = isGalaxyScale ? ASTRONOMY_SOURCE_REGISTRY.ned : ASTRONOMY_SOURCE_REGISTRY.simbad;
  return {
    origin: 'observational-catalog',
    sourceId: source.id,
    sourceUrl: source.url,
    validation: 'curated-unverified',
    coordinateFrame: 'visualization-local',
    limitations: [
      'Nome de referência real; parâmetros numéricos locais ainda exigem validação individual na fonte.',
      'Coordenadas x/y/z e raio visual são escalas de cena, não coordenadas ou tamanhos físicos absolutos.',
      'Luminosidade visual usada pelo renderer não deve ser interpretada como luminosidade bolométrica medida.',
      'Este catálogo de referências não é um levantamento completo do céu.',
    ],
  };
}


export function mcrCosmologyProvenance(): AstronomicalDataProvenance {
  return {
    origin: 'fictional-mcr',
    sourceId: 'mcr-upgrade-3',
    sourceUrl: 'https://github.com/Shaksperio/Tomas-Cat/blob/main/docs/MCR%20Upgrade%203.pdf',
    validation: 'design-canon',
    coordinateFrame: 'mcr-logical-space',
    limitations: [
      'Representa o cânone cosmológico ficcional do jogo, não um catálogo observacional de universos.',
      'Não constitui validação científica das hipóteses ou equações MCR.',
      'A geração ternária ocorre apenas no evento explícito Super Blast.',
    ],
  };
}
