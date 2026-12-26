import * as THREE from '../vendor/three.module.js';
import { canvasTexture } from './textures.js';

const PIPS = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [0, 2], [2, 2], [1, 1]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] };
// Box faces are ordered +x -x +y -y +z -z; opposite faces add up to 7.
const FACES = [2, 5, 1, 6, 3, 4];
const TURN = { 1: [0, 0], 6: [Math.PI, 0], 3: [-Math.PI / 2, 0], 4: [Math.PI / 2, 0], 2: [0, Math.PI / 2], 5: [0, -Math.PI / 2] };

export class Die {
  constructor() {
    const mats = FACES.map((n) => new THREE.MeshStandardMaterial({ roughness: 0.35, map: canvasTexture(128, 128, (g) => {
      g.fillStyle = '#fff8e6'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#d8bf8a'; g.lineWidth = 8; g.strokeRect(0, 0, 128, 128);
      g.fillStyle = n === 1 ? '#c1272d' : '#2a1a10';
      for (const [x, y] of PIPS[n]) { g.beginPath(); g.arc(32 + x * 32, 32 + y * 32, n === 1 ? 18 : 12, 0, 7); g.fill(); }
    }, { color: true }) }));
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), mats);
    this.mesh.castShadow = true; this.mesh.visible = false; this.age = 9;
  }

  throwAt(from, n) {
    this.age = 0; this.mesh.visible = true; this.from = from.clone();
    const [x, z] = TURN[n]; this.end = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0, z));
  }

  update(dt) {
    if (this.age > 6) { this.mesh.visible = false; return; }
    this.age += dt;
    const q = Math.min(1, this.age / 1.05), left = 1 - q, bounce = Math.abs(Math.cos(q * q * Math.PI * 2.5)) * left * 0.75;
    this.mesh.position.set(this.from.x + 0.1 * left, 0.09 + bounce, this.from.z + 0.55 - 0.6 * left);
    this.mesh.quaternion.setFromEuler(new THREE.Euler(left * 11, left * 7, left * 9)).premultiply(new THREE.Quaternion()).multiply(this.end);
    this.mesh.scale.setScalar(this.age > 5.6 ? Math.max(0.01, (6 - this.age) / 0.4) : 1);
  }
}
