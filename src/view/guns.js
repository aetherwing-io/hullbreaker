// How every gun looks: its shots (SHOT_VIEWS), its muzzle, and what it does to
// whatever it hits. Fire is layered puffs on a colour ramp, lightning is a jagged
// line that re-rolls, and anything made of metal is a real lit mesh.
import { THREE, hook } from './shared.js';
import { SHOT_VIEWS, GUN_FRAMES } from './shots.js';
import { SIGN } from './draw.js';
import './lock.js';
import { muzzle, REACH } from '../sim/guns/index.js';
import { when } from './events.js';
import { take, draw as drawBodies } from './bodies.js';
import { HUE } from './fx.js';
import { GLOW, RING, STAR, ORB, SMOKE, BEAM, LIFT, lift } from './draw.js';

const { sin, cos, atan2, hypot, floor, min, max, abs, PI, random } = Math;
const R = (a, b) => a + (b - a) * random();
const hash = n => { const v = sin(n * 127.1) * 43758.5453; return v - floor(v); };
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
// Colour lives in the body of a thing and white only in its thin core: anything
// brighter than about 2 in every channel is just white.
const RIV = [1.9, .55, .06], ARC = [.07, .72, 1.55], ARC_HOT = [.75, 1.6, 2], VIO = [.8, .16, 1.7], VIO_HOT = [1.5, .75, 2.1], GOLD = [1.9, .7, .07], HOT = [2.2, 1.4, .55], WISP = [.36, .3, 1.9], SOOT = [.05, .043, .045];

// White, gold, orange, red, soot. u is how burnt out it is.
const tint = els => (els.length > 1 && els[0] !== els[1] ? mix(HUE[els[0]], HUE[els[1]], .5) : HUE[els[0]] || HUE.R);
const RAMP = [[2.3, 1.5, .55], [1.9, .72, .07], [1.25, .27, .02], [.42, .06, .012], SOOT];
const heat = u => { const k = min(.9999, max(0, u)) * 4, i = floor(k); return mix(RAMP[i], RAMP[i + 1], k - i); };

// ---- Lightning
function jag(D, x0, y0, x1, y1, seed, o = {}) {
  const dx = x1 - x0, dy = y1 - y0, len = hypot(dx, dy) || 1, n = min(34, max(3, Math.round(len / (o.step || .5)))), nx = -dy / len, ny = dx / len;
  const amp = (o.amp ?? .3) * min(1, len / 2.2), w = o.w ?? .06, c = o.c || ARC, a = o.a ?? 1, d = o.d ?? .15;
  let px = x0, py = y0;
  for (let i = 1; i <= n; i++) {
    const u = i / n, env = i === n ? 0 : min(1, u * 5, (1 - u) * 5) * .6 + .4;
    const off = ((hash(seed + i * 3.7) - .5) * 1.5 + (hash(seed * 1.7 + floor(i / 3) * 9.1) - .5) * 1.4) * amp * env, k = u + (i < n ? (hash(seed + i * 8.3) - .5) * .5 / n : 0);
    const x = x0 + dx * k + nx * off, y = y0 + dy * k + ny * off;
    D.beam(px, py, x, y, w * 4, c, a * .3, d, 1); D.beam(px, py, x, y, w * 1.5, c, a, d + .01, 1); D.beam(px, py, x, y, w * .55, o.hot || ARC_HOT, a, d + .02);
    if (o.forks && i < n - 1 && hash(seed + i * 5.1) < o.forks) {
      const f = atan2(dy, dx) + (hash(seed + i) < .5 ? -1 : 1) * (.4 + hash(seed + i * 2) * .8), l = (.4 + hash(seed + i * 4) * 1.1) * (o.far || 1), mx = x + cos(f) * l * .5 + nx * .1, my = y + sin(f) * l * .5 + ny * .1;
      D.beam(x, y, mx, my, w * .9, c, a * .9, d, 1); D.beam(mx, my, x + cos(f + .3) * l, y + sin(f + .3) * l, w * .5, c, a * .7, d, 1);
    }
    px = x; py = y;
  }
}
const roll = (t, hz = 26) => floor(t * hz) * 13.7;

// Light that lives for a few frames after its cause: shocks, ghosts, scorches.
const live = [];
const linger = (life, draw, on) => { if (live.length < 160) live.push({ t: 0, life, draw, on }); };
// on: the event of a shot into a surface. When the surface goes (a gate that opens, a wall that breaks,
// a lift that moves on) its scar goes with it, or it hangs in the air.
const bare = (T, e) => !T.solid(e.x - e.nx * .15, e.y - e.ny * .15) && !(abs((T.ground(e.x, e.y + .4, .2)?.y ?? -99) - e.y) < .6);
// Where things have been. Kept here, not on the shot: the view never writes there.
const PAST = new WeakMap();
function past(s, n, gap = .12) {
  let q = PAST.get(s); if (!q) PAST.set(s, q = []);
  if (!q.length || hypot(q[0].x - s.x, q[0].y - s.y) > gap) { q.unshift({ x: s.x, y: s.y }); if (q.length > n) q.pop(); }
  return q;
}
function ribbon(D, s, n, w, c, a = 1, d = .05, gap) {
  const q = past(s, n, gap); let px = s.x, py = s.y;
  for (let i = 0; i < q.length; i++) { const k = 1 - i / q.length; D.beam(px, py, q[i].x, q[i].y, w * k, c, a * k * k, d, i > 1 ? 1 : 0); px = q[i].x; py = q[i].y; }
}
// A beam that left the hull at an outside corner carries on, straight, into the air.
function onward(D, x, y, a, w, c, alpha, len = 26) {
  const P = D.path, e = cos(a) > 0 ? -.03 : .03, q = P.span(x + e), p = P.at(x, y, 0, v0);
  v1.set(p.x + cos(a) * q.c * len, p.y + sin(a) * len, p.z - cos(a) * q.s * len);
  D.worldStreak(p, v1, w, w * .5, c, alpha, BEAM);
}
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3();
// Out there nothing is bent any more: d metres on along the line it left by, k to the side of it.
const OUT = { x: 0, y: 0, z: 0, ux: 0, uy: 0, uz: 0, nx: 0, nz: 0, from(D, x, y, a) { const P = D.path, q = P.span(x + (cos(a) > 0 ? -.03 : .03)), p = P.at(x, y, 0, v0); this.x = p.x; this.y = p.y; this.z = p.z; this.ux = cos(a) * q.c; this.uy = sin(a); this.uz = -cos(a) * q.s; this.nx = -sin(a) * q.c; this.ny = cos(a); this.nz = sin(a) * q.s; return this; },
  line(D, d0, k0, d1, k1, w0, w1, c, a, pure) { const o = this; D.add.push(o.x + o.ux * d0 + o.nx * k0, o.y + o.uy * d0 + o.ny * k0, o.z + o.uz * d0 + o.nz * k0, o.x + o.ux * d1 + o.nx * k1, o.y + o.uy * d1 + o.ny * k1, o.z + o.uz * d1 + o.nz * k1, c[0], c[1], c[2], a, w0, w1, BEAM, pure); } };
// Lightning goes on as lightning, and gives out.
function crackle(D, x, y, a, w, c, hot, alpha, len, seed) {
  const O = OUT.from(D, x, y, a), n = max(4, Math.round(len / .8)); let k0 = 0;
  for (let i = 1; i <= n; i++) { const u = i / n, e = 1 - u, k1 = (hash(seed + i * 3.7) - .5) * 1.1 * min(1, u * 5), d0 = len * (i - 1) / n, d1 = len * u; O.line(D, d0, k0, d1, k1, w * 3, w * 3 * e, c, alpha * e * .35, 1); O.line(D, d0, k0, d1, k1, w * 1.4, w * 1.4 * e, c, alpha * e, 1); O.line(D, d0, k0, d1, k1, w * .5, w * .5 * e, hot, alpha * e, 0); k0 = k1; }
}

