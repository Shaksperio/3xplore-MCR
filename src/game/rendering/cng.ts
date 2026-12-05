/**
 * Cowila Neural Graphics (CNG) alinhado à T-226 (`src/game/rendering/cng.ts`).
 * Garante compatibilidade progressiva em hardware modesto/móvel e software WebGL
 * sem remover nenhum sistema ou lógica de jogo.
 */

import type { ArtStylePreset } from '../characters/core/characterTypes';

export type CngMode = 'auto' | 'enhanced' | 'balanced' | 'compatibility';
export type GraphicsTier = 'enhanced' | 'balanced' | 'compatibility';
export type GraphicsQualityPreset = 'auto' | 'ultra' | 'alto' | 'medio' | 'baixo';

export interface AaaGraphicsSettings {
  quality: GraphicsQualityPreset;
  artStyle: ArtStylePreset;
  enableBloom: boolean;
  enableDof: boolean;
  enableMotionBlur: boolean;
  enableDayNightCycle: boolean;
  adaptiveQuality: boolean;
  exposure: number;
}

export const DEFAULT_AAA_GRAPHICS_SETTINGS: AaaGraphicsSettings = {
  quality: 'ultra',
  artStyle: 'realismo-cinematografico',
  enableBloom: true,
  enableDof: true,
  enableMotionBlur: false,
  enableDayNightCycle: true,
  adaptiveQuality: true,
  exposure: 1.12,
};

export interface GraphicsCapabilities {
  webgl: boolean;
  webgl2: boolean;
  softwareRenderer: boolean;
  rendererName: string;
  maxTextureSize: number;
  maxSamples: number;
  deviceMemoryGiB?: number;
  hardwareConcurrency: number;
  devicePixelRatio: number;
  isMobile: boolean;
  prefersReducedMotion: boolean;
}

export interface GraphicsProfile {
  requestedMode: CngMode;
  activeTier: GraphicsTier;
  qualityPresetLabel: 'ULTRA' | 'ALTO' | 'MÉDIO' | 'BAIXO';
  fallbackReason: string | null;
  pixelRatioCap: number;
  renderScale: number;
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: 2048 | 1024 | 512;
  atmosphericEffects: 'full' | 'reduced' | 'minimal';
  foliageDensity: number;
  instancedFoliageMultiplier: number;
  drawDistanceMeters: number;
  postProcessing: boolean;
  bloomEnabled: boolean;
  bloomStrength: number;
  dofEnabled: boolean;
  motionBlurEnabled: boolean;
  dayNightCycleEnabled: boolean;
  artStyle: ArtStylePreset;
  exposure: number;
}

const SOFTWARE_RENDERER_PATTERN =
  /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i;

export function isSoftwareGraphicsRenderer(rendererName: string): boolean {
  return SOFTWARE_RENDERER_PATTERN.test(rendererName);
}

export function probeGraphicsCapabilities(): GraphicsCapabilities {
  if (typeof document === 'undefined') {
    return {
      webgl: false,
      webgl2: false,
      softwareRenderer: true,
      rendererName: 'headless',
      maxTextureSize: 4096,
      maxSamples: 0,
      hardwareConcurrency: 4,
      devicePixelRatio: 1,
      isMobile: false,
      prefersReducedMotion: false,
    };
  }
  const canvas = document.createElement('canvas');
  const gl2 = canvas.getContext('webgl2');
  const gl1 = gl2 ? null : canvas.getContext('webgl');
  const gl = gl2 ?? gl1;
  let rendererName = 'unknown';
  let maxTextureSize = 4096;
  let maxSamples = 0;

  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    rendererName = String(gl.getParameter(param) ?? 'unknown');
    maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) ?? 4096);
    if (gl2) {
      maxSamples = Number(gl2.getParameter(gl2.MAX_SAMPLES) ?? 0);
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  return {
    webgl: Boolean(gl),
    webgl2: Boolean(gl2),
    softwareRenderer: !gl || isSoftwareGraphicsRenderer(rendererName),
    rendererName,
    maxTextureSize,
    maxSamples,
    deviceMemoryGiB: nav.deviceMemory,
    hardwareConcurrency: navigator.hardwareConcurrency || 4,
    devicePixelRatio: window.devicePixelRatio || 1,
    isMobile,
    prefersReducedMotion: Boolean(prefersReducedMotion),
  };
}

export function classifyGraphicsTier(capabilities: GraphicsCapabilities): GraphicsTier {
  if (!capabilities.webgl || capabilities.softwareRenderer || !capabilities.webgl2) {
    return 'compatibility';
  }
  const memoryKnown =
    typeof capabilities.deviceMemoryGiB === 'number' && capabilities.deviceMemoryGiB > 0;
  const enoughMemoryForEnhanced = !memoryKnown || capabilities.deviceMemoryGiB! >= 6;
  const enoughCoresForEnhanced = capabilities.hardwareConcurrency >= 6;
  const enoughTextureCapacity = capabilities.maxTextureSize >= 8192;
  if (enoughMemoryForEnhanced && enoughCoresForEnhanced && enoughTextureCapacity && !capabilities.isMobile) {
    return 'enhanced';
  }
  const enoughMemoryForBalanced = !memoryKnown || capabilities.deviceMemoryGiB! >= 2;
  if (enoughMemoryForBalanced && capabilities.hardwareConcurrency >= 2 && capabilities.maxTextureSize >= 2048) {
    return 'balanced';
  }
  return 'compatibility';
}

