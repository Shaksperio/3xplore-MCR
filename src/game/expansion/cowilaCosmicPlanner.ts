import type {
  AgentProfession,
  CivilizationEra,
  ConstructionModule,
  ConstructionProject,
  GovernanceLaw,
  PlanetDefinition,
  ReadyConstructionPlacement,
  ResourceId,
  WorldContentPackage,
  WorldId,
} from './contracts';
import {
  APPROVED_ASSET_IDS,
  APPROVED_SCENARIO_TEMPLATES,
  getModuleDef,
} from './expandedCatalog';

export interface SocietyResident {
  id: string;
  displayName: string;
  profession: AgentProfession;
  energy: number;
  status: 'idle' | 'working' | 'resting';
  assignedProjectId: string | null;
  loyalty: number;
  violations: number;
  suspended: boolean;
}

export interface WorldSocietyState {
  worldId: WorldId;
  tick: number;
  powerGenerated: number;
  powerConsumed: number;
  stockpile: Record<ResourceId, number>;
  residents: SocietyResident[];
  projects: ConstructionProject[];
  placements: ReadyConstructionPlacement[];
  eventLog: Array<{ tick: number; summary: string }>;
  governanceLaw?: GovernanceLaw;
}

const PROFESSION_NAMES: Record<AgentProfession, string> = {
  engineer: 'Engenheiro',
  worker: 'Operário',
  agent: 'Agente Cowila',
  farmer: 'Agricultor',
  lumberjack: 'Lenhador',
  miner: 'Minerador',
  carpenter: 'Carpinteiro',
  merchant: 'Mercador',
};

export function getProfessionLabel(p: AgentProfession): string {
  return PROFESSION_NAMES[p];
}

const DEFAULT_ROSTER: Array<{ id: string; name: string; profession: AgentProfession }> = [
  { id: 'eng-lyra', name: 'Lyra Felis', profession: 'engineer' },
  { id: 'wrk-boris', name: 'Boris Garra', profession: 'worker' },
  { id: 'wrk-nina', name: 'Nina Faísca', profession: 'worker' },
  { id: 'min-koda', name: 'Koda Basal', profession: 'miner' },
  { id: 'frm-sol', name: 'Solana Broto', profession: 'farmer' },
  { id: 'crp-theo', name: 'Theo Prumo', profession: 'carpenter' },
  { id: 'mrc-vega', name: 'Vega Órbita', profession: 'merchant' },
  { id: 'agt-cowila', name: 'Fiscal Cowila', profession: 'agent' },
];

export function createInitialWorldSociety(planet: PlanetDefinition): WorldSocietyState {
  const hasCivilization = planet.civilizationProfile
    ? planet.civilizationProfile.hasCivilization
    : planet.civilizationEra !== 'Selvagem';
  const isAdvanced =
    hasCivilization &&
    (planet.civilizationEra === 'Colônia' ||
      planet.civilizationEra === 'Metrópole' ||
      planet.civilizationEra === 'Ascendida');

  const starterPlacements: ReadyConstructionPlacement[] =
    planet.id === 'planet-001'
      ? [
          {
            projectId: `${planet.id}:starter-base`,
            placementIndex: 0,
            assetId: 'module_beacon',
            worldId: planet.id,
            sectorId: `${planet.id}:sector-alpha`,
            x: 8,
            z: 6,
            rotationY: -0.35,
          },
        ]
      : hasCivilization
        ? [
            {
              projectId: `${planet.id}:starter-base`,
              placementIndex: 0,
              assetId: 'module_shelter_basic',
              worldId: planet.id,
              sectorId: `${planet.id}:sector-alpha`,
              x: planet.spawn.x + 6,
              z: planet.spawn.z - 5,
              rotationY: -0.35,
            },
            {
              projectId: `${planet.id}:starter-base`,
              placementIndex: 1,
              assetId: 'module_solar_array',
              worldId: planet.id,
              sectorId: `${planet.id}:sector-alpha`,
              x: planet.spawn.x + 10.5,
              z: planet.spawn.z - 6.5,
              rotationY: 0.2,
            },
          ]
        : [];

  if (isAdvanced) {
    starterPlacements.push({
      projectId: `${planet.id}:starter-base`,
      placementIndex: 2,
      assetId: 'module_bio_dome',
      worldId: planet.id,
      sectorId: `${planet.id}:sector-alpha`,
      x: planet.spawn.x - 9,
      z: planet.spawn.z + 6,
      rotationY: 0,
    });
  }

  let powerGen = 0;
  let powerUse = 0;
  for (const p of starterPlacements) {
    const def = getModuleDef(p.assetId);
    if (!def) continue;
    if (def.powerDelta >= 0) powerGen += def.powerDelta;
    else powerUse += Math.abs(def.powerDelta);
  }

  return {
    worldId: planet.id,
    tick: 1,
    powerGenerated: powerGen,
    powerConsumed: powerUse,
    stockpile: {
      ferrite: 85,
      carbon: 70,
      crystal: 35,
      chromatic: 25,
      oxygen: 60,
      sodium: 45,
      wood: 40,
      stone: 40,
      planks: 24,
    },
    residents: DEFAULT_ROSTER.map((r) => ({
      id: `${planet.id}:${r.id}`,
      displayName: r.name,
      profession: r.profession,
      energy: 92,
      status: 'idle',
      assignedProjectId: null,
      loyalty: 88,
      violations: 0,
      suspended: false,
    })),
    projects: [],
    placements: starterPlacements,
    eventLog: [
      {
        tick: 1,
        summary: `Posto inicial Cowila ativo em ${planet.name} (${starterPlacements.length} módulos aprovados).`,
      },
    ],
    governanceLaw: 'cientifica',
  };
}

