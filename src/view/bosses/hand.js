import { THREE, hook } from '../shared.js';
import { BOSS_VIEWS } from './all.js';
import { PROPS } from '../props.js';
import { when } from '../events.js';
import { mesher } from '../foes/parts.js';
import { WARM, ACID, RED } from '../mesher.js';
import { FINGERS } from '../../sim/bosses/hand.js';
import { clamp, lerp, damp, smooth, Rng } from '../../core/math.js';
import { GLOW, STAR } from '../draw.js';

// THE HAND, drawn. The sim owns every joint; this hangs painted armor on them.
// Local axes for every piece: x along the bone, y out of the back of the hand,
// z toward the little finger.
const DUST = [.15, .115, .09], AMBER = [2.6, 1.1, .18], HOT = [3, 1.2, .3];
const R = (a, b) => a + (b - a) * Math.random(), PI = Math.PI;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();

// ---- armor building blocks ------------------------------------------------

// Eight-sided section: y from -lo to hi, half width w, corners cut by c.
const oct = (lo, hi, w, c) => [[-lo + c, -w], [hi - c, -w], [hi, -w + c], [hi, w - c], [hi - c, w], [-lo + c, w], [-lo, w - c], [-lo, -w + c]];
// Skin a run of sections along x: st = [[x, ring, dy = 0], ...]. Flat facets, bright cut corners.
function loft(m, k, st, o = {}) {
  const t0 = o.tint ?? 1, n = st[0][1].length, at = (s, i) => [s[0], s[1][i % n][0] + (s[2] || 0), s[1][i % n][1]];
  for (let s = 0; s < st.length - 1; s++) {
    const a = st[s], b = st[s + 1], lip = Math.abs(b[0] - a[0]) < (o.lip ?? .3);
    for (let i = 0; i < n; i++) m.poly(o.under && (i === 6 || i === 5 || i === 7) ? o.under : k, [at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)], { ...o, tint: t0 * (lip ? 1.5 : i % 2 ? 1.4 : 1) * (i === 6 ? .55 : 1) });
  }
  if (!o.open) { m.poly(o.cap || k, st[0][1].map((_, i) => at(st[0], i)).reverse(), { ...o, tint: t0 * .6 }); m.poly(o.cap || k, st.at(-1)[1].map((_, i) => at(st.at(-1), i)), { ...o, tint: t0 * .8 }); }
  return m;
}
// One armored sleeve from x0 to x1. A and B are [lo, hi, w, c] at each end.
function sleeve(m, k, x0, x1, A, B = A, o = {}) {
  const b = o.b ?? .16, inset = q => oct(q[0] - b, q[1] - b, q[2] - b, Math.max(.05, q[3] - b * .5)), mid = o.bulge ? [[(x0 + x1) / 2, oct(...A.map((q, i) => (q + B[i]) / 2 + (i < 3 ? o.bulge : 0)))]] : [];
  return loft(m, k, [[x0, inset(A)], [x0 + b, oct(...A)], ...mid, [x1 - b, oct(...B)], [x1, inset(B)]], o);
}
// A curved shield around the z axis, from angle a0 to a1.
function shield(m, k, r, w, a0, a1, th = .3, o = {}) {
  const N = o.n || 6, b = .14, P = (a, q, z) => [Math.cos(a) * q, Math.sin(a) * q, z];
  for (let i = 0; i < N; i++) {
    const a = lerp(a0, a1, i / N), c = lerp(a0, a1, (i + 1) / N), t = { ...o };
    m.poly(k, [P(c, r, -w + b), P(a, r, -w + b), P(a, r, w - b), P(c, r, w - b)].reverse(), t);
    m.poly(k, [P(a, r, w - b), P(c, r, w - b), P(c, r - b, w), P(a, r - b, w)].reverse(), { ...t, tint: 1.5 });
    m.poly(k, [P(a, r, -w + b), P(c, r, -w + b), P(c, r - b, -w), P(a, r - b, -w)], { ...t, tint: 1.5 });
    m.poly('plate_dark', [P(a, r - b, w), P(c, r - b, w), P(c, r - th, w), P(a, r - th, w)].reverse(), t);
    m.poly('plate_dark', [P(a, r - b, -w), P(c, r - b, -w), P(c, r - th, -w), P(a, r - th, -w)], t);
  }
  for (const [a, s] of [[a0, 1], [a1, -1]]) { const q = [P(a, r - th, -w), P(a, r, -w + b), P(a, r, w - b), P(a, r - th, w)]; m.poly(k, s > 0 ? q.reverse() : q, { ...o, tint: 1.3 }); }
  return m;
}
const drum = (m, k, r, w, o = {}) => m.lathe(k, [[r * .82, -w], [r, -w + r * .12], [r, w - r * .12], [r * .82, w]], o.seg || 18, o);
// The three-bladed wheel on both ends of a knuckle.
function wheels(m, x, y, z, r, o = {}) { for (const s of [1, -1]) { m.at(x, y, s * z, o.rz || 0, 1, s > 0 ? 0 : PI); m.hub(o.k || 'plate', r, { depth: o.depth }); } return m.at(0, 0, 0); }
// Little lit windows along a side. They say how big this is.
function windows(m, x0, x1, y, z, r, s = 1, p = 3) { m.at(0, 0, 0, 0, 1, s > 0 ? 0 : PI); for (let x = x0; x < x1; x += .36) if (r.chance(.72)) m.lamp(s > 0 ? x : -x, y, z, .16, .24, WARM, r.range(.5, 1) * p); m.at(0, 0, 0); }
function sidePlate(m, k, pts, z, th = .14, o = {}) { for (const s of [1, -1]) { m.at(0, 0, 0, 0, 1, s > 0 ? 0 : PI); m.plate(k, s > 0 ? pts : pts.map(p => [-p[0], p[1]]).reverse(), z - .1, z + th, .07, o); } m.at(0, 0, 0); }
function hoses(m, pts, r, k = 'plate_dark', o = {}) { m.tube(k, pts, r, 7, o); }

// Horn: claws, spurs and thorns, the same old ivory as the tusks round its mouth. From p along d, L long and w wide
// at the root, bowed toward u; thin: how flat it is across.
const ROOTED = [.5, .33, .2], OLD = [1.16, 1.05, .86], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a); return a.map(q => q / l); };
function horn(m, p, d, u, L, w, o = {}) {
  d = unit(d); const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; u = unit(u.map((q, i) => q - d[i] * k)); const v = cr(d, u), S = o.rows || 12, N = o.sides || 14, n = o.n || 0, bow = o.bow ?? L * .14, thin = o.thin ?? .8;
  const at = (t, a) => { const g = Math.sin(PI * Math.max(0, t) ** .8) * bow, q = w / 2 * lerp(.86, 1, smooth(0, .2, t)) * Math.max(0, 1 - t ** 2.1) ** .85 * (1 + .04 * Math.cos(a * 5 + n) * (1 - t)), c = Math.cos(a) * q * (Math.cos(a) < 0 ? 1.12 : 1), z = Math.sin(a) * q * thin; return [0, 1, 2].map(i => p[i] + d[i] * L * t + u[i] * (g + c) + v[i] * z); };
  const from = m.bucket('enamel').c.length, pong = q => { const e = ((q % 2) + 2) % 2; return e < 1 ? e : 2 - e; };
  m.grid('enamel', Array.from({ length: S + 1 }, (_, i) => Array.from({ length: N + 1 }, (_, j) => at(i / S, j / N * PI * 2))), { wrap: true, uv: (i, j) => [j / N * 1.6 + n * .31, .2 + .7 * pong(i / S * L / 7 + n * .37)] });
  // Brown where it grows out of the iron, old ivory further on.
  const c = m.bucket('enamel').c; for (let i = from, q = 0; i < c.length; i += 3, q++) { const e = smooth(0, .42, Math.floor(q / (N + 1)) / S) * (o.tint ?? 1); for (let j = 0; j < 3; j++) c[i + j] *= lerp(ROOTED[j], OLD[j], e); }
  return m;
}
// One plate of a lobster's tail: bent over the back of the bone, wider toward the next one, coming to a point there.
function lame(m, k, x0, x1, w, h, o = {}) {
  const N = 14, A = 1.95, tip = o.tip ?? .5, R = (a, e) => { const c = Math.cos(a), q = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** .8 * (h + e), Math.sign(q) * Math.abs(q) ** .8 * (w + e)]; };
  const row = (f, e) => Array.from({ length: N + 1 }, (_, j) => { const a = lerp(-A, A, j / N), [y, z] = R(a, e), n = Math.cos(a), jag = .1 * Math.sin(a * 9 + x0); return [f < 1 ? lerp(x0, x1, f) : x1 + tip * Math.max(0, n) ** 1.5 + jag, y, z]; });
  const rows = [row(0, -.12), row(.12, .02), row(.7, .1), row(1, .24), row(1.001, .08), row(.8, -.1)];
  return m.grid(k, rows, { flip: true, tint: 1, shade: (i, j) => [.5, .95, 1.12, 1.75, .6, .3][i] * (1 - .35 * Math.abs(j / N * 2 - 1) ** 3) * (o.tint ?? 1) });
}

