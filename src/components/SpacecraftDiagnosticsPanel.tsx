import { AlertTriangle, Flame, Fuel, Shield, Snowflake, Wrench, X } from 'lucide-react';
import {
  kelvinToCelsius,
  type CollisionRiskLevel,
  type DamageEffectFlag,
  type PropulsionMode,
  type SpacecraftSimulationState,
} from '../game/space/spacecraftPhysics';
import {
  normalizeSpacecraftState,
  SPACECRAFT_CLASS_CATALOG,
  type SpacecraftClassId,
  type SpacecraftComponentKey,
  type SpacecraftState,
  type ThermalState,
} from '../game/space/spacecraftSystem';

interface SpacecraftDiagnosticsPanelProps {
  spacecraft: SpacecraftState;
  sim: SpacecraftSimulationState | null;
  propulsionMode: PropulsionMode;
  onChangePropulsionMode?: (mode: PropulsionMode) => void;
  onSelectShipClass: (shipClass: SpacecraftClassId) => void;
  onRepairShip: () => void;
  onRefuelShip: () => void;
  onClose?: () => void;
  compact?: boolean;
}

const COMPONENT_LABELS: Array<{ key: SpacecraftComponentKey; label: string }> = [
  { key: 'hull', label: 'Casco Estrutural' },
  { key: 'engines', label: 'Motores Principais' },
  { key: 'reactor', label: 'Reator de Energia' },
  { key: 'shields', label: 'Escudos Defletores' },
  { key: 'cockpit', label: 'Cabine & Controles' },
  { key: 'sensors', label: 'Sensores & Radar' },
  { key: 'radiators', label: 'Radiadores Térmicos' },
  { key: 'fuelTanks', label: 'Tanques de Propelente' },
  { key: 'navigation', label: 'Sist. Navegação' },
  { key: 'lifeSupport', label: 'Suporte à Vida' },
];

const DAMAGE_FLAG_LABELS: Record<DamageEffectFlag, string> = {
  amassamento: 'Amassamento',
  perfuracao: 'Perfuração',
  vazamento: 'Vazamento',
  incendio: 'Incêndio',
  falha_motores: 'Falha Motores',
  despressurizacao: 'Despressurização',
  perda_energia: 'Perda Energia',
  congelamento: 'Congelamento',
  fragmentacao: 'Fragmentação',
  explosao: 'Explosão',
};

function getThermalBadge(state: ThermalState): { text: string; tone: string } {
  switch (state) {
    case 'DESTRUICAO':
      return { text: '✖ DESTRUIÇÃO', tone: 'border-rose-500/60 bg-rose-950/60 text-rose-200' };
    case 'TEMPERATURA CRITICA':
      return { text: '✖ CRÍTICO', tone: 'border-rose-500/50 bg-rose-950/45 text-rose-300' };
    case 'SUPERAQUECIMENTO':
      return { text: '▲ SUPERAQUECIMENTO', tone: 'border-orange-500/50 bg-orange-950/45 text-orange-300' };
    case 'AQUECIMENTO':
      return { text: '▲ AQUECIMENTO', tone: 'border-amber-500/45 bg-amber-950/40 text-amber-300' };
    case 'CONGELAMENTO':
      return { text: '❄ CONGELAMENTO', tone: 'border-cyan-500/50 bg-cyan-950/45 text-cyan-200' };
    default:
      return { text: '● NORMAL', tone: 'border-emerald-500/40 bg-emerald-950/35 text-emerald-300' };
  }
}

function getCollisionBadge(risk: CollisionRiskLevel): { text: string; tone: string } {
  switch (risk) {
    case 'CRITICAL':
      return { text: '✖ IMPACTO IMINENTE', tone: 'border-rose-500/60 bg-rose-950/60 text-rose-200' };
    case 'HIGH':
      return { text: '▲ RISCO ALTO', tone: 'border-orange-500/50 bg-orange-950/45 text-orange-300' };
    case 'LOW':
      return { text: '▲ PROXIMIDADE', tone: 'border-amber-500/40 bg-amber-950/35 text-amber-300' };
    default:
      return { text: '● ROTA LIVRE', tone: 'border-slate-700 bg-slate-900 text-slate-300' };
  }
}