export interface ExpansionValidationResult {
  valid: boolean;
  reason?: string;
}

const SAFE_ID = /^[a-z0-9][a-z0-9:_-]{2,95}$/i;

/**
 * Valida determinismo, segurança e não-sobreposição conforme expansion.ts e governance.ts.
 */
export function validateWorldExpansionProposal(
  state: WorldSocietyState,
  title: string,
  scenarioTemplateId: string,
  modules: ConstructionModule[],
): ExpansionValidationResult {
  if (!title.trim() || title.trim().length < 3) {
    return { valid: false, reason: 'O título do projeto precisa ter pelo menos 3 caracteres.' };
  }
  if (!APPROVED_SCENARIO_TEMPLATES.has(scenarioTemplateId)) {
    return { valid: false, reason: 'Template de cenário não aprovado pelo catálogo do motor.' };
  }
  if (modules.length === 0 || modules.length > 12) {
    return { valid: false, reason: 'O projeto deve conter entre 1 e 12 módulos.' };
  }
  for (const mod of modules) {
    if (!APPROVED_ASSET_IDS.has(mod.assetId)) {
      return { valid: false, reason: `Módulo não autorizado pela Cowila: ${mod.assetId}` };
    }
    if (!Number.isFinite(mod.position.x) || !Number.isFinite(mod.position.z)) {
      return { valid: false, reason: 'Coordenadas inválidas no projeto.' };
    }
    if (Math.abs(mod.position.x) > 120 || Math.abs(mod.position.z) > 120) {
      return { valid: false, reason: 'Coordenadas fora dos limites seguros do setor.' };
    }
    if (!SAFE_ID.test(mod.position.sectorId)) {
      return { valid: false, reason: 'Identificador de setor inválido.' };
    }
    const overlap = state.placements.some(
      (existing) => Math.hypot(existing.x - mod.position.x, existing.z - mod.position.z) < 3.6,
    );
    if (overlap) {
      return { valid: false, reason: 'Sobreposição detectada com módulo já construído no setor.' };
    }
  }
  const activeCount = state.projects.filter((p) => p.status === 'active').length;
  if (activeCount >= 2) {
    return { valid: false, reason: 'Limite de 2 obras simultâneas da Cowila atingido neste planeta.' };
  }
  return { valid: true };
}

