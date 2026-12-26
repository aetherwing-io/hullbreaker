import { THREE } from '../shared.js';
import { Mesher, ACID } from '../mesher.js';
import { surface } from '../materials.js';
import { when } from '../events.js';

// Building blocks for small machines. Local space: x forward, y up, z toward
// the camera. Bodies are painted meshes; legs are two-bone chains whose feet
// stay planted while the body moves over them.
const FLAT = { bends: [], span: () => ({ x: 0, px: 0, pz: 0, c: 1, s: 0 }), mitre: (x, y, d, o) => o.set(x, y, d) };
export const IVORY = [1.05, 1.08, .92], DARK = [.7, .75, .75];
export function mesher(uvk = 5) { const m = new Mesher(FLAT); m.uvk = uvk; m.at(0, 0, 0); return m; }
export const build = (m, view, o) => m.build(view.mats, o);

// Build a part once and hand out copies that share its geometry. fn() returns a Mesher.
const KIT = new Map();
export function once(key, view, fn, o) { let g = KIT.get(key); if (!g) KIT.set(key, g = build(fn(), view, o)); return g.clone(); }

// Skin a body from cross-sections along x: [x, y, half height, half width, squareness 2..6].
export function loft(m, k, rings, o = {}) {
  const N = o.around || 12, lo = o.lo ?? .42;
  const rows = rings.map(([x, y, h, w, p = 2]) => Array.from({ length: N + 1 }, (_, j) => {
    const a = j / N * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), r = (Math.abs(c) ** p + Math.abs(q) ** p) ** (-1 / p); return [x, y + q * r * h, c * r * w];
  }));
  return m.grid(k, rows, { hue: o.hue || IVORY, flip: true, wrap: true, tint: o.tint ?? 1, shade: (r, j) => lo + (1.12 - lo) * (.5 + .5 * Math.sin(j / N * Math.PI * 2)) * (o.rib && r % o.rib === 0 ? .6 : 1) });
}
// A slab of armor facing forward (+x): outline in [z, y], from x0 to x1.
export function prow(m, k, pts, x, y, d0, d1, b, o = {}) { m.at(x, y, 0, 0, 1, Math.PI / 2); m.plate(k, pts.map(([z, h]) => [-z, h]).reverse(), d0, d1, b, { hue: IVORY, ...o }); m.at(0, 0, 0); return m; }

// An armored shell: half an egg, ridged into plates. a = half length, b = height, c = half width.
export function shell(m, k, a, b, c, o = {}) {
  const S = o.seg || 6, N = o.around || 10, gap = o.gap ?? .06;
  for (let i = 0; i < S; i++) {
    const t0 = i / S, t1 = (i + 1) / S - gap / S * 1.4, row = [];
    for (const [t, g] of [[t0, 1.0 - .02], [t0 + .02, 1.05], [t1 - .02, 1.0], [t1, .93]]) {
      const u = -1 + 2 * t, r = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** (o.pow || 2.2))) * g;
      row.push(Array.from({ length: N + 1 }, (_, j) => { const q = -.18 + (Math.PI + .36) * j / N; return [u * a, Math.sin(q) * b * r + (o.y || 0) + (o.arch || 0) * (1 - u * u), Math.cos(q) * c * r]; }));
    }
    m.grid(k, row, { hue: o.hue || IVORY, flip: o.flip ?? true, tint: 1, shade: (r2, j) => .55 + .55 * Math.sin(Math.PI * j / N) });
  }
  return m;
}
export function orb(m, r, x, y, z, hue = ACID, power = 3, k = 'glow') {
  const P = [], n = 7; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; P.push(Array.from({ length: 11 }, (_, j) => { const b = j / 10 * Math.PI * 2; return [x + Math.cos(a) * Math.cos(b) * r, y + Math.sin(a) * r, z - Math.cos(a) * Math.sin(b) * r]; })); }
  return m.grid(k, P, { hue: hue.map(q => q * power) });
}

