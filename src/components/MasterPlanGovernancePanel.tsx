import { useState } from 'react';
import { ArrowLeft, Check, Copy, Cpu, HardDrive, RotateCcw, Save } from 'lucide-react';
import {
  MCR_EQUATION_RECONCILIATIONS,
  type McrCosmologyState,
} from '../game/cosmology/mcrEngine';
import type { ArtStylePreset } from '../game/characters/core/characterTypes';
import type {
  AaaGraphicsSettings,
  CngMode,
  GraphicsCapabilities,
  GraphicsProfile,
  GraphicsQualityPreset,
} from '../game/rendering/cng';

interface MasterPlanGovernancePanelProps {
  cngMode: CngMode;
  cngProfile: GraphicsProfile;
  aaaGraphics?: AaaGraphicsSettings;
  capabilities: GraphicsCapabilities;
  fps: number;
  frameTimeMs: number;
  lastSavedAt: number | null;
  mcr?: McrCosmologyState;
  onChangeCngMode: (mode: CngMode) => void;
  onChangeAaaGraphics?: (next: AaaGraphicsSettings) => void;
  onSaveNow: () => void;
  onExportSaveJson?: () => string;
  onImportSaveJson?: (jsonText: string) => boolean;
  onResetSave: () => void;
  onCloseTo3D: () => void;
}

const PHASES_STATUS = [
  {
    phase: 'Fase 0 · Auditoria e Consolidação',
    status: 'Concluída',
    detail: 'Narrativa Mundo Virtual preservada (sem Matrix), matriz PRs #98–#120 e governança integradas.',
  },
  {
    phase: 'Fase 1 · MCR & Axioma Alfa (Cowila)',
    status: 'Integrada',
    detail: '7 fases causais MCR, Axioma Alfa Cowila, Guardiões/Arquitetos/Especialistas/Subagentes e Vazio Eterno.',
  },
  {
    phase: 'Fase 2 · Matemática Procedural (T-225/T-227)',
    status: 'Integrada',
    detail: 'Identidades hierárquicas permanentes, xorshift128+ com fork por domínio e reconstrução por seed.',
  },
  {
    phase: 'Fase 3 · Multiverso & Galáxias',
    status: 'Integrada',
    detail: 'Mapa galáctico 3D, sistemas estelares, planetas e luas, geração ternária exclusiva em Super Blast.',
  },
  {
    phase: 'Fase 4 · Planeta 001 & Naves Jogáveis',
    status: 'Integrada',
    detail: 'Chegada na Nave Alfa no Planeta 001, saída em Androide Híbrido, mapeamento do 1º organismo e voo espacial 3D.',
  },
  {
    phase: 'Fase 5 · Descoberta Privada/Pública & Persistência',
    status: 'Integrada',
    detail: 'Catálogo científico privado por padrão, publicação voluntária explícita e save versionado com migração.',
  },
  {
    phase: 'Fase 6 · Ciclos MCR & Eventos Multiversais',
    status: 'Integrada',
    detail: 'Gravidade Dual, transição Bounce com transmutação, Super Blast ternário e escudo contra Vazio Eterno.',
  },
  {
    phase: 'Fase 7 · Civilizações & Expansão Cowila',
    status: 'Integrada',
    detail: 'Sociedades isoladas por WorldId, 8 profissões, obras em 5 etapas e pacote declarativo JSON.',
  },
  {
    phase: 'Fase 8 · Testes, Migração & Validação',
    status: 'Verificada',
    detail: 'Testes unitários determinísticos de cosmologia, PRNG, fluxo inicial, descobertas privadas e save.',
  },
  {
    phase: 'Fase 9 · Cowila Neural Graphics (CNG / T-226)',
    status: 'Ativa',
    detail: 'Detecção de WebGL2/software renderer, perfis adaptativos Automático/Máximo/Equilibrado/Compatibilidade.',
  },
];

const PR_AUDIT_ROWS = [
  { pr: '#98 / #99 / #104', scope: 'Narrativa Mundo Virtual + Abertura Planeta 001 + Fluxo Inicial', status: 'Executado no Runtime' },
  { pr: '#107 / #108', scope: 'Roteiro Espacial (T-224) + Terreno Procedural Planeta 001', status: 'Executado no Runtime' },
  { pr: '#109 / #113', scope: 'Plano Mestre MCR + Auditoria Conceitual Sem Equações Inventadas', status: 'Executado no Motor MCR' },
  { pr: '#110 / #112', scope: 'Identidade Cósmica (T-225) + Matemática xorshift128+ (T-227)', status: 'Contratos Idênticos Ativos' },
  { pr: '#111 (T-226)', scope: 'Cowila Neural Graphics (CNG) + Medição FPS/Frametime', status: 'Perfil Adaptativo Ativo' },
  { pr: '#116 / #118', scope: 'Currículo Operacional Cowila (T-229) + Plano de Conhecimento', status: 'Consolidado na UI' },
];