// The Face borrows these three.
export function phalanx(i, seg, r) {
  const f = FINGERS[i], L = f.len[seg], w = f.w / 2 * [1, .94, .84][seg], m = mesher(1.1), J = w * 1.02;
  if (seg < 2) {
    sleeve(m, 'plate_dark', J * .5, L - J * .5, [w * .92, w * .7, w * .78, .3], [w * .86, w * .62, w * .74, .3], { tint: 1.35 });
    // Overlapping cuffs, each one lapping the one in front.
    const c = L * .56;
    sleeve(m, r.chance(.4) ? 'painted' : 'plate', c - .5, L - J * .8, [w * .52, w * 1.0, w * .98, .42], [w * .42, w * .84, w * .9, .36], { bulge: .05, tint: 1.12 });
    sleeve(m, 'plate', J * .8, c, [w * .74, w * 1.12, w * 1.06, .5], [w * .7, w * 1.18, w * 1.1, .5], { bulge: .1, tint: 1.12 });
    // Its back is a lobster's: plates lapping toward the claw.
    { const a = J * .9, b = L - J * .95, n = seg ? 2 : 3; for (let q = n - 1; q >= 0; q--) lame(m, (q + i) % 2 ? 'plate' : 'painted', lerp(a, b, q / n), lerp(a, b, (q + .86) / n), w * lerp(1.14, 1, q / n), w * lerp(1.2, 1.04, q / n), { tip: .55, tint: 1.08 }); }
    // Flanks: a bolted scale on each cuff, a row of lit windows, hoses slung under.
    sidePlate(m, 'painted', [[J * 1.15, -w * .42], [c - .6, -w * .46], [c - .3, 0], [c - .7, w * .56], [J * 1.3, w * .5], [J * 1.05, w * .1]], w * 1.12, .14, { tint: 1.1 });
    sidePlate(m, 'plate', [[c + .5, -w * .28], [L - J * 1.15, -w * .24], [L - J * 1.05, w * .3], [L - J * 1.4, w * .52], [c + .5, w * .56]], w * .98, .13, { tint: .95 });
    for (const s of [1, -1]) { m.at(0, 0, 0, 0, 1, s > 0 ? 0 : PI); m.bolt(s * (J * 1.15 + .35), w * .3, w * 1.26, .12); m.bolt(s * (c - .8), -w * .2, w * 1.26, .12); m.at(0, 0, 0); windows(m, J * 1.6, c - .9, -w * .06, w * 1.28, r, s, 3); windows(m, c + .8, L - J * 1.5, w * .1, w * 1.13, r, s, 3); for (const q of [.86, 1.06]) hoses(m, [[J * .6, -w * q, s * w * .4], [L * .3, -w * (q + .16), s * w * .5], [L * .7, -w * (q + .12), s * w * .46], [L - J * .5, -w * q * .9, s * w * .35]], .12 + (q > 1 ? .06 : 0), q > 1 ? 'bronze' : 'plate_dark', { tint: 1.4 }); }
    for (let x = J * 1.4; x < L - J; x += .8) m.box('plate_dark', x - .12, -w * 1.12, -w * .5, x + .12, -w * .8, w * .5, .05, { tint: 1.3 });
    // Far knuckle: the axle the next bone turns on.
    m.at(L, 0, 0); drum(m, 'plate_dark', w * .92, w * .98, { tint: 1.6 }); drum(m, 'bronze', w * .5, w * 1.12, { tint: 1.3 }); m.at(0, 0, 0);
    if (seg === 1) { wheels(m, L, 0, w * 1.02, w * .82, { k: 'bronze', depth: .16 }); m.at(L, 0, 0); shield(m, 'plate', w * 1.2, w * .72, PI * .16, PI * .8, .26); m.at(0, 0, 0); }
  } else {
    // The claw is all there is after the last joint: a short cuff, a bronze shoe, and a sickle of ivory. Its point is where the bone ends.
    sleeve(m, 'plate_dark', w * .3, L * .3, [w * .8, w * .7, w * .8, .3], [w * .72, w * .72, w * .78, .3], { tint: 1.4 });
    lame(m, i % 2 ? 'painted' : 'plate', w * .5, L * .3, w * 1.02, w * 1.04, { tip: .7, tint: 1.1 });
    sleeve(m, 'bronze', L * .24, L * .34, [w * .8, w * .86, w * .84, .3], [w * .76, w * .8, w * .8, .3], { tint: 1.3 });
    horn(m, [L * .16, -.04, 0], [1, 0, 0], [0, 1, 0], L * .86, w * 1.66, { bow: w * .44, thin: .74, n: i, rows: 18, sides: 18 });
  }
  return m;
}
// What hangs under the edge you can walk on, along both sides of the palm: a dark recess with ribs and pipes in it, four plates
// lapping over that, none as long as the next, and in front the wheel the outer finger turns on. z(x): how far out the edge is.
function flank(m, s, z, f, r) {
  const q = s > 0 ? 0 : PI, Z = x => Math.abs(z(x)), end = f.fwd - 1.35, k = (end - .1) / 10; m.at(0, 0, 0, 0, 1, q);
  const box = (c, x0, y0, d0, x1, y1, d1, b, o) => m.box(c, s > 0 ? x0 : -x1, y0, d0, s > 0 ? x1 : -x0, y1, d1, b, o), pipe = (c, pts, w, o) => m.tube(c, pts.map(p => [s * p[0], p[1], p[2]]), w, 7, o);
  for (let i = 0; i < 3; i++) { const a = lerp(.3, end + .4, i / 3), b = lerp(.3, end + .4, (i + 1) / 3), d = Z((a + b) / 2); box('plate_dark', a, -1.6, d - 1.3, b, .76, d - .62, .05, { tint: .75 }); }
  for (let x = 1; x < end; x += 1.18) box('plate_dark', x - .1, -1.5 - .3 * r.next(), Z(x) - .7, x + .1, .76, Z(x) - .2, .05, { tint: 1.5 });
  pipe('bronze', [[.2, .1, Z(0) - 1.2], [.9, -.45, Z(1) - .3], [end * .5, -.55, Z(6) - .28], [end - .3, -.45, Z(end) - .3], [end + .6, -.9, Z(end) - .9]], .16, { tint: 1.5 });
  pipe('plate_dark', [[.1, -.8, Z(0) - 1.3], [1.1, -1.12, Z(1) - .34], [end * .45, -1.22, Z(5) - .3], [end - .5, -1.05, Z(end) - .34], [end + .5, -1.5, Z(end) - 1]], .23, { tint: 1.6 });
  [[0, 3.9, 2.15, 1.5, 'plate'], [3.5, 5.3, .7, 1.05, 'painted'], [4.9, 8.4, 1.35, 2.1, 'plate'], [8, 10, 1.3, .6, 'painted']].forEach(([a, b, u, v, c], i) => {
    a = .1 + a * k; b = .1 + b * k; const d = Z((a + b) / 2) - i % 2 * .13, pts = [[a + .3, -u], [b - .4, -v], [b, -v + .5], [b - .05, .5], [b - .35, .84], [a + .25, .84], [a, .45], [a, -u + .45]];
    m.plate(c, s > 0 ? pts : pts.map(p => [-p[0], p[1]]).reverse(), d - .16, d + .1, .08, { tint: r.range(.95, 1.15) }); for (const [x, y] of [[a + .3, .5], [b - .4, .45], [a + .4, -u + .5]]) m.bolt(s * x, y, d + .12, .11);
  });
  m.at(0, 0, 0); windows(m, .8 * k, 2 * k, -.35, Z(1.4) + .12, r, s, 3);
  m.at(f.fwd, -.02, s * (Z(f.fwd) - .35)); drum(m, 'plate_dark', 1.26, .42, { tint: 1.5, seg: 22 }); m.at(f.fwd, -.02, s * (Z(f.fwd) + .06), 0, 1, q); m.hub('bronze', 1.12, { depth: .16 }); m.at(0, 0, 0);
}
// walk: false where nobody can stand on it, up on the Face. No white edge there, thorns instead.
export function palm(r, signs = true, walk = true) {
  const m = mesher(1.05);
  // Frame, then the hollow of the hand: pads, ribs, a drain that glows.
  sleeve(m, 'plate_dark', -.6, 12.2, [2, 1.4, 5.7, 1.1], [1.8, 1.3, 7, 1], { tint: 1.3, b: .3 });
  for (let i = 0; i < 5; i++) { m.at(2 + i * 2, -2, 0); m.box('guts', -.8, -.5, -5 - i * .2, .8, .15, 5 + i * .2, .15, { tint: 1.4 }); m.at(0, 0, 0); }
  m.at(6, -2.4, 0, 0, 1, 0, PI / 2); m.hub('bronze', 2.4); m.at(0, 0, 0);
  for (const f of FINGERS.slice(0, 4)) { m.at(f.fwd - 2.6, -2, f.side); sleeve(m, 'plate', -1.3, 1.6, [.7, .3, f.w * .46, .4], [.5, .3, f.w * .44, .4], { tint: .9 }); m.at(0, 0, 0); }
  // Back of the hand: three laps of plate, narrow at the wrist.
  sleeve(m, 'plate', .2, 4.4, [.2, 2.3, 5.2, 1.3], [.2, 2.7, 5.9, 1.5], { b: .24, bulge: .1 });
  sleeve(m, 'painted', 3.7, 7.6, [.1, 2.45, 5.8, 1.3], [.1, 2.6, 6.6, 1.4], { b: .24, bulge: .1 });
  m.at(2.2, 2.85, 0, 0, 1, 0, -PI / 2); m.hub('plate', 1.7); m.at(0, 0, 0);
  for (const f of FINGERS.slice(0, 4)) {
    const h = f.w * .5; m.at(0, 0, f.side);
    sleeve(m, f.i === 2 ? 'painted' : 'plate', 6.6, f.fwd - .7, [.4, 1.95, h * .98, .5], [.4, 1.75, h * .94, .5], { b: .2, bulge: .12, tint: r.range(.9, 1.1) });
    // Tendon in its channel, anchored behind the knuckle.
    m.box('plate_dark', 4.6, 1.9, -.34, f.fwd - 1.4, 2.5, .34, .1, { tint: 1.5 }); for (const s of [-.17, .17]) m.tube('bronze', [[1.4, 2.75, s * 3], [4.4, 2.78, s], [f.fwd - 1.6, 2.42, s], [f.fwd - .4, 1.7, s]], .13, 7, { tint: 1.7 });
    for (const x of [5.6, 7.6, 9.4]) m.box('plate_dark', x - .22, 1.9, -.5, x + .22, 2.95, .5, .08, { tint: 1.8 });
    m.at(f.fwd, 0, f.side); drum(m, 'plate_dark', h * 1.06, h * 1.0, { tint: 1.5 }); m.at(0, 0, 0); wheels(m, f.fwd, 0, f.side + h * 1.02, h * .9, { depth: .14, k: 'bronze' }); 
    m.at(f.fwd, 0, f.side); shield(m, 'plate', h * 1.34, h * .8, PI * .24, PI * .92, .3); m.at(0, 0, 0);
    windows(m, 0, 0, 0, 0, r);
  }
  // wheels() only faces the outer sides; the row hides the rest. Thumb root:
  m.at(2.6, -1.7, -5.4, 0, 1, .5); sleeve(m, 'plate', -2, 3.4, [1.5, 1.9, 1.9, .7], [1.3, 1.6, 1.8, .7], { b: .2, bulge: .12 }); m.at(0, 0, 0);
  // Catwalk along the thumb-side edge, and the lamps of whoever maintains this.
  for (const s of [-1, 1]) {
    const z = q => s * (s < 0 ? lerp(7.4, 6.9, (q - 1) / 11.6) : lerp(6.6, 7.3, (q - 1) / 11.6));
    for (let x = .4; x < 12; x += 1.95) {
      const a = [x, z(x)], b = [x + 1.95, z(x + 1.95)], top = [[a[0], .74, a[1]], [a[0], 1.3, a[1]], [b[0], 1.3, b[1]], [b[0], .74, b[1]]], lip = [[a[0], 1.3, a[1]], [a[0], 1.36, a[1] - s * .55], [b[0], 1.36, b[1] - s * .55], [b[0], 1.3, b[1]]], bot = [[a[0], .74, a[1] - s * .7], [a[0], .74, a[1]], [b[0], .74, b[1]], [b[0], .74, b[1] - s * .7]];
      m.poly(walk ? 'deck' : 'plate_dark', s < 0 ? top : top.slice().reverse(), { tint: walk ? 1.2 : .9 }); if (!walk) horn(m, [x + .9, -.1, z(x + .9) - s * .2], [-.35, .1, s], [1, .1, 0], 1.5, 1.05, { bow: .2, n: Math.round(x), rows: 7, sides: 8 });
      m.poly(walk ? 'trim' : 'plate_dark', s < 0 ? lip : lip.slice().reverse(), { uv: s < 0 ? [[x / 4, 1], [x / 4, .05], [x / 4 + .49, .05], [x / 4 + .49, 1]] : [[x / 4 + .49, 1], [x / 4 + .49, .05], [x / 4, .05], [x / 4, 1]], tint: walk ? 1.5 : .8 }); m.poly('plate_dark', s < 0 ? bot : bot.slice().reverse());
    }
    flank(m, s, z, FINGERS[s < 0 ? 0 : 3], new Rng(8 + s));   // dice of its own, or everything built after it would change
    // Arrows to the valve, long worn: only paint. The lamps in them are ways() below.
    if (s < 0 && signs) for (const q of WAY) { m.at(...q, 0, 1.7, 0, -PI / 2); for (const c of CHEVRON) m.poly('plate_dark', c.map(p => [...p, .02]), { hue: [1.5, 1.25, .85], tint: .8 }); m.at(0, 0, 0); }
    for (let i = 0; i < 26; i++) if (r.chance(.7)) { m.at(.9 + i * .43, 1.38, z(.9 + i * .43) - s * .95, 0, 1, 0, -PI / 2); m.lamp(0, 0, .02, .16, .22, WARM, r.range(1.5, 3.5)); m.at(0, 0, 0); }
  }
  return m;
}
// From the knuckles back to the wrist, in the order they light up.
const WAY = [[10.4, 2.08, -6.1], [8.3, 2.14, -6.1], [5.6, 2.78, -4.1], [1.6, 2.5, -3.5]], CHEVRON = [[[-.3, 0], [-.1, 0], [.3, .3], [.1, .3]], [[-.3, 0], [.1, -.3], [.3, -.3], [-.1, 0]]];
const WRIST = 2.5;
export function forearm(r, walk = true) {
  const m = mesher(1), N = 8, W = x => lerp(5.7, 8.6, clamp(x / 44, 0, 1)), H = x => lerp(3.1, 6.4, clamp(x / 44, 0, 1));
  sleeve(m, 'plate_dark', 1.6, 47, [2.4, 2.4, 4.9, 1.4], [5, 5, 7.4, 2.4], { tint: 1.2 });
  m.at(0, 0, 0); drum(m, 'bronze', 2.2, 4.6, { seg: 22, tint: 1.2 }); drum(m, 'plate_dark', 1.7, 5.3, { seg: 18, tint: 1.6 }); wheels(m, 0, 0, 5, 1.62, { k: 'bronze', depth: .3 });   // you look into its ends when the hands are cupped
  sleeve(m, 'bronze', WRIST - .4, WRIST + 1, [3, 3, 5.6, 1.7], [3.2, 3.2, 5.8, 1.8], { tint: 1.1 });
  for (let i = 0; i < N; i++) {
    const x0 = WRIST + .7 + i * 5.5, x1 = x0 + 6.1, a = [H(x0), H(x0), W(x0), H(x0) * .62], b = [H(x1) + .35, H(x1) + .35, W(x1) + .3, H(x1) * .62], k = i % 3 === 1 ? 'painted' : 'plate';
    sleeve(m, k, x0, x1, a, b, { b: .3, bulge: .12, under: 'plate_dark', tint: r.range(.86, 1.08) });
    sleeve(m, 'plate_dark', x1 - .75, x1 + .5, b.map((q, j) => j < 3 ? q - .5 : q), b.map((q, j) => j < 3 ? q - .5 : q), { tint: 1.5 });
    // On its back: a keel plate, a hub, slits of light, a mast.
    const y = H((x0 + x1) / 2) + .28, w = W(x0);
    m.at((x0 + x1) / 2 - .2, y, 0, 0, 1, 0, -PI / 2);
    m.plate(i % 2 ? 'plate' : 'painted', [[-2.2, -1.5], [1.8, -1.9], [2.5, -1], [2.5, 1], [1.8, 1.9], [-2.2, 1.5], [-2.6, .8], [-2.6, -.8]], -.4, .34, .14, { side: 'plate_dark' });
    if (i % 2 === 0) { m.at((x0 + x1) / 2 - .2, y + .3, 0, 0, 1, 0, -PI / 2); m.hub('bronze', 1.15); } else for (const q of [-1, 1]) m.bolt(q * 1.6, 0, .34, .16);
    for (const s of [-1, 1]) { m.at((x0 + x1) / 2, y - .1, s * (w - H(x0) * .62 - 1), 0, 1, 0, -PI / 2); for (let q = 0; q < 9; q++) if (r.chance(.6)) m.lamp((q - 4) * .42, 0, .03, .18, .3, WARM, r.range(1.4, 3.6)); }
    // Its underside: a sunk machine channel, pipes, red lamps. You see it when it rolls.
    m.at((x0 + x1) / 2 - .1, -y - .02, 0, 0, 1, 0, PI / 2);
    m.plate('painted', [[-2.3, -2.6], [1.9, -2.6], [2.4, -2], [2.4, 2], [1.9, 2.6], [-2.3, 2.6], [-2.6, 2.2], [-2.6, -2.2]], -.3, .3, .14, { tint: .85, side: 'plate_dark' });
    m.box('guts', -1.9, -1.9, .1, 1.7, 1.9, .42, .1, { tint: 1.5 }); if (i % 2) { m.at((x0 + x1) / 2 - .1, -y - .4, 0, 0, 1, 0, PI / 2); m.hub('bronze', 1.3); }
    for (const q of [-2.25, 2.25]) for (let n = 0; n < 4; n++) if (r.chance(.75)) m.lamp((n - 1.5) * .9, q, .34, .3, .14, RED, 3);
    m.at(0, 0, 0); for (const q of [-3.4, -3, 3, 3.4]) hoses(m, [[x0, -H(x0) - .2, q], [x0 + 2, -H(x0) - .5, q * 1.02], [x0 + 4, -H(x1) - .4, q * 1.02], [x1 + .3, -H(x1) - .3, q]], .16, q % 1 ? 'bronze' : 'plate_dark', { tint: 1.3 });
    for (const s of [-1, 1]) for (const q of [.2, -.35]) hoses(m, [[x0 + .4, q * 3, s * (W(x0) + .12)], [x0 + 2, q * 3 - .3, s * (W(x0) + .5)], [x0 + 4, q * 3 - .3, s * (W(x0) + .6)], [x1 - .2, q * 3, s * (W(x1) + .3)]], q > 0 ? .24 : .15, q > 0 ? 'plate_dark' : 'bronze', { tint: 1.4 });
  }
  // Thorns along the outer edge, longer toward the elbow.
  for (let i = 0; i < 6; i++) { const x = 9 + i * 6.2, L = 2.4 + i * .55; horn(m, [x, .4, -W(x) + .2], [.62, .25, -1], [-1, .2, 0], L, 1.3 + i * .14, { bow: L * .1, n: i, rows: 9, sides: 10 }); }
  // The walkway carries on along the cuff. Local +z is the thumb side here.
  for (let x = -.5; x < 14.5; x += 1.9) { const z = 6.42; if (!walk) horn(m, [x + .9, -.1, z - .2], [.35, .1, 1], [-1, .1, 0], 1.6, 1.1, { bow: .2, n: Math.round(x), rows: 7, sides: 8 }); m.poly(walk ? 'deck' : 'plate_dark', [[x, -1.5, z], [x + 1.9, -1.5, z], [x + 1.9, 1.3, z], [x, 1.3, z]], { tint: walk ? 1.2 : .9 }); m.poly(walk ? 'trim' : 'plate_dark', [[x, 1.3, z], [x + 1.9, 1.3, z], [x + 1.9, 1.38, z - .55], [x, 1.38, z - .55]], { uv: [[x / 4, 1], [x / 4 + .48, 1], [x / 4 + .48, .05], [x / 4, .05]], tint: walk ? 1.5 : .8 }); }
  return m;
}
function valve() {
  const m = mesher(1.3), w = mesher(1.4), g = mesher(1.4);
  m.at(0, -2.2, 0); m.box('plate_dark', -1.7, -1.1, -1.5, 1.7, 1.2, .8, .2, { tint: 1.5 }); m.at(0, 0, 0);
  m.lathe('plate', [[2.3, -1.7], [2.55, -1.4], [2.55, .1], [2.2, .5], [1.9, .5], [1.75, .1], [0, .05]].slice(), 26); m.lathe('bronze', [[2.56, -.9], [2.75, -.8], [2.75, -.4], [2.56, -.3]], 26, { tint: 1.5 });
  for (let i = 0; i < 10; i++) { const a = i * PI / 5; m.bolt(Math.cos(a) * 2.18, Math.sin(a) * 2.18, .42, .14); }
  for (const s of [-1, 1]) { m.tube('bronze', [[s * 2.4, .4, -.6], [s * 3.6, .1, -.6], [s * 4, -1.4, -.6], [s * 3.8, -3.2, -.4]], .42, 9, { tint: 1.5 }); m.at(s * 3.9, -1.8, -.55); m.lathe('plate_dark', [[.6, -.35], [.6, .35]], 10, { axis: 'y', tint: 1.7 }); m.at(0, 0, 0); }
  // The wheel, painted the one red thing on the whole machine.
  const ring = Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * PI * 2) * 1.75, Math.sin(i / 24 * PI * 2) * 1.75, 1]); w.tube('painted', ring, .24, 9, { hue: [1.9, .5, .4], tint: 1.5 });
  for (let i = 0; i < 5; i++) { const a = i * PI * .4; w.tube('painted', [[0, 0, .95], [Math.cos(a) * 1.7, Math.sin(a) * 1.7, 1]], .15, 7, { hue: [1.9, .5, .4], tint: 1.3 }); }
  w.lathe('bronze', [[.5, .3], [.55, 1.1], [.35, 1.35], [0, 1.35]], 12, { tint: 1.6 });
  g.lathe('glow', [[1.72, .16], [1.2, .3], [.4, .36], [0, .36]], 22, { hue: [1, 1, 1] });
  return { m, w, g };
}

