import type { ResourceId } from './contracts';

/**
 * Catálogo expandido de módulos 3D pré-aprovados pelo motor.
 * Preserva os 8 módulos originais de Shaksperio/Tomas-Cat (constructionCatalog.ts)
 * e adiciona 6 módulos de infraestrutura cósmica inspirados em No Man's Sky.
 * Agentes da Cowila e jogadores só podem instanciar assetIds desta lista fechada.
 */
export type ConstructionAssetId =
  // 8 originais de Tomas Vagabundo
  | 'module_shelter_basic'
  | 'module_warehouse'
  | 'module_workshop'
  | 'module_farm_plot'
  | 'module_watchtower'
  | 'module_market_stall'
  | 'module_bridge_segment'
  | 'module_road_segment'
  // 6 módulos de expansão No Man's Sky
  | 'module_portal_gate'
  | 'module_solar_array'
  | 'module_bio_dome'
  | 'module_scanner_beacon'
  | 'module_refiner_unit'
  | 'module_landing_pad';

export interface ConstructionModuleDef {
  assetId: ConstructionAssetId;
  displayName: string;
  category: 'Tomas Clássico' | 'Base Orbital' | 'Energia & Ciência';
  description: string;
  footprintX: number;
  footprintZ: number;
  height: number;
  powerDelta: number;
  shelterRadius: number;
  cost: Partial<Record<ResourceId, number>>;
}

