import { THREE, U, AIR_GLSL, airUniforms } from '../shared.js';
import { THEMES, Hull, STEEL } from '../hull.js';
import { PROPS } from '../props.js';
import { MOODS } from '../sky.js';
import { Mesher, WARM, CYAN, RED } from '../mesher.js';
import { when } from '../events.js';
import { SMOKE } from '../draw.js';
import { Rng, lerp, clamp, smooth, damp } from '../../core/math.js';
import { offset } from '../../sim/terrain.js';

// RASH: inside the knee. Half machine room, half organ. Each face of the level
// is a stage of its own, built in depth: what you stand on, the wall behind it,
// machinery at -8 and -20, and something enormous at -50. The air, the lamps
// and the sun all change as you move from one to the next.
const PALE = [.8, .78, .68]; // by the Macrophage nothing glows orange but the arm that's about to hit you
const AQUA = [.16, .74, .95], AMBER = [1, .55, .2], IVORY = [1.05, 1.02, .9];
const HUES = { red: RED, cyan: CYAN, aqua: AQUA };

const AIR = {
  tear:  { near: '#13242c', far: '#2c4a55', glow: '#b8673a', key: '#ffc690', keyP: 2.7, sky: '#7fb2bd', gnd: '#4a2c1c', hemi: 1.3, rim: '#6fb6c4', fog: [30, 190, .74], fill: .7 },
  crawl: { near: '#0a0709', far: '#24110e', glow: '#6a2412', key: '#ff9d62', keyP: 1.05, sky: '#8a7468', gnd: '#5a2014', hemi: 1, rim: '#c0683c', fog: [27, 60, .9], fill: .3 },
  gears: { near: '#150e0d', far: '#472a20', glow: '#ff7a28', key: '#ffc08a', keyP: 2.5, sky: '#a49482', gnd: '#8f3e17', hemi: 1.6, rim: '#ffb067', fog: [27, 110, .74], fill: .5 },
  wheel: { near: '#130d0e', far: '#40272a', glow: '#ff6a2c', key: '#ffbc88', keyP: 2.5, sky: '#a4968a', gnd: '#8a3a1e', hemi: 1.75, rim: '#ffa860', fog: [27, 112, .74], fill: .5 },
  shaft: { near: '#10171b', far: '#2a4a4b', glow: '#1f8f84', key: '#ffa468', keyP: 1.7, sky: '#9aa09a', gnd: '#2a8076', hemi: 1.35, rim: '#4fd8c4', fog: [27, 60, .9], fill: .6 },
  vista: { near: '#0a1216', far: '#457d7c', glow: '#ffb060', key: '#ffd0a0', keyP: 2.2, sky: '#8fb8b4', gnd: '#33413c', hemi: 1.1, rim: '#a8efe0', fog: [30, 175, .8], fill: .7 },
  maw:   { near: '#0f0709', far: '#3a1512', glow: '#8fae1c', key: '#ffcfa2', keyP: 2.1, sky: '#9a8a84', gnd: '#465a10', hemi: 1.25, rim: '#e8a070', fog: [27, 62, .9], fill: .4 },
  day:   { near: '#24444e', far: '#8fc0c4', glow: '#ffd694', key: '#ffe4b8', keyP: 3.4, sky: '#bfe0e4', gnd: '#6a5238', hemi: 1.7, rim: '#ffe6b8', fog: [30, 160, .7], fill: 1.2 },
};
for (const k in AIR) for (const c of ['near', 'far', 'glow', 'key', 'sky', 'gnd', 'rim']) AIR[k][c] = new THREE.Color(AIR[k][c]);

// ---------------------------------------------------------------- the theme
// Everything at once, but only while it loads. In the pause menu time stands still too.
const loading = (H, dt) => dt > 0 ? !(H.began = true) : !H.began;
THEMES.knee = H => {
  H.lamps = []; H.gears = []; H.steam = []; H.sets = H.path.faces.map(() => []);
  breathe(H.mats.get('membrane'));
  H.path.faces.forEach((f, i) => { const S = stage(H, i); SETS[S.set]?.(H, S); });
  for (const w of H.level.wheels || []) pedalWheel(H, w);
  corners(H);
  lights(H); air(H); H.live.push((run, t, dt, cam) => tend(H, run, t, dt, cam));
  tide(H);
};

// A face as a flat stage: x from its left edge, y absolute, d out toward us.
export function stage(H, i) {
  const f = H.path.faces[i], L = H.level.faces[i], q = H.path.span((f.x0 + f.x1) / 2), e = f.x0 - q.x, px = q.px + e * q.c, pz = q.pz - e * q.s;
  const P = { bends: [], span: () => ({ x: 0, px, pz, c: q.c, s: q.s }), mitre: (x, y, d, o) => o.set(px + x * q.c + d * q.s, y, pz - x * q.s + d * q.c) };
  const S = {
    i, f, w: f.w, y0: L.y0, y1: L.y1, set: L.set, r: new Rng(i * 131 + 17), th: q.th, P,
    mesh(uvk = 1) { const m = new Mesher(P); m.uvk = uvk; return m; },
    add(m, o) { const g = H.add(m, o); H.sets[i].push(g); return g; },
    // A separate moving piece: build around the origin, then put it on the stage.
    part(build, x, y, d, o = {}) {
      const m = new Mesher(FLAT); m.uvk = o.uvk || 1; m.at(0, 0, 0); build(m);
      const g = m.build(H.mats, { cast: o.cast ?? false }), at = new THREE.Group(); P.mitre(x, y, d, at.position); at.rotation.y = q.th; at.add(g); H.group.add(at); H.sets[i].push(at); return g;
    },
    lo: i && H.level.faces[i - 1].turn > 0 ? 5 : -12, hi: L.turn > 0 ? f.w - 5 : f.w + 12, // past an outside corner is somebody else's foreground
    world: (x, y, d) => P.mitre(x, y, d, new THREE.Vector3()),
  };
  return S;
}
export const FLAT = { bends: [], span: () => ({ x: 0, px: 0, pz: 0, c: 1, s: 0 }), mitre: (x, y, d, o) => o.set(x, y, d) };

// Muscle: a slow swell runs up every membrane in the place.
const BEAT = { value: 1 };
function breathe(mat) {
  if (mat.userData.beats) return; mat.userData.beats = true;
  const old = mat.onBeforeCompile;
  mat.onBeforeCompile = s => {
    old(s); s.uniforms.uBeat = BEAT; s.uniforms.uTm = U.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBeat, uTm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat sw = sin(position.y * .42 - uTm * 2.1 + sin(position.x * .3 + position.z * .27) * 1.4); transformed += normal * uBeat * (.13 * sw * sw * sw + .05);');
  };
  mat.customProgramCacheKey = () => 'membrane-beats'; mat.needsUpdate = true;
}

// ---------------------------------------------------------------- pieces
// A skin of anything over a box of wall. shape(x, y) gives its depth.
export function skin(m, k, x0, x1, y0, y1, shape, o = {}) {
  const sx = o.sx || 1, sy = o.sy || 1.1, nx = Math.max(2, Math.ceil((x1 - x0) / sx)), ny = Math.max(2, Math.ceil((y1 - y0) / sy)), rows = [], T = [];
  for (let j = 0; j <= ny; j++) { const row = [], t = []; for (let i = 0; i <= nx; i++) { const x = lerp(x0, x1, i / nx), y = lerp(y0, y1, j / ny), d = shape(x, y); row.push([x, y, d]); t.push(o.tint ? o.tint(x, y, d) : 1); } rows.push(row); T.push(t); }
  const was = m.uvk; if (k === 'gullet') m.uvk = was * 2 / 3;   // one ring a metre
  const g = m.grid(k, rows, { shade: (r, c) => T[r][c], du: o.du, dv: o.dv, hue: o.hue }); m.uvk = was; return g;
}
// Folds: vertical ropes of muscle with cinched waists.
export const folds = (seed, w = 2.6, amp = .8, waist = 5) => (x, y) => {
  const u = x / w + seed + Math.sin(y * .21 + seed * 3) * .35, r = Math.abs(Math.sin(u * Math.PI)), c = Math.cos((y + seed * 2 + Math.floor(u) * 1.7) / waist * Math.PI * 2);
  return amp * (Math.pow(r, .55) - .6) - (c > .86 ? (c - .86) * 3.2 * amp : 0);
};
export const crease = (seed, w = 2.6) => (x, y) => { const u = x / w + seed + Math.sin(y * .21 + seed * 3) * .35; return .35 + .85 * Math.pow(Math.abs(Math.sin(u * Math.PI)), .7); };

export function gear(m, R, o = {}) {
  const n = o.teeth || Math.max(10, Math.round(R * 2.6)), t = o.t ?? Math.max(.3, R * .09), k = o.k || 'bronze', kd = o.kd || 'plate_dark', h = o.h ?? Math.min(1.3, R * .13), seg = Math.max(20, Math.min(56, n * 2)), tint = o.tint ?? 1;
  const inner = o.inner ?? .76;
  m.lathe(k, [[R, -t], [R, t * .7], [R * .975, t], [R * (inner + .05), t], [R * (inner + .02), t * .6], [R * inner, t * .55], [R * inner, -t]], seg, { tint });
  const p = Math.PI * 2 / n;
  for (let i = 0; i < n; i++) {
    const a = i * p, q = (r, b) => [Math.cos(a + b) * r, Math.sin(a + b) * r];
    m.plate(k, [q(R * .985, -p * .3), q(R + h, -p * .16), q(R + h, p * .16), q(R * .985, p * .3)], -t * .85, t * .8, Math.min(.14, h * .22), { tint: tint * (i % 2 ? 1 : .9) });
  }
  const sp = o.spokes ?? 6;
  for (let i = 0; i < sp; i++) {
    const a = i / sp * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = (r, w) => [c * r - s * w, s * r + c * w], w = R * (o.sw ?? .1);
    m.plate(o.ks || kd, [q(R * .2, -w * 1.25), q(R * inner * .82, -w * .8), q(R * inner * 1.03, -w * 1.9), q(R * inner * 1.03, w * 1.9), q(R * inner * .82, w * .8), q(R * .2, w * 1.25)], -t * .7, t * .45, Math.min(.2, w * .3), { tint: tint * 1.35, du: i * .37 });
    if (R > 3) for (const r of [.42, .6]) { const [x, y] = q(R * r, 0); m.bolt(x, y, t * .45, Math.min(.22, R * .02)); }
  }
  if (o.web) m.lathe(kd, [[R * inner * 1.02, -t * .5], [R * .1, -t * .5]], seg, { tint: tint * .8 });
  if (R > 6) { m.lathe(k, [[R * .29, -t], [R * .29, t * .5]], 24, { tint: tint * .9 }); const q = m.rigid; m.at(q.x, q.y, q.d + t * .7); m.hub('plate', R * .28, { depth: R * .05, tint }); m.at(q.x, q.y, q.d); }
  else m.lathe(k, [[R * .27, -t], [R * .27, t * .9], [R * .24, t * 1.25], [R * .14, t * 1.25], [R * .12, t * 1.6], [0, t * 1.6]], 20, { tint: tint * 1.1 });
  if (R <= 6) for (let i = 0; i < 8; i++) { const a = i * .785; m.bolt(Math.cos(a) * R * .2, Math.sin(a) * R * .2, t * 1.25, Math.min(.3, R * .022)); }
  if (o.lamps) for (let i = 0; i < o.lamps; i++) { const a = (i + .5) / o.lamps * Math.PI * 2, r = R * (inner + .13); m.lamp(Math.cos(a) * r, Math.sin(a) * r, t + .05, o.ls || .3, o.ls || .3, i % 4 ? WARM : RED, o.lp || 4); }
  return m;
}
// Gears turn with the sim clock, so anything riding one agrees with the picture.
function turning(H, g, o) { H.gears.push({ g, ...o }); for (let q = g; q && q !== H.group; q = q.parent) q.userData.soft = true; return g; }   // soft: no strut is bolted to a wheel that turns
export function pipe(m, pts, r, o = {}) {
  m.tube(o.k || 'plate_dark', pts, r, o.seg || 9, { tint: o.tint ?? 1.3 });
  const every = o.every || 2.6; let run = every * .5;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    for (run += l; run > every; run -= every) { const u = 1 - (run - every) / l, x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u), d = lerp(a[2], b[2], u), rz = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (m.rigid) continue; m.at(x, y, d, rz); m.lathe('bronze', [[r * 1.02, -r * .5], [r * 1.28, -r * .42], [r * 1.28, r * .42], [r * 1.02, r * .5]], 10, { axis: 'x', tint: 1.25 }); m.at(); }
  }
  return m;
}
export function chain(m, x, y, d, l, s = .5) {
  for (let i = 0; i * s * .72 < l; i++) {
    const cy = y - i * s * .72 - s * .5, a = i % 2 ? Math.PI / 2 : 0; m.at(x, cy, d, 0, 1, a + .3);
    m.tube('bronze', Array.from({ length: 9 }, (_, k) => { const t = k / 8 * Math.PI * 2; return [Math.cos(t) * s * .26, Math.sin(t) * s * .5, 0]; }), s * .085, 5, { tint: .9 });
  }
  m.at();
}
// A tall stroke: cylinder fixed, rod moving. Used by the dozen in the deep.
function tower(H, S, x, d, y0, y1, R, mv, o = {}) {
  const m = S.mesh(.6);
  m.at(x, y0, d); m.lathe('plate_dark', [[R * .9, 0], [R, R * .3], [R, y1 - y0 - R], [R * .8, y1 - y0], [R * .5, y1 - y0 + .1]], 16, { axis: 'y', tint: o.tint ?? 1.6 });
  for (let y = R; y < y1 - y0 - R; y += R * 1.7) m.lathe('bronze', [[R * 1.0, y], [R * 1.1, y + .1], [R * 1.1, y + R * .3], [R, y + R * .4]], 16, { axis: 'y', tint: 1.1 });
  m.lamp(-.3 * R, (y1 - y0) * .6, R + .04, R * .12, R * .2, WARM, 3);
  m.at(); S.add(m, { cast: false });
  const l = o.l || (y1 - y0) * .8, g = S.part(b => {
    b.lathe('bronze', [[R * .52, -l * .4], [R * .52, l]], 14, { axis: 'y', tint: 1.7 }); b.lathe('plate_dark', [[R * .6, l], [R * 1.15, l + R * .3], [R * 1.15, l + R * 1.3], [R * .6, l + R * 1.6]], 14, { axis: 'y', tint: 1.7 });
  }, x, y1, d, { uvk: .6 });
  H.live.push((run, t) => { const [, y] = offset(mv, t); g.position.y = y; });
}

