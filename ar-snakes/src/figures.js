import * as THREE from '../vendor/three.module.js';
import { buildSkin, rig, triplanarBump } from './shapes.js';
import { pebbleHeight } from './textures.js';

const both = (l) => [1, -1].map((s) => ({ ...l, a: [l.a[0], l.a[1], l.a[2] * s], b: [l.b[0], l.b[1], l.b[2] * s], bone: Array.isArray(l.bone) ? l.bone[s > 0 ? 0 : 1] : l.bone }));

// Paints each vertex from its resting position.
function paint(geo, pick) {
  const p = geo.attributes.position, out = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { pick(c, p.getX(i), p.getY(i), p.getZ(i), geo.attributes.normal.getY(i)); out.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
}

export class Dino {
  constructor() {
    const B = { body: 0, neck: 1, head: 2, jaw: 3, tail1: 4, tail2: 5, tail3: 6, legL: 7, legR: 8, shinL: 9, shinR: 10, armL: 11, armR: 12 };
    const limbs = [
      { a: [-0.1, 1.27, 0], b: [0.5, 1.4, 0], ra: 0.27, rb: 0.24, bone: B.body, k: 0.1 },
      { a: [0.1, 1.15, 0], b: [0.45, 1.24, 0], ra: 0.24, rb: 0.2, bone: B.body, k: 0.1 },
      { a: [0.52, 1.46, 0], b: [0.72, 1.7, 0], ra: 0.2, rb: 0.155, bone: B.neck, k: 0.12 },
      { a: [0.72, 1.7, 0], b: [0.9, 1.88, 0], ra: 0.155, rb: 0.14, bone: B.neck, k: 0.08 },
      ...both({ a: [0.93, 1.93, 0.045], b: [1.1, 1.93, 0.05], ra: 0.1, rb: 0.085, bone: B.head, k: 0.05 }),
      ...both({ a: [1.08, 1.92, 0.03], b: [1.42, 1.885, 0.022], ra: 0.085, rb: 0.055, bone: B.head, k: 0.04 }),
      ...both({ a: [1.05, 2.01, 0.075], b: [1.2, 1.985, 0.06], ra: 0.034, rb: 0.02, bone: B.head, k: 0.025 }),
      ...both({ a: [1.4, 1.915, 0.022], b: [1.45, 1.89, 0.018], ra: 0.036, rb: 0.03, bone: B.head, k: 0.03 }),
      ...both({ a: [0.96, 1.8, 0.05], b: [1.38, 1.735, 0.02], ra: 0.058, rb: 0.034, bone: B.jaw, k: 0.02 }),
      { a: [-0.2, 1.28, 0], b: [-0.75, 1.27, 0], ra: 0.23, rb: 0.15, bone: B.tail1, k: 0.1 },
      { a: [-0.75, 1.27, 0], b: [-1.3, 1.33, 0], ra: 0.15, rb: 0.08, bone: B.tail2, k: 0.05 },
      { a: [-1.3, 1.33, 0], b: [-1.95, 1.48, 0], ra: 0.08, rb: 0.014, bone: B.tail3, k: 0.03 },
      ...both({ a: [-0.05, 1.2, 0.17], b: [0.17, 0.76, 0.22], ra: 0.2, rb: 0.1, bone: [B.legL, B.legR], k: 0.08 }),
      ...both({ a: [0.17, 0.76, 0.22], b: [-0.13, 0.36, 0.22], ra: 0.105, rb: 0.052, bone: [B.shinL, B.shinR], k: 0.04 }),
      ...both({ a: [-0.13, 0.36, 0.22], b: [0, 0.075, 0.22], ra: 0.052, rb: 0.052, bone: [B.shinL, B.shinR], k: 0.03 }),
      ...[-0.1, 0, 0.1].flatMap((o) => both({ a: [0, 0.055, 0.22 + o * 0.2], b: [0.23 - Math.abs(o) * 0.5, 0.032, 0.22 + o], ra: 0.045, rb: 0.026, bone: [B.shinL, B.shinR], k: 0.03 })),
      ...both({ a: [0.58, 1.26, 0.17], b: [0.67, 1.1, 0.2], ra: 0.05, rb: 0.034, bone: [B.armL, B.armR], k: 0.04 }),
      ...both({ a: [0.67, 1.1, 0.2], b: [0.78, 1.13, 0.19], ra: 0.032, rb: 0.02, bone: [B.armL, B.armR], k: 0.02 }),
    ];
    const geo = buildSkin(limbs, 13, 0.02);
    const back = new THREE.Color(0x3d4a24), side = new THREE.Color(0x8a7a3c), belly = new THREE.Color(0xd9c690), dark = new THREE.Color(0x1d2412);
    paint(geo, (c, x, y, z, ny) => {
      const wobble = Math.sin(x * 9 + z * 6) * 0.12 + Math.sin(y * 17 + x * 5) * 0.08;
      c.copy(side).lerp(back, THREE.MathUtils.smoothstep(ny + wobble, -0.15, 0.6)).lerp(belly, THREE.MathUtils.smoothstep(-ny + wobble * 0.5, 0.25, 0.8));
      const stripe = Math.sin(x * 21 + Math.sin(y * 7) * 1.6);
      if (ny > -0.2 && y > 0.8) c.lerp(dark, THREE.MathUtils.smoothstep(stripe, 0.35, 0.9) * 0.65);
    });
    const skin = triplanarBump(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), pebbleHeight(), 3.2, 0.012);
    skin.bumpMap.wrapS = skin.bumpMap.wrapT = THREE.RepeatWrapping;
    const { mesh, bones } = rig(geo, skin, [
      { name: 'body', at: [0, 1.25, 0] }, { name: 'neck', parent: 0, at: [0.5, 1.45, 0] }, { name: 'head', parent: 1, at: [0.9, 1.9, 0] }, { name: 'jaw', parent: 2, at: [0.95, 1.82, 0] },
      { name: 'tail1', parent: 0, at: [-0.25, 1.28, 0] }, { name: 'tail2', parent: 4, at: [-0.75, 1.27, 0] }, { name: 'tail3', parent: 5, at: [-1.3, 1.33, 0] },
      { name: 'legL', at: [-0.05, 1.2, 0.17] }, { name: 'legR', at: [-0.05, 1.2, -0.17] }, { name: 'shinL', parent: 7, at: [0.17, 0.76, 0.22] }, { name: 'shinR', parent: 8, at: [0.17, 0.76, -0.22] },
      { name: 'armL', parent: 0, at: [0.58, 1.26, 0.17] }, { name: 'armR', parent: 0, at: [0.58, 1.26, -0.17] },
    ]);
    mesh.castShadow = mesh.receiveShadow = true;
    this.mesh = mesh; this.b = bones; this.roar = 0; this.goal = 0;
    this.base = Object.fromEntries(Object.entries(bones).map(([k, b]) => [k, b.position.clone()]));

    const stick = (bone, m, x, y, z) => { const o = { head: [0.9, 1.9, 0], jaw: [0.95, 1.82, 0] }[bone]; m.position.set(x - o[0], y - o[1], z); bones[bone].add(m); return m; };
    const ivory = new THREE.MeshStandardMaterial({ color: 0xf3ead2, roughness: 0.35 });
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const x = 1.42 - i * 0.034, long = 0.03 + 0.014 * Math.sin(i * 2.1);
      stick('head', new THREE.Mesh(new THREE.ConeGeometry(0.0075, long, 7).rotateX(Math.PI), ivory), x, 1.838 - i * 0.0005, s * (0.05 + i * 0.0045));
      if (i < 8) stick('jaw', new THREE.Mesh(new THREE.ConeGeometry(0.006, long * 0.75, 7), ivory), x - 0.05, 1.778 + i * 0.006, s * (0.034 + i * 0.0045));
    }
    const amber = new THREE.MeshPhysicalMaterial({ color: 0xffa51f, emissive: 0x7a3300, roughness: 0.08, clearcoat: 1 }), black = new THREE.MeshBasicMaterial({ color: 0 });
    for (const s of [-1, 1]) {
      stick('head', new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 14), amber), 1.115, 1.968, s * 0.112);
      const slit = stick('head', new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 12), black), 1.121, 1.968, s * 0.13); slit.scale.set(0.22, 0.72, 0.36);
    }
    const tongue = stick('jaw', new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.24, 4, 12).rotateZ(Math.PI / 2 - 0.14).scale(1, 0.4, 1), new THREE.MeshStandardMaterial({ color: 0xa8434d, roughness: 0.35 })), 1.17, 1.8, 0);
    tongue.name = 'tongue';
  }

  update(t, dt) {
    this.roar += (this.goal - this.roar) * Math.min(1, dt * 3);
    const r = this.roar, b = this.b, s = Math.sin, shake = r * s(t * 34) * 0.015;
    b.body.position.y = this.base.body.y + 0.012 * s(t * 1.6) - 0.09 * r;
    b.body.rotation.z = 0.015 * s(t * 1.6) - 0.1 * r;
    b.neck.rotation.z = 0.05 * s(t * 1.1) - 0.3 * r; b.neck.rotation.y = 0.16 * s(t * 0.5) * (1 - r);
    b.head.rotation.z = 0.05 * s(t * 1.1 + 1) + 0.22 * r + shake; b.head.rotation.y = 0.24 * s(t * 0.5 + 0.6) * (1 - r) + shake;
    b.jaw.rotation.z = -0.05 - 0.03 * s(t * 1.6) - 0.5 * r;
    b.tail1.rotation.y = 0.12 * s(t * 0.9); b.tail2.rotation.y = 0.18 * s(t * 0.9 - 0.7); b.tail3.rotation.y = 0.26 * s(t * 0.9 - 1.4);
    b.tail1.rotation.z = 0.1 * r;
    b.armL.rotation.z = 0.15 * s(t * 2) + 0.4 * r; b.armR.rotation.z = 0.15 * s(t * 2 + 1) + 0.4 * r;
  }
}

