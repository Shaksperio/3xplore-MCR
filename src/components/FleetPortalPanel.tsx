import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Cpu,
  Delete,
  Fuel,
  Globe2,
  HardDrive,
  PlaneTakeoff,
  RotateCcw,
  Shuffle,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { UniverseGenealogyNode } from '../game/cosmology/mcrEngine';
import type {
  AutonomousExpansionState,
  ExploredWorldRecord,
  PlanetDefinition,
  ResourceId,
  TomasPlayerTelemetry,
  WorldReturnAnchor,
} from '../game/expansion/contracts';
import {
  EXPLORATION_YEARS_AT_1_SEC_FORMATTED,
  formatPlanetQuantumCoord,
  NMS_CAPACITY_FORMATTED,
  parseQuantumJumpInput,
  parseSeed64Hex,
  pickRandomSeed64,
  resolveWorldBySeed64,
} from '../game/expansion/procedural64Engine';
import {
  getBiomeLabel,
  PORTAL_GLYPHS,
  resolveGlyphTarget,
  type UniverseCatalog,
} from '../game/expansion/proceduralUniverse';
import {
  calculateOrbitalMissionPlan,
  formatDsnLatency,
} from '../game/space/nasaAstrophysics';
import {
  getShipTierTitle,
  normalizeSpacecraftState,
  SPACECRAFT_CLASS_CATALOG,
  TECH_TREE_CATALOG,
  type FleetExpedition,
  type FleetMissionKind,
  type SpacecraftClassId,
  type SpacecraftState,
  type TechNodeDefinition,
} from '../game/space/spacecraftSystem';

interface FleetPortalPanelProps {
  catalog: UniverseCatalog;
  universeNode: UniverseGenealogyNode;
  activePlanet: PlanetDefinition;
  returnAnchor?: WorldReturnAnchor;
  visitedWorldIds: ReadonlySet<string>;
  exploredWorlds: Record<string, ExploredWorldRecord>;
  exploredUniverses: UniverseGenealogyNode[];
  autonomous: AutonomousExpansionState;
  spacecraft: SpacecraftState;
  telemetry: TomasPlayerTelemetry;
  fleetExpeditions?: FleetExpedition[];
  onDispatchFleet?: (kind: FleetMissionKind) => void;
  onClaimFleetExpedition?: (expeditionId: string) => void;
  onTakeoffToFlight: () => void;
  onRefuelShip: () => void;
  onRepairShip?: () => void;
  onSelectShipClass?: (shipClass: SpacecraftClassId) => void;
  onUnlockTech: (node: TechNodeDefinition) => void;
  onTravelToPlanet: (planet: PlanetDefinition, viaPortal: boolean) => void;
  onQuantumJump?: (rawCoordOrSeed: string, opts?: { toFlightOrbit?: boolean }) => void;
  onSwitchUniverse: (universeId: string) => void;
  onReturnToAnchor: () => void;
  onToggleAutonomous: () => void;
  onChangeAutonomousSpeed: (intervalMs: number) => void;
  onBurstAutonomous: () => void;
  onCloseTo3D: () => void;
}

