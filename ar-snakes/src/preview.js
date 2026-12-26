// Plays the game on an ordinary screen: life-size figures walk for the players.
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { SQUARE, placeOf } from './board.js';
import { rng } from './textures.js';
import { play } from './sound.js';

const HOLD = { snake: 2.6, dino: 2.2, ladder: 1.2 };

export class Preview {
  constructor({ scene, camera, renderer, board, people, report }) {
    Object.assign(this, { camera, board, people, report });
    this.world = jungle(); scene.add(this.world);
    scene.background = new THREE.Color(0xa9c9b4); scene.fog = new THREE.Fog(0xa9c9b4, 7, 21);
    this.orbit = new OrbitControls(camera, renderer.domElement);
    Object.assign(this.orbit, { enableDamping: true, enablePan: false, minDistance: 1.2, maxDistance: 9, maxPolarAngle: 1.5 });
    this.home(true);
  }

  // Wide view, further back on a tall phone screen so the board still fits.
  home(now) {
    const k = Math.max(1, 1.15 / this.camera.aspect) ** 0.8;
    this.look = new THREE.Vector3(0.45, 0.35, 0.1); this.from = new THREE.Vector3(-1.9, 2.75, 4.3).multiplyScalar(k);
    this.moving = now ? 0 : 1.2;
    if (now) { this.camera.position.copy(this.from); this.orbit.target.copy(this.look); }
  }

  closeUp(square) {
    const p = placeOf(square);
    this.look = p.clone().setY(1); this.from = p.clone().add(new THREE.Vector3(-1.75, 1.75, 1.75).multiplyScalar(this.camera.aspect < 0.8 ? 1.35 : 1));
    this.moving = 1.2;
  }

  show(game, before) {
    this.game = game; this.path = null; this.hold = 0;
    if (game.phase === 'walk') {
      const from = before.players[game.turn].square;
      this.path = Array.from({ length: game.target - from }, (_, i) => placeOf(from + i + 1));
      this.hold = 1.3; // let the die land first
    } else if (game.phase === 'jump') {
      this.path = [placeOf(game.target)]; this.hold = HOLD[game.jump.kind];
      this.closeUp(game.jump.from);
    }
    if (before?.phase === 'jump') this.home();
    if (!this.path) this.people.forEach((p, i) => { if (game.players[i]) this.spot(i, p.home ??= new THREE.Vector3()); });
  }

  // Players sharing a square stand side by side.
  spot(i, out) {
    const { players } = this.game, mates = players.map((p, j) => j).filter((j) => players[j].square === players[i].square);
    placeOf(players[i].square, out);
    if (mates.length > 1) { const a = (mates.indexOf(i) / mates.length) * Math.PI * 2 + 0.6; out.x += Math.cos(a) * SQUARE * 0.27; out.z += Math.sin(a) * SQUARE * 0.27; }
    return out;
  }

  update(t, dt) {
    if (this.moving > 0) {
      this.moving -= dt; const k = 1 - Math.exp(-dt * 3.6);
      this.camera.position.lerp(this.from, k); this.orbit.target.lerp(this.look, k);
    }
    this.orbit.update();
    if (!this.game) { this.people.forEach((p) => p.update(t, dt, false, false)); return; }
    const { game } = this, moved = this.path && this.hold <= 0;
    if (this.path) this.hold -= dt;
    this.people.forEach((p, i) => {
      if (!game.players[i]) return;
      const me = i === game.turn, pos = p.mesh.position;
      let walking = false;
      const to = me && moved ? this.path[0] : me && this.path ? null : p.home;
      if (to) {
        const dx = to.x - pos.x, dz = to.z - pos.z, d = Math.hypot(dx, dz), step = dt * (game.phase === 'jump' ? 1.15 : 1.35);
        if (d > 0.02) {
          walking = true;
          const s = Math.min(1, step / d); pos.x += dx * s; pos.z += dz * s;
          let turn = Math.atan2(-dz, dx) - p.mesh.rotation.y; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
          p.mesh.rotation.y += turn * Math.min(1, dt * 9);
        } else if (me && moved) {
          play('step'); this.path.shift();
          if (!this.path.length) { this.path = null; this.report(game.target); }
        }
      }
      // Climb the ladder, then step off at the top.
      const up = me && game.jump?.kind === 'ladder' && moved && this.path;
      let y = 0;
      if (up) { const q = 1 - pos.distanceTo(this.path[0]) / placeOf(game.jump.from).distanceTo(this.path[0]); y = Math.min(q * 0.72, (1 - q) * 2.6); }
      pos.y += (Math.max(0, y) - pos.y) * Math.min(1, dt * 10);
      p.update(t, dt, walking, (me && game.phase === 'jump' && game.jump.kind !== 'ladder') || (game.phase === 'over' && i === game.winner));
    });
  }