const CONSOLIDATED_GOVERNANCE_MD = `# Consolidação Oficial — Tomas Vagabundo (MCR + Cowila + TASK-BOARD)

## 1. MCR-COSMOLOGY-MASTER-PLAN.md (Resumo Consolidado)
- Cânone narrativo: Mundo Virtual (PR #98). Não utilizar antiga lore Matrix.
- Hierarquia cósmica (T-225): Universo -> Galáxia -> Sistema -> Estrela -> Planeta -> Lua.
- PRNG determinístico (T-227): xorshift128+ com fork por domínio ("terrain", "climate", "flora", "fauna", "cosmology").
- Geração ternária de universos-filhos: aplicada exclusivamente em eventos MCR Super Blast.
- Regra de privacidade: descoberta privada nunca se torna pública sem autorização do jogador.

## 2. COWILA-PROJECT-CURRICULUM.md (Resumo Operacional)
- Hierarquia: Cowila (Axioma Alfa) -> Guardiões -> Arquitetos -> Especialistas -> Subagentes -> Motor Determinístico.
- A autoridade final sobre alterações de mundo pertence sempre ao motor determinístico validado.

## 3. TASK-BOARD.md (Status Unificado das Fases 0–9)
- T-214 / PR #98/#104: Ciclo inicial no Planeta 001 integrado com persistência.
- T-224 / PR #107/#108: Nave espacial pilotável + voo orbital + terreno procedural.
- T-225 / PR #110: Contratos CosmicIdentity ativos.
- T-226 / PR #111: Cowila Neural Graphics (Auto / Enhanced / Balanced / Compatibility).
- T-227 / PR #112: ProceduralRandom ativo.
- T-229 / PR #116: Currículo da Cowila e matriz de rastreabilidade integrados.
`;