// On every big knuckle a spur, leaning back over the bone behind it, and a small one to either side.
const spur = (m, w, i) => { for (const [a, z, L, k] of [[.66, 0, 2.3, 1.05], [.6, -.62, 1.2, .62], [.6, .62, 1.2, .62]]) { const A = PI * a, C = Math.cos(A), Q = Math.sin(A); horn(m, [C * w * 1.36, Q * w * 1.36, z * w], [-.8, .62, z * .35], [C, Q, 0], L * w / 1.44, w * k, { bow: .3 * w * k, n: i + z * 3, rows: 8, sides: 10 }); } };

// ---- moving parts ---------------------------------------------------------

// Sleeve and rod between two points. The rod really slides.
class Piston {
  constructor(mats, r, l) {
    const a = mesher(2), b = mesher(2);
    a.lathe('plate_dark', [[r * .7, -.1], [r, .05], [r, l * .9], [r * 1.18, l * .92], [r * 1.18, l], [r * .7, l]], 12, { axis: 'x', tint: 1.6, flip: true });
    b.lathe('bronze', [[r * .58, 0], [r * .58, l * 1.05]], 10, { axis: 'x', tint: 2.1, flip: true }); b.lathe('plate_dark', [[r * .9, -r * .7], [r * .9, r * .7]], 10, { tint: 1.4 });
    this.a = a.build(mats); this.b = b.build(mats); this.g = new THREE.Group(); this.g.add(this.a, this.b);
  }
  set(p, q) { aimX(this.a, p, q); aimX(this.b, q, p); }
}
function aimX(g, p, q) { v1.subVectors(q, p).normalize(); v2.set(Math.abs(v1.y) > .9 ? 1 : 0, Math.abs(v1.y) > .9 ? 0 : 1, 0); v3.crossVectors(v1, v2).normalize(); v2.crossVectors(v3, v1); g.matrix.makeBasis(v1, v2, v3).setPosition(p); g.matrixAutoUpdate = false; g.matrixWorldNeedsUpdate = true; }
// A slack hose, re-skinned every frame.
const CR = 12, CS = 7;
class Cable {
  constructor(mat, r) {
    this.r = r; const g = this.geo = new THREE.BufferGeometry(), n = CR * (CS + 1), idx = [], uv = new Float32Array(n * 2);
    for (let i = 0; i < CR; i++) for (let j = 0; j <= CS; j++) { uv[(i * (CS + 1) + j) * 2] = j / CS; uv[(i * (CS + 1) + j) * 2 + 1] = i * .5; if (i < CR - 1 && j < CS) { const a = i * (CS + 1) + j; idx.push(a, a + 1, a + CS + 1, a + 1, a + CS + 2, a + CS + 1); } }
    this.p = new Float32Array(n * 3); this.n = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1.3), 3)); g.setIndex(idx);
    this.g = new THREE.Mesh(g, mat); this.g.castShadow = this.g.receiveShadow = true; this.g.frustumCulled = false;
  }
  set(a, ta, b, tb, sag) {
    const { p, n, r } = this, L = a.distanceTo(b) * .9; let o = 0;
    for (let i = 0; i < CR; i++) {
      const t = i / (CR - 1), h = (t, k) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * ta[k] * L + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * tb[k] * L - (k === 'y' ? sag * Math.sin(t * PI) : 0); };
      v1.set(h(t, 'x'), h(t, 'y'), h(t, 'z')); const e = t < .98 ? .02 : -.02; v2.set(h(t + e, 'x'), h(t + e, 'y'), h(t + e, 'z')).sub(v1).multiplyScalar(Math.sign(e)).normalize();
      v3.set(0, 1, 0); if (Math.abs(v2.y) > .9) v3.set(1, 0, 0); v3.cross(v2).normalize(); v4.crossVectors(v2, v3);
      for (let j = 0; j <= CS; j++, o += 3) { const c = Math.cos(j / CS * PI * 2), s = Math.sin(j / CS * PI * 2), x = v3.x * c + v4.x * s, y = v3.y * c + v4.y * s, z = v3.z * c + v4.z * s; n[o] = x; n[o + 1] = y; n[o + 2] = z; p[o] = v1.x + x * r; p[o + 1] = v1.y + y * r; p[o + 2] = v1.z + z * r; }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
}