export function proposeAndStartExpansion(
  state: WorldSocietyState,
  title: string,
  scenarioTemplateId: string,
  modules: ConstructionModule[],
): { nextState: WorldSocietyState; project?: ConstructionProject; error?: string } {
  const check = validateWorldExpansionProposal(state, title, scenarioTemplateId, modules);
  if (!check.valid) {
    return { nextState: state, error: check.reason };
  }

  const requiredResources: Partial<Record<ResourceId, number>> = {};
  for (const mod of modules) {
    const def = getModuleDef(mod.assetId);
    if (!def) continue;
    for (const [res, amt] of Object.entries(def.cost) as Array<[ResourceId, number]>) {
      requiredResources[res] = (requiredResources[res] ?? 0) + amt;
    }
  }

  // Verifica estoque da colônia
  for (const [res, needed] of Object.entries(requiredResources) as Array<[ResourceId, number]>) {
    if ((state.stockpile[res] ?? 0) < needed) {
      return {
        nextState: state,
        error: `Estoque insuficiente de ${res}: precisa ${needed}, disponível ${state.stockpile[res] ?? 0}.`,
      };
    }
  }

  const nextStockpile = { ...state.stockpile };
  for (const [res, needed] of Object.entries(requiredResources) as Array<[ResourceId, number]>) {
    nextStockpile[res] = Math.max(0, (nextStockpile[res] ?? 0) - needed);
  }

  const projectId = `${state.worldId}:proj-${state.tick}-${state.projects.length + 1}`;
  const stageNames = ['gather', 'craft', 'transport', 'prepare', 'build'];
  const taskIds = stageNames.map((s) => `${projectId}:${s}`);

  const project: ConstructionProject = {
    id: projectId,
    name: title.trim(),
    status: 'active',
    worldId: state.worldId,
    sectorId: modules[0].position.sectorId,
    modules: modules.map((m) => ({ ...m, position: { ...m.position } })),
    requiredResources,
    taskIds,
    createdByAgentId: `${state.worldId}:eng-lyra`,
    createdAtTick: state.tick,
    completedTasks: 0,
    version: 1,
  };

  const nextResidents = state.residents.map((r) => {
    if (!r.suspended && (r.profession === 'engineer' || r.profession === 'worker') && !r.assignedProjectId) {
      return { ...r, status: 'working' as const, assignedProjectId: projectId };
    }
    return r;
  });

  return {
    project,
    nextState: {
      ...state,
      stockpile: nextStockpile,
      residents: nextResidents,
      projects: [project, ...state.projects],
      eventLog: [
        {
          tick: state.tick,
          summary: `Projeto "${project.name}" aprovado pela Cowila (${modules.length} módulo(s)).`,
        },
        ...state.eventLog.slice(0, 14),
      ],
    },
  };
}

/**
 * Avança a simulação determinística de um planeta em `ticks` passos lógicos.
 * Implementa as escalas Próxima/Distante do Mundo Virtual de Tomas Vagabundo.
 */
export function advanceWorldSocietyTicks(
  state: WorldSocietyState,
  planet: PlanetDefinition,
  ticks = 1,
): WorldSocietyState {
  const safeTicks = Math.max(1, Math.min(50, Math.floor(ticks)));
  let nextTick = state.tick;
  const stockpile = { ...state.stockpile };
  let projects = state.projects.map((p) => ({ ...p }));
  const placements = [...state.placements];
  const eventLog = [...state.eventLog];
  let residents = state.residents.map((r) => ({ ...r }));

  for (let step = 0; step < safeTicks; step++) {
    nextTick += 1;

    // Produção determinística por profissão (com modificador da Lei de Governança Cowila)
    const law = state.governanceLaw ?? 'cientifica';
    const prodMult = law === 'expansao' ? 2 : 1;
    for (const r of residents) {
      if (r.suspended) continue;
      if (r.profession === 'miner') {
        stockpile[planet.resources.primary] = (stockpile[planet.resources.primary] ?? 0) + prodMult;
      } else if (r.profession === 'farmer') {
        stockpile.oxygen = (stockpile.oxygen ?? 0) + (law === 'ecologica' ? 2 : 1);
        stockpile.carbon = (stockpile.carbon ?? 0) + 1;
      } else if (r.profession === 'lumberjack') {
        stockpile.wood = (stockpile.wood ?? 0) + prodMult;
      } else if (r.profession === 'carpenter' && (stockpile.wood ?? 0) >= 1) {
        stockpile.wood -= 1;
        stockpile.planks = (stockpile.planks ?? 0) + 1;
      } else if (r.profession === 'merchant' && nextTick % 4 === 0) {
        stockpile[planet.resources.exotic] = (stockpile[planet.resources.exotic] ?? 0) + (law === 'cientifica' ? 2 : 1);
      }
    }

    // Progresso de obras ativas (1 etapa a cada 2 ticks)
    if (nextTick % 2 === 0) {
      projects = projects.map((proj) => {
        if (proj.status !== 'active') return proj;
        const nextDone = Math.min(proj.taskIds.length, proj.completedTasks + 1);
        if (nextDone >= proj.taskIds.length) {
          proj.modules.forEach((mod, idx) => {
            placements.push({
              projectId: proj.id,
              placementIndex: idx,
              assetId: mod.assetId,
              worldId: proj.worldId,
              sectorId: mod.position.sectorId,
              x: mod.position.x,
              z: mod.position.z,
              rotationY: mod.rotationY,
            });
          });
          eventLog.unshift({
            tick: nextTick,
            summary: `Obra "${proj.name}" concluída! ${proj.modules.length} módulo(s) liberados na cena 3D.`,
          });
          residents = residents.map((r) =>
            r.assignedProjectId === proj.id
              ? { ...r, status: 'idle', assignedProjectId: null }
              : r,
          );
          return { ...proj, completedTasks: nextDone, status: 'completed' };
        }
        return { ...proj, completedTasks: nextDone };
      });
    }
  }

  let powerGenerated = 0;
  let powerConsumed = 0;
  for (const p of placements) {
    const def = getModuleDef(p.assetId);
    if (!def) continue;
    if (def.powerDelta >= 0) powerGenerated += def.powerDelta;
    else powerConsumed += Math.abs(def.powerDelta);
  }

  return {
    ...state,
    tick: nextTick,
    powerGenerated,
    powerConsumed,
    stockpile,
    residents,
    projects,
    placements,
    eventLog: eventLog.slice(0, 16),
  };
}

