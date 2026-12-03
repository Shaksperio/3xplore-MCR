import * as THREE from 'three';
import type { BiomeArchetype } from '../expansion/contracts';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return [canvas, ctx];
}

function colorToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export interface ProceduralTerrainTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Gera mapas procedurais de albedo + relevo (CanvasTexture) sem arquivos externos
 * para que o solo planetário tenha microdetalhes, crateras, fissuras ou hexágonos urbanos.
 */
export function createBiomeTerrainTextures(
  biome: BiomeArchetype,
  groundHex: number,
  accentHex: number,
  crystalHex: number,
  seed: number,
): ProceduralTerrainTextures | null {
  const albedoPair = makeCanvas(256);
  const bumpPair = makeCanvas(256);
  if (!albedoPair || !bumpPair) return null;

  const [aCanvas, aCtx] = albedoPair;
  const [bCanvas, bCtx] = bumpPair;

  const [gr, gg, gb] = colorToRgb(groundHex);
  const [ar, ag, ab] = colorToRgb(accentHex);
  const [cr, cg, cb] = colorToRgb(crystalHex);

  aCtx.fillStyle = `rgb(${gr}, ${gg}, ${gb})`;
  aCtx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = 'rgb(128, 128, 128)';
  bCtx.fillRect(0, 0, 256, 256);

  // Pseudo-RNG local determinístico
  let s = (seed ^ 0x9e3779b9) >>> 0;
  const rnd = () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  if (biome === 'quarantine-metropolis') {
    // Placas urbanas sutis
    aCtx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, 0.45)`;
    aCtx.lineWidth = 2;
    bCtx.strokeStyle = 'rgb(80, 80, 80)';
    bCtx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      aCtx.beginPath();
      aCtx.moveTo(i, 0);
      aCtx.lineTo(i, 256);
      aCtx.stroke();
      aCtx.beginPath();
      aCtx.moveTo(0, i);
      aCtx.lineTo(256, i);
      aCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(i, 0);
      bCtx.lineTo(i, 256);
      bCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, i);
      bCtx.lineTo(256, i);
      bCtx.stroke();
    }
  } else {
    // Camadas de solo e grãos orgânicos/minerais
    for (let i = 0; i < 420; i++) {
      const x = rnd() * 256;
      const y = rnd() * 256;
      const rad = 2 + rnd() * 14;
      const mix = rnd();
      const r = clampByte(gr * (1 - mix * 0.65) + ar * (mix * 0.65));
      const g = clampByte(gg * (1 - mix * 0.65) + ag * (mix * 0.65));
      const b = clampByte(gb * (1 - mix * 0.65) + ab * (mix * 0.65));
      aCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.14 + rnd() * 0.22})`;
      aCtx.beginPath();
      aCtx.arc(x, y, rad, 0, Math.PI * 2);
      aCtx.fill();

      const h = clampByte(110 + (rnd() - 0.45) * 90);
      bCtx.fillStyle = `rgba(${h}, ${h}, ${h}, 0.28)`;
      bCtx.beginPath();
      bCtx.arc(x, y, rad * 0.85, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Fissuras e veios cristalinos / vulcânicos
    const veinCount = biome === 'obsidian-forge' || biome === 'crystal-archipelago' ? 22 : 12;
    for (let i = 0; i < veinCount; i++) {
      const x0 = rnd() * 256;
      const y0 = rnd() * 256;
      const len = 18 + rnd() * 44;
      const ang = rnd() * Math.PI * 2;
      const x1 = x0 + Math.cos(ang) * len;
      const y1 = y0 + Math.sin(ang) * len;

      aCtx.strokeStyle =
        biome === 'obsidian-forge'
          ? `rgba(${cr}, ${cg}, ${cb}, 0.48)`
          : `rgba(${ar}, ${ag}, ${ab}, 0.36)`;
      aCtx.lineWidth = 1.5 + rnd() * 1.5;
      aCtx.beginPath();
      aCtx.moveTo(x0, y0);
      aCtx.lineTo(x1, y1);
      aCtx.stroke();

      bCtx.strokeStyle = 'rgb(64, 64, 64)';
      bCtx.lineWidth = 2;
      bCtx.beginPath();
      bCtx.moveTo(x0, y0);
      bCtx.lineTo(x1, y1);
      bCtx.stroke();
    }

    // Micro-crateras
    for (let i = 0; i < 18; i++) {
      const cx = rnd() * 256;
      const cy = rnd() * 256;
      const r = 6 + rnd() * 15;
      aCtx.strokeStyle = `rgba(${clampByte(ar + 22)}, ${clampByte(ag + 22)}, ${clampByte(ab + 22)}, 0.28)`;
      aCtx.lineWidth = 2;
      aCtx.beginPath();
      aCtx.arc(cx, cy, r, 0, Math.PI * 2);
      aCtx.stroke();

      bCtx.strokeStyle = 'rgb(185, 185, 185)';
      bCtx.lineWidth = 2.5;
      bCtx.beginPath();
      bCtx.arc(cx, cy, r, 0, Math.PI * 2);
      bCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(18, 18);
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(18, 18);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

/**
 * Textura de painéis metálicos aeroespaciais para a nave e módulos Cowila.
 */
export function createSciFiPanelTexture(baseHex = 0xcbd5e1, stripeHex = 0x38bdf8): THREE.CanvasTexture | null {
  const pair = makeCanvas(256);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  const [r, g, b] = colorToRgb(baseHex);
  const [sr, sg, sb] = colorToRgb(stripeHex);

  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.fillRect(0, 0, 256, 256);

  // Linhas de chapas metálicas
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.strokeRect(i + 2, 2, 60, 124);
    ctx.strokeRect(i + 2, 130, 60, 124);
  }

  // Faixa de sinalização Cowila
  ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, 0.65)`;
  ctx.fillRect(0, 118, 256, 12);

  // Rebites discretos
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let x = 10; x < 256; x += 64) {
    for (let y = 10; y < 256; y += 64) {
      ctx.fillRect(x, y, 3, 3);
      ctx.fillRect(x + 44, y, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Textura de cáustica animável para oceanos cristalinos.
 */
export function createWaterCausticsTexture(waterHex: number): THREE.CanvasTexture | null {
  const pair = makeCanvas(256);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  const [r, g, b] = colorToRgb(waterHex);
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 28; i++) {
    const cx = ((i * 73) % 256);
    const cy = ((i * 137) % 256);
    const rad = 16 + (i % 5) * 9;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

/**
 * Textura de vórtice para o horizonte de eventos do Portal de Glifos.
 */
export function createPortalVortexTexture(accentHex = 0x22d3ee): THREE.CanvasTexture | null {
  const pair = makeCanvas(256);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  const [ar, ag, ab] = colorToRgb(accentHex);

  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  grad.addColorStop(0.35, `rgba(${ar}, ${ag}, ${ab}, 0.85)`);
  grad.addColorStop(0.75, 'rgba(14, 116, 144, 0.55)');
  grad.addColorStop(1, 'rgba(8, 47, 73, 0.05)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
  ctx.lineWidth = 2;
  for (let arm = 0; arm < 6; arm++) {
    ctx.beginPath();
    const baseAngle = (arm / 6) * Math.PI * 2;
    for (let t = 0; t <= 40; t++) {
      const ratio = t / 40;
      const radius = ratio * 118;
      const angle = baseAngle + ratio * 3.4;
      const x = 128 + Math.cos(angle) * radius;
      const y = 128 + Math.sin(angle) * radius;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sprite circular suave para estrelas, núcleos de quasares e partículas espaciais (sem quadrados).
 */
export function createStarGlowTexture(): THREE.CanvasTexture | null {
  const pair = makeCanvas(128);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  const grad = ctx.createRadialGradient(64, 64, 1, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.5, 'rgba(186, 230, 253, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Textura orgânica translúcida para nebulosas de emissão multicoloridas.
 */
export function createNebulaCloudTexture(hex = 0x8b5cf6): THREE.CanvasTexture | null {
  const pair = makeCanvas(256);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  const [r, g, b] = colorToRgb(hex);

  const lobes = [
    { x: 128, y: 128, rad: 112, a: 0.45 },
    { x: 92, y: 108, rad: 82, a: 0.32 },
    { x: 162, y: 142, rad: 88, a: 0.3 },
    { x: 118, y: 158, rad: 74, a: 0.25 },
  ];
  for (const l of lobes) {
    const grad = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, l.rad);
    grad.addColorStop(0, `rgba(${clampByte(r + 50)}, ${clampByte(g + 50)}, ${clampByte(b + 50)}, ${l.a})`);
    grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${l.a * 0.55})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Disco de acreção gravitacional em espiral para o Buraco Negro Supermassivo.
 */
export function createAccretionDiskTexture(): THREE.CanvasTexture | null {
  const pair = makeCanvas(256);
  if (!pair) return null;
  const [canvas, ctx] = pair;

  const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 126);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.0)');
  grad.addColorStop(0.24, 'rgba(255, 255, 255, 0.98)');
  grad.addColorStop(0.38, 'rgba(253, 224, 71, 0.92)');
  grad.addColorStop(0.58, 'rgba(249, 115, 22, 0.72)');
  grad.addColorStop(0.8, 'rgba(56, 189, 248, 0.36)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255, 248, 220, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const start = (i / 10) * Math.PI * 2;
    ctx.beginPath();
    for (let t = 0; t <= 36; t++) {
      const f = t / 36;
      const rad = 32 + f * 88;
      const ang = start + f * 3.8;
      const px = 128 + Math.cos(ang) * rad;
      const py = 128 + Math.sin(ang) * rad;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Textura atmosférica e continental procedural para planetas vistos em órbita ou mapa galáctico.
 */
export function createPlanetOrbTexture(
  baseHex: number,
  accentHex: number,
  seed: number,
): THREE.CanvasTexture | null {
  const pair = makeCanvas(256);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  const [br, bg, bb] = colorToRgb(baseHex);
  const [ar, ag, ab] = colorToRgb(accentHex);

  ctx.fillStyle = `rgb(${br}, ${bg}, ${bb})`;
  ctx.fillRect(0, 0, 256, 256);

  let s = (seed ^ 0x45d9f3b) >>> 0;
  const rnd = () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Faixas atmosféricas / continentes
  for (let i = 0; i < 24; i++) {
    const y = rnd() * 256;
    const h = 6 + rnd() * 26;
    ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${0.18 + rnd() * 0.35})`;
    ctx.fillRect(0, y, 256, h);
  }
  for (let i = 0; i < 18; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const rad = 10 + rnd() * 28;
    ctx.fillStyle = `rgba(${clampByte(ar + 30)}, ${clampByte(ag + 30)}, ${clampByte(ab + 30)}, 0.32)`;
    ctx.beginPath();
    ctx.ellipse(x, y, rad * 1.4, rad * 0.75, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}