function barColor(pct: number): string {
  if (pct >= 70) return 'bg-emerald-400';
  if (pct >= 40) return 'bg-amber-400';
  return 'bg-rose-500';
}

export function SpacecraftDiagnosticsPanel({
  spacecraft,
  sim,
  propulsionMode,
  onChangePropulsionMode,
  onSelectShipClass,
  onRepairShip,
  onRefuelShip,
  onClose,
  compact = false,
}: SpacecraftDiagnosticsPanelProps) {
  const norm = normalizeSpacecraftState(spacecraft);
  const activeClass = norm.shipClass ?? 'explorer';
  const classSpec = SPACECRAFT_CLASS_CATALOG[activeClass];
  const components = sim?.components ?? norm.components!;
  const thermalState: ThermalState = sim?.thermalState ?? 'NORMAL';
  const collisionRisk: CollisionRiskLevel = sim?.collisionRisk ?? 'NONE';
  const thermalBadge = getThermalBadge(thermalState);
  const collisionBadge = getCollisionBadge(collisionRisk);

  const hullTempC = sim ? Math.round(kelvinToCelsius(sim.hullTempK)) : 15;
  const engineTempC = sim ? Math.round(kelvinToCelsius(sim.engineTempK)) : 67;
  const hullPct = Math.round(sim ? sim.hullIntegrityPct : norm.hullIntegrity);
  const shieldsPct = Math.round(sim ? sim.shieldsPct : norm.shieldsPct ?? 100);
  const fuelPct = Math.round(sim ? sim.fuelPct : norm.fuel);
  const enginePowerPct = Math.round(sim ? sim.enginePowerPct : 100);
  const lifeSupportPct = Math.round(sim ? sim.lifeSupportPct : norm.lifeSupportPct ?? 100);
  const anyDamage = Object.values(components).some((v) => v < 99.5) || Boolean(sim?.destroyed);

  return (
    <div
      className={`rounded-xl border border-slate-700/90 bg-[#0a0f1d] text-slate-100 shadow-2xl ${
        compact ? 'p-3.5' : 'p-5'
      }`}
    >
      {/* Cabeçalho Técnico */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-display text-sm font-bold tracking-tight text-slate-50 sm:text-base">
              Diagnóstico Físico · {norm.shipName}
            </h3>
            <span className="rounded border border-sky-500/40 bg-sky-950/50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
              {classSpec.label}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Massa total {sim ? `${(sim.totalMassKg / 1000).toFixed(1)} t` : `${((classSpec.dryMassKg + classSpec.maxFuelMassKg * (fuelPct / 100)) / 1000).toFixed(1)} t`} · Blindagem {Math.round(classSpec.armorRating * 100)}% · Limite térmico {Math.round(kelvinToCelsius(classSpec.thermalShieldLimitK))}°C
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${thermalBadge.tone}`}>
            {thermalBadge.text}
          </span>
          <span className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${collisionBadge.tone}`}>
            {collisionBadge.text}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar diagnóstico da nave"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Alertas Ambientais Ativos */}
      {sim && sim.activeAlerts.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/35 p-2.5">
          {sim.activeAlerts.map((alert) => (
            <span
              key={alert}
              className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-950/70 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-200"
            >
              <AlertTriangle className="h-3 w-3 text-rose-400 shrink-0" />
              {alert}
            </span>
          ))}
        </div>
      )}

      {/* Métricas do Módulo 10 */}
      <div className="font-mono-tabular mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5">
          <div className="text-[10px] text-slate-400">Velocidade Atual</div>
          <div className="mt-0.5 text-sm font-bold text-slate-50">
            {sim ? `${Math.round(sim.speedMs).toLocaleString('pt-BR')} m/s` : '0 m/s'}
          </div>
          <div className="text-[10px] text-slate-400">
            Rel. planeta: {sim ? `${Math.round(sim.relativeSpeedMs)} m/s` : '0 m/s'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5">
          <div className="text-[10px] text-slate-400">Distância Estrela / Planeta</div>
          <div className="mt-0.5 text-sm font-bold text-sky-300">
            {sim ? `${sim.starDistAu.toFixed(2)} UA` : '1.00 UA'}
          </div>
          <div className="text-[10px] text-slate-400 truncate">
            {sim ? `${Math.round(sim.nearestPlanetDistKm).toLocaleString('pt-BR')} km · ${sim.nearestBodyName}` : 'Superfície'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5">
          <div className="text-[10px] text-slate-400">Temp. Casco / Motores</div>
          <div className="mt-0.5 flex items-center gap-1 text-sm font-bold">
            {sim?.isFrozen ? (
              <Snowflake className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
            ) : hullTempC > 350 ? (
              <Flame className="h-3.5 w-3.5 text-orange-400 shrink-0" />
            ) : null}
            <span className={hullTempC > 550 ? 'text-rose-300' : sim?.isFrozen ? 'text-cyan-200' : 'text-amber-300'}>
              {hullTempC}°C
            </span>
          </div>
          <div className="text-[10px] text-slate-400">
            Motores: {engineTempC}°C · {sim ? `${Math.round(sim.receivedSolarFluxWm2)} W/m²` : '1361 W/m²'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5">
          <div className="text-[10px] text-slate-400">Pressão &amp; Gravidade</div>
          <div className="mt-0.5 text-sm font-bold text-cyan-300">
            {sim ? `${sim.externalPressureBar.toFixed(2)} bar` : '0.00 bar'}
          </div>
          <div className="text-[10px] text-slate-400">
            {sim ? `${sim.localGravityG.toFixed(2)}g · q=${sim.dynamicPressureKpa.toFixed(1)} kPa` : '0.00g · Vácuo'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5">
          <div className="text-[10px] text-slate-400">Casco &amp; Escudo Térmico</div>
          <div className="mt-0.5 text-sm font-bold text-emerald-300">{hullPct}%</div>
          <div className="text-[10px] text-slate-400">
            Esc. térmico: {sim ? `${Math.round(sim.thermalShieldIntegrityPct)}%` : '100%'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5">
          <div className="text-[10px] text-slate-400">Escudos &amp; Suporte à Vida</div>
          <div className="mt-0.5 flex items-center gap-1 text-sm font-bold text-sky-300">
            <Shield className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            {shieldsPct}%
          </div>
          <div className="text-[10px] text-slate-400">Suporte à vida: {lifeSupportPct}%</div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5">
          <div className="text-[10px] text-slate-400">Combustível &amp; Potência</div>
          <div className="mt-0.5 text-sm font-bold text-amber-300">{fuelPct}%</div>
          <div className="text-[10px] text-slate-400">Potência motores: {enginePowerPct}%</div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5">
          <div className="text-[10px] text-slate-400">Mecânica Orbital</div>
          <div className="mt-0.5 truncate text-xs font-bold text-emerald-300">
            {sim ? sim.orbitalStatus : 'Em Solo'}
          </div>
          <div className="text-[10px] text-slate-400">
            {sim ? `Vorb ${sim.orbitalVelocityKms.toFixed(2)} · Vesc ${sim.escapeVelocityKms.toFixed(2)} km/s` : 'Aguardando decolagem'}
          </div>
        </div>
      </div>

      {/* Clima Espacial & Atmosférico + Flags de Dano */}
      {sim && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5 text-[11px]">
            <div className="font-semibold text-slate-300">Clima Espacial &amp; Atmosférico</div>
            <div className="font-mono-tabular mt-1 space-y-0.5 text-slate-400">
              <div>
                Temp. Solar: {Math.round(sim.spaceWeather.solarStormIntensity * 100)}% · Poeira:{' '}
                {Math.round(sim.spaceWeather.dustDensity * 100)}% · Sensores: {Math.round(sim.sensorEfficiencyPct)}%
              </div>
              <div>
                {sim.planetWeather.active
                  ? `Atmosfera: ${sim.planetWeather.windKmh} km/h · Estabilidade ${Math.round(sim.flightStabilityPct)}% · ${sim.planetWeather.precipitationKind}`
                  : `Vácuo orbital · Campo B: ${sim.spaceWeather.magneticFieldMicroTesla.toFixed(1)} µT · Nav ${Math.round(sim.navigationEfficiencyPct)}%`}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5 text-[11px]">
            <div className="font-semibold text-slate-300">Registro de Impactos &amp; Avarias</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {sim.damageFlags.length === 0 ? (
                <span className="font-mono text-[10px] text-emerald-300">Nenhuma avaria estrutural ativa</span>
              ) : (
                sim.damageFlags.map((flag) => (
                  <span
                    key={flag}
                    className="rounded border border-amber-500/45 bg-amber-950/40 px-1.5 py-0.5 font-mono text-[10px] text-amber-200"
                  >
                    {DAMAGE_FLAG_LABELS[flag]}
                  </span>
                ))
              )}
            </div>
            {sim.lastImpactBodyName && (
              <p className="font-mono-tabular mt-1 text-[10px] text-slate-400">
                Último impacto: {sim.lastImpactBodyName} ({sim.lastImpactEnergyMJ.toFixed(0)} MJ)
              </p>
            )}
          </div>
        </div>
      )}

      {/* Integridade dos 10 Componentes Independentes */}
      <div className="mt-3 rounded-lg border border-slate-800 bg-[#0d1424] p-3">
        <div className="mb-2 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-200">Integridade dos Sistemas Internos (10 Componentes)</span>
          <span className="font-mono-tabular text-slate-400">
            {sim?.destroyed ? 'Fuselagem Fragmentada' : 'Monitoramento Contínuo'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-5">
          {COMPONENT_LABELS.map(({ key, label }) => {
            const val = Math.round(components[key] ?? 100);
            return (
              <div key={key} className="space-y-1">
                <div className="font-mono-tabular flex items-center justify-between text-[10px]">
                  <span className="truncate text-slate-300">{label}</span>
                  <span className={val < 40 ? 'font-bold text-rose-300' : 'text-slate-200'}>{val}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className={`h-full transition-all ${barColor(val)}`} style={{ width: `${val}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Categoria da Nave + Propulsão + Ações de Manutenção */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['explorer', 'heavy', 'scientific'] as const).map((cls) => {
            const spec = SPACECRAFT_CLASS_CATALOG[cls];
            const selected = activeClass === cls;
            return (
              <button
                key={cls}
                type="button"
                onClick={() => onSelectShipClass(cls)}
                title={spec.roleSummary}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  selected
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {spec.label}
              </button>
            );
          })}

          {onChangePropulsionMode && (
            <div className="ml-1 flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 p-0.5">
              {(
                [
                  ['chemical', 'Químico'],
                  ['ion', 'Iônico'],
                  ['hyper', 'Hiper'],
                ] as const
              ).map(([m, lbl]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChangePropulsionMode(m)}
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                    propulsionMode === m
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefuelShip}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <Fuel className="h-3.5 w-3.5 text-amber-400" />
            Abastecer
          </button>
          <button
            type="button"
            onClick={onRepairShip}
            disabled={!anyDamage}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              sim?.destroyed
                ? 'bg-rose-500 text-slate-950 hover:bg-rose-400'
                : anyDamage
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'border border-slate-800 bg-slate-900 text-slate-500'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            {sim?.destroyed ? 'Reconstruir Nave (25 Fe · 10 Cr)' : 'Reparar Sistemas (15 Fe)'}
          </button>
        </div>
      </div>
    </div>
  );
}