export function computeCivilizationEra(placementCount: number): CivilizationEra {
  if (placementCount >= 12) return 'Ascendida';
  if (placementCount >= 8) return 'Metrópole';
  if (placementCount >= 5) return 'Colônia';
  if (placementCount >= 2) return 'Posto Avançado';
  return 'Selvagem';
}

/**
 * Gera pacote declarativo versionado compatível com docs/architecture/WORLD-CONTENT-PUBLISHING.md.
 */
export function buildWorldContentPackage(
  planet: PlanetDefinition,
  state: WorldSocietyState,
  project?: ConstructionProject,
): WorldContentPackage {
  const sourceProject: ConstructionProject = project ?? {
    id: `${planet.id}:snapshot-tick-${state.tick}`,
    name: `Distrito ${planet.name}`,
    status: 'completed',
    worldId: planet.id,
    sectorId: `${planet.id}:sector-alpha`,
    modules: state.placements.map((p) => ({
      assetId: p.assetId,
      position: { x: p.x, z: p.z, sectorId: p.sectorId },
      rotationY: p.rotationY,
    })),
    requiredResources: {},
    taskIds: ['snapshot:verified'],
    createdByAgentId: `${planet.id}:eng-lyra`,
    createdAtTick: state.tick,
    completedTasks: 1,
    version: 1,
  };

  return {
    manifest: {
      schemaVersion: 1,
      contentId: `tomas-nms.${planet.id}.v${state.tick}`,
      contentVersion: Math.max(1, state.projects.length + 1),
      worldId: planet.id,
      compactCode: planet.compactCode,
      scenarioTemplateId:
        planet.biome === 'crystal-archipelago'
          ? 'crystal-archipelago-sanctuary'
          : planet.biome === 'quarantine-metropolis'
            ? 'quarantine-urban-district'
            : 'nms-frontier-outpost',
      minimumEngineVersion: '2.0.0-nms',
      moduleCount: sourceProject.modules.length,
      glyphAddress: planet.glyphAddress,
    },
    district: {
      projectId: sourceProject.id,
      name: sourceProject.name,
      sectorId: sourceProject.sectorId,
      createdAtTick: sourceProject.createdAtTick,
    },
    placements: sourceProject.modules.map((m, idx) => ({
      placementId: `${sourceProject.id}:placement:${idx + 1}`,
      assetId: m.assetId,
      x: Number(m.position.x.toFixed(2)),
      z: Number(m.position.z.toFixed(2)),
      rotationY: Number(m.rotationY.toFixed(3)),
    })),
    provenance: {
      createdByAgentId: sourceProject.createdByAgentId,
      sourceProjectVersion: sourceProject.version,
      sourceTaskIds: [...sourceProject.taskIds].sort(),
    },
  };
}

export interface PlanetMarketQuote {
  resource: ResourceId;
  label: string;
  buyPrice: number;
  sellPrice: number;
  demandTag: 'Alta' | 'Normal' | 'Excedente';
}

const RESOURCE_BASE_PRICES: Record<ResourceId, { label: string; base: number }> = {
  ferrite: { label: 'Ferrita', base: 14 },
  carbon: { label: 'Carbono', base: 12 },
  crystal: { label: 'Cristal Puro', base: 38 },
  chromatic: { label: 'Metal Cromático', base: 52 },
  oxygen: { label: 'Oxigênio', base: 16 },
  sodium: { label: 'Sódio', base: 18 },
  wood: { label: 'Madeira', base: 11 },
  stone: { label: 'Rocha Mineral', base: 13 },
  planks: { label: 'Pranchas', base: 24 },
};

