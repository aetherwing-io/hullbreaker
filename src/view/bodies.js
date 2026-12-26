import { THREE } from './shared.js';
import { VIEWS } from './foes.js';
import { HOT as LIT } from './foes/parts.js';
import { BEAM, STAR } from './draw.js';
import { airAt } from '../sim/wind.js';

// What a kill leaves behind, by the gun that did it. The enemy's own meshes are
// read once, as they stood when it died, and drawn from the same shared geometry
// afterwards. Nothing here is read by the game.
//   pin    rivets: thrown back; stuck to a wall if there is one
//   bones  lightning: its skeleton shows, twice, and it drops
//   cut    seekers and saws: sliced through, and the halves slide apart
//   husk   fire: burnt black where it stands, then it crumbles
// Big ones go over the front of the ledge, fall past what's below and hit something.
export const WAY = { R: 'pin', A: 'bones', S: 'cut', B: 'husk', RR: 'pin', AA: 'bones', SS: 'cut', BB: 'husk', RA: 'bones', RS: 'cut', RB: 'husk', AS: 'bones', AB: 'husk', SB: 'husk' };
// How long each death holds before the body lets go, in seconds. src/audio/cues.js is
// timed to these, to BIG, and to the .045 freeze in guns.js: tell sound if they change.
const BIG = new Set(['hound', 'bulwark', 'carrier', 'mast']), BEAT = { pin: 0, drop: 0, bones: .15, cut: .075, husk: .5, bigHusk: .32 }, MAX = 12, G = 36;
const { sin, cos, abs, min, max, hypot, sign, PI, random } = Math, R = (a, b) => a + (b - a) * random();

// Same kind of material as the hit flash, so no new shader is ever built mid-fight.
const lit = (color, emissive, k) => new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: k });
// Coal, but ash on it that takes the light, and still warm inside: pure black looked like a hole in the picture.
const CHAR = lit('#4a443f', '#3a1206', .45), INK = lit('#020406', '#04141c', .5), CUT = [lit('#30100a', '#ff8a2a', 1.6), lit('#200c08', '#d8380c', .8), lit('#160c0a', '#5a1206', .35)];

// The dead lose their colour in three quick steps: dark cold grey, no glow of their
// own, no rim light. The living keep all three, so you can tell at a glance. Each
// step is the enemy's own material over again, on the same shader.
const PALE = [[.1, .6, .62, .66], [.2, .32, .34, .39], [.32, .135, .15, .18]], gone = new Map(), NORIM = { value: new THREE.Color(0, 0, 0) };
function dead(mat, i) {
  let l = gone.get(mat); if (l) return l[i];
  gone.set(mat, l = PALE.map(([, r, g, b], n) => {
    const m = mat.clone(); m.color?.multiply(new THREE.Color(r, g, b)); if (m.emissive) m.emissiveIntensity *= [.4, .12, 0][n];
    m.customProgramCacheKey = mat.customProgramCacheKey; m.onBeforeCompile = (s, o) => { mat.onBeforeCompile(s, o); if (s.uniforms.uRim) s.uniforms.uRim = NORIM; };
    return m;
  }));
  return l[i];
}

