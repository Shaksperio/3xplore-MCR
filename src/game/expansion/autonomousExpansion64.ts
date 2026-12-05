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
  'white-hole',
  'constellation',
  'comet',
  'meteor',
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
  'white-hole': { prefix: 'Buraco Branco WH', colorHex: 0xe0f2fe, lumMin: 4800, lumMax: 42000 },
  constellation: { prefix: 'Constelação CST', colorHex: 0xfde047, lumMin: 320, lumMax: 6400 },
  comet: { prefix: 'Cometa CMT', colorHex: 0x67e8f9, lumMin: 0.4, lumMax: 18 },
  meteor: { prefix: 'Meteoro MTR', colorHex: 0xfb923c, lumMin: 0.05, lumMax: 1.4 },
  nebula: { prefix: 'Nebulosa NBL', colorHex: 0x38bdf8, lumMin: 45, lumMax: 840 },
  pulsar: { prefix: 'Pulsar PSR', colorHex: 0x22d3ee, lumMin: 210, lumMax: 4200 },
  'asteroid-belt': { prefix: 'Cinturão AST', colorHex: 0x94a3b8, lumMin: 0.2, lumMax: 1.8 },
};

const MAX_FRONTIER_SYSTEMS = 8;
const MAX_RECENT_ASTROS = 16;
const MAX_KEPT_UNIVERSE_NODES = 28;
const TRILLION_POSSIBILITIES_PER_STEP = 12.48;
const MAX_OFFLINE_CATCHUP_MS = 24 * 60 * 60 * 1000;

export function createInitialAutonomousExpansionState(now = Date.now()): AutonomousExpansionState {
  return {
    enabled: true,
    intervalMs: 1400,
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
    lastEventSummary: 'Motor procedural 2⁶⁴ em operação contínua 24h (sistemas, luas, buracos negros/brancos, quasares, constelações, cometas e Big Bangs MCR).',
    lastTickTimestampMs: now,
    totalLunarSystemsGenerated: 0,
    totalRealitiesGenerated: 1,
    totalBigBangsGenerated: 0,
    totalBlackHolesGenerated: 0,
    totalWhiteHolesGenerated: 0,
    totalQuasarsGenerated: 0,
    totalConstellationsGenerated: 0,
    totalCometsGenerated: 0,
    totalMeteorsGenerated: 0,
    trillionPossibilitiesScanned: 0,
    workerActive: false,
  };
}