// A gouge in the hull: torn black metal that starts out white-hot and cools.
const SN = 150;
class Scar {
  constructor() {
    const g = this.geo = new THREE.BufferGeometry(), idx = []; this.p = new Float32Array(SN * 6); this.k = new Float32Array(SN * 6).fill(-99); this.i = 0; this.n = 0;
    for (let i = 0; i < SN - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('k', new THREE.BufferAttribute(this.k, 3)); g.setIndex(idx);
    this.g = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: { value: 0 } },
      vertexShader: 'attribute vec3 k; varying vec3 q; void main(){ q = k; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 q; uniform float time; float h(float x){ return fract(sin(x * 91.7) * 4375.5); } float n(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.), f * f * (3. - 2. * f)); }
        void main(){ float e = abs(q.x), rag = .62 + .38 * n(q.z * 2.3 + sign(q.x) * 40.), a = smoothstep(rag, rag - .16, e); if (a < .01) discard;
          float heat = exp(-(time - q.y) * .85), core = pow(max(0., 1. - e / rag), 1.4); vec3 c = mix(vec3(.012, .01, .01), vec3(.09, .035, .02), core);
          c += vec3(2.6, .75, .09) * heat * core * (.7 + .5 * n(q.z * 5.)) + vec3(1.6, 1.1, .5) * heat * heat * heat * core * core; c += vec3(.16, .11, .07) * smoothstep(.2, 0., abs(e - rag + .12)) * step(q.x, 0.);
          gl_FragColor = vec4(c, a * smoothstep(16., 12., time - q.y)); }`,
    }));
    this.g.frustumCulled = false; this.g.renderOrder = 3; this.reset();
  }
  reset() { this.n = 0; this.s = 0; this.geo.setDrawRange(0, 0); }
  // a and b are the two lips of the cut at this point; s is how far along it is.
  add(a, b, t, s) {
    if (this.n >= SN) { this.p.copyWithin(0, 6); this.k.copyWithin(0, 6); this.n--; }
    const i = this.n++ * 6; this.p.set([a.x, a.y, a.z, b.x, b.y, b.z], i); this.k.set([-1, t, s, 1, t, s], i);
    this.geo.attributes.position.needsUpdate = this.geo.attributes.k.needsUpdate = true; this.geo.setDrawRange(0, Math.max(0, this.n - 1) * 6);
  }
}

// Anything of the hand between the camera and RIG dissolves in a small window.
const EDGE = [1.25, 1.15, 1];
const HOLE = { uRig: { value: new THREE.Vector3() }, uHole: { value: 3.4 } };
// The hand itself also gets a cold light from behind and above: it is built of the
// same rust as the wall, so its edges have to say where it ends.
const COLD = { uCold: { value: 1 } };
function pierce(m, cold) {
  const c = m.clone(), was = m.onBeforeCompile, key = m.customProgramCacheKey();
  c.onBeforeCompile = (s, r) => {
    was.call(m, s, r); Object.assign(s.uniforms, HOLE);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform vec3 uRig; uniform float uHole; float hk, hd;
      void main() {
        { vec3 q = vWorld - cameraPosition, r = uRig - cameraPosition; float L = length(r); r /= L; float t = dot(q, r), s = length(q - r * t);
          float H = uHole * max(.3, t / L), k = (1. - smoothstep(H * .5, H, s)) * (1. - smoothstep(L + .3, L + 1.2, t)), b = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          hk = max(k, (1. - smoothstep(1.1, 1.9, s / (.001 + min(1., uHole * .5)))) * step(t, L + .8) * step(uRig.y - .85, vWorld.y)); hd = max(hk, (1. - smoothstep(H * .45, H * .9, s)) * (1. - smoothstep(L + 2., L + 5., t))); if (hk * 1.02 > b) discard; }`);   // nothing at all lies over RIG; what's under his boots stays
    if (cold) {
      Object.assign(s.uniforms, COLD);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uCold;\n void main() {').replace('#include <opaque_fragment>', `
        { float f = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), k = smoothstep(.1, .85, dot(normal, vec3(.33, .77, -.54)));
          // It comes from above, so nothing that faces down gets any; and the plate's own marks stay visible in it, or a flat face turns into blue paper.
          float up = smoothstep(-.55, .05, normal.y), own = clamp(.34 + 2.6 * dot(diffuseColor.rgb, vec3(.333)), .34, 1.);
          outgoingLight = outgoingLight * mix(vec3(1.), vec3(.8, .94, 1.06), .7 * uCold) + vec3(.2, .72, .86) * uCold * up * own * min(.62, pow(f, 3.) * .55 + k * f * .72); outgoingLight *= 1. - .75 * hd; }   // around RIG it goes dark, lines and all
        #include <opaque_fragment>`);
    }
  };
  c.customProgramCacheKey = () => key + (cold ? 'cold' : 'hole');
  return c;
}
const pierced = mats => mats.holed ||= (made => ({ get: k => made[k] ||= pierce(mats.get(k)) }))({});
const chilled = mats => mats.chilled ||= (made => ({ get: k => made[k] ||= pierce(mats.get(k), !!mats.get(k).isMeshStandardMaterial) }))({});