// A pool of bone meshes for legs, drawn as separate small groups.
export class Limb {
  constructor(view, l1, l2, w = .07, o = {}) {
    this.l1 = l1; this.l2 = l2; this.g = new THREE.Group();
    const key = ['limb', l1, l2, w, o.k, o.k1].join();
    this.a = once(key + 'a', view, () => Limb.upper(l1, w, o)); this.b = once(key + 'b', view, () => Limb.lower(l2, w)); this.g.add(this.a, this.b);
  }
  static upper(l1, w, o) {
    const a = mesher(7);
    a.box(o.k1 || 'plate_dark', 0, -w, -w, l1, w, w, w * .5, { hue: DARK, tint: 1.6 }); a.at(0, 0, 0); a.lathe('bronze', [[w * 1.5, -w * 1.1], [w * 1.5, w * 1.1], [w, w * 1.5], [0, w * 1.5]], 9);
    a.at(l1 * .5, w * .6, 0); a.plate(o.k || 'bone', [[-l1 * .36, -w * .4], [l1 * .36, -w * .5], [l1 * .42, w * .4], [l1 * .2, w * 1.3], [-l1 * .3, w * 1.1]], -w * 1.4, w * 1.5, w * .35, { hue: IVORY });
    return a;
  }
  static lower(l2, w) {
    const b = mesher(7);
    b.poly('bone', [[0, -w * 1.1, w * .7], [l2, -.012, .02], [l2, .012, .02], [0, w * 1.1, w * .7]], { hue: IVORY });
    b.poly('bone', [[0, w * 1.1, w * .7], [l2, .012, .02], [l2, .012, -.02], [0, w * 1.1, -w * .7]], { hue: IVORY, tint: 1.5 });
    b.poly('plate_dark', [[0, -w * 1.1, -w * .7], [l2, -.012, -.02], [l2, -.012, .02], [0, -w * 1.1, w * .7]]);
    b.lathe('bronze', [[w * 1.35, -w * 1.1], [w * 1.35, w * 1.1], [w * .8, w * 1.4], [0, w * 1.4]], 9);
    return b;
  }
  // Solve from hip (x, y) to foot (fx, fy); knee bends toward `bend` (+1/-1).
  pose(x, y, z, fx, fy, fz, bend = 1) {
    let dx = fx - x, dy = fy - y; const dz = fz - z, d = Math.min(this.l1 + this.l2 - .01, Math.max(Math.abs(this.l1 - this.l2) + .01, Math.hypot(dx, dy)));
    const base = Math.atan2(dy, dx), c = (this.l1 ** 2 + d * d - this.l2 ** 2) / (2 * this.l1 * d), k = Math.acos(Math.max(-1, Math.min(1, c))) * bend, a = base + k;
    const kx = x + Math.cos(a) * this.l1, ky = y + Math.sin(a) * this.l1, e = Math.atan2(fy - ky, fx - kx);
    this.a.position.set(x, y, z); this.a.rotation.set(0, 0, a); this.b.position.set(kx, ky, z + dz * .5); this.b.rotation.set(0, 0, e);
  }
}
// Foot position for a leg in a walk: planted for most of the cycle, then swings.
export function gait(travel, phase, stride, lift, duty = .62) {
  const u = ((travel / stride + phase) % 1 + 1) % 1;
  if (u < duty) return [stride * .5 * (1 - 2 * u / duty) * duty * 1.0, 0];
  const v = (u - duty) / (1 - duty);
  return [stride * .5 * (-1 + 2 * v) * duty, Math.sin(v * Math.PI) * lift];
}
// A soft round contact shadow is free; this is the hit flash every enemy uses.
export function flash(g, f) {
  const on = f.flash > 0;
  if (g.userData.on === on) return; g.userData.on = on;
  // Not the light edge (edge.js): it has no normals, and lit without any it comes out black in a huge white glow.
  g.traverse(o => { if (o.isMesh && o.material && o.geometry.attributes.normal) { if (on) { o.userData.m = o.material; o.material = HOT; } else if (o.userData.m) o.material = o.userData.m; } });
}
// Pale and lit, not a white cut-out: you still see what you hit, and RIG stays the
// brightest thing on screen.
export const HOT = new THREE.MeshLambertMaterial({ color: '#8a8372', emissive: '#ffe2a8', emissiveIntensity: .13 });
// ---------------------------------------------------------- antibody plates
// What the titan has learned grows on the shell of whatever learned it: small
// plates in that element's colour and shape (the shapes on your gun's capsule).
// They sit on the body and move with it, so they never hide what it is. Hit them
// with the wrong gun and the nearest one flashes and chips, then grows back.
//   resist(view, f, r)  call it after stamp(). r is roughly the body's radius.
// Spots are found on whatever armour (anything painted with bone) faces the camera. To choose them yourself:
//   o.spots = [[object3d, x, y, z, nx, ny, nz], ...]  in that object's own space.
//   The last three say which way the plate faces; leave them out for +z.
// Keep them off anything that carries a tell. Those two do, so theirs are placed:
// the hound's light runs along its spine, the bulwark's down the edge of its wall.
const PLACED = {
  hound: o => [[o.P.chest, .16, .04, .34], [o.P.loin, .02, .0, .25], [o.P.hips, -.04, .03, .29], ...[0, 4].map(i => [o.legs[i].a, .44, .03, .09])],
  bulwark: o => [[o.W[0], .2, -.82, .3, 1, 0, 0], [o.W[1], .3, -.06, .3, 1, 0, 0], [o.W[2], .18, .86, .24, 1, 0, 0], [o.legs[0].a, .36, .05, .19], [o.body, -.3, .16, .6]],
};
const TILE = {
  R: [[-.87, -.5], [0, -1], [.87, -.5], [.87, .5], [0, 1], [-.87, .5]], A: [[.42, 1.15], [-.8, .05], [-.42, -1.15], [.8, -.05]],
  S: [[-.85, -.95], [1.1, 0], [-.85, .95]], B: [[0, 1.25], [-.5, .3], [-.8, -.3], [-.45, -.9], [.45, -.9], [.8, -.3], [.5, .3]],
};
const tile = (view, el, hot) => once('tile.' + el + hot, view, () => {
  const m = mesher(), h = view.hue[el].map((q, i, a) => (q / Math.max(...a)) ** 1.8), big = TILE[el].map(([x, y]) => [x * 1.42, y * 1.42]), c = hot ? h.map(q => q * 1.4 + 1) : h.map(q => q * .92);
  m.plate('plate_dark', big, -.25, .14, .16, { tint: .5 }); m.plate('glow', TILE[el], .1, .3, .2, { hue: c.map(q => q * .55) }); m.poly('glow', TILE[el].map(([x, y]) => [x * .72, y * .72, .31]), { hue: c }); return m;
}, { cast: false });
const FOUND = new Map(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), N1 = new THREE.Vector3(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), OUT = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
// Spread n spots over the pale armour you can see, away from its edges. Done once per kind.
function find(view, o, n, size) {
  const bone = view.mats.get('bone').map, C = .07, all = [], area = new Map(); M1.copy(o.g.matrixWorld).invert();
  o.meshes.forEach((m, mi) => {
    if ((m.userData.m || m.material).map !== bone) return;   // any armour painted with bone, darkened or not
    const P = m.geometry.attributes.position, I = m.geometry.index.array; M2.multiplyMatrices(M1, m.matrixWorld); const turned = M2.determinant() < 0 ? -1 : 1;
    for (let i = 0; i < I.length; i += 3) {
      V1.fromBufferAttribute(P, I[i]).applyMatrix4(M2); V2.fromBufferAttribute(P, I[i + 1]).applyMatrix4(M2); V3.fromBufferAttribute(P, I[i + 2]).applyMatrix4(M2);
      const a = turned * ((V2.x - V1.x) * (V3.y - V1.y) - (V2.y - V1.y) * (V3.x - V1.x)) / 2; if (a <= 1e-5) continue;   // faces away
      N1.crossVectors(V2.clone().sub(V1), V3.clone().sub(V1)).multiplyScalar(turned).normalize(); const nx = N1.x, ny = N1.y, nz = N1.z, steps = Math.min(6, Math.ceil(Math.sqrt(a) / C));
      for (let u = 0; u < steps; u++) for (let w = 0; w < steps - u; w++) { const p = (u + .33) / steps, q = (w + .33) / steps, r = 1 - p - q; all.push({ x: V1.x * r + V2.x * p + V3.x * q, y: V1.y * r + V2.y * p + V3.y * q, z: V1.z * r + V2.z * p + V3.z * q, nx, ny, nz, mi, a: a / steps ** 2 * 2 }); }
      area.set(mi, (area.get(mi) || 0) + a);
    }
  });
  const top = Math.max(...area.values()), grid = new Map(), cell = (x, y) => Math.round(x / C) + ',' + Math.round(y / C);
  for (const q of all) { const k = cell(q.x, q.y), g = grid.get(k); if (!g || q.z > g.z) grid.set(k, q); }
  const seen = [...grid.values()].filter(q => area.get(q.mi) > top * .2), R = Math.ceil(size * 1.6 / C);
  for (const q of seen) { let k = 0, t = 0; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) if (i * i + j * j <= R * R) { t++; const g = grid.get(cell(q.x + i * C, q.y + j * C)); if (g && Math.abs(g.z - q.z + (q.nx * i + q.ny * j) * C / Math.max(q.nz, .2)) < size * .8) k++; } q.fill = k / t; }
  const out = []; let cx = 0, cy = 0; for (const q of seen) { cx += q.x / seen.length; cy += q.y / seen.length; }
  for (const need of [.95, .8, .6, .4]) {
    while (out.length < n) {
      let best = null, bs = 0;
      for (const q of seen) { if (q.fill < need) continue; let d = out.length ? 9 : 2 - Math.hypot(q.x - cx, q.y - cy); for (const p of out) d = Math.min(d, Math.hypot(q.x - p.x, q.y - p.y)); if (d > (out.length ? size * 2.9 : -9) && d * q.fill > bs) { bs = d * q.fill; best = q; } }
      if (!best) break; out.push(best);
    }
    if (out.length > 2) break;
  }
  return out.map(q => { const m = o.meshes[q.mi]; M2.multiplyMatrices(M1, m.matrixWorld).invert(); return { mi: q.mi, at: new THREE.Vector3(q.x, q.y, q.z).applyMatrix4(M2), z: new THREE.Vector3(q.nx, q.ny, q.nz).transformDirection(M2) }; });
}
export function resist(view, f, r) {
  const o = view.live.get(f); if (!o?.g) return; if (!f.resist) { o.tiles = null; return; }
  const size = .075 + .045 * r, n = Math.round(2 + r * 2.6);
  if (!o.meshes) { o.meshes = []; o.g.traverse(m => { if (m.isMesh) o.meshes.push(m); }); } if (o.g.visible) o.g.updateMatrixWorld(true);
  if (o.tiles?.el !== f.resist) {
    let T; const own = o.spots || PLACED[f.k]?.(o); if (own) T = own.map(([m, x, y, z, a = 0, b = 0, c = 1]) => ({ m, at: new THREE.Vector3(x, y, z), z: new THREE.Vector3(a, b, c) }));
    else { const key = [f.k, r.toFixed(2), o.meshes.length].join(); if (!FOUND.has(key)) FOUND.set(key, find(view, o, n, size)); T = FOUND.get(key).map(q => ({ ...q, m: o.meshes[q.mi] })); }
    o.tiles = Object.assign(T.map((q, i) => ({ ...q, w: new THREE.Vector3(), hot: 0, chip: 0, born: -i * .05 })), { el: f.resist, t: view.t });
  }
  const T = o.tiles, dt = Math.min(.05, view.t - T.t), H = herdOf(view); T.t = view.t; OUT.set(0, 0, 1).transformDirection(o.g.parent ? M2.makeRotationY(view.path.heading(f.x)) : M2.identity());
  for (const [i, q] of T.entries()) {
    q.hot = Math.max(0, q.hot - dt * 9); q.chip = Math.max(0, q.chip - dt * .9); q.born = Math.min(1, q.born + dt * 5);
    N1.copy(q.z).transformDirection(q.m.matrixWorld); q.w.copy(q.at).applyMatrix4(q.m.matrixWorld); const face = N1.dot(OUT); if (q.born <= 0 || face < .08 || !shown(q.m, o.g)) continue;
    N1.addScaledVector(OUT, .7).normalize(); V1.crossVectors(UP, N1).normalize(); V2.crossVectors(N1, V1);
    const b = q.born, s = size * (b * (1 + 1.6 * (1 - b) * b)) * Math.min(1, face * 3) * (1 - .5 * q.chip) * (1 + .3 * q.hot), a = q.chip * (i % 2 ? .7 : -.7), c = Math.cos(a) * s, d = Math.sin(a) * s;
    V3.copy(V1).multiplyScalar(c).addScaledVector(V2, d); V2.multiplyScalar(c).addScaledVector(V1, -d); N1.multiplyScalar(s);
    M2.makeBasis(V3, V2, N1).setPosition(q.w.x + N1.x * .25, q.w.y + N1.y * .25, q.w.z + N1.z * .25);
    for (const m of tileOf(view, T.el, q.hot > .15)) { m.matrixWorld.copy(M2); H.push(m, false); }
  }
}
// A part that has been shot off or put away takes its plates with it.
const shown = (m, g) => { for (; m && m !== g; m = m.parent) if (!m.visible) return false; return true; };
const TILES = new Map();
function tileOf(view, el, hot) { const k = el + hot; let a = TILES.get(k); if (!a) { TILES.set(k, a = []); tile(view, el, hot).traverse(m => { if (m.isMesh) a.push(m); }); } return a; }
// The nearest plate takes the shot. A mixed gun only half of which it knows lights it, and doesn't chip it.
when('hit', (v, e, run, fx) => {
  const T = v.foes.live.get(e.f)?.tiles; if (!T || !e.els?.includes(T.el)) return;
  const p = fx.at(e.x, e.y, .3), g = v.foes.live.get(e.f).g; let q = null, bd = Infinity; for (const t of T) { if (!shown(t.m, g)) continue; const d = t.w.distanceToSquared(p); if (d < bd) { bd = d; q = t; } } if (!q) return;
  const fresh = q.hot < .5; q.hot = 1; if (!e.shrug) return;
  q.chip = Math.min(1, q.chip + .6); if (!fresh) return;
  const c = v.foes.hue[T.el].map(k => k * .7), away = Math.atan2(-e.vy, -e.vx); for (let i = 0; i < 4; i++) { const a = away + (Math.random() - .5) * 2.2, s = 3 + Math.random() * 6; fx.spark(q.w.clone(), fx.dir(e.x, Math.cos(a) * s, Math.sin(a) * s + 2, 2), c, .4, .06, 30); }
});