export function MasterPlanGovernancePanel({
  cngMode,
  cngProfile,
  aaaGraphics,
  capabilities,
  fps,
  frameTimeMs,
  lastSavedAt,
  mcr,
  onChangeCngMode,
  onChangeAaaGraphics,
  onSaveNow,
  onExportSaveJson,
  onImportSaveJson,
  onResetSave,
  onCloseTo3D,
}: MasterPlanGovernancePanelProps) {
  const [copiedDocs, setCopiedDocs] = useState(false);
  const [syncText, setSyncText] = useState('');
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const activeUniverse = mcr ? mcr.universes[mcr.activeUniverseId] : undefined;
  const activeMath = mcr?.mathState;

  const handleCopyDocs = async () => {
    try {
      await navigator.clipboard.writeText(CONSOLIDATED_GOVERNANCE_MD);
      setCopiedDocs(true);
      window.setTimeout(() => setCopiedDocs(false), 2000);
    } catch {
      setCopiedDocs(false);
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-[#070b14] px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-6xl space-y-6 sm:space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5 sm:pb-6">
          <div>
            <p className="text-xs font-medium text-sky-400">
              Plano Mestre Executado · Fases 0–9 · CNG T-226 · Persistência Versionada
            </p>
            <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
              Plano Mestre, CNG &amp; Governança do Projeto
            </h1>
            <p className="mt-1.5 max-w-3xl text-sm text-slate-400">
              Configurações de renderização adaptativa Cowila Neural Graphics, controle de save persistente e rastreabilidade integral do Plano Mestre e das PRs do repositório Tomas-Cat.
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseTo3D}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar à Cena 3D
          </button>
        </div>

        {/* CNG + Persistência */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="space-y-4 rounded-xl border border-slate-800 bg-[#0d1424] p-6 lg:col-span-7">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-sky-400" />
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  Cowila Neural Graphics (CNG · Fase 9)
                </h2>
              </div>
              <span className="font-mono-tabular text-xs text-emerald-400">
                {fps} FPS · {frameTimeMs} ms
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  ['auto', 'Automático'],
                  ['enhanced', 'Qualidade Máxima'],
                  ['balanced', 'Equilibrado'],
                  ['compatibility', 'Compatibilidade'],
                ] as const
              ).map(([modeId, label]) => (
                <button
                  key={modeId}
                  type="button"
                  onClick={() => onChangeCngMode(modeId)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    cngMode === modeId
                      ? 'border-sky-400 bg-sky-500 text-slate-950'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="font-mono-tabular grid grid-cols-2 gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 text-xs text-slate-300 sm:grid-cols-3">
              <div>Preset: {cngProfile.qualityPresetLabel}</div>
              <div>PixelRatio: {cngProfile.pixelRatioCap}x</div>
              <div>Sombras: {cngProfile.shadowMapSize}px</div>
              <div>Pós-Proc: {cngProfile.postProcessing ? 'Bloom/ACES' : 'Direto'}</div>
              <div>Núcleos CPU: {capabilities.hardwareConcurrency}</div>
              <div>WebGL: {capabilities.softwareRenderer ? 'Software' : 'Hardware'}</div>
            </div>

            {aaaGraphics && onChangeAaaGraphics && (
              <div className="space-y-3 border-t border-slate-800 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-cyan-300">
                    Padrão Gráfico ULTRA REALISTIC UNIVERSE
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ['ultra', 'ULTRA'],
                        ['alto', 'ALTO'],
                        ['medio', 'MÉDIO'],
                        ['baixo', 'BAIXO'],
                        ['auto', 'AUTO'],
                      ] as Array<[GraphicsQualityPreset, string]>
                    ).map(([qid, label]) => (
                      <button
                        key={qid}
                        type="button"
                        onClick={() => onChangeAaaGraphics({ ...aaaGraphics, quality: qid })}
                        className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                          aaaGraphics.quality === qid
                            ? 'bg-cyan-400 text-slate-950'
                            : 'bg-slate-900 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      ['enableBloom', 'Bloom Cinematográfico'],
                      ['enableDof', 'Profundidade (DoF)'],
                      ['enableDayNightCycle', 'Ciclo Dia/Noite'],
                      ['adaptiveQuality', 'Qualidade Adaptativa'],
                    ] as const
                  ).map(([field, label]) => (
                    <button
                      key={field}
                      type="button"
                      onClick={() =>
                        onChangeAaaGraphics({ ...aaaGraphics, [field]: !aaaGraphics[field] })
                      }
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                        aaaGraphics[field]
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {label}: {aaaGraphics[field] ? 'ON' : 'OFF'}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Direção Artística</label>
                  <select
                    value={aaaGraphics.artStyle}
                    onChange={(e) =>
                      onChangeAaaGraphics({
                        ...aaaGraphics,
                        artStyle: e.target.value as ArtStylePreset,
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100"
                  >
                    <option value="realismo-cinematografico">Realismo Cinematográfico AAA</option>
                    <option value="ficcao-cientifica">Ficção Científica Futurista</option>
                    <option value="fantasia-medieval">Fantasia Medieval Realista</option>
                    <option value="hibrido-fantasia-scifi">Híbrido Fantasia + Sci-Fi</option>
                  </select>
                </div>
              </div>
            )}

            {cngProfile.fallbackReason && (
              <p className="text-xs text-amber-300">{cngProfile.fallbackReason}</p>
            )}
          </section>

          <section className="flex flex-col justify-between space-y-4 rounded-xl border border-slate-800 bg-[#0d1424] p-6 lg:col-span-5">
            <div>
              <div className="flex items-center gap-2">
                <HardDrive className="h-5 w-5 text-amber-400" />
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  Persistência &amp; Continuidade (Save v3)
                </h2>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                Salva progresso da abertura no Planeta 001, formas orgânicas, nave, descobertas privadas/públicas, sociedades Cowila e árvore genealógica MCR em armazenamento local com migração de saves antigos.
              </p>
              <p className="font-mono-tabular mt-3 text-xs text-sky-400">
                {lastSavedAt
                  ? `Último salvamento: ${new Date(lastSavedAt).toLocaleTimeString()}`
                  : 'Salvamento automático ativo a cada ação.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={onSaveNow}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Save className="h-4 w-4" />
                Salvar Agora
              </button>
              <button
                type="button"
                onClick={onResetSave}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
              >
                <RotateCcw className="h-4 w-4" />
                Reiniciar Missão Planeta 001
              </button>
            </div>

            {onExportSaveJson && onImportSaveJson && (
              <div className="space-y-2 border-t border-slate-800 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-cyan-300">
                    Sincronização Cross-Device (JSON Save v3)
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const json = onExportSaveJson();
                        setSyncText(json);
                        try {
                          await navigator.clipboard.writeText(json);
                          setSyncStatus('Snapshot copiado e carregado abaixo.');
                        } catch {
                          setSyncStatus('Snapshot JSON gerado abaixo.');
                        }
                      }}
                      className="rounded border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/25"
                    >
                      Exportar JSON
                    </button>
                    <button
                      type="button"
                      disabled={!syncText.trim()}
                      onClick={() => {
                        const ok = onImportSaveJson(syncText);
                        setSyncStatus(
                          ok
                            ? 'Save importado e sincronizado com sucesso!'
                            : 'JSON inválido ou incompatível com Save v3.',
                        );
                      }}
                      className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
                    >
                      Importar JSON
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={syncText}
                  onChange={(e) => setSyncText(e.target.value)}
                  placeholder="Cole aqui o JSON exportado de outro dispositivo para sincronizar..."
                  className="font-mono-tabular w-full rounded border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-[10px] text-slate-300 focus:border-cyan-500 focus:outline-none"
                />
                {syncStatus && <p className="text-[11px] text-emerald-300">{syncStatus}</p>}
              </div>
            )}
          </section>
        </div>

        {/* Núcleo Matemático da Cosmovisão MCR */}
        {mcr && activeUniverse && (
          <section className="space-y-4 rounded-xl border border-violet-500/35 bg-[#0d1424] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  Núcleo Matemático MCR (Cosmovisão MCR.pdf)
                </h2>
                <p className="text-xs text-slate-400">
                  Friedmann modificada com torção fermiônica (β = 8πGα), escalar θ = 3ȧ/a e ramificação ternária GTC (estritamente 3 universos-filhos no Super Blast).
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-violet-300">
                Universo Ativo: {activeUniverse.compactCode} · {mcr.universeOrder.length} nós na árvore
              </span>
            </div>

            {activeMath && (
              <div className="font-mono-tabular grid grid-cols-2 gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 text-xs text-slate-200 sm:grid-cols-5">
                <div>a(τ): {activeMath.a.toFixed(4)}</div>
                <div>ȧ: {activeMath.aDot.toFixed(4)}</div>
                <div>θ = 3ȧ/a: {activeMath.theta.toFixed(4)}</div>
                <div>n(a): {activeMath.n.toFixed(4)}</div>
                <div>Bounces: {activeMath.bounceCount} (Ciclo {mcr.cycleCount})</div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {MCR_EQUATION_RECONCILIATIONS.map((rec) => (
                <div key={rec.id} className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-xs">
                  <div className="font-mono-tabular font-semibold text-amber-300">
                    Reconciliação Pendente · {rec.sectionRef}
                  </div>
                  <p className="mt-1 text-slate-400">
                    {rec.summary} Escolha ativa: {rec.resolvedRuntimeChoice}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Fases 0-9 */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-slate-100">
            01. Execução das Fases 0–9 do Plano Mestre
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {PHASES_STATUS.map((item) => (
              <div
                key={item.phase}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0d1424] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-100">{item.phase}</h3>
                  <span className="font-mono-tabular text-xs font-semibold text-emerald-400">
                    {item.status}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Matriz PRs & Documentação Consolidada */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-800 bg-[#0d1424] p-6 lg:col-span-6">
            <h2 className="font-display text-lg font-semibold text-slate-100">
              02. Rastreabilidade de PRs (Tomas-Cat)
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3 font-medium">PR / Tarefa</th>
                    <th className="py-2 pr-3 font-medium">Escopo</th>
                    <th className="py-2 font-medium">Integração</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {PR_AUDIT_ROWS.map((row) => (
                    <tr key={row.pr}>
                      <td className="font-mono-tabular py-2.5 pr-3 text-sky-400 whitespace-nowrap">
                        {row.pr}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">{row.scope}</td>
                      <td className="py-2.5 text-emerald-400 whitespace-nowrap">{row.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-[#0d1424] p-6 lg:col-span-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  03. Pacote Documental Consolidado
                </h2>
                <p className="text-xs text-slate-400">
                  MCR-COSMOLOGY-MASTER-PLAN + COWILA-PROJECT-CURRICULUM + TASK-BOARD
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyDocs}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {copiedDocs ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedDocs ? 'Copiado' : 'Copiar Markdown'}
              </button>
            </div>
            <pre className="font-mono-tabular mt-4 max-h-60 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3.5 text-[11px] leading-relaxed text-slate-300">
              {CONSOLIDATED_GOVERNANCE_MD}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
