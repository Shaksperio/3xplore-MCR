import React, { useEffect } from 'react';
import { Shield, Sparkles, Swords, Wind } from 'lucide-react';
import {
  executeAtbPlayerAction,
  stepAtbTimers,
  type AtbCombatState,
  type AtbPlayerAction,
} from '../game/combat/atbCombat';
import type { OrganicFormId } from '../game/opening/openingFlow';
import { getCharacterClassDef, type CharacterProfile } from '../game/characters/core/characterTypes';
import { buildCharacterCombatContext } from '../game/characters/integration/characterAdapters';

interface AtbCombatModalProps {
  combat: AtbCombatState;
  activeFormId: OrganicFormId;
  characterProfile?: CharacterProfile;
  onUpdateCombat: React.Dispatch<React.SetStateAction<AtbCombatState | null>>;
  onFinishCombat: (outcome: AtbCombatState) => void;
}

const FORM_LABEL: Record<OrganicFormId, string> = {
  android: 'Pulso Plasma',
  feline: 'Investida Felina',
  aquatic: 'Onda Criônica',
  glider: 'Mergulho Sônico',
  armored: 'Impacto Sísmico',
};

export function AtbCombatModal({
  combat,
  activeFormId,
  characterProfile,
  onUpdateCombat,
  onFinishCombat,
}: AtbCombatModalProps) {
  const combatCtx = characterProfile ? buildCharacterCombatContext(characterProfile) : undefined;
  const charLabel = characterProfile
    ? `${characterProfile.name} (${getCharacterClassDef(characterProfile.classId).name})`
    : 'Explorador';

  useEffect(() => {
    if (combat.status !== 'active') return;
    const timer = window.setInterval(() => {
      onUpdateCombat((prev) => (prev ? stepAtbTimers(prev, 0.12, activeFormId, combatCtx) : null));
    }, 120);
    return () => window.clearInterval(timer);
  }, [combat.status, activeFormId, combatCtx, onUpdateCombat]);

  const handleAction = (action: AtbPlayerAction) => {
    onUpdateCombat((prev) =>
      prev ? executeAtbPlayerAction(prev, action, activeFormId, combatCtx) : null,
    );
  };

  const canAct = combat.status === 'active' && combat.playerAtb >= 100;
  const enemyHpPct = Math.max(0, Math.round((combat.enemyHp / combat.enemy.maxHp) * 100));
  const playerHpPct = Math.max(0, Math.round((combat.playerHp / combat.playerMaxHp) * 100));
  const resolved = combat.status !== 'active';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="w-full max-w-xl rounded-2xl border border-slate-700/80 bg-[#0b101b]/95 p-5 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-300">
              Combate Cinematográfico ATB · {combat.enemy.context === 'space' ? 'Órbita Espacial' : 'Superfície Planetária'}
            </p>
            <h2 className="mt-1 text-lg font-bold text-white">{combat.enemy.name}</h2>
            <p className="text-xs text-slate-400">{combat.enemy.title}</p>
          </div>
          <span className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-mono text-cyan-300">
            Turno {combat.turnCount}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Status do Adversário */}
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-rose-200">Integridade do Alvo</span>
              <span className="font-mono text-rose-300">
                {combat.enemyHp}/{combat.enemy.maxHp}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-900">
              <div
                className="h-full bg-rose-500 transition-all duration-150"
                style={{ width: `${enemyHpPct}%` }}
              />
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-300">
              <span>Carga ATB Inimiga</span>
              <span className="font-mono">{Math.round(combat.enemyAtb)}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-900">
              <div
                className="h-full bg-amber-400 transition-all duration-100"
                style={{ width: `${Math.min(100, Math.round(combat.enemyAtb))}%` }}
              />
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] text-emerald-300">
              <span>Pacificação Científica</span>
              <span className="font-mono">{combat.pacificationProgress}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-900">
              <div
                className="h-full bg-emerald-400 transition-all duration-200"
                style={{ width: `${combat.pacificationProgress}%` }}
              />
            </div>
          </div>

          {/* Status do Explorador */}
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-cyan-200 truncate">{charLabel} · HP</span>
              <span className="font-mono text-cyan-300">
                {combat.playerHp}/{combat.playerMaxHp}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-900">
              <div
                className="h-full bg-emerald-400 transition-all duration-150"
                style={{ width: `${playerHpPct}%` }}
              />
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] text-sky-200">
              <span>Escudo Defletor</span>
              <span className="font-mono">{Math.round(combat.playerShield)}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-900">
              <div
                className="h-full bg-sky-400 transition-all duration-150"
                style={{ width: `${Math.min(100, Math.round(combat.playerShield))}%` }}
              />
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] text-cyan-200">
              <span>Barra ATB ({canAct ? 'PRONTO' : 'CARREGANDO'})</span>
              <span className="font-mono">{Math.round(combat.playerAtb)}%</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-900">
              <div
                className={`h-full transition-all duration-100 ${canAct ? 'bg-cyan-300' : 'bg-cyan-600'}`}
                style={{ width: `${Math.min(100, Math.round(combat.playerAtb))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Log Tático */}
        <div className="mt-3 max-h-28 space-y-1 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/75 p-2.5 text-xs text-slate-300">
          {combat.combatLog.map((entry, idx) => (
            <p key={idx} className={idx === 0 ? 'font-medium text-white' : 'text-slate-400'}>
              {entry}
            </p>
          ))}
        </div>

        {/* Ações */}
        {!resolved ? (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              disabled={!canAct}
              onClick={() => handleAction('strike')}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/30 disabled:opacity-40"
            >
              <Swords className="h-3.5 w-3.5" />
              {FORM_LABEL[activeFormId]}
            </button>
            <button
              type="button"
              disabled={!canAct}
              onClick={() => handleAction('defend')}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-100 transition hover:bg-sky-500/30 disabled:opacity-40"
            >
              <Shield className="h-3.5 w-3.5" />
              Escudo (+24)
            </button>
            <button
              type="button"
              disabled={!canAct}
              onClick={() => handleAction('pacify')}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30 disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Pacificar
            </button>
            <button
              type="button"
              onClick={() => handleAction('retreat')}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              <Wind className="h-3.5 w-3.5" />
              Retirar
            </button>
          </div>
        ) : (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-3">
            <span className="text-xs font-medium text-emerald-200">
              {combat.status === 'victory-pacified'
                ? 'Pacificação científica concluída!'
                : combat.status === 'victory-combat'
                  ? 'Encontro vencido com sucesso!'
                  : combat.status === 'retreated'
                    ? 'Retirada tática segura concluída.'
                    : 'Protocolo de retorno de emergência concluído.'}
            </span>
            <button
              type="button"
              onClick={() => onFinishCombat(combat)}
              className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
            >
              Concluir &amp; Coletar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