function buildConstellationStars(seedMix: bigint): Array<{ x: number; y: number; z: number }> {
  const count = 5 + Number(seedMix & 1n); // 5 ou 6 vértices estelares
  const stars: Array<{ x: number; y: number; z: number }> = [];
  let cursor = seedMix;
  for (let i = 0; i < count; i++) {
    const step = splitMix64(cursor);
    cursor = step.nextState;
    const angle = (i / count) * Math.PI * 2 + (Number(step.value & 0xffn) / 255) * 0.45;
    const radius = 1.4 + (Number((step.value >> 8n) & 0xffn) / 255) * 2.1;
    const elev = ((Number((step.value >> 16n) & 0xffn) / 255) - 0.5) * 2.4;
    stars.push({
      x: Number((Math.cos(angle) * radius).toFixed(2)),
      y: Number(elev.toFixed(2)),
      z: Number((Math.sin(angle) * radius).toFixed(2)),
    });
  }
  return stars;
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
  let totalBigBangsGenerated = state.totalBigBangsGenerated ?? 0;
  let expandedUniversesNow = 0;

  // A cada 10 ciclos autônomos, dispara um Big Bang / Super Blast MCR com geração ternária de 3 universos-filhos
  if (nextTick % 10 === 0) {
    const blast = triggerMcrSuperBlast(mcr);
    nextMcr = blast.nextState;
    expandedUniversesNow = blast.children.length;
    totalUniversesExpanded += blast.children.length;
    totalBigBangsGenerated += 1;

    // Poda segura: preserva universo ativo, universos visitados pelo jogador e os 22 mais recentes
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

  // Gera 1 novo Sistema Estelar/Lunar completo (1..6 mundos/luas) dentro do espaço exato de 2^64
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

  // Rotaciona deterministicamente por todas as 9 classes cósmicas para garantir cobertura contínua
  const astroMix = mixUint64(sysSeed64, 0xd6e8feb86659fd93n);
  const astroKind =
    nextTick <= ASTRO_KINDS.length
      ? ASTRO_KINDS[(nextTick - 1) % ASTRO_KINDS.length]
      : ASTRO_KINDS[Number((astroMix + BigInt(nextTick)) % BigInt(ASTRO_KINDS.length))];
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
    constellationStars:
      astroKind === 'constellation' ? buildConstellationStars(astroMix) : undefined,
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

  const hasLunarBodies =
    generatedSystem.planets.some((p) => p.isMoon) || generatedSystem.planets.length >= 3;
  const totalLunarSystemsGenerated =
    (state.totalLunarSystemsGenerated ?? 0) + (hasLunarBodies ? 1 : 0);
  const realitiesAdded = 1 + Number((stepMix >> 3n) & 1n) + (expandedUniversesNow > 0 ? 3 : 0);
  const totalRealitiesGenerated = (state.totalRealitiesGenerated ?? 1) + realitiesAdded;
  const trillionPossibilitiesScanned = Number(
    ((state.trillionPossibilitiesScanned ?? 0) + TRILLION_POSSIBILITIES_PER_STEP).toFixed(2),
  );

  const totalBlackHolesGenerated =
    (state.totalBlackHolesGenerated ?? 0) + (astroKind === 'black-hole' ? 1 : 0);
  const totalWhiteHolesGenerated =
    (state.totalWhiteHolesGenerated ?? 0) + (astroKind === 'white-hole' ? 1 : 0);
  const totalQuasarsGenerated =
    (state.totalQuasarsGenerated ?? 0) + (astroKind === 'quasar' ? 1 : 0);
  const totalConstellationsGenerated =
    (state.totalConstellationsGenerated ?? 0) + (astroKind === 'constellation' ? 1 : 0);
  const totalCometsGenerated =
    (state.totalCometsGenerated ?? 0) + (astroKind === 'comet' ? 1 : 0);
  const totalMeteorsGenerated =
    (state.totalMeteorsGenerated ?? 0) + (astroKind === 'meteor' ? 1 : 0);

  const totalSystemsGenerated = state.totalSystemsGenerated + 1;
  const totalAstrosGenerated = state.totalAstrosGenerated + 1;
  const totalWorldsGenerated = state.totalWorldsGenerated + generatedSystem.planets.length;

  const summary =
    expandedUniversesNow > 0
      ? `Big Bang MCR #${totalBigBangsGenerated} (+${expandedUniversesNow} universos) · ${generatedSystem.name} · ${generatedAstro.name}`
      : `G${currentGalaxyIndex + 1} · ${generatedSystem.name} (${generatedSystem.planets.length} mundos/luas) · ${generatedAstro.name}`;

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
    lastTickTimestampMs: now,
    totalLunarSystemsGenerated,
    totalRealitiesGenerated,
    totalBigBangsGenerated,
    totalBlackHolesGenerated,
    totalWhiteHolesGenerated,
    totalQuasarsGenerated,
    totalConstellationsGenerated,
    totalCometsGenerated,
    totalMeteorsGenerated,
    trillionPossibilitiesScanned,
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

/**
 * Simulação contínua 24h: ao retomar uma sessão ou aba em segundo plano,
 * calcula os ciclos perdidos desde `lastTickTimestampMs` (até 24h) mantendo execução <5ms.
 */
export function catchUpAutonomousExpansion24h(params: {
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
  caughtUpTicks: number;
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

  if (!state.enabled) {
    return {
      nextAutonomous: { ...state, lastTickTimestampMs: now },
      nextMcr: mcr,
      nextSocietiesByWorld: societiesByWorld,
      caughtUpTicks: 0,
    };
  }

  const lastTs = state.lastTickTimestampMs ?? now;
  const elapsedMs = Math.max(0, Math.min(MAX_OFFLINE_CATCHUP_MS, now - lastTs));
  const interval = Math.max(400, state.intervalMs || 1400);
  const totalMissedTicks = Math.floor(elapsedMs / interval);

  if (totalMissedTicks <= 0) {
    return {
      nextAutonomous: { ...state, lastTickTimestampMs: now },
      nextMcr: mcr,
      nextSocietiesByWorld: societiesByWorld,
      caughtUpTicks: 0,
    };
  }

  const directCycles = Math.min(48, totalMissedTicks);
  const analyticalRemainder = totalMissedTicks - directCycles;

  let curAuto = state;
  let curMcr = mcr;
  let curSoc = societiesByWorld;
  const planetList = Array.from(knownPlanets);

  for (let i = 0; i < directCycles; i++) {
    const res = stepAutonomousExpansion64({
      state: curAuto,
      mcr: curMcr,
      societiesByWorld: curSoc,
      knownPlanets: planetList,
      exploredUniverseIds,
      activeWorldId,
      now: now - (directCycles - 1 - i) * interval,
    });
    curAuto = res.nextAutonomous;
    curMcr = res.nextMcr;
    curSoc = res.nextSocietiesByWorld;
  }

  if (analyticalRemainder > 0) {
    const rawCursor = parseSeed64Hex(curAuto.cursorSeed64) ?? 0x13a947c200100001n;
    const jumpedCursor = mixUint64(rawCursor, BigInt(analyticalRemainder) * 0x9e3779b97f4a7c15n);
    const bigBangsExtra = Math.floor(analyticalRemainder / 10);
    const galaxiesExtra = Math.floor(analyticalRemainder / 8);
    const worldsPerSystemAvg = 3.5;
    const astroShare = Math.floor(analyticalRemainder / ASTRO_KINDS.length);

    curAuto = {
      ...curAuto,
      cursorSeed64: formatSeed64Hex(jumpedCursor),
      tickCount: curAuto.tickCount + analyticalRemainder,
      totalUniversesExpanded: curAuto.totalUniversesExpanded + bigBangsExtra * 3,
      totalBigBangsGenerated: (curAuto.totalBigBangsGenerated ?? 0) + bigBangsExtra,
      totalGalaxiesCharted: curAuto.totalGalaxiesCharted + galaxiesExtra,
      totalSystemsGenerated: curAuto.totalSystemsGenerated + analyticalRemainder,
      totalLunarSystemsGenerated:
        (curAuto.totalLunarSystemsGenerated ?? 0) + Math.floor(analyticalRemainder * 0.72),
      totalAstrosGenerated: curAuto.totalAstrosGenerated + analyticalRemainder,
      totalWorldsGenerated:
        curAuto.totalWorldsGenerated + Math.round(analyticalRemainder * worldsPerSystemAvg),
      totalRealitiesGenerated:
        (curAuto.totalRealitiesGenerated ?? 1) + analyticalRemainder * 2 + bigBangsExtra * 3,
      totalBlackHolesGenerated: (curAuto.totalBlackHolesGenerated ?? 0) + astroShare,
      totalWhiteHolesGenerated: (curAuto.totalWhiteHolesGenerated ?? 0) + astroShare,
      totalQuasarsGenerated: (curAuto.totalQuasarsGenerated ?? 0) + astroShare,
      totalConstellationsGenerated: (curAuto.totalConstellationsGenerated ?? 0) + astroShare,
      totalCometsGenerated: (curAuto.totalCometsGenerated ?? 0) + astroShare,
      totalMeteorsGenerated: (curAuto.totalMeteorsGenerated ?? 0) + astroShare,
      trillionPossibilitiesScanned: Number(
        (
          (curAuto.trillionPossibilitiesScanned ?? 0) +
          analyticalRemainder * TRILLION_POSSIBILITIES_PER_STEP
        ).toFixed(2),
      ),
      lastTickTimestampMs: now,
      lastEventSummary: `Sincronização 24h concluída (+${totalMissedTicks.toLocaleString('pt-BR')} ciclos cósmicos autônomos · ${curAuto.lastEventSummary})`,
    };
  }

  return {
    nextAutonomous: curAuto,
    nextMcr: curMcr,
    nextSocietiesByWorld: curSoc,
    caughtUpTicks: totalMissedTicks,
  };
}