// ---- Drawing: one instanced batch for each geometry and material in use
class Batches {
  constructor(scene) { this.scene = scene; this.of = new Map(); this.all = []; }
  get(geo, mat, flip, shadow, cap = 24) {
    let l = this.of.get(geo); if (!l) this.of.set(geo, l = []);
    for (const s of l) if (s.mat === mat && s.flip === flip) return s;
    const s = { geo, mat, flip, shadow, n: 0, cap: 0, mesh: null }; l.push(s); this.all.push(s); this.grow(s, cap); return s;
  }
  grow(s, cap) {
    const m = new THREE.InstancedMesh(s.geo, s.mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = m.receiveShadow = s.shadow; m.count = 0; if (s.flip) m.scale.x = -1;
    if (s.mesh) { m.instanceMatrix.array.set(s.mesh.instanceMatrix.array); this.scene.remove(s.mesh); s.mesh.dispose(); }
    s.mesh = m; s.cap = cap; s.in = false; s.idle = 0;
  }
  drop(geo) { const l = this.of.get(geo); if (!l) return; for (const s of l) { this.scene.remove(s.mesh); s.mesh.dispose(); this.all.splice(this.all.indexOf(s), 1); } this.of.delete(geo); }
  push(s, m) {
    if (s.n >= s.cap) this.grow(s, s.cap * 2);
    const a = s.mesh.instanceMatrix.array, i = s.n++ * 16, e = m.elements; for (let k = 0; k < 16; k++) a[i + k] = e[k];
    if (s.flip) { a[i] = -a[i]; a[i + 4] = -a[i + 4]; a[i + 8] = -a[i + 8]; a[i + 12] = -a[i + 12]; }
  }
  // Only what's in use is in the scene. The rest waits outside it.
  flush() { for (const s of this.all) { const m = s.mesh; if (s.n) { if (!s.in) { this.scene.add(m); s.in = true; } s.idle = 0; m.count = s.n; m.visible = true; m.instanceMatrix.needsUpdate = true; } else if (s.in) { m.visible = false; if (++s.idle > 90) { this.scene.remove(m); s.in = false; } } s.n = 0; } }
}

// ---- Cutting a mesh in two along a plane, n.p = c in its own space
export const CUTS = new Map(), KEYS = ['position', 'normal', 'uv', 'color'];
function slice(geo, n, c, batches) {
  // Nearly the same cut is the same cut: the pieces are kept.
  const q = 9, box = geo.boundingBox, size = box.max.distanceTo(box.min), key = [geo.id, Math.round(n.x * q), Math.round(n.y * q), Math.round(n.z * q), Math.round(c / size * 10)].join();
  let hit = CUTS.get(key); if (hit) return hit;
  n.set(Math.round(n.x * q), Math.round(n.y * q), Math.round(n.z * q)).normalize(); c = Math.round(c / size * 10) / 10 * size;
  const at = KEYS.filter(k => geo.attributes[k]).map(k => ({ k, a: geo.attributes[k], z: geo.attributes[k].itemSize })), out = [0, 1].map(() => at.map(() => [])), rim = [], ix = geo.index, N = ix ? ix.count : geo.attributes.position.count, P = geo.attributes.position;
  const put = (side, i, j, u) => at.forEach(({ a, z }, m) => { for (let k = 0; k < z; k++) { const v = a.getComponent(i, k); out[side][m].push(u ? v + (a.getComponent(j, k) - v) * u : v); } });
  const d = [0, 0, 0], v = [0, 0, 0], poly = [[], []];
  for (let t = 0; t < N; t += 3) {
    for (let k = 0; k < 3; k++) { const i = v[k] = ix ? ix.getX(t + k) : t + k; d[k] = P.getX(i) * n.x + P.getY(i) * n.y + P.getZ(i) * n.z - c; }
    if (d[0] >= 0 && d[1] >= 0 && d[2] >= 0 || d[0] <= 0 && d[1] <= 0 && d[2] <= 0) { const s = d[0] + d[1] + d[2] >= 0 ? 0 : 1; for (const i of v) put(s, i, i, 0); continue; }
    poly[0].length = poly[1].length = 0;
    for (let k = 0; k < 3; k++) {
      const m = (k + 1) % 3, a = [v[k], v[k], 0]; if (d[k] >= 0) poly[0].push(a); if (d[k] <= 0) poly[1].push(a);
      if (d[k] * d[m] < 0) { const u = d[k] / (d[k] - d[m]), x = [v[k], v[m], u]; poly[0].push(x); poly[1].push(x); for (let j = 0; j < 3; j++) { const p = P.getComponent(v[k], j); rim.push(p + (P.getComponent(v[m], j) - p) * u); } }
    }
    for (const s of [0, 1]) for (let k = 1; k + 1 < poly[s].length; k++) for (const x of [poly[s][0], poly[s][k], poly[s][k + 1]]) put(s, ...x);
  }
  const made = out.map(side => { const g = new THREE.BufferGeometry(); at.forEach(({ k, z }, m) => g.setAttribute(k, new THREE.Float32BufferAttribute(side[m], z))); return g; });
  // The face of the cut: a fan from the middle of the rim, both ways round.
  // On something big that would be one flat glowing plate, so there only the rim glows, and its middle has gone dark.
  let cap = null, core = null;
  if (rim.length >= 18) {
    const m = rim.length / 3, o = [0, 0, 0], pos = [], nor = []; for (let i = 0; i < rim.length; i++) o[i % 3] += rim[i] / m;
    let wide = 0; for (let i = 0; i < m; i++) wide = max(wide, hypot(rim[i * 3] - o[0], rim[i * 3 + 1] - o[1], rim[i * 3 + 2] - o[2])); const big = wide > .5, dark = [], to = p => { const k = .8 + .07 * sin(p[0] * 19 + p[1] * 23 + p[2] * 17); return p.map((v, j) => o[j] + (v - o[j]) * k); };
    for (let i = 0; i + 1 < m; i += 2) { const a = rim.slice(i * 3, i * 3 + 3), b = rim.slice(i * 3 + 3, i * 3 + 6); if (!big) { pos.push(...o, ...a, ...b, ...o, ...b, ...a); continue; } const c = to(a), e = to(b); pos.push(...c, ...a, ...b, ...c, ...b, ...a, ...c, ...b, ...e, ...c, ...e, ...b); dark.push(...o, ...c, ...e, ...o, ...e, ...c); }
    const flat = p => { const g = new THREE.BufferGeometry(); nor.length = 0; for (let i = 0; i < p.length; i += 3) nor.push(n.x, n.y, n.z); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g; }; cap = flat(pos); if (big) core = flat(dark);
  }
  CUTS.set(key, hit = { a: made[0], b: made[1], cap, core });
  if (CUTS.size > 90) { const [k0, old] = CUTS.entries().next().value; CUTS.delete(k0); for (const g of [old.a, old.b, old.cap, old.core]) if (g) { batches.drop(g); g.dispose(); } }
  return hit;
}

// ---- The bodies
const half = () => ({ x: 0, y: 0, d: 0, vx: 0, vy: 0, vd: 0, a: 0, va: 0, b: 0, vb: 0, px: 0, py: 0, n: 0, rest: false, on: null, ox: 0, m: new THREE.Matrix4() });
const piece = () => ({ L: new THREE.Matrix4(), c: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Vector3(), r: new THREE.Vector3(), own: null, mat: null, pale: [null, null, null], geo: null, flip: false, shadow: false, h: 0, bone: 0, cap: false, wait: 0, ux: 0, uy: 0, ud: 0 });
export const pool = Array.from({ length: MAX }, () => ({ on: false, parts: [], n: 0, half: [half(), half()], t: 0, base: new THREE.Matrix4() }));
let batches = null, seen = null, stamp = 0, glow = null;
const W = new THREE.Matrix4(), I = new THREE.Matrix4(), M = new THREE.Matrix4(), C = new THREE.Vector3(), N = new THREE.Vector3(), E = new THREE.Vector3(), O = new THREE.Vector3(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3();

// Take the enemy as it stands. False if there was nothing on screen to take.
export function take(v, e, run) {
  const f = e.f, o = v.foes.live.get(f), way = WAY[e.els] || WAY[e.els?.[0]] || 'pin';
  if (!o?.g || VIEWS[f.k]?.gone) return null;
  if (!batches || batches.scene !== v.scene) batches = new Batches(v.scene); glow = v.mats.get('glow');
  let b = pool[0]; for (const q of pool) { if (!q.on) { b = q; break; } if (q.born < b.born) b = q; }
  v.foes.live.delete(f); v.foes.drop(o); o.g.updateMatrixWorld(true);
  const hit = f.lastHit || {}, sp = run.path.span(f.x), z = f.size || 1, dir = sign(hit.vx || 0) || (f.x < run.p.x ? -1 : 1);
  Object.assign(b, { on: true, born: stamp++, t: 0, way, big: BIG.has(f.k), x0: f.x, y0: f.y + f.h * .5, c: sp.c, s: sp.s, w: f.w, h: f.h, dir, stuck: 0, crash: false, fallen: false, broke: -1, ash: 0, n: 0, life: way === 'husk' ? 1.7 : 1.95, low: f.h * .3, path: run.path });
  run.path.at(f.x, b.y0, 0, C); b.o = (b.o || new THREE.Vector3()).copy(C);
  b.base.makeRotationY(run.path.heading(f.x)).setPosition(C); I.copy(b.base).invert();
  // The cut is fixed to its trunk, not to the world: however it was standing, the
  // same shape is always sliced the same way, so it's only ever worked out once.
  let trunk = null, big = 0, k0 = 0, top = 0, core = null;
  if (way === 'cut') {
    let vol = -1, main = null; o.g.traverse(m => { if (!m.isMesh) return; const geo = m.geometry; if (!geo.boundingBox) geo.computeBoundingBox(); geo.boundingBox.getSize(E); const q = E.x * E.y * E.z * abs(m.matrixWorld.determinant()); if (q > vol) { vol = q; main = m; } });
    core = main.matrixWorld.elements; W.multiplyMatrices(I, main.matrixWorld); main.geometry.boundingBox.getCenter(C); const w = W.elements, long = f.w > f.h * 1.7, x = long ? -.93 : -.4, y = long ? .37 : .917;   // a long one is cut across, front from back
    N.set(w[0] * x + w[4] * y, w[1] * x + w[5] * y, w[2] * x + w[6] * y).normalize(); k0 = N.dot(C.applyMatrix4(W)); top = N.y >= 0 ? 0 : 1;
    const l = hypot(N.x, N.y) || 1, s = N.y * dir >= 0 ? 1 : -1; b.cx = N.y / l * s; b.cy = -N.x / l * s;   // along the cut, pointing the way the shot went
  }
  o.g.traverse(m => {
    if (!m.isMesh || m.userData.edge) return; for (let q = m; q !== o.g; q = q.parent) if (!q.visible) return;   // the white rim is for the living; it has no normals either, and lit it burns a hole in the picture
    const mat = m.material === LIT ? m.userData.m || LIT : m.material, geo = m.geometry; if (!geo.boundingBox) geo.computeBoundingBox();
    W.multiplyMatrices(I, m.matrixWorld);
    if (way !== 'cut') { add(b, geo, mat, W, m.castShadow, 0); return; }
    // Which side of the cut is it on? Only the trunk is really sliced. A leg goes
    // with whichever half it's nearer: it's bent differently every time, and nobody
    // sees the cut in a shin.
    const e = m.matrixWorld.elements, limb = abs(e[12] - core[12]) + abs(e[13] - core[13]) + abs(e[14] - core[14]) > .01;
    let lo = 1e9, hi = -1e9; const bb = geo.boundingBox; for (let i = 0; i < 8; i++) { const d = N.dot(E.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(W)) - k0; lo = min(lo, d); hi = max(hi, d); }
    if (limb || lo > -.02 || hi < .02 || hi - lo < .16) { add(b, geo, mat, W, m.castShadow, lo + hi > 0 ? top : 1 - top); return; }
    const q = W.elements; O.set(q[0] * N.x + q[1] * N.y + q[2] * N.z, q[4] * N.x + q[5] * N.y + q[6] * N.z, q[8] * N.x + q[9] * N.y + q[10] * N.z); const len = O.length(), k = slice(geo, O.divideScalar(len), (k0 - q[12] * N.x - q[13] * N.y - q[14] * N.z) / len, batches);
    add(b, k.a, mat, W, m.castShadow, top); add(b, k.b, mat, W, m.castShadow, 1 - top); if (k.cap) for (const s of [0, 1]) { add(b, k.cap, null, W, false, s).cap = true; if (k.core) add(b, k.core, CHAR, W, false, s).cap = CHAR; }
  });
  // One bone for each limb: the longest thing in each little group.
  if (way === 'bones') for (let i = 0; i < b.n; i++) { const q = b.parts[i], l = q.p.distanceTo(q.q); let best = true; for (let j = 0; j < b.n; j++) if (j !== i && b.parts[j].L.elements[12] === q.L.elements[12] && b.parts[j].L.elements[13] === q.L.elements[13] && (b.parts[j].bone > l || b.parts[j].bone === l && j < i)) best = false; q.bone = best ? l : -l; if (best && l > big) { big = l; trunk = q; } }
  b.trunk = trunk;
  for (const [i, h] of b.half.entries()) {
    h.px = h.py = h.n = 0; for (let k = 0; k < b.n; k++) if (b.parts[k].h === i) { h.px += b.parts[k].c.x; h.py += b.parts[k].c.y; h.n++; }
    if (h.n) { h.px /= h.n; h.py /= h.n; } if (way !== 'cut') h.px = h.py = 0;
    Object.assign(h, { x: h.px, y: h.py, d: 0, a: 0, b: 0, vx: 0, vy: 0, vd: 0, va: 0, vb: 0, rest: false });
  }
  for (let k = 0; k < b.n; k++) { const q = b.parts[k], h = b.half[q.h]; q.L.elements[12] -= h.px; q.L.elements[13] -= h.py; q.c.x -= h.px; q.c.y -= h.py; q.p.x -= h.px; q.p.y -= h.py; q.q.x -= h.px; q.q.y -= h.py; q.wait = max(0, .5 - q.c.y / f.h) * .32 + R(.02, .12);   // from the top down
    q.ux = R(-1, 1); q.uy = R(0, 1); q.ud = R(-.2, 1); }
  // How it leaves.
  const [a, c] = b.half, sx = hit.vx || 0, sy = hit.vy || 0, sl = hypot(sx, sy) || 1;
  if (way === 'pin') { a.vx = (sx ? sx / sl : dir) * (b.big ? 6 : 14) / (z > 1.3 ? 1.5 : 1); a.vy = 4.5 + max(-4, sy / sl * 9); a.va = -dir * R(5, 9) * (b.big ? .4 : 1); a.vd = b.big ? 0 : R(0, 1.5); }
  if (way === 'cut') { const s = top ? -1 : 1, u = N.x * s, z = N.y * s; a.vx = b.cx * 2.4 + u * 3.2; a.vy = 1.4 + z; a.va = -dir * 2.6; c.vx = -b.cx * 1.2 - u * 3.2; c.vy = .4; c.va = dir * 1.4; a.vd = R(.2, 1); c.vd = R(-.2, .3); }
  if (way === 'bones') { a.vy = 1.2; a.va = R(-1, 1); }
  return { way, big: b.big, b };
}
function add(b, geo, mat, w, shadow, h) {
  const q = b.parts[b.n] || (b.parts[b.n] = piece()), bb = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox); b.n++;
  q.L.copy(w); q.geo = geo; q.flip = w.determinant() < 0; q.shadow = shadow; q.h = h; q.cap = false; q.own = mat ? batches.get(geo, mat, q.flip, shadow) : null; q.dark = q.ink = null; q.mat = mat; q.pale.fill(null); q.eye = mat === glow;
  bb.getCenter(q.c); bb.getSize(E);
  // Its long axis, for the skeleton, and its next longest, for ribs.
  const l = [E.x, E.y, E.z], i = l.indexOf(max(...l)); q.p.copy(q.c); q.q.copy(q.c); q.p.setComponent(i, bb.min.getComponent(i)); q.q.setComponent(i, bb.max.getComponent(i)); l[i] = -1; const j = l.indexOf(max(...l)); q.r.set(0, 0, 0).setComponent(j, l[j] * .5); q.fat = l[j] / (E.getComponent(i) || 1);
  q.r.add(q.c).applyMatrix4(w); q.c.applyMatrix4(w); q.r.sub(q.c); q.p.applyMatrix4(w); q.q.applyMatrix4(w); q.bone = q.p.distanceTo(q.q);
  return q;
}
export function clear() { for (const b of pool) { b.on = false; for (const h of b.half) h.on = null; } }

// Where half h is, as a matrix from its own frame to the world.
function pose(b, h, k, down) {
  h.m.makeRotationZ(h.a); if (h.b) h.m.multiply(M.makeRotationX(h.b)); if (k !== 1) h.m.scale(E.set(k, k, k));
  h.m.setPosition(h.x, h.y - down, h.d); h.m.premultiply(b.base);
}
const world = (b, x, y, d, out) => out.set(b.o.x + x * b.c + d * b.s, b.o.y + y, b.o.z - x * b.s + d * b.c);

const air = { x: 0, y: 0 };
function blown(run, h, x, y, dt) {
  // Whatever carries RIG carries the dead: a breath takes them sideways, a draught holds them up.
  airAt(run, x, y, air);
  if (air.x) h.vx += (air.x * 1.15 - h.vx) * min(1, 3.2 * dt); if (air.y) h.vy += air.y * 2.2 * dt;
  const l = run.level.winds; if (l) for (let i = 0; i < l.length; i++) { const w = l[i], b = w.box; if (x > b[0] && x < b[2] && y > b[1] && y < b[3]) { const k = w.breath ? run.titan.wind : 1; h.vx += (w.x || 0) * k * dt; h.vy += (w.y || 0) * k * dt; } }
}
function fly(run, b, h, dt, fx, shake, nail) {
  h.vy -= G * dt; const x = b.x0 + h.x, y = b.y0 + h.y; blown(run, h, x, y, dt); const nx = h.vx * dt;
  // Past an outside corner there's only sky: it goes straight on, and nothing round the bend catches it.
  const bend = run.path.bendBetween(b.x0, x), sky = bend && bend.a > 0;
  h.a += h.va * dt; h.b += h.vb * dt;
  if (b.big) {
    // Over the front lip, then nothing stops it until it's fallen a good way.
    // Rib tips curl a long way out toward us, so in FEVER it falls further out still,
    // and comes back in only for the deck it's going to hit.
    const g = !b.crash && !sky && h.y < -5 ? run.T.ground(b.x0 + h.x, y + .2, .1) : null, near = g && g.y < b.y0 - 5.5 && y - g.y < 3.4;
    if (!bend || sky) h.x += nx; h.y += h.vy * dt; h.d += near ? (1.5 - h.d) * min(1, 7 * dt) : h.vd * dt; h.d = min(run.level.ribs?.length ? 5.8 : 3.1, h.d);
    if (g && g.y < b.y0 - 5.5 && b.y0 + h.y < g.y + b.low) {
      b.crash = true; h.y = g.y + b.low - b.y0; h.vy = min(8, -h.vy * .3); h.vx += R(-2, 2); h.va *= -1.7; h.vd = 8; shake?.(b.x0 + h.x, g.y);
      if (b.way === 'husk') b.broke = b.t;
    }
    return;
  }
  // Walls stop small ones, and rivets hold them there.
  if (abs(nx) > 1e-4 && !b.stuck) {
    const w = run.T.ray(x, y, x + nx + sign(nx) * b.w * .3, y), k = run.path.bendBetween(x, x + nx + sign(nx) * .2);
    if (w || k && k.a < 0) { if (b.way === 'pin' && b.t < .7) { b.stuck = b.t; h.vx = h.vy = 0; h.va = 0; const wx = w ? w.x : k.x; h.x = wx - sign(nx) * b.w * .3 - b.x0; nail?.(wx, y, -sign(nx)); return; } h.vx *= -.3; } else h.x += nx;
  } else h.x += nx;
  const ny = h.vy * dt, g = h.vy < 0 && !sky ? run.T.ground(b.x0 + h.x, y + .1, .1) : null; h.d += h.vd * dt; h.vd *= 1 - 2 * dt;
  if (g && y + ny < g.y + b.low && y > g.y - .4) {
    h.y = g.y + b.low - b.y0; if (h.vy < -7) { fx.smoke(b.x0 + h.x, g.y + .1, 2, DUST, 1.4, SMALL); h.vy *= -.28; h.va *= .4; } else { h.vy = 0; h.va = 0; h.rest = true; h.on = g.o; h.ox = g.o.x0 + g.o.px; h.a *= 1 - min(1, 9 * dt); } h.vx *= .55;
  } else h.y += ny;
}
// At rest on a deck. If the deck moves, so does it; if the deck goes, it falls.
function lie(run, b, h) {
  const o = h.on, l = o.x0 + o.px; h.x += l - h.ox; h.ox = l; const x = b.x0 + h.x;
  if ((!o.live || x < l || x > o.x1 + o.px) && b.life - b.t > .45) { h.rest = false; h.vy = 0; return; }
  h.y = (run.T.blocks[o.id] === o ? o.y1 + o.py : run.T.height(o, x)) + b.low - b.y0;
}
const DUST = [.3, .26, .22], SOOT = [.045, .04, .042], SMALL = { w: .24, op: .4, life: .5 }, ASH = { w: .34, op: .6, life: .9, r: .4, vy: 1.4 }, BONE = [.95, 1.25, 1.35], EMBER = [1.6, .42, .04], STEEL = [1.6, 1.2, 1.9];

export function draw(run, D, fx, dt, t, crash, nail) {
  if (seen !== run) { seen = run; clear(); }
  if (!batches) return;
  for (const b of pool) if (b.on) {
    b.t += dt; const T = b.t, a = b.half[0], beat = BEAT[b.way === 'husk' && b.big ? 'bigHusk' : b.way];
    if (T >= beat && dt) {
      // Big: up, over the front of the ledge, and down past whatever is there.
      if (b.big && !b.fallen) {
        b.fallen = true; b.life = 4.5;
        for (const h of b.half) if (h.n) { h.vy = max(h.vy, 0) + 7.5; h.vd = run.level.ribs?.length ? 10.5 : 7.4; h.vx = h.vx * (b.way === 'cut' ? .9 : .5) + b.dir * 1.4; h.va = (h.va || -b.dir) * .5 - b.dir * R(1.4, 2.4); h.vb = R(-.5, .5); }
      }
      if (b.stuck) {
        // Held to the wall, sagging; then the rivets give.
        const u = T - b.stuck; a.a += (-b.dir * .5 - a.a) * min(1, dt * 6); a.y -= dt * .25; if (u > .95) { b.stuck = 0; b.way = 'drop'; a.vy = 0; a.vx = -b.dir * 1.2; a.va = b.dir * 2; b.life = T + 1.1; }
      } else for (const h of b.half) if (h.n) { if (h.rest) lie(run, b, h); else fly(run, b, h, dt, fx, crash, nail); }
    }
    if (T > b.life || b.big && b.half[0].y < -34) { b.on = false; continue; }
    // Lying on a ledge, it sinks into it after a second and a half. In the air it just goes.
    const k = min(1, (b.life - T) * 3.2), u0 = max(0, 1 - (b.life - T) / .45), down = u0 * u0 * b.h * 1.2; for (const h of b.half) if (h.n) pose(b, h, h.rest ? 1 : k, h.rest ? down : 0);
    const pale = T > PALE[2][0] ? 2 : T > PALE[1][0] ? 1 : T > PALE[0][0] ? 0 : -1;

    const ink = b.way === 'bones' && (T < .055 || T > .1 && T < .15), char = b.way === 'husk', fall = char ? (b.big ? b.broke : beat) : -1, warm = CUT[T < .3 ? 0 : T < .65 ? 1 : 2];
    for (let i = 0; i < b.n; i++) {
      const q = b.parts[i], h = b.half[q.h]; let s = q.own;
      if (q.cap) s = batches.get(q.geo, q.cap === CHAR ? CHAR : warm, q.flip, false, 6); else if (ink || q.eye && !char && (T > .3 || T > .12 && T < .2)) s = q.ink ||=   // its lights flicker and go out
        batches.get(q.geo, INK, q.flip, q.shadow); else if (char) s = q.dark ||= batches.get(q.geo, CHAR, q.flip, q.shadow); else if (pale >= 0) s = q.pale[pale] ||= batches.get(q.geo, dead(q.mat, pale), q.flip, q.shadow);
      const u = fall >= 0 ? T - fall - q.wait : -1;
      if (u <= 0) { W.multiplyMatrices(h.m, q.L); batches.push(s, W); continue; }
      // Coming to bits: each piece lets go, drops and is gone.
      const z = 1 - u / .55; if (z <= 0) continue;
      W.copy(q.L); const m = W.elements, w = b.big ? 5 : 1.3; for (let j = 0; j < 11; j++) if (j % 4 < 3) m[j] *= z;
      const lim = b.low * -1 - q.c.y + .05; m[12] = (m[12] - q.c.x) * z + q.c.x + q.ux * w * u; m[13] = (m[13] - q.c.y) * z + q.c.y + max(b.big ? -99 : lim, q.uy * w * u - 15 * u * u); m[14] = (m[14] - q.c.z) * z + q.c.z + q.ud * w * u;
      W.premultiply(h.m); batches.push(s, W);
    }
    if (ink) skeleton(b, D);
    if (char) {
      // Still alight in the cracks, and shedding ash once it goes.
      const n = min(b.big ? 11 : 5, b.n), g = b.big ? .85 : .3; for (let i = 0; i < n; i++) { const q = b.parts[(i * 7 + 3) % b.n], h = b.half[q.h]; v0.copy(q.c).applyMatrix4(h.m); D.world(1, v0, g * (1 + .35 * sin(t * 17 + i * 2)), EMBER, (b.big ? .7 : .75 - min(.7, T * .5)) * k); }
      b.ash -= dt; if (b.ash < 0 && (b.big ? T < 1.8 : T > .1 && T < 1.1)) { b.ash = b.big ? .05 : .2; fx.smoke(b.x0 + a.x, b.y0 + a.y + R(-.3, .3), 1, SOOT, .8, ASH); }
    }
    if (b.way === 'cut' && T < .16) {
      const l = (.7 + b.w * .7) * min(1, T / .04), z = 1 - T / .16; world(b, -b.cx * l, -b.cy * l, .9, v0); world(b, b.cx * l, b.cy * l, .9, v1); D.worldStreak(v0, v1, .02, .16 * z + .02, STEEL, z, BEAM);
    }
    if (b.stuck) { world(b, a.x, a.y + .1, .7, v0); D.world(STAR, v0, .5, EMBER, max(0, 1 - (T - b.stuck) * 1.2)); }
  }
  batches.flush();
}
// White bones on a black body: a line down each limb, and ribs on the trunk.
function skeleton(b, D) {
  for (let i = 0; i < b.n; i++) {
    const q = b.parts[i]; if (q.bone <= .12) continue; const h = b.half[q.h];
    v0.copy(q.p).applyMatrix4(h.m); v1.copy(q.q).applyMatrix4(h.m); lift(b, v0); lift(b, v1); D.worldStreak(v0, v1, .026, .026, BONE, 1, BEAM); D.world(6, v0, .042, BONE, .9); D.world(6, v1, .042, BONE, .9);
    if (q !== b.trunk && q.fat < .45) continue;
    for (let j = 1; j < 6; j++) { const u = j / 6, z = .9 * sin(u * PI); C.copy(q.p).lerp(q.q, u); v0.copy(C).addScaledVector(q.r, z).applyMatrix4(h.m); v1.copy(C).addScaledVector(q.r, -z).applyMatrix4(h.m); lift(b, v0); lift(b, v1); D.worldStreak(v0, v1, .014, .014, BONE, .85, BEAM); }
  }
}
const lift = (b, v) => { v.x += b.s * .9; v.z += b.c * .9; };
