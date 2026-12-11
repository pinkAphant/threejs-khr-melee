import * as THREE from 'three';

/**
 * Generates a crisp, HD-snapped procedural metal grit texture (no blurry retro slop).
 */
export function createCrispMetalTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9aa0a8';
  ctx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random for clean repeatable grit
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Subtle vertical brushed streaks + forged pits
  for (let i = 0; i < 420; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const h = 4 + Math.floor(rand() * 28);
    const v = 120 + Math.floor(rand() * 75);
    ctx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 5}, 0.22)`;
    ctx.fillRect(x, y, 2, h);
  }

  for (let i = 0; i < 160; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const r = 1 + Math.floor(rand() * 3);
    const dark = rand() > 0.5;
    ctx.fillStyle = dark ? 'rgba(40,44,50,0.28)' : 'rgba(225,230,238,0.22)';
    ctx.fillRect(x, y, r, r);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCrispLeatherTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3b2820';
  ctx.fillRect(0, 0, size, size);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < size; y += 8) {
    ctx.fillStyle = 'rgba(20, 12, 8, 0.45)';
    ctx.fillRect(0, y, size, 2);
  }

  for (let i = 0; i < 180; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    ctx.fillStyle = rand() > 0.5 ? 'rgba(85,58,44,0.3)' : 'rgba(22,14,10,0.3)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