// ------------------------------------------------------- many of them, cheaply
// Call stamp(view, o, f) at the end of update() and o.g is drawn instanced along
// with everything else built from the same parts: one draw per part however many
// foes there are. Needs parts from once() or Limb, so the geometry is shared.
class Herd extends THREE.Object3D {
  constructor() { super(); this.sets = []; this.map = new Map(); this.t = -1; this.frustumCulled = false; }
  set(geo, mat, flip, shadow) {
    let a = this.map.get(geo); if (!a) this.map.set(geo, a = []);
    for (const s of a) if (s.mat === mat && s.flip === flip) return s;
    const s = { geo, mat, flip, shadow, n: 0, cap: 0, mesh: null }; a.push(s); this.sets.push(s); this.grow(s, 24); return s;
  }
  grow(s, cap) {
    const m = new THREE.InstancedMesh(s.geo, s.mat, cap), old = s.mesh; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = s.shadow; m.receiveShadow = s.shadow; m.count = 0;
    if (s.flip) m.scale.x = -1;
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); this.remove(old); old.dispose(); } this.add(m); s.mesh = m; s.cap = cap;
  }
  begin(t) { if (this.t !== t) { this.t = t; for (const s of this.sets) s.n = 0; } }
  push(mesh, hot) {
    const w = mesh.matrixWorld, flip = w.determinant() < 0, s = this.set(mesh.geometry, hot ? HOT : mesh.material, flip, mesh.castShadow);
    if (s.n >= s.cap) this.grow(s, s.cap * 2);
    const a = s.mesh.instanceMatrix.array, i = s.n++ * 16, e = w.elements;
    for (let k = 0; k < 16; k++) a[i + k] = e[k];
    if (flip) { a[i] = -a[i]; a[i + 4] = -a[i + 4]; a[i + 8] = -a[i + 8]; a[i + 12] = -a[i + 12]; }
  }
  // Runs once per render, after every foe has been stamped.
  updateMatrixWorld(force) {
    const now = this.view && this.view.t === this.t;
    for (const s of this.sets) { const n = now ? s.n : 0, m = s.mesh; if (m.count !== n || n) { m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; } s.idle = 0; }
      else if (m.visible && (s.idle = (s.idle || 0) + 1) > 120) m.visible = false; }   // built ahead and never filled: drawn empty a while, for its shader, and then not set up in every frame for nothing
    super.updateMatrixWorld(force);
  }
}
let herd = null;
function herdOf(view) { if (!herd || herd.parent !== view.scene) { for (const s of herd?.sets || []) s.mesh.dispose(); herd = new Herd(); view.scene.add(herd); } herd.view = view; herd.begin(view.t); return herd; }
export function stamp(view, o, f) {
  const g = o.g, H = herdOf(view); g.visible = false;
  if (!o.meshes) { o.meshes = []; g.traverse(m => { if (m.isMesh) o.meshes.push(m); }); }
  g.updateMatrixWorld(true);
  const hot = f && f.flash > 0;
  for (const m of o.meshes) { let q = m, on = true; while (q !== g) { if (!q.visible) { on = false; break; } q = q.parent; } if (on) H.push(m, hot && !m.userData.edge); }   // a rim has no normals: lit, it burns a hole in the picture
}
// The same for loose things that aren't foes: place a Group and stamp it as many times as you like.
export function stampAt(view, g) { stamp(view, g.userData.o ||= { g }, null); }