// Built once per hull, out of sight, so the fight starts without a hitch.
class Model {
  constructor(mats) {
    const M = chilled(mats), r = new Rng(41), G = this.g = new THREE.Group(), own = () => pierce(hook(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
    const put = (m, on = G) => { const g = m.build(M); g.matrixAutoUpdate = false; g.traverse(o => { o.frustumCulled = false; if (o.isMesh) o.castShadow = o.material === M.get('plate') || o.material === M.get('plate_dark'); }); on.add(g); return g; };
    this.palm = put(palm(r)); this.arm = put(forearm(r));
    const V = valve(); this.valve = put(V.m); this.wheel = V.w.build(M); this.valve.add(this.wheel); this.core = V.g.build(M); this.core.traverse(o => { if (o.isMesh) o.material = this.coreMat = own(); }); this.valve.add(this.core);
    this.way = WAY.map(q => { const g = mesher(1); g.at(...q, 0, 1.7, 0, -PI / 2); for (const c of CHEVRON) g.poly('glow', c.map(p => [...p, .05]), { hue: [1, 1, 1] }); const o = put(g), mat = own(); o.traverse(n => { if (n.isMesh) n.material = mat; }); o.visible = false; return { g: o, mat }; });
    this.f = FINGERS.map((q, i) => {
      const o = { seg: [0, 1, 2].map(s => put(phalanx(i, s, r))), mat: own(), lift: 0 }, w = q.w / 2 * .96;
      // The weak knuckle: a lit core between two wheels, under a cap that slides back.
      const k = mesher(1.2), c = mesher(1.2), g = mesher(1);
      drum(k, 'plate_dark', w * 1.16, w * .74, { tint: 1.5 }); drum(k, 'plate_dark', w * .98, w * .98, { tint: 1.7 }); wheels(k, 0, 0, w * 1.02, w * 1.08, { depth: .2 });
      shield(c, 'plate', w * 1.46, w * .86, PI * .12, PI * .78, .34, { n: 7 }); c.at(0, 0, 0, PI * .45); c.at(Math.cos(PI * .45) * w * 1.47, Math.sin(PI * .45) * w * 1.47, 0, PI * .45 - PI / 2, 1, 0, -PI / 2); c.at(0, 0, 0); spur(c, w, i);
      for (let n = 0; n < 6; n++) { const a = PI * .14 + n / 5 * PI * .66, C = Math.cos(a), Q = Math.sin(a), e = (h, z) => [C * w * 1.19 - Q * h, Q * w * 1.19 + C * h, z]; g.poly('glow', [e(-.12, -w * .58), e(.12, -w * .58), e(.12, w * .58), e(-.12, w * .58)], { hue: [1, 1, 1] }); }
      for (const s of [1, -1]) { g.at(0, 0, s * w * 1.2, 0, 1, s > 0 ? 0 : PI); g.lathe('glow', [[w * .8, .02], [w * .72, .05]], 28, { hue: [1, 1, 1] }); }
      o.k = put(k); o.cap = put(c); o.glow = put(g); o.glow.traverse(q => { if (q.isMesh) q.material = o.mat; });
      o.thru = put(g); o.dim = hook(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, blending: THREE.AdditiveBlending })); o.thru.traverse(q => { if (q.isMesh) { q.material = o.dim; q.castShadow = false; q.renderOrder = 2; } }); o.thru.visible = false; o.hid = 0;
      o.p = [new Piston(M, .3 * q.w / 3, 2.6), new Piston(M, .24 * q.w / 3, 1.9)]; o.p.forEach(p => G.add(p.g));
      return o;
    });
    this.wp = [[1.5, 2.2, -3.4], [1.5, 2.2, 3.4], [1, -1.7, -3], [1, -1.7, 3]].map(a => { const p = new Piston(M, .42, 3.4); G.add(p.g); return { p, a }; });
    this.wc = Array.from({ length: 9 }, (_, i) => { const c = new Cable(M.get(i % 3 ? 'plate_dark' : 'bronze'), i % 3 ? .22 : .16); G.add(c.g); const z = (i / 8 - .5) * 9; return { c, a: [-.4, i % 2 ? 1.3 : -1.2, z], b: [WRIST + .4, i % 2 ? 2 : -2, -z * 1.05], sag: .3 + (i % 3) * .5 }; });
    // Fingertip shadows.
    this.sh = FINGERS.map(() => { const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float k; void main(){ float r = length(v), a = smoothstep(1., mix(.1, .75, k), r) * (.35 + .5 * k), e = smoothstep(.1, 0., abs(r - .86)) * k * k; gl_FragColor = vec4(vec3(1.5, .55, .08) * e, max(a, e)); if (gl_FragColor.a < .01) discard; }' })); s.renderOrder = 4; s.visible = false; G.add(s); return s; });
    this.scar = [0, 1, 2, 3].map(() => new Scar());
    G.visible = false;
  }
}

// ---- set pieces the level places ------------------------------------------

// Loose scales on the hull wall, waiting to be torn off.
PROPS.handPlate = (H, _, q) => {
  const m = mesher(1), r = new Rng(q.n * 31 + Math.round(q.x)), w = q.w / 2, h = q.h / 2, n = r.range(1, 1.7), M = pierced(H.mats);
  const lift = (x, y) => -((x / w) ** 2) * .5 + (.5 - (y + h) / q.h) * .8;
  m.plate(q.n % 3 === 1 ? 'shell' : q.n % 2 ? 'plate' : 'plate_b', [[-w + n, -h], [w - n, -h], [w, -h + n], [w, h - n * .5], [w - n * .5, h], [-w + n * .5, h], [-w, h - n * .5], [-w, -h + n]], -.6, 0, .2, { lift, strips: 7, side: 'plate_dark', tint: r.range(.9, 1.1), du: r.next(), dv: r.next() });
  for (const s of [-1, 1]) for (const y of [-h + .6, h - .7]) m.bolt(s * (w - n - .2), y, lift(s * (w - n - .2), y), .16);
  if (r.chance(.5)) for (let i = 0; i < 5; i++) if (r.chance(.8)) m.lamp((i - 2) * .36, h * .3, lift(0, h * .3) + .04, .16, .26, WARM, r.range(1.5, 3.5));
  const g = m.build(M); H.path.at(q.x, q.y, -2.15, g.position); g.rotation.y = H.path.heading(q.x); H.group.add(g);
  (H.handPlates ||= []).push({ g, x: q.x, y: q.y, w: q.w, p: g.position.clone(), h: g.rotation.y });
};
// The knee: a doorway under a shield the size of a house. Also builds the hand.
PROPS.kneeDoor = (H, m, q) => {
  H.handModel = new Model(H.mats); H.group.add(H.handModel.g);
  // RIG walks in behind the near wall and is gone.
  m.at(q.x, q.y, 0);
  m.poly('dark', [[-3.4, 0, -2.45], [9, 0, -2.45], [9, 15.4, -2.45], [-3.4, 15.4, -2.45]], { tint: .8 });
  for (let i = 0; i < 4; i++) { const x = -2.9 + i * 1.7; m.box('plate_dark', x - .24, 0, -2.45, x + .24, 15.2, -1.5, .1, { tint: 1.7 }); if (i < 3) m.box('guts', x + .3, 6.4, -2.4, x + 1.4, 14.6, -2.1, .08, { tint: 1.6 }); }
  m.box('plate_dark', 1.2, -1.2, .7, 11, 16, 2.5, .3, { tint: 1.2 });
  m.box('bronze', .9, -.6, .4, 1.9, 15.6, 2.9, .22, { tint: 1.5 }); m.box('bronze', -4.6, 14.6, -2.6, 2.4, 16.2, 2.9, .24, { tint: 1.3 });
  for (let k = 0; k < 3; k++) m.plate(k % 2 ? 'shell' : 'plate', [[2.4, .3 + k * 5.2], [9.4, .3 + k * 5.2], [10.2, 1.1 + k * 5.2], [10.2, 4.6 + k * 5.2], [9.6, 5.2 + k * 5.2], [2.4, 5.2 + k * 5.2]], 2.4, 2.9, .2, { tint: 1.05 });
  m.at(6.2 + q.x, q.y + 10.6, 2.9); m.hub('bronze', 2); m.at(q.x, q.y, 0);
  m.at();
  const place = (g, d = 0) => { H.path.at(q.x, q.y, d, g.position); g.rotation.y = H.path.heading(q.x); H.group.add(g); return g; };
  const banks = [0, 1, 2].map(i => { const l = mesher(1), mat = hook(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })); mat.color.setScalar(0); l.lamp(-2.05 + i * 1.7, 3.2, -2.3, .26, 2.6, WARM, 1.8 + i * .5); for (const k of [i * 2, i * 2 + 1]) l.lamp(1.4, 1.4 + k * 2.5, 2.94, .2, .34, WARM, 2.8); const g = place(l.build(H.mats)); g.traverse(o => { if (o.isMesh) o.material = mat; }); return mat; });
  const v = mesher(1); v.box('plate_dark', -1.75, 0, -3, -.3, 14.6, .5, .12, { tint: 1.4 }); for (let k = 0; k < 4; k++) { v.plate('painted', [[-1.65, .3 + k * 3.6], [-.4, .3 + k * 3.6], [-.4, 3 + k * 3.6], [-.8, 3.5 + k * 3.6], [-1.65, 3.5 + k * 3.6]], .4, .7, .1); v.bolt(-1.3, .8 + k * 3.6, .7, .13); }
  for (const s of [0, 1]) for (let k = 0; k < 7; k++) { v.at(s ? -.3 : -1.75, .9 + k * 2, -1, 0, 1, s ? PI / 2 : -PI / 2); v.plate('bronze', [[-.7, -.4], [.7, -.4], [.7, .4], [-.7, .4]], 0, .1, .05); } v.at(0, 0, 0);
  const slab = place(v.build(H.mats));
  const c = mesher(1), M = pierced(H.mats), Ls = (x, y) => 1.6 - x * x * .035 - (y - 8) ** 2 * .012;
  c.plate('plate_dark', [[-5.4, -.6], [5.4, -.6], [6.2, 3], [5.6, 14], [3, 17], [-3, 17], [-5.6, 14], [-6.2, 3]], -.6, .3, .3, { lift: Ls, strips: 8 });
  c.at(0, 0, .55); c.plate('plate', [[-4.6, .2], [4.6, .2], [5.4, 3], [4.6, 7], [-4.6, 7], [-5.4, 3]], -.4, .3, .24, { lift: Ls, strips: 8 }); c.plate('shell', [[-5, 7.5], [5, 7.5], [4.8, 13.4], [2.6, 16], [-2.6, 16], [-4.8, 13.4]], -.4, .3, .24, { lift: Ls, strips: 8 });
  c.at(0, 10.6, 2.6); c.hub('bronze', 2.5); c.at(0, 3.5, 2.5); for (let i = 0; i < 8; i++) c.lamp((i - 3.5) * .5, 0, .06, .2, .34, WARM, 3); for (const s of [-1, 1]) { c.bolt(s * 3.6, 1.8, -.1, .3); c.bolt(s * 3.6, -1.8, -.1, .3); } c.at(0, 0, 0);
  const g = c.build(M); H.path.at(q.x - .6, q.y, .6, g.position); g.rotation.y = H.path.heading(q.x); H.group.add(g);
  g.rotation.order = 'YXZ'; H.knee = { g, p: g.position.clone(), h: g.rotation.y, banks, slab, y: slab.position.y };
};

// ---- the view -------------------------------------------------------------

