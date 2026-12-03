import { NASA_REAL_BODY_SPECS, NASA_REAL_SYSTEM_SPECS } from './nasaAstrophysics';
import { nasaProvenanceForSystem } from './astronomyProvenance';

export interface ScientificCatalogAudit {
  systemsChecked: number;
  bodiesChecked: number;
  errors: string[];
  warnings: string[];
}

/**
 * Structural audit for the curated NASA/JPL-derived seed catalog.
 * This does not certify the values against a live NASA/JPL ephemeris.
 */
export function auditNasaCatalog(): ScientificCatalogAudit {
  const errors: string[] = [];
  const warnings: string[] = [];
  const systemIds = new Set<string>();
  const bodyIds = new Set<string>();

  for (const system of NASA_REAL_SYSTEM_SPECS) {
    if (systemIds.has(system.id)) errors.push(`Duplicate system id: ${system.id}`);
    systemIds.add(system.id);

    if (!(system.stellarMassSolar > 0)) errors.push(`Invalid stellar mass: ${system.id}`);
    if (!(system.stellarLuminosityLsun > 0)) errors.push(`Invalid stellar luminosity: ${system.id}`);
    if (!(system.distanceFromEarthLy >= 0)) errors.push(`Invalid distance: ${system.id}`);
    if (!system.naifId.trim()) errors.push(`Missing catalog identifier: ${system.id}`);

    const provenance = nasaProvenanceForSystem(system.id);
    if (provenance.validation !== 'curated-unverified') {
      errors.push(`Unexpected provenance status: ${system.id}`);
    }
  }

  for (const body of NASA_REAL_BODY_SPECS) {
    if (bodyIds.has(body.id)) errors.push(`Duplicate body id: ${body.id}`);
    bodyIds.add(body.id);

    if (!systemIds.has(body.systemId)) errors.push(`Unknown host system: ${body.id} -> ${body.systemId}`);
    if (!(body.distanceAu > 0)) errors.push(`Invalid orbital distance: ${body.id}`);
    if (!(body.orbitalPeriodDays > 0)) errors.push(`Invalid orbital period: ${body.id}`);
    if (!(body.eccentricity >= 0 && body.eccentricity < 1)) errors.push(`Invalid eccentricity: ${body.id}`);
    if (!(body.orbitalInclinationDeg >= 0 && body.orbitalInclinationDeg <= 180)) {
      errors.push(`Invalid inclination: ${body.id}`);
    }
    if (![body.longitudeAscendingNodeDeg, body.argumentPeriapsisDeg, body.meanAnomalyEpochDeg].every(Number.isFinite)) {
      errors.push(`Non-finite orbital angle: ${body.id}`);
    }

    // Kepler's third law is a consistency warning only. Moons orbit a parent body,
    // while this legacy catalog stores a heliocentric-like distance for scene placement.
    if (!body.isMoon) {
      const host = NASA_REAL_SYSTEM_SPECS.find((system) => system.id === body.systemId);
      if (host) {
        const expectedDays = Math.sqrt(
          (body.distanceAu ** 3) / host.stellarMassSolar,
        ) * 365.256;
        const relativeError = Math.abs(body.orbitalPeriodDays - expectedDays) / expectedDays;
        if (relativeError > 0.2) {
          warnings.push(
            `Kepler consistency needs source review: ${body.id} (relative difference ${(relativeError * 100).toFixed(1)}%)`,
          );
        }
      }
    }
  }

  return {
    systemsChecked: NASA_REAL_SYSTEM_SPECS.length,
    bodiesChecked: NASA_REAL_BODY_SPECS.length,
    errors,
    warnings,
  };
}

export const NASA_EYES_SIMULATION_METHOD = [
  'Time-indexed ephemerides: object positions must be evaluated for an explicit simulation epoch.',
  'Hierarchical navigation: star system, primary body, natural satellites and spacecraft remain linked.',
  'Trackable objects: camera tracking and object selection are separate from the physical state.',
  'Mission context: spacecraft, target, trajectory and mission status are first-class catalog entities.',
  'Scale-aware presentation: visual scene scale is never confused with physical distance or radius.',
  'Inspectable metadata: selected objects expose names, identifiers, units, epochs and source provenance.',
] as const;

export const MCR_PROCEDURAL_COSMOLOGY_POLICY = {
  observedUniverseAnchor: 'NASA/JPL and other astronomical catalogs are factual reference layers, not MCR law.',
  proceduralExpansion: 'Synthetic galaxies, systems, stars, planets and moons are generated deterministically from identity, seed and generator version.',
  mcrCosmicEvent: 'The ternary creation of exactly three child universes belongs only to an explicit MCR Super Blast event.',
  scientificBoundary: 'MCR cosmology is the fictional cosmological canon of the game and is not presented as established astrophysics.',
} as const;