// ------------------------------------------------------------------- movement
// Feet that stay where they're put. rest: [[x, z, group]] in body space, x forward.
// Groups take turns, so half the feet are always down. Read .p[i] = { x, y } in hull space.
export class Feet {
  constructor(rest, o = {}) { this.rest = rest; this.o = { reach: .5, lift: .22, quick: .2, ...o }; this.p = rest.map(() => ({ x: 0, y: 0, u: -1, on: false })); this.air = true; }
  update(v, f, dir, dt, floor = true, k = 1) {
    const T = v.run.T, o = this.o, sp = Math.abs(f.vx), dt1 = clamp01(o.quick - sp * .009, .055, 1), P = this.p;
    if (!floor) { this.air = true; return P; }
    const ground = (x, y) => { const g = T.ground(x, y + .75, 0); return g && y - g.y < 1.1 ? g.y : y - .28; };
    P.forEach((q, i) => {
      const [rx, , grp] = this.rest[i], home = f.x + rx * dir * k;
      if (this.air || Math.abs(q.x - home) > 2.2) { q.x = home; q.y = ground(home, f.y); q.u = -1; return; }
      if (q.u >= 0) {
        q.u += dt / dt1; const tx = home + f.vx * dt1 * .9 + Math.sign(f.vx) * Math.min(o.reach * .7, sp * .06), u = Math.min(1, q.u), e = u * u * (3 - 2 * u);
        q.x1 = tx; q.y1 = ground(tx, f.y); q.x = q.x0 + (q.x1 - q.x0) * e; q.y = q.y0 + (q.y1 - q.y0) * e + Math.sin(u * Math.PI) * o.lift; q.on = false; if (u >= 1) { q.u = -1; q.y = q.y1; q.on = true; if (o.step) o.step(q, i); }
        return;
      }
      q.on = false; const err = Math.abs(q.x - home), busy = P.some((b, j) => j !== i && b.u >= 0 && b.u < .55 && this.rest[j][2] !== grp);
      if (err > o.reach && !busy || err > o.reach * 1.7) { q.u = 0; q.x0 = q.x; q.y0 = q.y; }
    });
    this.air = false; return P;
  }
}
const clamp01 = (v, a, b) => (v < a ? a : v > b ? b : v);
// Turning round means turning through the front, not flipping like a card.
// o.face runs -1..1; returns the way the mesh points (+1/-1) and yaws g to suit.
export function swing(g, o, dir, dt, rate = 9, rest = .2) {
  o.face = o.face === undefined ? dir : dir > o.face ? Math.min(dir, o.face + rate * dt) : Math.max(dir, o.face - rate * dt);
  const s = o.face < 0 ? -1 : 1, q = Math.abs(o.face); g.scale.x = s * Math.abs(g.scale.x); g.rotation.y += -s * ((1 - q) * Math.PI / 2 * .92 + rest * q); return s;
}
// Second-order follow: overshoots and settles. s = { x, v }.
export function spring(s, to, k, c, dt) { const n = dt > .02 ? 2 : 1, h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * k - s.v * c) * h; s.x += s.v * h; } return s.x; }
// Wet translucent skin for gas sacs.
let sac = null;
export function sacMat() { return sac ||= surface(new THREE.MeshStandardMaterial({ color: '#8a9a3a', emissive: '#4f8a0c', emissiveIntensity: .42, roughness: .2, metalness: 0, vertexColors: true }), false); }
// Build every ground enemy's parts ahead of time, so the first one on screen doesn't cost a frame.
export function preheat(view, views) {
  for (const el in TILE) for (const hot of [false, true]) for (const m of tileOf(view, el, hot)) { m.matrixWorld.makeScale(1e-4, 1e-4, 1e-4); herdOf(view).push(m, false); }
  for (const [k, o] of [['mite', { size: 1 }], ['mite', { size: 1.6 }], ['hound'], ['bulwark'], ['mast'], ['pod'], ['platelet']]) { const q = views[k]?.make(view, { id: 0, k, x: 0, y: 0, dir: 1, ...o }); if (q?.g) { q.g.scale.setScalar(1e-4); stamp(view, q, null); stamp(view, q, { flash: 1 }); } }
}