BOSS_VIEWS.hand = {
  make(view, run, b) {
    const H = view.hull, M = H.handModel ||= new Model(view.mats), P = run.path; if (!M.g.parent) H.group.add(M.g);
    const cut = view.cam.cut, hemi = view.sky.hemi.intensity, junk = [], lastX = [0, 0, 0, 0]; M.scar.forEach(q => { q.reset(); H.group.add(q.g); }); let dark = 0, spin = 0, t = 0, scrape = 0, out = 0, kicked = 0;
    // Hull space to world, with the corners rounded off for things out in the air.
    const head = (x, d) => { const w = clamp(Math.abs(d) * .55, .01, 11); let th = 0; for (const q of P.bends) th += q.a * smooth(q.x - w, q.x + w, x); return th; };
    const at = (x, y, d, out) => { P.at(x, y, 0, out); const th = head(x, d); out.x += Math.sin(th) * d; out.z += Math.cos(th) * d; return out; };
    const turn = (v, th, out) => out.set(v[0] * Math.cos(th) + v[2] * Math.sin(th), v[1], -v[0] * Math.sin(th) + v[2] * Math.cos(th));
    const O = new THREE.Vector3(), F = new THREE.Vector3(), U = new THREE.Vector3(), S = new THREE.Vector3(), G = new THREE.Vector3(), J = [0, 1, 2, 3].map(() => new THREE.Vector3()), pole = new THREE.Vector3(), a = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), q3 = new THREE.Vector3(), q4 = new THREE.Vector3();
    const frame = (g, p, x, y, z, sx = 1) => { g.matrix.makeBasis(x, y, z).setPosition(p); if (sx !== 1) g.matrix.scale(q3.set(sx, 1, 1)); g.matrixWorldNeedsUpdate = true; };
    const loc = (g, x, y, z, out) => out.set(x, y, z).applyMatrix4(g.matrix);

    const V = {
      b, M, junk, front: 15,   // shots and sparks pass before the hand, never behind it (view.js)
      // Send a real piece of the level tumbling at the lens.
      fling(g, o = {}) {
        const box = new THREE.Box3().setFromObject(g), mid = box.getCenter(new THREE.Vector3()), piv = new THREE.Group(), k = g.clone();
        k.position.sub(mid); piv.add(k); piv.position.copy(mid); k.visible = true; view.scene.add(piv);
        const q = P.span(o.x ?? run.p.x), out = o.out ?? R(9, 24), al = o.al ?? R(-2, 12);
        junk.push({ g: piv, v: new THREE.Vector3(al * q.c + out * q.s, o.up ?? R(3, 13), -al * q.s + out * q.c), w: new THREE.Vector3(R(-3, 3), R(-3, 3), R(-3, 3)), t: 0, life: o.life ?? 2.6, wait: o.wait || 0 });
        if (junk.length > 26) { const j = junk.shift(); view.scene.remove(j.g); }
      },
      strip(q, wait = 0) { q.gone = true; q.g.visible = true; V.fling(q.g, { x: q.x, wait }); q.g.visible = false; view.fx.smoke(q.x, q.y, 5, DUST, 4, { d: -1.5, w: 1.3, op: .5, life: 1.2, r: 3 }); },
      update(run, b, dt) {
        t += dt; const fx = view.fx, D = view.draw, p = run.p; let lit = 0; view.cam.cut = Math.max(7, view.cam.dist - 7);
        M.g.visible = b.phase !== 'gone' && !!b.f[0].J; if (H.front) H.front.visible = b.phase !== 'die';   // no cable across its last minute
        dark = damp(dark, b.dark, 5, dt); view.sky.key.intensity *= 1 - .62 * dark; view.sky.hemi.intensity = hemi * (1 - .42 * dark);
        P.at(p.x, p.y + .9, 0, HOLE.uRig.value); HOLE.uHole.value = Math.max(.02, 3.2 * (1 - this.tossed(run, b, dt)));

        // Pose.
        const th = head(b.O[0], b.O[2]); at(b.O[0], b.O[1], b.O[2], O); turn(b.F, th, F); turn(b.U, th, U); turn(b.S, th, S); turn(b.G, th, G);
        frame(M.palm, O, F, U, S);
        Y.copy(U).addScaledVector(G, -U.dot(G)).normalize(); Z.crossVectors(G, Y); frame(M.arm, O, G, Y, Z);
        const rel = (v, out) => { turn([v[0] - b.O[0], v[1] - b.O[1], v[2] - b.O[2]], th, out); return out.add(O); };
        rel(b.Y, a); X.copy(F); Y.copy(S).negate(); Z.crossVectors(X, Y); frame(M.valve, a, X, Y, Z);
        spin += dt * (b.valve === 2 ? 22 : b.jolt * 14 + (b.valve ? .7 : 0)); M.wheel.rotation.z = spin;
        const vk = b.valve === 1 ? .8 + Math.sin(t * 9) * .22 + b.jolt * 2 : b.valve === 2 ? 4 : b.valve === 3 ? (Math.random() < .2 ? .5 : .05) : .015; M.coreMat.color.setRGB(ACID[0] * vk, ACID[1] * vk, ACID[2] * vk);
        if (b.valve === 3 && b.O[2] < 13 && Math.random() < .4) fx.puff(loc(M.valve, 0, 1, .5, c).clone(), new THREE.Vector3(R(-2, 2), R(3, 7), R(-2, 2)), [.12, .11, .11], 1.3, .8, 2.4, .5);
        if (b.valve && b.valve < 3) { D.world(GLOW, loc(M.valve, 0, 0, .9, e), 2.6, [.6, 1.4, .12], .14 + b.jolt * .3); if (Math.random() < (b.valve === 2 ? 1 : .25)) fx.puff(loc(M.valve, R(-2, 2), 2, 0, c).clone(), q4.set(U.x * 2, 7, U.z * 2).clone(), [.5, .6, .62], .7, .6, 2.4, .35); }
        if (b.valve === 2) for (let i = 0; i < 3; i++) { fx.puff(loc(M.valve, 0, 1, .5, c).clone(), new THREE.Vector3(R(-6, 6), R(16, 30), R(-6, 6)), [.42, .5, .5], .9, .7, 3.4, .4); fx.spark(c.clone(), new THREE.Vector3(R(-14, 14), R(4, 24), R(-14, 14)), [1.6, 2.6, .4], .6, .07); }

        // With the valve open and a way up to it, light runs along the arrows. At any other time they're old paint.
        M.way.forEach((w, i) => { const k = b.phase === 'pinch' && b.valve === 1 ? .12 + 1.1 * Math.max(0, Math.sin(t * 6.5 - i * .95)) ** 3 : 0; w.g.visible = k > 0; if (k) { w.g.matrix.copy(M.palm.matrix); w.g.matrixWorldNeedsUpdate = true; w.mat.color.setRGB(EDGE[0] * k * 1.5, EDGE[1] * k * 1.5, EDGE[2] * k * 1.5); } });

        for (const w of M.wp) w.p.set(loc(M.palm, ...w.a, a), loc(M.arm, 7.4, w.a[1] * 1.55, -w.a[2] * 1.1, c));
        X.copy(F).negate(); Y.copy(G).negate(); for (const w of M.wc) w.c.set(loc(M.palm, ...w.a, a), X, loc(M.arm, ...w.b, c), Y.copy(G), w.sag);

        b.f.forEach((f, i) => {
          const o = M.f[i], sh = M.sh[i];
          rel(f.J[0], J[0]); for (let k = 1; k < 4; k++) at(...f.J[k], J[k]);
          turn(f.axis, head(f.J[1][0], f.J[1][2]), pole);   // the pins of its hinges: all three point the same way
          for (let s = 0; s < 3; s++) {
            X.subVectors(J[s + 1], J[s]); const l = X.length(); X.divideScalar(l);
            Z.copy(pole).addScaledVector(X, -X.dot(pole)).normalize(); Y.crossVectors(Z, X);
            frame(o.seg[s], J[s], X, Y, Z, l / f.len[s]);
          }
          // Knuckle: halfway between its two bones, cap riding up when it's strained.
          X.subVectors(J[2], J[0]).normalize(); Z.copy(pole).addScaledVector(X, -X.dot(pole)).normalize(); Y.crossVectors(Z, X);
          const open = f.wound ? 1 : f.strain > .5 ? .75 : f.warn * .25; o.lift = damp(o.lift, open, 12, dt);
          frame(o.k, J[1], X, Y, Z); frame(o.glow, J[1], X, Y, Z); o.cap.visible = !f.wound;
          frame(o.cap, a.copy(J[1]).addScaledVector(Y, o.lift * .8).addScaledVector(X, -o.lift * .9), X, Y, Z);
          const pulse = .5 + .5 * Math.sin(t * 16 + i), k = f.strain > .5 ? 1.5 + pulse * .8 + f.jolt * 2.6 : f.wound ? .2 + (Math.random() < .06 ? 1.1 : 0) : f.warn > 0 ? f.warn * (1 + pulse) : .1;
          f.strain > .5 ? o.mat.color.setRGB(ACID[0] * k, ACID[1] * k, ACID[2] * k) : o.mat.color.setRGB(k * 1.3, k * .55, k * .1);
          this.through(b, f, o, i, X, Y, Z, dt, pulse);
          if (f.strain > .5) { D.world(GLOW, J[1], 1.7, [.6, 1.5, .14], .1 + f.jolt * .22); if (lit++ < 2 && t - (o.lt || 0) > .12) { o.lt = t; fx.light(q4.copy(J[1]).addScaledVector(U, 2.4).clone(), ACID, 9 + f.jolt * 16, 7.5, .2); } if (Math.random() < .35) fx.spark(J[1].clone(), new THREE.Vector3(R(-7, 7), R(1, 9), R(-7, 7)), [1.2, 2.2, .3], .4, .05); }
          if (f.wound && Math.abs(f.J[1][2]) < 13 && Math.random() < (f.wound > 1 ? .8 : .22)) { fx.puff(J[1].clone(), new THREE.Vector3(R(-1, 1), R(1, 3), R(-1, 1)), [.12, .11, .11], 1.3, .7, 2.6, .5); if (Math.random() < .5) fx.spark(J[1].clone(), new THREE.Vector3(R(-5, 5), R(-2, 6), R(-5, 5)), HOT, .5, .05); }
          o.p[0].set(loc(o.seg[0], f.len[0] * .3, -f.w * .4, 0, a), loc(o.seg[1], f.len[1] * .3, -f.w * .4, 0, c));
          o.p[1].set(loc(o.seg[1], f.len[1] * .42, -f.w * .38, 0, a), loc(o.seg[2], f.len[2] * .3, -f.w * .34, 0, c));
          // Tell: a shadow that tightens, grit falling through it.
          sh.visible = f.warn > .02 && !!f.aim && f.mode !== 'stuck' && b.phase !== 'arrive' && b.phase !== 'rake';
          if (sh.visible) {
            const g = run.T.ground(f.aim[0], f.aim[1] + 1), y = (g ? g.y : f.aim[1]) + .06; P.at(f.aim[0], y, -.9, sh.position); sh.rotation.set(-PI / 2, 0, P.heading(f.aim[0])); const z = 7.4 - 2.8 * f.warn; sh.scale.set(z, z * .8, 1); sh.material.uniforms.k.value = f.warn;
            for (let n = -2; n <= 2; n++) D.glow(f.aim[0] + n * .95, y - .35, .5, AMBER, Math.min(1, f.warn * 1.6) * (.4 + .4 * pulse), 2.5);
            if (Math.random() < .6) { const x = f.aim[0] + R(-1.8, 1.8); fx.spark(fx.at(x, y + R(6, 10), R(-1, 1.4)), fx.dir(x, 0, -6), [.55, .4, .24], .7, .035, 24, .2); if (Math.random() < .4) fx.smoke(x, y + 8, 1, DUST, .5, { vy: -5, w: .35, op: .35, life: .9 }); }
          }
        });

        this.edges(run, b, D); if (b.strip) this.strip2(b, b.strip);
        this.claws(run, b, dt);
        this.debris(dt);
        this.shield(b);
      },
      // Another finger between you and an open knuckle? Then its light shines through that finger, and only there.
      through(b, f, o, i, x, y, z, dt, pulse) {
        let hid = 0; if (f.strain > .5) { const C = view.cam.c.position, d = q3.subVectors(J[1], C).length(); q3.divideScalar(d);
          for (const g of b.f) if (g !== f && !hid) for (let s = 0; s < 3 && !hid; s++) for (let u = .17; u < 1; u += .33) { at(lerp(g.J[s][0], g.J[s + 1][0], u), lerp(g.J[s][1], g.J[s + 1][1], u), lerp(g.J[s][2], g.J[s + 1][2], u), q4).sub(C); const t = q4.dot(q3); if (t < d - 1.5 && q4.addScaledVector(q3, -t).length() < g.w * .62) { hid = 1; break; } } }
        o.hid = damp(o.hid, hid, 14, dt); o.thru.visible = o.hid > .03; if (!o.thru.visible) return;
        frame(o.thru, J[1], x, y, z); const k = o.hid * (.55 + .2 * pulse + f.jolt); o.dim.color.setRGB(ACID[0] * k, ACID[1] * k, ACID[2] * k); view.draw.world(GLOW, q4.copy(view.cam.c.position).sub(J[1]).normalize().multiplyScalar(8).add(J[1]), 1.9, [.6, 1.5, .14], .2 * o.hid + f.jolt * .2);
      },
      // Thrown off: RIG goes up over the edge and tumbles down in front of the hand, not through
      // it. It's only drawn like that: in the game the way down is the one it always was.
      tossed(run, b, dt) {
        const p = run.p, to = b.thrown || b.carry ? 1 : 0; if (b.thrown && kicked !== b.thrown) { kicked = b.thrown; const fx = view.fx; fx.ring(fx.at(p.x, p.y, 3), .5, 4.5, EDGE, .28, .8); fx.smoke(p.x, p.y, 12, DUST, 6, { vy: 5, w: .8, op: .6, life: .8, d: 3 }); fx.burst(p.x, p.y + .2, 16, HOT, 15, { a: PI / 2, arc: 1.1, life: .4 }); }
        out = damp(out, to, to ? 26 : 12, dt); if (out < .01) out = 0; const r = view.rig, C = view.cam.c.position;
        // First he rides over on the edge, as far out as that is. Then he flies at you, bigger, and past, and down.
        const fly = b.thrown ? Math.sin(clamp((b.t - b.thrown) / .62, 0, 1) * PI) : 0, deep = b.carry ? b.carry + .8 : 5.4 * out + 6 * fly;
        const k = deep ? 1 - deep / C.distanceTo(r.g.position) : 1, big = 1 + .5 * fly, hop = 2.2 * fly * k;
        r.g.position.sub(C).multiplyScalar(k).add(C); r.g.position.y += hop; r.g.scale.setScalar(k * big); if (b.carry) r.g.rotation.z += -b.roll * .9;
        for (const m of r.ribbons) { m.position.copy(C).multiplyScalar(1 - k); m.position.y += hop; m.scale.setScalar(k); }
        return out;
      },
      // What carries you has the white edge every ledge in the game has. When it's about to
      // buck, lamps run along it and gather under your boots.
      edges(run, b, D) {
        const p = run.p; if (b.phase !== 'pinch') return;
        for (const o of b.floors) { if (!o.live) continue; const d = o.finger < 0 ? 2.5 : b.f[o.finger].w * .42 + b.f[o.finger].J[o.seg][2]; D.streak(o.x0, o.y0 + .05, o.x1, o.y1 + .05, .13, .13, EDGE, .9, d, 1); }
        if (b.buck > .3) { const k = (b.buck - .3) / .7, w = 11 * (1 - k) + 1.5; for (const o of b.floors) if (o.live && o.finger < 0) for (let x = Math.ceil(o.x0 / 1.1) * 1.1; x < o.x1; x += 1.1) { const n = Math.abs(x - p.x); if (n < w) D.glow(x, lerp(o.y0, o.y1, (x - o.x0) / (o.x1 - o.x0)) + .1, .5 + .35 * k, AMBER, (.35 + .65 * k) * (.6 + .4 * Math.sin(t * 34 - n)), 2.9); } }
      },
      // A corner about to be raked: lights run along the deck toward the way out,
      // while the claw throws sparks down the gate behind you.
      strip2(b, q) {
        const fx = view.fx, D = view.draw, f = b.f.find(f => f.mode !== 'free') || b.f.reduce((a, c) => (c.warn > a.warn ? c : a)), T = f.J[3], n = 11, k = q.on ? 1 : q.k;
        for (let i = 0; i <= n; i++) {
          const x = q.x0 + (q.x1 - q.x0) * i / n; if (q.on && (x - T[0]) * q.side > .4) continue;
          const w = Math.max(0, Math.sin(t * 13 - i * .8)); D.glow(x, q.y - .35, .5 + .3 * w * k, AMBER, k * (.5 + .6 * w), 2.5); if (w > .7) D.glow(x, q.y + .1, 1.5, AMBER, .16 * k, 1.2);
        }
        if (q.on) { for (let i = 0; i < 3; i++) fx.spark(fx.at(T[0], q.y + .15, R(-.6, .8)), fx.dir(T[0], -q.side * R(4, 20), R(1, 9), R(-2, 5)), HOT, .4, .06); fx.smoke(T[0] + q.side, q.y + .3, 1, DUST, 3, { vx: q.side * 3, w: .9, op: .5, life: .8 }); }
        else if (q.k > .1) { for (let i = 0; i < 2; i++) fx.spark(fx.at(T[0] + q.side * .3, T[1], R(-.2, .9)), fx.dir(T[0], -q.side * R(1, 11), R(-9, 3), R(0, 7)), HOT, .45, .055); D.world(GLOW, fx.at(T[0], T[1], .8), 2.2 + Math.random(), HOT, .35); if (t - (this.st || 0) > .1) { this.st = t; fx.light(fx.at(T[0], T[1], 1.2), HOT, 70, 13, .14); } }
      },
      // The knee plate leans out as the fingers go, then leaves with the hand.
      shield(b) {
        const K = H.knee; if (!K) return;
        const D = b.map.faces[3], x = D.x0 + 68, k = K.g, fx = view.fx, door = b.gate.door;
        K.slab.position.y = K.y + door.py; K.banks.forEach((q, i) => { const u = clamp(b.open * 3.4 - i, 0, 1); q.color.setScalar(u > 0 && u < .5 && Math.sin(u * 60) < 0 ? .2 : u); });
        if (b.open > 0) { view.draw.glow(x + .6, D.y + 4, 9, [1.9, 1.05, .4], .22 * b.open, -1); if (b.open < 1) for (let i = 0; i < 2; i++) fx.smoke(x - 1, D.y + .3, 1, [.15, .12, .09], 2, { vx: -5, w: .5, op: .35, life: 1.1 }); if (t - (K.lt || 0) > .15) { K.lt = t; fx.light(fx.at(x - .5, D.y + 4, 1.5), WARM, 60 * b.open, 16, .3); } }
        if (b.torn) {
          const u = b.t - b.torn; k.visible = b.phase !== 'gone'; loc(M.palm, 17 - 2 * u, 3 + u, -4, k.position); k.position.y -= 9; k.rotation.set(-.25 - .8 * u, K.h - .5 * u, .55 * u);
          if (u < 3 && Math.random() < .7) fx.puff(loc(M.arm, 44, R(-3, 3), R(-3, 3), c).clone(), new THREE.Vector3(R(-2, 2), R(1, 4), R(-2, 2)), [.1, .09, .09], 1.6, 1.6, 2.4, .5);
        } else if (b.tug > 0) {
          const j = b.tug; P.at(x + Math.sin(t * 71) * .06 * j, D.y, .6 + .5 * j, k.position); k.rotation.set(.13 * j * j + .02 * j, K.h, Math.sin(t * 58) * .006 * j - .02 * j);
          if (Math.random() < j) fx.spark(fx.at(x + R(-6, 6), D.y + R(0, 14), .8), fx.dir(x, R(-9, 9), R(-2, 8), R(3, 11)), HOT, .5, .05);
        }
        if (b.slip) { const T = b.f[0].J[3]; for (let i = 0; i < 4; i++) fx.spark(at(T[0], T[1], T[2] + .3, a).clone(), fx.dir(T[0], R(-5, 5), R(-2, 9), R(3, 12)), HOT, .5, .055); view.draw.world(STAR, a, 1.2, HOT, .7, R(0, 3)); }
      },
      // Four white-hot furrows, cooling as the hand moves on.
      claws(run, b, dt) {
        const fx = view.fx, D = view.draw, on = b.raking === 1 && b.v > 1;
        if (b.front !== null) for (const q of H.handPlates || []) if (!q.gone && q.x + q.w * .2 < b.front && q.x > b.front - 30 && b.raking) V.strip(q);
        for (let i = 0; i < 4; i++) {
          const f = b.f[i], L = M.scar[i], T = f.J[3]; L.g.material.uniforms.time.value = t;
          if (on) {
            if (Math.abs(T[0] - lastX[i]) > .5) { if (Math.abs(T[0] - lastX[i]) > 3) L.reset(); lastX[i] = T[0]; P.mitre(T[0], T[1] + .55, -2.02, a); P.mitre(T[0], T[1] - .55, -2.02, c); L.add(a, c, t, T[0]); }
            const pos = at(T[0], T[1], -1.4, a);
            for (let n = 0; n < 4; n++) fx.spark(pos.clone(), fx.dir(T[0], R(-16, 4), R(-3, 12), R(2, 14)), HOT, .5, .06, 30);
            D.world(STAR, pos, 1.6 + Math.random(), HOT, .8, R(0, 3)); D.world(GLOW, pos, 3, [2.4, .9, .2], .5);
            if (Math.random() < .5) fx.smoke(T[0] - 1, T[1], 1, DUST, 3, { d: 0, w: 1, op: .5, life: 1.1, vx: -3 });
          } else if (b.raking === 2 && Math.random() < .5) fx.spark(at(T[0], T[1], -1, a).clone(), fx.dir(T[0], R(-6, 6), R(0, 8), R(2, 9)), HOT, .4, .05);
        }
        if (on) { scrape += dt; if (scrape > .06) { scrape = 0; const x = b.front + R(-3, 1), y = b.ry + R(-6, 9); fx.chunks(x, y, 1, 11, R(.2, .6)); fx.light(at(b.front, b.ry + 3, 2, a).clone(), HOT, 60, 18, .12); } }
      },
      debris(dt) {
        for (let i = junk.length - 1; i >= 0; i--) {
          const j = junk[i]; if (j.wait > 0) { j.wait -= dt; continue; } j.t += dt;
          j.v.y -= 24 * dt; j.g.position.addScaledVector(j.v, dt); j.g.rotation.x += j.w.x * dt; j.g.rotation.y += j.w.y * dt; j.g.rotation.z += j.w.z * dt;
          if (j.t < .7 && Math.random() < .25) view.fx.puff(j.g.position.clone(), new THREE.Vector3(R(-1, 1), 0, R(-1, 1)), DUST, .9, .8, 2, .35);
          if (j.t > j.life) { view.scene.remove(j.g); junk.splice(i, 1); }
        }
      },
      dispose() {
        M.g.visible = false; if (H.front) H.front.visible = true; view.rig.g.scale.setScalar(1); for (const m of view.rig.ribbons) { m.position.set(0, 0, 0); m.scale.setScalar(1); } M.scar.forEach(q => q.reset()); view.cam.cut = cut; view.sky.hemi.intensity = hemi; for (const j of junk) view.scene.remove(j.g); junk.length = 0;
        for (const q of H.handPlates || []) { q.gone = false; q.g.visible = true; }
        if (H.knee) { const K = H.knee; K.g.visible = true; K.g.position.copy(K.p); K.g.rotation.set(0, K.h, 0); K.slab.position.y = K.y; K.banks.forEach(q => q.color.setScalar(0)); }
      },
    };
    for (const q of H.handPlates || []) q.gone = false;
    return V;
  },
};