function profileForTier(
  requestedMode: CngMode,
  tier: GraphicsTier,
  fallbackReason: string | null,
  aaa?: Partial<AaaGraphicsSettings>,
): GraphicsProfile {
  const artStyle: ArtStylePreset = aaa?.artStyle ?? 'realismo-cinematografico';
  const exposure = aaa?.exposure ?? 1.12;
  const dayNightCycleEnabled = aaa?.enableDayNightCycle ?? true;
  const qualityReq = aaa?.quality;

  if (tier === 'enhanced') {
    const isUltra = qualityReq === 'ultra' || (qualityReq !== 'alto' && requestedMode === 'enhanced');
    return {
      requestedMode,
      activeTier: tier,
      qualityPresetLabel: isUltra ? 'ULTRA' : 'ALTO',
      fallbackReason,
      pixelRatioCap: isUltra ? 2 : 1.75,
      renderScale: 1,
      antialias: true,
      shadows: true,
      shadowMapSize: isUltra ? 2048 : 1024,
      atmosphericEffects: 'full',
      foliageDensity: isUltra ? 1.15 : 1.0,
      instancedFoliageMultiplier: isUltra ? 1.35 : 1.0,
      drawDistanceMeters: isUltra ? 180 : 150,
      postProcessing: true,
      bloomEnabled: aaa?.enableBloom ?? true,
      bloomStrength: isUltra ? 0.34 : 0.25,
      dofEnabled: isUltra ? (aaa?.enableDof ?? true) : false,
      motionBlurEnabled: isUltra ? (aaa?.enableMotionBlur ?? false) : false,
      dayNightCycleEnabled,
      artStyle,
      exposure,
    };
  }
  if (tier === 'balanced') {
    return {
      requestedMode,
      activeTier: tier,
      qualityPresetLabel: 'MÉDIO',
      fallbackReason,
      pixelRatioCap: 1.5,
      renderScale: 1,
      antialias: true,
      shadows: true,
      shadowMapSize: 1024,
      atmosphericEffects: 'full',
      foliageDensity: 0.85,
      instancedFoliageMultiplier: 0.72,
      drawDistanceMeters: 136,
      postProcessing: Boolean(aaa?.enableBloom),
      bloomEnabled: Boolean(aaa?.enableBloom),
      bloomStrength: 0.22,
      dofEnabled: false,
      motionBlurEnabled: false,
      dayNightCycleEnabled,
      artStyle,
      exposure,
    };
  }
  return {
    requestedMode,
    activeTier: 'compatibility',
    qualityPresetLabel: 'BAIXO',
    fallbackReason,
    pixelRatioCap: 1.15,
    renderScale: 0.9,
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    atmosphericEffects: 'reduced',
    foliageDensity: 0.55,
    instancedFoliageMultiplier: 0.4,
    drawDistanceMeters: 108,
    postProcessing: false,
    bloomEnabled: false,
    bloomStrength: 0,
    dofEnabled: false,
    motionBlurEnabled: false,
    dayNightCycleEnabled,
    artStyle,
    exposure,
  };
}

export function qualityPresetToCngMode(preset: GraphicsQualityPreset): CngMode {
  if (preset === 'ultra' || preset === 'alto') return 'enhanced';
  if (preset === 'medio') return 'balanced';
  if (preset === 'baixo') return 'compatibility';
  return 'auto';
}

export function resolveGraphicsProfile(
  mode: CngMode,
  capabilities: GraphicsCapabilities,
  aaaSettings?: Partial<AaaGraphicsSettings>,
): GraphicsProfile {
  const detectedTier = classifyGraphicsTier(capabilities);
  if (mode === 'compatibility') return profileForTier(mode, 'compatibility', null, aaaSettings);
  if (mode === 'auto') return profileForTier(mode, detectedTier, null, aaaSettings);
  if (mode === 'enhanced') {
    if (detectedTier !== 'enhanced') {
      return profileForTier(
        mode,
        detectedTier,
        'Hardware atual limitado pelo piso de segurança CNG; perfil ajustado automaticamente.',
        aaaSettings,
      );
    }
    return profileForTier(mode, 'enhanced', null, aaaSettings);
  }
  // balanced
  if (detectedTier === 'compatibility') {
    return profileForTier(
      mode,
      'compatibility',
      'WebGL por software ou móvel restrito; mantido em Baixo/Compatibilidade para fluidez.',
      aaaSettings,
    );
  }
  return profileForTier(mode, 'balanced', null, aaaSettings);
}

export function resolveAaaGraphicsProfile(
  aaaSettings: AaaGraphicsSettings,
  capabilities: GraphicsCapabilities,
): GraphicsProfile {
  const mode = qualityPresetToCngMode(aaaSettings.quality);
  return resolveGraphicsProfile(mode, capabilities, aaaSettings);
}

export function stepDownQualityPreset(current: GraphicsQualityPreset): GraphicsQualityPreset {
  if (current === 'ultra' || current === 'auto') return 'alto';
  if (current === 'alto') return 'medio';
  if (current === 'medio') return 'baixo';
  return 'baixo';
}
