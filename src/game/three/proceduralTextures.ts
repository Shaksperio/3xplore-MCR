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
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export interface ProceduralRockPbrTextures {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

function hash2D(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileableValueNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wrap = (n: number) => ((n % period) + period) % period;
  const n00 = hash2D(wrap(x0), wrap(y0), seed);
  const n10 = hash2D(wrap(x0 + 1), wrap(y0), seed);
  const n01 = hash2D(wrap(x0), wrap(y0 + 1), seed);
  const n11 = hash2D(wrap(x0 + 1), wrap(y0 + 1), seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function buildSobelNormalCanvas(heightField: Float32Array, size: number, strength: number): HTMLCanvasElement | null {
  const pair = makeCanvas(size);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const idx = (x: number, y: number) => (((y + size) % size) * size) + ((x + size) % size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = heightField[idx(x - 1, y - 1)];
      const t = heightField[idx(x, y - 1)];
      const tr = heightField[idx(x + 1, y - 1)];
      const l = heightField[idx(x - 1, y)];
      const r = heightField[idx(x + 1, y)];
      const bl = heightField[idx(x - 1, y + 1)];
      const b = heightField[idx(x, y + 1)];
      const br = heightField[idx(x + 1, y + 1)];

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const outIdx = (y * size + x) * 4;
      data[outIdx] = clampByte((nx * 0.5 + 0.5) * 255);
      data[outIdx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      data[outIdx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      data[outIdx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Gera mapas procedurais PBR completos (albedo, Sobel normalMap, roughnessMap, aoMap e bumpMap)
 * em 512x512 sem arquivos externos para solo planetário detalhado em nível AAA.
 */
export function createBiomeTerrainTextures(
  biome: BiomeArchetype,
  groundHex: number,
  accentHex: number,
  crystalHex: number,
  seed: number,
): ProceduralTerrainTextures | null {
  const size = 512;
  const albedoPair = makeCanvas(size);
  const bumpPair = makeCanvas(size);
  const roughPair = makeCanvas(size);
  const aoPair = makeCanvas(size);
  if (!albedoPair || !bumpPair || !roughPair || !aoPair) return null;

  const [aCanvas, aCtx] = albedoPair;
  const [bCanvas, bCtx] = bumpPair;
  const [rCanvas, rCtx] = roughPair;
  const [oCanvas, oCtx] = aoPair;

  const [gr, gg, gb] = colorToRgb(groundHex);
  const [ar, ag, ab] = colorToRgb(accentHex);
  const [cr, cg, cb] = colorToRgb(crystalHex);

  const heightField = new Float32Array(size * size);
  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const oImg = oCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const o1 = tileableValueNoise(u, v, 6, seed);
      const o2 = tileableValueNoise(u, v, 14, seed + 17);
      const o3 = tileableValueNoise(u, v, 34, seed + 53);
      const o4 = tileableValueNoise(u, v, 72, seed + 109);
      let h = o1 * 0.48 + o2 * 0.27 + o3 * 0.16 + o4 * 0.09;

      if (biome === 'obsidian-forge') {
        const ridge = 1 - Math.abs(o2 * 2 - 1);
        h = h * 0.65 + ridge * 0.35;
      } else if (biome === 'crystal-archipelago') {
        const ripple = Math.sin((u * 12 + o1 * 1.6) * Math.PI * 2) * 0.5 + 0.5;
        h = h * 0.72 + ripple * 0.28;
      }

      heightField[y * size + x] = h;
      const mix = Math.min(1, Math.max(0, (h - 0.28) * 1.45));
      const grain = (o4 - 0.5) * 24;

      const idx = (y * size + x) * 4;
      aImg.data[idx] = clampByte(gr * (1 - mix * 0.65) + ar * (mix * 0.65) + grain);
      aImg.data[idx + 1] = clampByte(gg * (1 - mix * 0.65) + ag * (mix * 0.65) + grain);
      aImg.data[idx + 2] = clampByte(gb * (1 - mix * 0.65) + ab * (mix * 0.65) + grain);
      aImg.data[idx + 3] = 255;

      const bVal = clampByte(h * 255);
      bImg.data[idx] = bVal;
      bImg.data[idx + 1] = bVal;
      bImg.data[idx + 2] = bVal;
      bImg.data[idx + 3] = 255;

      const roughBase =
        biome === 'crystal-archipelago'
          ? 145 - h * 58
          : biome === 'obsidian-forge'
            ? 195 - h * 65
            : 215 - h * 48;
      const rVal = clampByte(roughBase + (o3 - 0.5) * 32);
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;

      const aoVal = clampByte(130 + h * 125);
      oImg.data[idx] = aoVal;
      oImg.data[idx + 1] = aoVal;
      oImg.data[idx + 2] = aoVal;
      oImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  oCtx.putImageData(oImg, 0, 0);

  let s = (seed ^ 0x9e3779b9) >>> 0;
  const rnd = () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  if (biome === 'quarantine-metropolis') {
    aCtx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, 0.42)`;
    aCtx.lineWidth = 3;
    bCtx.strokeStyle = 'rgb(74, 74, 74)';
    bCtx.lineWidth = 3;
    rCtx.strokeStyle = 'rgb(110, 110, 110)';
    rCtx.lineWidth = 3;
    oCtx.strokeStyle = 'rgb(105, 105, 105)';
    oCtx.lineWidth = 4;
    for (let i = 0; i <= size; i += 64) {
      for (const c of [aCtx, bCtx, rCtx, oCtx]) {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i, size);
        c.stroke();
        c.beginPath();
        c.moveTo(0, i);
        c.lineTo(size, i);
        c.stroke();
      }
    }
  } else {
    const veinCount = biome === 'obsidian-forge' || biome === 'crystal-archipelago' ? 28 : 16;
    for (let i = 0; i < veinCount; i++) {
      const x0 = rnd() * size;
      const y0 = rnd() * size;
      const len = 28 + rnd() * 76;
      const ang = rnd() * Math.PI * 2;
      const x1 = x0 + Math.cos(ang) * len;
      const y1 = y0 + Math.sin(ang) * len;

      aCtx.strokeStyle =
        biome === 'obsidian-forge'
          ? `rgba(${cr}, ${cg}, ${cb}, 0.45)`
          : `rgba(${ar}, ${ag}, ${ab}, 0.34)`;
      aCtx.lineWidth = 2 + rnd() * 2;
      aCtx.beginPath();
      aCtx.moveTo(x0, y0);
      aCtx.lineTo(x1, y1);
      aCtx.stroke();

      bCtx.strokeStyle = 'rgb(52, 52, 52)';
      bCtx.lineWidth = 2.5;
      bCtx.beginPath();
      bCtx.moveTo(x0, y0);
      bCtx.lineTo(x1, y1);
      bCtx.stroke();

      rCtx.strokeStyle = biome === 'crystal-archipelago' ? 'rgb(84, 84, 84)' : 'rgb(235, 235, 235)';
      rCtx.lineWidth = 2.5;
      rCtx.beginPath();
      rCtx.moveTo(x0, y0);
      rCtx.lineTo(x1, y1);
      rCtx.stroke();

      oCtx.strokeStyle = 'rgb(96, 96, 96)';
      oCtx.lineWidth = 3.5;
      oCtx.beginPath();
      oCtx.moveTo(x0, y0);
      oCtx.lineTo(x1, y1);
      oCtx.stroke();
    }

    for (let i = 0; i < 24; i++) {
      const cx = rnd() * size;
      const cy = rnd() * size;
      const r = 10 + rnd() * 24;
      aCtx.strokeStyle = `rgba(${clampByte(ar + 24)}, ${clampByte(ag + 24)}, ${clampByte(ab + 24)}, 0.25)`;
      aCtx.lineWidth = 2.5;
      aCtx.beginPath();
      aCtx.arc(cx, cy, r, 0, Math.PI * 2);
      aCtx.stroke();

      bCtx.strokeStyle = 'rgb(198, 198, 198)';
      bCtx.lineWidth = 3;
      bCtx.beginPath();
      bCtx.arc(cx, cy, r, 0, Math.PI * 2);
      bCtx.stroke();

      oCtx.strokeStyle = 'rgb(112, 112, 112)';
      oCtx.lineWidth = 3.5;
      oCtx.beginPath();
      oCtx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
      oCtx.stroke();
    }
  }

  // Re-amostra bump final no heightField antes de gerar Sobel tangent-space normalMap
  const finalBump = bCtx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    heightField[i] = finalBump[i * 4] / 255;
  }
  const nCanvas = buildSobelNormalCanvas(heightField, size, 2.4);
  if (!nCanvas) return null;

  const configureMap = (canvas: HTMLCanvasElement, isSrgb: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isSrgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.anisotropy = 8;
    return tex;
  };

  return {
    map: configureMap(aCanvas, true),
    normalMap: configureMap(nCanvas, false),
    roughnessMap: configureMap(rCanvas, false),
    aoMap: configureMap(oCanvas, false),
    bumpMap: configureMap(bCanvas, false),
  };
}

/**
 * Gera mapas PBR estratificados 256x256 (albedo, normalMap, roughnessMap, aoMap)
 * para formações rochosas escarpadas, falésias e depósitos minerais alienígenas.
 */
export function createRockPbrTextures(
  groundHex: number,
  accentHex: number,
  seed: number,
): ProceduralRockPbrTextures | null {
  const size = 256;
  const aPair = makeCanvas(size);
  const rPair = makeCanvas(size);
  const oPair = makeCanvas(size);
  if (!aPair || !rPair || !oPair) return null;

  const [aCanvas, aCtx] = aPair;
  const [rCanvas, rCtx] = rPair;
  const [oCanvas, oCtx] = oPair;

  const [gr, gg, gb] = colorToRgb(groundHex);
  const [ar, ag, ab] = colorToRgb(accentHex);

  const heightField = new Float32Array(size * size);
  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const oImg = oCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const strata = Math.sin((v * 10 + tileableValueNoise(u, v, 5, seed) * 1.8) * Math.PI * 2) * 0.5 + 0.5;
      const crack = 1 - Math.abs(tileableValueNoise(u, v, 18, seed + 31) * 2 - 1);
      const fine = tileableValueNoise(u, v, 44, seed + 89);
      const h = strata * 0.45 + crack * 0.38 + fine * 0.17;
      heightField[y * size + x] = h;

      const mix = strata * 0.6 + fine * 0.4;
      const idx = (y * size + x) * 4;
      aImg.data[idx] = clampByte(gr * 0.55 * (1 - mix) + ar * 0.72 * mix + 32);
      aImg.data[idx + 1] = clampByte(gg * 0.55 * (1 - mix) + ag * 0.72 * mix + 34);
      aImg.data[idx + 2] = clampByte(gb * 0.55 * (1 - mix) + ab * 0.72 * mix + 38);
      aImg.data[idx + 3] = 255;

      const rVal = clampByte(228 - crack * 70 + (fine - 0.5) * 25);
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;

      const aoVal = clampByte(115 + h * 135);
      oImg.data[idx] = aoVal;
      oImg.data[idx + 1] = aoVal;
      oImg.data[idx + 2] = aoVal;
      oImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  oCtx.putImageData(oImg, 0, 0);

  const nCanvas = buildSobelNormalCanvas(heightField, size, 3.1);
  if (!nCanvas) return null;

  const prep = (c: HTMLCanvasElement, isSrgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    if (isSrgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = 4;
    return tex;
  };

  return {
    map: prep(aCanvas, true),
    normalMap: prep(nCanvas, false),
    roughnessMap: prep(rCanvas, false),
    aoMap: prep(oCanvas, false),
  };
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

export interface HumanPbrTextureSet {
  metalNormalMap: THREE.CanvasTexture;
  metalRoughnessMap: THREE.CanvasTexture;
  leatherNormalMap: THREE.CanvasTexture;
  leatherRoughnessMap: THREE.CanvasTexture;
  clothNormalMap: THREE.CanvasTexture;
  clothRoughnessMap: THREE.CanvasTexture;
  skinNormalMap: THREE.CanvasTexture;
  skinRoughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Gera mapas PBR procedurais para personagens humanos realistas (AAA):
 * - Armadura metálica escovada com desgaste e riscos finos
 * - Couro envelhecido com granulação natural e variação de rugosidade
 * - Tecido/manto trançado com micro-relevo têxtil
 * - Pele humana com micro-poros e rugosidade orgânica controlada
 * Retorna null em ambiente headless sem DOM (testes Node).
 */
export function createHumanPbrTextures(seed = 7719): HumanPbrTextureSet | null {
  const size = 256;
  const mRoughPair = makeCanvas(size);
  const lRoughPair = makeCanvas(size);
  const cRoughPair = makeCanvas(size);
  const sRoughPair = makeCanvas(size);
  if (!mRoughPair || !lRoughPair || !cRoughPair || !sRoughPair) return null;

  const [mRCanvas, mRCtx] = mRoughPair;
  const [lRCanvas, lRCtx] = lRoughPair;
  const [cRCanvas, cRCtx] = cRoughPair;
  const [sRCanvas, sRCtx] = sRoughPair;

  const mField = new Float32Array(size * size);
  const lField = new Float32Array(size * size);
  const cField = new Float32Array(size * size);
  const sField = new Float32Array(size * size);

  const mImg = mRCtx.createImageData(size, size);
  const lImg = lRCtx.createImageData(size, size);
  const cImg = cRCtx.createImageData(size, size);
  const sImg = sRCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx4 = (y * size + x) * 4;

      // 1. Metal escovado + micro-riscos
      const brushed = tileableValueNoise(u * 0.35, v * 3.5, 22, seed + 11);
      const pit = tileableValueNoise(u, v, 42, seed + 23);
      const mh = brushed * 0.65 + pit * 0.35;
      mField[y * size + x] = mh;
      const mr = clampByte(72 + mh * 92);
      mImg.data[idx4] = mr;
      mImg.data[idx4 + 1] = mr;
      mImg.data[idx4 + 2] = mr;
      mImg.data[idx4 + 3] = 255;

      // 2. Couro envelhecido com vincos
      const cell = tileableValueNoise(u, v, 16, seed + 41);
      const crease = 1 - Math.abs(tileableValueNoise(u, v, 28, seed + 59) * 2 - 1);
      const lh = cell * 0.58 + crease * 0.42;
      lField[y * size + x] = lh;
      const lr = clampByte(138 + lh * 95);
      lImg.data[idx4] = lr;
      lImg.data[idx4 + 1] = lr;
      lImg.data[idx4 + 2] = lr;
      lImg.data[idx4 + 3] = 255;

      // 3. Tecido/manto trançado
      const warp = Math.sin(u * Math.PI * 64) * 0.5 + 0.5;
      const weft = Math.sin(v * Math.PI * 64) * 0.5 + 0.5;
      const fuzz = tileableValueNoise(u, v, 36, seed + 83);
      const ch = warp * 0.35 + weft * 0.35 + fuzz * 0.3;
      cField[y * size + x] = ch;
      const cr = clampByte(188 + ch * 58);
      cImg.data[idx4] = cr;
      cImg.data[idx4 + 1] = cr;
      cImg.data[idx4 + 2] = cr;
      cImg.data[idx4 + 3] = 255;

      // 4. Pele humana (micro-poros sutis)
      const pore = tileableValueNoise(u, v, 64, seed + 107);
      const toneVar = tileableValueNoise(u, v, 14, seed + 131);
      const sh = pore * 0.65 + toneVar * 0.35;
      sField[y * size + x] = sh;
      const sr = clampByte(132 + sh * 46);
      sImg.data[idx4] = sr;
      sImg.data[idx4 + 1] = sr;
      sImg.data[idx4 + 2] = sr;
      sImg.data[idx4 + 3] = 255;
    }
  }

  mRCtx.putImageData(mImg, 0, 0);
  lRCtx.putImageData(lImg, 0, 0);
  cRCtx.putImageData(cImg, 0, 0);
  sRCtx.putImageData(sImg, 0, 0);

  const mNCanvas = buildSobelNormalCanvas(mField, size, 1.5);
  const lNCanvas = buildSobelNormalCanvas(lField, size, 2.0);
  const cNCanvas = buildSobelNormalCanvas(cField, size, 1.8);
  const sNCanvas = buildSobelNormalCanvas(sField, size, 0.75);
  if (!mNCanvas || !lNCanvas || !cNCanvas || !sNCanvas) return null;

  const prep = (c: HTMLCanvasElement, repeat = 2) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = 4;
    return tex;
  };

  const textures = {
    metalNormalMap: prep(mNCanvas, 2),
    metalRoughnessMap: prep(mRCanvas, 2),
    leatherNormalMap: prep(lNCanvas, 2),
    leatherRoughnessMap: prep(lRCanvas, 2),
    clothNormalMap: prep(cNCanvas, 3),
    clothRoughnessMap: prep(cRCanvas, 3),
    skinNormalMap: prep(sNCanvas, 3),
    skinRoughnessMap: prep(sRCanvas, 3),
  };

  return {
    ...textures,
    dispose: () => {
      textures.metalNormalMap.dispose();
      textures.metalRoughnessMap.dispose();
      textures.leatherNormalMap.dispose();
      textures.leatherRoughnessMap.dispose();
      textures.clothNormalMap.dispose();
      textures.clothRoughnessMap.dispose();
      textures.skinNormalMap.dispose();
      textures.skinRoughnessMap.dispose();
    },
  };
}