// ---- Metal: saws, nails and missiles are instanced meshes lit like everything else.
const METAL = ['saw', 'nail', 'missile', 'brass', 'halfR', 'halfA', 'halfS', 'halfB'], M = {}, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), qz = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), sc = new THREE.Vector3();
function metal(scene) {
  if (M.scene === scene) return; M.scene = scene;
  const make = (geo, o, n) => { const i = new THREE.InstancedMesh(geo, hook(new THREE.MeshStandardMaterial({ metalness: .75, roughness: .34, ...o })), n); i.frustumCulled = false; i.castShadow = true; i.count = i.n = 0; scene.add(i); return i; };
  const saw = new THREE.Shape(), teeth = 11;
  for (let i = 0; i < teeth; i++) { const a = i / teeth * PI * 2, b = (i + .82) / teeth * PI * 2; if (i) saw.lineTo(cos(a) * .4, sin(a) * .4); else saw.moveTo(.4, 0); saw.quadraticCurveTo(cos(a + .3) * .46, sin(a + .3) * .46, cos(b) * .6, sin(b) * .6); }
  saw.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, .13, 0, PI * 2, true); saw.holes.push(hole);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .4, h = new THREE.Path(); h.absarc(cos(a) * .27, sin(a) * .27, .055, 0, PI * 2, true); saw.holes.push(h); }
  const sg = new THREE.ExtrudeGeometry(saw, { depth: .05, bevelEnabled: true, bevelSize: .025, bevelThickness: .03, bevelSegments: 1, curveSegments: 8 }); sg.translate(0, 0, -.025);
  M.saw = make(sg, { color: '#d8dbe2', emissive: '#5a2bd0', emissiveIntensity: .12, metalness: .55 }, 12);
  M.nail = make(new THREE.LatheGeometry([[0, .36], [.035, .2], [.045, -.22], [.05, -.24], [.13, -.26], [.13, -.33], [0, -.34]].map(p => new THREE.Vector2(...p)), 7), { color: '#c2c7cf', emissive: '#ff6a1e', emissiveIntensity: .07 }, 24);
  M.nail.geometry.rotateZ(-PI / 2);
  M.missile = make(new THREE.LatheGeometry([[0, .34], [.05, .26], [.085, .12], [.085, -.14], [.05, -.18], [.07, -.24], [0, -.24]].map(p => new THREE.Vector2(...p)), 8), { color: '#d9d2ea', emissive: '#6a2cff', emissiveIntensity: .25 }, 40);
  M.missile.geometry.rotateZ(-PI / 2);
  // Half a gun, as in the corner of the screen: the older one has its slant on the left.
  const hs = new THREE.Shape([[-.3, .24], [.14, .24], [.14, -.24], [-.3, -.24], [-.44, -.1], [-.44, .1]].map(p => new THREE.Vector2(...p))), hg = new THREE.ExtrudeGeometry(hs, { depth: .16, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 1 }); hg.translate(.15, 0, -.08);
  for (const [k, c] of [['R', '#ffbe45'], ['A', '#5fe0ff'], ['S', '#b98bff'], ['B', '#ff4a26']]) M['half' + k] = make(hg, { color: c, emissive: c, emissiveIntensity: .12, metalness: .1, roughness: .6 }, 4);
  M.brass = make(new THREE.LatheGeometry([[0, .1], [.03, .1], [.036, -.06], [.042, -.1], [0, -.1]].map(p => new THREE.Vector2(...p)), 6), { color: '#c8a558', emissive: '#8a6a30', emissiveIntensity: .22 }, 48);
}
// Spent casings: red hot out of the breech, they tumble, bounce on the deck and cool.
const shells = [];
function eject(e, face, n, s) {
  for (let i = 0; i < n && shells.length < 48; i++) shells.push({ x: e.x - cos(e.a) * .85, y: e.y - sin(e.a) * .85 + .08, d: .3, vx: -face * R(2.2, 5), vy: R(6.5, 9.5), vd: R(.2, 2.2), a: R(0, 6), w: R(14, 30) * -face, t: 0, s });
}
function brass(run, D, dt) {
  for (let i = shells.length - 1; i >= 0; i--) {
    const c = shells[i]; c.t += dt; if (c.t > 1.25) { shells.splice(i, 1); continue; }
    c.vy -= 36 * dt; const y = c.y + c.vy * dt; c.x += c.vx * dt; c.d += c.vd * dt; c.a += c.w * dt;
    const g = c.vy < 0 && c.d < 2 && run.T.ground(c.x, c.y + .1, .1);
    if (g && y < g.y + .05) { c.y = g.y + .05; c.vy *= -.42; c.vx *= .55; c.vd *= .5; c.w *= -.5; } else c.y = y;
    put(D, M.brass, c.x, c.y, c.d, c.a, c.s * .75 * min(1, (1.25 - c.t) * 6));
    if (c.t < .1) D.sprite(GLOW, c.x, c.y, .12 * c.s, heat(.25 + c.t), (.1 - c.t) * 4, c.d);   // hot for a blink. Orange that glows longer means danger, and these don't hurt anybody
  }
}
function put(D, mesh, x, y, d, a, s = 1, sx = s, yaw = 0) {
  if (!mesh || mesh.n >= mesh.instanceMatrix.count) return;
  D.path.at(x, y, d, v0); q4.setFromAxisAngle(Y, D.path.heading(x) + yaw); qz.setFromAxisAngle(Z, a); q4.multiply(qz);
  const n = lift(v0.x, v0.y, v0.z); if (n < 1) v0.sub(LIFT.eye).multiplyScalar(n).add(LIFT.eye);
  mesh.setMatrixAt(mesh.n++, m4.compose(v0, q4, sc.set(sx * n, s * n, s * n)));
}

// ---- Fire
// One puff of flame. u: 0 fresh, 1 burnt out.
function lick(D, x, y, r, u, seed, a = 1, d = 0) {
  D.sprite(SMOKE, x, y, r * (1.05 + u * .3), heat(u), a * (u < .75 ? .92 : (1 - u) * 3.2), d, seed * 6 + u * 2.4, seed);
}
function blaze(D, x, y, w, h, t, seed, a = 1, d = .2) {
  const n = 5;
  for (let i = 0; i < n; i++) {
    const u = (t * (1.5 + hash(seed + i) * .8) + hash(seed + i * 7)) % 1, side = (hash(seed + i * 3) - .5) * 2, sway = sin(t * 7 + i * 2 + seed * 9) * .12 * u;
    lick(D, x + side * w * (1 - u * .55) + sway, y + u * h, (.2 + w * .34) * (1 - u * .5) * min(1, u * 6 + .3), .08 + u * .8, hash(seed + i * 11), a * min(1, (1 - u) * 3), d + i * .02);
  }
  D.glow(x, y + h * .25, w * 2.4, [.9, .22, .02], .3 * a, d - .1);
}

// ---- The end of the barrel you can see
// The sim fires along a line just under RIG's painted rifle. Everything here is
// drawn from the painted tip, and a shot eases onto its true line in the first
// metre: the space it's drawn in is bent there, so trails and beams bend with it.
let view = null, rig = null, seen = null, gun = { ox: 0, oy: 0 }, gunT = -1;
for (const k of ['fire', 'land', 'step', 'jump', 'gun']) when(k, v => { view = v; rig = v.rig; });
function barrel(run, t) {
  if (t === gunT && run === seen) return gun;
  gunT = t; seen = run; gun = muzzle(run); gun.ox = gun.oy = 0;
  // Cut short by a wall or a body, or no gun drawn (hurt, somersault): the sim's
  // muzzle it is. rig.js moves its star and the 'fire' event by the same rule.
  const p = run.p, bare = p.hurtT > 0 || (p.spin > 0 && p.st === 'air') || p.st === 'recover' || p.st === 'down';
  if (rig?.was && !bare && hypot(gun.x - gun.ex, gun.y - gun.ey) > REACH - .06) {
    const x = p.x + rig.tip.x - rig.was.x - gun.x, y = p.y + rig.tip.y - rig.was.y - gun.y;
    if (hypot(x, y) < .6) { gun.ox = x; gun.oy = y; gun.x += x; gun.y += y; }
  }
  return gun;
}
// Our own light thins out right around RIG: whatever he's firing, you can see him.
// Same calls as Draw, so everything below can be handed this in its place.
const veil = {
  D: null, x: 0, y: 0, get path() { return this.D.path; }, set path(p) { this.D.path = p; }, get add() { return this.D.add; },
  see(D, run) { this.D = D; this.x = run.p.x; this.y = run.p.y + run.p.h * .55; return this; },
  at(x, y) { const d = hypot(x - this.x, y - this.y); if (d >= 1.5) return 1; const u = max(0, (d - .55) / .95); return .12 + .88 * u * u * (3 - 2 * u); },
  along(x0, y0, x1, y1) { const dx = x1 - x0, dy = y1 - y0, k = min(1, max(0, ((this.x - x0) * dx + (this.y - y0) * dy) / (dx * dx + dy * dy || 1))); return this.at(x0 + dx * k, y0 + dy * k); },
  streak(x0, y0, x1, y1, w0, w1, c, a = 1, d = 0, pure = 0) { this.D.streak(x0, y0, x1, y1, w0, w1, c, a * this.along(x0, y0, x1, y1), d, pure); },
  beam(x0, y0, x1, y1, w, c, a = 1, d = 0, pure = 0) { this.D.beam(x0, y0, x1, y1, w, c, a * this.along(x0, y0, x1, y1), d, pure); },
  sprite(k, x, y, s, c, a = 1, d = 0, r = 0, q = 0) { this.D.sprite(k, x, y, s, c, a * this.at(x, y), d, r, q); },
  glow(x, y, s, c, a = 1, d = 0) { this.D.glow(x, y, s, c, a * this.at(x, y), d); },
  world(k, p, s, c, a = 1, r = 0, q = 0) { this.D.world(k, p, s, c, a, r, q); }, worldStreak(p, q, w0, w1, c, a = 1, k = 0) { this.D.worldStreak(p, q, w0, w1, c, a, k); },
};
const LEFT = new WeakMap(), bent = {
  at(x, y, d, out) { const r = hypot(x - this.x, y - this.y); if (r < 1) { const k = 1 - r * r * (3 - 2 * r); x += this.ox * k; y += this.oy * k; } return this.path.at(x, y, d, out); },
  span(x) { return this.path.span(x); }, heading(x) { return this.path.heading(x); },
};
const fromTip = draw => (D0, fx, s, t) => {
  const D = seen ? veil.see(D0, seen) : D0;
  if (s.mx === undefined || !seen || !(s.t < .35 || s.pts || s.k === 'lance')) return draw(D, fx, s, t);
  const g = barrel(seen, t); let o = LEFT.get(s); if (!o || s.k === 'sunlance') LEFT.set(s, o = { ox: g.ox, oy: g.oy });
  if (!o.ox && !o.oy) return draw(D, fx, s, t);
  const path = D.path; Object.assign(bent, { path, x: s.mx, y: s.my, ox: o.ox, oy: o.oy }); D.path = bent;
  try { draw(D, fx, s, t); } finally { D.path = path; }
};

// ---- The guns
const V = {};
V.rivet = (D, fx, s) => {
  const b = s.big, l = min(b ? 2.1 : 1.6, s.t * 46 + .3) / 46, u = (b ? .42 : .32) / 46;
  D.streak(s.x - s.vx * l, s.y - s.vy * l, s.x + s.vx * u, s.y + s.vy * u, .04, b ? .42 : .26, RIV, .95, .05, 1); D.streak(s.x - s.vx * u * 1.7, s.y - s.vy * u * 1.7, s.x + s.vx * u, s.y + s.vy * u, .08, b ? .21 : .13, HOT, 1, .1);
  if (b) D.glow(s.x, s.y, 1, RIV, .35, .05);
};
V.slug = (D, fx, s) => {
  const v = hypot(s.vx, s.vy) || 1, ux = s.vx / v, uy = s.vy / v, l = min(2.6, s.t * v + .3), big = s.n % 3 === 0;
  D.streak(s.x - ux * l, s.y - uy * l, s.x + ux * .4, s.y + uy * .4, .08, big ? .42 : .3, s.skips < 2 ? GOLD : RIV, .9, .05, 1); D.streak(s.x - ux * l * .5, s.y - uy * l * .5, s.x + ux * .35, s.y + uy * .35, .05, big ? .19 : .13, HOT, 1, .1);
  D.glow(s.x, s.y, big ? 1.1 : .75, RIV, .3, .05);
};