// ---------------------------------------------------------------- what you touch
const LIP = { tint: 2.1 };
THEMES.knee.walk = function (m, f) {
  const look = f.look, wide = f.x1 - f.x0, y = x => lerp(f.y0, f.y1, (x - f.x0) / wide), xs = this.cuts(f.x0, f.x1, 2.4), c = (f.x0 + f.x1) / 2, H = this;
  if (look === 'pedal') { // a shoe hinged on the rim of a gear
    m.at(c, f.y0, 0); const w = wide / 2;
    m.box('deck', -w, -.34, -2.1, w, 0, 1.5, .08, { tint: 1.2 }); m.box('trim', -w - .04, -.13, 1.4, w + .04, .02, 1.62, .03, LIP);
    m.box('bronze', -w * .8, -.62, -1.6, w * .8, -.34, 1.1, .08, { tint: .9 }); m.lathe('bronze', [[.34, -2.3], [.34, 1.2], [.24, 1.32], [0, 1.32]], 12, { tint: 1.3 });
    for (const s of [-1, 1]) m.lamp(s * w * .6, -.48, 1.13, .3, .1, WARM, 5); m.at(); return;
  }
  if (look === 'hubcap') {
    m.at(c, f.y0 - 1.5, .1); m.hub('plate', 1.5, { depth: .4 }); m.at(c, f.y0, 0); m.box('bronze', -wide / 2, -.3, -2.4, wide / 2, 0, 1.4, .07, { top: 'deck' }); m.box('trim', -wide / 2, -.12, 1.3, wide / 2, .02, 1.5, .03, LIP);
    m.at(c, f.y0 - 1.5, 0); m.lathe('bronze', [[.8, -9], [.8, -.4]], 14, { tint: 1.1 }); m.at(); return;
  }
  const plate = look === 'plate' || look === 'lid', food = look === 'food', deep = plate ? 2.1 : 1.5, back = plate ? -4.8 : food ? -2.6 : -3.3, th = plate ? 1 : .5, u = q => q / 6;
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1], ya = y(a), yb = y(b);
    m.poly('deck_calm', [[a, ya, deep - .1], [b, yb, deep - .1], [b, yb, back], [a, ya, back]], { shade: [1.2, 1.2, .4, .4] });
    m.poly('trim_brass', [[a, ya - .09, deep], [b, yb - .09, deep], [b, yb, deep - .1], [a, ya, deep - .1]], { uv: [[u(a), .93], [u(b), .93], [u(b), 1], [u(a), 1]], tint: 2.2 });
    if (plate) { // a channel beam: flange, dark web with pipes in it, flange
      m.poly('bronze', [[a, ya - .3, deep - .04], [b, yb - .3, deep - .04], [b, yb - .09, deep], [a, ya - .09, deep]], { tint: 1.15 });
      m.poly('trim_brass', [[a, ya - .82, deep - .2], [b, yb - .82, deep - .2], [b, yb - .28, deep - .16], [a, ya - .28, deep - .16]], { tint: 1.9, hue: [1.06, .95, .82], uv: [[u(a), .04], [u(b), .04], [u(b), .93], [u(a), .93]] });
      m.poly('bronze', [[a, ya - 1, deep - .06], [b, yb - 1, deep - .06], [b, yb - .78, deep - .04], [a, ya - .78, deep - .04]], { tint: .9 });
      m.poly('bronze', [[a, ya - .78, deep - .04], [b, yb - .78, deep - .04], [b, yb - .78, deep - .34], [a, ya - .78, deep - .34]], { tint: 1.6 });
    } else m.poly('trim_brass', [[a, ya - th, deep - .14], [b, yb - th, deep - .14], [b, yb - .09, deep], [a, ya - .09, deep]], { uv: [[u(a), .04], [u(b), .04], [u(b), .93], [u(a), .93]], tint: food ? 1.05 : 1.75, hue: food ? [1.1, 1, .8] : [1.08, .94, .78] });
    m.poly('plate_dark', [[a, ya - th, back], [b, yb - th, back], [b, yb - th, deep - .14], [a, ya - th, deep - .14]], { shade: [.25, .25, .8, .8] });
  }
  for (const [x, s] of [[f.x0, -1], [f.x1, 1]]) { const yy = y(x), q = [[x, yy - th, back], [x, yy - th, deep - .1], [x, yy, deep - .1], [x, yy, back]]; m.poly('plate_dark', s < 0 ? q : q.reverse(), { tint: 1.4, shade: s < 0 ? [.4, 1, 1, .4] : [.4, 1, 1, .4] }); }
  if (f.mv || look === 'lid') return;
  const n = Math.max(2, Math.round(wide / (plate ? 4 : 3))), seed = Math.floor(f.x0 * 7 + f.y0 * 13);
  for (let i = 0; i < n; i++) {
    const x = lerp(f.x0 + .55, f.x1 - .55, i / (n - 1)); if (this.nearBend(x, .5)) continue;
    m.at(x, y(x) - th, 0);
    if (food) { m.box('bone', -.13, -.34, back, .13, .06, deep - .3, .05, { hue: IVORY }); m.tube('bone', [[0, -.2, deep - .5], [0, -.9, -.6], [0, -1.1, back]], q => .11 - q * .01, 6, { hue: IVORY }); }
    else { // hung from above on rods, propped from the wall with a curved bronze horn
      m.box('bronze', -.13, -.28, back, .13, .06, deep - .25, .05, { tint: .9 });
      m.tube('bronze', [[0, -.2, deep - .5], [0, -.75, .1], [0, -1.7, -1.6], [0, -2.5, back]], q => .1 + q * .07, 7, { tint: 1.05 });
      m.box('plate_dark', -.09, -2.62, back - .12, .09, .06, back + .1, .03, { tint: 1.2 }); H.feet.push({ x, y: y(x) - th - 2.5, d: back, of: f });
      if ((i + seed) % 2) { m.box('dark', -.24, -.22, deep - .55, .24, -.02, deep - .12, .03); m.poly('glow', [[-.17, -.23, deep - .5], [.17, -.23, deep - .5], [.17, -.23, deep - .18], [-.17, -.23, deep - .18]], { hue: AMBER.map(c2 => c2 * 6) }); m.lamp(0, -.12, deep - .1, .24, .08, AMBER, 5); H.lights.push([x, y(x) - th - .5, deep - .4]); }
    }
    m.at();
  }
  if (food) { // One arm a shelf, grown out of the gullet's wall: dark, and behind, so nobody takes it for a branch to climb.
    const x = (f.x0 + f.x1) / 2, w = wide / 2 - .55; m.at(x, y(x) - th, 0); m.tube('bone', [[-w, -1.08, back], [0, -1.2, back], [w, -1.08, back]], .1, 6, { hue: [.34, .27, .23] });
    m.tube('bone', [[0, -1.18, back], [0, -1.5, -5.5], [0, -2.3, -9.5], [0, -3.6, -13.8]], q => .11 + q * .24, 6, { hue: [.13, .085, .075] }); m.at();
  }
  if (plate) { for (const h of [.6, 1.1]) m.tube('bronze', xs.map(x => [x, y(x) + h, back + .8]), .035, 5, { tint: 1.2 }); for (const x of xs) { m.at(x, y(x), back + .8); m.tube('bronze', [[0, 0, 0], [0, 1.13, 0]], .045, 5, { tint: 1.2 }); m.at(); } }
};