let personGeo;
export class Person {
  constructor(color) {
    const limbs = [
      { a: [0, 0.98, 0.06], b: [0, 0.98, -0.06], ra: 0.115, rb: 0.115, bone: 0 },
      { a: [0, 1.05, 0], b: [0, 1.3, 0], ra: 0.115, rb: 0.125, bone: 0, k: 0.09 },
      { a: [0, 1.38, 0.12], b: [0, 1.38, -0.12], ra: 0.075, rb: 0.075, bone: 0, k: 0.1 },
      { a: [0, 1.42, 0], b: [0.01, 1.53, 0], ra: 0.05, rb: 0.048, bone: 1, k: 0.03 },
      { a: [0.02, 1.61, 0], b: [0.005, 1.68, 0], ra: 0.078, rb: 0.093, bone: 1, k: 0.03 },
      ...both({ a: [0, 0.92, 0.085], b: [0.01, 0.5, 0.09], ra: 0.092, rb: 0.062, bone: [2, 3], k: 0.03 }),
      ...both({ a: [0.01, 0.5, 0.09], b: [-0.01, 0.1, 0.09], ra: 0.062, rb: 0.045, bone: [4, 5], k: 0.02 }),
      ...both({ a: [-0.02, 0.05, 0.09], b: [0.13, 0.04, 0.1], ra: 0.05, rb: 0.04, bone: [4, 5], k: 0.02 }),
      ...both({ a: [0, 1.38, 0.18], b: [0, 1.12, 0.225], ra: 0.053, rb: 0.042, bone: [6, 7], k: 0.03 }),
      ...both({ a: [0, 1.12, 0.225], b: [0.05, 0.9, 0.235], ra: 0.041, rb: 0.032, bone: [6, 7], k: 0.02 }),
      ...both({ a: [0.05, 0.9, 0.235], b: [0.07, 0.83, 0.235], ra: 0.036, rb: 0.03, bone: [6, 7], k: 0.02 }),
    ];
    personGeo ??= buildSkin(limbs, 8, 0.018, 0.012);
    const geo = personGeo.clone(), shirt = new THREE.Color(color), skin = new THREE.Color(0xa9714b), hair = new THREE.Color(0x17110d), jeans = new THREE.Color(0x26324a), shoe = new THREE.Color(0xf2f2ee);
    paint(geo, (c, x, y, z) => c.copy(y < 0.1 ? shoe : y < 0.99 && Math.abs(z) < 0.19 ? jeans : y > 1.665 - Math.max(0, -x) * 1.5 + Math.max(0, x) * 0.7 ? hair : y > 1.46 || (Math.abs(z) > 0.185 && y < 1.2) ? skin : shirt));
    const { mesh, bones } = rig(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), [
      { name: 'body', at: [0, 1, 0] }, { name: 'head', parent: 0, at: [0, 1.47, 0] }, { name: 'legL', at: [0, 0.92, 0.085] }, { name: 'legR', at: [0, 0.92, -0.085] },
      { name: 'shinL', parent: 2, at: [0.01, 0.5, 0.09] }, { name: 'shinR', parent: 3, at: [0.01, 0.5, -0.09] }, { name: 'armL', parent: 0, at: [0, 1.38, 0.18] }, { name: 'armR', parent: 0, at: [0, 1.38, -0.18] },
    ]);
    mesh.castShadow = mesh.receiveShadow = true;
    const ink = new THREE.MeshStandardMaterial({ color: 0x120c08, roughness: 0.2 });
    for (const z of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), ink); e.scale.set(0.6, 1.25, 1); e.position.set(0.093, 0.185, z * 0.033); bones.head.add(e); }
    this.mesh = mesh; this.b = bones; this.walk = 0; this.scare = 0;
  }

  update(t, dt, walking, scared) {
    this.walk += ((walking ? 1 : 0) - this.walk) * Math.min(1, dt * 8);
    this.scare += ((scared ? 1 : 0) - this.scare) * Math.min(1, dt * 5);
    const s = Math.sin(t * 7.5) * this.walk, b = this.b, q = this.scare;
    b.legL.rotation.z = s * 0.5; b.legR.rotation.z = -s * 0.5;
    b.shinL.rotation.z = -Math.max(0, -Math.cos(t * 7.5)) * 0.8 * this.walk; b.shinR.rotation.z = -Math.max(0, Math.cos(t * 7.5)) * 0.8 * this.walk;
    b.armL.rotation.z = -s * 0.45 + q * 2.5; b.armR.rotation.z = s * 0.45 + q * 2.5;
    b.armL.rotation.x = -q * 0.35; b.armR.rotation.x = q * 0.35;
    b.body.position.y = 1 + 0.004 * Math.sin(t * 2); b.head.rotation.z = q * 0.25; b.head.rotation.y = 0.12 * Math.sin(t * 0.7);
  }
}