V.mark = () => {};
V.bolt = (D, fx, s, t) => {
  const u = s.t / s.life, a = (1 - u) ** .7, P = s.pts, sd = roll(t, 30) + s.pts[0].x;
  for (let i = 1; i < P.length; i++) jag(D, P[i - 1].x, P[i - 1].y, P[i].x, P[i].y, sd + i * 31, { w: (i > 1 ? .05 : .085) * (1.25 - u), amp: .42 + u * .3, a, forks: i > 1 ? 0 : .22 });
  if (s.bend) crackle(D, P[P.length - 1].x, P[P.length - 1].y, s.a, .08 * (1.25 - u), ARC, ARC_HOT, a, 9, sd);
};
V.lance = (D, fx, s, t) => {
  const u = s.t / s.life, c = s.c, k = max(0, 1 - u) ** 1.5, w = (.09 + .62 * c) * k * (u < .12 ? 1.35 : 1), sd = roll(t, 34), dx = s.ex - s.x, dy = s.ey - s.y, L = hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  // It leaves the barrel thin and swells downrange. The halo starts clear of RIG
  // and runs behind everybody, so bodies show against it instead of drowning.
  const T = min(L, 4.2), n0 = 6;
  for (let i = 0; i < n0; i++) { const a = T * i / n0, b = T * (i + 1) / n0, q = .22 + .78 * ((i + .5) / n0) ** .8; D.beam(s.x + ux * a, s.y + uy * a, s.x + ux * b, s.y + uy * b, w * q, ARC, min(1, k * 1.4), .05, 1); D.beam(s.x + ux * a, s.y + uy * a, s.x + ux * b, s.y + uy * b, w * .42 * q, [1.2, 2, 2.4], min(1, k * 2), .12); if (i > 2) D.beam(s.x + ux * a, s.y + uy * a, s.x + ux * b, s.y + uy * b, w * 2 * q, [.02, .2, .8], .1 * (i - 2) * k, -.7, 1); }
  if (L > T) { const x = s.x + ux * T, y = s.y + uy * T; D.beam(x, y, s.ex, s.ey, w * 2, [.02, .2, .8], .45 * k, -.7, 1); D.beam(x, y, s.ex, s.ey, w, ARC, min(1, k * 1.4), .05, 1); D.beam(x, y, s.ex, s.ey, w * .42, [1.2, 2, 2.4], min(1, k * 2), .12); }
  if (c > .25) {
    // The air it went through stays charged for a moment.
    const n = c > .8 ? 3 : 2;
    for (let i = 0; i < n; i++) jag(D, s.x + ux * min(L, 2), s.y + uy * min(L, 2), s.ex, s.ey, sd + i * 77, { w: .035 + .03 * c, amp: .35 + c * .9 * (.4 + u), a: (1 - u) * .8, step: 1.3, d: .2 });
    for (let i = 0; i < 9 * c; i++) { const q = 3 + (hash(i * 4.1 + s.a) * L * 1.02 + u * 3) % L; D.sprite(RING, s.x + ux * q, s.y + uy * q, (.35 + u * 1.5) * (.5 + c * .5), ARC, (1 - u) * .28, .1, 0, u); }
  }
  if (s.bend) onward(D, s.ex, s.ey, s.a, w, ARC, k, 40);
};

V.dart = (D, fx, s) => {
  const v = hypot(s.vx, s.vy) || 1, ux = s.vx / v, uy = s.vy / v;
  ribbon(D, s, 20, .27, VIO, .9, .08, .2);
  for (const k of [-1, 1]) D.streak(s.x + ux * .4, s.y + uy * .4, s.x - ux * .3 - uy * .24 * k, s.y - uy * .3 + ux * .24 * k, .05, .1, VIO_HOT, 1, .15); D.glow(s.x, s.y, .7, VIO, .45, .1);
};
V.missile = (D, fx, s, t) => {
  const f = s.foe && !s.foe.dead ? atan2(s.foe.y + s.foe.h / 2 - s.y, s.foe.x - s.x) : s.aim, still = s.hang ? min(1, (s.t - .2) / .2) : 0;
  let a = s.face ?? s.aim; if (s.hang) { let d = f - a; d -= Math.round(d / (PI * 2)) * PI * 2; a += d * still; }
  put(D, M.missile, s.x, s.y, .1, a, 1.9, 1.9);
  if (s.lit) {
    ribbon(D, s, 18, .3, VIO, .9, .02, .24);
    D.streak(s.x - cos(a) * 1.7, s.y - sin(a) * 1.7, s.x - cos(a) * .35, s.y - sin(a) * .35, .02, .3, VIO_HOT, 1, .12);
    D.glow(s.x - cos(a) * .35, s.y - sin(a) * .35, .75, VIO, .7, .1);
    if (s.t - s.light < .06) D.sprite(STAR, s.x - cos(a) * .3, s.y - sin(a) * .3, 1.5, VIO_HOT, 1, .3, s.u * 3);
    if (random() < .5) fx.puff(fx.at(s.x - cos(a) * .4, s.y - sin(a) * .4, 0), fx.dir(s.x, -cos(a) * 2, -sin(a) * 2), [.16, .12, .2], .5, .2, 1.8, .4);
  } else {
    if (s.t < .2) ribbon(D, s, 9, .16, [.5, .3, .8], .6, .02, .14);
    // Waiting: a blinking eye that speeds up.
    const b = floor(s.t * (s.t > .3 ? 26 : 13)) % 2;
    if (s.t > .14) D.sprite(STAR, s.x + cos(a) * .6, s.y + sin(a) * .6, b ? .62 : .25, VIO_HOT, b ? 1 : .5, .3); if (s.t > .14) D.glow(s.x, s.y, .9, VIO, .22, 0);
  }
};

V.flame = (D, fx, s, t) => {
  const u = s.t / s.life, big = s.big, r = s.r * (big ? 1.12 : 1), v = s.o ? s.v : hypot(s.vx, s.vy), tx = s.o ? s.tx : s.vx / (v || 1), ty = s.o ? s.ty : s.vy / (v || 1);
  const uu = (u * (big ? .84 : .94)) ** (big ? 1.05 : 1.15);
  if (!big && u < .16) D.streak(s.x - tx * .5, s.y - ty * .5, s.x + tx * .2, s.y + ty * .2, .05, .12, [.5, 1.1, 3], .8, .1);
  // The torch at full length is quick: a hot core joins one puff to the next, so it stays one flame.
  if (!big && !s.o && u < .5) { const l = min(1.25, s.t * v), k = 1 - u * 2; D.streak(s.x - tx * l, s.y - ty * l, s.x + tx * .25, s.y + ty * .25, r * .55, r * .8, heat(.12 + u * .7), .75 * k, .02, 1); D.streak(s.x - tx * l, s.y - ty * l, s.x + tx * .3, s.y + ty * .3, r * 1.5, r * 1.5, [.9, .3, .03], .3 * k, -.1, 1); }   // a streak has soft ends. A beam left a cut edge behind every puff
  // A tongue reaching along the flow, then the ragged body of the flame.
  if (u < .6) D.streak(s.x - tx * r * 1.5, s.y - ty * r * 1.5, s.x + tx * r * .9, s.y + ty * r * .9, r * .3, r * .75, heat(uu * .6 + .48), .22 * (1 - u), -.05);
  lick(D, s.x, s.y, r, uu, s.seed, big ? .95 : .85, (s.seed - .5) * r * .8);
  if (random() < (big ? .1 : .05)) fx.ember(fx.at(s.x, s.y, R(-.4, .6)), fx.dir(s.x, tx * v * .4 + R(-2, 2), ty * v * .4 + R(1, 4), R(-1, 1)), GOLD, .8, .07);
  if (big && u > .7 && random() < .05) fx.puff(fx.at(s.x, s.y + r * .3, R(-.8, 0)), fx.dir(s.x, tx * 1.5, 2.2), SOOT, 1.1, .7, 1.5, .4);
};
V.fire = (D, fx, s, t) => {
  const k = min(1, s.t * 7, (s.life - s.t) * 2.2);
  blaze(D, s.x, s.y + .05, .62 * k + .1, 1.15 * k, t, s.seed * 50, 1, .25);
  if (s.els === 'SB') D.glow(s.x, s.y + .1, 1.5, VIO, .3 * k, .3);
  if (random() < .06 * veil.at(s.x, s.y)) fx.ember(fx.at(s.x + R(-.5, .5), s.y + .3, R(-.2, .5)), fx.dir(s.x, R(-1, 1), R(2, 5)), GOLD, 1, .06);
};

