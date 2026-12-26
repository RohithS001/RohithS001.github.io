import * as THREE from '../vendor/three.module.js';
import { canvasTexture, scaleHeight, speckle } from './textures.js';

const RINGS = 150, SIDES = 18, SAMPLES = 200;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

// [distance from the nose, half width, half height] in metres
const HEAD = [[0, 0.004, 0.004], [0.012, 0.026, 0.016], [0.05, 0.045, 0.03], [0.1, 0.066, 0.042], [0.15, 0.07, 0.044], [0.2, 0.05, 0.04], [0.26, 0.038, 0.038], [0.42, 0.048, 0.046], [0.9, 0.068, 0.064]];
function girth(d, left) {
  let i = 1;
  while (i < HEAD.length - 1 && d > HEAD[i][0]) i++;
  const a = HEAD[i - 1], b = HEAD[i], t = smooth((d - a[0]) / (b[0] - a[0]));
  const tail = Math.min(1, 0.06 + 0.94 * Math.sqrt(clamp01(left / 1.1)));
  return [(a[1] + (b[1] - a[1]) * t) * tail, (a[2] + (b[2] - a[2]) * t) * tail];
}

const SKINS = {
  python: (g, w, h) => {
    g.fillStyle = '#b98d4c'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 3, 900, ['#7d5526', '#e2bd7c'], 2, 9);
    for (let i = 0; i < 4; i++) {
      const y = (i + 0.5) * h / 4;
      for (const [grow, fill] of [[10, '#ecd29a'], [0, '#2c1a0c'], [-20, '#6b4220']]) {
        g.fillStyle = fill; g.beginPath();
        g.ellipse(w / 2, y, w * 0.17 + grow, h * 0.085 + grow, 0, 0, 7); g.fill();
        for (const x of [0.2, 0.8]) { g.beginPath(); g.ellipse(w * x, y + h / 8, Math.max(2, w * 0.055 + grow), Math.max(2, h * 0.045 + grow), 0, 0, 7); g.fill(); }
      }
    }
  },
  emerald: (g, w, h) => {
    g.fillStyle = '#12804a'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 9, 1100, ['#0a4f2e', '#35c46f', '#b7e34e'], 2, 8);
    for (let i = 0; i < 6; i++) {
      const y = (i + 0.5) * h / 6;
      for (const [d, fill] of [[1, '#eaf28a'], [0.62, '#063a26']]) {
        g.fillStyle = fill; g.beginPath();
        g.moveTo(w / 2, y - 40 * d); g.lineTo(w * (0.5 + 0.21 * d), y); g.lineTo(w / 2, y + 40 * d); g.lineTo(w * (0.5 - 0.21 * d), y); g.fill();
      }
    }
  },
};