export function computePlanetMarketPrices(
  planet: PlanetDefinition,
  era: CivilizationEra,
): PlanetMarketQuote[] {
  const eraMod = era === 'Ascendida' ? 1.2 : era === 'Metrópole' ? 1.12 : era === 'Colônia' ? 1.05 : 1.0;
  return (Object.keys(RESOURCE_BASE_PRICES) as ResourceId[]).map((res) => {
    const info = RESOURCE_BASE_PRICES[res];
    let supplyFactor = 1.0;
    let demandTag: PlanetMarketQuote['demandTag'] = 'Normal';
    if (res === planet.resources.primary) {
      supplyFactor = 0.72;
      demandTag = 'Excedente';
    } else if (res === planet.resources.exotic) {
      supplyFactor = 1.38;
      demandTag = 'Alta';
    } else if (res === 'oxygen' && planet.toxicityLevel > 0.4) {
      supplyFactor = 1.45;
      demandTag = 'Alta';
    }
    const sellPrice = Math.max(4, Math.round(info.base * supplyFactor * eraMod));
    const buyPrice = Math.max(sellPrice + 3, Math.round(sellPrice * 1.28));
    return {
      resource: res,
      label: info.label,
      buyPrice,
      sellPrice,
      demandTag,
    };
  });
}

export function executeMarketTrade(params: {
  action: 'buy' | 'sell';
  resource: ResourceId;
  amount: number;
  quote: PlanetMarketQuote;
  credits: number;
  inventory: Record<ResourceId, number>;
}): { ok: boolean; nextCredits: number; nextInventory: Record<ResourceId, number>; summary: string } {
  const { action, resource, amount, quote, credits, inventory } = params;
  const qty = Math.max(1, Math.floor(amount));
  if (action === 'buy') {
    const totalCost = quote.buyPrice * qty;
    if (credits < totalCost) {
      return {
        ok: false,
        nextCredits: credits,
        nextInventory: inventory,
        summary: `Créditos insuficientes (${totalCost} Cr necessários).`,
      };
    }
    return {
      ok: true,
      nextCredits: credits - totalCost,
      nextInventory: { ...inventory, [resource]: (inventory[resource] ?? 0) + qty },
      summary: `Comprado ${qty}× ${quote.label} por ${totalCost} Cr.`,
    };
  }
  const owned = inventory[resource] ?? 0;
  if (owned < qty) {
    return {
      ok: false,
      nextCredits: credits,
      nextInventory: inventory,
      summary: `Estoque insuficiente de ${quote.label} para venda.`,
    };
  }
  const revenue = quote.sellPrice * qty;
  return {
    ok: true,
    nextCredits: credits + revenue,
    nextInventory: { ...inventory, [resource]: owned - qty },
    summary: `Vendido ${qty}× ${quote.label} por +${revenue} Cr.`,
  };
}

export function setSocietyGovernanceLaw(
  state: WorldSocietyState,
  law: GovernanceLaw,
): WorldSocietyState {
  const lawLabels: Record<GovernanceLaw, string> = {
    cientifica: 'Lei Científica (+pesquisa e refino exótico)',
    expansao: 'Lei de Expansão (+produção industrial de base)',
    ecologica: 'Lei Ecológica (+equilíbrio trófico e biodomos)',
  };
  const loyaltyDelta = law === 'ecologica' ? 3 : law === 'cientifica' ? 2 : -1;
  return {
    ...state,
    governanceLaw: law,
    residents: state.residents.map((r) => ({
      ...r,
      loyalty: Math.max(35, Math.min(100, r.loyalty + loyaltyDelta)),
    })),
    eventLog: [
      {
        tick: state.tick,
        summary: `Diretriz da Sociedade Cowila alterada para ${lawLabels[law]}.`,
      },
      ...state.eventLog.slice(0, 15),
    ],
  };
}

export function generateCowilaCrewReport(
  state: WorldSocietyState,
  planet: PlanetDefinition,
): string {
  const activeProj = state.projects.find((p) => p.status === 'active');
  const netPower = state.powerGenerated - state.powerConsumed;
  const law = state.governanceLaw ?? 'cientifica';
  const lawText =
    law === 'ecologica'
      ? 'priorizando simbiose ecológica'
      : law === 'expansao'
        ? 'acelerando obras industriais'
        : 'focada em pesquisa científica';
  if (activeProj) {
    return `Eng. Lyra reporta ${activeProj.completedTasks}/${activeProj.taskIds.length} etapas em "${activeProj.name}" (${lawText}; saldo energético ${netPower >= 0 ? `+${netPower}` : netPower} kW em ${planet.name}).`;
  }
  return `Fiscal Cowila informa ${state.placements.length} módulos ativos em ${planet.name} · ${state.residents.length} residentes operacionais (${lawText}).`;
}

