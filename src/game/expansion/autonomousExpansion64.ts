/**
 * Daemon Autônomo Contínuo 2⁶⁴ (18.446.744.073.709.551.616 mundos possíveis).
 *
 * Opera em marcha automática contínua sem intervenção manual:
 * - Avança um cursor exato de 64 bits (SplitMix64) através de universos, galáxias, setores e sistemas.
 * - Gera continuamente novos Sistemas Estelares (1–6 mundos/luas cada), Astros Profundos
 *   (Quasares, Buracos Negros, Nebulosas, Pulsares e Cinturões) e expansão ternária no Multiverso MCR.
 * - Mantém buffers de fronteira compactos e poda segura de nós inativos para nunca estourar memória ou save.
 */

import {
  triggerMcrSuperBlast,
  type McrCosmologyState,
} from '../cosmology/mcrEngine';
import type {
  AutonomousAstroKind,
  AutonomousAstroRecord,
  AutonomousExpansionState,
  AutonomousFrontierRecord,
  GalacticSectorCoords,
  PlanetDefinition,
  StarSystemDefinition,
} from './contracts';
import {
  advanceWorldSocietyTicks,
  createInitialWorldSociety,
  type WorldSocietyState,
} from './cowilaCosmicPlanner';
import {
  encodeAddress64,
  formatSeed64Hex,
  generateProceduralSystem64,
  mixUint64,
  parseSeed64Hex,
  splitMix64,
} from './procedural64Engine';

const ASTRO_KINDS: readonly AutonomousAstroKind[] = [
  'quasar',
  'black-hole',
  'nebula',
  'pulsar',
  'asteroid-belt',
];

const ASTRO_CONFIG: Record<
  AutonomousAstroKind,
  { prefix: string; colorHex: number; lumMin: number; lumMax: number }
> = {
  quasar: { prefix: 'Quasar QSR', colorHex: 0xc084fc, lumMin: 12000, lumMax: 95000 },
  'black-hole': { prefix: 'Buraco Negro BH', colorHex: 0xfdba74, lumMin: 0.01, lumMax: 4.5 },
  nebula: { prefix: 'Nebulosa NBL', colorHex: 0x38bdf8, lumMin: 45, lumMax: 840 },
  pulsar: { prefix: 'Pulsar PSR', colorHex: 0x22d3ee, lumMin: 210, lumMax: 4200 },
  'asteroid-belt': { prefix: 'Cinturão AST', colorHex: 0x94a3b8, lumMin: 0.2, lumMax: 1.8 },
};

const MAX_FRONTIER_SYSTEMS = 8;
const MAX_RECENT_ASTROS = 12;
const MAX_KEPT_UNIVERSE_NODES = 28;

export function createInitialAutonomousExpansionState(): AutonomousExpansionState {
  return {
    enabled: true,
    intervalMs: 1600,
    cursorSeed64: '13A947C200100001',
    tickCount: 0,
    totalUniversesExpanded: 1,
    totalGalaxiesCharted: 1,
    totalSystemsGenerated: 0,
    totalAstrosGenerated: 0,
    totalWorldsGenerated: 0,
    currentGalaxyIndex: 0,
    currentSector: { galaxyIndex: 0, x: 0, y: 0, z: 0 },
    recentFrontier: [],
    recentAstros: [],
    lastEventSummary: 'Motor procedural 2⁶⁴ iniciado em modo autônomo contínuo.',
  };
}