// ---- what it does to the world --------------------------------------------

const mine = v => v.boss?.b && v.boss.fling ? v.boss : null;
when('handSlam', (v, e, run, fx, cam) => {
  const { x, y } = e; fx.flash(fx.at(x, y + .3, .6), 3.4, HOT, .07); fx.light(fx.at(x, y + 1, 1), HOT, 160, 18, .2);
  for (const s of [-1, 1]) { fx.smoke(x + s, y + .4, 9, DUST, 3, { vx: s * 13, w: 1, op: .6, life: 1, grow: 2.4 }); fx.burst(x + s * .5, y + .2, 14, HOT, 17, { a: s > 0 ? .35 : PI - .35, arc: .5, life: .45, w: .06 }); }
  fx.smoke(x, y - .8, 8, DUST, 2, { vy: -3, w: .7, op: .5, life: 1.1, d: 2.2, r: 2 }); fx.chunks(x, y + .2, 14, 11, .42); cam.kick = Math.max(cam.kick, .55); cam.roll += .006 * Math.sign(cam.x - x || 1);
});
// A shot at what can't be hurt: a small pale ring that closes at once, and grey chips. No flash, no light, nothing that looks like a hit.
let dulled = 0;
when('ping', (v, e, run, fx) => { if (!e.f?.dull || Math.abs(v.t - dulled) < .07) return; dulled = v.t; fx.ring(fx.at(e.x, e.y, .8), .55, .12, [.9, 1, 1.1], .16, .8); fx.burst(e.x, e.y, 4, [.5, .56, .62], 7, { a: Math.atan2(-e.vy, -e.vx), arc: 1.3, life: .35, w: .06 }); fx.chunks(e.x, e.y, 1, 5, .1); });
when('handPass', (v, e, run, fx) => { for (let i = 0; i < 46; i++) fx.puff(fx.at(e.x + R(-22, 26), e.y + R(-3, 13), R(-1.5, 5)), fx.dir(e.x, R(-34, -12), R(-3, 5), R(-3, 3)), DUST, 1, R(.5, 1.4), 2, .34); for (let i = 0; i < 40; i++) fx.spark(fx.at(e.x + R(-20, 24), e.y + R(0, 14), R(-1, 4)), fx.dir(e.x, R(-40, -16), R(-6, 6), 0), [.5, .4, .3], .7, .04, 12, .6); });
when('handScrape', (v, e, run, fx) => { fx.burst(e.x - e.side, e.y + 13, 26, HOT, 16, { a: -PI / 2, arc: 2, life: .5 }); fx.smoke(e.x - e.side, e.y + 13, 8, DUST, 3, { vy: -4, w: .9, op: .5, life: 1.2 }); });
when('handSweep', (v, e, run, fx, cam) => { fx.smoke(e.x, e.y + .3, 10, DUST, 4, { vx: -e.side * 9, w: 1, op: .55, life: .9 }); cam.kick = Math.max(cam.kick, .3); });
when('handVault', (v, e, run, fx) => { for (let i = 0; i < 40; i++) fx.puff(fx.at(e.x + R(-24, 20), e.y + R(2, 15), R(-1.5, 5)), fx.dir(e.x, R(10, 32), R(0, 8), R(-3, 3)), DUST, 1, R(.5, 1.3), 2, .32); });
when('handPounce', (v, e, run, fx, cam) => {
  const B = mine(v); if (B) for (let i = 0; i < 4; i++) { const T = B.b.f[i].J[3]; fx.burst(T[0] - .4, T[1], 26, HOT, 22, { a: PI, arc: 1.9, life: .5 }); fx.flash(fx.at(T[0], T[1], 1), 2.8, HOT, .08); fx.chunks(T[0] - .4, T[1], 7, 11, .45); fx.smoke(T[0] - .6, T[1], 6, DUST, 5, { w: 1.2, op: .6, vx: -5 }); }
  fx.light(fx.at(e.x - 1, e.y, 2), HOT, 190, 24, .25); cam.kick = 1; cam.roll += .012;
});
when('handTouch', (v, e, run, fx) => { fx.smoke(e.x, e.y + .2, 6, DUST, 2.4, { w: .6, op: .45, life: .7 }); fx.burst(e.x, e.y + .2, 6, HOT, 8, { a: PI / 2, arc: 1.2, life: .3 }); });
when('handGate', (v, e, run, fx) => { for (const s of [-1, 1]) fx.smoke(e.x + s, e.y + .4, 10, DUST, 3, { vx: s * 8, w: .8, op: .6, life: 1 }); fx.burst(e.x, e.y, 24, HOT, 13, { a: PI / 2, arc: 1.4 }); });
when('handTear', (v, e, run, fx) => {
  const B = mine(v); if (!B) return; const m = v.hull.movers.find(q => q.o === e.o); if (m) { m.g.visible = true; B.fling(m.g, { x: e.x, out: e.how === 2 ? 30 : e.how ? R(12, 26) : 3, up: e.how ? R(4, 13) : 2, al: e.how === 2 ? 14 : R(-3, 9) }); m.g.visible = false; }
  fx.smoke(e.x, e.y, 6, DUST, 4, { w: 1.1, op: .55, life: 1.1, r: 2 }); fx.chunks(e.x, e.y, 9, 12, .4); fx.burst(e.x, e.y, 10, HOT, 12);
});
when('handPop', (v, e, run, fx) => { fx.boom(e.x, e.y, 3.4, [1.5, 2.4, .4], { chunks: 18 }); fx.ring(fx.at(e.x, e.y, 1), .6, 7, [1.2, 2.4, .3], .4); });
when('handHook', (v, e, run, fx) => { const B = mine(v); if (B) for (let i = 0; i < 4; i++) { const T = B.b.f[i].J[3]; fx.burst(T[0], T[1], 22, HOT, 18, { a: PI / 2, arc: 2, life: .5 }); fx.chunks(T[0], T[1], 6, 12, .5); fx.smoke(T[0], T[1], 6, DUST, 5, { w: 1, op: .6 }); } });
when('handSnag', (v, e, run, fx) => { for (let i = 0; i < 5; i++) { fx.smoke(e.x - 1, e.y - 6 + i * 3.4, 4, DUST, 4, { w: 1.1, op: .55, vx: 5 }); fx.burst(e.x, e.y - 6 + i * 3.4, 14, HOT, 20, { a: .3, arc: .9, life: .5 }); } });
when('handYelp', (v, e, run, fx) => { const B = mine(v); if (B) for (let i = 0; i < 4; i++) { const P = B.b.f[i].J[1]; fx.boom(P[0], P[1], 1.8, [1.5, 2.4, .4], { chunks: 6 }); } });
when('handClang', (v, e, run, fx) => { for (let i = 0; i < 4; i++) { fx.burst(e.x, e.y - 6 + i * 4, 20, HOT, 20, { a: PI, arc: 1.2, life: .5 }); fx.flash(fx.at(e.x, e.y - 6 + i * 4, 1), 2.6, HOT, .08); } });
when('handHeave', (v, e, run, fx) => { fx.smoke(e.x, e.y, 10, DUST, 5, { w: .8, op: .5 }); });
when('handKick', (v, e, run, fx, cam) => { fx.ring(fx.at(e.x, e.y, 6), .6, 6, EDGE, .3, .9); for (let i = 0; i < 14; i++) fx.puff(fx.at(e.x + R(-2, 2), e.y + R(-1, 1), R(4, 7)), fx.dir(e.x, R(-3, 12), R(2, 11), R(3, 13)), DUST, .9, R(.5, 1), 2.2, .5); fx.burst(e.x, e.y, 20, HOT, 18, { a: 1, arc: 1.4, life: .4, d: 6 }); cam.kick = Math.max(cam.kick, .7); });
when('handValve', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 7, [1.7, 2.7, .5], { chunks: 26 }); fx.ring(fx.at(e.x, e.y, 1), 1, 13, [1.4, 2.4, .5], .6); fx.flash(fx.at(e.x, e.y, 2), 16, [2, 2.6, 1], .16); cam.kick = 1; });
when('handBurst', (v, e, run, fx) => { fx.boom(e.x, e.y, 4.6, [3, 1.2, .3], { chunks: 20 }); });
when('handClutch', (v, e, run, fx) => { for (let i = 0; i < 5; i++) { fx.burst(e.x + 3, e.y - 6 + i * 3.6, 22, HOT, 20, { life: .5, d: 3 }); fx.smoke(e.x + 3, e.y - 6 + i * 3.6, 6, DUST, 6, { w: 1.4, op: .6, d: 3 }); } });
when('handLetGo', (v, e, run, fx) => { fx.burst(e.x, e.y, 20, HOT, 13, { a: -PI / 2, arc: 1.2, life: .5, d: 1.5 }); fx.smoke(e.x, e.y, 5, DUST, 3, { w: .8, op: .5, d: 1.5 }); fx.chunks(e.x, e.y, 7, 6, .4); });
when('handTorn', (v, e, run, fx, cam) => {
  for (let i = 0; i < 5; i++) { fx.boom(e.x + R(-2, 8), e.y + R(-9, 5), R(1.6, 3), [3, 1.3, .4], { chunks: 12 }); fx.smoke(e.x + R(-3, 8), e.y + R(-9, 5), 4, DUST, 7, { w: 1.4, op: .5, life: 1.2, grow: 2 }); }
  cam.kick = 1;
});
// It goes into the cloud, a long way down. The cloud closes over it.
when('handCloud', (v, e, run, fx) => {
  const B = mine(v), p = B ? B.M.palm.position.clone().setFromMatrixPosition(B.M.palm.matrix) : fx.at(e.x, e.y, e.d), c = [.24, .56, .64], lit = [.8, .6, .42];
  for (let i = 0; i < 64; i++) { const a = R(0, 6.283), r = R(0, 30), q = p.clone(); q.x += Math.cos(a) * r; q.z += Math.sin(a) * r; q.y += R(-26, 6); fx.puff(q, new THREE.Vector3(Math.cos(a) * R(1, 6), R(1, 7), Math.sin(a) * R(1, 6)), i % 5 ? c : lit, R(3, 5), R(9, 17), .7, .55); }
});

// Borrowed by the pair in hands.js.
export { HOLE, COLD, spur, pierce, drum, shield, wheels, sleeve, Piston, Cable, WRIST };
