import { ArrowLeft, CheckCircle2, Globe, Lock, Sparkles } from 'lucide-react';
import type { PlanetEcologyState } from '../game/ecology/ecologyEngine';
import type { CombatLogStats, DiscoveryEntry, TomasPlayerTelemetry } from '../game/expansion/contracts';
import {
  ORGANIC_FORMS_CATALOG,
  type OrganicFormId,
  type ProductMilestone,
} from '../game/opening/openingFlow';

import {
  getCharacterClassDef,
  getEnvironmentalSuitDef,
  type CharacterProfile,
} from '../game/characters/core/characterTypes';

interface CatalogMorphsPanelProps {
  telemetry: TomasPlayerTelemetry;
  characterProfile?: CharacterProfile;
  discoveries: readonly DiscoveryEntry[];
  milestones: readonly ProductMilestone[];
  activePlanetName?: string;
  ecology?: PlanetEcologyState;
  combatStats?: CombatLogStats;
  onEquipForm: (formId: OrganicFormId) => void;
  onTogglePublishDiscovery: (discoveryId: string) => void;
  onCloseTo3D: () => void;
}

export function CatalogMorphsPanel({
  telemetry,
  characterProfile,
  discoveries,
  milestones,
  activePlanetName,
  ecology,
  combatStats,
  onEquipForm,
  onTogglePublishDiscovery,
  onCloseTo3D,
}: CatalogMorphsPanelProps) {
  const publicCount = discoveries.filter((d) => d.visibility === 'public').length;

  return (
    <div className="h-full w-full overflow-y-auto bg-[#070b14] px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-6xl space-y-6 sm:space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5 sm:pb-6">
          <div>
            <p className="text-xs font-medium text-sky-400">
              Mundo Virtual · PR #98/#104 · Fase 5 (Persistência Privada &amp; Pública)
            </p>
            <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
              Exo-Modos do Traje Humano, Catálogo Científico &amp; Marcos A–J
            </h1>
            <p className="mt-1.5 max-w-3xl text-sm text-slate-400">
              {characterProfile
                ? `${characterProfile.name} (${getCharacterClassDef(characterProfile.classId).name} · ${getEnvironmentalSuitDef(characterProfile.equipment.suitEnvId).name}) sincroniza Exo-Modos adaptativos ao mapear organismos nativos. Descobertas iniciam privadas por padrão.`
                : 'O explorador humano sincroniza Exo-Modos adaptativos ao mapear organismos nativos. Descobertas iniciam privadas e só vão ao arquivo público com sua autorização.'}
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

        {/* Exo-Modos Adaptativos */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-xl font-semibold text-slate-100">
              01. Exo-Modos Adaptativos do Traje ({telemetry.unlockedForms.length}/{ORGANIC_FORMS_CATALOG.length} desbloqueados)
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {ORGANIC_FORMS_CATALOG.map((form) => {
              const unlocked = telemetry.unlockedForms.includes(form.id);
              const active = telemetry.activeFormId === form.id;
              return (
                <article
                  key={form.id}
                  className={`flex flex-col justify-between rounded-xl border p-5 ${
                    active
                      ? 'border-sky-400 bg-sky-950/35'
                      : unlocked
                        ? 'border-slate-700 bg-[#0d1424]'
                        : 'border-slate-800/80 bg-[#0a0f1d] opacity-75'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{form.originSpecies}</span>
                      <span className={active ? 'text-sky-400 font-semibold' : ''}>
                        {active ? 'Equipada' : unlocked ? 'Disponível' : 'Bloqueada'}
                      </span>
                    </div>
                    <h3 className="font-display mt-2 text-base font-bold text-slate-50">
                      {form.name}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{form.notes}</p>
                    <p className="font-mono-tabular mt-3 text-[11px] text-slate-300">
                      Velocidade x{form.speedMultiplier.toFixed(2)} · Jetpack x{form.jetpackMultiplier.toFixed(2)} · Proteção -{Math.round(form.hazardResistance * 100)}% risco
                    </p>
                    {!unlocked && (
                      <p className="mt-2 text-[11px] text-amber-300">
                        Requisito: {form.unlockRequirement}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 pt-2">
                    <button
                      type="button"
                      disabled={!unlocked || active}
                      onClick={() => onEquipForm(form.id)}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${
                        active
                          ? 'bg-sky-500/20 text-sky-300'
                          : unlocked
                            ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                            : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {active ? 'Forma Ativa na Cena 3D' : unlocked ? 'Assumir Forma' : 'Escaneie para Desbloquear'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Catálogo Científico (Privado vs Público Voluntário) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-semibold text-slate-100">
              02. Catálogo Científico ({discoveries.length} descobertas · {publicCount} publicadas)
            </h2>
            <span className="text-xs text-slate-400">
              Padrão de privacidade ativo: nenhum registro é publicado sem clique explícito.
            </span>
          </div>

          {discoveries.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-6 text-sm text-slate-400">
              Use o Visor de Análise (tecla V) na cena 3D e clique em flora, cristais minerais, portal ou no organismo nativo Felis Vagabundus no Planeta 001 para catalogar sua primeira descoberta.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {discoveries.map((entry) => {
                const isPublic = entry.visibility === 'public';
                return (
                  <div
                    key={entry.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0d1424] p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>
                          {entry.kind.toUpperCase()} · {entry.worldName}
                        </span>
                        <span className="font-mono-tabular text-sky-400">{entry.compactCode}</span>
                      </div>
                      <h3 className="font-display mt-1 text-base font-semibold text-slate-100">
                        {entry.name}
                      </h3>
                      <p className="text-xs italic text-slate-400">{entry.scientificName}</p>
                      <p className="mt-1.5 text-xs text-slate-300">{entry.notes}</p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-3">
                      <span className="text-xs text-slate-400">
                        Descobridor: {entry.discoveredBy} ·{' '}
                        <span className={isPublic ? 'text-emerald-400' : 'text-amber-300'}>
                          {isPublic ? 'Arquivo Público Galáctico' : 'Privado (Local)'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onTogglePublishDiscovery(entry.id)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                          isPublic
                            ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                            : 'border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {isPublic ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                        {isPublic ? 'Tornar Privada' : 'Publicar Voluntariamente'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Ecologia & Cadeia Trófica (Fase 5.2) + Registro ATB (Fase 5.4) */}
        {ecology && (
          <section className="space-y-4 rounded-xl border border-emerald-500/30 bg-[#0d1424] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  Ecologia Planetária &amp; Cadeia Trófica · {activePlanetName ?? ecology.worldId}
                </h2>
                <p className="text-xs text-slate-400">{ecology.adaptationNotes}</p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-emerald-300">
                Ameaça: {ecology.biomeThreatLevel} · Predador: {ecology.dominantPredatorName}
              </span>
            </div>
            <div className="font-mono-tabular grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <span className="text-[10px] text-slate-400">Biomassa Flora</span>
                <div className="mt-1 text-sm font-bold text-emerald-300">{ecology.floraBiomass}%</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <span className="text-[10px] text-slate-400">Herbívoros / Predadores</span>
                <div className="mt-1 text-sm font-bold text-sky-300">
                  {ecology.herbivorePopulation} / {ecology.predatorPopulation}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <span className="text-[10px] text-slate-400">Equilíbrio Trófico</span>
                <div className="mt-1 text-sm font-bold text-cyan-300">{ecology.trophicBalancePct}%</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <span className="text-[10px] text-slate-400">Terraformação</span>
                <div className="mt-1 text-sm font-bold text-amber-300">{ecology.terraformingPct}%</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <span className="text-[10px] text-slate-400">ATB · Pacificações / Vitórias</span>
                <div className="mt-1 text-sm font-bold text-violet-300">
                  {combatStats?.peacefulPacifications ?? 0} / {combatStats?.battlesWon ?? 0}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Marcos A-J do Plano Mestre */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-slate-100">
            03. Marcos de Produto (A–J)
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {milestones.map((m) => (
              <div
                key={m.code}
                className={`rounded-xl border p-4 ${
                  m.completed
                    ? 'border-emerald-500/40 bg-emerald-950/20'
                    : 'border-slate-800 bg-[#0d1424]'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-tabular font-bold text-sky-400">Marco {m.code}</span>
                  {m.completed && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                </div>
                <h3 className="font-display mt-1.5 text-sm font-semibold text-slate-100">
                  {m.title}
                </h3>
                <p className="mt-1 text-xs text-slate-400">{m.summary}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