// How far a point inside the mass is from open air: deep flesh goes dark.
function buried(T, x, y, max = 5) {
  for (let r = .6; r <= max; r += .7) for (let a = 0; a < 8; a++) if (!T.solid(x + Math.cos(a * .785) * r, y + Math.sin(a * .785) * r)) return r;
  return max + 1;
}
const SLICK = [1.25, 2.2, 3.5];   // bronze, turned to steel
THEMES.knee.block = function (m, b) {
  const H = this, T = H.run.T, { x0, y0, x1, y1 } = b, w = x1 - x0, h = y1 - y0, c = (x0 + x1) / 2, hw = w / 2, r = H.rng, look = b.look;
  if (look === 'flesh') return flesh(H, m, b);
  if (look === 'liner') { // The bore of a cylinder: polished pipes from top to bottom, wet, not a rivet on them. Nothing to hold, and it has to look like it.
    for (let y = y0; y < y1 - .01; y += 12) {
      const e = Math.min(y1, y + 12), l = e - y; m.at(c, y, 0); m.box('plate_dark', -hw + .3, 0, -9, hw - .3, l, .6, .05, { tint: .8, side: 'plate_dark' });
      const bore = (x, d, R, tint) => { m.at(c + x, y, d); m.lathe('bronze', [[R, 0], [R, l]], 16, { axis: 'y', tint, hue: SLICK }); };
      for (const s of [-1, 1]) for (let k = 0; k < 6; k++) bore(s * (hw - .42), .72 - k * 1.5, .78, 2.1 - k * .16);
      const n = Math.max(0, Math.round((w - 1.7) / 1.1)); for (let k = 0; k < n; k++) bore(lerp(-hw + 1.35, hw - 1.35, n > 1 ? k / (n - 1) : .5), .45, .6, 1.7);
    }
    for (const [y, e] of [[y0 - .1, 1], [y1 - .5, 0]]) { m.at(c, y, 0); m.box('plate_dark', -hw - .22, 0, -8.6, hw + .22, .6, 1.72, .14, { tint: 1.5 }); if (e) m.box('bronze', -hw - .1, -.3, -8.4, hw + .1, 0, 1.5, .1, { tint: 1.1 }); }   // the pipes end in something
    m.at(); return;
  }
  if (look === 'valve') {
    m.at(c, y0, 0); m.box('bronze', -hw, 0, -3.4, hw, h, 1.5, .16, { tint: 1.2 }); m.box('painted', -hw - .1, 0, -3.4, hw + .1, .3, 1.66, .06, { tint: 1.5 }); for (let i = -2; i <= 2; i++) m.poly('glow', [[i * w / 5 - .1, .04, 1.67], [i * w / 5 + .1, .04, 1.67], [i * w / 5 + .22, .26, 1.67], [i * w / 5 + .02, .26, 1.67]], { hue: AMBER.map(q => q * 1.6) }); m.at(); return;
  }
  if (look === 'hammer') {
    m.at(c, y0, 0);
    m.box('plate_dark', -hw, 0, -3, hw, 1.2, 1.5, .18, { tint: 1.7 }); m.box('painted', -hw + .06, 1.05, -2.8, hw - .06, 1.5, 1.62, .08, { tint: 1.5 });
    for (let i = 0; i < 7; i++) { const x = lerp(-hw + .3, hw - .3, i / 6); m.poly('plate_dark', [[x - .2, 0, 1.2], [x + .2, 0, 1.2], [x, -.22, .9]], { tint: 1.5 }); }
    m.box('plate', -hw + .35, 1.5, -2.4, hw - .35, h, 1.1, .16); m.at(c, y0, -1.9); m.lathe('bronze', [[hw * .52, h - .3], [hw * .52, h + 34]], 14, { axis: 'y', tint: 1.6 }); m.lathe('plate_dark', [[hw * .8, h - .3], [hw * .8, h + .5], [hw * .54, h + .8]], 14, { axis: 'y', tint: 1.5 }); m.at(c, y0, 0);   // up out of sight, and behind the decks it passes
    m.plate('plate', [[-hw * .62, 1.8], [hw * .62, 1.8], [hw * .62, h - .6], [hw * .4, h - .3], [-hw * .4, h - .3], [-hw * .62, h - .6]], 1.1, 1.35, .1, { tint: 1.2 }); m.at(); return;
  }
  if (look === 'piston') {
    m.at(c, y0, 0); m.box('plate', -hw, h - 1.3, -3.4, hw, h, 1.35, .18, { top: 'deck' }); m.box('trim', -hw - .05, h - .16, 1.2, hw + .05, h + .01, 1.5, .03, LIP); for (const s of [-1, 1]) m.lamp(s * hw * .55, h - .7, 1.37, .5, .18, AMBER, 4);
    m.at(c, y0, -1.9); m.lathe('bronze', [[hw * .5, -12], [hw * .5, h - 1.3]], 16, { axis: 'y', tint: 1.9 }); m.lathe('plate_dark', [[hw * .85, h - 2], [hw * .85, h - 1.3]], 16, { axis: 'y', tint: 1.5 }); m.at();
    // The cylinder it slides in stays where it is, and goes down past every deck. So wherever the head is, the rod comes out of something.
    const s = H.batch(), top = y0 + 1.2, l = 46; s.at(c, top - l, -1.9); s.lathe('plate_dark', [[hw * .82, 0], [hw * .82, l - .5], [hw * .72, l], [hw * .5, l]], 18, { axis: 'y', tint: 1.35 });
    for (let y = l - .9; y > l - 34; y -= 4.2) s.lathe('bronze', [[hw * .8, y - .5], [hw * .95, y - .4], [hw * .95, y + .2], [hw * .8, y + .3]], 18, { axis: 'y', tint: 1.3 });
    for (const k of [-1, 1]) s.lamp(k * hw * .3, l - 2.6, hw * .84, .3, .5, AMBER, 4); s.at(); H.perFace[H.path.face(c).i].push(H.add(s)); return;
  }
  if (look === 'bulkhead') { // half a valve: heavy leaves meeting on a toothed seam
    const s = b.half ? -1 : 1; m.at(c, y0, 0); m.box('plate_dark', -hw, 0, -11, hw, h, 1.5, .14, { tint: 1.5 }); for (let i = 0; i < 4; i++) { const a = lerp(-hw, hw, i / 4) + .12, e = lerp(-hw, hw, (i + 1) / 4) - .12; m.box(i % 2 ? 'plate' : 'painted', a, -.16, .8, e, h - .16, 1.85, .12, { tint: r.range(.95, 1.15) }); m.bolt(a + .4, h * .42, 1.85, .11); m.bolt(e - .4, h * .42, 1.85, .11); }
    for (let i = 0; i < 5; i++) m.box('bronze', s * hw - .5, -.3, -9 + i * 2.2, s * hw + .5, h + .12, -8 + i * 2.2, .1, { tint: 1.3 }); m.box('bronze', s > 0 ? hw - .7 : -hw - .1, -.3, 1.3, s > 0 ? hw + .1 : -hw + .7, h + .1, 2.05, .1, { tint: 1.3 });
    for (let i = 0; i < 6; i++) { const x = s * (hw - 1.5 - i * .9); m.poly('glow', [[x - .2, .22, 1.87], [x + .06, .22, 1.87], [x + .3, .62, 1.87], [x + .04, .62, 1.87]], { hue: AMBER.map(q => q * 1.7) }); } m.at(); return;
  }
  if (look === 'hatch') {
    m.at(c, y0, 0); m.box('plate_dark', -hw, 0, -11, hw, h, 1.6, .2, { tint: 1.4 }); const n = 7; for (let i = 0; i < n; i++) { const a = lerp(-hw, hw, i / n), e = lerp(-hw, hw, (i + 1) / n); m.box('plate', a + .1, -.25, .6, e - .1, h - .2, 1.95, .16, { tint: r.range(.9, 1.1) }); m.bolt(a + .5, h * .4, 1.95, .14); m.bolt(e - .5, h * .4, 1.95, .14); } m.at(); return;
  }
  if (look === 'crust') { // scab: lumps grown together. Shoot it.
    m.at(c, y0 + h / 2, 0); const pts = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; pts.push([Math.cos(a) * hw * r.range(.96, 1.05) * Math.min(1, 1.25 / Math.max(Math.abs(Math.cos(a)), .3)), Math.sin(a) * h / 2 * r.range(1, 1.3)]); }
    m.box('crust', -hw, -h / 2, -3, hw, h / 2 - .05, 1, .3, { tint: .9 });
    for (let i = 0; i < w * 2.2; i++) { const R = r.range(.35, .8), x = r.range(-hw + .3, hw - .3), y = r.range(-h / 2, h / 2) * .8; m.lathe('crust', [[R * 1.1, .6], [R, 1.1], [R * .6, 1.1 + R * .5], [0, 1.1 + R * .6]].map(([a, d]) => [a, d]), 9, { tint: r.range(.8, 1.3) }); if (!i) m.at(c + x, y0 + h / 2 + y, 0); else m.at(c + x, y0 + h / 2 + y, r.range(-.3, .3)); }
    m.at(); return;
  }
  if (look === 'duct') { // a free-standing trunk: climbable, ringed in bronze
    m.at(c, y0, 0); m.box('plate_dark', -hw, 0, -3.6, hw, h, 1.05, .22, { top: 'deck', tint: 1.3 });
    skinBox(m, r, hw, h); for (let y = .5; y < h - .3; y += .62) for (const s of [-1, 1]) m.box('bronze', s > 0 ? hw - .02 : -hw - .12, y, -.75, s > 0 ? hw + .12 : -hw + .02, y + .11, .8, .03, { tint: 1.35 });
    for (const y of [.1, h - .5]) m.box('bronze', -hw - .1, y, -3.6, hw + .1, y + .42, 1.4, .08, { tint: 1.2 }); m.box('trim', -hw - .08, h - .14, .9, hw + .08, h + .01, 1.45, .03, LIP); m.at(); return;
  }
  Hull.prototype.block.call(H, m, b);
};
function skinBox(m, r, hw, h) {
  const fo = folds(r.next(), 1.5, .32, 3.4), cr = crease(0, 1.5), rows = [], T = []; const nx = 8, ny = Math.max(3, Math.ceil(h / .8));
  for (let j = 0; j <= ny; j++) rows.push(Array.from({ length: nx + 1 }, (_, i) => { const x = lerp(-hw + .3, hw - .3, i / nx), y = lerp(.4, h - .4, j / ny); return [x, y, 1.15 + (i % nx ? fo(x, y) * .8 + .1 : -.1)]; }));
  m.grid('membrane', rows, { tint: 1.2, shade: (q, i) => (i % nx ? 1.25 : .5) });
}
// Cross-section of the titan, cut open where the passage runs. The cut face is
// muscle; whatever borders the passage is lined with plate, bolts and light.
function flesh(H, m, b) {
  const T = H.run.T, { x0, y0, x1, y1 } = b, r = H.rng, seed = r.range(0, 9), fo = folds(seed, 2.9, 1.0, 5.4), cr = crease(seed, 2.9), wall = (x, y) => T.solid(x, y), top = Math.min(y1, y0 + 60), crawl = H.level.faces[H.path.face((x0 + x1) / 2).i].set === 'crawl';
  const shape = (x, y) => { const e = Math.min(x - x0, x1 - x, y - y0, top - y); return .95 + (e < .05 ? (buried(T, x, y, 1.4) < 1.5 ? -.25 : fo(x, y) * .5) : fo(x, y)); };
  m.at();
  skin(m, 'membrane', x0, x1, y0, top, shape, { sx: .9, sy: .9, du: seed, tint: (x, y) => cr(x, y) * lerp(crawl ? 2.1 : 1.6, crawl ? .8 : .45, smooth(.6, crawl ? 7 : 5.4, buried(T, clamp(x, x0 + .1, x1 - .1), clamp(y, y0 + .1, top - .1), crawl ? 7 : 5))) });
  if (crawl) alive(H, x0, x1, y0, top, (x, y) => shape(x, y) + .1, cr, { du: seed });
  // Lining along every edge that has air next to it.
  const run = (n, fn) => { let s = -1; for (let i = 0; i <= n; i++) { const o = i < n && fn(i); if (o && s < 0) s = i; if (!o && s >= 0) { edges.push([s / n, i / n]); s = -1; } } }, step = .5; let edges;
  const N = Math.ceil((x1 - x0) / step), M = Math.ceil((top - y0) / step);
  edges = []; run(N, i => !wall(lerp(x0, x1, (i + .5) / N), y1 + .3)); for (const [a, e] of edges) lining(H, m, lerp(x0, x1, a), y1, lerp(x0, x1, e), y1, 0, 1);
  edges = []; run(N, i => !wall(lerp(x0, x1, (i + .5) / N), y0 - .3)); for (const [a, e] of edges) lining(H, m, lerp(x0, x1, a), y0, lerp(x0, x1, e), y0, 0, -1);
  edges = []; run(M, i => !wall(x0 - .3, lerp(y0, top, (i + .5) / M))); for (const [a, e] of edges) lining(H, m, x0, lerp(y0, top, a), x0, lerp(y0, top, e), -1, 0, b.slick);
  edges = []; run(M, i => !wall(x1 + .3, lerp(y0, top, (i + .5) / M))); for (const [a, e] of edges) lining(H, m, x1, lerp(y0, top, a), x1, lerp(y0, top, e), 1, 0, b.slick);
}
// Blood behind the skin of the crawlway. It beats, and every beat sends a
// flush along the walls from just behind RIG toward the way out.
const WAY = [[-6, 9.8], [5, 10], [16.2, 10.4], [16.6, 18.2], [29, 18.6], [32, 17], [32.4, 11.6], [42, 11.6], [43, 25.4], [54, 25.6]], NOOK = [[5, 21.8], [16.4, 21.8]];
const along = (pts, x, y) => { let best = 1e9, s = 0, at = 0; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, l = Math.hypot(dx, dy), u = clamp(((x - ax) * dx + (y - ay) * dy) / (l * l), 0, 1), d = Math.hypot(x - ax - u * dx, y - ay - u * dy); if (d < best) { best = d; at = s + u * l; } s += l; } return [at, best]; };
function alive(H, x0, x1, y0, y1, shape, thin, o = {}) {
  if (!H.blood) {
    const uni = { skin: { value: H.mats.get('membrane').map }, uTm: U.time, uBeat: BEAT, beat: { value: 0 }, wave: { value: new THREE.Vector4(-99, 0, -99, 0) } };
    H.blood = new THREE.ShaderMaterial({ uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 loc; attribute vec2 at; uniform float uTm, uBeat; varying vec4 vL; varying vec2 vP, vU;
        void main(){ vL = loc; vP = at; vU = uv; vec3 p = position; float sw = sin(p.y * .42 - uTm * 2.1 + sin(p.x * .3 + p.z * .27) * 1.4); p += normal * uBeat * (.13 * sw * sw * sw + .05); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform sampler2D skin; uniform float uTm, beat; uniform vec4 wave; varying vec4 vL; varying vec2 vP, vU;
        float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }
        float vein(vec2 q, float k){ return pow(1. - abs(2. * ns(q) - 1.), k); }
        void main(){
          float near = smoothstep(9., 1.6, vL.y), thin = vL.z; vec2 q = vP + .22 * vec2(sin(vP.y * 1.9 + vP.x * .7), sin(vP.x * 1.6 - vP.y * .5));
          vec3 tx = texture2D(skin, vU).rgb; float grain = clamp(dot(tx, vec3(.5, .35, .15)) * 5.5, .12, 1.7);   // the skin's own folds stay in front of the light
          float v = vein(q * vec2(.62, .3), 16.) + .6 * vein(q * vec2(1.5, .8) + 4., 12.) * near + .3 * vein(q * vec2(3.4, 2.1), 9.) * near;
          float w = 0.; for (int i = 0; i < 2; i++) { vec2 u = i == 0 ? wave.xy : wave.zw; float e = vL.x - u.x; w += u.y * exp(-e * e * (e > 0. ? .5 : .045)); }
          float body = .66 + .3 * sin(vP.x * .53 + sin(vP.y * .37 + uTm * .11) * 1.7);
          vec3 c = vec3(.42, .06, .034) * body * (.17 + thin * near * near) * (.72 + .5 * beat);
          c += vec3(.62, .13, .05) * v * (.08 + .42 * near) * (.55 + .7 * beat);
          c += w * near * (vec3(.62, .1, .045) * (.2 + .8 * thin) + vec3(1., .3, .1) * v);
          c *= 1.95 * grain + .26;
          gl_FragColor = vec4(c * vL.w, 1.); }` });
    const q0 = { ph: 9, from: -99, old: -99, t: 0 };
    H.live.push((run, t) => { // the titan's own clock: four beats to a stride, lub and dub
      const f = run.path.face(run.p.x), b = run.titan, T = b.gait / 4, ph = (b.t % T), lub = q => q < 0 ? 0 : Math.exp(-q * 5.5) * smooth(0, .07, q), s = H.level.faces[f.i].set === 'crawl' ? along(WAY, run.p.x - f.x0, run.p.y + 1)[0] : 0, W = uni.wave.value;
      uni.beat.value = lub(ph) + .7 * lub(ph - .24);
      if (ph < q0.ph) { q0.old = q0.from; q0.from = s - 5; q0.t = t; } q0.ph = ph;
      const a = t - q0.t, go = q => 3 + q * 15, k = q => smooth(0, .2, q) * smooth(3.6, 1.6, q); W.set(q0.from + go(a), k(a), q0.old + go(a + T), k(a + T));
    });
  }
  const m = new Mesher(H.path), nx = Math.max(2, Math.ceil((x1 - x0) / .9)), ny = Math.max(2, Math.ceil((y1 - y0) / .9)), rows = [], loc = [], at = [], X0 = H.path.face((x0 + x1) / 2).x0; m.at();
  for (let j = 0; j <= ny; j++) rows.push(Array.from({ length: nx + 1 }, (_, i) => { const x = lerp(x0, x1, i / nx), y = lerp(y0, y1, j / ny), [s, d] = along(WAY, x - X0, y), n = along(NOOK, x - X0, y)[1]; loc.push(s, Math.min(d, n), clamp(1.35 - thin(x, y), 0, 1), smooth(0, .8, Math.min(x - x0, x1 - x) + .35)); at.push(x, y); return [x, y, shape(x, y)]; }));
  m.grid('membrane', rows, { du: o.du }); const g = m.g.membrane, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); geo.setAttribute('loc', new THREE.Float32BufferAttribute(loc, 4)); geo.setAttribute('at', new THREE.Float32BufferAttribute(at, 2)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); geo.setIndex(g.i);
  const q = new THREE.Mesh(geo, H.blood); q.renderOrder = 2; H.group.add(q); return q;
}
function lining(H, m, xa, ya, xb, yb, nx, ny, slick) {
  const l = Math.hypot(xb - xa, yb - ya), n = Math.max(1, Math.round(l / 2.3)), t = .55, r = H.rng;
  for (let i = 0; i < n; i++) {
    const a = i / n, e = (i + 1) / n, ax = lerp(xa, xb, a), ay = lerp(ya, yb, a), bx = lerp(xa, xb, e), by = lerp(ya, yb, e), X0 = Math.min(ax, bx, ax - nx * t), X1 = Math.max(ax, bx, ax - nx * t), Y0 = Math.min(ay, by, ay - ny * t), Y1 = Math.max(ay, by, ay - ny * t), cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2, g = .035;
    if (H.nearBend(cx, .2)) continue;
    m.at(cx, cy, 0); const w = (X1 - X0) / 2 - (ny ? g : 0), h = (Y1 - Y0) / 2 - (nx ? g : 0);
    m.box(r.chance(.75) ? 'plate_dark' : 'plate', -w, -h, -4.4, w, h, 1.7 + r.range(-.06, .06), .09, { top: ny > 0 ? 'deck' : 'plate_dark', tint: r.range(1.2, 1.6), side: 'plate_dark' });
    if (ny) { m.bolt(-w + .22, 0, 1.76, .07); m.bolt(w - .22, 0, 1.76, .07); }
    m.at();
    // a rib of bronze at every joint, running back round the tunnel
    if (i) { m.at(ax - nx * t * .5, ay - ny * t * .5, 0); const bw = ny ? .13 : t * .62, bh = ny ? t * .62 : .13; m.box('bronze', -bw, -bh, -4.3, bw, bh, 1.95, .06, { tint: 1.25 }); m.at(); }
  }
  if (ny > 0) { m.box('trim', xa, ya - .13, 1.55, xb, ya + .012, 1.82, .03, LIP); }
  if (nx && !slick) { m.at(xa, 0, 0); for (let y = ya + .4; y < yb - .1; y += .62) m.box('bronze', nx > 0 ? -.02 : -.14, y, -.8, nx > 0 ? .14 : .02, y + .12, .85, .03, { tint: 1.5 }); m.at(); }
}
THEMES.knee.bar = function (m, b) {
  const xs = this.cuts(b.x0, b.x1, 1.6);
  m.tube('bronze', xs.map(x => [x, b.y, 0]), .13, 9, { tint: 1.9 });
  xs.forEach((x, i) => { if (i % 2 || this.nearBend(x, .4)) return; m.at(x, b.y, 0); m.tube('plate_dark', [[0, 0, 0], [0, .6, -.4], [0, 1.5, -3.2]], .08, 6, { tint: 1.5 }); m.lathe('bronze', [[.21, -.13], [.21, .13]], 10, { axis: 'x' }); m.at(); this.feet.push({ x, y: b.y + 1.5, d: -3.2, up: 1, r: .08, of: b }); });
};

function pedalWheel(H, w) {
  const m = new Mesher(FLAT); m.at(0, 0, 0); gear(m, w.r - .3, { teeth: Math.round(w.r * 3.2), spokes: w.n, t: .42, sw: .075, k: 'bronze', ks: 'plate', inner: .8, tint: .55 });
  const g = m.build(H.mats), at = new THREE.Group(); H.path.at(w.x, w.y, -2.9, at.position); at.rotation.y = H.path.heading(w.x); at.add(g); H.group.add(at); H.sets[H.path.face(w.x).i].push(at);   // three rooms back it would hang in the sky
  H.live.push((run, t) => { const [x, y] = offset({ kind: 'wheel', ...w.mv, r: 1, phase: 0 }, t); g.rotation.z = Math.atan2(y, x); });
}

// ---------------------------------------------------------------- the stages
const SETS = {
  tear(H, S) {
    const r = S.r, w = S.w; let m = S.mesh();
    // The knee plate itself: huge scales, whole on the left, torn open on the right.
    for (let y = -20, row = 0; y < 34; y += 7.4, row++) {
      for (let i = 0; i < 4; i++) { const x = -6 + i * 8.6 + (row % 2) * 3.4, k = r.chance(.6) ? 'plate' : 'painted', cold = r.chance(.72); if (x > 21 - Math.abs(y - 10) * .1 || (Math.abs(x - 11.2) < 1 && Math.abs(y - 9.6) < 1)) continue; H.scute(m, x + S.f.x0, y, 9, 8.8, -3.4, cold ? { k: k === 'plate' ? 'plate_dark' : k, hue: STEEL, tint: 1.5 } : { k }); }
      if (row % 2) H.scute(m, 21.8 + S.f.x0, y, 5.8, 8.8, -3.55, { k: 'plate', tint: .85 });   // the row that fell short: the torn strips grow out of this
    }
    // One plate is gone: the last of the evening, and what used to run behind it.
    for (const [a, b, q, k] of [[6.4, 9.4, .24, 'plate_dark'], [9.6, 8.2, .15, 'bronze'], [14.2, 12.8, .34, 'plate_dark'], [13.2, 15.4, .12, 'plate_dark']]) m.tube(k, Array.from({ length: 11 }, (_, i) => [lerp(a, b, i / 10) + Math.sin(i * .9 + a) * .3, 2 + i * 1.6, -5.2 - Math.sin(i * .7) * .5]), q, 8, { tint: 1.2 });
    m.box('plate_dark', 4.6, 11.2, -6.2, 17.4, 11.9, -5.6, .08, { tint: 1.6 }); m.box('plate_dark', 4.6, 13.2, -6.2, 17.4, 13.8, -5.6, .08, { tint: 1.6 }); for (let i = 0; i < 6; i++) m.tube('plate_dark', [[5 + i * 2.1, i % 2 ? 11.6 : 13.5, -5.9], [7.1 + i * 2.1, i % 2 ? 13.5 : 11.6, -5.9]], .13, 6); S.add(m); m = S.mesh();
    // The plate goes on past the tear. From inside, the camera's near plane cuts this away,
    // and while the camera swings round it would be a thin sheet on edge, so it goes as the swing starts.
    for (let y = -20, row = 0; y < 66; y += 7.4, row++) { for (let i = 0; i < 6; i++) r.chance(.6); if (y > 30) for (let i = 0; i < 6; i++) H.scute(m, -6 + i * 8.6 + (row % 2) * 3.4, y, 9, 8.8, -3.4, {}); }
    S.add(m).userData.flat = true; m = S.mesh();
    // Peeled edges: strips bent out toward us and curling.
    for (let i = 0; i < 11; i++) {
      const y = -13 + i * 3.9 + r.range(-.8, .8), n = 7, wd = r.range(1.6, 2.6), curl = r.range(.7, 1.3), rows = [[], []], x0 = 24.5 + r.range(-1.5, 1.2) - Math.abs(y - 9) * .06;
      for (let k = 0; k <= n; k++) { const u = k / n, a = u * curl * 2.2, X = x0 + 3.4 * Math.sin(a) / curl * .9, D = -3.4 + 3.6 * (1 - Math.cos(a)) / curl; const q = wd * (1 - u * u * .72); rows[0].push([X, y - q + u * 1.4, D]); rows[1].push([X, y + q + u * 1.4, D]); }
      if (y > 7.6 && y < 14 || y > -3.6 && y < 1.4) continue;   // not through the decks: on the lower one it stood there like something to hide behind
      m.grid('plate', rows, { shade: (a, c) => .5 + .8 * c / n }); m.grid('plate_dark', [rows[1].map(p => [p[0], p[1], p[2] - .16]), rows[0].map(p => [p[0], p[1], p[2] - .16])], { tint: .8 });
      m.tube('trim', rows[1].map(p => [p[0], p[1], p[2] - .06]), .07, 5, { tint: 2 }); m.tube('trim', rows[0].map(p => [p[0], p[1], p[2] - .06]), .07, 5, { tint: 2 });
    }
    for (let i = 0; i < 14; i++) { const y = r.range(-14, 26), x = r.range(22, 30); m.tube(r.chance(.4) ? 'bronze' : 'plate_dark', [[x, y, -5], [x + 1.5, y - r.range(0, 1.5), -3.6], [x + r.range(2, 4), y - r.range(2, 5), -2.8 + r.range(-.4, .6)]], q => .14 * (1 - q * .7), 6, { tint: 1.4 }); }
    S.add(m); m = S.mesh();
    // What's behind the plate.
    const fo = folds(1.3, 3.2, 1.3, 6), cr = crease(1.3, 3.2);
    skin(m, 'membrane', 16, w + 2, -20, 34, (x, y) => -6.4 + fo(x, y), { tint: (x, y) => cr(x, y) * .9 }); S.add(m, { cast: false });
    H.lamps.push({ x: S.f.x0 + 33, y: 13, d: -1.4, c: WARM, p: 40, r: 15 }); onward(H, S);
  },
  crawl(H, S) {
    const r = S.r; let m = S.mesh();
    // The tunnel's own wall: hoops and hoses, close enough to touch.
    for (let x = 2; x < 47; x += 15) { m = S.mesh(); skin(m, 'guts', x, Math.min(47, x + 15), 3, 30, (a, y) => -3.5 - .5 * Math.sin(a * 1.4) * Math.sin(y * .9), { tint: () => 1.7, du: r.next() }); S.add(m, { cast: false }); }
    // Thin membrane between the hoops, with something lit behind it.
    H.sets[S.i].push(alive(H, S.f.x0 + 2.6, S.f.x0 + 47, 3, 30, () => -3.22, x => .35 + .9 * Math.abs(Math.cos((x - S.f.x0 - 3) / 2.3 * Math.PI)) ** 3));
    m = S.mesh(); for (let x = 3; x < 46; x += 2.3) m.tube('bronze', Array.from({ length: 9 }, (_, i) => [x + Math.sin(i * .7) * .1, 6 + i * 2.4, -3.1]), .13, 6, { tint: 1.5 });
    for (let i = 0; i < 7; i++) { const y = [9.9, 11, 14.2, 18.4, 19.3, 12, 16][i]; pipe(m, Array.from({ length: 12 }, (_, k) => [3 + k * 3.8, y + Math.sin(k * 1.3 + i) * .35, -2.9 + (i % 3) * .2]), .12 + (i % 3) * .07, { k: i % 2 ? 'plate_dark' : 'membrane', tint: 1.5, every: 1.9 }); }
    S.add(m, { cast: false });
  },
  gears(H, S) { backlight(H, S, 17.8, 32.4, 12.5, 14.5, AMBERY); backlight(H, S, 14.5, 53.5, 13, 10, AMBERY); hall(H, S, { clear: [17.4, 32.6, 11], clear2: [12, 55, 9], big: [[26, 46, -46, 27, -1], [66, 20, -40, 18, 1], [-14, 30, -34, 15, 1]] }); },
  wheel(H, S) { backlight(H, S, 28.6, 72.6, 17, 17.5); hall(H, S, { clear: [28.6, 72.6, 13], big: [[22, 70, -52, 30, 1], [-10, 96, -40, 17, -1], [58, 88, -38, 16, 1]] }); },
  shaft(H, S) { const pit = H.level.faces[S.i - 1].set === 'wheel' ? 30 : 0; if (pit) depths(H, S, S.y0 - 36);
    gullet(H, S, { d: -9, k: 'gullet', ring: 'bronze', yl: S.y0 - 20 - pit, hue: [.62, .82, .92] }); for (const [x, y, R, a] of pit ? [[15.6, 100.4, 5.8, 1], [18.6, 117.6, 4.4, -1]] : [[15.4, 131.6, 7.4, 0], [14.2, 150.4, 5, 1]]) vent(H, S, x, y, R, a); flank(H, S, S.y0 - 20 - pit, S.y1 - 1.4); flank(H, S, S.y0 + 5.4, S.y1 + 18, true);
    const m = S.mesh(), fo = folds(7, 2.4, .7, 5), cr = crease(7, 2.4); skin(m, 'membrane', -18, 3, S.y0 - 3, S.y0 + 8, (x, y) => -10.5 + fo(x, y), { tint: (x, y) => cr(x, y) * 1.5 }); S.add(m, { cast: false }); }, // the way in, closed behind you
  maw(H, S) { gullet(H, S, { d: -13, k: 'gullet', ring: 'bone', yh: S.y1 - 1, lit: 1.7 }); summit(H, S); },
  vista(H, S) { vista(H, S); },
};

// Once the one with the arms is gone it's quiet, and the way on is behind you and up: back over three ledges
// to the big plate. Lamps and boards light one after the other, as after the duel in SEPSIS. Until then they hang there dark.
const WAYLIGHT = [3, 1.75, .6], STEPS = [14, 8, 16, 25.5], BOARDS = [[22.6, 1.9, 2.7], [16.4, 5.4, 2.6], [10.4, 8.2, .3], [21, 11, .2]];   // where each step starts; x, y, which way
function onward(H, S) {
  const X = S.f.x0, m = S.mesh(), lamps = STEPS.map(x => H.level.floors.find(q => Math.abs(q.x0 - X - x) < .1)).filter(Boolean).map(q => [[q.x0 + .4, q.y0 - .3], [Math.min(q.x1, q.x0 + 8) - .4, q.y0 + (q.y1 - q.y0) - .3]]); let k = 0, seen = null, met = false;
  for (const [x, y] of BOARDS) { m.at(x, y, -2.5); m.plate('plate_dark', [[-1, -.75], [1, -.75], [1.15, -.6], [1.15, .6], [1, .75], [-1, .75], [-1.15, .6], [-1.15, -.6]], -.2, 0, .08, { tint: 1.5 }); for (const s of [-.9, .9]) m.bolt(s, .5, .02, .08); }
  m.at(); S.add(m);
  H.live.push((run, t, dt) => {
    if (seen !== run) { seen = run; met = false; } const p = run.p; if (p.x > S.f.x0 + S.w + 6) { k = 0; return; } let here = false; for (const f of run.foes) if (f.k === 'killer' && f.mode === 'arms' && !f.dead) here = true; if (here) met = true;
    k = damp(k, met && !here && p.y < 8.6 ? 1 : 0, 4, dt); if (k < .02) return; const D = H.view.draw, wave = n => Math.max(0, Math.sin(t * 4.4 - n * .9)) ** 3;
    for (let n = 0; n < lamps.length; n++) { const a = k * (.5 + .9 * wave(n + .5)); for (const [x, y] of lamps[n]) { D.glow(x, y, 1.7, WAYLIGHT, a * .4, 1.1); D.beam(x - .2, y, x + .2, y, .14, WAYLIGHT, a, 1.1); } }
    for (let n = 0; n < BOARDS.length; n++) { const [x, y, a] = BOARDS[n], c = Math.cos(a), s = Math.sin(a); for (let j = -1; j < 2; j += 2) { const l = k * (.45 + .9 * wave(n + j * .25)), u = j * .3; for (const g of [-1, 1]) D.beam(X + x + c * (u - .24) - s * .5 * g, y + s * (u - .24) + c * .5 * g, X + x + c * (u + .26), y + s * (u + .26), .12, WAYLIGHT, l, -2.4); } D.glow(X + x, y, 2.3, WAYLIGHT, k * .16, -2.3); }
  });
}

// Daylight from the balcony ahead, coming in through a round vent. The wheel,
// the mast on its hub and anything flying read as dark shapes against it.
const TEAL = [[.31, .45, .43], [.10, .22, .22]], AMBERY = [[.46, .215, .055], [.15, .066, .026]];
function backlight(H, S, x, y, rx, ry, hue = TEAL, d = -7.1, soft = .62) {
  const uni = { uTm: U.time, hot: { value: new THREE.Vector3(...hue[0]) }, rim: { value: new THREE.Vector3(...hue[1]) } }, g = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, ry * 2), new THREE.ShaderMaterial({ uniforms: uni, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform float uTm; uniform vec3 hot, rim; float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }
      void main(){ float r = length(v), a = atan(v.y, v.x); if (r > 1.) discard;
        float mist = .5 * ns(v * 2.6 + vec2(uTm * .05, -uTm * .09)) + .5 * ns(v * 6. - vec2(uTm * .07, uTm * .05)), ray = .5 + .5 * sin(a * 8. + sin(a * 3.) + uTm * .1);
        vec3 c = mix(hot, rim, smoothstep(.0, .85, r)) * (.78 + .34 * mist) + vec3(.07, .07, .04) * ray * smoothstep(.9, .3, r);
        gl_FragColor = vec4(c, smoothstep(1., ${soft.toFixed(2)}, r) * .96); }` }));
  S.P.mitre(x, y, d, g.position); g.rotation.y = S.th; g.renderOrder = -2; H.group.add(g); H.sets[S.i].push(g); (H.glows ||= []).push({ x: S.f.x0 + x, y, rx, ry, d });
}
// A hole in the shaft with a fan in it, and the day behind the fan.
function vent(H, S, x, y, R, way = 1) {   // way 0: no fan, something else turns there. Dim: a pale mite has to show against it
  backlight(H, S, x, y, R * 1.02, R * 1.02, [[.17, .33, .32], [.05, .16, .165]], -7.9, .97); H.live.push(run => { if (Math.abs(run.p.y - y) < 26) H.view.draw.glow(S.f.x0 + x, y, R * 2.3, AQUA, .1, -7.2); }); const m = S.mesh(); m.at(x, y, -7.7);
  m.lathe('bronze', [[R * 1.16, -1.4], [R * 1.16, .1], [R * 1.1, .45], [R, .5], [R * .95, .2], [R * .95, -.3]], 36, { tint: .8 }); for (let i = 0; i < 16; i++) { const a = i * .3927; m.bolt(Math.cos(a) * R * 1.05, Math.sin(a) * R * 1.05, .48, .13); }
  for (const a of [.5, 1.57, 2.64]) m.tube('plate_dark', [[Math.cos(a) * R, Math.sin(a) * R, .3], [-Math.cos(a) * R, -Math.sin(a) * R, .3]], .16, 6); m.at(); S.add(m, { cast: false });
  if (way) turning(H, S.part(q => { for (let i = 0; i < 5; i++) { const a = i * 1.2566, p = (r, b) => [Math.cos(a + b) * r, Math.sin(a + b) * r]; q.plate('plate_dark', [p(R * .16, -.5), p(R * .86, -.06), p(R * .9, .2), p(R * .82, .44), p(R * .2, .5)], -.1, .08, .06, { tint: .8 }); } q.lathe('plate_dark', [[R * .2, -.3], [R * .2, .3], [R * .14, .45], [0, .5]], 18, { tint: 1.2 }); }, x, y, -7.5), { v: way * .55 });
}
// The gear hall. Columns and patches of wall near you, then nothing but moving parts.
function hall(H, S, o) {
  const r = S.r, w = S.w, yl = S.y0 - 18, yh = S.y1 + 24, X = x => S.f.x0 + x, slabs = {}, slab = y => (slabs[Math.floor((y - yl) / 13)] ||= S.mesh()); let m;
  // Columns: ribbed bronze trunks from floor to roof, at the wall line.
  for (const x of [1.2, w * .36, w * .7, w - 1]) for (let y = yl - 26; y < yh; y += 13) {   // from below anything you can fall to
    m = slab(y + 1); m.at(x, y, -4.9); m.lathe('plate_dark', [[1.15, 0], [1.15, 13]], 12, { axis: 'y', tint: 1.4 });
    for (let k = 0; k < 12; k += 1.62) m.lathe(k % 3 < 1 ? 'plate' : 'bronze', [[1.12, k], [1.42, k + .16], [1.42, k + .9], [1.12, k + 1.06]], 12, { axis: 'y', tint: 1.05 });
    m.at(); for (const s of [-1, 1]) pipe(m, [[x + s * 1.9, y, -4.6], [x + s * 2.0, y + 6, -4.3], [x + s * 1.9, y + 13, -4.6]], .3, { k: 'membrane', every: 3.1, tint: 1.3 });
    m.at(x, y + 7, -3.4); m.box('dark', -.3, -.5, -.2, .3, .5, .1, .06); m.lamp(0, 0, .13, .3, .7, AMBER, 5); m.at(); H.lights.push([X(x), y + 7, -2.6]);
  }
  // Wall behind the walkways only; everywhere else you look straight through.
  const bay = 7; for (let y = yl + 3; y < yh - 6; y += 8) for (let x = 0; x < w - 2; x += bay) {
    const used = H.used(X(x), y - 1, X(x + bay), y + 7); if (!r.chance(used ? .62 : .12)) continue;
    if ([o.clear, o.clear2].some(q => q && Math.hypot(x + bay / 2 - q[0], y + 3.5 - q[1]) < q[2] + 3)) continue;
    m = slab(y); const s = r.range(0, 9), fo = folds(s, 1.9, .55, 3.6), cr = crease(s, 1.9), a = x + .3, b = Math.min(w - .4, x + bay - .3), t = r.range(5.6, 7.4), hw = (b - a) / 2, cx = a + hw;
    if (r.chance(.55)) { skin(m, 'membrane', a, b, y, y + t, (q, z) => -4.6 + fo(q, z) - ((q - cx) / hw) ** 4 * .9, { sx: .8, sy: .8, tint: (q, z) => cr(q, z) * (.55 + .6 * (1 - ((q - cx) / hw) ** 4)), du: s }); }
    else { m.at(cx, y + t / 2, -4.4); m.plate(r.chance(.5) ? 'plate' : 'plate_dark', [[-hw + .6, -t / 2], [hw - .6, -t / 2], [hw, -t / 2 + .6], [hw, t / 2 - .9], [hw - .9, t / 2], [-hw + .9, t / 2], [-hw, t / 2 - .9], [-hw, -t / 2 + .6]], -.5, .2, .16, { tint: r.range(.9, 1.2), du: r.next(), dv: r.next(), lift: (q, z) => -((q / hw) ** 2) * .5 }); for (const [q, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.bolt(q * (hw - .8), z * (t / 2 - .8), -.2, .15); m.at(); }
    for (const z of [y, y + t]) m.tube('bronze', Array.from({ length: 7 }, (_, i) => [lerp(a - .2, b + .2, i / 6), z, -4 - (i / 3 - 1) ** 2 * .7 - (i % 6 ? 0 : 1.1)]), .2, 7, { tint: 1.2 });
  }
  for (const k in slabs) S.add(slabs[k]);
  // Working machinery at -8: trains of meshed gears on long axles.
  const axles = S.mesh();
  for (let i = 0; i < 5; i++) {
    let x = r.range(Math.max(S.lo, -2) + 3, w * .5), y = lerp(yl + 8, yh - 12, (i + .5) / 5), R = r.range(2.2, 3.8), dir = r.sign(), a = r.range(-.5, .9); const per = r.range(9, 15) * R / 3;
    for (let k = 0; k < 3; k++) {
      if (x + R > S.hi + 1 || x - R < S.lo - 1) break;
      const R1 = R, d = -8.5 - (k % 2) * .5, g = S.part(q => gear(q, R1, { spokes: 4 + k, tint: 1.05, web: k === 1 }), x, y, d); turning(H, g, { v: dir * 6.283 / (per * R1 / 3), a: k * .13 });
      axles.at(x, y, d); axles.lathe('plate_dark', [[R1 * .16, -9], [R1 * .16, -.6]], 10, { tint: 1.2 });
      const R2 = r.range(1.6, 4.4); x += Math.cos(a) * (R + R2 + .34); y += Math.sin(a) * (R + R2 + .34); R = R2; dir = -dir; a += r.range(-1.4, .5);
    }
  }
  axles.at(); S.add(axles, { cast: false });
  // Bigger ones at -20, with stroking towers between them.
  for (let i = 0; i < 4; i++) { const R = r.range(6.5, 10.5), x = clamp(lerp(-10, w + 14, (i + r.next() * .7) / 4), S.lo + (S.lo > 0 ? R : 0), S.hi - (S.hi < w ? R : 0)), y = r.range(yl + 6, yh - 6); turning(H, S.part(q => gear(q, R, { spokes: 5 + i % 3, k: 'plate', tint: 1.15 }), x, y, -20 - i * 1.5, { uvk: .7 }), { v: (i % 2 ? 1 : -1) * 6.283 / r.range(26, 44) }); }
  for (let i = 0; i < 5; i++) { const x = clamp(lerp(-8, w + 10, (i + .5) / 5) + r.range(-2, 2), S.lo + 1, S.hi - 1); tower(H, S, x, -15 - (i % 2) * 9, yl - 20, r.range(S.y0, S.y1 - 4), r.range(1.4, 2.4), { y: r.range(5, 9), period: G(H), phase: i * .21, kind: i % 2 ? 'lift' : 'sine' }); }
  m = S.mesh(.8); for (let i = 0; i < 9; i++) { const x = r.range(Math.max(-6, S.lo), Math.min(w + 6, S.hi)), d = r.range(-14, -9); pipe(m, Array.from({ length: 8 }, (_, k) => [x + Math.sin(k * .8 + i) * 1.6, lerp(yl - 22, yh, k / 7), d]), r.range(.25, .7), { every: 4.2, k: i % 3 ? 'plate_dark' : 'membrane' }); } S.add(m, { cast: false });
  // And the ones the whole leg hangs from. They click round one tooth a step.
  for (const [x, y, d, R, dir] of o.big) turning(H, S.part(q => gear(q, R, { teeth: Math.round(R * 1.5), h: 1.9, spokes: 6, k: 'plate', ks: 'plate', tint: 1.5, t: 1.8, inner: .72, sw: .08 }), x, y, d, { uvk: .4 }), { dir, notch: 6.283 / Math.round(R * 1.5) * 2 });
  far(H, S, -62, yl, yh);
  // The near dark: cables between you and the camera, never thick enough to hide anything.
  m = S.mesh(); for (let i = 1; i < 2; i++) { const y = lerp(S.y0 + 15, S.y1 + 8, i), x = i % 2 ? w * .44 : 9, l = Math.min(w * .5, w - 11 - x), sag = 4 + i, rr = .2; const pts = Array.from({ length: 15 }, (_, k) => { const u = k / 14; return [x + l * u, y - sag * 4 * u * (1 - u) + (i % 2 ? 1 : -1) * u * 3, 4.9]; }); { const a = pts[0], b = pts[14]; m.tube('dark', [[a[0] - 1.6, a[1] + 1.4, -4], [a[0] - 1.2, a[1] + 1.4, -.5], [a[0] - .7, a[1] + 1, 3], ...pts, [b[0] + .7, b[1] + 1, 3], [b[0] + 1.2, b[1] + 1.4, -.5], [b[0] + 1.6, b[1] + 1.4, -4]], rr, 8, { tint: .7 }); } for (let k = 1; k < 14; k += 2) { const p = pts[k], q = pts[k + 1]; m.at(p[0], p[1], p[2], Math.atan2(q[1] - p[1], q[0] - p[0])); m.lathe('dark', [[rr, -.2], [rr * 1.5, -.16], [rr * 1.5, .16], [rr, .2]], 9, { axis: 'x', tint: 1 }); m.at(); } } S.add(m, { cast: false }).userData.flat = true;   // from round the corner you'd see its loose end
  H.steam.push(...Array.from({ length: 7 }, () => ({ x: X(r.range(2, w - 2)), y: r.range(S.y0 - 4, S.y1), d: r.range(-7, -3.6), a: r.chance(.5) ? 0 : Math.PI })));
}
const G = H => H.level.gait, tmp = new THREE.Vector3();

// The far wall of the cavity: ribs the size of bridges, lit from inside.
function far(H, S, d, yl, yh) {
  const w = S.w, m = S.mesh(.32), x0 = -46, x1 = w + 46, fo = folds(.4, 13, 3.6, 30);
  skin(m, 'membrane', x0, x1, yl - 30, yh + 30, (x, y) => d + fo(x, y) + ((x - w / 2) / 60) ** 2 * 16, { sx: 2.2, sy: 5, tint: () => 1.3 });
  for (let x = x0 + 5; x < x1; x += 14) { m.tube('bronze', Array.from({ length: 14 }, (_, k) => { const y = lerp(yl - 30, yh + 30, k / 13); return [x + Math.sin(k * .4) * 1.2, y, d + 4.6 + ((x - w / 2) / 60) ** 2 * 16 + Math.sin(k * .55) * 1.5]; }), 1.2, 8, { tint: 1.7 }); for (let y = yl - 20; y < yh + 20; y += 9) { m.at(x, y, d + 6.6 + ((x - w / 2) / 60) ** 2 * 16); const lit = S.r.chance(.7), q = S.r.range(-.6, .6), hue = S.r.chance(.85) ? AMBER : RED, pw = S.r.range(2, 6); if (lit) S.r.chance(.3); m.at(); } }
  S.add(m, { cast: false });
}

// Under the gantry by the great wheel: the shaft goes on down into its own mist.
function depths(H, S, y) {
  const w = S.w, m = S.mesh();
  for (const [x, d, R] of [[6.2, -5, .55], [8, -4.2, .3], [22, -5.4, .7], [25.6, -4, .34]]) pipe(m, Array.from({ length: 7 }, (_, k) => [x + Math.sin(k * 1.1 + x) * .5, y + 22 - k * 6, d]), R, { every: 4, tint: 1.3 });
  for (const [x, z, l, a, d] of [[12, y + 9, 9, .32, -3.4], [20, y + 3, 11, -.22, -2.6], [15, y - 2, 12, .1, -4.4]]) { m.at(x, z, d, a); m.box('plate_dark', -l / 2, -.35, -.6, l / 2, .35, .4, .1, { tint: 1.3 }); for (let i = -2; i <= 2; i++) m.bolt(i * l / 5, 0, .4, .12); } m.at();
  chain(m, 17, y + 26, -2.8, 20, .6); S.add(m, { cast: false });
  turning(H, S.part(q => gear(q, 6.2, { spokes: 5, k: 'plate', tint: .7 }), 15.5, y + 6, -6.2), { v: .16 });
  const mat = new THREE.ShaderMaterial({ uniforms: { uTm: U.time }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform float uTm; float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }
      void main(){ vec2 q = v * vec2(7., 3.); float n = .6 * ns(q + vec2(uTm * .12, uTm * .05)) + .4 * ns(q * 2.7 - vec2(uTm * .16, 0.)), a = smoothstep(1., .25, v.y + (n - .5) * .5) * smoothstep(0., .06, v.x) * smoothstep(1., .94, v.x);
        gl_FragColor = vec4(mix(vec3(.010, .034, .038), vec3(.035, .12, .12), smoothstep(.2, .8, n) * smoothstep(0., .8, v.y)), a * .93); }` });
  for (const [d, top] of [[-4.6, 8], [1.9, 1]]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(w + 10, 22), mat); S.P.mitre(w / 2, y + top - 11, d, g.position); g.rotation.y = S.th; g.renderOrder = d > 0 ? 9 : 1; H.group.add(g); H.sets[S.i].push(g); }
}
// A throat: hoops closing round a shaft, one after another, up out of sight.
function gullet(H, S, o) {
  const r = S.r, w = S.w, yl = o.yl ?? S.y0 - 20, yh = o.yh || S.y1 + 24, c = w / 2, R = w / 2 - 1.4, bend = x => Math.sqrt(Math.max(0, 1 - ((x - c) / (R * 1.06)) ** 2)), D = x => o.d * (.32 + .68 * bend(x)) - 1.6;
  for (let y = yl; y < yh; y += 12) {
    const m = S.mesh(), s = r.range(0, 9), fo = folds(s, 3.1, 1.1, 6), cr = crease(s, 3.1);
    skin(m, o.k, 1, w - 1, y, y + 12.1, (x, z) => D(x) + fo(x, z) * .7 + Math.sin((z - yl) / 4 * Math.PI) ** 2 * .9, { sx: .9, sy: .95, hue: o.hue, tint: (x, z) => cr(x, z) * (o.lit || 2.1) * (.7 + .5 * Math.sin((z - yl) / 4 * Math.PI) ** 2) });
    for (let z = Math.ceil((y - yl) / 4) * 4 + yl; z < y + 12; z += 4) { // hoops
      const pts = Array.from({ length: 19 }, (_, i) => { const x = lerp(1.6, w - 1.6, i / 18); return [x, z + Math.sin(i * .5 + s) * .16, D(x) + 1.25]; });
      m.tube(o.ring, pts, .46, 9, { tint: o.ring === 'bone' ? .3 : 1.15, hue: o.ring === 'bone' ? [1, .86, .74] : undefined });
      for (const i of [3, 7, 11, 15]) { const p = pts[i]; m.at(p[0], p[1], p[2] + .3, 0, 1, (p[0] - c) / R * -.9); m.box('plate_dark', -.55, -.66, -.5, .55, .66, .5, .12, { tint: 1.5 }); m.bolt(0, .36, .5, .11); m.bolt(0, -.36, .5, .11); m.at(); }
    }
    if (o.ring !== 'bone') for (const x of [1.6, w - 1.6]) { m.at(x, y, D(x) + 1.25); m.lathe('plate_dark', [[.8, 0], [.8, 12]], 14, { axis: 'y', tint: 1.5 }); for (let z = 0; z < 12; z += 4) m.lathe('bronze', [[.8, z - .75], [1, z - .65], [1, z + .65], [.8, z + .75]], 14, { axis: 'y', tint: 1.2 }); m.at(); }   // the hoops run into a riser at both ends
    // Riser pipes that feed it.
    for (let i = 0; i < 4; i++) { const x = 4 + (w - 8) * (i + .5 + Math.sin(s + i) * .1) / 4, k = i % 2; pipe(m, Array.from({ length: 5 }, (_, q) => [x + Math.sin(q * 1.5 + s) * .3 * k, y + q * 3.02, D(x) + 2.1 + k * .4]), .26 + .2 * ((i * 7 + 3) % 3) / 2, { every: 3, k: k ? 'membrane' : 'plate_dark', tint: 1.5 }); }
    m.at(c + r.range(-6, 6), y + 7, D(c) + 2.6); m.box('dark', -.4, -.5, -.4, .4, .5, .1, .07); m.lamp(0, 0, .13, .42, .66, S.set === 'maw' ? PALE : AMBER, S.set === 'maw' ? 1.6 : 5); m.at(); if (S.set !== 'maw') H.lights.push([S.f.x0 + c, y + 7, D(c) + 4]);
    S.add(m, { cast: false });
  }
  H.steam.push(...Array.from({ length: 5 }, () => ({ x: S.f.x0 + r.range(4, w - 4), y: r.range(S.y0, S.y1), d: -6, a: Math.PI / 2 })));
}

// Solid body beside a shaft, sliced where you're looking.
function flank(H, S, y0, y1, left) {
  const w = left ? 0 : S.w, X = left ? x => -x : x => x, fo = folds(4.1, 3.4, 1.1, 7), cr = crease(4.1, 3.4), r = S.r, lit = x => lerp(1.9, 1.1, smooth(0, 17, X(x - w))); let n = left ? 1 : 0;
  for (let y = y0; y < y1; y += 16) {
    const m = S.mesh(), e = Math.min(y1, y + 16.1);
    skin(m, 'gullet', left ? -30 : w - 1.6, left ? 1.6 : w + 30, y, e, (x, z) => 1.1 + fo(x, z), { sx: 1.1, sy: 1.1, tint: (x, z) => cr(x, z) * lit(x) });
    for (const q of [1.2, 7, 14]) { const x = w + X(q); m.tube('bronze', Array.from({ length: 6 }, (_, k) => [x + Math.sin(k * 1.3 + x) * .3, lerp(y, e, k / 5), (k || y > y0) && (k < 5 || e < y1) ? 2.3 : .2]), .4, 8, { tint: 1.3 - q * .04 }); }
    for (let z = y + 3; z < e - 2; z += 8) m.tube('plate_dark', Array.from({ length: 8 }, (_, k) => { const x = w + X(.6 + k * 2.6); return [x, z + Math.sin(k * 1.1 + z) * .4, k % 7 ? 2.1 + .3 * Math.sin(k * 2) : .4]; }), .22, 7, { tint: 1.7 });
    // Portholes on the works: a lit socket with something turning in it.
    for (const [q, dy, R] of [[4.3, 5.5, 2], [10.4, 12, 2.5]]) {
      const x = w + X(q), z = y + dy; n++; if (z > e - 3) continue;
      m.at(x, z, 0); m.lathe('bronze', [[R * 1.22, .9], [R * 1.3, 1.9], [R * 1.2, 2.5], [R, 2.6], [R * .94, 1.7]], 22, { tint: 1.3 }); m.lathe('guts', [[R, 1.72], [0, 1.72]], 22, { tint: 1.5 }); for (let k = 0; k < 8; k++) m.bolt(Math.cos(k * .785 + .4) * R * 1.12, Math.sin(k * .785 + .4) * R * 1.12, 2.55, .13); m.lamp(0, -R * .74, 1.8, R * .7, .16, S.set === 'maw' ? PALE : AMBER, S.set === 'maw' ? 1.6 : 5); m.at();
      turning(H, S.part(g => gear(g, R * .62, { teeth: 11, spokes: 4, t: .16 }), x, z, 1.95), { v: (n % 2 ? 1 : -1) * .7 });
      H.lamps.push({ x: S.f.x0 + x, y: z, w: S.world(x, z - .6, 3.9), c: S.set === 'maw' ? PALE : AMBER, p: S.set === 'maw' ? 9 : 22, r: 9, soft: 2 });
    }
    S.add(m, { cast: false });
  }
}
// The way out of the top of the last shaft.
function summit(H, S) {
  const r = S.r, w = S.w, y0 = S.y0 - 24, top = S.y1 - 1.6; let m;
  flank(H, S, y0, top); flank(H, S, S.y0 + 7, top, true);
  // Outside again: the lip of the hatch, burst upward, and the thigh going on up out of sight.
  m = S.mesh(); for (let i = 0; i < 12; i++) { const x = lerp(1.2, w - 1.2, i / 11), h = r.range(2.4, 4.6) * (.6 + Math.abs(i - 5.5) * .1), b = (x - w / 2) * .16; m.at(x, top - .4, -4.4 - r.range(0, 3), -b * .16, 1, 0, .3); m.plate(i % 3 ? 'plate' : 'painted', [[-1.5, 0], [1.5, 0], [1.2 + b * .2, h * .7], [.2 + b, h], [-1.1 + b * .2, h * .8]], -.3, .1, .14, { tint: r.range(.9, 1.2), side: 'plate_dark', du: r.next(), dv: r.next() }); } m.at(); S.add(m);
  m = S.mesh(.6); m.at(-7, top - 8, -30, .16); m.lathe('plate_dark', [[17, 0], [18, 14], [17, 34], [18.5, 52], [17, 76]], 26, { axis: 'y', tint: 1.1 }); m.at(); S.add(m, { cast: false });
  // The thigh, on a gentle curve: a plate far behind the rest would fade out and look like glass.
  for (let row = 0; row < 8; row++) { m = S.mesh(); for (let i = 0; i < 5; i++) { const x = -20 + i * 8.4 + (row % 2) * 4.2 - row * 1.3, y = top + 5 + row * 7.6; const k = r.chance(.7) ? 'plate' : 'painted'; if (i === 4 && row % 2) continue; H.scute(m, x, y, 9, 9, -10 - ((x + 6 + row * 1.3) / 15) ** 2 * 2.6, { k }); } m.at(); S.add(m); }
}
// The bearing. The leg's whole weight goes round on this.
function vista(H, S) {
  const r = S.r, w = S.w, y0 = S.y0; let m = S.mesh();
  // A lip of wall under the balcony, a roof far above, two dark columns to look between.
  const fo = folds(2.2, 2.8, .9, 6), cr = crease(2.2, 2.8);
  skin(m, 'membrane', -1, w + 1, y0 - 26, y0 + .2, (x, y) => -4.8 + fo(x, y) - Math.max(0, y - y0 + 3) * .4, { tint: (x, y) => cr(x, y) * .8 }); S.add(m);
  for (const [x, R] of [[2.2, 1.5], [w - 5.4, 1.8]]) for (let y = y0 - 14; y < y0 + 34; y += 12) { m = S.mesh(); m.at(x, y, -5.4); m.lathe('plate_dark', [[R, 0], [R, 12]], 14, { axis: 'y', tint: 1.2 }); for (let k = 0; k < 12; k += 2) m.lathe('bronze', [[R, k], [R * 1.22, k + .2], [R * 1.22, k + 1.1], [R, k + 1.3]], 14, { axis: 'y' }); m.at(); S.add(m); }
  // Turning in the distance: three rings one inside another, and what drives them.
  const cx = w * .5, cy = y0 + 13, d = -64;
  turning(H, S.part(q => gear(q, 40, { teeth: 64, h: 2.6, spokes: 9, k: 'plate', ks: 'plate', t: 3.4, inner: .78, sw: .05, tint: 1.5, lamps: 72, ls: .7, lp: 6 }), cx, cy, d, { uvk: .3 }), { dir: 1, notch: 6.283 / 64 * 3 });
  turning(H, S.part(q => gear(q, 24, { teeth: 44, h: 1.7, spokes: 6, k: 'bronze', t: 3, inner: .7, sw: .09, tint: 1.6, lamps: 40, ls: .6, lp: 6 }), cx + 6, cy + 3, d + 9, { uvk: .4 }), { dir: -1, notch: 6.283 / 44 * 3 });
  turning(H, S.part(q => gear(q, 13, { teeth: 30, spokes: 3, k: 'plate', ks: 'bronze', t: 2.6, tint: 1.6, web: true, lamps: 18, ls: .5, lp: 6 }), cx - 21, cy - 8, d + 16, { uvk: .5 }), { v: .22 });
  turning(H, S.part(q => gear(q, 10, { teeth: 26, spokes: 5, k: 'bronze', t: 2.2, tint: 1.6, lamps: 14, ls: .5, lp: 6 }), cx + 27, cy + 16, d + 18, { uvk: .5 }), { v: -.3 });
  for (const [x, dd, top, R, ph] of [[-22, -50, 6, 4.4, 0], [-12, -44, -3, 3.2, .5], [w + 8, -48, 2, 4, .25], [w + 20, -42, 12, 3.4, .7], [cx - 3, -38, -13, 2.6, .4]]) tower(H, S, x, dd, y0 - 60, y0 + top, R, { y: 13, period: G(H), phase: ph, kind: 'lift' }, { l: 26, tint: 1.5 });
  // Gantries with lights, so you can tell how far away all this is.
  m = S.mesh(.7); for (let i = 0; i < 5; i++) { const y = y0 - 8 + i * 8.5, dd = -30 - (i % 3) * 7, a = i % 2 ? -30 : cx + 9, b = i % 2 ? cx - 12 : w + 34; m.box('plate_dark', a, y, dd - 1.4, b, y + .5, dd, .08, { tint: 1.5 }); m.tube('bronze', [[a, y + 1.6, dd], [b, y + 1.6, dd]], .07, 4); for (let x = a + 2; x < b; x += 3.4) { m.tube('bronze', [[x, y + .5, dd], [x, y + 1.6, dd]], .05, 4); if (r.chance(.6)) { m.at(x, y - .3, dd + .06); m.lamp(0, 0, 0, .3, .24, AMBER, 7); m.at(); } } } S.add(m, { cast: false });
  far(H, S, -92, y0 - 50, y0 + 50);
  H.steam.push({ x: S.f.x0 + 9, y: y0 + 1, d: -5, a: Math.PI / 2 }, { x: S.f.x0 + 30, y: y0 + 4, d: -5, a: Math.PI / 2 });
}

// Knuckles at the corners: what the camera swings round.
function corners(H) {
  for (const c of H.path.corners) {
    const a = H.level.faces[c.i], b = H.level.faces[c.i + 1], y0 = Math.min(a.y1, b.y0) - 24, y1 = b.y0 + 26, inside = c.a < 0; let m = H.batch(), n = 0;
    for (let y = y0; y < y1; y += 3) {
      if (Math.abs(y + 1.5 - b.y0 - 1.4) < 3.4 && !inside) continue;
      m.at(c.x, y, inside ? -5.2 : -2.9); m.lathe('plate_dark', [[1.5, 0], [1.5, 3]], 14, { axis: 'y', tint: 1.3 }); m.lathe('bronze', [[1.5, .3], [1.95, .55], [1.95, 1.7], [1.5, 2]], 14, { axis: 'y', tint: 1.1 });
      if (n % 3 === 0) { m.box('dark', -.3, 1, 1.8, .3, 2, 2.04, .06); m.lamp(0, 1.5, 2.06, .26, .6, n % 2 ? AMBER : RED, 5); }
      m.at(); if (++n % 7 === 0) { H.add(m); m = H.batch(); }
    }
    H.add(m);
  }
}

// ---------------------------------------------------------------- light and air
function lights(H) {
  const pool = Array.from({ length: 3 }, () => { const l = new THREE.PointLight('#fff', 0, 14, 1.5); H.group.add(l); return { l, q: null, k: 0 }; }), v = new THREE.Vector3();
  const own = new THREE.PointLight('#ffd9a8', 0, 11, 1.4); H.group.add(own);
  for (const [x, y, d] of H.lights) H.lamps.push({ x, y, d, c: AMBER, p: 9, r: 8, soft: 5 });
  let tick = 0, known = 0;
  H.live.push((run, t, dt, cam) => {
    for (; known < H.lamps.length; known++) { const q = H.lamps[known]; q.w ||= H.path.at(q.x, q.y, q.d ?? 0, new THREE.Vector3()); q.col = new THREE.Color(...q.c); } // props add theirs late
    const p = run.p, F = H.level.faces[run.path.face(p.x).i].set; H.path.at(p.x + p.dir * 1.4, p.y + 2, 3.2, v);
    if (tick++ % 5 === 0) {
      for (const q of H.lamps) q.s = q.w.distanceTo(cam.look) + (q.soft || 0);
      const best = H.lamps.filter(q => q.s < 26).sort((a, b) => a.s - b.s).slice(0, pool.length), free = [];
      for (const s of pool) { if (s.q && !best.includes(s.q)) s.out = true; else if (s.q) s.out = false; if (!s.q) free.push(s); }
      for (const q of best) if (!pool.some(s => s.q === q)) { const s = free.pop(); if (!s) break; s.q = q; s.k = 0; s.out = false; s.l.position.copy(q.w); s.l.color.copy(q.col); s.l.distance = q.r || 13; }
    }
    for (const s of pool) { if (!s.q) continue; s.k = damp(s.k, s.out ? 0 : 1, s.out ? 9 : 6, dt); const q = s.q, fl = q.flicker ? (Math.sin(t * 31 + q.x) > -.7 ? 1 : .25) * (.8 + .2 * Math.sin(t * 13)) : 1 + .05 * Math.sin(t * 3 + q.x); s.l.intensity = (q.p || 30) * s.k * fl * smooth(27, 17, q.s ?? 0); if (s.out && s.k < .03) { s.q = null; s.l.intensity = 0; } }
    // RIG's helmet lamp only matters where it's dark.
    own.position.copy(v); own.intensity = damp(own.intensity, { crawl: 11, shaft: 12, maw: 13 }[F] || 5, 3, dt);
  });
}
// Fade the air, sun and sky from one stage's mood to the next.
function air(H) {
  // Hand the camera and the sky back as we found them.
  H.leave = () => { for (const q of H.movers) if (!q.g.parent) H.group.add(q.g); const V = H.view, S = V.sky; if (V.cam.hold?.knee) V.cam.hold = null; S.dome.visible = true; S.fill.intensity = .9; S.fill.color.set('#7fd6e4'); V.scene.background.set('#0c2630'); BEAT.value = 0; };
  const C = { near: new THREE.Color(), far: new THREE.Color(), glow: new THREE.Color(), key: new THREE.Color(), sky: new THREE.Color(), gnd: new THREE.Color(), rim: new THREE.Color(), keyP: 2, hemi: 1, fill: .5, fog: [27, 80, .9] }; let first = true;
  H.live.push((run, t, dt) => {
    const V = H.view, S = V.sky; if (!S) return;
    const set = run.flags.day ? 'day' : H.level.faces[run.path.face(run.p.x).i].set, A = AIR[set], k = first || dt === 0 && first ? 1 : 1 - Math.exp(-(run.flags.day ? .7 : 2.4) * dt); first = false;
    for (const c of ['near', 'far', 'glow', 'key', 'sky', 'gnd', 'rim']) C[c].lerp(A[c], k);
    for (const n of ['keyP', 'hemi', 'fill']) C[n] = lerp(C[n], A[n], k); for (let i = 0; i < 3; i++) C.fog[i] = lerp(C.fog[i], A.fog[i], k);
    U.fogNear.value.copy(C.near); U.fogFar.value.copy(C.far); U.fogGlow.value.copy(C.glow); U.rim.value.copy(C.rim); U.fogDepth.value.set(C.fog[0], C.fog[1], C.fog[2], 0); U.wet.value = set === 'shaft' ? .7 : .4;
    S.key.color.copy(C.key); MOODS.knee.keyP = C.keyP; S.hemi.color.copy(C.sky); S.hemi.groundColor.copy(C.gnd); S.hemi.intensity = C.hemi; S.fill.intensity = C.fill; S.fill.color.copy(C.rim);
    // The crawlway has two open ends: daylight at the torn one, the glow of the gearworks at the other.
    const lx = run.p.x - run.path.face(run.p.x).x0, open = set === 'tear' || set === 'day' || set === 'crawl' && lx < 24; S.dome.visible = open || loading(H, dt);   // on the loading screen too, so its shader is ready
    if (set === 'crawl') V.scene.background.copy(AIR.gears.far).multiplyScalar(.8); else V.scene.background.copy(C.near).lerp(C.far, ['gears', 'wheel', 'vista'].includes(set) ? .35 : set === 'shaft' ? .3 : 0);
    // Tight in the crawlway, wide where it opens, widest where there's something to look at.
    const H2 = V.cam.hold, x = run.p.x - run.path.face(run.p.x).x0; if (!H2 || H2.knee) V.cam.hold = { knee: true, view: { crawl: 14.5, gears: 19, wheel: 19.5, shaft: 18.5, vista: x > 8 && x < 33 ? 25 : 19 }[set] || 17, ...(set === 'vista' && x > 8 && x < 33 ? { y: run.p.y + 7, k: .6 } : {}) };
  });
}
// Everything that turns, hisses or drips.
function tend(H, run, t, dt, cam) {
  const V = H.view, p = run.p, b = run.titan, u = b.t / b.gait, step = b.step + (u < .16 ? smooth(0, .16, u) : 1) - 1; // clicks over just after a footfall
  for (const q of H.gears) if (q.notch) q.g.rotation.z = (q.a || 0) + q.dir * q.notch * step; else q.g.rotation.z = (q.a || 0) + q.v * t;
  BEAT.value = 1 + (run.jolt || 0) * 5;
  // Only this stage and its neighbours exist.
  // Shut inside the crawlway, not even both neighbours: whichever end is behind the flesh goes too.
  const f = run.path.face(p.x).i, lx = p.x - run.path.face(p.x).x0, key = loading(H, dt) ? -1 : f * 2 + (H.level.faces[f].set === 'crawl' && lx > 24 ? 1 : 0) + H.movers.length * 100;
  if (key !== H.on) {
    H.on = key; const crawl = H.level.faces[f].set === 'crawl', near = i => key < 0 || i === f || Math.abs(i - f) < 2 && !(crawl && (lx > 24 ? i < f : i > f));
    H.sets.forEach((l, i) => { for (const g of l) g.visible = near(i) && !(g.userData.flat && (cam.turn || cam.face !== i)); });
    H.perFace.forEach((l, i) => { for (const g of l) g.visible = near(i); });   // or decks two corners on hang in the sky without their wall
    // Pieces that move are updated one by one, so those of far-off faces leave the scene altogether.
    for (const q of H.movers) if (q.o.hp && (q.o.look === 'food' || q.o.crown)) q.g.traverse(o => { o.castShadow = false; });
    for (const q of H.movers) { const i = run.path.face((q.o.x0 + q.o.x1) / 2).i; if (key < 0 || Math.abs(i - f) < 2) { if (!q.g.parent) H.group.add(q.g); } else if (q.g.parent) q.g.removeFromParent(); }
  }
  if (!V.fx || dt <= 0) return;
  // Fires far below the gears, and dusty light coming down between them.
  const F = run.path.face(p.x), set = H.level.faces[F.i].set, D = V.draw;
  if (set === 'gears' || set === 'wheel') {
    const y0 = H.level.faces[F.i].y0; for (let i = 0; i < 4; i++) { const x = F.x0 + F.w * (i + .5) / 4; D.world(1, H.path.at(clamp(x, F.x0 + 3, F.x1 - 3), Math.max(y0 - 12, p.y - 20) + Math.sin(i * 2.4) * 4, -34 - i * 4, tmp), 26 + 3 * Math.sin(t * 1.7 + i * 2), [1, .36, .07], .2 + .05 * Math.sin(t * 5.3 + i)); }
    for (let i = 0; i < 4; i++) { const x = clamp(F.x0 + F.w * (i + .3) / 4, F.x0 + 6, F.x1 - 6), k = .05 + .025 * Math.sin(t * .5 + i * 2); D.streak(x - 5, p.y + 24, x + 3, p.y - 14, 1.6, 4.5, [1, .66, .36], k, -11 - i * 5); }
  } else if (set === 'vista') for (let i = 0; i < 3; i++) D.streak(F.x0 + 8 + i * 11, p.y + 34, F.x0 + 1 + i * 11, p.y - 18, 2, 7, [.6, 1, .95], .045 + .02 * Math.sin(t * .4 + i * 2), -24 - i * 8);
  for (const s of H.steam) if (Math.abs(s.x - p.x) < 24 && Math.abs(s.y - p.y) < 16) {
    s.n = (s.n ?? Math.random() * 3) - dt; const hiss = u < .12;
    if (s.n < 0 || hiss && Math.random() < .35) { if (s.n < 0) s.n = hiss ? .3 : 1.4 + Math.random() * 2.6; V.fx.smoke(s.x, s.y, hiss ? 2 : 1, [.34, .3, .27], .5, { d: s.d, vx: Math.cos(s.a) * 3.4, vy: Math.sin(s.a) * 3 + 1.2, w: .6, grow: 2.4, op: .15, life: 1.9 }); }
  }
}
when('hammerTell', (v, e, run, fx) => { const w = e.b.x1 - e.b.x0; for (let i = 0; i < 8; i++) fx.smoke(e.x + (Math.random() - .5) * w, e.y + .2, 1, [.4, .36, .3], .6, { vy: -2.4, w: .3, op: .45, life: .8 }); for (let i = 0; i < 3; i++) fx.flash(fx.at(e.x + (i - 1) * w * .36, e.y + .5, 1.8), 1.1, [3, .5, .15], .75, false); e.b.flash = .8; });
when('hammerSlam', (v, e, run, fx, cam, near) => { for (const s of [-1, 1]) { fx.smoke(e.x + s * e.w * .5, e.y, 9, [.36, .3, .25], 2.4, { vx: s * 7, w: .6, op: .5, life: .8 }); fx.burst(e.x + s * e.w * .4, e.y - .2, 9, [2.6, 1.3, .4], 13, { a: s > 0 ? .3 : 2.84, arc: .5, life: .4 }); } });

// ---------------------------------------------------------------- the coolant
function tide(H) {
  const uni = { ...airUniforms(), y: { value: 0 }, surge: { value: 0 }, rig: { value: new THREE.Vector3() } };
  const NOISE = `float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }`;
  const wave = `float swell(vec2 q){ return sin(q.x * .55 + uTime * 2.1) * .16 + sin(q.y * .8 - uTime * 2.9 + q.x * .3) * .13 + sin((q.x + q.y) * 1.7 - uTime * 4.3) * .06 + surge * .5 * sin(q.x * .9 - uTime * 7.); }`;
  const top = new THREE.ShaderMaterial({ uniforms: uni, transparent: true, side: THREE.DoubleSide,
    vertexShader: `uniform float surge, uTime; attribute vec2 loc; varying vec3 vWorld; varying vec2 vL; varying float vH; ${wave} void main(){ vL = loc; vec4 w = modelMatrix * vec4(position, 1.); vH = swell(w.xz); w.y += vH; vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: AIR_GLSL + NOISE + `varying vec2 vL; varying float vH; uniform float surge;
      void main(){ vec2 q = vWorld.xz; float a = ns(q * .9 + uTime * vec2(.5, -.3)), b = ns(q * 2.3 - uTime * vec2(.7, .4)), c = ns(q * 5.5 + uTime * vec2(-.5, .6));
        float vein = pow(1. - abs(a * 2. - 1.), 5.) + .6 * pow(1. - abs(b * 2. - 1.), 6.);
        float edge = min(min(vL.x, 1. - vL.x) * 26., (1. - vL.y) * 11.) + (b - .5) * 1.6; float foam = smoothstep(1.1, .1, edge) + smoothstep(.16, .5, vH) * c * (.5 + .6 * surge);
        vec3 col = mix(vec3(.002, .05, .055), vec3(.01, .30, .27), a * .55 + vH * .9 + .15); col += vec3(.08, .85, .7) * vein * .5; col = mix(col, vec3(.5, .92, .85), clamp(foam, 0., 1.) * (.3 + c * .45));   // dimmer than it could be: in the first room its crests flickered at the limit for sensitive eyes (strobe.mjs)
        gl_FragColor = vec4(air(col, vWorld, length(vWorld - cameraPosition)), .93); }` });
  const face = new THREE.ShaderMaterial({ uniforms: uni, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: `uniform float surge, uTime; attribute vec2 loc; varying vec3 vWorld; varying vec2 vL; varying float vD; ${wave} void main(){ vL = loc; vec4 w = modelMatrix * vec4(position, 1.); float s = swell(w.xz) * loc.y; vD = (1. - loc.y); w.y += s; vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: AIR_GLSL + NOISE + `varying vec2 vL; varying float vD; uniform float surge;
      void main(){ float dep = vD * 26.; vec2 q = vec2(vL.x * 30., -dep); float n = ns(q * vec2(.5, .22) + vec2(uTime * .3, -uTime * .8)), n2 = ns(q * vec2(1.6, .5) + vec2(-uTime * .5, -uTime * 1.7)), bub = smoothstep(.86, .97, ns(q * vec2(3.4, 3.4) + vec2(sin(uTime + dep) * .4, -uTime * 3.4)));
        float ray = pow(n, 2.4) * exp(-dep * .13); vec3 col = mix(vec3(.006, .17, .16), vec3(.001, .018, .026), smoothstep(0., 5., dep)); col += vec3(.02, .3, .26) * ray * 1.2 + vec3(.2, .8, .7) * bub * .5 * exp(-dep * .2);
        float lip = smoothstep(.34, .02, dep + (n2 - .5) * .5); col = mix(col, vec3(.82, 1.65, 1.55), lip * (.58 + .36 * n2)); float al = mix(.66, .97, smoothstep(0., 9., dep)); al = max(al, lip);
        gl_FragColor = vec4(air(col, vWorld, length(vWorld - cameraPosition)), al); }` });
  const sheets = [];
  H.path.faces.forEach((f, i) => {
    const set = H.level.faces[i].set; if (!['shaft', 'wheel', 'vista'].includes(set)) return;
    const S = stage(H, i), g = new THREE.Group(), mk = (nx, ny, at, mat) => { const P = [], Lc = [], I = [], a = new THREE.Vector3(); for (let r = 0; r <= ny; r++) for (let c = 0; c <= nx; c++) { const [x, y, d, u, v] = at(c / nx, r / ny); S.P.mitre(x, y, d, a); P.push(a.x, a.y, a.z); Lc.push(u, v); } for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) { const k = r * (nx + 1) + c; I.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('loc', new THREE.Float32BufferAttribute(Lc, 2)); geo.setIndex(I); const q = new THREE.Mesh(geo, mat); q.frustumCulled = false; return q; };
    const x0 = set === 'shaft' ? 2.2 : 1, x1 = set === 'shaft' ? 29.6 : f.w - 1, back = set === 'shaft' ? -11 : -40;
    const a = mk(56, 22, (u, v) => [lerp(x0, x1, u), 0, lerp(1.75, back, v ** 1.4), u, v], top), b = mk(56, 10, (u, v) => [lerp(x0, x1, u), -26 * (1 - v ** .6), 1.76, u, v ** .6], face); b.renderOrder = 12; a.renderOrder = 11; g.add(a, b); g.visible = false; H.group.add(g); sheets.push({ g, i, x0: f.x0, w: f.w, set });
  });
  const L = [0, 1].map(() => { const l = new THREE.PointLight('#38ffe0', 0, 24, 1.25); H.group.add(l); return l; });
  H.deep = L; // the boss borrows these: adding lights mid-level would stall
  H.live.push((run, t, dt) => {
    const q = run.tide, V = H.view, p = run.p, at = run.path.face(p.x).i, near = q ? p.y - q.y : 99;
    // The next room's flood lies far below its own floor for a long time: from here that was a loose sheet on the outside of the wall.
    for (const s of sheets) { s.g.visible = !!q && Math.abs(s.i - at) <= 1 && near < 34 && (s.i <= at || q.y > H.level.faces[s.i].y0 - 6); if (q) s.g.position.y = q.y; }
    uni.surge.value = damp(uni.surge.value, q ? q.surge || 0 : 0, 6, dt);
    // They come up slowly: with the first heave they shot up ten metres and lit everything on the way (strobe.mjs).
    L.forEach((l, i) => { if (q) l.color.set('#38ffe0'); l.intensity = q ? damp(l.intensity, 90 * smooth(24, 2, near) * (1 + .15 * Math.sin(t * 5 + i * 2)), 1.5, dt) : 0; if (q) H.path.at(p.x + (i ? 6 : -6), q.y + 1.6, -1.2, l.position); });
    if (!q || near > 22) return; const D = V.draw, x0 = run.path.face(p.x).x0, w = H.level.faces[at].set === 'shaft' ? [3.6, 28.3] : [1, 31];
    told(run, D, q, x0, w, t, dt); if (dt <= 0) return;
    if (q.spare > 0 && p.st !== 'down' && Math.random() < .22) V.fx.smoke(p.x + (Math.random() - .5) * .6, p.y + 1.2 + Math.random() * .6, 1, [.86, .95, .84], .6, { vy: 2.2, w: .25, op: .3, life: .6, d: -.5 });   // still steaming: as long as that, it only throws him
    for (let i = 0; i < 5; i++) { const x = x0 + 5 + i * 5.4, k = (.045 + .025 * Math.sin(t * .8 + i * 2.1)); D.streak(x + Math.sin(t * .3 + i) * 1.5, q.y + 11, x, q.y, .5, 3.4, AQUA, k, -4.5); }
    if (Math.random() < .35 + (q.surge || 0)) { const x = x0 + (Math.random() < .4 ? (Math.random() < .5 ? 3.8 : 28) : 4 + Math.random() * 24); V.fx.smoke(x, q.y + .2, 1, [.5, .85, .8], 1.4, { vy: 2.4 + Math.random() * 3, w: .4, op: .32, life: .9, d: Math.random() * 2 - 1.5 }); }
    if (Math.random() < .5) V.fx.ember(V.fx.at(x0 + 4 + Math.random() * 24, q.y + .1, Math.random() * 2 - 2), V.fx.dir(x0, Math.random() - .5, 2.5 + Math.random() * 5), [.4, 2.2, 1.8], 1, .06);
  });
}
// Where the next heave ends: a line of heat along the back wall and up to the pipes. It comes up faint and burns brighter
// until the flood gets there. Below it a paler one stays: that's how high it has been.
const HOT = [1.25, .34, .03], STAIN = [.1, .3, .2]; let lit = 0, lineAt = 0;
function told(run, D, q, x0, [a, b], t, dt) {
  const on = q.line !== null && q.line !== undefined && q.line - q.y > .12; if (on) { if (Math.abs(lineAt - q.line) > .05) lit = 0; lineAt = q.line; } lit = damp(lit, on ? 1 : 0, on ? 6 : 14, dt);
  if (lit > .02) {
    const k = lit * (.45 + .55 * clamp(q.t / 1.55, 0, 1)), n = 15, s = (b - a) / n;
    for (let i = 0; i < n; i++) { const x = x0 + a + i * s; D.beam(x + .24 * s, lineAt, x + .76 * s, lineAt, .1, HOT, k, -2.7, 1); if (i % 3 === 1) for (const g of [-1, 1]) D.beam(x + .5 * s + g * .34, lineAt + .3, x + .5 * s, lineAt + .62, .07, HOT, k * .9, -2.7, 1); }   // dashes, never an edge: an edge is something to stand on
    for (const x of [x0 + a, x0 + b]) { D.glow(x, lineAt, 1.2, HOT, k * .45, -.9); D.beam(x - .4, lineAt, x + .4, lineAt, .12, HOT, k, -.8, 1); }
  }
  if (q.high - q.y > 1) for (let i = 0; i < 12; i++) { const x = x0 + a + (b - a) * (i + .5) / 12, y = q.high - .14 * Math.sin(i * 2.7), l = 1.05 + .3 * Math.sin(i * 4.1); D.beam(x - l, y, x + l, y, .08, STAIN, .4, -2.9, 1); if (i % 2) D.beam(x, y, x, y - .5 - .4 * Math.sin(i * 1.7) ** 2, .05, STAIN, .3, -2.9, 1); }
}
// It heaves: foam along both walls, and it's already on its way.
when('heave', (v, e, run, fx, cam) => { const x0 = run.path.face(e.x).x0; if (e.to - e.y > .7) cam.shake(.12); for (let i = 0; i < 10; i++) fx.smoke(x0 + 4 + Math.random() * 24, e.y + .1, 1, [.6, .95, .9], 1.5, { vy: 3 + (e.to - e.y) * .8 + Math.random() * 2, w: .5, op: .34, life: .8, d: -1 - Math.random() }); });
// What it does to somebody who's in it. The crab at the beginning is there to show it.
when('scald', (v, e, run, fx, cam, near) => {
  fx.burst(e.x, e.y + .2, 26, [1.5, 2.8, 1.7], 10, { a: 1.57, arc: 1.2, life: .6, g: 16 }); fx.ring(fx.at(e.x, e.y + .15, .2), .4, 2.6, [.7, 2.1, 1.5], .4, .7);
  for (let i = 0; i < 16; i++) fx.smoke(e.x + (Math.random() - .5) * 1.8, e.y + .2, 1, [.86, .95, .82], 1.5, { vy: 2.5 + Math.random() * 5, w: .5, op: .55, life: .9 + Math.random() * .8 }); fx.chunks(e.x, e.y + .3, 9, 7, .16);
});
when('surge', (v, e, run, fx, cam) => { const x0 = run.path.face(run.p.x).x0; cam.shake(.25); for (let i = 0; i < 16; i++) { const x = x0 + 3 + Math.random() * 26; fx.smoke(x, e.y, 1, [.6, .95, .9], 2, { vy: 5 + Math.random() * 4, w: .6, op: .45, life: 1 }); } });
when('ebb', (v, e, run, fx, cam) => { // it throws you, then drains away
  const x0 = run.path.face(e.x).x0; cam.shake(.4);
  for (let i = 0; i < 14; i++) { const a = (i - 6.5) / 6.5; fx.smoke(e.x + a * 1.6, e.y + .2, 1, [.6, .98, .92], 1.6, { vx: a * 5, vy: 11 - Math.abs(a) * 5, w: .5, op: .5, life: .7 }); }
  fx.burst(e.x, e.y + .3, 22, [.7, 2.6, 2.2], 15, { a: 1.57, arc: .8, life: .7 });
  for (let i = 0; i < 12; i++) fx.smoke(x0 + 3 + Math.random() * 26, e.y - Math.random() * 2, 1, [.5, .85, .8], 2.2, { vy: -5 - Math.random() * 4, w: .5, op: .35, life: 1.1 });
});
when('flood', (v, e, run, fx, cam) => { cam.shake(.9); cam.kick = 1; });

// ---------------------------------------------------------------- props
PROPS.lamp = (H, m, q) => { // a caged work lamp hung from whatever is above it
  const c = HUES[q.hue] || WARM, d = q.d ?? -.6; m.at(q.x, q.y, d);
  m.tube('plate_dark', [[0, .1, 0], [0, -.35, 0]], .05, 5); m.lathe('bronze', [[.1, -.32], [.36, -.42], [.4, -.56], [.3, -.6]], 12, { axis: 'y', tint: 1.3 }); m.lathe('glow', [[0, -.98], [.16, -.9], [.21, -.72], [.18, -.56]], 10, { axis: 'y', hue: c.map(v => v * 2.6) });   // a lamp must never look like a shot
  for (let i = 0; i < 6; i++) { const a = i * 1.047; m.tube('plate_dark', [[Math.cos(a) * .32, -.58, Math.sin(a) * .32], [Math.cos(a) * .3, -.9, Math.sin(a) * .3], [0, -1.08, 0]], .02, 4); } m.at();
  // The crawlway's end room is so low that whatever fights in it stands right under the lamps.
  const f = H.path.face(q.x), low = H.level.faces[f.i].set === 'crawl' && q.y < 14 && q.x - f.x0 > 30;
  H.lamps.push({ x: q.x, y: q.y - .95, d: d + (low ? 1.7 : .7), c, p: (q.p || 46) * (low ? .26 : .5), r: q.r || 13, flicker: q.flicker || q.hue === 'red' });
  H.live.push((run, t) => { if (Math.abs(run.p.y - q.y) > 18 || Math.abs(run.p.x - q.x) > 24) return; const k = q.flicker || q.hue === 'red' ? (Math.sin(t * 31 + q.x) > -.7 ? 1 : .3) : 1; H.view.draw.glow(q.x, q.y - .75, 1.5, c, .16 * k, d + .1); });
};
PROPS.chain = (H, m, q) => { chain(m, q.x, q.y, q.d ?? -1.5, q.l || 10, q.s || .7); };
