import * as THREE from 'three';
import { TrackTheme } from './types';

export function createCircuitRoadTexture(
  maxAnisotropy: number,
  theme: TrackTheme,
): THREE.CanvasTexture {
  const width = 1024;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Base race-grade asphalt
  ctx.fillStyle = theme.roadBase;
  ctx.fillRect(0, 0, width, height);

  // Fine tarmac aggregate noise
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * 15;
    data[i] = Math.max(0, Math.min(255, data[i] + noise));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise));
  }
  ctx.putImageData(imageData, 0, 0);

  // Subtle darker rubbered-in racing groove near center
  const groove = ctx.createLinearGradient(width * 0.2, 0, width * 0.8, 0);
  groove.addColorStop(0, 'rgba(0,0,0,0)');
  groove.addColorStop(0.3, 'rgba(0,0,0,0.16)');
  groove.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  groove.addColorStop(0.7, 'rgba(0,0,0,0.16)');
  groove.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = groove;
  ctx.fillRect(width * 0.2, 0, width * 0.6, height);

  // Alternating FIA Racing Kerbs on both outer edges (52px wide)
  const kerbWidth = 52;
  const kerbSegment = 128;
  for (let y = 0; y < height; y += kerbSegment) {
    const isPrimary = Math.floor(y / kerbSegment) % 2 === 0;
    ctx.fillStyle = isPrimary ? theme.kerbPrimary : theme.kerbSecondary;
    ctx.fillRect(0, y, kerbWidth, kerbSegment);
    ctx.fillRect(width - kerbWidth, y, kerbWidth, kerbSegment);
  }

  // Crisp white track-limit lines inside kerbs
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.fillRect(kerbWidth, 0, 12, height);
  ctx.fillRect(width - kerbWidth - 12, 0, 12, height);

  // Subtle dashed centerline reference
  ctx.fillStyle = 'rgba(248, 250, 252, 0.28)';
  for (let y = 32; y < height; y += 256) {
    ctx.fillRect(width / 2 - 4, y, 8, 110);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createCheckeredTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 512;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const cols = 16;
  const rows = 4;
  const cw = width / cols;
  const ch = height / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createGroundTexture(
  maxAnisotropy: number,
  theme: TrackTheme,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = theme.groundBase;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = theme.groundDetail;
  for (let i = 0; i < 700; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 8 + Math.random() * 26;
    const h = 3 + Math.random() * 10;
    ctx.globalAlpha = 0.25 + Math.random() * 0.35;
    ctx.fillRect(x, y, w, h);
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(38, 38);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.14,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
