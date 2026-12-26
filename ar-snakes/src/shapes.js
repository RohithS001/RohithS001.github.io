// Turns a list of soft, overlapping limbs into one smooth skinned mesh.
// Each limb is a tapered capsule: { a, b, ra, rb, bone, k }.
import * as THREE from '../vendor/three.module.js';

function limbDistance(l, x, y, z) {
  const px = x - l.a[0], py = y - l.a[1], pz = z - l.a[2];
  let t = (px * l.dx + py * l.dy + pz * l.dz) / l.len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = px - l.dx * t, qy = py - l.dy * t, qz = pz - l.dz * t;
  return Math.sqrt(qx * qx + qy * qy + qz * qz) - (l.ra + (l.rb - l.ra) * t);
}

export function buildSkin(limbs, boneCount, cell, blend = 0.035) {
  limbs = limbs.map((l) => {
    const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], dz = l.b[2] - l.a[2];
    return { k: 0.06, ...l, dx, dy, dz, len2: dx * dx + dy * dy + dz * dz || 1e-9 };
  });
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const l of limbs) for (let i = 0; i < 3; i++) {
    lo[i] = Math.min(lo[i], l.a[i] - l.ra, l.b[i] - l.rb);
    hi[i] = Math.max(hi[i], l.a[i] + l.ra, l.b[i] + l.rb);
  }
  const n = lo.map((v, i) => { lo[i] = v - 2 * cell; return Math.ceil((hi[i] - lo[i]) / cell) + 3; });
  const field = (x, y, z) => {
    let d = 1e9;
    for (const l of limbs) {
      const e = limbDistance(l, x, y, z);
      const h = Math.max(l.k - Math.abs(d - e), 0) / l.k;
      d = Math.min(d, e) - h * h * l.k * 0.25;
    }
    return d;
  };

  const [nx, ny, nz] = n, sx = 1, sy = nx, sz = nx * ny;
  const grid = new Float32Array(nx * ny * nz);
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let x = 0; x < nx; x++, i++) {
    grid[i] = field(lo[0] + x * cell, lo[1] + j * cell, lo[2] + k * cell);
  }

  // Surface nets: one vertex per cell the surface passes through.
  const at = new Int32Array(grid.length).fill(-1), pos = [], index = [];
  const corner = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = i + j * sy + k * sz;
    let inside = 0;
    for (let q = 0; q < 8; q++) if (grid[c + corner[q]] < 0) inside++;
    if (inside === 0 || inside === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (let q = 0; q < 8; q++) for (let b = 1; b < 8; b <<= 1) {
      if (q & b) continue;
      const v0 = grid[c + corner[q]], v1 = grid[c + corner[q | b]];
      if (v0 < 0 === v1 < 0) continue;
      const t = v0 / (v0 - v1);
      x += (q & 1) + (b === 1 ? t : 0); y += ((q >> 1) & 1) + (b === 2 ? t : 0); z += (q >> 2) + (b === 4 ? t : 0);
      m++;
    }
    at[c] = pos.length / 3;
    pos.push(lo[0] + (i + x / m) * cell, lo[1] + (j + y / m) * cell, lo[2] + (k + z / m) * cell);
  }
  const quad = (a, b, c, d, flip) => (flip ? index.push(a, c, b, b, c, d) : index.push(a, b, c, b, d, c));
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const c = i + j * sy + k * sz, s = grid[c] < 0;
    if (s !== grid[c + sx] < 0) quad(at[c - sy - sz], at[c - sz], at[c - sy], at[c], !s);
    if (s !== grid[c + sy] < 0) quad(at[c - sx - sz], at[c - sx], at[c - sz], at[c], !s);
    if (s !== grid[c + sz] < 0) quad(at[c - sx - sy], at[c - sy], at[c - sx], at[c], !s);
  }

  const count = pos.length / 3, nor = new Float32Array(pos.length), h = cell * 0.5;
  const skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4), near = new Float32Array(boneCount);
  for (let v = 0; v < count; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const gx = field(x + h, y, z) - field(x - h, y, z), gy = field(x, y + h, z) - field(x, y - h, z), gz = field(x, y, z + h) - field(x, y, z - h);
    const g = Math.hypot(gx, gy, gz) || 1;
    nor.set([gx / g, gy / g, gz / g], v * 3);
    near.fill(1e9);
    for (const l of limbs) near[l.bone] = Math.min(near[l.bone], limbDistance(l, x, y, z));
    const best = [...near.keys()].sort((a, b) => near[a] - near[b]).slice(0, 4);
    const w = best.map((b) => Math.exp((near[best[0]] - near[b]) / blend)), sum = w.reduce((a, b) => a + b);
    best.forEach((b, i) => { skinIndex[v * 4 + i] = b; skinWeight[v * 4 + i] = w[i] / sum; });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geo.setIndex(index);
  return geo;
}

// bones: [{ name, parent, at: [x, y, z] }], positions in the model's own space.
export function rig(geo, material, bones) {
  const made = bones.map((b) => Object.assign(new THREE.Bone(), { name: b.name }));
  const mesh = new THREE.SkinnedMesh(geo, material);
  bones.forEach((b, i) => {
    const p = b.parent == null ? null : bones[b.parent];
    made[i].position.set(...b.at.map((v, a) => v - (p ? p.at[a] : 0)));
    (p ? made[b.parent] : mesh).add(made[i]);
  });
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(made));
  mesh.frustumCulled = false;
  return { mesh, bones: Object.fromEntries(made.map((b) => [b.name, b])) };
}

// Pebbled skin without UVs: projects a height map from three sides.
export function triplanarBump(material, map, tiles, strength) {
  material.bumpMap = map;
  material.onBeforeCompile = (s) => {
    s.uniforms.uTiles = { value: tiles };
    s.uniforms.uStrength = { value: strength };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vRestN; uniform float uTiles; uniform float uStrength;')
      .replace('#include <bumpmap_pars_fragment>', `
        uniform sampler2D bumpMap;
        float skinHeight(vec3 q) {
          vec3 w = pow(abs(normalize(vRestN)), vec3(4.0)); w /= w.x + w.y + w.z;
          vec3 p = q * uTiles;
          return texture2D(bumpMap, p.zy).r * w.x + texture2D(bumpMap, p.xz).r * w.y + texture2D(bumpMap, p.xy).r * w.z;
        }
        vec3 bumpSkin(vec3 pos, vec3 n, float face) {
          float h = skinHeight(vRest);
          vec2 d = vec2(skinHeight(vRest + dFdx(vRest)) - h, skinHeight(vRest + dFdy(vRest)) - h) * uStrength;
          vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx);
          float det = dot(sx, r1) * face;
          return normalize(abs(det) * n - sign(det) * (d.x * r1 + d.y * r2));
        }`)
      .replace('#include <normal_fragment_maps>', 'normal = bumpSkin(-vViewPosition, normal, faceDirection);')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.55 + 0.6 * skinHeight(vRest);');
  };
  return material;
}
