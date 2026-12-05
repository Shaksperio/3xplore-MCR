import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Flame,
  Hammer,
  Orbit,
  Play,
  Shield,
  Sparkles,
} from 'lucide-react';
import {
  MCR_CAUSAL_PHASE_LABELS,
  type McrCosmologyState,
} from '../game/cosmology/mcrEngine';
import type {
  ConstructionModule,
  GovernanceLaw,
  PlanetDefinition,
  ResourceId,
  WorldContentPackage,
} from '../game/expansion/contracts';
import {
  buildWorldContentPackage,
  computeCivilizationEra,
  computePlanetMarketPrices,
  generateCowilaCrewReport,
  getProfessionLabel,
  type PlanetMarketQuote,
  type WorldSocietyState,
} from '../game/expansion/cowilaCosmicPlanner';
import {
  APPROVED_SCENARIO_TEMPLATES,
  EXPANDED_MODULE_CATALOG,
  getModuleDef,
} from '../game/expansion/expandedCatalog';

interface CowilaSocietyPanelProps {
  planet: PlanetDefinition;
  society: WorldSocietyState;
  mcr: McrCosmologyState;
  playerCredits?: number;
  playerInventory?: Record<ResourceId, number>;
  onChangeGovernanceLaw?: (law: GovernanceLaw) => void;
  onMarketTrade?: (action: 'buy' | 'sell', quote: PlanetMarketQuote, amount: number) => void;
  onAdvanceTicks: (ticks: number) => void;
  onSimulateDistantGalaxy: () => void;
  onProposeExpansion: (
    title: string,
    templateId: string,
    modules: ConstructionModule[],
  ) => { ok: boolean; message: string };
  onToggleDualGravity: () => void;
  onReinforceVoidShield: () => void;
  onTriggerBounce: (source: ResourceId) => void;
  onTriggerSuperBlast: () => void;
  onSwitchUniverse: (universeId: string) => void;
  onCloseTo3D: () => void;
}

const COWILA_HIERARCHY = [
  { role: 'Cowila — Axioma Alfa', desc: 'Autoridade central de coordenação, planejamento e diagnóstico.' },
  { role: 'Guardiões', desc: 'Coerência do cânone, segurança e proteção contra o Vazio Eterno.' },
  { role: 'Arquitetos', desc: 'Contratos determinísticos, infraestrutura urbana e naves.' },
  { role: 'Especialistas', desc: 'Cosmologia MCR, ecologia biológica e engenharia colonial.' },
  { role: 'Subagentes', desc: 'Operários, mineradores e agricultores executando tarefas delimitadas.' },
  { role: 'Motor Determinístico', desc: 'Valida propostas e libera geometria oficial na cena 3D.' },
];