export function stepAutonomousExpansion64(params: {
  state: AutonomousExpansionState;
  mcr: McrCosmologyState;
  societiesByWorld: Record<string, WorldSocietyState>;
  knownPlanets: Iterable<PlanetDefinition>;
  exploredUniverseIds: readonly string[];
  activeWorldId: string;
  now?: number;
}): {
  nextAutonomous: AutonomousExpansionState;
  nextMcr: McrCosmologyState;
  nextSocietiesByWorld: Record<string, WorldSocietyState>;
  generatedSystem: StarSystemDefinition;
  generatedAstro: AutonomousAstroRecord;
  expandedUniversesNow: number;
} {
  const {
    state,
    mcr,
    societiesByWorld,
    knownPlanets,
    exploredUniverseIds,
    activeWorldId,
    now = Date.now(),
  } = params;

  const nextTick = state.tickCount + 1;
  const rawCursor = parseSeed64Hex(state.cursorSeed64) ?? 0x13a947c200100001n;
  const { value: stepMix, nextState: nextCursor } = splitMix64(rawCursor);

  let nextMcr = mcr;
  let totalUniversesExpanded = state.totalUniversesExpanded;
  let expandedUniversesNow = 0;

  // A cada 10 ciclos autônomos, expande o Multiverso MCR com geração ternária de universos
  if (nextTick % 10 === 0) {
    const blast = triggerMcrSuperBlast(mcr);
    nextMcr = blast.nextState;
    expandedUniversesNow = blast.children.length;
    totalUniversesExpanded += blast.children.length;

    // Poda segura: preserva universo ativo, universos visitados pelo jogador e os 24 mais recentes
    if (nextMcr.universeOrder.length > MAX_KEPT_UNIVERSE_NODES) {
      const protectedIds = new Set<string>([
        nextMcr.activeUniverseId,
        ...exploredUniverseIds,
        ...nextMcr.universeOrder.slice(-22),
      ]);
      const prunedOrder = nextMcr.universeOrder.filter((id) => protectedIds.has(id));
      const prunedMap: McrCosmologyState['universes'] = {};
      for (const id of prunedOrder) {
        if (nextMcr.universes[id]) {
          prunedMap[id] = nextMcr.universes[id];
        }
      }
      nextMcr = {
        ...nextMcr,
        universeOrder: prunedOrder,
        universes: prunedMap,
      };
    }
  }

  // Avança Galáxia a cada 8 ciclos e Setor Galáctico a cada 4 ciclos
  let currentGalaxyIndex = state.currentGalaxyIndex;
  let totalGalaxiesCharted = state.totalGalaxiesCharted;
  if (nextTick % 8 === 0) {
    currentGalaxyIndex = (currentGalaxyIndex + 1) & 0xffff;
    totalGalaxiesCharted += 1;
  }

  let currentSector: GalacticSectorCoords = {
    ...state.currentSector,
    galaxyIndex: currentGalaxyIndex,
  };
  if (nextTick % 4 === 0) {
    const dx = Number((stepMix & 0x3fn) - 31n) || 17;
    const dz = Number(((stepMix >> 6n) & 0x3fn) - 31n) || -23;
    const dy = Number(((stepMix >> 12n) & 0xfn) - 7n);
    currentSector = {
      galaxyIndex: currentGalaxyIndex,
      x: ((currentSector.x + dx + 2048) % 4096) - 2048,
      y: ((currentSector.y + dy + 128) % 256) - 128,
      z: ((currentSector.z + dz + 2048) % 4096) - 2048,
    };
  }

  // Seleciona um universo do multiverso para ancorar o próximo sistema (alternando entre ativo e nós recentes)
  const targetUniverseId =
    nextMcr.universeOrder[
      nextTick % Math.max(1, nextMcr.universeOrder.length)
    ] ?? nextMcr.activeUniverseId;
  const targetUniverseNode =
    nextMcr.universes[targetUniverseId] ?? nextMcr.universes[nextMcr.activeUniverseId];

  // Gera 1 novo Sistema Estelar completo (1..6 mundos/luas) dentro do espaço exato de 2^64
  const sysIdx = Number((stepMix >> 16n) & 0xfffn);
  const sysSeed64 = encodeAddress64({
    galaxyIndex: currentGalaxyIndex,
    voxelX: currentSector.x,
    voxelY: currentSector.y,
    voxelZ: currentSector.z,
    systemIndex: sysIdx,
    bodySlot: 0,
  });

  const angle = (Number((stepMix >> 28n) & 0xfffn) / 4096) * Math.PI * 2;
  const radius = 20 + (Number((stepMix >> 40n) & 0xffn) / 255) * 34;
  const elevation = ((Number((stepMix >> 48n) & 0xffn) / 255) - 0.5) * 16;

  const generatedSystem = generateProceduralSystem64({
    seed64: sysSeed64,
    universeNode: targetUniverseNode,
    sceneCoordsOverride: {
      x: Number((Math.cos(angle) * radius).toFixed(1)),
      y: Number(elevation.toFixed(1)),
      z: Number((Math.sin(angle) * radius).toFixed(1)),
    },
  });

  const leadPlanet = generatedSystem.planets[0];
  const frontierEntry: AutonomousFrontierRecord = {
    systemSeed64: generatedSystem.seed64 ?? formatSeed64Hex(sysSeed64),
    planetSeed64: leadPlanet.seed64 ?? formatSeed64Hex(sysSeed64),
    universeId: targetUniverseNode.universeId,
    galaxyIndex: currentGalaxyIndex,
    systemName: generatedSystem.name,
    leadWorldName: leadPlanet.name,
    bodiesCount: generatedSystem.planets.length,
    glyphAddress: leadPlanet.glyphAddress,
    coordinates: { ...generatedSystem.coordinates },
    generatedAt: now,
  };

  // Gera 1 Astro Profundo procedural (Quasar, Buraco Negro, Nebulosa, Pulsar ou Cinturão)
  const astroMix = mixUint64(sysSeed64, 0xd6e8feb86659fd93n);
  const astroKind = ASTRO_KINDS[Number(astroMix % BigInt(ASTRO_KINDS.length))];
  const astroCfg = ASTRO_CONFIG[astroKind];
  const astroHex = formatSeed64Hex(astroMix);
  const astroAngle = (Number((astroMix >> 10n) & 0xfffn) / 4096) * Math.PI * 2;
  const astroRadius = 15 + (Number((astroMix >> 22n) & 0xffn) / 255) * 44;
  const astroY = ((Number((astroMix >> 30n) & 0xffn) / 255) - 0.5) * 20;
  const lumFrac = Number((astroMix >> 38n) & 0xffn) / 255;

  const generatedAstro: AutonomousAstroRecord = {
    id: `astro64-${astroHex.toLowerCase()}`,
    name: `${astroCfg.prefix}-${astroHex.slice(12, 16)}`,
    kind: astroKind,
    universeId: targetUniverseNode.universeId,
    galaxyIndex: currentGalaxyIndex,
    seed64: astroHex,
    coordinates: {
      x: Number((Math.cos(astroAngle) * astroRadius).toFixed(1)),
      y: Number(astroY.toFixed(1)),
      z: Number((Math.sin(astroAngle) * astroRadius).toFixed(1)),
    },
    colorHex: astroCfg.colorHex,
    luminositySolar: Number(
      (astroCfg.lumMin + lumFrac * (astroCfg.lumMax - astroCfg.lumMin)).toFixed(2),
    ),
    discoveredAt: now,
  };

  // Avança a evolução autônoma de civilização/ecossistema dos mundos conhecidos (em rotação leve)
  const planetList = Array.from(knownPlanets);
  const nextSocietiesByWorld = { ...societiesByWorld };
  if (planetList.length > 0) {
    const activeP = planetList.find((p) => p.id === activeWorldId);
    const rotatingP = planetList[nextTick % planetList.length];
    for (const targetP of [activeP, rotatingP]) {
      if (!targetP) continue;
      const curSoc = nextSocietiesByWorld[targetP.id] ?? createInitialWorldSociety(targetP);
      nextSocietiesByWorld[targetP.id] = advanceWorldSocietyTicks(curSoc, targetP, 1);
    }
  }

  const totalSystemsGenerated = state.totalSystemsGenerated + 1;
  const totalAstrosGenerated = state.totalAstrosGenerated + 1;
  const totalWorldsGenerated = state.totalWorldsGenerated + generatedSystem.planets.length;

  const summary =
    expandedUniversesNow > 0
      ? `Multiverso expandido (+${expandedUniversesNow} universos) · ${generatedSystem.name} (${generatedSystem.planets.length} mundos) + ${generatedAstro.name}`
      : `G${currentGalaxyIndex + 1} · ${generatedSystem.name} (${generatedSystem.planets.length} mundos) · ${generatedAstro.name}`;

  const nextAutonomous: AutonomousExpansionState = {
    ...state,
    cursorSeed64: formatSeed64Hex(nextCursor),
    tickCount: nextTick,
    totalUniversesExpanded,
    totalGalaxiesCharted,
    totalSystemsGenerated,
    totalAstrosGenerated,
    totalWorldsGenerated,
    currentGalaxyIndex,
    currentSector,
    recentFrontier: [frontierEntry, ...state.recentFrontier].slice(0, MAX_FRONTIER_SYSTEMS),
    recentAstros: [generatedAstro, ...state.recentAstros].slice(0, MAX_RECENT_ASTROS),
    lastEventSummary: summary,
  };

  return {
    nextAutonomous,
    nextMcr,
    nextSocietiesByWorld,
    generatedSystem,
    generatedAstro,
    expandedUniversesNow,
  };
}
