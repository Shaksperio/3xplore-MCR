/**
 * Módulo 10 — Validador Científico de Coerência Planetária.
 * Verifica os 7 elos causais obrigatórios:
 *  1) Estrela × Órbita × Fluxo
 *  2) Fluxo × Albedo × Efeito Estufa × Temperatura
 *  3) Gravidade × Campo Magnético × Retenção Atmosférica
 *  4) Pressão × Temperatura × Estado Físico da Água
 *  5) Clima × Bioma
 *  6) Bioma × Espécies (impede árvores/flora terrestre em gigantes gasosos ou vácuo escaldante)
 *  7) Física × Geologia (impede oceanos líquidos ou crateras em gigantes gasosos)
 */

import type {
  PlanetDefinition,
  ScientificValidationCheck,
  ScientificValidationReport,
} from '../expansion/contracts';

export function validatePlanetCoherence(planet: PlanetDefinition): ScientificValidationReport {
  const checks: ScientificValidationCheck[] = [];
  const warnings: string[] = [];

  const star = planet.starProfile;
  const phys = planet.physical;
  const atm = planet.atmosphere;
  const clim = planet.climate;
  const geo = planet.geology;
  const bio = planet.biosphere;

  if (!star || !phys || !atm || !clim || !geo || !bio) {
    return {
      passed: false,
      checks: [
        {
          id: 'profile-completeness',
          label: 'Cadeia causal completa',
          passed: false,
          detail: 'Perfis acoplados ausentes no planeta.',
        },
      ],
      warnings: ['Perfis científicos completos não anexados ao corpo celeste.'],
    };
  }

  // 1. Estrela × Órbita × Fluxo
  const expectedFlux = (1361 * star.luminositySolar) / Math.pow(Math.max(0.015, planet.distanceAu ?? 1), 2);
  const fluxRatio = clim.stellarFluxWm2 / Math.max(0.01, expectedFlux);
  const check1Pass = fluxRatio >= 0.65 && fluxRatio <= 1.55;
  checks.push({
    id: 'star-orbit-flux',
    label: 'Estrela × Órbita × Fluxo',
    passed: check1Pass,
    detail: `F = ${clim.stellarFluxWm2.toFixed(1)} W/m² (L = ${star.luminositySolar.toFixed(3)} L☉, a = ${(planet.distanceAu ?? 1).toFixed(3)} UA)`,
  });

  // 2. Equilíbrio Radiativo + Efeito Estufa (inclui dispersão anti-estufa ou calor interno)
  const check2Pass =
    clim.surfaceMeanTempK >= clim.equilibriumTempK - 35 &&
    clim.surfaceMeanTempK <= clim.equilibriumTempK + atm.greenhouseDeltaK + 180;
  checks.push({
    id: 'flux-temp-greenhouse',
    label: 'Fluxo × Efeito Estufa × Temperatura',
    passed: check2Pass,
    detail: `T_eq = ${clim.equilibriumTempK.toFixed(0)} K + ΔT_gh ${atm.greenhouseDeltaK.toFixed(0)} K → T_sup = ${clim.surfaceMeanTempC.toFixed(1)} °C`,
  });

  // 3. Gravidade × Atmosfera
  const check3Pass = !(phys.escapeVelocityKms < 2.2 && atm.pressureBar > 5 && !phys.isGasGiant);
  checks.push({
    id: 'gravity-atmosphere',
    label: 'Gravidade × Retenção Atmosférica',
    passed: check3Pass,
    detail: `v_esc = ${phys.escapeVelocityKms.toFixed(1)} km/s · ${atm.retentionStatus} (${atm.pressureBar.toFixed(3)} bar)`,
  });

  // 4. Diagrama de Fase da Água
  const check4Pass =
    !geo.liquidWaterPossible ||
    (!phys.isGasGiant && atm.pressureBar >= 0.006 && clim.surfaceMaxTempC > -4 && clim.surfaceMinTempC < 290);
  checks.push({
    id: 'water-phase-diagram',
    label: 'Pressão × Temperatura × Fase da Água',
    passed: check4Pass,
    detail: geo.liquidPhaseNote,
  });

  // 5. Clima × Bioma
  const check5Pass =
    !(planet.biome === 'glacial-biodome' && clim.surfaceMeanTempC > 45) &&
    !(planet.biome === 'obsidian-forge' && clim.surfaceMeanTempC < -30 && geo.volcanismIndex < 0.4);
  checks.push({
    id: 'climate-biome',
    label: 'Clima × Bioma',
    passed: check5Pass,
    detail: `Zona "${clim.climateZoneLabel}" → Bioma ${planet.biome}`,
  });

  // 6. Bioma × Espécies
  const hasTrees = bio.species.some((s) => s.kind === 'arvore');
  const hasSurfaceAqua = bio.species.some((s) => s.kind === 'aquatico' && !s.habitat.includes('subsuperficial'));
  const check6Pass =
    !(phys.isGasGiant && bio.species.length > 0) &&
    !(hasTrees && (atm.pressureBar < 0.1 || clim.surfaceMeanTempC > 85 || clim.surfaceMeanTempC < -25)) &&
    !(hasSurfaceAqua && !geo.liquidWaterPossible);
  checks.push({
    id: 'biome-species',
    label: 'Bioma × Adaptação Biológica',
    passed: check6Pass,
    detail: bio.lifeExists
      ? `${bio.species.length} espécie(s) coerentes (biodiversidade ${(bio.biodiversityIndex * 100).toFixed(0)}%)`
      : 'Mundo estéril ou nicho biológico inviável',
  });

  // 7. Física × Geologia
  const check7Pass = phys.isGasGiant
    ? geo.oceanCoveragePct === 0 && geo.continentCount === 0 && geo.craterDensity === 0
    : geo.oceanCoveragePct + geo.iceCoveragePct <= 105;
  checks.push({
    id: 'physics-geology',
    label: 'Física Interna × Geologia',
    passed: check7Pass,
    detail: `Oceanos ${geo.oceanCoveragePct}% · Gelo ${geo.iceCoveragePct}% · Tectônica ${(geo.tectonicIndex * 100).toFixed(0)}%`,
  });

  for (const c of checks) {
    if (!c.passed) warnings.push(`Inconsistência em ${c.label}: ${c.detail}`);
  }

  return {
    passed: checks.every((c) => c.passed),
    checks,
    warnings,
  };
}