export class Snake {
  // head and tail are Vector3 on the board; coilAt is where the player stands.
  constructor(head, tail, skin, phase = 0) {
    this.head = head; this.tail = tail; this.phase = phase;
    this.rise = 0; this.goal = 0; this.group = new THREE.Group();

    const n = (RINGS + 1) * (SIDES + 1), geo = new THREE.BufferGeometry();
    for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2]]) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let r = 0; r < RINGS; r++) for (let s = 0; s < SIDES; s++) {
      const a = r * (SIDES + 1) + s, b = a + SIDES + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    geo.setIndex(idx);
    const map = canvasTexture(512, 1024, (g, w, h) => {
      SKINS[skin](g, w, h);
      // The belly sits at both edges of the picture, where the skin wraps underneath.
      for (const [x0, x1] of [[0, w * 0.17], [w, w * 0.83]]) {
        const fade = g.createLinearGradient(x0, 0, x1, 0);
        fade.addColorStop(0.55, '#f0e6c4'); fade.addColorStop(1, 'rgba(240,230,196,0)');
        g.fillStyle = fade; g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), h);
      }
    }, { color: true, repeat: [1, 1] });
    const bump = scaleHeight();
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(22, 44);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 2.2, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.3, iridescence: 0.35, iridescenceIOR: 1.5 }));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    // Eyes, nostrils and tongue ride on the head. Local axes: -z is forward, y is up.
    this.face = new THREE.Group();
    const iris = new THREE.MeshPhysicalMaterial({ color: skin === 'python' ? 0xf0a010 : 0xf2e21a, roughness: 0.1, clearcoat: 1, emissive: skin === 'python' ? 0x5a2a00 : 0x4a4400 });
    const black = new THREE.MeshBasicMaterial({ color: 0x050505 }), eye = new THREE.SphereGeometry(0.0145, 20, 14);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(eye, iris); e.position.set(s * 0.047, 0.02, 0.085); this.face.add(e);
      const slit = new THREE.Mesh(eye, black); slit.scale.set(0.35, 0.86, 0.22); slit.position.set(s * 0.0575, 0.0225, 0.081); slit.rotation.y = s * 0.25; this.face.add(slit);
      const nose = new THREE.Mesh(eye, black); nose.scale.setScalar(0.2); nose.position.set(s * 0.019, 0.012, 0.018); this.face.add(nose);
    }
    this.tongue = new THREE.Group(); this.tongue.position.set(0, -0.006, 0.01);
    const red = new THREE.MeshStandardMaterial({ color: 0xb5122b, roughness: 0.4 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.07, 6).rotateX(Math.PI / 2).translate(0, 0, -0.035), red);
    this.tongue.add(stem);
    for (const s of [-1, 1]) {
      const fork = new THREE.Mesh(new THREE.ConeGeometry(0.0028, 0.04, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.02), red);
      fork.position.z = -0.066; fork.rotation.y = s * 0.38; this.tongue.add(fork);
    }
    this.face.add(this.tongue);
    this.group.add(this.face);

    this.curve = Array.from({ length: SAMPLES + 1 }, () => new THREE.Vector3());
    this.dist = new Float32Array(SAMPLES + 1);
    this.update(0, 0);
  }

  point(u, t, out) {
    const { head, tail } = this, dx = tail.x - head.x, dz = tail.z - head.z, len = Math.hypot(dx, dz);
    const sway = Math.sin(u * 14 - t * 0.9 + this.phase) * 0.2 * smooth(u * 3) * smooth((1 - u) * 5);
    const ground = [head.x + dx * u - dz / len * sway, 0.066 - 0.045 * smooth((u - 0.75) * 4), head.z + dz * u + dx / len * sway];
    if (u < 0.12) ground[1] += 0.12 * (1 - u / 0.12) ** 2 * (0.85 + 0.15 * Math.sin(t * 1.3 + this.phase));
    const r = smooth(this.rise);
    if (r > 0 && u < 0.8) {
      // Raised: the front of the body spirals up around whoever stands on the head square.
      const q = 1 - u / 0.8, turn = Math.atan2(dz, dx) + q * Math.PI * 3.4, near = smooth((q - 0.86) / 0.14);
      const radius = 0.05 + 0.33 * smooth(q * 5) - 0.1 * near;
      const c = [head.x + Math.cos(turn) * radius, 0.066 + 1.35 * q ** 1.25 + 0.04 * Math.sin(t * 1.7) * q, head.z + Math.sin(turn) * radius];
      // Leave the ground at the tail end of the coil without a jump.
      const m = r * smooth(q * 6);
      for (let i = 0; i < 3; i++) ground[i] += (c[i] - ground[i]) * m;
    }
    return out.set(...ground);
  }

  update(t, dt) {
    this.rise += (this.goal - this.rise) * Math.min(1, dt * 1.7);
    const { curve, dist } = this;
    for (let i = 0; i <= SAMPLES; i++) {
      this.point(i / SAMPLES, t, curve[i]);
      dist[i] = i ? dist[i - 1] + curve[i].distanceTo(curve[i - 1]) : 0;
    }
    const total = dist[SAMPLES], { position, normal, uv } = this.mesh.geometry.attributes;
    const P = Array.from({ length: RINGS + 1 }, () => new THREE.Vector3()), D = [];
    for (let r = 0, i = 1; r <= RINGS; r++) {
      const f = r / RINGS, d = r < 40 ? 0.3 * (r / 40) ** 1.3 : 0.3 + (total - 0.3) * ((r - 40) / (RINGS - 40));
      while (i < SAMPLES && dist[i] < d) i++;
      P[r].lerpVectors(curve[i - 1], curve[i], clamp01((d - dist[i - 1]) / (dist[i] - dist[i - 1] || 1)));
      D[r] = d;
    }
    // Carry "up" along the body from the tail, so the skin never twists suddenly.
    const up = new THREE.Vector3(0, 1, 0), T = new THREE.Vector3(), side = new THREE.Vector3(), v = new THREE.Vector3();
    for (let r = RINGS; r >= 0; r--) {
      T.subVectors(P[Math.min(RINGS, r + 1)], P[Math.max(0, r - 1)]).normalize();
      if (T.y ** 2 < 0.8) up.lerp(v.set(0, 1, 0), 0.12);
      up.addScaledVector(T, -up.dot(T)).normalize();
      side.crossVectors(up, T).normalize();
      const breathe = 1 + 0.02 * Math.sin(t * 2 - D[r] * 5);
      const [w, h] = girth(D[r], total - D[r]).map((v) => v * 1.15);
      for (let s = 0; s <= SIDES; s++) {
        const a = (s / SIDES) * Math.PI * 2 - Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), k = r * (SIDES + 1) + s;
        const y = sa * h * (sa < 0 ? 0.8 : 1) * breathe, x = ca * w * breathe;
        position.setXYZ(k, P[r].x + side.x * x + up.x * y, P[r].y + side.y * x + up.y * y, P[r].z + side.z * x + up.z * y);
        v.copy(side).multiplyScalar(ca / (w + 1e-4)).addScaledVector(up, sa / (h + 1e-4)).normalize();
        if (r < 4) v.addScaledVector(T, -(4 - r) / 3).normalize();
        normal.setXYZ(k, v.x, v.y, v.z);
        uv.setXY(k, s / SIDES, D[r] / 1.6);
      }
    }
    position.needsUpdate = normal.needsUpdate = uv.needsUpdate = true;

    const f = new THREE.Matrix4();
    T.subVectors(P[14], P[0]).normalize();
    up.addScaledVector(T, -up.dot(T)).normalize();
    side.crossVectors(up, T).normalize();
    f.makeBasis(side, up, T).setPosition(P[0]);
    f.decompose(this.face.position, this.face.quaternion, this.face.scale);
    const flick = Math.sin(t * 1.1 + this.phase * 3) > 0.35 || this.rise > 0.5;
    this.tongue.scale.z = flick ? 0.55 + 0.45 * Math.sin(t * 22) : 0.01;
    this.tongue.rotation.x = Math.sin(t * 17) * 0.25;
  }
}