const VAST = 4.6;   // metres: bigger than anything that isn't part of a boss
V.nail = (D, fx, s, t) => {
  if (s.loose) { const k = min(1, (s.life - s.t) * 5); put(D, M.nail, s.x, s.y, .3, s.a - s.t * 13 * (cos(s.a) < 0 ? -1 : 1), 1.9 * k, 2.6 * k); return; }
  const a = s.stuck ? s.a : atan2(s.vy, s.vx), fade = s.stuck && s.life - s.t < .8 ? (floor(s.t * 14) % 2 ? .3 : 1) : 1;
  if (!s.stuck) {
    // Hot from the barrel, and live: the current runs ahead of the point.
    put(D, M.nail, s.x, s.y, .1, a, 2, 2.8); ribbon(D, s, 7, .2, RIV, .8, .04, .3); D.streak(s.x - cos(a) * 1.5, s.y - sin(a) * 1.5, s.x + cos(a) * .3, s.y + sin(a) * .3, .02, .2, HOT, .8, .05);
    D.glow(s.x + cos(a) * .7, s.y + sin(a) * .7, .6, ARC, .6, -.1); D.sprite(STAR, s.x + cos(a) * .8, s.y + sin(a) * .8, .4 + hash(roll(t, 30) + s.y) * .3, ARC, .8, .25, t * 9); return;
  }
  // A spike as long as RIG's arm, driven in at the angle it came.
  const l = s.f ? .55 : .5, hx = s.x - cos(a) * l * 1.9, hy = s.y - sin(a) * l * 1.9;
  put(D, M.nail, s.x - cos(a) * l, s.y - sin(a) * l, .25, a, 1.9, 2.7);
  D.glow(hx, hy, (s.f ? .34 : .6) + sin(t * 23 + s.x * 5) * .1, ARC, .8 * fade, .4);
  if (!s.f) { D.glow(s.x, s.y, 1.1, ARC, .22 * fade, .1); if (hash(roll(t, 9) + s.x * 3) < .3) { const q = hash(roll(t, 18) + s.y) * 6.28; jag(D, hx, hy, hx + cos(q) * .55, hy + sin(q) * .55, roll(t, 22) + s.x, { w: .025, amp: .5, step: .16, a: .9 * fade, d: .4 }); } }
  if (s.f && !s.f.dead) {
    // In somebody: current runs behind them, so they stand out black and spiked
    // against it. Now and then a thread crosses in front.
    // In something the size of a streetcar it stays round the nail: fifteen glows as wide
    // as that would be fog.
    const f = s.f, vast = max(f.w, f.h) > VAST, y = f.y + f.h * .5, q = hash(roll(t, 14) + s.dx * 9 + s.dy * 5), a1 = hash(roll(t, 14) + s.dy * 7) * 6.28; if (q < .3) jag(D, hx, hy, vast ? s.x + cos(a1) * 1.5 : f.x - s.dx * .8, vast ? s.y + sin(a1) * 1.5 : y - s.dy * .8, roll(t, 20) + s.x, { w: q < .06 ? .02 : .04, amp: .5, step: .22, d: q < .06 ? .6 : -.7 });
    D.glow(vast ? s.x : f.x, vast ? s.y : y, vast ? 1.7 : max(f.w, f.h) * 1.1, ARC, .1 + .05 * sin(t * 40 + s.dx * 20), -.8);
  }
};
const VIOLET = { trail: [.42, .06, 1.1], edge: VIO, hot: VIO_HOT };
V.saw = (D, fx, s, t, H = VIOLET) => {
  const end = min(1, (s.life - s.t) * 6), biting = !!s.f, way = s.o ? s.way : (s.vx < 0 ? -1 : 1), spin = -t * 46 * (way || 1), q = past(s, 10, .3), cx = s.o ? s.nx : 0, cy = s.o ? s.ny : 0, jx = biting ? R(-.05, .05) : 0, jy = biting ? R(-.05, .05) : 0;
  if (!s.o && !biting) {
    // In the air: a slash of violet with a hot edge, as wide as the blade.
    let px = s.x, py = s.y;
    for (let i = 0; i < q.length; i++) { const k = 1 - i / q.length, d = q[i]; if (hypot(d.x - px, d.y - py) < 2) { D.beam(px, py, d.x, d.y, .95 * k * end, H.trail, .5 * k, -.12, 1); D.beam(px, py, d.x, d.y, .34 * k * end, H.hot, .75 * k * k, -.06, i > 2 ? 1 : 0); } px = d.x; py = d.y; }
    if (random() < .7) fx.spark(fx.at(s.x, s.y, .2), fx.dir(s.x, -s.vx * .25 + R(-4, 4), -s.vy * .25 + R(-4, 4)), random() < .5 ? H.edge : GOLD, .3, .04);
  } else for (let i = q.length - 1; i > 0; i--) { const k = 1 - i / q.length; D.sprite(RING, q[i].x, q[i].y, .8 * end, H.edge, .4 * k * k, -.05, 0, .85); }
  put(D, M.saw, s.x + jx, s.y + jy, .14, spin, 1.42 * end);
  // The teeth leave light behind them, so it's round and turning at any speed.
  for (let i = 0; i < 3; i++) { const a = spin * .37 + i * 2.094, r = .82 * end, b = a + .75 * (way || 1), x0 = s.x + cos(a) * r, y0 = s.y + sin(a) * r, xm = s.x + cos((a + b) / 2) * r * 1.04, ym = s.y + sin((a + b) / 2) * r * 1.04; D.beam(s.x + cos(b) * r, s.y + sin(b) * r, xm, ym, .05, biting ? GOLD : H.edge, .5, .2, 1); D.beam(xm, ym, x0, y0, biting ? .07 : .1, biting ? GOLD : H.hot, biting ? .7 : .95, .21); }
  D.sprite(RING, s.x, s.y, 1.02 * end, biting || s.slow > 0 ? GOLD : H.edge, .6, -.02, 0, .92); D.glow(s.x, s.y, 1.9, H.edge, biting ? .3 : .4, -.4);
  if (s.o || biting) {
    // Grinding: a hot groove behind it and a rooster tail of sparks.
    const tx = biting ? s.hx : s.tx, ty = biting ? s.hy : s.ty, bx = biting ? s.x + tx * .5 : s.x - cx * .28, by = biting ? s.y + ty * .5 : s.y - cy * .28;
    if (s.o) { let px = bx, py = by; for (let i = 0; i < q.length; i++) { const k = 1 - i / q.length, x = q[i].x - cx * .28, y = q[i].y - cy * .28; if (hypot(x - px, y - py) < 1) D.beam(px, py, x, y, .09 * k + .02, i < 3 ? HOT : GOLD, k, .3); px = x; py = y; } }
    for (let i = 0; i < (biting ? 4 : 2); i++) fx.spark(fx.at(bx, by, R(0, .5)), fx.dir(s.x, -tx * R(4, biting ? 19 : 13) + cx * R(1, 7) + (biting ? -ty * R(-7, 7) : 0), -ty * R(4, 13) + cy * R(1, 7) + (biting ? R(1, 12) : 0), R(-1, 4)), random() < .6 ? GOLD : HOT, .45, .05, 30, .6);
    D.glow(bx, by, biting ? .5 : .7, biting ? RIV : GOLD, biting ? .4 : .6, .3); if (biting) { D.sprite(STAR, bx, by, R(.3, .6), RIV, .7, .4, R(0, 6)); if (floor(t * 60) % 5 === 0) fx.light(fx.at(bx, by, 1.1), GOLD, 15, 8, .09); }
  }
};
V.flak = (D, fx, s) => {
  const v = hypot(s.vx, s.vy) || 1, ux = s.vx / v, uy = s.vy / v, l = min(1.4, s.t * v + .1);
  D.streak(s.x - ux * l, s.y - uy * l, s.x + ux * .22, s.y + uy * .22, .05, .3, [1.8, .36, .02], .9, .1, 1); D.streak(s.x - ux * .5, s.y - uy * .5, s.x + ux * .25, s.y + uy * .25, .05, .15, HOT, 1, .15);
  if (random() < .7) fx.puff(fx.at(s.x, s.y, 0), fx.dir(s.x, ux * 3, uy * 3), [.2, .15, .12], .4, .26, 1.5, .5);
};