export function FleetPortalPanel({
  catalog,
  universeNode,
  activePlanet,
  returnAnchor,
  visitedWorldIds,
  exploredWorlds,
  exploredUniverses,
  autonomous,
  spacecraft,
  telemetry,
  fleetExpeditions = [],
  onDispatchFleet,
  onClaimFleetExpedition,
  onTakeoffToFlight,
  onRefuelShip,
  onRepairShip,
  onSelectShipClass,
  onUnlockTech,
  onTravelToPlanet,
  onQuantumJump,
  onSwitchUniverse,
  onReturnToAnchor,
  onToggleAutonomous,
  onChangeAutonomousSpeed,
  onBurstAutonomous,
  onCloseTo3D,
}: FleetPortalPanelProps) {
  const normShip = normalizeSpacecraftState(spacecraft);
  const activeShipClass = normShip.shipClass ?? 'explorer';
  const [dialed, setDialed] = useState<string>(activePlanet.glyphAddress);
  const [seed64Input, setSeed64Input] = useState<string>(activePlanet.seed64 ?? '');
  const [listFilter, setListFilter] = useState<'nasa' | 'saved' | 'sector'>('saved');

  const allSectorPlanets = useMemo(() => Array.from(catalog.planetsById.values()), [catalog]);
  const nasaRealPlanets = useMemo(
    () => allSectorPlanets.filter((p) => p.universeLayer === 'nasa-real'),
    [allSectorPlanets],
  );

  const originSystem = useMemo(
    () => catalog.systems.find((s) => s.id === activePlanet.systemId) ?? catalog.systems[0],
    [activePlanet.systemId, catalog.systems],
  );

  const shipMissionSpec = useMemo(
    () =>
      calculateOrbitalMissionPlan({
        origin: activePlanet,
        destination: activePlanet,
        originSystem,
        destinationSystem: originSystem,
        spacecraft,
        viaPortal: false,
      }),
    [activePlanet, originSystem, spacecraft],
  );

  const savedExploredList = useMemo(
    () =>
      Object.values(exploredWorlds).sort((a, b) => b.lastVisitedAt - a.lastVisitedAt),
    [exploredWorlds],
  );

  const parsedQuantumPreview = useMemo(() => {
    const clean = seed64Input.trim();
    if (!clean) return null;
    if (/^U\s*\d+/i.test(clean)) {
      return parseQuantumJumpInput(clean, 1, 0);
    }
    return null;
  }, [seed64Input]);

  const resolvedTarget = useMemo(() => {
    const cleanSeed = seed64Input.trim();
    if (cleanSeed && cleanSeed !== (activePlanet.seed64 ?? '')) {
      if (parsedQuantumPreview) {
        return resolveWorldBySeed64({ seed64: parsedQuantumPreview.seed64, universeNode }).planet;
      }
      const parsed = parseSeed64Hex(cleanSeed);
      if (parsed !== null) {
        return resolveWorldBySeed64({ seed64: parsed, universeNode }).planet;
      }
    }
    if (dialed.length === 12) {
      return resolveGlyphTarget(dialed, catalog, universeNode);
    }
    return undefined;
  }, [activePlanet.seed64, catalog, dialed, parsedQuantumPreview, seed64Input, universeNode]);

  const resolvedTargetPlan = useMemo(() => {
    if (!resolvedTarget) return null;
    const destSystem =
      catalog.systems.find((s) => s.id === resolvedTarget.systemId) ??
      (resolvedTarget.seed64
        ? resolveWorldBySeed64({
            seed64: BigInt(`0x${resolvedTarget.seed64}`),
            universeNode,
          }).system
        : originSystem);
    return calculateOrbitalMissionPlan({
      origin: activePlanet,
      destination: resolvedTarget,
      originSystem,
      destinationSystem: destSystem,
      spacecraft,
      viaPortal: true,
    });
  }, [activePlanet, catalog.systems, originSystem, resolvedTarget, spacecraft, universeNode]);

  const returnWorld = returnAnchor ? catalog.planetsById.get(returnAnchor.worldId) : undefined;

  const handleRandom64World = () => {
    const salt = Math.floor(Date.now() ^ (Math.random() * 0xffffffff));
    const seed64 = pickRandomSeed64(salt, universeNode.generationDepth);
    const { planet } = resolveWorldBySeed64({ seed64, universeNode });
    setDialed(planet.glyphAddress);
    setSeed64Input(planet.seed64 ?? '');
  };

  const handleJumpSavedRecord = (rec: ExploredWorldRecord) => {
    if (rec.universeId !== catalog.universeId) {
      onSwitchUniverse(rec.universeId);
    }
    const existing = catalog.planetsById.get(rec.worldId);
    if (existing) {
      onTravelToPlanet(existing, true);
      return;
    }
    const parsed = parseSeed64Hex(rec.planetSeed64);
    if (parsed !== null) {
      const { planet } = resolveWorldBySeed64({
        seed64: parsed,
        universeNode,
        sceneCoordsOverride: rec.systemCoords,
      });
      onTravelToPlanet(planet, true);
    }
  };

  const canAffordTech = (node: TechNodeDefinition): boolean => {
    if (telemetry.credits < node.costCredits || telemetry.nanites < node.costNanites) return false;
    for (const [res, amt] of Object.entries(node.costResources) as Array<[ResourceId, number]>) {
      if ((telemetry.inventory[res] ?? 0) < amt) return false;
    }
    if (node.requires && !spacecraft.unlockedTechIds.includes(node.requires)) return false;
    return true;
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-[#070b14] px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-6xl space-y-6 sm:space-y-8">
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5 sm:pb-6">
          <div>
            <p className="text-xs font-medium text-sky-400">
              {catalog.universeName} · {catalog.compactCode} · {spacecraft.shipName}
            </p>
            <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
              Nave, Portais &amp; Universo Procedural 2⁶⁴
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
              Sintonize qualquer endereço de 12 glifos ou coordenada de 64 bits para calcular mundos sob demanda sem ocupar espaço infinito; tudo que você explorar fica gravado no save.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {returnAnchor && returnWorld && (
              <button
                type="button"
                onClick={onReturnToAnchor}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-300 hover:bg-amber-500/20 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
                Retornar a {returnWorld.name}
              </button>
            )}
            <button
              type="button"
              onClick={onTakeoffToFlight}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 whitespace-nowrap shrink-0"
            >
              <PlaneTakeoff className="h-4 w-4" />
              Decolar em Voo 3D
            </button>
            <button
              type="button"
              onClick={onCloseTo3D}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              Superfície 3D
            </button>
          </div>
        </div>

        {/* Painel Matemático 64-bit (2^64) */}
        <section className="rounded-xl border border-cyan-500/30 bg-[#0b1326] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-cyan-400" />
              <h2 className="font-display text-base font-bold text-slate-100 sm:text-lg">
                Motor Procedural de 64 Bits (Escala No Man&apos;s Sky)
              </h2>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-cyan-300">
              Seed Atual: 0x{activePlanet.seed64 ?? '0000000000000000'}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Capacidade 2⁶⁴</p>
              <p className="font-mono-tabular mt-1 text-sm font-bold text-slate-100">
                {NMS_CAPACITY_FORMATTED}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">~18,4 quintilhões de planetas</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Por Sistema Estelar</p>
              <p className="font-mono-tabular mt-1 text-sm font-bold text-amber-300">
                1 a 6 corpos celestes
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">Planetas e luas calculados por seed</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Tempo a 1s por planeta</p>
              <p className="font-mono-tabular mt-1 text-sm font-bold text-sky-300">
                {EXPLORATION_YEARS_AT_1_SEC_FORMATTED} anos
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">~585 bilhões de anos</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Salvos no Seu Save</p>
              <p className="font-mono-tabular mt-1 text-sm font-bold text-emerald-300">
                {savedExploredList.length} mundos · {exploredUniverses.length} univ.
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">Sob demanda · só visitados ocupam save</p>
            </div>
          </div>

          {/* Motor Autônomo Contínuo 2^64: expansão contínua de multiverso, universos, galáxias, astros e mundos */}
          <div className="mt-4 rounded-lg border border-emerald-500/30 bg-slate-950/75 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-emerald-300">
                  Expansão Autônoma Contínua 2⁶⁴ {autonomous.enabled ? '· Gerando sem parar' : '· Pausada'}
                </p>
                <p className="font-mono-tabular mt-0.5 text-[11px] text-slate-400">
                  Cursor: 0x{autonomous.cursorSeed64} · Setor G{autonomous.currentGalaxyIndex + 1} ({autonomous.currentSector.x}, {autonomous.currentSector.y}, {autonomous.currentSector.z})
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleAutonomous}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                    autonomous.enabled
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {autonomous.enabled ? 'Pausar Auto' : 'Retomar Auto'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeAutonomousSpeed(autonomous.intervalMs <= 700 ? 1600 : 600)
                  }
                  className="rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
                >
                  {autonomous.intervalMs <= 700 ? 'Modo Turbo (0.6s)' : 'Acelerar (Turbo)'}
                </button>
                <button
                  type="button"
                  onClick={onBurstAutonomous}
                  className="rounded-md border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  +10 Sistemas Agora
                </button>
              </div>
            </div>

            <div className="font-mono-tabular mt-3 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-5">
              <div className="rounded-md border border-slate-800 bg-slate-900/70 p-2">
                <span className="text-[10px] text-slate-400">Universos / Big Bangs</span>
                <div className="text-sm font-bold text-violet-300">
                  {autonomous.totalUniversesExpanded} / {autonomous.totalBigBangsGenerated ?? 0}
                </div>
              </div>
              <div className="rounded-md border border-slate-800 bg-slate-900/70 p-2">
                <span className="text-[10px] text-slate-400">Realidades / Galáxias</span>
                <div className="text-sm font-bold text-sky-300">
                  {autonomous.totalRealitiesGenerated ?? 1} / {autonomous.totalGalaxiesCharted}
                </div>
              </div>
              <div className="rounded-md border border-slate-800 bg-slate-900/70 p-2">
                <span className="text-[10px] text-slate-400">Sistemas Solar / Lunar</span>
                <div className="text-sm font-bold text-cyan-300">
                  {autonomous.totalSystemsGenerated} / {autonomous.totalLunarSystemsGenerated ?? 0}
                </div>
              </div>
              <div className="rounded-md border border-slate-800 bg-slate-900/70 p-2">
                <span className="text-[10px] text-slate-400">Astros Profundos (9 tipos)</span>
                <div className="text-sm font-bold text-amber-300">
                  {autonomous.totalAstrosGenerated}
                </div>
              </div>
              <div className="rounded-md border border-slate-800 bg-slate-900/70 p-2">
                <span className="text-[10px] text-slate-400">Varredura 2⁶⁴ (24h/dia)</span>
                <div className="text-sm font-bold text-emerald-300">
                  {(autonomous.trillionPossibilitiesScanned ?? 0).toLocaleString('pt-BR')} trilhões
                </div>
              </div>
            </div>

            <div className="font-mono-tabular mt-2 grid grid-cols-2 gap-2 text-[11px] text-slate-300 sm:grid-cols-6">
              <div className="rounded border border-slate-800/80 bg-slate-900/50 px-2 py-1">
                Bur. Negros: <span className="text-amber-300">{autonomous.totalBlackHolesGenerated ?? 0}</span>
              </div>
              <div className="rounded border border-slate-800/80 bg-slate-900/50 px-2 py-1">
                Bur. Brancos: <span className="text-sky-200">{autonomous.totalWhiteHolesGenerated ?? 0}</span>
              </div>
              <div className="rounded border border-slate-800/80 bg-slate-900/50 px-2 py-1">
                Quasares: <span className="text-violet-300">{autonomous.totalQuasarsGenerated ?? 0}</span>
              </div>
              <div className="rounded border border-slate-800/80 bg-slate-900/50 px-2 py-1">
                Constelações: <span className="text-yellow-300">{autonomous.totalConstellationsGenerated ?? 0}</span>
              </div>
              <div className="rounded border border-slate-800/80 bg-slate-900/50 px-2 py-1">
                Cometas: <span className="text-cyan-300">{autonomous.totalCometsGenerated ?? 0}</span>
              </div>
              <div className="rounded border border-slate-800/80 bg-slate-900/50 px-2 py-1">
                Meteoros: <span className="text-orange-300">{autonomous.totalMeteorsGenerated ?? 0}</span>
              </div>
            </div>

            <p className="mt-2.5 truncate text-xs text-slate-300">
              Último evento 24/7: <span className="text-emerald-300">{autonomous.lastEventSummary}</span>
            </p>

            {autonomous.recentFrontier.length > 0 && (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {autonomous.recentFrontier.slice(0, 4).map((item) => (
                  <div
                    key={item.planetSeed64}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-900/60 px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-100">
                        {item.leadWorldName}
                      </p>
                      <p className="font-mono-tabular truncate text-[10px] text-cyan-300">
                        G{item.galaxyIndex + 1} · {item.bodiesCount}p · 0x{item.planetSeed64.slice(-6)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = parseSeed64Hex(item.planetSeed64);
                        if (parsed !== null) {
                          const { planet } = resolveWorldBySeed64({
                            seed64: parsed,
                            universeNode,
                            sceneCoordsOverride: item.coordinates,
                          });
                          onTravelToPlanet(planet, true);
                        }
                      }}
                      className="rounded bg-sky-500/20 px-2 py-1 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/30 shrink-0"
                    >
                      Ir
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Discador de 16 Glifos + Coordenada 64-bit + Lista de Mundos Salvos */}
        <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-5 rounded-xl border border-slate-800 bg-[#0d1424] p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Discador de 16 Glifos &amp; Seed 64-bit
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRandom64World}
                  className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Sortear Mundo 2⁶⁴
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSeed64Input('');
                    setDialed((prev) => prev.slice(0, -1));
                  }}
                  disabled={dialed.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                >
                  <Delete className="h-3.5 w-3.5" />
                  Apagar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSeed64Input('');
                    setDialed('');
                  }}
                  className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Limpar
                </button>
              </div>
            </div>

            {/* Entrada direta de Coordenada Quântica ou Seed 64-bit */}
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <label htmlFor="seed64-input" className="text-xs font-medium text-slate-400">
                Coord. Quântica / Seed 64-bit:
              </label>
              <input
                id="seed64-input"
                type="text"
                maxLength={48}
                value={seed64Input}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setSeed64Input(val);
                  const qParsed = parseQuantumJumpInput(val, 1, 0);
                  if (qParsed) {
                    setDialed(qParsed.decoded.glyphAddress);
                    return;
                  }
                  const parsed = parseSeed64Hex(val);
                  if (parsed !== null) {
                    const { planet } = resolveWorldBySeed64({ seed64: parsed, universeNode });
                    setDialed(planet.glyphAddress);
                  }
                }}
                placeholder="U2·G3·(120,-4,300)·S42·P2 ou 4A9F12C088E10002"
                className="font-mono-tabular min-w-[180px] flex-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-6 gap-2 sm:grid-cols-12">
              {Array.from({ length: 12 }).map((_, idx) => {
                const hex = dialed[idx];
                const glyph = PORTAL_GLYPHS.find((g) => g.hex === hex);
                return (
                  <div
                    key={idx}
                    className={`flex h-12 flex-col items-center justify-center rounded-lg border text-center ${
                      glyph
                        ? 'border-sky-500/50 bg-sky-950/40 text-sky-200'
                        : 'border-slate-800 bg-slate-950/60 text-slate-600'
                    }`}
                  >
                    <span className="text-base leading-none">{glyph ? glyph.symbol : '·'}</span>
                    <span className="font-mono-tabular mt-0.5 text-[10px]">
                      {glyph ? glyph.hex : idx + 1}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {PORTAL_GLYPHS.map((glyph) => (
                <button
                  key={glyph.hex}
                  type="button"
                  onClick={() => {
                    if (dialed.length >= 12) return;
                    setSeed64Input('');
                    setDialed((p) => p + glyph.hex);
                  }}
                  disabled={dialed.length >= 12}
                  className="flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-2 text-slate-200 hover:border-sky-500/60 hover:bg-slate-800 disabled:opacity-40"
                >
                  <span className="text-lg leading-none text-sky-300">{glyph.symbol}</span>
                  <span className="font-mono-tabular mt-1 text-[10px] text-slate-400">
                    {glyph.hex} · {glyph.name}
                  </span>
                </button>
              ))}
            </div>

            <div className="border-t border-slate-800 pt-4">
              {resolvedTarget ? (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-xs text-slate-400">
                      {getBiomeLabel(resolvedTarget.biome)} · {resolvedTarget.bodiesInSystem ?? 1} corpos ·{' '}
                      <span className="font-mono-tabular text-sky-300">
                        {(resolvedTarget.gravityG ?? 1).toFixed(2)}g
                      </span>
                      {resolvedTarget.distanceAu !== undefined && (
                        <> · {resolvedTarget.distanceAu.toFixed(2)} UA</>
                      )}
                    </p>
                    <h3 className="font-display text-lg font-bold text-slate-50">
                      {resolvedTarget.name}
                    </h3>
                    <p className="font-mono-tabular text-[11px] text-cyan-300">
                      {parsedQuantumPreview
                        ? parsedQuantumPreview.quantumCoord
                        : formatPlanetQuantumCoord(resolvedTarget)}{' '}
                      · Seed 0x{resolvedTarget.seed64} · Glifos {resolvedTarget.glyphAddress}
                    </p>
                    {resolvedTargetPlan && (
                      <p className="font-mono-tabular text-[11px] text-emerald-300">
                        Δv Transf.: {resolvedTargetPlan.requiredDeltaVMs} m/s · Janela{' '}
                        {resolvedTargetPlan.launchWindowEfficiencyPct}% · Solar{' '}
                        {resolvedTargetPlan.solarPowerWatts} W ·{' '}
                        {formatDsnLatency(resolvedTargetPlan.commLatencySec)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={resolvedTarget.id === activePlanet.id && !parsedQuantumPreview}
                    onClick={() => {
                      if (parsedQuantumPreview && onQuantumJump) {
                        onQuantumJump(seed64Input, { toFlightOrbit: false });
                        return;
                      }
                      onTravelToPlanet(resolvedTarget, true);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    <Compass className="h-4 w-4" />
                    {resolvedTarget.id === activePlanet.id && !parsedQuantumPreview
                      ? 'Planeta Atual'
                      : parsedQuantumPreview
                        ? 'Salto Quântico'
                        : 'Calcular & Saltar'}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Complete 12 glifos ou sorteie uma coordenada 2⁶⁴ para materializar um planeta sob demanda.
                </p>
              )}
            </div>
          </div>

          {/* Mundos & Universos Salvos + Camada NASA + Setor Atual */}
          <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0d1424] p-6 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-emerald-400" />
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Diário &amp; Catálogo NASA
                </h2>
              </div>
              <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setListFilter('nasa')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    listFilter === 'nasa' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  NASA ({nasaRealPlanets.length})
                </button>
                <button
                  type="button"
                  onClick={() => setListFilter('saved')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    listFilter === 'saved' ? 'bg-sky-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  Salvos ({savedExploredList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setListFilter('sector')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    listFilter === 'sector' ? 'bg-sky-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  Setor ({allSectorPlanets.length})
                </button>
              </div>
            </div>

            {listFilter === 'saved' ? (
              <div className="space-y-3">
                {/* Universos Explorados */}
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
                    <Globe2 className="h-3.5 w-3.5" />
                    Universos Explorados no Save ({exploredUniverses.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {exploredUniverses.map((u) => (
                      <button
                        key={u.universeId}
                        type="button"
                        onClick={() => onSwitchUniverse(u.universeId)}
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                          u.universeId === catalog.universeId
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {u.compactCode} · {u.name.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mundos Visitados e Salvos */}
                <div className="max-h-[360px] space-y-2.5 overflow-y-auto pr-1">
                  {savedExploredList.map((rec) => {
                    const isCurrent = rec.worldId === activePlanet.id;
                    return (
                      <div
                        key={rec.worldId}
                        className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${
                          isCurrent
                            ? 'border-sky-500/60 bg-sky-950/30'
                            : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[11px] text-emerald-300">
                            {rec.universeName.split(' ')[0]} · {getBiomeLabel(rec.biome)} · {rec.visitCount}x
                          </p>
                          <p className="truncate text-sm font-semibold text-slate-100">
                            {rec.worldName}
                          </p>
                          <p className="font-mono-tabular mt-0.5 text-[10px] text-sky-400">
                            0x{rec.planetSeed64} · Glifo {rec.glyphAddress} · {rec.bodiesInSystem} corpos
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setDialed(rec.glyphAddress);
                              setSeed64Input(rec.planetSeed64);
                            }}
                            className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                          >
                            Ver
                          </button>
                          <button
                            type="button"
                            disabled={isCurrent}
                            onClick={() => handleJumpSavedRecord(rec)}
                            className="rounded-md bg-sky-500/20 px-2.5 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/30 disabled:opacity-40"
                          >
                            Saltar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : listFilter === 'nasa' ? (
              <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
                {nasaRealPlanets.map((planet) => {
                  const isCurrent = planet.id === activePlanet.id;
                  return (
                    <div
                      key={planet.id}
                      className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${
                        isCurrent
                          ? 'border-emerald-400/70 bg-emerald-950/30'
                          : 'border-emerald-500/25 bg-slate-900/70 hover:border-emerald-400/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-medium text-emerald-300">
                          {planet.nasaMissionTag ?? 'Catálogo NASA Real'}
                        </p>
                        <p className="truncate text-sm font-semibold text-slate-100">{planet.name}</p>
                        <p className="font-mono-tabular mt-0.5 text-[11px] text-slate-300">
                          {(planet.gravityG ?? 1).toFixed(2)}g · {planet.distanceAu?.toFixed(2) ?? '1.00'} UA ·{' '}
                          {planet.orbitalPeriodDays ? `${Math.round(planet.orbitalPeriodDays)}d` : '—'} ·{' '}
                          Hab. {planet.habitabilityScore ?? 50}%
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setDialed(planet.glyphAddress);
                            setSeed64Input(planet.seed64 ?? '');
                          }}
                          className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                        >
                          Ver
                        </button>
                        <button
                          type="button"
                          disabled={isCurrent}
                          onClick={() => onTravelToPlanet(planet, true)}
                          className="rounded-md bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-40"
                        >
                          Missão
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
                {allSectorPlanets.map((planet) => {
                  const isCurrent = planet.id === activePlanet.id;
                  const isVisited = visitedWorldIds.has(planet.id);
                  const layerLabel =
                    planet.universeLayer === 'nasa-real'
                      ? 'NASA'
                      : planet.universeLayer === 'procedural-64'
                        ? '2⁶⁴'
                        : 'Canônico';
                  return (
                    <div
                      key={planet.id}
                      className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${
                        isCurrent
                          ? 'border-sky-500/60 bg-sky-950/30'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs text-slate-400">
                          {layerLabel} ·{' '}
                          {planet.isMoon ? `Lua de ${planet.parentPlanetName}` : getBiomeLabel(planet.biome)} ·{' '}
                          {(planet.gravityG ?? 1).toFixed(2)}g · {isVisited ? 'Salvo' : 'Sob demanda'}
                        </p>
                        <p className="truncate text-sm font-semibold text-slate-100">{planet.name}</p>
                        <p className="font-mono-tabular mt-0.5 text-[11px] text-sky-400">
                          {formatPlanetQuantumCoord(planet)} · Glifo {planet.glyphAddress}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setDialed(planet.glyphAddress);
                            setSeed64Input(planet.seed64 ?? '');
                          }}
                          className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                        >
                          Carregar
                        </button>
                        <button
                          type="button"
                          disabled={isCurrent}
                          onClick={() => onTravelToPlanet(planet, true)}
                          className="rounded-md bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/30 disabled:opacity-40"
                        >
                          Saltar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Status da Nave & Engenharia Orbital (Tsiolkovsky / KSP / NASA) */}
        <section className="space-y-4">
          <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0d1424] p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-400">
                  Nível {spacecraft.tierLevel} · {getShipTierTitle(spacecraft.tierLevel)} · {spacecraft.flightsCompleted} decolagens
                </p>
                <h2 className="font-display mt-1 text-xl font-bold text-slate-50">
                  {spacecraft.shipName}
                </h2>
              </div>
              <div className="font-mono-tabular flex flex-wrap items-center gap-4 text-sm text-slate-200">
                <div>
                  <span className="text-xs text-slate-400">Casco / Escudos</span>
                  <div className="font-semibold text-emerald-300">
                    {Math.round(normShip.hullIntegrity)}% · {Math.round(normShip.shieldsPct ?? 100)}%
                  </div>
                </div>
                <div>
                  <span className="text-xs text-slate-400">Combustível</span>
                  <div className="font-semibold text-sky-300">
                    {Math.round(spacecraft.fuel)} / {spacecraft.maxFuel}%
                  </div>
                </div>
                <div>
                  <span className="text-xs text-slate-400">Cargas Dobra</span>
                  <div className="font-semibold text-amber-300">{spacecraft.warpCharges} saltos</div>
                </div>
                <button
                  type="button"
                  onClick={onRefuelShip}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Fuel className="h-3.5 w-3.5 text-amber-400" />
                  Abastecer (15 C · 10 Na)
                </button>
                {onRepairShip && (
                  <button
                    type="button"
                    onClick={onRepairShip}
                    className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Wrench className="h-3.5 w-3.5 text-emerald-300" />
                    Reparar (15 Fe)
                  </button>
                )}
              </div>
            </div>

            {onSelectShipClass && (
              <div className="grid grid-cols-1 gap-2.5 border-t border-slate-800/80 pt-3 sm:grid-cols-3">
                {(['explorer', 'heavy', 'scientific'] as const).map((cls) => {
                  const spec = SPACECRAFT_CLASS_CATALOG[cls];
                  const selected = activeShipClass === cls;
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => onSelectShipClass(cls)}
                      className={`rounded-lg border p-3 text-left transition-colors ${
                        selected
                          ? 'border-sky-400 bg-sky-950/35'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-slate-100">{spec.label}</span>
                        <span className="font-mono-tabular text-[10px] text-sky-300">
                          {selected ? '● Ativa' : `${Math.round(spec.dryMassKg / 1000)}t`}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-400">{spec.roleSummary}</p>
                      <p className="font-mono-tabular mt-1.5 text-[10px] text-slate-300">
                        Blindagem {Math.round(spec.armorRating * 100)}% · Tmax {Math.round(spec.thermalShieldLimitK - 273.15)}°C · Rad {Math.round(spec.radiationProtection * 100)}%
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="font-mono-tabular grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-3 text-xs sm:grid-cols-5">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                <span className="text-[10px] text-slate-400">Δv Disponível (Tsiolkovsky)</span>
                <div className="mt-0.5 text-sm font-bold text-emerald-300">
                  {shipMissionSpec.availableDeltaVMs} m/s
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                <span className="text-[10px] text-slate-400">Impulso Específico</span>
                <div className="mt-0.5 text-sm font-bold text-sky-300">
                  {shipMissionSpec.ispSeconds} s (Isp)
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                <span className="text-[10px] text-slate-400">Massa Total Úmida</span>
                <div className="mt-0.5 text-sm font-bold text-slate-100">
                  {shipMissionSpec.wetMassTons} t
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                <span className="text-[10px] text-slate-400">Energia Solar Local</span>
                <div className="mt-0.5 text-sm font-bold text-amber-300">
                  {shipMissionSpec.solarPowerWatts} W
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                <span className="text-[10px] text-slate-400">Telemetria DSN</span>
                <div className="mt-0.5 text-sm font-bold text-cyan-300">
                  {formatDsnLatency(shipMissionSpec.commLatencySec)}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {TECH_TREE_CATALOG.map((node) => {
              const unlocked = spacecraft.unlockedTechIds.includes(node.id);
              const affordable = canAffordTech(node);
              return (
                <article
                  key={node.id}
                  className={`flex flex-col justify-between rounded-xl border p-4 ${
                    unlocked
                      ? 'border-emerald-500/40 bg-emerald-950/20'
                      : 'border-slate-800 bg-[#0d1424]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{node.category}</span>
                      <span className="font-mono-tabular">Tier {node.tier}</span>
                    </div>
                    <h3 className="font-display mt-1.5 text-base font-semibold text-slate-100">
                      {node.name}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{node.description}</p>
                    <p className="font-mono-tabular mt-2.5 text-[11px] text-slate-300">
                      {node.costCredits} u · {node.costNanites} nanitas ·{' '}
                      {Object.entries(node.costResources)
                        .map(([r, a]) => `${a} ${r}`)
                        .join(', ')}
                    </p>
                  </div>
                  <div className="mt-3 pt-2">
                    <button
                      type="button"
                      disabled={unlocked || !affordable}
                      onClick={() => onUnlockTech(node)}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                        unlocked
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : affordable
                            ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                            : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      <Cpu className="h-3.5 w-3.5" />
                      {unlocked ? 'Tecnologia Instalada' : 'Pesquisar & Instalar'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          {/* Frota Autônoma Cowila (Fase 5.1) */}
          {onDispatchFleet && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0d1424] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-100">
                    Frota Autônoma Cowila (Expedições Paralelas · Fase 5.1)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Despache fragatas para mapear o espaço 2⁶⁴, minerar cinturões ou calibrar telemetria NASA DSN.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onDispatchFleet('recon-64')}
                    className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    + Reconhecimento 2⁶⁴
                  </button>
                  <button
                    type="button"
                    onClick={() => onDispatchFleet('mining-belt')}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                  >
                    + Mineração Cinturão
                  </button>
                  <button
                    type="button"
                    onClick={() => onDispatchFleet('telemetry-nasa')}
                    className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    + Telemetria NASA
                  </button>
                </div>
              </div>

              {fleetExpeditions.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {fleetExpeditions.map((exp) => {
                    const ready = Date.now() >= exp.startedAt + exp.durationMs;
                    return (
                      <div
                        key={exp.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-100">{exp.vesselName}</p>
                          <p className="truncate text-[11px] text-slate-400">{exp.targetName}</p>
                          <p className="font-mono-tabular mt-0.5 text-[10px] text-emerald-300">
                            +{exp.rewardCredits} Cr · +{exp.rewardNanites} Na · +{exp.rewardAmount} {exp.rewardResource}
                          </p>
                        </div>
                        {onClaimFleetExpedition && (
                          <button
                            type="button"
                            disabled={!ready || exp.claimed}
                            onClick={() => onClaimFleetExpedition(exp.id)}
                            className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold shrink-0 ${
                              exp.claimed
                                ? 'bg-slate-800 text-slate-500'
                                : ready
                                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                                  : 'border border-slate-700 bg-slate-900 text-amber-300'
                            }`}
                          >
                            {exp.claimed ? 'Coletada' : ready ? 'Coletar' : 'Em Rota'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
