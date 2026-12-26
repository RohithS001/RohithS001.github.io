import * as THREE from '../vendor/three.module.js';
import { JUMPS, LAST, SIZE, cellOf } from './rules.js';
import { canvasTexture, rng, speckle, woodTexture } from './textures.js';
import { Snake } from './snake.js';
import { Dino } from './figures.js';

export const SQUARE = 0.6; // metres
const HALF = (SIZE * SQUARE) / 2;

// Board space: x to the right, z towards square 1, y up, origin in the middle.
export function placeOf(square, out = new THREE.Vector3()) {
  const { col, row } = cellOf(square);
  return out.set((col + 0.5) * SQUARE - HALF, 0, HALF - (row + 0.5) * SQUARE);
}

export function cellAt(x, z) {
  return { col: Math.floor((x + HALF) / SQUARE), row: Math.floor((HALF - z) / SQUARE) };
}

function drawBoard(g, w, h, height) {
  const s = w / SIZE, r = rng(42), px = 14;
  g.fillStyle = height ? '#101010' : '#1c2a1a'; g.fillRect(0, 0, w, h);
  for (let n = 1; n <= LAST; n++) {
    const { col, row } = cellOf(n), x = col * s, y = h - (row + 1) * s, jump = JUMPS[n];
    g.save(); g.beginPath(); g.roundRect(x + px, y + px, s - 2 * px, s - 2 * px, 30); g.clip();
    const tone = 0.86 + r() * 0.22;
    const base = n === LAST ? [214, 164, 52] : jump?.kind === 'ladder' ? [66, 128, 112] : jump ? [146, 66, 46] : (col + row) % 2 ? [188, 176, 146] : [148, 140, 116];
    g.fillStyle = height ? '#b0b0b0' : `rgb(${base.map((v) => Math.min(255, v * tone)).join()})`;
    g.fillRect(x, y, s, s);
    g.translate(x, y);
    speckle(g, s, s, n * 97 + 1, 420, height ? ['#fff', '#000'] : ['#fff6dc', '#2a2415', '#5d6b3a'], 1, 7, height ? 0.22 : 0.26);
    g.strokeStyle = height ? 'rgba(0,0,0,.7)' : 'rgba(30,24,12,.45)'; g.lineWidth = 2.5;
    for (let c = 0; c < 2; c++) {
      let cx = r() * s, cy = r() < 0.5 ? 0 : s;
      g.beginPath(); g.moveTo(cx, cy);
      for (let k = 0; k < 6; k++) { cx += (r() - 0.5) * 70; cy += (cy > s / 2 ? -1 : 1) * r() * 40; g.lineTo(cx, cy); }
      g.stroke();
    }
    // Carved rim
    g.lineWidth = 9; g.strokeStyle = height ? '#555' : 'rgba(20,14,4,.32)'; g.beginPath(); g.roundRect(px + 20, px + 20, s - 2 * px - 40, s - 2 * px - 40, 20); g.stroke();
    g.font = `700 ${s * 0.36}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = height ? '#1a1a1a' : n === LAST ? '#4a2c00' : jump ? '#fff3d6' : '#33291a';
    g.fillText(n, s / 2, s * 0.52);
    g.restore();
  }
  // Moss creeping in from the joints
  for (let i = 0; i < 2600; i++) {
    const line = Math.round(r() * SIZE) * s + (r() - 0.5) * 46 * r(), along = r() * w, v = r() < 0.5;
    g.globalAlpha = 0.5; g.fillStyle = height ? '#777' : ['#3f6b25', '#5c8a2f', '#2c4d1c'][i % 3];
    g.beginPath(); g.arc(v ? line : along, v ? along : line, 2 + r() * 7, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}

class Ladder {
  constructor(from, to) {
    this.a = placeOf(from); this.b = placeOf(to); this.lift = 0; this.goal = 0;
    this.group = new THREE.Group();
    const flat = this.b.clone().sub(this.a);
    this.length = Math.hypot(flat.x, flat.z) + 0.1;
    this.group.position.copy(this.a); this.group.rotation.y = Math.atan2(flat.x, flat.z);
    this.pivot = new THREE.Group(); this.group.add(this.pivot);
    const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.7 }), rope = new THREE.MeshStandardMaterial({ color: 0xc9a463, roughness: 1 });
    this.glow = new THREE.MeshStandardMaterial({ color: 0xffd36b, emissive: 0xffa52a, emissiveIntensity: 0 });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; this.pivot.add(m); return m; };
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.022, 0.028, this.length, 12).rotateX(Math.PI / 2), wood, s * 0.15, 0.03, this.length / 2);
    const rungs = Math.round(this.length / 0.17);
    for (let i = 0; i < rungs; i++) {
      const z = 0.08 + i * ((this.length - 0.16) / (rungs - 1));
      add(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 10).rotateZ(Math.PI / 2), wood, 0, 0.04, z);
      for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.029, 0.007, 6, 14).rotateX(0.5), rope, s * 0.15, 0.034, z);
    }
    this.sparks = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.012), this.glow); this.pivot.add(m); return m; });
  }

  update(t, dt) {
    this.lift += (this.goal - this.lift) * Math.min(1, dt * 2.2);
    // Rises out of the board, then leans from the first square up over the second.
    this.pivot.rotation.x = -0.05 - 0.5 * this.lift;
    this.glow.emissiveIntensity = 3 * this.lift;
    this.sparks.forEach((m, i) => {
      const q = (i / this.sparks.length + t * 0.35) % 1;
      m.visible = this.lift > 0.05;
      m.position.set(Math.sin(i * 9 + t * 2) * 0.24, 0.06 + 0.12 * Math.abs(Math.sin(i * 5 + t * 3)), q * this.length);
      m.scale.setScalar(this.lift * (1 - q * 0.6)); m.rotation.y = t * 3 + i;
    });
  }
}

export class Board {
  constructor() {
    this.group = new THREE.Group();
    const size = SIZE * SQUARE, map = canvasTexture(2048, 2048, (g, w, h) => drawBoard(g, w, h, false), { color: true });
    const bump = canvasTexture(1024, 1024, (g) => { g.scale(0.5, 0.5); drawBoard(g, 2048, 2048, true); });
    const top = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 3, roughness: 0.85 });
    const edge = new THREE.MeshStandardMaterial({ color: 0x4c4a38, roughness: 1 });
    // The top face is exactly at floor level, so real feet and virtual tiles agree.
    const slab = new THREE.Mesh(new THREE.BoxGeometry(size, 0.05, size), [edge, edge, top, edge, edge, edge]);
    slab.position.y = -0.025; slab.receiveShadow = true;
    this.group.add(slab);
    this.addGrass(size);

    this.target = new THREE.Group();
    const gold = new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.235, 0.275, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), gold);
    this.ring.position.y = 0.012;
    const beamMap = canvasTexture(4, 128, (g, w, h) => { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, 'rgba(255,216,90,0)'); f.addColorStop(1, 'rgba(255,216,90,.65)'); g.fillStyle = f; g.fillRect(0, 0, w, h); }, { color: true });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 1.5, 32, 1, true), new THREE.MeshBasicMaterial({ map: beamMap, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.beam.position.y = 0.76;
    this.target.add(this.ring, this.beam); this.target.visible = false;
    this.group.add(this.target);

    this.jumps = {};
    const skins = ['python', 'emerald'];
    for (const [from, { to, kind }] of Object.entries(JUMPS)) {
      if (kind === 'ladder') this.jumps[from] = new Ladder(+from, to);
      if (kind === 'snake') this.jumps[from] = new Snake(placeOf(+from), placeOf(to), skins.pop(), +from);
      if (kind === 'dino') {
        const dino = new Dino(), g = new THREE.Group(), p = placeOf(+from);
        // Stands beside the board and leans over its square.
        dino.mesh.rotation.y = Math.PI; dino.mesh.position.set(p.x + 1.98, 0, p.z);
        g.add(dino.mesh); dino.group = g; this.jumps[from] = dino;
      }
      this.group.add(this.jumps[from].group);
    }
  }

  addGrass(size) {
    const r = rng(77), blade = new THREE.ConeGeometry(0.009, 1, 4, 3).translate(0, 0.5, 0), p = blade.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 0.22 * p.getY(i) ** 2);
    blade.computeVertexNormals();
    const n = 2400, mesh = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ roughness: 0.9 }), n), m = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const out = size / 2 + r() ** 2 * 0.17, along = (r() - 0.5) * (size + 0.2), q = i % 4;
      m.position.set(q < 2 ? along : (q === 2 ? out : -out), -0.05, q < 2 ? (q ? out : -out) : along);
      m.rotation.set((r() - 0.5) * 0.5, r() * 6.3, 0);
      const h = 0.07 + r() * 0.11; m.scale.set(1, h, 1); m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix); mesh.setColorAt(i, c.setHSL(0.24 + r() * 0.07, 0.5, 0.16 + r() * 0.2));
    }
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  // Shows the state of a game: where to walk, and which creature is awake.
  show(game) {
    this.target.visible = game.target != null;
    if (game.target != null) placeOf(game.target, this.target.position);
    for (const [from, j] of Object.entries(this.jumps)) j.goal = game.jump?.from === +from ? 1 : 0;
  }

  update(t, dt) {
    this.ring.scale.setScalar(1 + 0.05 * Math.sin(t * 5));
    this.beam.material.opacity = 0.6 + 0.25 * Math.sin(t * 3);
    for (const j of Object.values(this.jumps)) j.update(t, dt);
  }
}