const INDIGO = [.05, .05, .62], COLD = [1.05, 1.15, 2.3];
// deep: the air round it, body: the bolt, core: its middle, thread: what winds round it. Somebody
// else's lightning is the same drawing in other colours (drawClap and marked are exported for Killer T).
const OURS = { deep: INDIGO, body: WISP, core: COLD, thread: ARC, light: [1.1, 1.3, 3.2] };
V.clap = (D, fx, s, t, H = OURS) => {
  // Like the real thing it strikes twice down the same road: a stroke, a blink, the return
  // stroke, and then the burnt air. It's in the first body at once and runs on through the rest.
  const P = s.pts, u = s.t / s.life, c = s.c, two = u > .3, k = u < .22 ? 1 : u < .3 ? .35 : u < .52 ? 1 : max(0, (1 - u) / .48) ** 1.5, w = (.13 + .17 * c) * (two ? .75 : 1.1) * (.35 + .65 * k), sd = P[1].x * 7 + P[1].y * 3 + (two ? 41 : 0), hum = roll(t, 30);
  for (let i = 1; i < P.length; i++) {
    if (s.t < (i - 1) * .014) break;
    const a = P[i - 1], b = P[i], dx = b.x - a.x, dy = b.y - a.y, len = hypot(dx, dy) || 1, z = min(1, .3 + len / 8);   // a short hop is a thin one, or a crowd would be a white wall
    // The air round it glows wide and deep, behind everybody.
    D.beam(a.x, a.y, b.x, b.y, (1.1 + 1.5 * c) * z, H.deep, .75 * k, -.75, 1); D.beam(a.x, a.y, b.x, b.y, (.5 + .5 * c) * z, H.body, .22 * k, -.3, 1);
    if (len > .3) {
      jag(D, a.x, a.y, b.x, b.y, sd + i * 31, { w: w * z, amp: .62, c: H.body, hot: H.core, a: k, forks: two ? .12 : .34, far: 1.5 + c, step: .34, d: .2 });
      // Two cyan threads wound round the trunk, never the same from one frame to the next.
      if (u < .75) for (const g of [1, -1]) {
        let px = a.x, py = a.y; const n = min(22, max(3, Math.round(len / .4)));
        for (let j = 1; j <= n; j++) { const q = j / n, o = (sin(j * 1.35 - t * 40) * g * 1.2 + (hash(hum + j * 5 + g + i * 9) - .5) * 1.5) * (.2 + .22 * c) * min(1, (1 - q) * 6), x = a.x + dx * q - dy / len * o, y = a.y + dy * q + dx / len * o; D.beam(px, py, x, y, .05 + .035 * c, H.thread, k * .95, .24, 1); px = x; py = y; }
      }
    }
    // Whoever it went through stands dark in front of it, with sparks crawling off them.
    if (b.n) {
      const r = .9 + .14 * b.n; D.glow(b.x, b.y, r * 2.2, H.deep, .8 * k, -.8); D.sprite(RING, b.x, b.y, r * (.7 + u * 1.7), H.body, (1 - u) * .8, -.2, 0, .7 + u * .28); D.sprite(STAR, b.x, b.y, r * .62, H.body, k * .6, .45, sd + i);
      if (u < .7) for (let j = 0; j < 3 + b.n; j++) { const q = hash(sd + i * 5 + j * 3.3) * 6.28, l = r * (.8 + hash(hum + j) * .9); jag(D, b.x + cos(q) * r * .35, b.y + sin(q) * r * .35, b.x + cos(q) * l, b.y + sin(q) * l, hum + j * 9, { w: .035, amp: .6, c: j % 2 ? H.thread : H.body, step: .26, a: k, d: .3 }); }
    }
  }
  const z = P[P.length - 1]; if (s.bend) crackle(D, z.x, z.y, s.a, w, H.body, H.core, k, 9, sd + 7);
  if (floor(t * 60) % 2 === 0 && u < .55) { const q = P[1 + floor(hash(hum) * (P.length - 1))]; fx.light(fx.at(q.x, q.y, 1.6), H.light, 14 + 22 * c, 18, .09); }
};
// Who is marked: a ring that snaps shut on them, a spark going round it for every mark,
// and the road the bolt will take, as thin as a hair until it's taken.
const AGE = new WeakMap(), road = [], FAINT = { w: .02, amp: .5, c: WISP, a: .75, step: .55, d: .12 };
export function marked(D, g, m, t, dt, H = OURS) {
  road.length = 0; FAINT.c = H.body; let ax = m.x, ay = m.y;
  for (const q of g.marks) { AGE.set(q, (AGE.get(q) || 0) + dt); const o = road.find(p => (p.q.f || p.q.c || p.q.w.o) === (q.f || q.c || q.w.o)); if (o) { o.n++; o.q = q; } else road.push({ q, n: 1 }); }
  while (road.length) {
    let k = 0, bd = 1e9; for (let i = 0; i < road.length; i++) { const d = hypot(road[i].q.x - ax, road[i].q.y - ay); if (d < bd) { bd = d; k = i; } }
    const { q, n } = road.splice(k, 1)[0], f = q.f, x = q.x, y = q.y, r = min(2.2, f ? max(f.w, f.h) * .52 + .2 : .65), age = AGE.get(q), snap = max(0, 1 - age / .12);
    jag(D, ax, ay, x, y, roll(t, 16) + k * 7 + x, FAINT); D.beam(ax, ay, x, y, .3, H.deep, .5, -.6, 1);
    D.sprite(RING, x, y, r * (1.19 + snap * 1.4), H.body, .95 - snap * .4, .3, 0, .9); D.sprite(RING, x, y, r * (.9 + .06 * sin(t * 30)), H.thread, .35, .3, 0, .95); D.glow(x, y, r * 1.7, H.body, .22 + .05 * n, -.6);
    for (let i = 0; i < n; i++) { const a = t * 7 + i * PI * 2 / n, e = i === n - 1 ? 1 + snap : 1; D.sprite(STAR, x + cos(a) * r, y + sin(a) * r, .55 * e, H.thread, 1, .4, a); D.beam(x + cos(a) * r, y + sin(a) * r, x + cos(a - .5) * r, y + sin(a - .5) * r, .05, H.thread, .7, .35, 1); }
    ax = x; ay = y;
  }
}
V.sunlance = (D, fx, s, t) => {
  const P = s.pts, n = P.length - 1; if (n < 1) return;
  const f = s.fade, c = s.c, w = s.w * f * (1 + sin(t * 70) * .05), sd = roll(t, 28);
  for (let i = 1; i <= n; i++) {
    const a = P[i - 1], b = P[i], e = n > 14 && !s.end && !s.bend ? min(1, (n - i + .35) / 5) : 1, q = min(1, .3 + i * .16) * (.3 + .7 * e), k = (1 + .3 * sin(t * 40 - i * 1.3) * c) * q;   // it thins out at the end: nothing cuts it off
    // Thin at the barrel; the halo comes in downrange and stays behind everybody.
    if (i > 2) D.beam(a.x, a.y, b.x, b.y, w * 2.7 * k, [.7, .1, .01], .45 * f * e * min(1, (i - 2) / 3), -.7, 1); D.beam(a.x, a.y, b.x, b.y, w * 1.5 * k, [1.7, .6, .04], .85 * f * e, i < 4 ? -.1 : .05, 1); D.beam(a.x, a.y, b.x, b.y, w * .55 * q, [2.4, 1.8, .9], f * e, .1);
  }
  // Plasma: two cyan threads wind round it, and beads of light run out along it.
  for (const g of [1, -1]) {
    let px = P[0].x, py = P[0].y;
    for (let i = 1; i <= n; i++) for (const h of [.25, .5, .75, 1]) {
      const a = P[i - 1], b = P[i], l = hypot(b.x - a.x, b.y - a.y) || 1, q = (sin((i + h) * 1.5 - t * 34) * g * 1.3 + (hash(sd + i * 5 + h * 9 + g) - .5) * .9) * (w + .06), x = a.x + (b.x - a.x) * h - (b.y - a.y) / l * q, y = a.y + (b.y - a.y) * h + (b.x - a.x) / l * q;
      D.beam(px, py, x, y, .05 + .04 * c, ARC, .95 * f, .2, 1); px = x; py = y;
    }
  }
  for (let i = 0; i < 4; i++) { const q = min(n, 2.5 + ((t * 3.4 + i / 4) % 1) * n), j = min(n - 1, floor(q)), k = q - j; D.glow(P[j].x + (P[j + 1].x - P[j].x) * k, P[j].y + (P[j + 1].y - P[j].y) * k, .4 + w * 2, GOLD, .6 * f, .15); }
  D.sprite(STAR, P[0].x, P[0].y, .5 + .35 * c, GOLD, f * .8, -.3, t * 11);
  const z = P[n];
  if (s.end) { D.sprite(STAR, z.x, z.y, 1 + 1.2 * c + R(0, .4), HOT, f, .4, R(0, 6)); D.glow(z.x, z.y, 1.1 + c, GOLD, .6 * f, .3); for (let i = 0; i < 2; i++) fx.spark(fx.at(z.x, z.y, .3), fx.dir(z.x, s.end.nx * R(3, 12) + R(-6, 6), s.end.ny * R(3, 12) + R(-3, 8), R(0, 5)), HOT, .4, .05); }
  if (s.bend) {
    // Round a corner it's the same plasma, threads and all, for as far as it reaches.
    let gone = 0; for (let i = 1; i <= n; i++) gone += hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y);
    const O = OUT.from(D, z.x, z.y, atan2(z.y - P[n - 1].y, z.x - P[n - 1].x)), L = max(6, 8 + 9 * c - gone), m = max(8, Math.round(L)), g0 = min(1, .3 + n * .16);
    for (let i = 1; i <= m; i++) { const d0 = L * (i - 1) / m, d1 = L * i / m, e = min(1, (m - i + .35) / (m * .7)), q = g0 * (.3 + .7 * e), k = (1 + .3 * sin(t * 40 - (n + i) * 1.3) * c) * q; O.line(D, d0, 0, d1, 0, w * 2.7 * k, w * 2.7 * k, [.7, .1, .01], .45 * f * e, 1); O.line(D, d0, 0, d1, 0, w * 1.5 * k, w * 1.5 * k, [1.7, .6, .04], .85 * f * e, 1); O.line(D, d0, 0, d1, 0, w * .55 * q, w * .55 * q, [2.4, 1.8, .9], f * e, 0); }
    for (const g of [1, -1]) { let k0 = 0, d0 = 0; for (let i = 1; i <= m * 4; i++) { const d1 = L * i / m / 4, e = min(1, (m * 4 - i) / (m * 2.8)), k1 = (sin((n + i / 4) * 1.5 - t * 34) * g * 1.3 + (hash(sd + i * 5 + g) - .5) * .9) * (w + .06) * (.4 + .6 * e); O.line(D, d0, k0, d1, k1, .05 + .04 * c, .05 + .04 * c, ARC, .95 * f * e, 1); k0 = k1; d0 = d1; } }
  }
  if (floor(t * 60) % 3 === 0) { const q = P[floor(n * .5)]; fx.light(fx.at(q.x, q.y + .4, 1.2), [3, 1.6, .5], 20 + 24 * c, 14, .09); }
};
V.firefly = (D, fx, s, t) => {
  const fl = (.75 + .25 * sin(t * 37 + s.seed * 40)) * (s.half ? .85 : 1), dive = !s.ring;
  // The ring goes round behind him. Only a diver comes out in front.
  const d = dive ? 0 : -.55;
  ribbon(D, s, dive ? 15 : 10, dive ? .24 : .12, dive ? [1.7, .4, .1] : [.8, .2, 1.3], dive ? .9 : .7, .05 + d, .14);
  D.glow(s.x, s.y, s.half ? .7 : dive ? 1.1 : .6, [1.5, .36, .04], .6 * fl, .1 + d); D.sprite(ORB, s.x, s.y, s.half ? .28 : dive ? .42 : .3, [2, .8, .1], fl, .2 + d);
  if (dive && random() < .4 * veil.at(s.x, s.y)) fx.ember(fx.at(s.x, s.y, .1), fx.dir(s.x, R(-1, 1), R(-1, 1)), GOLD, .5, .06);
};

export const drawClap = V.clap, drawSaw = V.saw;
for (const k in V) SHOT_VIEWS[k] = fromTip(V[k]);