export const EXPANDED_MODULE_CATALOG: readonly ConstructionModuleDef[] = [
  {
    assetId: 'module_shelter_basic',
    displayName: 'Abrigo Comunitário',
    category: 'Tomas Clássico',
    description: 'Estrutura original de abrigo climático para proteger Tomas contra chuva ácida e frio.',
    footprintX: 2.6,
    footprintZ: 2.4,
    height: 2.4,
    powerDelta: -2,
    shelterRadius: 5.5,
    cost: { ferrite: 15, carbon: 15 },
  },
  {
    assetId: 'module_warehouse',
    displayName: 'Armazém Setorial',
    category: 'Tomas Clássico',
    description: 'Depósito da sociedade local para suprimentos de colônia e madeira processada.',
    footprintX: 3.4,
    footprintZ: 3.0,
    height: 2.6,
    powerDelta: -4,
    shelterRadius: 4.0,
    cost: { ferrite: 25, wood: 10 },
  },
  {
    assetId: 'module_workshop',
    displayName: 'Oficina de Engenharia',
    category: 'Tomas Clássico',
    description: 'Estação para carpinteiros e engenheiros fabricarem peças estruturais.',
    footprintX: 3.0,
    footprintZ: 2.6,
    height: 2.5,
    powerDelta: -6,
    shelterRadius: 4.0,
    cost: { ferrite: 20, carbon: 20 },
  },
  {
    assetId: 'module_farm_plot',
    displayName: 'Canteiro Agrícola',
    category: 'Tomas Clássico',
    description: 'Lote cultivável para subsistência da sociedade felina em campo aberto.',
    footprintX: 3.0,
    footprintZ: 3.0,
    height: 0.7,
    powerDelta: 0,
    shelterRadius: 0,
    cost: { carbon: 15, oxygen: 5 },
  },
  {
    assetId: 'module_watchtower',
    displayName: 'Torre de Observação',
    category: 'Tomas Clássico',
    description: 'Torre elevada que amplia a linha de visão e coordena patrulhas.',
    footprintX: 1.8,
    footprintZ: 1.8,
    height: 4.4,
    powerDelta: -3,
    shelterRadius: 2.5,
    cost: { ferrite: 20, stone: 10 },
  },
  {
    assetId: 'module_market_stall',
    displayName: 'Barraca de Comércio',
    category: 'Tomas Clássico',
    description: 'Ponto de troca econômica interplanetária para mercadores da rede Cowila.',
    footprintX: 2.2,
    footprintZ: 2.0,
    height: 2.0,
    powerDelta: -2,
    shelterRadius: 2.0,
    cost: { carbon: 15, chromatic: 5 },
  },
  {
    assetId: 'module_bridge_segment',
    displayName: 'Segmento de Ponte',
    category: 'Tomas Clássico',
    description: 'Vão estrutural para conectar ilhas ou cruzar canais tóxicos.',
    footprintX: 4.2,
    footprintZ: 1.8,
    height: 1.2,
    powerDelta: 0,
    shelterRadius: 0,
    cost: { ferrite: 25, stone: 10 },
  },
  {
    assetId: 'module_road_segment',
    displayName: 'Trecho de Estrada',
    category: 'Tomas Clássico',
    description: 'Via pavimentada para rotas determinísticas A* entre distritos.',
    footprintX: 4.0,
    footprintZ: 2.2,
    height: 0.2,
    powerDelta: 0,
    shelterRadius: 0,
    cost: { ferrite: 10 },
  },
  // Novos módulos inspirados em No Man's Sky
  {
    assetId: 'module_portal_gate',
    displayName: 'Portal de Glifos Estelar',
    category: 'Base Orbital',
    description: 'Anel de teletransporte com 12 glifos para salto instantâneo entre planetas.',
    footprintX: 3.8,
    footprintZ: 2.0,
    height: 4.6,
    powerDelta: -18,
    shelterRadius: 4.5,
    cost: { ferrite: 35, crystal: 20, chromatic: 15 },
  },
  {
    assetId: 'module_solar_array',
    displayName: 'Matriz Solar Fotovoltaica',
    category: 'Energia & Ciência',
    description: 'Painéis solares articulados que alimentam a rede elétrica da colônia.',
    footprintX: 2.6,
    footprintZ: 2.4,
    height: 2.2,
    powerDelta: +30,
    shelterRadius: 0,
    cost: { ferrite: 15, chromatic: 10 },
  },
  {
    assetId: 'module_bio_dome',
    displayName: 'Bio-Domo Hidropônico',
    category: 'Base Orbital',
    description: 'Cúpula pressurizada com vidro transparente que neutraliza qualquer clima hostil.',
    footprintX: 4.2,
    footprintZ: 4.2,
    height: 3.4,
    powerDelta: -10,
    shelterRadius: 7.0,
    cost: { ferrite: 30, crystal: 15, oxygen: 10 },
  },
  {
    assetId: 'module_scanner_beacon',
    displayName: 'Farol de Varredura Orbital',
    category: 'Energia & Ciência',
    description: 'Transmissor que mapeia recursos raros e amplia o alcance do Visor de Análise.',
    footprintX: 1.8,
    footprintZ: 1.8,
    height: 4.8,
    powerDelta: -8,
    shelterRadius: 0,
    cost: { ferrite: 15, crystal: 10, sodium: 10 },
  },
  {
    assetId: 'module_refiner_unit',
    displayName: 'Refinaria de Recursos',
    category: 'Energia & Ciência',
    description: 'Unidade portátil para converter Ferrita, Carbono e Cristal em Metal Cromático.',
    footprintX: 2.0,
    footprintZ: 2.0,
    height: 1.8,
    powerDelta: -6,
    shelterRadius: 0,
    cost: { ferrite: 20, carbon: 10 },
  },
  {
    assetId: 'module_landing_pad',
    displayName: 'Plataforma de Pouso',
    category: 'Base Orbital',
    description: 'Ancoradouro de nave estelar que reduz o custo de Warp ao visitar o planeta.',
    footprintX: 5.0,
    footprintZ: 5.0,
    height: 0.6,
    powerDelta: -8,
    shelterRadius: 3.0,
    cost: { ferrite: 40, chromatic: 20 },
  },
];

export const APPROVED_ASSET_IDS: ReadonlySet<string> = new Set(
  EXPANDED_MODULE_CATALOG.map((m) => m.assetId),
);

export const APPROVED_SCENARIO_TEMPLATES: ReadonlySet<string> = new Set([
  'nms-frontier-outpost',
  'quarantine-urban-district',
  'crystal-archipelago-sanctuary',
  'bio-dome-research-hub',
  'portal-nexus-plaza',
]);

export function getModuleDef(assetId: string): ConstructionModuleDef | undefined {
  return EXPANDED_MODULE_CATALOG.find((m) => m.assetId === assetId);
}

export function isApprovedAsset(assetId: string): boolean {
  return APPROVED_ASSET_IDS.has(assetId);
}
