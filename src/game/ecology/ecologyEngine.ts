/**
 * Sistema de Ecologia Planetária, Cadeia Trófica & Evolução Ambiental (Fase 5.2).
 * Calcula biomassa de flora, populações de herbívoros/predadores, índice de equilíbrio
 * trófico e terraformação progressiva a partir de descobertas e biodomos Cowila.
 */

import type { BiomeArchetype, PlanetDefinition } from '../expansion/contracts';
import type { WorldSocietyState } from '../expansion/cowilaCosmicPlanner';

export interface PlanetEcologyState {
  worldId: string;
  floraBiomass: number;
  herbivorePopulation: number;
  predatorPopulation: number;
  trophicBalancePct: number;
  terraformingPct: number;
  biomeThreatLevel: 'Baixa' | 'Moderada' | 'Elevada';
  dominantPredatorName: string;
  pacificatedCount: number;
  adaptationNotes: string;
  lastUpdatedTick: number;
}

const PREDATOR_BY_BIOME: Record<BiomeArchetype, string> = {
  'planet-001-frontier': 'Felino Etéreo Alfa',
  'quarantine-metropolis': 'Sentinela Biomecânico',
  'crystal-archipelago': 'Arraia Prismática de Silício',
  'toxic-mire': 'Hidra de Esporo Ácido',
  'glacial-biodome': 'Lobo Criogênico Polar',
  'obsidian-forge': 'Draco de Magma Basáltico',
  'bioluminescent-canopy': 'Pantera Luminescente',
};

export function createInitialPlanetEcology(planet: PlanetDefinition): PlanetEcologyState {
  const rawHab = planet.habitabilityScore ?? 55;
  const baseHab = rawHab <= 1 ? Math.round(rawHab * 100) : Math.round(rawHab);
  const sterile = planet.biosphere ? !planet.biosphere.lifeExists : false;
  const hasTreesOrPlants = planet.biosphere
    ? planet.biosphere.species.some((s) => s.kind === 'planta' || s.kind === 'arvore' || s.kind === 'fungo')
    : true;

  const floraBiomass = sterile
    ? 0
    : hasTreesOrPlants
      ? Math.max(18, Math.min(94, Math.round(baseHab * 0.85)))
      : 6;
  const herbivorePopulation = sterile || !hasTreesOrPlants ? 0 : Math.max(10, Math.round(floraBiomass * 0.62));
  const predatorPopulation = sterile || herbivorePopulation === 0 ? 0 : Math.max(4, Math.round(herbivorePopulation * 0.34));
  const trophicBalancePct = sterile
    ? 0
    : Math.max(35, Math.min(96, Math.round(52 + (baseHab - 45) * 0.45)));
  const threat: PlanetEcologyState['biomeThreatLevel'] =
    planet.toxicityLevel > 0.45 || planet.radiationLevel > 0.5
      ? 'Elevada'
      : predatorPopulation > 18
        ? 'Moderada'
        : 'Baixa';

  const note = sterile
    ? `Mundo estéril no bioma ${planet.biome} (${planet.biosphere?.limitingFactors[0] ?? planet.weather}).`
    : !hasTreesOrPlants
      ? `Nicho extremófilo no bioma ${planet.biome} sem vegetação superficial (${planet.weather}).`
      : `Cadeia trófica estável no bioma ${planet.biome} (${planet.weather}).`;

  return {
    worldId: planet.id,
    floraBiomass,
    herbivorePopulation,
    predatorPopulation,
    trophicBalancePct,
    terraformingPct: sterile ? 0 : Math.max(8, Math.min(85, Math.round(baseHab * 0.55))),
    biomeThreatLevel: threat,
    dominantPredatorName: sterile
      ? 'Nenhum (Mundo Estéril)'
      : PREDATOR_BY_BIOME[planet.biome] ?? 'Organismo Predador Local',
    pacificatedCount: 0,
    adaptationNotes: note,
    lastUpdatedTick: 0,
  };
}

export function advancePlanetEcology(
  current: PlanetEcologyState,
  planet: PlanetDefinition,
  society: WorldSocietyState | undefined,
  discoveriesCount: number,
  pacificatedDelta = 0,
): PlanetEcologyState {
  const bioDomes = society?.placements.filter((p) =>
    p.assetId.includes('bio') || p.assetId.includes('greenhouse') || p.assetId.includes('purifier'),
  ).length ?? 0;
  const isEcologicalLaw = society?.governanceLaw === 'ecologica';

  const floraDelta = (isEcologicalLaw ? 1.8 : 0.8) + bioDomes * 1.4 + discoveriesCount * 0.15;
  const floraBiomass = Math.min(100, Math.round((current.floraBiomass + floraDelta) * 10) / 10);

  const targetHerbivores = Math.round(floraBiomass * 0.68);
  const herbivorePopulation = Math.max(
    10,
    Math.min(95, Math.round(current.herbivorePopulation + Math.sign(targetHerbivores - current.herbivorePopulation) * 1.5)),
  );

  const targetPredators = Math.max(4, Math.round(herbivorePopulation * 0.32));
  const predatorPopulation = Math.max(
    4,
    Math.min(55, Math.round(current.predatorPopulation + Math.sign(targetPredators - current.predatorPopulation))),
  );

  const ratio = herbivorePopulation / Math.max(1, predatorPopulation);
  const idealDistance = Math.abs(ratio - 3.0);
  const lawBonus = isEcologicalLaw ? 6 : 0;
  const trophicBalancePct = Math.max(
    30,
    Math.min(100, Math.round(92 - idealDistance * 9 + bioDomes * 2 + pacificatedDelta * 4 + lawBonus)),
  );

  const terraformingBoost = bioDomes * 1.2 + (isEcologicalLaw ? 1.4 : 0.45) + discoveriesCount * 0.25;
  const terraformingPct = Math.min(100, Math.round((current.terraformingPct + terraformingBoost) * 10) / 10);

  const pacificatedCount = current.pacificatedCount + pacificatedDelta;
  const biomeThreatLevel: PlanetEcologyState['biomeThreatLevel'] =
    pacificatedCount >= 3 || trophicBalancePct >= 86
      ? 'Baixa'
      : predatorPopulation > 20 || planet.toxicityLevel > 0.5
        ? 'Elevada'
        : 'Moderada';

  return {
    ...current,
    floraBiomass,
    herbivorePopulation,
    predatorPopulation,
    trophicBalancePct,
    terraformingPct,
    biomeThreatLevel,
    pacificatedCount,
    adaptationNotes:
      isEcologicalLaw
        ? 'Lei Ecológica ativa: simbiose acelerada e redução de hostilidade da fauna.'
        : bioDomes > 0
          ? `${bioDomes} biodomo(s)/purificador(es) ampliando a atmosfera respirável.`
          : `Evolução natural contínua (${discoveriesCount} descobertas catalogadas).`,
    lastUpdatedTick: current.lastUpdatedTick + 1,
  };
}