// ---- Once a frame, shots or not: barrels, charges, webs, and things on fire.
let last = 0, turn = 0, flame0 = -9, flameAt = -9;
GUN_FRAMES.push((run, D0, fx, t) => {
  const D = veil.see(D0, run);
  const g = run.gun, m = barrel(run, t), p = run.p, c = g.charge || 0, sd = roll(t), dt = min(.05, max(0, t - last)); last = t;
  metal(D.add.mesh.parent); drawBodies(run, D0, fx, run.stop > 0 ? 0 : dt, t, crash, nail);

  for (let i = live.length - 1; i >= 0; i--) { const q = live[i]; q.t += dt; if (q.t >= q.life || q.on && bare(run.T, q.on)) { live.splice(i, 1); continue; } q.draw(D, q.t / q.life, t); }
  for (const f of run.foes) if (f.burn > 0 && !f.dead && !f.ghost && abs(f.x - p.x) < 24) blaze(D, f.x, f.y + f.h * .25, min(1.3, f.w * .42), min(1.9, f.h * .8 + .3), t, f.id * 7.7, min(1, f.burn * 2) * .85, .45);
  // A big web in a crowd dims a little, so RIG still shows through it.
  const wires = run.web && run.frame - run.web.frame < 6 ? run.web.links : [], many = Math.sqrt(min(1, 5 / wires.reduce((n, l) => n + (l.hot > 0), 1)));
  for (let n = 0; n < wires.length; n++) {
    const l = wires[n], a = l.a.f || l.a, b = l.b.f || l.b; let twin = l.a.gone || l.b.gone; for (let k = 0; k < n && !twin; k++) { const c = wires[k].a.f || wires[k].a, d = wires[k].b.f || wires[k].b; twin = a === c && b === d || a === d && b === c; }
    if (twin) continue;   // one wire is enough between the same two things
    // In the air they're a net on its way, and it has to look like something you'd not want to meet.
    const fly = !l.a.stuck || !l.b.stuck, hot = l.hot > 0 || fly, x0 = l.a.x, y0 = l.a.y, x1 = l.b.x, y1 = l.b.y, long = min(1, hypot(x1 - x0, y1 - y0) / 1.2);
    if (fly) D.beam(x0, y0, x1, y1, .7 * long, [.02, .22, .8], .55, -.6, 1);
    jag(D, x0, y0, x1, y1, roll(t, hot ? 30 : 11) + (fly ? n * 3 : x0 * 7), { w: fly ? .085 : hot ? .065 * many : .032, amp: fly ? .5 : hot ? .4 : .16, a: hot ? many : .6, forks: hot ? .2 : 0, d: .22, step: fly ? .3 : .45 });
    if (!fly) { const u = (t * 1.9 + hash(n + x0)) % 1; D.glow(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, .34, ARC_HOT, .8 * sin(u * PI), .3); }
  }
  brass(run, D, dt);
  for (const k of METAL) { M[k].count = M[k].n; M[k].n = 0; M[k].instanceMatrix.needsUpdate = true; }
  if (p.st === 'down' || p.st === 'recover') return;
  const K = g.key;
  if (K === 'AA' && c > 0) {
    const j = c >= 1 ? 1 : 0;
    for (let i = 0; i < 6 + 10 * c; i++) { const u = (t * (1.6 + c * 1.6) + hash(i * 3.3)) % 1, a = hash(i * 5.7 + floor(t * (1.6 + c * 1.6) + hash(i * 3.3))) * PI * 2, r = (1 - u) * (1 + 1.2 * c); D.streak(m.x + cos(a) * (r + .28), m.y + sin(a) * (r + .28), m.x + cos(a) * r, m.y + sin(a) * r, .01, .05, ARC, u * .9, .2); }
    D.sprite(ORB, m.x, m.y, .2 + .4 * c + (j ? R(-.04, .06) : 0), ARC, .8, .15); D.sprite(RING, m.x, m.y, .45 + .55 * c, ARC, .2 + .35 * c, -.4, 0, .8); D.sprite(STAR, m.x, m.y, (.4 + .8 * c) * (j ? R(.9, 1.25) : 1), ARC, .2 + .35 * c, -.4, t * (2 + 6 * c));
    for (let i = 0; i < 1 + floor(c * 3.5); i++) { const a = hash(sd + i * 9) * PI * 2, l = .4 + .9 * c; jag(D, m.x, m.y, m.x + cos(a) * l, m.y + sin(a) * l, sd + i, { w: .025 + .015 * c, amp: .4, step: .22, a: .9, d: .3 }); }
    // The line it will take, dim until it's worth taking.
    const l = 2 + 14 * c * c; D.streak(m.x + cos(m.a) * l, m.y + sin(m.a) * l, m.x, m.y, .01, .03 + .03 * c, ARC, .25 + (j ? .35 * (floor(t * 24) % 2) : .3 * c), .1);
    if (floor(t * 60) % 3 === 0) fx.light(fx.at(m.x, m.y, .6), ARC, 40 * c, 10, .08);
  }
  if (K === 'RR' && c > .02) {
    // Three barrels going round, getting hot.
    const hot = mix([.5, .1, .02], [3.4, 1.5, .4], c);
    turn += dt * (6 + 60 * c);
    for (let i = 0; i < 3; i++) { const q = sin(turn + i * 2.094) * .15, k = cos(turn + i * 2.094); D.beam(m.x - m.c * .5 - m.s * q, m.y - m.s * .5 + m.c * q, m.x + m.c * .06 - m.s * q, m.y + m.s * .06 + m.c * q, .05, hot, .5 + .4 * k, .3 + k * .1); }
    if (g.firing && c > .15) { const l = (.7 + 1.1 * c) * R(.6, 1.15), k = R(-.16, .16); D.streak(m.x - m.c * .1, m.y - m.s * .1, m.x + cos(m.a + k) * l, m.y + sin(m.a + k) * l, .34 * c + .1, .05, RIV, 1, .3, 1); D.streak(m.x, m.y, m.x + cos(m.a - k) * l * .6, m.y + sin(m.a - k) * l * .6, .2 * c + .06, .04, HOT, 1, .32); }
    if (!g.firing && random() < c * .5) fx.puff(fx.at(m.x, m.y, .2), fx.dir(m.x, R(-.4, .4), 2), [.4, .38, .36], .7, .16, 2.4, .35);
  }
  if ((K === 'B' || K === 'BB') && !g.firing) { const a = K === 'BB' ? 1.4 : 1; for (let i = 0; i < 3; i++) { const u = (t * 4 + i / 3) % 1; lick(D, m.x - m.c * .35 + u * .05, m.y - m.s * .35 + .1 + u * .28 * a, .11 * a * (1 - u * .6), .1 + u * .6, i * .3, .8, .3); } }
  if (g.firing && (K === 'B' || K === 'BB')) { const k = K === 'BB' ? 1.5 + c : 1; D.sprite(STAR, m.x, m.y, (K === 'BB' ? .36 : .55) * k + R(0, .2), K === 'BB' ? GOLD : [.25, .5, 1.5], .8, .3, R(0, 6)); if (t - flameAt > .25) flame0 = t; flameAt = t;
    // Its light grows out with it: at once at full length, it lit what the flame hadn't reached yet.
    const q = min(1, (t - flame0) / (K === 'BB' ? .4 : .3)); if (floor(t * 60) % 3 === 0) fx.light(fx.at(m.x + m.c * 2.4 * k * q, m.y + m.s * 2.4 * k * q, .9), [3, 1.1, .22], 24 * k * (.25 + .75 * q), (8 + 5 * k) * (.3 + .7 * q), .1); }
  if (K === 'AS' && g.marks?.length) {
    marked(D, g, m, t, dt);
    // It gathers at the barrel: a knot of light that grows a thread for every mark.
    D.sprite(ORB, m.x, m.y, .2 + .34 * c + R(-.03, .03), WISP, .9, .15); D.glow(m.x, m.y, .9 + 1.2 * c, INDIGO, .9, -.3); D.sprite(STAR, m.x, m.y, .7 + .9 * c, ARC, .6, -.2, t * 8);
    for (let i = 0; i < g.marks.length; i++) { const a = hash(sd + i * 9) * PI * 2, l = .35 + .6 * c; jag(D, m.x, m.y, m.x + cos(a) * l, m.y + sin(a) * l, sd + i, { w: .028, amp: .45, c: i % 2 ? ARC : WISP, step: .2, a: .9, d: .3 }); }
    if (floor(t * 60) % 3 === 0) fx.light(fx.at(m.x, m.y, .7), [1, 1.2, 3.4], 14 + 34 * c, 10, .08);
  }
  if (K[0] === 'A' && !g.firing && hash(floor(t * 12)) < .22) jag(D, m.x - m.c * .5, m.y - m.s * .5, m.x, m.y, sd, { w: .02, amp: .5, step: .12, a: .8, d: .3 });
});

