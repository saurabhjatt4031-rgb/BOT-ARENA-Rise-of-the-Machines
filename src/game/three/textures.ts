import * as THREE from 'three';

export function createArenaFloorTexture(
  baseHex: string,
  accentHex: string,
  style: 'hex' | 'tile' | 'circuit' | 'metal' | 'marble' | 'sandstone',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (style === 'tile') {
    const step = 64;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const alt = ((x / step + y / step) % 2) === 0;
        ctx.fillStyle = alt ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
        ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      }
    }
  } else if (style === 'marble') {
    const step = 128;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const alt = ((x / step + y / step) % 2) === 0;
        ctx.fillStyle = alt ? 'rgba(255,255,255,0.22)' : 'rgba(180,165,145,0.18)';
        ctx.fillRect(x + 3, y + 3, step - 6, step - 6);
        ctx.strokeStyle = 'rgba(180, 120, 40, 0.32)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 12, y + 12, step - 24, step - 24);
      }
    }
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 160, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (style === 'sandstone') {
    const step = 64;
    for (let y = 0; y < size; y += step) {
      const offset = ((y / step) % 2) * (step / 2);
      for (let x = -step; x < size + step; x += step) {
        ctx.fillStyle = (Math.floor((x + y) / step) % 2 === 0)
          ? 'rgba(255,220,180,0.08)'
          : 'rgba(30,10,5,0.15)';
        ctx.fillRect(x + offset + 2, y + 2, step - 4, step - 4);
      }
    }
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.globalAlpha = 1;
  } else if (style === 'circuit' || style === 'metal') {
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(32, 0);
    ctx.lineTo(32, 160);
    ctx.lineTo(160, 288);
    ctx.lineTo(160, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(352, 0);
    ctx.lineTo(352, 224);
    ctx.lineTo(480, 352);
    ctx.lineTo(480, size);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    const step = 128;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, size - 16, size - 16);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSkyDomeTexture(
  topHex: string,
  horizonHex: string,
  stars = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, horizonHex);
  grad.addColorStop(1, topHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (stars) {
    for (let i = 0; i < 160; i++) {
      const x = (i * 97 + 31) % 512;
      const y = (i * 53 + 17) % 140;
      const r = (i % 3 === 0 ? 1.5 : 0.9);
      ctx.fillStyle = i % 7 === 0 ? 'rgba(186,230,253,0.9)' : 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    4,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createKeycapTexture(label: string, glowColor: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, size - 24, size - 24);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 96px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, size / 2, size / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createConcreteWallTexture(
  baseHex: string,
  trimHex: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle concrete noise & weathering speckles
  for (let i = 0; i < 420; i++) {
    const x = (i * 59 + 13) % size;
    const y = (i * 97 + 29) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x, y, 3, 3);
  }

  // Cinderblock / concrete panel seams
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.lineWidth = 2;
  for (let y = 0; y <= size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
    const rowOff = ((y / 64) % 2) * 64;
    for (let x = rowOff; x <= size; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 64);
      ctx.stroke();
    }
  }

  // Tactical warning stripe band near base
  ctx.fillStyle = trimHex;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(0, size - 22, size, 10);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContainerTexture(
  baseHex: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Corrugated steel vertical ribs
  for (let x = 0; x < size; x += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, 0, 5, size);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 6, 0, 4, size);
  }

  // Perimeter frame border + cargo stencil
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(26, 36, 48, 10);
  ctx.fillRect(26, 52, 32, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSandbagTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#a38961';
  ctx.fillRect(0, 0, size, size);

  // Woven burlap grid
  ctx.strokeStyle = 'rgba(72, 54, 30, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i < size; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Stacked bag seams
  ctx.strokeStyle = 'rgba(54, 40, 20, 0.55)';
  ctx.lineWidth = 4;
  for (let y = 0; y <= size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createAsphaltTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2b313c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 600; i++) {
    const x = (i * 83 + 7) % size;
    const y = (i * 47 + 19) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.16)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Road shoulder lines & center dashed stripe
  ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.fillRect(10, 0, 6, size);
  ctx.fillRect(size - 16, 0, 6, size);

  ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
  for (let y = 12; y < size; y += 64) {
    ctx.fillRect(size / 2 - 4, y, 8, 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface RobotArmorTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const armorTexCache = new Map<string, RobotArmorTextureSet>();

/**
 * Generates high-detail brushed metallic panel-lined PBR textures (albedo, roughness, bump)
 * matching the metallic seam lines, micro-scratches, and machined rivets of the reference robot.
 */
export function getRobotArmorTextures(
  baseHex: string,
  trimHex: string
): RobotArmorTextureSet {
  const key = `${baseHex}_${trimHex}`;
  const cached = armorTexCache.get(key);
  if (cached) return cached;

  const size = 512;

  // 1. Albedo Map
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;
  actx.fillStyle = baseHex;
  actx.fillRect(0, 0, size, size);

  // Subtle brushed metal micro-grain
  for (let y = 0; y < size; y += 2) {
    const alpha = (Math.sin(y * 0.7) * 0.5 + 0.5) * 0.045;
    actx.fillStyle = `rgba(255,255,255,${alpha})`;
    actx.fillRect(0, y, size, 1);
  }
  for (let i = 0; i < 160; i++) {
    const sx = (i * 73) % size;
    const sy = (i * 137) % size;
    const len = 14 + (i % 28);
    actx.strokeStyle = i % 2 === 0 ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.14)';
    actx.lineWidth = 1;
    actx.beginPath();
    actx.moveTo(sx, sy);
    actx.lineTo(sx + len, sy + (i % 5) - 2);
    actx.stroke();
  }

  // Armor panel seams
  actx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
  actx.lineWidth = 3;
  actx.strokeRect(20, 20, size - 40, size - 40);
  actx.beginPath();
  actx.moveTo(0, size * 0.5);
  actx.lineTo(size, size * 0.5);
  actx.moveTo(size * 0.25, 0);
  actx.lineTo(size * 0.25, size);
  actx.moveTo(size * 0.75, 0);
  actx.lineTo(size * 0.75, size);
  actx.stroke();

  // Subtle metallic highlight next to seams (bevel illusion)
  actx.strokeStyle = 'rgba(255,255,255,0.28)';
  actx.lineWidth = 1.5;
  actx.beginPath();
  actx.moveTo(0, size * 0.5 + 2.5);
  actx.lineTo(size, size * 0.5 + 2.5);
  actx.stroke();

  // Rivets & mechanical fasteners
  const rivetPositions = [
    [36, 36], [size - 36, 36], [36, size - 36], [size - 36, size - 36],
    [size * 0.25 + 14, size * 0.5 - 14], [size * 0.75 - 14, size * 0.5 - 14],
    [size * 0.25 + 14, size * 0.5 + 14], [size * 0.75 - 14, size * 0.5 + 14],
  ];
  for (const [rx, ry] of rivetPositions) {
    actx.fillStyle = 'rgba(15, 23, 42, 0.5)';
    actx.beginPath();
    actx.arc(rx, ry, 4.5, 0, Math.PI * 2);
    actx.fill();
    actx.fillStyle = trimHex;
    actx.beginPath();
    actx.arc(rx, ry, 2.5, 0, Math.PI * 2);
    actx.fill();
  }

  // 2. Roughness Map (linear)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#484848'; // ~0.28 roughness base
  rctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    const shade = 62 + ((y * 13) % 24);
    rctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    rctx.fillRect(0, y, size, 1);
  }
  rctx.strokeStyle = '#B8B8B8'; // Matte dark recessed seams
  rctx.lineWidth = 4;
  rctx.strokeRect(20, 20, size - 40, size - 40);
  rctx.beginPath();
  rctx.moveTo(0, size * 0.5);
  rctx.lineTo(size, size * 0.5);
  rctx.stroke();

  // 3. Bump Map (linear)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  bctx.strokeStyle = '#202020';
  bctx.lineWidth = 4;
  bctx.strokeRect(20, 20, size - 40, size - 40);
  bctx.beginPath();
  bctx.moveTo(0, size * 0.5);
  bctx.lineTo(size, size * 0.5);
  bctx.moveTo(size * 0.25, 0);
  bctx.lineTo(size * 0.25, size);
  bctx.moveTo(size * 0.75, 0);
  bctx.lineTo(size * 0.75, size);
  bctx.stroke();

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  const set = { map, roughnessMap, bumpMap };
  armorTexCache.set(key, set);
  return set;
}

const eyeTexCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates an intricate 18-blade mechanical turbine iris texture matching the reference robot eyes.
 */
export function getTurbineEyeTexture(glowHex: string): THREE.CanvasTexture {
  const cached = eyeTexCache.get(glowHex);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#070A10';
  ctx.fillRect(0, 0, size, size);

  // Outer glowing rim
  const outerGrad = ctx.createRadialGradient(cx, cy, 42, cx, cy, 122);
  outerGrad.addColorStop(0, '#111827');
  outerGrad.addColorStop(0.55, glowHex);
  outerGrad.addColorStop(0.92, '#FFF7ED');
  outerGrad.addColorStop(1, '#070A10');
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 120, 0, Math.PI * 2);
  ctx.fill();

  // 18 machined turbine blades
  const blades = 18;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = '#0B0F17';
    ctx.beginPath();
    ctx.moveTo(42, -5);
    ctx.lineTo(116, -2);
    ctx.lineTo(116, 6);
    ctx.lineTo(42, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Inner dark optic aperture
  ctx.fillStyle = '#05070B';
  ctx.beginPath();
  ctx.arc(cx, cy, 46, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = glowHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.stroke();

  // Glass optic reflection dot
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.arc(cx - 14, cy - 14, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  eyeTexCache.set(glowHex, tex);
  return tex;
}

const faceScreenTexCache = new Map<string, THREE.CanvasTexture>();

function drawTurbineIrisOnCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  glowHex: string
) {
  // Machined dark barrel rim
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 5, 0, Math.PI * 2);
  ctx.stroke();

  // Glowing radial turbine ring
  const outerGrad = ctx.createRadialGradient(cx, cy, radius * 0.34, cx, cy, radius);
  outerGrad.addColorStop(0, '#090D16');
  outerGrad.addColorStop(0.52, glowHex);
  outerGrad.addColorStop(0.9, '#FFFBEB');
  outerGrad.addColorStop(1, '#070A10');
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // 18 mechanical turbine blades
  const blades = 18;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = '#050811';
    ctx.beginPath();
    ctx.moveTo(radius * 0.36, -2.6);
    ctx.lineTo(radius * 0.96, -1.2);
    ctx.lineTo(radius * 0.96, 2.8);
    ctx.lineTo(radius * 0.36, 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Dark inner pupil aperture
  ctx.fillStyle = '#04070E';
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.36, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = glowHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.38, 0, Math.PI * 2);
  ctx.stroke();

  // Specular catchlight dot
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(cx - radius * 0.14, cy - radius * 0.16, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Generates a crisp curved-OLED visor face screen texture showing expressive eyes,
 * eyebrows, cheeks, and glowing digital mouth for every combat mood.
 */
export function getFaceScreenTexture(
  eyeColor: string,
  expr: string,
  blinking: boolean
): THREE.CanvasTexture {
  const key = `${eyeColor}_${expr}_${blinking ? 'b' : 'o'}`;
  const cached = faceScreenTexCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Deep matte OLED visor base
  ctx.fillStyle = '#040812';
  ctx.fillRect(0, 0, w, h);

  // Subtle OLED scanlines for futuristic screen texture
  ctx.fillStyle = 'rgba(56, 189, 248, 0.04)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 2);
  }

  // Active expression glow palette
  const glowHex =
    expr === 'happy'
      ? '#22D3EE'
      : expr === 'hurt'
      ? '#FF4D1C'
      : expr === 'overdrive'
      ? '#FBBF24'
      : expr === 'defeated'
      ? '#EF4444'
      : eyeColor;

  const lx = 166;
  const rx = 346;
  const ey = 128;
  const eyeR = 54;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // --- EYES ---
  if (blinking) {
    // Sleek closed blink eyelids
    ctx.strokeStyle = glowHex;
    ctx.shadowColor = glowHex;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 10;
    for (const cx of [lx, rx]) {
      ctx.beginPath();
      ctx.moveTo(cx - 46, ey + 6);
      ctx.quadraticCurveTo(cx, ey + 18, cx + 46, ey + 6);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  } else if (expr === 'happy') {
    // Cheerful curved ^ ^ happy eyes + soft digital blush bars
    ctx.strokeStyle = glowHex;
    ctx.shadowColor = glowHex;
    ctx.shadowBlur = 16;
    ctx.lineWidth = 14;
    for (const cx of [lx, rx]) {
      ctx.beginPath();
      ctx.arc(cx, ey + 26, 46, Math.PI * 1.16, Math.PI * 1.84);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    // Cute rosy-cyan cheek blush accents
    ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
    for (const bx of [104, 408]) {
      ctx.beginPath();
      ctx.roundRect(bx - 16, ey + 34, 32, 11, 5);
      ctx.fill();
    }
  } else if (expr === 'hurt') {
    // Tight wincing > < chevron shock eyes
    ctx.strokeStyle = glowHex;
    ctx.shadowColor = glowHex;
    ctx.shadowBlur = 16;
    ctx.lineWidth = 13;

    ctx.beginPath();
    ctx.moveTo(lx - 34, ey - 30);
    ctx.lineTo(lx + 26, ey);
    ctx.lineTo(lx - 34, ey + 30);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rx + 34, ey - 30);
    ctx.lineTo(rx - 26, ey);
    ctx.lineTo(rx + 34, ey + 30);
    ctx.stroke();
    ctx.shadowBlur = 0;
  } else if (expr === 'defeated') {
    // Powered-down X X optic eyes
    ctx.strokeStyle = glowHex;
    ctx.shadowColor = glowHex;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 11;
    for (const cx of [lx, rx]) {
      ctx.beginPath();
      ctx.moveTo(cx - 28, ey - 28);
      ctx.lineTo(cx + 28, ey + 28);
      ctx.moveTo(cx + 28, ey - 28);
      ctx.lineTo(cx - 28, ey + 28);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  } else {
    // Full mechanical turbine eyes (neutral, fierce, overdrive)
    if (expr === 'overdrive') {
      ctx.shadowColor = glowHex;
      ctx.shadowBlur = 22;
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 5;
      for (const cx of [lx, rx]) {
        ctx.beginPath();
        ctx.arc(cx, ey, eyeR + 10, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
    }

    drawTurbineIrisOnCanvas(ctx, lx, ey, eyeR, glowHex);
    drawTurbineIrisOnCanvas(ctx, rx, ey, eyeR, glowHex);

    if (expr === 'fierce') {
      // Mask upper inner eye triangles with dark eyelid shutters + fierce angled brows
      ctx.fillStyle = '#040812';
      ctx.beginPath();
      ctx.moveTo(lx - 66, ey - 66);
      ctx.lineTo(lx + 68, ey - 66);
      ctx.lineTo(lx + 68, ey - 2);
      ctx.lineTo(lx - 66, ey - 36);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(rx - 68, ey - 66);
      ctx.lineTo(rx + 66, ey - 66);
      ctx.lineTo(rx + 66, ey - 36);
      ctx.lineTo(rx - 68, ey - 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = glowHex;
      ctx.shadowColor = glowHex;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(lx - 54, ey - 38);
      ctx.lineTo(lx + 54, ey - 6);
      ctx.moveTo(rx + 54, ey - 38);
      ctx.lineTo(rx - 54, ey - 6);
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (expr === 'overdrive') {
      // Intense power brows angled aggressively
      ctx.strokeStyle = '#FEF08A';
      ctx.shadowColor = glowHex;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(lx - 52, ey - 66);
      ctx.lineTo(lx + 48, ey - 42);
      ctx.moveTo(rx + 52, ey - 66);
      ctx.lineTo(rx - 48, ey - 42);
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else {
      // Relaxed friendly curved eyebrows
      ctx.strokeStyle = glowHex;
      ctx.shadowColor = glowHex;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(lx, ey - 34, 48, Math.PI * 1.25, Math.PI * 1.75);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx, ey - 34, 48, Math.PI * 1.25, Math.PI * 1.75);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  // --- EXPRESSIVE DIGITAL MOUTH ---
  const mx = 256;
  const my = 228;
  ctx.strokeStyle = glowHex;
  ctx.fillStyle = glowHex;
  ctx.shadowColor = glowHex;
  ctx.shadowBlur = expr === 'defeated' ? 6 : 14;

  if (expr === 'happy') {
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(mx, my - 22, 46, Math.PI * 0.16, Math.PI * 0.84);
    ctx.stroke();
  } else if (expr === 'fierce') {
    // Gritted determined digital teeth bar
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.roundRect(mx - 54, my - 12, 108, 24, 8);
    ctx.stroke();
    for (let sx = -32; sx <= 32; sx += 21) {
      ctx.beginPath();
      ctx.moveTo(mx + sx, my - 11);
      ctx.lineTo(mx + sx, my + 11);
      ctx.stroke();
    }
  } else if (expr === 'hurt') {
    // Jagged electric shock zigzag mouth
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(mx - 52, my + 4);
    ctx.lineTo(mx - 26, my - 12);
    ctx.lineTo(mx, my + 8);
    ctx.lineTo(mx + 26, my - 12);
    ctx.lineTo(mx + 52, my + 4);
    ctx.stroke();
  } else if (expr === 'overdrive') {
    // Blazing energy roar mouth
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(mx - 58, my - 16, 116, 32, 14);
    ctx.fill();
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.roundRect(mx - 42, my - 7, 84, 14, 6);
    ctx.fill();
  } else if (expr === 'defeated') {
    // Sad downturned frown
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(mx, my + 24, 38, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
  } else {
    // Friendly calm neutral smile
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(mx, my - 26, 40, Math.PI * 0.25, Math.PI * 0.75);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  faceScreenTexCache.set(key, tex);
  return tex;
}

