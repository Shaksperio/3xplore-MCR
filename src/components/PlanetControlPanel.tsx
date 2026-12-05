import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Compass,
  Droplets,
  Flame,
  Globe2,
  Layers,
  ShieldAlert,
  Sparkles,
  Sun,
  Wind,
  X,
} from 'lucide-react';
import type { PlanetDefinition, StarSystemDefinition } from '../game/expansion/contracts';
import { getBiomeLabel } from '../game/expansion/proceduralUniverse';
import { evaluateDynamicWeatherAndTempAtDay } from '../game/planet/climateSimulator';
import { J2000_EPOCH_MS, daysSinceJ2000 } from '../game/space/keplerianPhysics';

interface PlanetControlPanelProps {
  system: StarSystemDefinition;
  planet: PlanetDefinition;
  onSelectPlanet: (planet: PlanetDefinition) => void;
  onTravelToPlanet: (planet: PlanetDefinition) => void;
  onCloseTo3D: () => void;
}

export function PlanetControlPanel({
  system,
  planet,
  onSelectPlanet,
  onTravelToPlanet,
  onCloseTo3D,
}: PlanetControlPanelProps) {
  const [seasonOffsetDays, setSeasonOffsetDays] = useState(0);

  const star = planet.starProfile ?? system.starProfile;
  const phys = planet.physical;
  const atm = planet.atmosphere;
  const clim = planet.climate;
  const geo = planet.geology;
  const bio = planet.biosphere;
  const civ = planet.civilizationProfile;
  const val = planet.scientificValidation;

  const periodDays = Math.max(1, Math.round(planet.orbitalPeriodDays ?? 365));
  const liveSeason = useMemo(() => {
    const baseDays = daysSinceJ2000(J2000_EPOCH_MS + 9_460 * 86_400_000);
    return evaluateDynamicWeatherAndTempAtDay(planet, baseDays + seasonOffsetDays);
  }, [planet, seasonOffsetDays]);

  const gasSegments = useMemo(() => {
    if (!atm) return [];
    return [
      { key: 'N₂', val: atm.gases.nitrogen, color: '#38bdf8' },
      { key: 'O₂', val: atm.gases.oxygen, color: '#34d399' },
      { key: 'CO₂', val: atm.gases.co2, color: '#f59e0b' },
      { key: 'CH₄', val: atm.gases.methane, color: '#a78bfa' },
      { key: 'H₂O', val: atm.gases.waterVapor, color: '#22d3ee' },
      { key: 'H₂/He', val: atm.gases.hydrogen + atm.gases.helium, color: '#fb7185' },
    ].filter((g) => g.val > 0.001);
  }, [atm]);

  return (
    <div className="absolute inset-0 z-20 flex flex-col overflow-y-auto bg-[#070b14] text-slate-100">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
        {/* Cabeçalho de Telemetria Planetária */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-cyan-400">
              <Globe2 className="h-3.5 w-3.5" />
              <span>Telemetria Planetária &amp; Simulação Acoplada</span>
            </div>
            <h1 className="mt-1 truncate text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
              {planet.name}
            </h1>
            <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
              {system.name} · {planet.worldClass ?? 'Rochoso'} · {getBiomeLabel(planet.biome)} · Código{' '}
              {planet.compactCode}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {planet.id !== system.planets.find((p) => p.id === planet.id)?.id ? null : (
              <button
                type="button"
                onClick={() => onTravelToPlanet(planet)}
                className="border border-cyan-500/60 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25"
              >
                Ir para Superfície
              </button>
            )}
            <button
              type="button"
              onClick={onCloseTo3D}
              className="inline-flex items-center gap-1.5 border border-slate-700 bg-[#0d1424] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
              <span>Voltar ao 3D</span>
            </button>
          </div>
        </div>

        {/* Seletor de Corpos do Sistema Atual (Sistema Solar & Lunar Único) */}
        <div className="border border-slate-800 bg-[#0d1424] p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
            <span>CORPOS DO SISTEMA ({system.planets.length})</span>
            {system.lunarSystemSignature && (
              <span className="text-cyan-300">{system.lunarSystemSignature}</span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {system.planets.map((body) => {
              const selected = body.id === planet.id;
              return (
                <button
                  key={body.id}
                  type="button"
                  onClick={() => onSelectPlanet(body)}
                  className={`border px-2.5 py-1 text-left font-mono text-xs transition-colors ${
                    selected
                      ? 'border-sky-400 bg-sky-500/15 text-sky-100'
                      : 'border-slate-800 bg-[#070b14] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {body.isMoon ? '↳ ' : ''}
                  {body.name} · {(body.distanceAu ?? 1).toFixed(2)} UA · {body.temperatureC}°C
                </button>
              );
            })}
          </div>
        </div>

        {/* Grid Principal de 6 Módulos Científicos */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {/* 1. Estrela & Órbita */}
          <section className="border border-slate-800 bg-[#0d1424] p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Sun className="h-4 w-4" />
                <span>Estrela Hospedeira &amp; Órbita Kepleriana</span>
              </h2>
              <span className="font-mono text-[11px] text-slate-400">
                {star?.spectralCode ?? system.spectralClass}
              </span>
            </div>

            {star && (
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-xs tabular-nums sm:grid-cols-3">
                <div>
                  <dt className="text-[10px] text-slate-500">CLASSE / ESTÁGIO</dt>
                  <dd className="text-slate-100">
                    {star.spectralClass} · {star.evolutionStage}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">MASSA / RAIO</dt>
                  <dd className="text-slate-100">
                    {star.massSolar.toFixed(2)} M☉ · {star.radiusSolar.toFixed(2)} R☉
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">LUMINOSIDADE / TEMP</dt>
                  <dd className="text-slate-100">
                    {star.luminositySolar.toFixed(4)} L☉ · {star.effectiveTempK} K
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">IDADE / FLARES</dt>
                  <dd className="text-slate-100">
                    {star.ageGyr.toFixed(1)} Ganos · {(star.flareActivityIndex * 100).toFixed(0)}%
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">SISTEMA ESTELAR</dt>
                  <dd className="text-slate-100">
                    {star.isBinary ? `Binário (${star.companionSpectral})` : 'Estrela Única'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">ZONA HABITÁVEL</dt>
                  <dd className="text-emerald-300">
                    {system.habitableZoneAu
                      ? `${system.habitableZoneAu.inner}–${system.habitableZoneAu.outer} UA`
                      : 'Calculada'}
                  </dd>
                </div>
              </dl>
            )}

            <div className="mt-3 border-t border-slate-800/80 pt-3">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-xs tabular-nums sm:grid-cols-3">
                <div>
                  <dt className="text-[10px] text-slate-500">SEMI-EIXO / EXCENTR.</dt>
                  <dd className="text-slate-100">
                    {(planet.distanceAu ?? 1).toFixed(3)} UA · e ={' '}
                    {(planet.keplerian?.eccentricity ?? 0).toFixed(3)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">PERÍODO / VEL. ORB.</dt>
                  <dd className="text-slate-100">
                    {(planet.orbitalPeriodDays ?? 365).toFixed(1)} d ·{' '}
                    {(planet.meanOrbitalVelocityKms ?? 29.8).toFixed(1)} km/s
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">FLUXO / INSOLAÇÃO</dt>
                  <dd className="text-cyan-300">
                    {clim ? `${clim.stellarFluxWm2} W/m² (${clim.relativeInsolationEarth}× Terra)` : '—'}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          {/* 2. Física & Atmosfera */}
          <section className="border border-slate-800 bg-[#0d1424] p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
                <Wind className="h-4 w-4" />
                <span>Física Planetária &amp; Atmosfera</span>
              </h2>
              <span className="font-mono text-[11px] text-slate-300">
                {atm?.retentionStatus ?? 'Avaliada'}
              </span>
            </div>

            {phys && (
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-xs tabular-nums sm:grid-cols-3">
                <div>
                  <dt className="text-[10px] text-slate-500">MASSA / RAIO</dt>
                  <dd className="text-slate-100">
                    {phys.massEarth} M⊕ · {phys.radiusEarth} R⊕
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">GRAVIDADE / ESCAPE</dt>
                  <dd className="text-slate-100">
                    {phys.gravityG.toFixed(2)} g · {phys.escapeVelocityKms.toFixed(1)} km/s
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">DENSIDADE / NÚCLEO</dt>
                  <dd className="text-slate-100">
                    {phys.densityGcm3} g/cm³ · {phys.internalComposition}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">ROTAÇÃO / EIXO</dt>
                  <dd className="text-slate-100">
                    {phys.rotationPeriodHours}h {phys.tidallyLocked ? '(Travado Maré)' : ''} ·{' '}
                    {phys.axialTiltDeg}°
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">CAMPO MAGNÉTICO</dt>
                  <dd className="text-slate-100">
                    {phys.magneticFieldGauss.toFixed(2)} G · Escudo{' '}
                    {atm?.radiationShieldingPct ?? 0}%
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-500">PRESSÃO / ESTUFA</dt>
                  <dd className="text-cyan-300">
                    {atm ? `${atm.pressureBar} bar · +${atm.greenhouseDeltaK} K` : '—'}
                  </dd>
                </div>
              </dl>
            )}

            {atm && (
              <div className="mt-3 border-t border-slate-800/80 pt-3">
                <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-slate-400">
                  <span>COMPOSIÇÃO: {atm.dominantGasLabel}</span>
                  <span>
                    Ventos {atm.windSpeedKmh} km/h · Nuvens {atm.cloudCoverPct}% · {atm.precipitationKind}
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden border border-slate-800 bg-[#070b14]">
                  {gasSegments.map((seg) => (
                    <div
                      key={seg.key}
                      title={`${seg.key}: ${(seg.val * 100).toFixed(1)}%`}
                      style={{ width: `${Math.max(1, seg.val * 100)}%`, backgroundColor: seg.color }}
                    />
                  ))}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-slate-300 tabular-nums">
                  {gasSegments.map((seg) => (
                    <span key={seg.key} className="inline-flex items-center gap-1">
                      <span
                        className="inline-block h-2 w-2"
                        style={{ backgroundColor: seg.color }}
                      />
                      {seg.key}: {(seg.val * 100).toFixed(1)}%
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 3. Clima, Estações & Simulador Orbital */}
          <section className="border border-slate-800 bg-[#0d1424] p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-orange-300">
                <Flame className="h-4 w-4" />
                <span>Clima, Estações &amp; Faixas Regionais</span>
              </h2>
              <span className="font-mono text-[11px] text-slate-300">
                {clim?.climateZoneLabel ?? `${planet.temperatureC}°C`}
              </span>
            </div>

            {clim && (
              <>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-xs tabular-nums sm:grid-cols-4">
                  <div>
                    <dt className="text-[10px] text-slate-500">T. EQUILÍBRIO</dt>
                    <dd className="text-slate-100">{clim.equilibriumTempK} K</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-slate-500">MÍN / MÉD / MÁX</dt>
                    <dd className="text-slate-100">
                      {clim.surfaceMinTempC}° / {clim.surfaceMeanTempC}° / {clim.surfaceMaxTempC}°C
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-slate-500">ALBEDO / UMIDADE</dt>
                    <dd className="text-slate-100">
                      A = {clim.bondAlbedo} · {clim.humidityPct}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-slate-500">VAR. SAZONAL</dt>
                    <dd className="text-slate-100">±{clim.seasonalSwingC} °C</dd>
                  </div>
                </dl>

                <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                  {clim.regionalBands.map((band) => (
                    <div key={band.region} className="border border-slate-800 bg-[#070b14] p-2">
                      <div className="text-[10px] text-slate-500">{band.region.toUpperCase()}</div>
                      <div className="mt-0.5 text-slate-100">Méd {band.meanC}°C</div>
                      <div className="text-[10px] text-slate-400">
                        {band.minC}° .. {band.maxC}°C
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-3 border-t border-slate-800/80 pt-3">
                  <div className="flex items-center justify-between font-mono text-[11px] text-slate-300 tabular-nums">
                    <span>
                      SIMULAÇÃO ORBITAL (+{seasonOffsetDays} dias · ν = {liveSeason.trueAnomalyDeg}°)
                    </span>
                    <span className="text-cyan-300">
                      {liveSeason.instantTempC}°C · {liveSeason.instantFluxWm2} W/m² · {liveSeason.weather}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={periodDays}
                    value={seasonOffsetDays}
                    onChange={(e) => setSeasonOffsetDays(Number(e.target.value))}
                    className="mt-2 w-full accent-sky-400"
                  />
                </div>
              </>
            )}
          </section>

          {/* 4. Geologia & Hidrologia */}
          <section className="border border-slate-800 bg-[#0d1424] p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                <Droplets className="h-4 w-4" />
                <span>Geologia, Hidrologia &amp; Recursos</span>
              </h2>
              <span className="font-mono text-[11px] text-slate-300">
                {geo?.liquidWaterPossible ? 'Água Líquida Estável' : 'Sem Água Líquida Superficial'}
              </span>
            </div>

            {geo && (
              <>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-xs tabular-nums sm:grid-cols-3">
                  <div>
                    <dt className="text-[10px] text-slate-500">OCEANOS / GELO</dt>
                    <dd className="text-slate-100">
                      {geo.oceanCoveragePct}% · {geo.iceCoveragePct}% (Glaciares {geo.glacierCoveragePct}%)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-slate-500">CONTINENTES / RIOS</dt>
                    <dd className="text-slate-100">
                      {geo.continentCount} · {geo.riverBasinCount} bacias
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-slate-500">TECTÔNICA / VULCANISMO</dt>
                    <dd className="text-slate-100">
                      {(geo.tectonicIndex * 100).toFixed(0)}% · {(geo.volcanismIndex * 100).toFixed(0)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-slate-500">CRATERAS / CÂNIONS</dt>
                    <dd className="text-slate-100">
                      {(geo.craterDensity * 100).toFixed(0)}% · {geo.canyonDepthKm} km
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-slate-500">REDE DE CAVERNAS</dt>
                    <dd className="text-slate-100">{(geo.caveNetworkRichness * 100).toFixed(0)}%</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-slate-500">MINERAIS PRINCIPAIS</dt>
                    <dd className="text-amber-300">
                      {planet.resources.primary} · {planet.resources.secondary} · {planet.resources.exotic}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 border-t border-slate-800/80 pt-2.5 text-xs text-slate-300">
                  <span className="font-semibold text-slate-100">{geo.dominantTerrainFeature}:</span>{' '}
                  {geo.liquidPhaseNote}
                </p>
              </>
            )}
          </section>
        </div>

        {/* 5. Biosfera Probabilística & Civilização Condicional */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <section className="border border-slate-800 bg-[#0d1424] p-4 lg:col-span-2">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <Sparkles className="h-4 w-4" />
                <span>Ecossistema &amp; Biosfera Adaptada</span>
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-slate-300">
                Hab. {bio?.habitabilityScore ?? planet.habitabilityScore ?? 50}/100 · Prob. Vida{' '}
                {bio ? `${Math.round(bio.lifeProbability * 100)}%` : '—'}
              </span>
            </div>

            {bio && (
              <>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-slate-300">
                  <span>{bio.habitableZoneStatus}</span>
                  <span>·</span>
                  <span className={bio.lifeExists ? 'text-emerald-300' : 'text-amber-300'}>
                    {bio.lifeExists
                      ? `Vida detectada (${bio.species.length} táxons · biodiversidade ${Math.round(
                          bio.biodiversityIndex * 100,
                        )}%)`
                      : 'Sem biosfera superficial detectada'}
                  </span>
                </div>

                {bio.limitingFactors.length > 0 && (
                  <p className="mt-2 text-xs text-slate-400">
                    Fatores limitantes: {bio.limitingFactors.join(' · ')}
                  </p>
                )}

                {bio.species.length > 0 && (
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {bio.species.map((sp) => (
                      <div key={sp.id} className="border border-slate-800 bg-[#070b14] p-2.5 text-xs">
                        <div className="flex items-center justify-between font-medium text-slate-100">
                          <span>{sp.name}</span>
                          <span className="font-mono text-[10px] uppercase text-emerald-400">
                            {sp.kind}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-400">
                          {sp.habitat} · {sp.diet} · Água: {sp.waterNeed}
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-cyan-300">
                          [{sp.tempRangeC[0]}°..{sp.tempRangeC[1]}°C] · {sp.adaptation}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Civilização & Validador Científico */}
          <section className="flex flex-col gap-3 border border-slate-800 bg-[#0d1424] p-4">
            <div>
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-300">
                  <Layers className="h-4 w-4" />
                  <span>Civilização ({planet.civilizationEra})</span>
                </h2>
                <span className="font-mono text-[11px] text-slate-400">
                  Tier {civ?.techTier ?? 0}
                </span>
              </div>
              {civ && (
                <div className="mt-2.5 text-xs">
                  <div className="font-semibold text-slate-100">{civ.settlementType}</div>
                  <p className="mt-1 text-slate-400">{civ.developmentReason}</p>
                  {civ.facilities.length > 0 && (
                    <div className="mt-2 font-mono text-[11px] text-cyan-300">
                      Infraestrutura: {civ.facilities.join(' · ')}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-slate-800 pt-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-200">
                  <Activity className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Validador Científico</span>
                </h3>
                <span
                  className={`font-mono text-[11px] font-semibold ${
                    val?.passed ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {val?.passed ? 'COERENTE (7/7)' : 'ALERTA'}
                </span>
              </div>
              {val && (
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {val.checks.map((chk) => (
                    <li
                      key={chk.id}
                      className="flex items-start gap-1.5 border border-slate-800/80 bg-[#070b14] p-1.5"
                    >
                      {chk.passed ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                      )}
                      <div className="min-w-0">
                        <div className="font-medium text-slate-200">{chk.label}</div>
                        <div className="font-mono text-[10px] text-slate-400">{chk.detail}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
