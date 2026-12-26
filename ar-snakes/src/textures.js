// Every surface is painted in code, so there are no image files or licences to track.
import * as THREE from '../vendor/three.module.js';

export function rng(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export function canvasTexture(w, h, draw, { color = false, repeat } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// Overlapping diamond scales, bright ridge in the middle, dark gap at the edge.
export const scaleHeight = () => canvasTexture(64, 64, (g) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64);
  for (const [x, y] of [[0, 0], [64, 0], [32, 32], [0, 64], [64, 64]]) {
    for (let r = 1; r > 0; r -= 0.06) {
      const v = Math.round(255 * Math.sqrt(1 - r * r * 0.96));
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath();
      g.moveTo(x, y - 31 * r); g.quadraticCurveTo(x + 25 * r, y - 14 * r, x + 30 * r, y);
      g.quadraticCurveTo(x + 22 * r, y + 18 * r, x, y + 31 * r);
      g.quadraticCurveTo(x - 22 * r, y + 18 * r, x - 30 * r, y);
      g.quadraticCurveTo(x - 25 * r, y - 14 * r, x, y - 31 * r);
      g.fill();
    }
  }
});

// Irregular pebbles for the dinosaur's hide.
export const pebbleHeight = () => canvasTexture(256, 256, (g, w) => {
  const r = rng(11), pts = Array.from({ length: 230 }, () => [r() * w, r() * w]), img = g.createImageData(w, w);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    let a = 1e9, b = 1e9;
    for (const p of pts) {
      let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]);
      if (dx > w / 2) dx = w - dx; if (dy > w / 2) dy = w - dy;
      const d = dx * dx + dy * dy;
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    const v = 255 * Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) / 9) ** 0.6, i = (y * w + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
});

export function speckle(g, w, h, seed, n, colors, min, max, alpha = 0.3) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * r();
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    g.beginPath();
    g.ellipse(r() * w, r() * h, min + r() * (max - min), min + r() * (max - min), r() * 3, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
}

export const woodTexture = () => canvasTexture(128, 512, (g, w, h) => {
  g.fillStyle = '#8a5a2e'; g.fillRect(0, 0, w, h);
  const r = rng(5);
  for (let i = 0; i < 150; i++) {
    g.strokeStyle = r() < 0.6 ? `rgba(58,32,12,${r() * 0.5})` : `rgba(214,160,98,${r() * 0.4})`;
    g.lineWidth = 0.6 + r() * 2.4;
    const x = r() * w, s = r() * 9;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + s, h * 0.3, x - s, h * 0.7, x, h); g.stroke();
  }
}, { color: true, repeat: [1, 1] });