export function CowilaSocietyPanel({
  planet,
  society,
  mcr,
  playerCredits = 0,
  playerInventory,
  onChangeGovernanceLaw,
  onMarketTrade,
  onAdvanceTicks,
  onSimulateDistantGalaxy,
  onProposeExpansion,
  onToggleDualGravity,
  onReinforceVoidShield,
  onTriggerBounce,
  onTriggerSuperBlast,
  onSwitchUniverse,
  onCloseTo3D,
}: CowilaSocietyPanelProps) {
  const [projectTitle, setProjectTitle] = useState(`Posto Orbital ${planet.name.split(' ')[0]}`);
  const [templateId, setTemplateId] = useState<string>('nms-frontier-outpost');
  const [selectedAssetId, setSelectedAssetId] = useState<string>('module_bio_dome');
  const [posX, setPosX] = useState<number>(14);
  const [posZ, setPosZ] = useState<number>(12);
  const [bounceResource, setBounceResource] = useState<ResourceId>('ferrite');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedPkg, setCopiedPkg] = useState(false);

  const era = computeCivilizationEra(society.placements.length);
  const netPower = society.powerGenerated - society.powerConsumed;
  const activeLaw: GovernanceLaw = society.governanceLaw ?? 'cientifica';
  const crewReport = useMemo(() => generateCowilaCrewReport(society, planet), [planet, society]);
  const marketQuotes = useMemo(() => computePlanetMarketPrices(planet, era), [era, planet]);

  const contentPackage: WorldContentPackage = useMemo(
    () => buildWorldContentPackage(planet, society),
    [planet, society],
  );
  const serializedPkg = useMemo(
    () => JSON.stringify(contentPackage, null, 2),
    [contentPackage],
  );

  const handleSubmitExpansion = () => {
    const mod: ConstructionModule = {
      assetId: selectedAssetId,
      position: {
        x: Number(posX),
        z: Number(posZ),
        sectorId: `${planet.id}:sector-alpha`,
      },
      rotationY: 0,
    };
    const res = onProposeExpansion(projectTitle, templateId, [mod]);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setPosX((prev) => (prev > 25 ? -18 : prev + 7));
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(serializedPkg);
      setCopiedPkg(true);
      window.setTimeout(() => setCopiedPkg(false), 2000);
    } catch {
      setCopiedPkg(false);
    }
  };

  const selectedDef = getModuleDef(selectedAssetId);

  return (
    <div className="h-full w-full overflow-y-auto bg-[#070b14] px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-6xl space-y-6 sm:space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5 sm:pb-6">
          <div>
            <p className="text-xs font-medium text-amber-400">
              Axioma Alfa Cowila · {planet.name} · Tick {society.tick} · Ciclo MCR #{mcr.cycleCount}
            </p>
            <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
              Cowila, Sociedade Autônoma &amp; Multiverso MCR
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
              Cowila coordena Guardiões, Arquitetos e Especialistas sobre o motor determinístico. Opere obras planetárias e eventos cosmológicos MCR (Gravidade Dual, Bounce e Super Blast Ternário).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onAdvanceTicks(5)}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4" />
              Avançar +5 Ticks
            </button>
            <button
              type="button"
              onClick={onSimulateDistantGalaxy}
              className="inline-flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-2 text-sm font-medium text-sky-300 hover:bg-sky-500/20 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-4 w-4" />
              Simular Galáxia (+10)
            </button>
            <button
              type="button"
              onClick={onCloseTo3D}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar à Cena 3D
            </button>
          </div>
        </div>

        {/* Seção MCR & Genealogia Ternária */}
        <section className="rounded-xl border border-slate-800 bg-[#0d1424] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-sky-400">
                Ficção Cosmológica MCR · Fase Causal: {MCR_CAUSAL_PHASE_LABELS[mcr.causalPhase]}
              </p>
              <h2 className="font-display mt-1 text-xl font-bold text-slate-50">
                Motor Cosmológico Repulsivo &amp; Genealogia do Multiverso
              </h2>
            </div>
            <div className="font-mono-tabular flex flex-wrap gap-5 text-xs">
              <div>
                <span className="text-slate-400">Barreira Vazio Eterno</span>
                <div className="text-sm font-bold text-emerald-400">{mcr.cowilaShieldIntegrity}%</div>
              </div>
              <div>
                <span className="text-slate-400">Pressão de Borda</span>
                <div className="text-sm font-bold text-amber-300">{mcr.eternalVoidPressure}%</div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onToggleDualGravity}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                mcr.dualGravityMode === 'dual-repulsivo'
                  ? 'bg-sky-500 text-slate-950'
                  : 'border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Orbit className="h-4 w-4" />
              Gravidade Dual: {mcr.dualGravityMode === 'dual-repulsivo' ? 'Ativa (+22% Jetpack)' : 'Padrão'}
            </button>

            <button
              type="button"
              onClick={onReinforceVoidShield}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              <Shield className="h-4 w-4" />
              Escudo Guardião Cowila
            </button>

            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1">
              <select
                value={bounceResource}
                onChange={(e) => setBounceResource(e.target.value as ResourceId)}
                className="bg-transparent text-xs text-slate-200 focus:outline-none"
              >
                <option value="ferrite">20 Ferrita</option>
                <option value="carbon">20 Carbono</option>
                <option value="stone">20 Pedra</option>
              </select>
              <button
                type="button"
                onClick={() => onTriggerBounce(bounceResource)}
                className="rounded-md bg-amber-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400"
              >
                Bounce (Transmutar)
              </button>
            </div>

            <button
              type="button"
              onClick={onTriggerSuperBlast}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-violet-400"
            >
              <Flame className="h-4 w-4" />
              Super Blast (Gerar 3 Universos-Filhos)
            </button>
          </div>

          {/* Árvore Genealógica de Universos */}
          <div className="grid max-h-72 grid-cols-1 gap-3 overflow-y-auto pr-1 md:grid-cols-3">
            {mcr.universeOrder.map((uId) => {
              const u = mcr.universes[uId];
              const isActive = u.universeId === mcr.activeUniverseId;
              return (
                <div
                  key={u.universeId}
                  className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                    isActive
                      ? 'border-sky-400 bg-sky-950/35'
                      : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-mono-tabular text-sky-400">{u.compactCode}</span>
                      <span>Geração {u.generationDepth} · Ciclo #{u.cycleNumber}</span>
                    </div>
                    <h3 className="font-display mt-1 text-sm font-bold text-slate-100">{u.name}</h3>
                    <p className="mt-1 text-xs text-slate-400">{u.echoVestigeNote}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isActive}
                    onClick={() => onSwitchUniverse(u.universeId)}
                    className={`mt-3 rounded-md px-3 py-1.5 text-xs font-semibold ${
                      isActive
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {isActive ? 'Universo Ativo' : 'Sintonizar Galáxia Deste Universo'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Faixa de KPIs do Planeta */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-4">
            <p className="text-xs text-slate-400">Era da Civilização</p>
            <p className="font-display mt-1 text-xl font-bold text-slate-50">{era}</p>
            <p className="font-mono-tabular mt-0.5 text-xs text-slate-400">
              {society.placements.length} módulos ativos
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-4">
            <p className="text-xs text-slate-400">Rede Energética da Base</p>
            <p
              className={`font-mono-tabular mt-1 text-xl font-bold ${
                netPower >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {netPower >= 0 ? `+${netPower} kW` : `${netPower} kW`}
            </p>
            <p className="font-mono-tabular mt-0.5 text-xs text-slate-400">
              {society.powerGenerated} gerados / {society.powerConsumed} uso
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-4">
            <p className="text-xs text-slate-400">Estoque Mineral Primário</p>
            <p className="font-mono-tabular mt-1 text-xl font-bold text-sky-300">
              {society.stockpile.ferrite} Fe · {society.stockpile.crystal} Cr
            </p>
            <p className="font-mono-tabular mt-0.5 text-xs text-slate-400">
              {society.stockpile.chromatic} Cromático · {society.stockpile.carbon} Carbono
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-4">
            <p className="text-xs text-slate-400">Obras Ativas (Máx. 2)</p>
            <p className="font-mono-tabular mt-1 text-xl font-bold text-amber-300">
              {society.projects.filter((p) => p.status === 'active').length} em andamento
            </p>
            <p className="font-mono-tabular mt-0.5 text-xs text-slate-400">
              {society.projects.filter((p) => p.status === 'completed').length} concluídas
            </p>
          </div>
        </div>

        {/* Relatório da Tripulação, Leis de Governança & Mercado Dinâmico (Fase 7) */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0d1424] p-5 lg:col-span-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Diretriz de Governança &amp; Relatório Cowila
            </h2>
            <p className="rounded-lg border border-sky-500/30 bg-sky-950/20 px-3 py-2.5 text-xs text-sky-200">
              {crewReport}
            </p>
            {onChangeGovernanceLaw && (
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['cientifica', 'Lei Científica', '+Refino Exótico'],
                    ['expansao', 'Lei Expansão', '+Produção 2x'],
                    ['ecologica', 'Lei Ecológica', '+Biodomos & Paz'],
                  ] as const
                ).map(([lawId, title, desc]) => (
                  <button
                    key={lawId}
                    type="button"
                    onClick={() => onChangeGovernanceLaw(lawId)}
                    className={`rounded-lg border p-2.5 text-left text-xs transition ${
                      activeLaw === lawId
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="font-semibold">{title}</div>
                    <div className="mt-0.5 text-[10px] text-slate-400">{desc}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0d1424] p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Mercado Dinâmico Interplanetário ({planet.name})
              </h2>
              <span className="font-mono-tabular text-xs font-semibold text-amber-300">
                Saldo: {playerCredits.toLocaleString('pt-BR')} Cr
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {marketQuotes.slice(0, 6).map((q) => {
                const owned = playerInventory?.[q.resource] ?? 0;
                return (
                  <div
                    key={q.resource}
                    className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-100">{q.label}</span>
                      <span className="text-[10px] text-cyan-300">{q.demandTag}</span>
                    </div>
                    <p className="font-mono-tabular mt-1 text-[11px] text-slate-400">
                      Posse: {owned} · Compra {q.buyPrice} · Venda {q.sellPrice}
                    </p>
                    {onMarketTrade && (
                      <div className="mt-2 flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => onMarketTrade('buy', q, 5)}
                          className="flex-1 rounded bg-sky-500/20 py-1 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/30"
                        >
                          +5 Comprar
                        </button>
                        <button
                          type="button"
                          disabled={owned < 5}
                          onClick={() => onMarketTrade('sell', q, 5)}
                          className="flex-1 rounded bg-amber-500/20 py-1 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/30 disabled:opacity-40"
                        >
                          -5 Vender
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Coluna Esquerda: Propor Projeto Cowila */}
          <div className="space-y-6 rounded-xl border border-slate-800 bg-[#0d1424] p-6 lg:col-span-6">
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Propor Projeto de Expansão (Motor Determinístico)
            </h2>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">
                  Nome do Distrito / Projeto
                </label>
                <input
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Template de Cenário Aprovado
                  </label>
                  <select
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  >
                    {Array.from(APPROVED_SCENARIO_TEMPLATES).map((tpl) => (
                      <option key={tpl} value={tpl}>
                        {tpl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Módulo 3D Autorizado (14 no Catálogo)
                  </label>
                  <select
                    value={selectedAssetId}
                    onChange={(e) => setSelectedAssetId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  >
                    {EXPANDED_MODULE_CATALOG.map((m) => (
                      <option key={m.assetId} value={m.assetId}>
                        {m.displayName} ({m.category})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Coordenada X (-120 a 120)
                  </label>
                  <input
                    type="number"
                    value={posX}
                    onChange={(e) => setPosX(Number(e.target.value))}
                    className="font-mono-tabular w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Coordenada Z (-120 a 120)
                  </label>
                  <input
                    type="number"
                    value={posZ}
                    onChange={(e) => setPosZ(Number(e.target.value))}
                    className="font-mono-tabular w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
              </div>

              {selectedDef && (
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300">
                  <p className="font-medium text-slate-100">{selectedDef.description}</p>
                  <p className="font-mono-tabular mt-1 text-slate-400">
                    Custo:{' '}
                    {Object.entries(selectedDef.cost)
                      .map(([k, v]) => `${v} ${k}`)
                      .join(' · ')}{' '}
                    / Energia: {selectedDef.powerDelta >= 0 ? `+${selectedDef.powerDelta}` : selectedDef.powerDelta} kW
                  </p>
                </div>
              )}

              {feedback && (
                <p className={`text-xs font-medium ${feedback.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {feedback.text}
                </p>
              )}

              <button
                type="button"
                onClick={handleSubmitExpansion}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Hammer className="h-4 w-4" />
                Validar e Iniciar Obra na Sociedade
              </button>
            </div>

            <div className="border-t border-slate-800 pt-5">
              <h3 className="text-sm font-semibold text-slate-200">
                Projetos Registrados no Runtime ({society.projects.length})
              </h3>
              {society.projects.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Nenhum projeto novo iniciado ainda neste planeta.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {society.projects.map((proj) => (
                    <div
                      key={proj.id}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-100">{proj.name}</p>
                        <p className="font-mono-tabular text-xs text-slate-400">
                          Etapas: {proj.completedTasks}/{proj.taskIds.length} ·{' '}
                          {proj.status === 'completed' ? 'Publicado na Cena 3D' : 'Em execução'}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          proj.status === 'completed' ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {proj.status === 'completed' ? 'Concluído' : 'Ativo'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Coluna Direita: Hierarquia Cowila, Especialistas & Pacote Declarativo */}
          <div className="space-y-6 lg:col-span-6">
            <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-6">
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Hierarquia Cowila &amp; Especialistas Locais
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {COWILA_HIERARCHY.map((h) => (
                  <div key={h.role} className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-2.5">
                    <div className="text-xs font-semibold text-sky-300">{h.role}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{h.desc}</div>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {society.residents.map((res) => (
                  <div
                    key={res.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-100">{res.displayName}</p>
                      <p className="text-xs text-slate-400">
                        {getProfessionLabel(res.profession)} · Lealdade {res.loyalty}%
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium ${
                        res.status === 'working' ? 'text-amber-300' : 'text-slate-400'
                      }`}
                    >
                      {res.status === 'working' ? 'Em obra' : 'Operacional'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-100">
                    Pacote Declarativo (WorldContentPackage)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Contrato pronto para PR de conteúdo com proveniência
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {copiedPkg ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedPkg ? 'Copiado' : 'Copiar JSON'}
                </button>
              </div>
              <pre className="font-mono-tabular mt-4 max-h-48 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3.5 text-xs leading-relaxed text-sky-200">
                {serializedPkg}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