  dispose() { this.orbit.dispose(); this.world.removeFromParent(); }
}

function jungle() {
  const g = new THREE.Group(), r = rng(2024), m = new THREE.Object3D(), c = new THREE.Color();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(24, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4d6331, roughness: 1 }));
  ground.position.y = -0.055; ground.receiveShadow = true; g.add(ground);

  const scatter = (geo, mat, n, place, shadow) => {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) { m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1); place(i); m.updateMatrix(); mesh.setMatrixAt(i, m.matrix); mesh.setColorAt(i, c); }
    mesh.castShadow = shadow; mesh.receiveShadow = true; g.add(mesh);
  };
  const blade = new THREE.ConeGeometry(0.014, 1, 4, 3).translate(0, 0.5, 0), bp = blade.attributes.position;
  for (let i = 0; i < bp.count; i++) bp.setX(i, bp.getX(i) + 0.3 * bp.getY(i) ** 2);
  blade.computeVertexNormals();
  scatter(blade, new THREE.MeshStandardMaterial({ roughness: 0.9 }), 9000, () => {
    let x, z; do { const a = r() * 6.3, d = 1.7 + r() ** 1.5 * 8; x = Math.cos(a) * d; z = Math.sin(a) * d; } while (Math.abs(x) < 1.65 && Math.abs(z) < 1.65);
    m.position.set(x, -0.06, z); m.rotation.set((r() - 0.5) * 0.6, r() * 6.3, 0); m.scale.set(1, 0.08 + r() * 0.16, 1); c.setHSL(0.22 + r() * 0.08, 0.45, 0.15 + r() * 0.18);
  });
  // Arching fronds, used for ferns on the ground and crowns on the palms.
  const frond = new THREE.PlaneGeometry(1, 0.3, 14, 2).translate(0.5, 0, 0).rotateX(-Math.PI / 2), fp = frond.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), w = Math.sin(Math.min(1, x * 1.04) * Math.PI) ** 0.6 * (i % 2 ? 1 : 0.55), z = fp.getZ(i);
    fp.setXYZ(i, x * (1 - 0.18 * x), 0.62 * x - 0.85 * x * x - Math.abs(z) * 0.5, z * w);
  }
  frond.computeVertexNormals();
  const leaf = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 });
  const plants = Array.from({ length: 34 }, (_, i) => { const a = (i / 34) * 6.283 + r() * 0.15, d = 4 + r() * 4.5; return { x: Math.cos(a) * d, z: Math.sin(a) * d, s: 0.7 + r() * 0.9 }; }).filter((p) => !(p.x > 0.5 && Math.abs(p.z + 0.6) < 2 && p.x < 5.5) && !(p.x < 0 && p.z > 2 && Math.hypot(p.x, p.z) < 7));
  scatter(frond, leaf, plants.length * 11, (i) => {
    const p = plants[Math.floor(i / 11)], k = i % 11;
    m.position.set(p.x, -0.05, p.z); m.rotation.set(0, k * 0.571 + p.s * 9, 0.25 + (k % 3) * 0.28, 'YXZ'); m.scale.setScalar(p.s * (0.8 + (k % 4) * 0.1)); c.setHSL(0.27 + (k % 3) * 0.015, 0.55, 0.16 + (k % 4) * 0.035);
  }, true);
  const palms = Array.from({ length: 15 }, (_, i) => { const a = 2.5 + (i / 15) * 4.6, d = 7 + r() * 5; return { x: Math.cos(a) * d, z: Math.sin(a) * d, h: 4 + r() * 3 }; });
  scatter(new THREE.CylinderGeometry(0.1, 0.19, 1, 9).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), palms.length, (i) => { const p = palms[i]; m.position.set(p.x, -0.1, p.z); m.scale.set(1, p.h, 1); c.setHSL(0.08, 0.3, 0.2); }, true);
  scatter(frond, leaf, palms.length * 13, (i) => {
    const p = palms[Math.floor(i / 13)], k = i % 13;
    m.position.set(p.x, p.h - 0.15, p.z); m.rotation.set(0, k * 0.483, 0.1 + (k % 3) * 0.2, 'YXZ'); m.scale.setScalar(2.3 + (k % 3) * 0.25); c.setHSL(0.25, 0.5, 0.15 + (k % 4) * 0.03);
  }, true);
  scatter(new THREE.DodecahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), 26, () => {
    const a = r() * 6.3, d = 2.7 + r() * 5, s = 0.06 + r() * 0.2; m.position.set(Math.cos(a) * d, -0.04, Math.sin(a) * d); m.rotation.set(r() * 3, r() * 3, 0); m.scale.set(s * 1.4, s * 0.8, s); c.setHSL(0.2, 0.06, 0.3 + r() * 0.12);
  }, true);
  return g;
}
