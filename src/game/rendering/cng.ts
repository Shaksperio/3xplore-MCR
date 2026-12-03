/**
 * Cowila Neural Graphics (CNG) alinhado à T-226 (`src/game/rendering/cng.ts`).
 * Garante compatibilidade progressiva em hardware modesto/móvel e software WebGL
 * sem remover nenhum sistema ou lógica de jogo.
 */

export type CngMode = 'auto' | 'enhanced' | 'balanced' | 'compatibility';
export type GraphicsTier = 'enhanced' | 'balanced' | 'compatibility';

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
  fallbackReason: string | null;
  pixelRatioCap: number;
  renderScale: number;
  antialias: boolean;
  shadows: boolean;
  atmosphericEffects: 'full' | 'reduced' | 'minimal';
  foliageDensity: number;
  postProcessing: boolean;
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
): GraphicsProfile {
  if (tier === 'enhanced') {
    return {
      requestedMode,
      activeTier: tier,
      fallbackReason,
      pixelRatioCap: 2,
      renderScale: 1,
      antialias: true,
      shadows: true,
      atmosphericEffects: 'full',
      foliageDensity: 1,
      postProcessing: true,
    };
  }
  if (tier === 'balanced') {
    return {
      requestedMode,
      activeTier: tier,
      fallbackReason,
      pixelRatioCap: 1.75,
      renderScale: 1,
      antialias: true,
      shadows: true,
      atmosphericEffects: 'full',
      foliageDensity: 0.9,
      postProcessing: false,
    };
  }
  return {
    requestedMode,
    activeTier: 'compatibility',
    fallbackReason,
    pixelRatioCap: 1.25,
    renderScale: 0.95,
    antialias: false,
    shadows: false,
    atmosphericEffects: 'reduced',
    foliageDensity: 0.65,
    postProcessing: false,
  };
}

export function resolveGraphicsProfile(
  mode: CngMode,
  capabilities: GraphicsCapabilities,
): GraphicsProfile {
  const detectedTier = classifyGraphicsTier(capabilities);
  if (mode === 'compatibility') return profileForTier(mode, 'compatibility', null);
  if (mode === 'auto') return profileForTier(mode, detectedTier, null);
  if (mode === 'enhanced') {
    if (detectedTier !== 'enhanced') {
      return profileForTier(
        mode,
        detectedTier,
        'Hardware atual limitado pelo piso de segurança CNG; perfil ajustado automaticamente.',
      );
    }
    return profileForTier(mode, 'enhanced', null);
  }
  // balanced
  if (detectedTier === 'compatibility') {
    return profileForTier(
      mode,
      'compatibility',
      'WebGL por software ou móvel restrito; mantido em Compatibilidade para fluidez.',
    );
  }
  return profileForTier(mode, 'balanced', null);
}
