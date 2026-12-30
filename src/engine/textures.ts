import * as THREE from 'three';
import type { MaterialTextureType } from '../types/blueprint';

export interface ProceduralTextureSet {
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  colorVariationMap?: THREE.CanvasTexture;
}

const textureCache = new Map<string, ProceduralTextureSet>();

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeat: number,
  isColor: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

export function getProceduralTextures(
  type: MaterialTextureType,
  scale = 1,
  maxAnisotropy = 4
): ProceduralTextureSet {
  if (type === 'solid' || type === 'glass') {
    return {};
  }

  const key = `${type}_${scale.toFixed(2)}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [bumpCanvas, bCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);
  const [colorCanvas, cCtx] = makeCanvas(size);
  let hasColorVar = false;
  const rand = mulberry32(type.split('').reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7));

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);
  cCtx.fillStyle = '#ffffff';
  cCtx.fillRect(0, 0, size, size);

  if (type === 'brushed_metal') {
    for (let y = 0; y < size; y++) {
      const lum = Math.floor(110 + (rand() - 0.5) * 46);
      bCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
      bCtx.fillRect(0, y, size, 1);
      const rLum = Math.floor(185 + (rand() - 0.5) * 55);
      rCtx.fillStyle = `rgb(${rLum},${rLum},${rLum})`;
      rCtx.fillRect(0, y, size, 1);
    }
    // Fine micro-streaks
    for (let i = 0; i < 650; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 24 + rand() * 90;
      const v = Math.floor(95 + rand() * 85);
      bCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
      bCtx.fillRect(x, y, w, 1);
    }
  } else if (type === 'knurled_metal') {
    const cell = 16;
    bCtx.fillStyle = '#2c2c2c';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#e0e0e0';
    rCtx.fillRect(0, 0, size, size);
    for (let y = -cell; y < size + cell; y += cell) {
      for (let x = -cell; x < size + cell; x += cell) {
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        const grad = bCtx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.55);
        grad.addColorStop(0, '#f8f8f8');
        grad.addColorStop(0.65, '#8a8a8a');
        grad.addColorStop(1, '#1a1a1a');
        bCtx.fillStyle = grad;
        bCtx.beginPath();
        bCtx.moveTo(cx, y);
        bCtx.lineTo(x + cell, cy);
        bCtx.lineTo(cx, y + cell);
        bCtx.lineTo(x, cy);
        bCtx.closePath();
        bCtx.fill();

        const rGrad = rCtx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.5);
        rGrad.addColorStop(0, '#858585');
        rGrad.addColorStop(1, '#ececec');
        rCtx.fillStyle = rGrad;
        rCtx.fillRect(x, y, cell, cell);
      }
    }
  } else if (type === 'wood_grain') {
    hasColorVar = true;
    const imgB = bCtx.createImageData(size, size);
    const imgR = rCtx.createImageData(size, size);
    const imgC = cCtx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const ny = y / size;
        const warp =
          Math.sin(nx * Math.PI * 2 + Math.sin(ny * Math.PI * 4) * 0.45) * 0.5 +
          Math.sin(nx * Math.PI * 10 + ny * Math.PI * 2) * 0.18;
        const ring = (Math.sin((ny * 14 + warp * 2.1) * Math.PI) + 1) * 0.5;
        const pore = rand() < 0.08 ? -0.18 : 0;
        const fine = (Math.sin(ny * 90 + warp * 12) * 0.5 + 0.5) * 0.12;
        const val = Math.max(0, Math.min(1, ring * 0.65 + fine + 0.2 + pore));
        const idx = (y * size + x) * 4;
        const bv = Math.floor(85 + val * 110);
        imgB.data[idx] = bv;
        imgB.data[idx + 1] = bv;
        imgB.data[idx + 2] = bv;
        imgB.data[idx + 3] = 255;

        const rv = Math.floor(165 + (1 - val) * 75);
        imgR.data[idx] = rv;
        imgR.data[idx + 1] = rv;
        imgR.data[idx + 2] = rv;
        imgR.data[idx + 3] = 255;

        // Subtle warm/dark wood tone multiplier
        const cv = Math.floor(188 + val * 64);
        imgC.data[idx] = cv;
        imgC.data[idx + 1] = Math.floor(cv * 0.94);
        imgC.data[idx + 2] = Math.floor(cv * 0.88);
        imgC.data[idx + 3] = 255;
      }
    }
    bCtx.putImageData(imgB, 0, 0);
    rCtx.putImageData(imgR, 0, 0);
    cCtx.putImageData(imgC, 0, 0);
  } else if (type === 'leather') {
    hasColorVar = true;
    bCtx.fillStyle = '#383838';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#e0e0e0';
    rCtx.fillRect(0, 0, size, size);
    cCtx.fillStyle = '#ececec';
    cCtx.fillRect(0, 0, size, size);
    // Voronoi-like organic pebbled grain
    const count = 240;
    for (let i = 0; i < count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 4 + rand() * 5.5;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const px = x + ox;
          const py = y + oy;
          if (px < -r || px > size + r || py < -r || py > size + r) continue;
          const grad = bCtx.createRadialGradient(px - r * 0.2, py - r * 0.2, 0.5, px, py, r);
          grad.addColorStop(0, '#ededed');
          grad.addColorStop(0.7, '#9e9e9e');
          grad.addColorStop(1, 'rgba(30,30,30,0)');
          bCtx.fillStyle = grad;
          bCtx.beginPath();
          bCtx.arc(px, py, r, 0, Math.PI * 2);
          bCtx.fill();

          const rg = rCtx.createRadialGradient(px, py, 0.5, px, py, r);
          rg.addColorStop(0, 'rgba(170,170,170,0.85)');
          rg.addColorStop(1, 'rgba(240,240,240,0)');
          rCtx.fillStyle = rg;
          rCtx.beginPath();
          rCtx.arc(px, py, r, 0, Math.PI * 2);
          rCtx.fill();

          const cg = cCtx.createRadialGradient(px, py, 0.5, px, py, r);
          const shade = Math.floor(225 + rand() * 28);
          cg.addColorStop(0, `rgb(${shade},${shade},${shade})`);
          cg.addColorStop(1, 'rgba(180,180,180,0)');
          cCtx.fillStyle = cg;
          cCtx.beginPath();
          cCtx.arc(px, py, r, 0, Math.PI * 2);
          cCtx.fill();
        }
      }
    }
  } else if (type === 'fabric') {
    hasColorVar = true;
    bCtx.fillStyle = '#555555';
    bCtx.fillRect(0, 0, size, size);
    const step = 4;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const warp = ((x / step) + (y / step)) % 2 === 0;
        const v = warp ? Math.floor(175 + rand() * 35) : Math.floor(95 + rand() * 35);
        bCtx.fillStyle = `rgb(${v},${v},${v})`;
        if (warp) {
          bCtx.fillRect(x, y, step - 1, step);
        } else {
          bCtx.fillRect(x, y, step, step - 1);
        }
        const cv = warp ? 245 : 210;
        cCtx.fillStyle = `rgb(${cv},${cv},${cv})`;
        cCtx.fillRect(x, y, step, step);
        const rv = warp ? 225 : 245;
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x, y, step, step);
      }
    }
  } else if (type === 'carbon') {
    hasColorVar = true;
    const step = 8;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const phase = ((x / step) + (y / step)) % 2;
        const g = bCtx.createLinearGradient(x, y, x + step, y + step);
        if (phase === 0) {
          g.addColorStop(0, '#444444');
          g.addColorStop(0.5, '#d8d8d8');
          g.addColorStop(1, '#444444');
        } else {
          g.addColorStop(0, '#222222');
          g.addColorStop(0.5, '#999999');
          g.addColorStop(1, '#222222');
        }
        bCtx.fillStyle = g;
        bCtx.fillRect(x, y, step, step);
        const cv = phase === 0 ? 255 : 175;
        cCtx.fillStyle = `rgb(${cv},${cv},${cv})`;
        cCtx.fillRect(x, y, step, step);
        const rv = phase === 0 ? 110 : 185;
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x, y, step, step);
      }
    }
  } else if (type === 'stone' || type === 'ceramic' || type === 'matte_plastic') {
    const variance = type === 'stone' ? 58 : type === 'matte_plastic' ? 24 : 10;
    const imgB = bCtx.createImageData(size, size);
    const imgR = rCtx.createImageData(size, size);
    for (let i = 0; i < imgB.data.length; i += 4) {
      const n = (rand() - 0.5) * variance;
      const bv = Math.max(0, Math.min(255, Math.floor(128 + n)));
      imgB.data[i] = bv;
      imgB.data[i + 1] = bv;
      imgB.data[i + 2] = bv;
      imgB.data[i + 3] = 255;

      const rv = Math.max(0, Math.min(255, Math.floor(205 + n * 0.7)));
      imgR.data[i] = rv;
      imgR.data[i + 1] = rv;
      imgR.data[i + 2] = rv;
      imgR.data[i + 3] = 255;
    }
    bCtx.putImageData(imgB, 0, 0);
    rCtx.putImageData(imgR, 0, 0);
    if (type === 'stone') {
      hasColorVar = true;
      cCtx.fillStyle = '#efefef';
      cCtx.fillRect(0, 0, size, size);
      for (let i = 0; i < 400; i++) {
        const shade = Math.floor(180 + rand() * 75);
        cCtx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
        cCtx.beginPath();
        cCtx.arc(rand() * size, rand() * size, 1 + rand() * 5, 0, Math.PI * 2);
        cCtx.fill();
      }
    }
  }

  const repeat = Math.max(0.25, scale);
  const set: ProceduralTextureSet = {
    bumpMap: configureTexture(bumpCanvas, repeat, false, maxAnisotropy),
    roughnessMap: configureTexture(roughCanvas, repeat, false, maxAnisotropy),
    colorVariationMap: hasColorVar ? configureTexture(colorCanvas, repeat, true, maxAnisotropy) : undefined,
  };

  textureCache.set(key, set);
  return set;
}