// ---- The half that leaves
// It tumbles out of the gun over his shoulder, knocks on the deck twice and lies there a moment.
// s: how big, a: its turn. The sign rides on the front of it, or it's only a yellow stone.
export function drawHalf(D, el, x, y, d, a, s, k = 1) { put(D, M['half' + el], x, y, d, a, s * k); D.sprite(SIGN[el], x, y, .3 * s * k, [.4, .4, .38], .8, d + .14, 0); D.glow(x, y, 1.1 * s, HUE[el], .07 * k, d - .3); }
const thrown = SHOT_VIEWS.purge; SHOT_VIEWS.purge = (D, fx, s, t) => { drawHalf(D, s.els[0], s.x, s.y, .3, t * 14, 1.3); thrown(D, fx, s, t); };   // the bomb is half his gun, and you see that
when('half', (v, e, run, fx) => {
  const h = { x: e.x - e.dir * .3, y: e.y + .2, vx: -e.dir * R(3, 4.2), vy: 8.5, a: 0, w: e.dir * R(9, 13), t: 0 }; fx.burst(h.x, h.y, 5, HUE[e.el], 6, { life: .22, a: PI / 2, arc: 1.3, w: .05 });
  linger(1.9, (D, u, t) => {
    const dt = min(.05, max(0, t - (h.last ?? t))); h.last = t; h.vy -= 30 * dt; const y = h.y + h.vy * dt; h.x += h.vx * dt; h.a += h.w * dt; const g = h.vy < 0 && run.T.ground(h.x, h.y + .2, .1);
    if (g && y < g.y + .28) { h.y = g.y + .28; if (h.vy < -4) fx.burst(h.x, h.y - .2, 4, GOLD, 5, { life: .2, w: .04 }); h.vy *= -.36; h.vx *= .5; h.w *= .4; if (Math.abs(h.vy) < 1) { h.vy = 0; h.vx = 0; h.w = 0; h.a = Math.round(h.a / PI) * PI; } } else h.y = y;
    drawHalf(D, e.el, h.x, h.y, .55, h.a, 1.15, min(1, (1 - u) * 6));
  });
});
// ---- Muzzles
const BRASS = { rivet: 1, hammerstorm: 1, nailbomb: 3 };   // casings a shot
// A lick of burning gas at the barrel. It stays on the gun as RIG moves and turns.
const tongue = (life, off, len, w, c) => linger(life, (D, u) => { const m = gun, a = m.a + off, l = len * (1 - u * .4); D.streak(m.x - cos(a) * .1, m.y - sin(a) * .1, m.x + cos(a) * l, m.y + sin(a) * l, w * (1 - u), .03, c, 1, .28, 1); });
const FORWARD = {
  rivet(fx, e, v) {
    // A tongue out of the front and two jets out of the brake.
    const k = e.big ? 1.5 : 1, a = e.a, l = R(.75, 1.05) * k, s0 = R(-.08, .08);
    tongue(.06, s0, l, .24 * k, RIV); tongue(.06, 0, l * .55, .12 * k, HOT);
    for (const q of [2.1, -2.1]) tongue(.06, q, .45 * k, .09 * k, RIV);
    if (e.big) { fx.smoke(e.x, e.y, 2, [.34, .3, .27], 1.2, { w: .22, op: .4, life: .55, vx: cos(a) * 3, vy: sin(a) * 3 }); fx.burst(e.x, e.y, 5, HOT, 15, { a, arc: .4, life: .14, w: .05, g: 0 }); v.cam.shake(.07); }
  },
  hammerstorm(fx, e) { for (const k of [-.5, 0, .5]) fx.burst(e.x, e.y, 1, HOT, 16, { a: e.a + k, arc: .1, life: .08, w: .07, g: 0 }); if (random() < .3) fx.smoke(e.x, e.y, 1, [.3, .27, .24], 1, { w: .2, op: .3, life: .5 }); },
  bolt(fx, e) { fx.burst(e.x, e.y, 5, ARC, 9, { life: .16, w: .035, g: 0 }); },
  railsplitter(fx, e, v, run) {
    const c = e.charge; fx.burst(e.x, e.y, 6 + floor(30 * c), ARC, 12 + 14 * c, { a: e.a, arc: .5, life: .3 }); fx.ring(fx.at(e.x + cos(e.a) * 1.6 * c, e.y + sin(e.a) * 1.6 * c, -.8), .2, 1 + 2 * c, ARC, .24, .55);
    if (c > .5) { fx.light(fx.at(e.x + cos(e.a) * 5, e.y + sin(e.a) * 5, 1.4), ARC, 110 * c, 26, .22); fx.smoke(e.x + cos(e.a) * 1.8, e.y + sin(e.a) * 1.8, 6, [.2, .26, .3], 2.4, { w: .4, op: .35, life: .7, d: -.7 }); fx.burst(e.x, e.y, 14, ARC, 11, { a: e.a + PI, arc: .8, life: .3 }); v.cam.kick = max(v.cam.kick, .5 * c); }
  },
  dart(fx, e) { fx.burst(e.x, e.y, 3, VIO, 7, { life: .16, w: .035, g: 0 }); },
  swarm(fx, e) { fx.ring(fx.at(e.x, e.y, .2), .3, 2.6, VIO, .26); fx.smoke(e.x, e.y, 9, [.24, .2, .3], 4.5, { w: .35, op: .5, life: .6 }); fx.burst(e.x, e.y, 14, VIO, 11, { a: e.a, arc: 1.5, life: .25 }); },
  nailbomb(fx, e) { fx.burst(e.x, e.y, 9, HUE.R, 13, { a: e.a, arc: .35, life: .16, w: .06 }); fx.smoke(e.x, e.y, 3, [.34, .3, .28], 2.4, { w: .25, op: .45, life: .45, vx: cos(e.a) * 3, vy: sin(e.a) * 3 }); },
  ripsaw(fx, e) { fx.burst(e.x, e.y, 14, GOLD, 13, { a: e.a, arc: .7, life: .25 }); fx.burst(e.x, e.y, 8, VIO, 10, { a: e.a + PI, arc: .6, life: .25 }); },
  flak(fx, e, v) {
    const c = cos(e.a), s = sin(e.a); for (const q of [-.3, -.14, 0, .15, .28]) tongue(.09, q, R(1.3, 2.3), .34, q ? RIV : HOT); BLAST.l = fx.light(fx.at(e.x + c, e.y + s, 1), GOLD, 110, 16, .5); BLAST.l.own = BLAST;
    fx.burst(e.x, e.y, 26, GOLD, 24, { a: e.a, arc: .42, life: .26, w: .06 }); fx.smoke(e.x + c * .5, e.y + s * .5, 9, [.26, .22, .2], 3, { vx: c * 7, vy: s * 7, w: .5, op: .55, life: .8 }); fx.burst(e.x - c * 1.2, e.y - s * 1.2, 7, HUE.R, 7, { a: e.a + PI, arc: .7, life: .3 });
    v.cam.kick = max(v.cam.kick, .5);
  },
  thunderclap(fx, e, v) {
    const c = e.charge, x = e.x + cos(e.a) * .6, y = e.y + sin(e.a) * .6; fx.burst(e.x, e.y, 7 + floor(16 * c), WISP, 11 + 10 * c, { a: e.a, arc: .6, life: .28, g: 0 }); fx.burst(e.x, e.y, 4 + floor(8 * c), ARC, 9, { life: .22, g: 0 });
    fx.ring(fx.at(x, y, -.6), .2, .9 + 2.2 * c, WISP, .22, .8); fx.light(fx.at(x, y, 1.6), [1, 1.2, 3.4], 24 + 40 * c, 20, .12); if (c > .5) v.cam.kick = max(v.cam.kick, .35 * c);
  },
  sunlance(fx, e) { fx.ring(fx.at(e.x, e.y, .2), .2, 1.9, GOLD, .22); fx.burst(e.x, e.y, 12, HOT, 14, { a: e.a, arc: .5, life: .2 }); },
  firefly(fx, e) { fx.burst(e.x, e.y, 2, GOLD, 5, { life: .25, w: .035, g: -3 }); },
};
// RIG draws the star on his own barrel (rig.js). This is the light it throws.
const LIGHT = { rivet: [HOT, 34], hammerstorm: [HOT, 34], bolt: [ARC_HOT, 40], dart: [VIO, 18], swarm: [VIO_HOT, 60, -1.5], nailbomb: [HOT, 40, -1.4], ripsaw: [VIO_HOT, 36, -1.5], firefly: [GOLD, 14] };
const MUZZLE = { at: -9 }, BLAST = { l: null };   // FLAK: the light of the muzzle flies along to where it bursts. Two flashes a shot were more than three a second
when('fire', (v, e, run, fx) => {
  if (e.quiet) return;
  // Behind the plane of play for the guns that throw metal: it floods the hull and
  // leaves the near face of the saw or missile dark, instead of bleaching it.
  const F = LIGHT[e.k]; if (F) fx.glow(MUZZLE, fx.at(e.x, e.y, F[2] ?? .6), F[0], F[1], 12, run.time);
  FORWARD[e.k]?.(fx, e, v, run);
  if (BRASS[e.k]) eject(e, run.p.aimDir, BRASS[e.k], e.big ? 1.7 : 1.25);
});
// Flame that runs off an outside corner burns out in the open air beyond it.
when('strayFlame', (v, e, run) => {
  const s = e.s, P = run.path, q = P.span(s.px), p = P.at(s.px, s.py, 0, new THREE.Vector3()), left = s.life - s.t, r = s.r, u0 = s.t / s.life, vx = s.vx, vy = s.vy, seed = s.seed;
  if (left > .05) linger(left, (D, u) => {
    const t = u * left, k = (1 - Math.exp(-s.drag * t)) / s.drag, x = vx * k, w = u0 + (1 - u0) * u; v0.set(p.x + x * q.c, p.y + vy * k + t * t, p.z - x * q.s);
    D.world(SMOKE, v0, r * (1 + u * .8), heat(w * (s.big ? .84 : .94)), w < .75 ? .9 : (1 - w) * 3.2, seed * 6 + u * 2, seed);
  });
});
when('mark', (v, e, run, fx) => { fx.burst(e.x, e.y, 4, ARC, 8, { life: .18, w: .04, g: 0 }); fx.light(fx.at(e.x, e.y, 1), WISP, 22, 7, .08); });
// Teeth on a shell that's shut: grey chips, no light. Nothing went in.
when('sawClank', (v, e, run, fx) => { fx.burst(e.x, e.y, 6, [.5, .47, .42], 7, { a: PI / 2, arc: 1.2, life: .4, w: .06 }); fx.smoke(e.x, e.y, 2, [.3, .28, .25], 1, { vy: 1.5, w: .22, op: .4, life: .4 }); });
when('sawSpring', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, .2), .3, 1.5, VIO_HOT, .18); fx.burst(e.x, e.y, 9, GOLD, 15, { a: e.a + PI, arc: .7, life: .3, w: .05 }); fx.burst(e.x, e.y, 5, VIO, 9, { a: e.a, arc: .4, life: .2 }); });
when('charged', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, -.5), 2, .3, ARC, .2); fx.flash(fx.at(e.x, e.y, -.4), 1.6, ARC_HOT, .08); });
when('swarmTurn', (v, e, run, fx) => { fx.light(fx.at(e.x, e.y, 1), VIO, 90, 16, .2); });

