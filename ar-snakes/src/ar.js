// Plays the game on a real floor. The phone's own position says where the player stands.
import * as THREE from '../vendor/three.module.js';
import { SIZE, squareAt } from './rules.js';
import { SQUARE, cellAt } from './board.js';

const REACH = 0.25; // metres a phone is held in front of the body
const DWELL = 0.7;  // seconds to stand on a square before it counts

export async function arSupported() {
  try { return !!(await navigator.xr?.isSessionSupported('immersive-ar')); } catch { return false; }
}

export class FloorAR {
  // tell({ placing, distance, onBoard, fps }) updates the screen; report(square) goes to the rules.
  constructor({ scene, renderer, board, scale, overlay, report, tell, ended }) {
    Object.assign(this, { scene, renderer, board, scale, overlay, report, tell, ended });
    this.reticle = new THREE.Group();
    const side = SIZE * SQUARE, edge = new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.9 });
    for (const [w, d, x, z] of [[side, 0.03, 0, side / 2], [side, 0.03, 0, -side / 2], [0.03, side, side / 2, 0], [0.03, side, -side / 2, 0]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.01, d), edge); m.position.set(x, 0, z); this.reticle.add(m);
    }
    this.reticle.add(new THREE.Mesh(new THREE.PlaneGeometry(side, side).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.14, depthWrite: false })));
    const start = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32).rotateX(-Math.PI / 2), edge); start.position.set(-side / 2 + SQUARE / 2, 0.006, side / 2 - SQUARE / 2); this.reticle.add(start);
    this.reticle.scale.setScalar(scale); this.reticle.visible = false;
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.38 }));
    this.shadow.position.y = -0.004; this.shadow.receiveShadow = true;
    this.still = 0; this.frames = 0; this.clock = 0;
  }

  async start() {
    const { renderer, overlay } = this;
    const session = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test', 'local-floor'], optionalFeatures: ['dom-overlay', 'anchors'], domOverlay: { root: overlay } });
    this.session = session;
    session.addEventListener('end', () => this.finish());
    this.noTap = (e) => e.preventDefault();
    overlay.querySelectorAll('.panel').forEach((el) => el.addEventListener('beforexrselect', this.noTap));
    session.addEventListener('select', () => this.place());
    renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
    await renderer.xr.setSession(session);
    const viewer = await session.requestReferenceSpace('viewer');
    this.hits = await session.requestHitTestSource({ space: viewer });
    this.scene.add(this.reticle); this.board.group.add(this.shadow);
    this.board.group.scale.setScalar(this.scale);
    this.move();
  }

  // Lets the players pick a new spot without losing the game.
  move() { this.placing = true; this.board.group.visible = false; this.anchor?.delete?.(); this.anchor = null; this.tell({ placing: true, found: false }); }

  async place() {
    if (!this.placing || !this.hit) return;
    this.placing = false; this.reticle.visible = false;
    const b = this.board.group, hit = this.hit;
    b.position.copy(this.reticle.position); b.quaternion.copy(this.reticle.quaternion); b.visible = true; b.updateMatrixWorld();
    this.tell({ placing: false });
    try {
      // An anchor lets the phone correct the board's position as it learns the room.
      const anchor = await hit.createAnchor?.();
      if (anchor && !this.placing) { this.anchor = anchor; this.offset = null; }
    } catch { /* the board still works, but may drift more */ }
  }

  show(game) { this.game = game; this.still = 0; }

  update(t, dt, frame) {
    if (!frame) return;
    const space = this.renderer.xr.getReferenceSpace(), view = frame.getViewerPose(space);
    this.frames++; this.clock += dt;
    if (this.clock > 1) { this.fps = Math.round(this.frames / this.clock); this.frames = this.clock = 0; }
    if (!view) { this.tell({ lost: true }); return; }
    const { position: p, orientation: o } = view.transform, cam = new THREE.Vector3(p.x, p.y, p.z);
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(o.x, o.y, o.z, o.w));
    // Looking straight down, the top of the phone points forward instead.
    if (Math.hypot(ahead.x, ahead.z) < 0.35) ahead.set(0, 1, 0).applyQuaternion(new THREE.Quaternion(o.x, o.y, o.z, o.w));
    ahead.y = 0; ahead.normalize();

    if (this.placing) {
      const hit = this.hits && frame.getHitTestResults(this.hits)[0], pose = hit?.getPose(space);
      const normal = pose && new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().copy(pose.transform.orientation));
      const flat = pose && normal.y > 0.9 && pose.transform.position.y < p.y - 0.5;
      this.hit = flat ? hit : null; this.reticle.visible = !!flat;
      if (flat) { this.reticle.position.copy(pose.transform.position); this.reticle.rotation.set(0, Math.atan2(-ahead.x, -ahead.z), 0); }
      this.tell({ placing: true, found: !!flat });
      return;
    }
    const b = this.board.group;
    if (this.anchor && frame.trackedAnchors?.has(this.anchor)) {
      const pose = frame.getPose(this.anchor.anchorSpace, space);
      if (pose) {
        const m = new THREE.Matrix4().fromArray(pose.transform.matrix);
        this.offset ??= m.clone().invert().multiply(new THREE.Matrix4().compose(b.position, b.quaternion, new THREE.Vector3(1, 1, 1)));
        const s = new THREE.Vector3(); m.multiply(this.offset).decompose(b.position, b.quaternion, s);
      }
    }
    b.updateMatrixWorld();
    const feet = b.worldToLocal(cam.addScaledVector(ahead, -REACH)), { col, row } = cellAt(feet.x, feet.z), square = squareAt(col, row);
    let distance = null;
    if (this.game?.target != null) {
      const goal = this.board.target.position;
      distance = Math.hypot(goal.x - feet.x, goal.z - feet.z) * this.scale;
      this.still = square === this.game.target ? this.still + dt : 0;
      if (this.still > DWELL) { this.still = 0; this.report(square); }
    }
    this.tell({ placing: false, distance, square, fps: this.fps });
  }

  finish() {
    this.overlay.querySelectorAll('.panel').forEach((el) => el.removeEventListener('beforexrselect', this.noTap));
    this.renderer.xr.enabled = false;
    this.reticle.removeFromParent(); this.shadow.removeFromParent();
    const b = this.board.group; b.position.set(0, 0, 0); b.quaternion.identity(); b.scale.setScalar(1); b.visible = true;
    this.ended();
  }
}