// ---- What it does to them
// Rivets chip, arcs crawl over them, seekers stab, fire just licks: tick damage
// from flames and beams never strobes.
const nailed = { f: null, at: -99 };
const SOFT = { burn: 0, fire: 0, flame: .35, sun: .45, web: .4, saw: .3, clap: .35 };
when('hit', (v, e, run, fx) => {
  const c = e.shrug ? [.7, .8, .9] : tint(e.els), k = SOFT[e.k] ?? 1, away = atan2(-e.vy, -e.vx);
  if (k) { fx.burst(e.x, e.y, Math.ceil((e.shrug ? 3 : 6) * k), c, 11, { a: away, arc: .9, life: .22 }); if (random() < k) fx.flash(fx.at(e.x, e.y, .4), (e.shrug ? .5 : .95) * (.6 + .4 * k), c, .05); }
  if (e.shrug) return;
  if (e.k === 'rivet' || e.k === 'rivetBig') punch(fx, e.x, e.y, atan2(e.vy, e.vx), e.k === 'rivetBig');
  if (e.k === 'nail') {
    // THUNK, on the thing itself: a hard flash, a ring, and a jolt across it.
    // Three land together: the first speaks for them, and it lights from behind.
    const g = e.f, c0 = atan2(e.vy, e.vx), s0 = random() * 99; punch(fx, e.x, e.y, c0, false);
    if (nailed.f !== g || abs(run.frame - nailed.at) > 12) {
      nailed.f = g; nailed.at = run.frame; const vast = max(g.w, g.h) > VAST, x = vast ? e.x : g.x, y = vast ? e.y : g.y + g.h * .5, r = vast ? 2.6 : max(g.w, g.h), w = vast ? 2.6 : g.w, h = vast ? 2.6 : g.h;
      fx.flash(fx.at(x, y, -.8), r * 1.1 + .5, ARC, .09); fx.ring(fx.at(x, y, -.6), .3, r * .8 + .5, ARC, .24); fx.light(fx.at(x, y, -1.3), ARC, 60, 9, .12);
      linger(.16, (D, u, t) => { for (let i = 0; i < 2; i++) { const a = i * 2.1 + s0; jag(D, e.x, e.y, x + cos(a) * w * .6, y + sin(a) * h * .6, s0 + roll(t) + i * 7, { w: .04 * (1 - u) + .015, amp: .5, step: .25, a: 1 - u * .5, d: .65 }); } });
    }
  }
  const f = e.f, n = e.els, w = min(2.2, f.w) * .6, h = min(2.2, f.h) * .6;
  if (n.includes('A') && e.k !== 'web' && e.k !== 'clap' && !f.dead) { const s0 = random() * 99; linger(.13, (D, u, t) => { for (let i = 0; i < 2; i++) { const a = hash(s0 + i + roll(t, 24)) * 6.28, b = a + 2 + hash(s0 + i * 3) * 2; jag(D, f.x + cos(a) * w, f.y + f.h / 2 + sin(a) * h, f.x + cos(b) * w, f.y + f.h / 2 + sin(b) * h, s0 + roll(t) + i * 9, { w: .035, amp: .5, step: .25, a: 1 - u, d: .5 }); } }); }
  if (n.includes('B')) { for (let i = 0; i < 2; i++) fx.ember(fx.at(e.x + R(-.3, .3), e.y, .5), fx.dir(e.x, R(-2, 2), R(2, 6)), GOLD, .7, .08); }
  if (n[0] === 'S') linger(.12, (D, u) => { const a = atan2(e.vy, e.vx); for (const k of [.6, -.6, PI - .6, PI + .6]) D.streak(e.x + cos(a + k) * u * .5, e.y + sin(a + k) * u * .5, e.x + cos(a + k) * (.3 + u * .9), e.y + sin(a + k) * (.3 + u * .9), .02, .07, VIO_HOT, 1 - u, .5); });
});
// Metal into metal: a flat hot splash across the way it came in, and chips
// thrown back off it.
function punch(fx, x, y, a, big) {
  const k = big ? 1.6 : 1, s0 = R(0, 6);
  linger(.09, (D, u) => { for (const q of [PI / 2, -PI / 2]) D.streak(x, y, x + cos(a + q) * .55 * k * (.4 + u), y + sin(a + q) * .55 * k * (.4 + u), .14 * k * (1 - u), .02, GOLD, 1 - u, .5, 1); D.sprite(STAR, x, y, .9 * k * (1 - u * .5), HOT, 1 - u, .5, s0); });
  fx.burst(x, y, big ? 9 : 4, HOT, 15, { a: a + PI, arc: .7, life: .3, w: .055 });
}
when('dent', (v, e, run, fx, cam, near) => {
  // A crater that glows and cools. Through a deck, the chips come out both sides.
  const k = e.big ? 1.6 : 1, x = e.x, y = e.y, t = atan2(e.ny, e.nx) + PI / 2; punch(fx, x, y, atan2(-e.ny, -e.nx), e.big);
  linger(e.big ? 1.1 : .8, (D, u) => { const c = heat(.12 + u * .72), w = .3 * k; D.beam(x - cos(t) * w, y - sin(t) * w, x + cos(t) * w, y + sin(t) * w, .15 * k * (1 - u * .5), c, 1 - u, .6, 1); D.sprite(GLOW, x, y, .55 * k, c, (1 - u) * .6, .6); }, e);
  if (e.through) fx.burst(x + cos(e.a) * .9, y + sin(e.a) * .9, e.big ? 7 : 4, GOLD, 10, { a: e.a, arc: .5, life: .3 });
  fx.smoke(x, y, 1, [.3, .27, .25], 1, { w: .22, op: .4, life: .5 }); if (e.big) cam.shake(.05, near(x, y));
});
when('web', (v, e, run, fx) => { fx.burst(e.x, e.y, 6, ARC, 9, { life: .2, g: 4 }); });
when('stick', (v, e, run, fx) => { fx.burst(e.x, e.y, 9, HOT, 10, { a: atan2(e.ny, e.nx), arc: 1, life: .3 }); fx.ring(fx.at(e.x, e.y, .2), .1, .9, ARC, .2, .9); fx.light(fx.at(e.x, e.y, .8), ARC, 26, 7, .1); });
when('scorch', (v, e, run, fx) => {
  // A line of cooling metal where the beam has been.
  const x = e.x, y = e.y, a = atan2(e.ny, e.nx) + PI / 2; linger(1.1, (D, u) => { const c = mix([4, 2, .7], [.9, .1, .02], min(1, u * 1.6)); D.beam(x - cos(a) * .3, y - sin(a) * .3, x + cos(a) * .3, y + sin(a) * .3, .12, c, 1 - u, .5); }, e);
  if (random() < .6) fx.smoke(x, y, 1, [.2, .18, .18], 1, { w: .25, op: .4, life: .7, vy: 1.5 });
});
let flakAt = -99;
when('pop', (v, e, run, fx, cam, near) => {
  const p = fx.at(e.x, e.y, .35), clear = veil.D ? veil.at(e.x, e.y) : 1; if (clear < .5) { fx.burst(e.x, e.y, 3, GOLD, 8, { life: .2, d: -.6 }); return; }
  if (e.k === 'flak') {
    // Ragged: dirty smoke with fire inside it.
    // Nine go off together: one gets the flash, the rest are fire behind the target.
    const lead = run.frame - flakAt > 40 || run.frame < flakAt; if (lead) flakAt = run.frame;
    fx.flash(fx.at(e.x, e.y, lead ? .3 : -.6), lead ? 1.5 : R(.6, 1), lead ? HOT : GOLD, .06); fx.burst(e.x, e.y, 5, GOLD, 13, { life: .3 }); fx.smoke(e.x, e.y, 2, SOOT, 1.6, { w: R(.4, .75), op: .8, life: .8, r: .3 });
    const q = random(), r = R(.55, .95); linger(.26, (D, u) => lick(D, e.x, e.y + u * .2, r * (.7 + u * .6), .3 + u * .64, q, 1, q < .4 ? .35 : -.6)); if (lead) { const l = BLAST.l; if (l?.own === BLAST && l.t > 0) { l.position.copy(p); l.peak = l.intensity = min(l.intensity, 60); l.distance = 11; l.t = l.life = .3; } else fx.light(p, GOLD, 60, 11, .3); } if (random() < .3) cam.shake(.08, near(e.x, e.y));
  } else if (e.k === 'missile') {
    fx.flash(p, 1.7, VIO_HOT, .07); fx.ring(p, .2, 1.4, VIO, .2); fx.burst(e.x, e.y, 9, VIO, 13, { life: .28 }); fx.burst(e.x, e.y, 4, GOLD, 9, { life: .3 }); fx.smoke(e.x, e.y, 2, [.14, .11, .17], 1.6, { w: .45, op: .55, life: .6 }); fx.light(p, VIO, 46, 9, .1); cam.shake(.06, near(e.x, e.y));
  } else if (e.k === 'nail') { fx.flash(p, 1.3, ARC_HOT, .07); fx.burst(e.x, e.y, 10, ARC, 12, { life: .3 }); } else {
    fx.flash(p, 1, HOT, .06); fx.burst(e.x, e.y, 7, GOLD, 8, { life: .35 }); const q = random(); linger(.22, (D, u) => lick(D, e.x, e.y + u * .4, .42 + u * .4, .15 + u * .75, q, .9, .35));
  }
});

// ---- The kill belongs to the gun. The body is in bodies.js; this is the moment.
const GREEN = [.5, 1.2, .08];
const DEATH = {
  pin(fx, e, a, s) { punch(fx, e.x, e.y, a, true); fx.burst(e.x, e.y, 9 + s * 6, HOT, 17, { a, arc: .5, life: .3, w: .055 }); fx.burst(e.x, e.y, 5, GREEN, 9, { a, arc: .9, life: .5 }); fx.chunks(e.x, e.y, 2 + floor(s * 2), 7, .12); },
  bones(fx, e, a, s) { fx.light(fx.at(e.x, e.y, -1.4), ARC, 90 + s * 40, 13, .16); fx.burst(e.x, e.y, 8 + s * 6, ARC, 13, { life: .25, g: 4, d: -.6 }); const s0 = random() * 99, w = e.f.w * .8, h = e.f.h * .8; linger(.15, (D, u, t) => { for (let i = 0; i < 3; i++) { const q = i * 2.1 + s0 + floor(t * 20); jag(D, e.x + cos(q) * w * .8, e.y + sin(q) * h * .8, e.x + cos(q) * w * 1.7, e.y + sin(q) * h * 1.7, s0 + roll(t) + i, { w: .03, amp: .5, step: .25, a: 1 - u * .6, d: -.7 }); } }); },
  cut(fx, e, a, s) { fx.burst(e.x, e.y, 10 + s * 6, VIO, 15, { a: -Math.sign(cos(a) || 1) * .42, arc: .25, life: .3, w: .05 }); fx.burst(e.x, e.y, 9, GREEN, 8, { a: PI / 2, arc: .9, life: .6 }); fx.light(fx.at(e.x, e.y, -1.4), VIO, 60, 10, .12); },
  husk(fx, e, a, s) { fx.burst(e.x, e.y, 8 + s * 4, GOLD, 8, { a: PI / 2, arc: 1, life: .5, g: 6 }); fx.smoke(e.x, e.y, 3 + floor(s * 2), SOOT, 1.6, { w: .4 + s * .15, op: .55, life: .8, r: e.f.w * .3, vy: 1.5 }); fx.light(fx.at(e.x, e.y, 1), GOLD, 60, 10, .2); },
};
when('kill', (v, e, run, fx, cam, near) => {
  view = v; const f = e.f, h = f.lastHit, s = min(3, max(f.w, f.h)), d = near(e.x, e.y), got = take(v, e, run);
  if (!got) { fx.boom(e.x, e.y, max(1, s * .8), tint(e.els || 'R')); cam.shake(.16 + s * .06, d); return; }
  e.way = got.way; DEATH[got.way](fx, e, h ? atan2(h.vy, h.vx) : PI / 2, got.big ? 2 : s > 1.4 ? 1 : 0);
  cam.shake(got.big ? .34 : .1 + s * .05, d); if (got.big) run.stop = max(run.stop, .045);
});
// A thrown body has met a wall, and the rivet holds it there. n: which way the wall faces.
const nail = (x, y, n) => {
  const v = view; if (!v) return; const fx = v.fx, k = v.cam;
  punch(fx, x, y, n > 0 ? PI : 0, true); fx.burst(x, y, 8, GOLD, 11, { a: n > 0 ? 0 : PI, arc: 1, life: .35 }); fx.smoke(x, y, 2, [.3, .27, .25], 1.4, { w: .3, op: .45, life: .5, vx: n * 2 });
  k.shake(.12, hypot(x - k.x, y - k.y)); k.events.push({ type: 'nailed', x, y });
};
// A big body has found something on the way down.
const crash = (x, y) => {
  const v = view; if (!v) return; const fx = v.fx, p = v.cam;
  fx.flash(fx.at(x, y + .3, 2.6), 1.8, HOT, .07); fx.burst(x, y + .2, 22, GOLD, 15, { a: PI / 2, arc: 1.3, life: .5, d: 2.6 }); fx.chunks(x, y + .3, 9, 9, .22);
  for (const s of [-1, 1]) fx.smoke(x + s * .6, y + .15, 5, [.3, .26, .22], 2, { vx: s * 4, w: .5, op: .5, life: .7, d: 2.4 });
  p.shake(.42, hypot(x - p.x, y - p.y)); p.events.push({ type: 'crash', x, y });
};
