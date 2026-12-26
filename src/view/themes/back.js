import { THREE, U, hook } from '../shared.js';
import { THEMES } from '../hull.js';
import { MOODS } from '../sky.js';
import { Mesher, WARM, RED } from '../mesher.js';
import { when } from '../events.js';
import { sweep } from './ribs.js';
import { skyline } from './spires.js';
import { Rng, lerp, clamp, smooth, damp } from '../../core/math.js';
import { prepare } from '../ending.js';
import { LEG, SLAB, ankle, line, track } from '../../levels/shock.js';

// SHOCK. His back, seen by somebody running down it while it falls. The road is the ridge,
// plate after plate, and each plate hangs on its own bolts with the flank below it: that's
// what comes away behind you. Beyond it is only air, and in it the horizon tilts, the clouds
// go up past you, and there's ground.
MOODS.back = { sky: 'sky_dawn', near: '#22414d', far: '#cfa06c', glow: '#ffca80', key: '#ffdfa8', keyP: 3.5, hemi: ['#9cc0cc', '#4c3524'], hemiP: 1.35, rim: '#ffe0a8', rain: 0, wet: .1, fog: [34, 190, .86], expo: 1.22 };
const V3 = THREE.Vector3, R = (a, b) => a + (b - a) * Math.random(), DUST = [.5, .5, .46], SOOT = [.17, .13, .11], WHITE = [.86, .8, .7], AX = new V3(), UP = new V3(0, 1, 0);
// How it stands with the fall: x how far the sky has rolled, y metres fallen, z how dark and dusty, w how thick the cloud round us is.
const FALL = { value: new THREE.Vector4(0, 0, 0, 0) }, DEEP = 88;
const FREE = { bends: [], span: () => ({ x: 0, px: 0, pz: 0, c: 1, s: 0 }), mitre: (x, y, d, o) => o.set(x, y, d) }, free = (k = 1) => { const m = new Mesher(FREE); m.uvk = k; return m; };
const partAt = (L, x) => (L.parts.findLast(q => x >= q.x0) || L.parts[0]).name;

// ---- pieces ------------------------------------------------------------------
// Something that can come loose: built where it belongs, turned about its own middle.
function piece(H, ms, x, y, d, o) {
  const at = H.path.at(x, y, d, new V3()), g = new THREE.Group(); for (const m of [].concat(ms)) for (const c of [...m.build(H.mats, o).children]) { c.geometry.translate(-at.x, -at.y, -at.z); g.add(c); }
  g.position.copy(at); H.group.add(g); const s = H.path.span(x); return { g, at, x, y, d, c: s.c, s: s.s, th: s.th, r: Math.abs(Math.sin(x * 12.9898 + y * 4.1) * 43758.5453) % 1 };
}
// dx, dy, dd in hull space; turned about the line of sight and about the road.
const Q = new THREE.Quaternion();
function pose(q, dx, dy, dd, rz, rx) {
  q.g.position.set(q.at.x + dx * q.c + dd * q.s, q.at.y + dy, q.at.z - dx * q.s + dd * q.c);
  q.g.quaternion.setFromAxisAngle(AX.set(q.s, 0, q.c), rz); if (rx) q.g.quaternion.premultiply(Q.setFromAxisAngle(AX.set(q.c, 0, -q.s), rx));
}
// t seconds after it let go: first it tips, then it goes.
function away(q, t, ox = 0, oy = 0, oz = 0) { const k = q.r; q.g.visible = t < 2.6; if (!q.g.visible) return; const s = t * t; pose(q, ox - 1.2 * t, oy - .5 * t - 24 * s, (k > .5 ? 2 : -2.6) * t, oz + (.45 + .15 * k) * smooth(0, .5, t) + k * s * .5, k * .7 * t); }   // it tips at once and drops: a step in the road, or nobody sees that it's breaking

// The ribs his breath will take: from the moment he draws it (breathTell) they strain at their roots, and their edge isn't white any more. 0 to 1.
const leaving = (f, S, run) => { const at = S.breath?.at; return f.torn && f.live && at != null && run.time < at ? clamp(1 - (at - run.time) / 1.2, .01, 1) : 0; };
// ---- the road ------------------------------------------------------------------
// One scale of a hide. rx leans it back.
function scale(m, r, x, y, d, w, h, rz, rx, k, tint = 1, o = {}) {
  m.at(x, y, d, rz, 1, 0, rx); const a = w / 2, b = h / 2, n = Math.min(w, h) * .16;
  m.plate(k, [[-a + n, -b], [a - n, -b], [a, -b + n], [a, b - n * .4], [a - n * .5, b], [-a + n * .5, b], [-a, b - n * .4], [-a, -b + n]], -.7, 0, .17, { lift: (u, v) => -((u / a) ** 2) * w * .05 + (.5 - (v + b) / h) * .7, strips: 6, side: 'plate_dark', tint: tint * r.range(.86, 1.12), du: r.next(), dv: r.next(), ...o });
  // Its top edge, worn to the metal, with the low sun on it.
  if (o.worn) for (let i = 0; i < 6; i++) { const z = (u, v) => -((u / a) ** 2) * w * .05 + (.5 - (v + b) / h) * .7 + .02, X = a - n * .6, u0 = lerp(-X, X, i / 6), u1 = lerp(-X, X, (i + 1) / 6), v0 = b - .2 - o.worn * (.75 + .5 * Math.sin(i * 2.3 + x)), v1 = b - .2 - o.worn * (.75 + .5 * Math.sin(i * 2.3 + 2.3 + x)); m.poly('bone_plain', [[u0, v0, z(u0, v0)], [u1, v1, z(u1, v1)], [u1, b - .12, z(u1, b)], [u0, b - .12, z(u0, b)]], { hue: [2.1, 1.72, 1.02], tint: o.sun, shade: [.12, .12, 1, 1] }); }
  if (r.chance(.5)) for (const s of [-1, 1]) m.bolt(s * (a - n - .25), -b + .5, .26, .11); m.at();
}
// What you stand on: the same white edge on every part of him.
function deck(H, m, f, o = {}) {
  const wide = f.x1 - f.x0, y = x => lerp(f.y0, f.y1, (x - f.x0) / wide), xs = H.cuts(f.x0, f.x1, 2.6), deep = .95, back = o.back ?? -5.2, th = o.th ?? .85, k = o.k || 'plate', du = f.x0 * .137;
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1], ya = y(a), yb = y(b);
    m.poly('deck_calm', [[a, ya, deep - .1], [b, yb, deep - .1], [b, yb, back], [a, ya, back]], { shade: [1.35, 1.35, .55, .55], hue: o.hue });
    m.poly('trim_long', [[a, ya - .09, deep], [b, yb - .09, deep], [b, yb + .005, deep - .12], [a, ya + .005, deep - .12]], { uv: [[a / 12, .93], [b / 12, .93], [b / 12, 1], [a / 12, 1]], tint: 1.3 });
    m.poly(k, [[a, ya - th, deep - .3], [b, yb - th, deep - .3], [b, yb - .09, deep], [a, ya - .09, deep]], { tint: o.tint ?? 1.05, du });
    m.poly('plate_dark', [[a, ya - th, back], [b, yb - th, back], [b, yb - th, deep - .3], [a, ya - th, deep - .3]], { shade: [.3, .3, .8, .8] });
  }
  for (const [x, s] of [[f.x0, -1], [f.x1, 1]]) { const v = y(x), q = [[x, v - th, back], [x, v - th, deep - .3], [x, v - .02, deep - .05], [x, v, back]]; m.poly('plate_dark', s < 0 ? q : q.reverse(), { tint: 1.1 }); }
  return y;
}
// Where the road breaks off: torn plate, cable ends, and something still burning inside.
// sl: the slope of the scales it hangs on. They step back row by row (trim), and it with them.
function torn(H, m, x, y, s, r, tall = 13, sl = null) {
  const in_ = v => { if (sl === null) return 0; const k = clamp(Math.round((-v - 3.4) / TALL), 0, 2); return -s * (back(sl, s, k) + (-v - 3.4 - k * TALL) * Math.tan(-s * sl)); };   // and each row's edge leans, too
  if (H.nearBend(x, 2)) return; m.at(x, y, 0);
  for (let i = 0; i < 7; i++) { const v = -1.2 - r.range(0, tall), l = r.range(.4, 1.8), d = r.range(-3.4, .4), h = r.range(.5, 1.3), p = [[-s * .7, v - h, d], [s * l, v - h * r.range(-.2, .5), d + r.range(-.3, .3)], [-s * .7, v + h, d]]; for (const q of p) q[0] += in_(v); m.poly(r.chance(.6) ? 'plate_dark' : 'plate', s > 0 ? p : p.reverse(), { tint: r.range(.7, 1.3) }); }
  for (let i = 0; i < 4; i++) { const v = -1 - r.range(0, tall * .7), d = r.range(-2.6, .5), l = r.range(1.6, 5), e = s * r.range(.4, 1.5), o = in_(v); m.tube('bronze', [[-s * .5 + o, v, d], [e * .8 + o, v - .3, d], [e + o, v - l * .5, d], [e * .8 + o, v - l, d + r.range(-.4, .4)]], r.range(.05, .11), 5); }
  for (let i = 0; i < 3; i++) { const v = -1.8 - r.range(0, tall * .8); m.lamp(-s * .25 + in_(v), v, r.range(-1.5, -.2), .16, r.range(.4, 1), [1, .42, .12], r.range(2, 5)); }
  m.at();
}
// A knuckle of the spine behind the road. Where the road is broken, it's broken too.
function knuckle(m, mid, y, sl, wide, h, r, k, dim = 1) {
  const w = wide * 1.12; m.at(mid, y - .6, -8.4, sl); m.box('plate_dark', -w / 2, -9, -9, w / 2, h - .3, -.6, .5, { tint: .95 * dim });
  m.plate(k, [[-w * .5, -3], [w * .5, -3], [w * .5, h * .55], [w * .3, h], [-w * .34, h], [-w * .5, h * .6]], -1, .1, .3, { tint: r.range(.6, .8) * dim, du: r.next(), dv: r.next(), side: 'plate_dark' });
  if (r.chance(.45)) for (let i = 0; i < 4; i++) if (r.chance(.75)) m.lamp(-1 + i * .5, h * .4, .13, .2, .34, WARM, r.range(2, 4)); m.at();
}
// A place where the hide is gone: pipes, and light from further in.
function open(m, r, x, y, w, h, rz) { m.at(x, y, 0, rz); m.box('dark', -w / 2, -h / 2, -2.4, w / 2, h / 2, -1.2, .05); for (let i = 0; i < 5; i++) { const v = lerp(-h * .4, h * .4, i / 4) + r.range(-.2, .2); m.tube(r.chance(.5) ? 'bronze' : 'guts', [[-w * .55, v, -.6], [-w * .2, v + r.range(-.5, .5), -.2 + r.range(-.3, .3)], [w * .2, v + r.range(-.5, .5), -.3], [w * .55, v, -.6]], r.range(.1, .26), 7); } m.lamp(r.range(-1, 1), r.range(-.5, .5), -1.15, w * .5, .3, [1, .4, .1], 2.6); m.at(); }

// One tile gone: what lies under it. No light in there: orange is for what's in the way.
function gap(m, r, x, y, d, w, h, rz, rx) {
  m.at(x, y, d - .5, rz, 1, 0, rx); m.box('dark', -w / 2, -h / 2, -2.2, w / 2, h / 2, -1.3, .05);
  for (let i = 0; i < 6; i++) { const v = lerp(-h * .42, h * .42, i / 5) + r.range(-.2, .2); m.tube(r.chance(.6) ? 'bronze' : 'guts', [[-w * .56, v, -.9], [-w * .2, v + r.range(-.5, .5), -.6 + r.range(-.3, .3)], [w * .2, v + r.range(-.5, .5), -.7], [w * .56, v, -.9]], r.range(.12, .3), 7, { hue: [.55, .62, .74] }); }
  for (const s of [-1, 1]) if (r.chance(.7)) { const l = r.range(.8, 1.7), p = [[s * w * .5, -h * .4, -.2], [s * (w * .5 - l), -h * .1, 0], [s * w * .5, h * .3, -.2]]; m.poly('plate_dark', s > 0 ? p.reverse() : p, { tint: 1.1 }); } m.at();
}
// Where the road stops at a gap, every row of scales ends a little further back than the one above it. One that sticks out
// has a clean straight top, right where somebody who jumped short comes down: it looks like a ledge, and carries nobody.
// gapL, gapR: is there a gap at that end (see THEMES.back). Returns where the middle of this row is, and how wide it is.
// The rows lean with the road, so on the side it goes down to, the top corner of each one comes out by the slope.
const TALL = 5.2, back = (sl, s, k) => .15 + k * (.4 + 1.9 * TALL * .5 * Math.max(0, -s * sl));
function trim(f, x, w, k, sl) { let a = x - w / 2, b = x + w / 2; if (f.gapL) a = Math.max(a, f.x0 + back(sl, -1, k)); if (f.gapR) b = Math.min(b, f.x1 - back(sl, 1, k)); if (b - a < 1.7) { if (f.gapR) a = b - 1.7; else b = a + 1.7; } return [(a + b) / 2, b - a]; }
const DRESS = {
  // The top of the skull: ivory, the biggest scales he has.
  crown(H, m, f, r, y, mid, sl, wide) { for (let k = 0; k < 3; k++) { const [x, w] = trim(f, mid + (k % 2 ? 1.2 : -.8), wide * 1.12, k, sl); scale(m, r, x, y(mid) - 3.9 - k * 5.2, .5 + k * 1.5, w, 6.6, sl, -.1, r.chance(.7) ? 'enamel' : 'enamel_b', .92 - k * .12); } knuckle(m, mid, y(mid), sl, wide, r.range(1.2, 2.2), r, r.chance(.6) ? 'enamel_b' : 'plate'); },
  // Rust, row over row, with holes in it.
  neck(H, m, f, r, y, mid, sl, wide) { for (let k = 0; k < 3; k++) { const x = mid + (k % 2 ? .5 : -.4), v = y(mid) - 4.2 - k * 5.2; if (r.chance(.16)) open(m, r, x, v, wide, 5.4, sl); else { const [X, w] = trim(f, x, wide * 1.06, k, sl); H.scute(m, X, v, w, 6.4, .6 + k * 1.5, { rot: sl, tint: 1.05 - k * .16 }); } } knuckle(m, mid, y(mid), sl, wide, r.range(1.8, 3.6) + 1.2 * Math.sin(mid * .21), r, r.chance(.7) ? 'plate' : 'painted'); },
  // A town grown into his backbone: buttresses, galleries, tall windows with nobody left behind them.
  spine(H, m, f, r, y, mid, sl, wide) {
    const v = y(mid), a = wide / 2; m.at(mid, v, 0, sl * .5); m.box('plate_dark', -a, -13, -4.6, a, -.8, -1.1, .1, { tint: 1.35 });
    for (const s of [-1, 1]) { m.plate('plate', [[s * a - .55, -13], [s * a + .55, -13], [s * a + .38, -1], [s * a - .38, -1]], -1.4, .55, .16, { tint: 1.05, du: r.next() }); m.box('bronze', s * a - .5, -4.5, -1, s * a + .5, -4.1, .72, .06, { tint: 1.2 }); }
    const n = Math.max(1, Math.round(wide / 1.7)); for (let i = 0; i < n; i++) { const x = lerp(-a + 1, a - 1, n > 1 ? i / (n - 1) : .5), lit = r.chance(.62), q = r.range(1, 2.4), hue = lit ? [q, q * .56, q * .2] : [.05, .09, .1]; m.poly('glow', [[x - .3, -3.7, -1.05], [x + .3, -3.7, -1.05], [x + .3, -1.9, -1.05], [x, -1.35, -1.05], [x - .3, -1.9, -1.05]], { hue }); m.box('bronze', x - .5, -3.95, -1.1, x + .5, -3.75, -.7, .04, { tint: 1.1 }); }
    m.box('plate_dark', -a, -5.3, -1.2, a, -4.9, .5, .05, { tint: 1.5 }); for (const h of [.45, .85]) m.tube('bronze', [[-a, -4.9 + h, .42], [a, -4.9 + h, .42]], .035, 5); for (let x = -a + .3; x < a; x += 1.4) m.tube('bronze', [[x, -4.9, .42], [x, -4.05, .42]], .035, 5); if (r.chance(.7)) m.lamp(r.range(-a * .6, a * .6), -5.1, .52, .9, .1, WARM, 4);
    m.at(); for (let k = 0; k < 2; k++) { const [x, w] = trim(f, mid + (k ? .5 : -.4), wide * 1.06, k, sl * .5); H.scute(m, x, v - 8.6 - k * 5, w, 6, .4 + k * 1.4, { rot: sl * .5, tint: .85 - k * .15 }); }
    knuckle(m, mid, v, sl * .5, wide, r.range(1.4, 3), r, 'plate', .9);
  },
  // Tiles, each as big as a house, laid like a roof: it goes up behind you and down before you.
  // The sun stands low behind him: each tile is dark at its foot and lighter where it curves up, the rows below the
  // road lie in his own cool shadow, and only the topmost catches the light, one long edge all along his back.
  shell(H, m, f, r, y, mid, sl, wide) {
    const v = y(mid), w = wide * 1.1, bare = r.chance(.17) ? r.int(1, 2) : 0, tall = !bare && r.chance(.24); let d = .5, h = -.5;
    [1, 1.22, 1.4, 1.5].forEach((a, k) => { const c = Math.cos(a) * 5, s = Math.sin(a) * 5, x = mid + (k % 2 ? 1.6 : -.6) + r.range(-.35, .35), cool = k / 3, o = { hue: [lerp(1.04, .62, cool), lerp(1, .82, cool), lerp(.94, 1.12, cool)], fan: q => .36 + .2 * q };
      if (bare !== k) { m.at(x, v + h - s / 2 - .5, d + c / 2 - .85, sl, 1, 0, a - 1.571); m.poly('dark', [[-w * .535, -1.9, 0], [w * .535, -1.9, 0], [w * .535, 2.6, 0], [-w * .535, 2.6, 0]]); m.at(); }   // dark behind the seams: no daylight through his hide
      if (bare === k && k) gap(m, r, x, v + h - s / 2, d + c / 2, w * .94, 5, sl, a - 1.571); else { const two = tall && k === 1; scale(m, r, x, v + h - s / 2 - (two ? 2.4 : 0) + r.range(-.3, .3), d + c / 2 + (two ? .8 : r.range(0, .45)), w * r.range(1.06, 1.18), two ? 10.6 : 5.9, sl + r.range(-.045, .045), a - 1.571, two ? 'shell' : r.pick(['shell', 'shell', 'painted', 'plate']), [.70, .43, .26, .17][k], o); }
      d += c * .86; h -= s * .86; });
    m.at(mid, v, 0, sl); m.box('plate_dark', -w / 2, -1.6, -4.8, w / 2, -.5, .35, .08, { tint: 1.1 }); if (r.chance(.45)) for (let i = 0; i < 5; i++) m.lamp(-1 + i * .5, -1.1, .38, .26, .16, WARM, 4); m.at();
    const top = H.level.parts.find(q => q.name === 'shell').x0, on = clamp((mid - top - 3) / 26, 0, 1), rise = up => up * on - 4.2 * (1 - on);   // where he comes down on it nothing stands higher than the road: two people took those blocks for the landing place
    [[-6.6, .7, .95], [-10.6, 3.1, .62], [-16.4, 5, .34]].forEach(([q, up, a], k) => scale(m, r, mid + (k % 2 ? -1.6 : 1), v + rise(up) + r.range(-.25, .25), q, w * 1.12, 6.4 + k * 1.2, sl + r.range(-.03, .03), a - 1.571, r.pick(['shell', 'shell', 'painted', 'plate']), [.66, .5, .5][k], { hue: k === 2 ? [1.02, .92, .84] : [.84, .92, 1.04], fan: u => .4 + .2 * u + (k === 2 ? .12 * u * u : 0), worn: [0, .3, 1.25][k], sun: [0, .6, 1.9][k] }));
    if (r.chance(.4) && on > .5) { const q = r.range(2.6, 5.4); m.at(mid + r.range(-1.5, 1.5), v + 5.6, -18.4, sl); m.tube('bone_plain', [[0, -1, 0], [-q * .12, q * .4, 0], [-q * .4, q * .8, 0], [-q * .85, q, 0]], u => lerp(q * .17, .03, u ** .8), 8, { hue: [.42, .40, .44] }); m.at(); }   // spines, dark against the sky: the tail's comb begins here
  },
  // Ring after ring, thinner and thinner, and a comb of spikes along the top.
  tail(H, m, f, r, y, mid, sl, wide) {
    const L = H.level, p = L.parts.at(-1), u = clamp((mid - p.x0) / (L.tip.x - p.x0), 0, 1), rad = lerp(6.6, 2.6, u), v = y(mid); m.at(mid, v - .75 - rad, -2.1, sl); const a = wide / 2;
    m.lathe('plate_dark', [[rad * .86, -a - .1], [rad * .86, a + .1]], 22, { axis: 'x', tint: 1.2 }); m.lathe(r.chance(.86) ? 'plate' : 'painted', [[rad * .84, -a + .15], [rad, -a + .5], [rad * 1.03, 0], [rad * .98, a - .7], [rad * .84, a - .3]], 22, { axis: 'x', tint: 1.05 }); m.lathe('bronze', [[rad * .86, a - .3], [rad * .93, a - .22], [rad * .93, a + .02], [rad * .86, a + .1]], 22, { axis: 'x', tint: 1.1 });
    for (let i = 0; i < 6; i++) { const q = .25 + i * .3; m.at(mid - a * .55, v - .75 - rad + Math.cos(q) * rad * 1.01, -2.1 + Math.sin(q) * rad * 1.01, sl, 1, 0, q - 1.571); m.bolt(0, 0, 0, .13); }
    for (const [q, z] of [[-.3, 1], [.32, .72]]) { const h = lerp(5.6, 2, u) * z; m.at(mid + q * wide, v - .5, -5.4, sl); m.tube('bone_plain', [[0, 0, 0], [-h * .1, h * .4, -.1], [-h * .38, h * .78, -.1], [-h * .85, h, 0]], u2 => lerp(h * .17, .03, u2 ** .8), 9); m.lathe('bronze', [[h * .2, -.1], [h * .24, .1], [h * .17, .5]], 12, { axis: 'y', tint: 1.1 }); m.at(); }
  },
};
// A rib, as the sheet has it: from the backbone up over the top, and down in front in one long
// sickle. The pale stretch between the clamps is floor, a step of its own on top of the rib: that comes up steeply from
// below and goes on behind the plate, straight back to the spine. Nothing beside the plate is as high as the plate, or it looks as if it carried.
function sickle(H, m, f) {
  const c = free(), walk = [], y = deck(H, m, f, { k: 'bone', th: .5, back: -3.1, hue: [1.3, 1.26, 1.14], tint: 1.5 }), at = (x, h, d, w, t, dim) => ({ p: H.path.at(x, h, d, new V3()), w, h: t, dim }), n = 5;
  for (let i = 0; i <= n; i++) { const x = lerp(f.x0 + .1, f.x1 - .1, i / n); walk.push(at(x, y(x) - .16, -1.12, 1.9, 1.7, 1)); } walk.forEach(q => { q.up = UP; q.side = new V3(H.path.span(f.x0).s, 0, H.path.span(f.x0).c); }); sweep(c, 'bone', walk, { tint: 1.1, uvk: .8 });
  const arc = K => { const C = new THREE.CatmullRomCurve3(K.map(k => new V3(k[0], k[1], k[2]))), N = 16; return Array.from({ length: N + 1 }, (_, i) => { const u = i / N, v = C.getPointAt(u), j = u * (K.length - 1), a = K[Math.floor(j)], b = K[Math.min(K.length - 1, Math.floor(j) + 1)], e = j % 1; return at(v.x, v.y, v.z, lerp(a[3], b[3], e), lerp(a[4], b[4], e), 1); }); };
  const X = f.x0, Y = f.y0, Z = f.x1, W = f.y1;
  sweep(c, 'bone', arc([[X - 3.4, Y - 28, .4, .08, .1], [X - 6, Y - 21.5, .6, .55, .7], [X - 6.4, Y - 14, .2, 1, 1.3], [X - 4, Y - 7.8, -.4, 1.35, 1.6], [X - .4, Y - 3.7, -1, 1.5, 1.6], [X + 2.9, Y - 1.2, -1.15, 1.5, 1.3]]), { tint: .36, hue: [.7, .86, 1.12], uvk: .8, lift: .6 });
  if (f.stub) { for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, q = .5 + .5 * Math.sin(i * 2.4); m.at(Z - .3, W - 1 + Math.sin(a) * .45, -1.2 + Math.cos(a) * .5, -.2); m.poly('bone', [[0, -.3, -.2], [.5 + q * .9, 0, 0], [0, .3, .2]], { tint: 1.2 }); } m.at(); } else sweep(c, 'bone', arc([[Z - 3, W - 1.5, -1.6, 1.5, 1.2], [Z - 2.7, W - 2.1, -4.6, 1.5, 1.4], [Z - 1.7, W - 2.2, -8.4, 1.5, 1.6], [Z + .4, W - 1.2, -12.6, 1.7, 1.9]]), { tint: .3, hue: [.7, .86, 1.12], uvk: .8, lift: .6 });
  for (const [x, h] of [[X + .25, y(X) - .1], [Z - .25, y(Z) - .1]]) { m.at(x, h, 0); m.box('bronze', -.26, -1.95, -3.2, .26, .02, 1.04, .1, { tint: 1.3 }); m.bolt(0, -.55, 1.04, .12); m.bolt(0, -1.35, 1.04, .12); m.at(); }
  return c;
}

// The slope the plate goes down: the same tiles, without an edge anywhere, because nobody stands here.
function slope(H, r) {
  const L = H.level, S = L.slab, out = [], n = Math.ceil((S.rim - S.x0) / 6), w = (S.rim - S.x0) / n;
  for (let i = 0; i < n; i++) { const mid = S.x0 + w * (i + .5), v = track(S, mid) - .8, sl = Math.atan2(track(S, mid + 3) - track(S, mid - 3), 6), m = H.batch(); DRESS.shell(H, m, null, r, () => v, mid, sl, w); scale(m, r, mid, v + .1, -2.2, w * 1.1, 8.2, sl, -1.571, i % 3 ? 'shell' : 'painted', .55, { fan: q => .6 + .14 * q }); if (i === n - 1) torn(H, m, S.rim, track(S, S.rim) - .6, 1, r, 11); out.push(piece(H, m, mid, v, -2)); }
  return out;
}
// Two pieces of one plate: the back one goes on the way.
function sled(H, r) {
  const S = H.level.slab, top = x => S.y0 + S.m * (x - S.x0), cut = S.x0 + SLAB.w - SLAB.short, sl = Math.atan(S.m), part = (a, b, back) => { const f = { x0: a, x1: b, y0: top(a), y1: top(b), look: 'plate' }, m = H.batch(), mid = (a + b) / 2; deck(H, m, f, { k: 'enamel', th: .95, back: -4.6, tint: 1.25 });
    scale(m, r, mid, top(mid) - .5, .1, (b - a) * 1.02, 2.6, sl, -.95, 'enamel', 1.3); for (let x = a + .8; x < b - .4; x += 1.5) { m.at(x, top(x) - .4, .74, sl); m.bolt(0, 0, 0, .1); } m.at(); const e = back ? a : b, s = back ? -1 : 1;
    for (let i = 0; i < 6; i++) { const d = r.range(-4.2, .6), l = r.range(.5, 1.5); const p = [[-s * .4, -.62, d], [s * l, -.5 + r.range(-.2, .1), d + .3], [-s * .4, -.12, d]]; m.at(e, top(e), 0, sl); m.poly('plate_dark', s > 0 ? p : p.reverse(), { tint: 1.3 }); } if (back) for (let i = 0; i < 3; i++) m.tube('bronze', [[0, -.3, -3.4 + i * 1.8], [-1.6, -.5, -3.2 + i * 1.8], [-3.2 - i * .5, -.2, -3.3 + i * 1.8]], .07, 5, { tint: 1.3 }); m.at();
    // Its front has rolled up as it dug in: a prow. So one sees that it's going somewhere, and that he's standing on it.
    if (!back) { m.at(b, top(b), 0, sl); m.plate('enamel', [[-1.5, -.55], [.3, -.3], [1.35, .45], [1.75, 1.5], [1.6, 2.35], [1.36, 2.3], [1.4, 1.5], [1.02, .72], [.1, .1], [-1.5, .04]], -4.3, .7, .06, { tint: 1.3, side: 'plate_dark' }); for (let i = 0; i < 5; i++) m.bolt(.2 + i * .28, -.1 + i * i * .06, .72, .08); m.at(); }
    return Object.assign(piece(H, m, mid, top(mid), -1.5), { half: (b - a) / 2 }); };
  return [part(S.x0, cut, true), part(cut, S.x0 + SLAB.w, false)];
}
// A torn fin, straight up out of the shell; a mast that has come down across the way. Both light up when they're next.
function hurdles(H, r) {
  return H.level.slab.marks.map(q => { const m = H.batch(), S = H.level.slab;
    if (q.k === 'fin') { // a tile that has sprung up, its torn edge towards you
      const sl = Math.atan2(track(S, q.x + 3) - track(S, q.x - 3), 6); for (const [d, w, h, back] of [[-.35, 1.5, 0, 0], [-1.9, 1.5, .55, .25], [-3.5, 1.6, .2, -.2], [-5.2, 1.7, .9, .4]]) { m.at(q.x + back, q.y + h, d, sl * .6); m.plate(d > -1 ? 'shell' : 'plate', [[-.2, -.7], [.12, -1.3], [.5, -2.6], [3.6, -2.9], [4.1, -2.1], [2.5, -.95], [.95, -.2], [.1, 0], [-.12, -.06]], 0, w, .12, { tint: d > -1 ? 1.5 : 1.1, side: 'plate_dark', du: r.next(), dv: r.next() }); }
      for (let i = 0; i < 4; i++) { m.at(q.x + .1, q.y - .5 - i * .35, r.range(-3, 1)); m.poly('plate_dark', [[-.45 - r.next() * .4, .1, 0], [.1, -.2, 0], [.1, .22, 0]], { tint: 1.5 }); } m.at(); }
    else { m.at(q.x, q.y + 10.6, -.4, Math.PI); steeple(m, 13.6, r, { w: 1.05, dim: true }); m.at(q.x, q.y, 0); m.lathe('plate_dark', [[.05, -.02], [.34, .5], [.62, 2.4], [.8, 4.2]], 7, { axis: 'y', tint: 1.7 }); for (const x of [-1.5, 1.5]) m.tube('bronze', [[x, 11.4, -.6], [x * 1.3, 18, -1.6], [x * 2.4, 30, -5]], .15, 6, { tint: 1.4 }); m.at(); }
    return Object.assign(piece(H, m, q.x, q.y, 0), { k: q.k }); });
}

// ---- what stands on it -----------------------------------------------------------
// A steeple: a stepped shaft, thin ones round its foot, a needle. They stand along the ridge from his crown to his tail.
function steeple(m, h, r, o = {}) {
  const w = o.w || h * .062, P = [], n = 5; let y = 0; const shaft = h * .74;
  m.box('plate_dark', -w * 2, -2.6, -w * 2, w * 2, h * .05, w * 2, .12, { tint: 1.1 }); m.box('bronze', -w * 2.15, h * .05, -w * 2, w * 2.15, h * .05 + .22, w * 2.15, .05, { tint: 1.1 });
  for (let i = 0; i < n; i++) { const a = w * lerp(1.35, .52, i / n), b = shaft * (.3 - i * .05); P.push([a, y], [a * .9, y + b * .86], [a * 1.14, y + b * .88], [a * 1.14, y + b]); y += b; }
  const k = shaft / y; m.lathe(o.k || 'plate_dark', P.map(([a, b]) => [a, b * k]), 8, { axis: 'y', tint: 1.55, hue: [1.12, 1, .9] });
  for (let i = 0, b = 0; i < n; i++) { const t = shaft * (.3 - i * .05) * k, a = w * lerp(1.35, .52, i / n); b += t; m.lathe('bronze', [[a * 1.1, b - t * .12], [a * 1.24, b - t * .1], [a * 1.24, b - t * .03], [a * 1.05, b]], 8, { axis: 'y', tint: 1.15 }); if (i < 4 && r.chance(.85)) for (const x of [-.32, .32]) if (r.chance(.8)) m.lamp(x * a, b - t * .52, a * .97, a * .24, t * .3, WARM, r.range(1.6, 4)); }
  m.tube('bronze', [[0, shaft - .2, 0], [0, shaft + h * .12, 0], [0, h, 0]], u => lerp(w * .4, .03, u), 6);
  for (const [x, d, q] of [[-1.7, .9, .46], [1.7, .9, .4], [-1.5, -1.2, .52], [1.5, -1.2, .44]]) { const t = h * q * r.range(.8, 1.15); m.tube('plate_dark', [[x * w, 0, d * w], [x * w, t * .62, d * w], [x * w * .96, t, d * w]], u => lerp(w * .34, .02, u ** 1.4), 6); m.lathe('bronze', [[w * .4, 0], [w * .4, .25]].map(([a, b]) => [a, b + t * .3]), 6, { axis: 'y' }); }
  for (const y0 of [h * .05 + .7, h * .05 + 1.15]) m.tube('bronze', [[-w * 2.1, y0, w * 2.05], [w * 2.1, y0, w * 2.05]], .035, 5);
  m.lamp(0, h * .985, w * .1 + .08, .26, .26, RED, o.dim ? 3 : 6);
}
// The ones that come down across a hole: a lattice mast. It stands along +y; the side at -x is a gangway, and lying down that's the road.
function mast(m, h, r, blunt) {   // blunt: no spike on it, for the one that comes down in front of his face
  const W = 2.5, d0 = -2.9, d1 = .75, n = Math.round(h / 2.5), at = i => h * i / n; m.box('deck_calm', -.02, 0, -3.2, .2, h, .85, .04, { tint: 1.25 }); m.box('trim_long', -.06, 0, .74, .16, h, .95, .03, { tint: 2.6 });
  for (const d of [d0, d1]) m.tube('plate_dark', [[W, 0, d], [W, h, d * .8]], .2, 7); for (const d of [d0, d1]) m.tube('plate_dark', [[.3, 0, d], [.3, h, d]], .2, 7);
  for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1), s = i % 2; m.tube('bronze', [[s ? .3 : W, a, d1], [s ? W : .3, b, d1]], .13, 6); m.tube('plate_dark', [[s ? W : .3, a, d0], [s ? .3 : W, b, d0]], .13, 6); m.box('plate_dark', .1, b - .18, d0 - .1, W + .25, b + .18, d1 + .14, .05, { tint: 1.4 }); if (i % 3 === 1) { m.box('plate', .45, a + .3, d1 - .6, W - .2, b - .35, d1 + .12, .07, { tint: r.range(.9, 1.15), du: r.next() }); m.lamp(1.2, (a + b) / 2, d1 + .15, .34, .9, WARM, 3.4); } }
  if (blunt) { m.box('plate_dark', .1, h - .1, d0 - .1, W + .25, h + .35, d1 + .14, .08, { tint: 1.5 }); m.lamp(1.3, h + .5, .3, .34, .34, RED, 6); return; }
  m.tube('plate_dark', [[1.2, h, -1], [1.3, h + 1.6, -1], [1.35, h + 4.4, -1]], u => lerp(.8, .04, u), 7); for (const x of [.3, W]) m.tube('bronze', [[x, h - .2, .5], [x, h + 2, .5]], u => lerp(.18, .02, u), 6); m.lamp(1.3, h + 1.2, -.1, .34, .34, RED, 6);
}
// One of his legs, kicked up beside him as he goes down: first the claws, then the ankle, then ninety metres of shank. It has to be
// a foot at first sight, or it's one more tower. Four toes that open and clench (curl) and hang when it's over.
const TOES = [[3.4, 1.6, 3.4, .1, 1], [4.2, .6, -.6, -.04, 1.16], [3.2, -.4, -4.4, -.2, .94], [-4.2, .4, .6, Math.PI + .12, .72]];   // x, y, d, angle, size
function shank(H) {
  const m = free(.6), r = new Rng(5), g = new THREE.Group();
  for (let i = 0; i < 8; i++) { const a = -5 - i * 10.6, w = 4.2 + Math.min(3, i * 1.1), ivory = i % 3 === 0; m.box('plate_dark', -w * .74, a - 10.8, -4.4, w * .74, a + .6, 1.6, .5, { tint: 1.1 }); m.plate(ivory ? 'enamel' : 'plate', [[-w, a - 8.6], [-w * .2, a - 11], [w, a - 8.6], [w * 1.08, a - .6], [w * .2, a + 1.8], [-w * 1.08, a - .6]], 1, 3.4, .7, { tint: ivory ? 1.15 : 1, du: r.next(), side: 'plate_dark' }); if (i > 1) for (let k = 0; k < 4; k++) if (r.chance(.6)) m.lamp(w * .55, a - 2 - k * 1.7, 3.6, .7, .9, WARM, 4); }
  for (let i = 0; i < 3; i++) m.tube('bronze', [[2.2 + i * .8, 0, 2.6], [3.4 + i * .8, -16, 3.6], [5.4 + i * .6, -44, 3]], .26, 6);
  m.plate('enamel', [[-3.9, -.6], [-2.6, -4.6], [-.4, -7.2], [2.3, -4.1], [3.7, .4], [2.9, 3.0], [-1.1, 3.7], [-3.1, 2.6]], 3.4, 5, .7, { tint: 1.2, side: 'plate_dark' }); m.hub('plate', 4.6, { depth: 4.4 }); m.plate('enamel', [[-1.6, 1.4], [3, 2], [6.4, .4], [5.6, 3.6], [1.6, 5.2], [-3, 3.4], [-5.6, -1.4]], -4.6, 4.4, .6, { tint: 1.15, side: 'plate_dark' }); g.add(m.build(H.mats, { cast: false }));   // the ankle, and the instep over it
  const toes = TOES.map(([x, y, d, a, k]) => { const root = new THREE.Group(), tip = new THREE.Group(), p = free(.6), c = free(.6);
    p.hub('bronze', 1.9, { depth: 1.7 }); p.plate('plate', [[-.6, -1.7], [8, -1.5], [9, 0], [8, 1.7], [.4, 2.3]], -1.7, 1.7, .5, { tint: 1.1, side: 'plate_dark' }); p.plate('enamel', [[.6, .9], [7.4, .7], [8.4, 1.9], [3.6, 3.1], [.2, 2.7]], -1.3, 1.9, .4, { tint: 1.2, side: 'plate_dark' });
    c.hub('bronze', 1.5, { depth: 1.9 }); c.plate('plate', [[-.4, -1.3], [4.4, -1.1], [5, 1.1], [0, 1.6]], -1.4, 1.4, .4, { tint: 1.1, side: 'plate_dark' }); c.plate('bone', [[3.6, -1.3], [7.4, -1.9], [10.6, -4], [12.6, -7.2], [11.8, -2.6], [8.6, .7], [4, 1.5]], -.9, .9, .4, { tint: 1.7 });
    root.add(p.build(H.mats, { cast: false })); tip.add(c.build(H.mats, { cast: false })); tip.position.x = 8.6; root.add(tip); root.position.set(x, y, d); root.scale.set(k, a > 1 ? -k : k, k); g.add(root); return { root, tip, a, back: a > 1 }; });
  // What's left of the copy that flew into it: head, legs, and both arms on the same side.
  const man = new THREE.Shape([[-.3, 1.2], [-.42, 1.5], [-.2, 1.85], [.2, 1.85], [.42, 1.5], [.3, 1.2], [.6, 1.12], [1.7, 1.75], [1.9, 1.45], [.72, .72], [.68, .45], [1.8, .2], [1.75, -.15], [.6, -.05], [.5, -.5], [1.0, -1.7], [.6, -1.85], [.05, -.75], [-.5, -1.85], [-.9, -1.7], [-.5, -.5], [-.6, 1.0]].map(p => new THREE.Vector2(...p)));
  // A dent, not a sign: crooked, and the enamel has cracked all round it.
  const print = new THREE.Group(), dark = new THREE.MeshBasicMaterial({ color: '#21130c', side: THREE.DoubleSide, transparent: true, opacity: .82 }), crack = [[.3, 2.25, 1.5, .05], [-.75, 1.9, 1.7, .06], [-1.1, .5, 2.0, .06], [-1.3, -1.3, 1.3, .05], [.2, -2.3, 2.6, .06], [2.2, -.3, 1.1, .05]].map(([x, y, l, w]) => { const a = Math.atan2(y, x), c = Math.cos(a), n = Math.sin(a), k = l * .5, b = .22 * (x > 0 ? 1 : -1), v = (u, q) => new THREE.Vector2(x + c * u - n * q, y + n * u + c * q); return new THREE.Shape([v(0, -w), v(k, b - w * .6), v(l, b * .2), v(k, b + w * .5), v(0, w)]); });
  print.add(new THREE.Mesh(new THREE.ShapeGeometry([man, ...crack]), dark)); print.position.set(-.55, -2.5, 5.04); print.rotation.z = -.16; print.scale.set(1.12, 1.08, 1); g.add(print);
  g.visible = false; g.traverse(o => { o.frustumCulled = false; }); H.group.add(g); return { g, print, toes, curl(u) { for (const q of toes) { q.root.rotation.z = q.a + (q.back ? 1 : -1) * u * .75; q.tip.rotation.z = -u * 1.05; } } };
}

// ---- the lungs -----------------------------------------------------------------
// Fire in cells, as on the sheet. lit: 1 burning, 0 gone. Each goes out on its own.
function lung(H, x, y, d, a, b, c, seed) {
  const mb = H.mats.get('membrane'), lit = { value: 1 }, mat = hook(new THREE.MeshStandardMaterial({ map: mb.map, normalMap: mb.normalMap, roughness: .8, metalness: 0, vertexColors: true, color: '#8a4a3a' }), Object.assign(s => {
    s.uniforms.uLit = lit; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vOut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vOut = normalize(normalMatrix * normal);');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uLit; varying vec3 vAt; varying vec3 vOut;
      vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5); }
      vec2 cell(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = h2(i + g); o = .5 + .38 * sin(uTime * .8 + 6.28 * o); float d = length(g + o - f); if (d < a) { b = a; a = d; } else b = min(b, d); } return vec2(a, b - a); }
      void main() {`)
      .replace('#include <opaque_fragment>', `{ vec2 q = vec2(vAt.x + vAt.z * .6, vAt.y - vAt.z * .35); vec2 k = cell(q * .85), l = cell(q * 2.1 + 4.); float face = pow(clamp(dot(normalize(vOut), normalize(vViewPosition)), 0., 1.), .9), heart = smoothstep(.75, .05, k.x), vein = smoothstep(.0, .13, k.y) * (.7 + .3 * smoothstep(.0, .16, l.y)), pulse = .82 + .18 * sin(uTime * 1.7 + q.x * .25 + q.y * .4);
        vec3 hot = mix(vec3(.42, .045, .008), mix(vec3(1.35, .26, .025), vec3(2.7, 1.02, .2), heart * heart), vein); outgoingLight = outgoingLight * .35 + hot * face * uLit * pulse; outgoingLight += vec3(.5, .04, .005) * (1. - vein) * face * (1. - uLit) * .35; }\n#include <opaque_fragment>`); }, { key: 'dyingLung' }));
  const g = new THREE.Group(), m = free(), r = new Rng(seed), P = [], RR = 22, S = 32, f = r.range(0, 6);
  for (let i = 0; i <= RR; i++) { const v = i / RR * Math.PI - Math.PI / 2, row = []; for (let j = 0; j <= S; j++) { const q = j / S * Math.PI * 2, k = (1 + .07 * Math.sin(q * 4 + f + v * 3) - .09 * Math.abs(Math.sin(v * 3 + f))) * Math.cos(v) ** .8; row.push([Math.cos(q) * a * k, Math.sin(v) * b, -Math.sin(q) * c * k]); } P.push(row); }
  m.grid('membrane', P, { wrap: true, uv: (i, j) => [j / S * 4, i / RR * 2], shade: () => 1 }); g.add(m.build({ get: () => mat }, { cast: false }));
  H.path.at(x, y, d, g.position); g.rotation.y = H.path.heading(x); H.group.add(g); return { g, x, y, d, lit, a, on: 1, t: 0 };
}

// ---- sky -----------------------------------------------------------------------
function heavens(H) {
  const sky = H.view.sky, g = new THREE.Group(); H.group.add(g);
  const u = { a: { value: sky.map('sky_dawn') }, b: { value: sky.map('sky_storm') }, t: { value: sky.map('last_city') }, g1: { value: sky.map('plain_far') }, g2: { value: sky.map('plain_near') }, f: FALL, F: { value: new V3(0, 0, -1) }, alt: { value: 900 }, near: U.fogNear, far: U.fogFar, time: U.time, city: { value: -H.path.faceHeading(H.path.faces.length - 1) + .2 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(560, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
    fragmentShader: `varying vec3 w; uniform sampler2D a, b, t, g1, g2; uniform vec4 f; uniform vec3 F, near, far; uniform float alt, time, city;
      float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float ns(vec2 p){ vec2 i = floor(p), q = fract(p); q = q * q * (3. - 2. * q); return mix(mix(h1(i), h1(i + vec2(1., 0.)), q.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), q.x), q.y); }
      // The plain of the ending (studio/ending/gen: plain, morning), from above and in this light: grass in waves before the wind, the river, and his own footprints, the way he came, full of water.
      // Two paintings: one for far away and one for close by. p: where on the ground, d: how far, gx gy: how much of it one pixel covers, W: the sky that lies in the water.
      vec3 land(vec2 p, float d, vec2 gx, vec2 gy, vec3 W){
        vec2 c = vec2(cos(city), sin(city)), x = vec2(c.y, -c.x), q = vec2(dot(p, c), dot(p, x)), a1 = vec2(dot(gx, c), dot(gx, x)), a2 = vec2(dot(gy, c), dot(gy, x));   // q.y runs towards the sun
        float n = ns(q * .0085), big = ns(q * .0019 + 4.), by = exp(-d / 330.);
        vec3 G = mix(textureGrad(g1, q / 310., a1 / 310., a2 / 310.).rgb, textureGrad(g1, q / 870. + .37, a1 / 870., a2 / 870.).rgb, smoothstep(.3, .7, n));   // two sizes, so nobody sees it repeat
        G = mix(G, mix(textureGrad(g2, q / 58., a1 / 58., a2 / 58.).rgb, textureGrad(g2, q / 143. + .61, a1 / 143., a2 / 143.).rgb, smoothstep(.35, .65, ns(q * .031))), by * .85);
        G *= vec3(1.75, 1.36, 1.0) * mix(.58, 1.28, big) * (1. + .5 * by * (ns(vec2(q.x * .012, q.y * .034 - time * .5)) - .5));
        float rv = abs(q.x * .0034 + sin(q.y * .0026) * .9 + sin(q.y * .0091) * .22 - .5 + .012 * ns(q * .06)); G *= 1. - .6 * smoothstep(.085, .056, rv); G = mix(G, W * (.86 + .2 * ns(q * vec2(.05, .3) + time * .3)), smoothstep(.053, .047, rv));
        vec2 s = vec2(q.x, q.y / 210.); float side = step(.5, fract(s.y * .5)) * 2. - 1.; vec2 o = vec2(q.x - 730. - side * 66., (fract(s.y) - .5) * 210.), h = abs(o); float hex = max(h.y, h.y * .5 + h.x * .866), in_ = smoothstep(42.6, 41.4, hex), wall = smoothstep(35.4, 36.4, max(o.y, o.y * .5 + h.x * .866));   // the far bank is the one you see
        hex += 5. * (ns(q * .11) - .5); G = mix(G, vec3(.060, .046, .022) * (.6 + .9 * ns(q * .5)), .85 * smoothstep(51., 45., hex)); G *= 1. - .3 * smoothstep(66., 48., hex); G = mix(G, mix(W * .92, vec3(.040, .030, .016) * (.6 + .9 * ns(q * vec2(.7, .1))), wall), in_);
        return mix(G, vec3(1.0, .66, .34), .26 * smoothstep(.55, .95, ns(vec2(q.x * .0011, q.y * .0052) + 11.)) * (1. - by)); }   // mist, in long low banks
      void main(){ vec3 r = normalize(w - cameraPosition); float c = cos(f.x), s = sin(f.x); r = r * c + cross(F, r) * s + F * dot(F, r) * (1. - c);   // the world leans, not you
        float e = r.y / length(r.xz), az = atan(r.x, -r.z), an = az / 6.2832; vec2 q = vec2(an * 2. + .3, clamp(.402 + (e > 0. ? e * 1.15 : e * .8), .004, .996));
        vec3 A = texture2D(a, q, -1.).rgb, B = texture2D(b, q, -1.).rgb; B = mix(B, vec3(dot(B, vec3(.4, .5, .1))) * mix(vec3(1.62, 1.08, .62), vec3(.50, .92, 1.0), smoothstep(.05, .27, e)), .78) * 1.12;   // gold where it meets the land, and still blue above
        vec3 C = mix(A, B, f.z); float haze = exp(-abs(e) * 9.); C = mix(C, far * 1.02, haze * mix(.25, .8, f.z));
        float d = alt / max(.003, -r.y); vec2 P = cameraPosition.xz + r.xz * d, gx = dFdx(P), gy = dFdy(P);   // out here: inside an if nobody knows how big a pixel is
        if (f.z > 0.) { float to = mod(az - city + 3.14159, 6.28318) - 3.14159, sun = length(vec2(to - .07, (e - .035) * 1.1)), under = smoothstep(.35, .9, f.z);
          C += (vec3(1.5, .78, .26) * exp(-sun * 5.5) * .75 + vec3(3., 1.9, .8) * smoothstep(.062, .054, sun)) * under * step(0., e);
          // The last city, the small round one with the wall: the same that one sees far below before the shot, and in front of him in the morning (studio/tex/masters/last_city).
          // Its tower stands in the sun. It gets bigger the lower you are.
          float big = mix(1.25, .62, smoothstep(60., 700., alt)), X = (to - .066) / big, Y = (e + .006 * big) / big; vec2 at = vec2(X / .27 + .503, (Y + .004) / 0.0543); vec4 K = texture2D(t, clamp(at, .002, .998)); float town = K.a * step(abs(at.x - .5), .498) * step(abs(at.y - .5), .498);
          for (int i = 0; i < 3; i++) { float j = float(i), q0 = i < 1 ? -.049 : (i < 2 ? .026 : .047), up = Y - (i < 1 ? .020 : .024); if (up > 0.) { float wv = q0 + up * .42 + .005 * sin(up * 80. - time * .7 + j * 2.), sm = smoothstep(.0013 + up * .12, 0., abs(X - wv)) * exp(-up * 24.); C = mix(C, vec3(1.05, .72, .46), sm * .45 * under); } }
          // The sun stands behind it: dark against the light, and here and there a window. Nothing in it burns: it's still there in the morning.
          vec2 wi = at * vec2(170., 34.); float lit = step(.955, h1(floor(wi) + 3.)) * smoothstep(.34, .16, max(abs(fract(wi.x) - .5), abs(fract(wi.y) - .5))) * step(.2, at.y) * step(at.y, .62) * K.a;
          vec3 T = mix(vec3(.050, .028, .016), K.rgb * vec3(.95, .62, .40), .34) + vec3(.62, .34, .12) * lit;
          float mask = town * under * .96;
          if (e < 0.) { vec3 W = texture2D(b, vec2(q.x, clamp(.402 - e * .9, .004, .996)), -1.).rgb; W = mix(W, vec3(dot(W, vec3(.4, .5, .1))) * vec3(1.3, 1.1, .85), .3); W = mix(W, far * 1.3, exp(e * 5.5) * .85) * 2.; vec3 G = land(P, d, gx, gy, W); G = mix(G, far * .92, 1. - exp(-d / 2300.)); C = mix(C, G, under); } C = mix(C, T, mask); }
        C = mix(C, mix(vec3(.86, .80, .70), vec3(.72, .54, .36), f.z), f.w); gl_FragColor = vec4(C, 1.); }` }));
  dome.renderOrder = -10; dome.frustumCulled = false; g.add(dome);
  const r = new Rng(41), cards = [], TALL = 230, take = (k, w, h, o) => { const c = sky.card(k, w, h, 0, 0, 0, o); sky.group.remove(c.g); sky.cards.pop(); g.add(c.g); return c; };
  for (let i = 0; i < 46; i++) { const far = i / 46, D = lerp(300, 40, far ** .8), w = lerp(190, 48, far) * r.range(.8, 1.3), n = 1 + i % 4, asp = [.274, .333, .142, .247][n - 1], c = take('cloud_' + n, w, w * asp * 1.25, { op: lerp(.8, .5, far), haze: .12, tint: '#fff3dc' }); c.g.renderOrder = -9 + far; cards.push(Object.assign(c, { D, a: r.range(-1.2, 1.2), y0: r.range(0, TALL), v: r.range(.4, 1.6), far })); }
  H.live.push((run, t, dt, cam) => {
    sky.dome.visible = false; for (const c of sky.cards) c.g.visible = false; const p = cam.c.position, f = FALL.value; dome.position.copy(p);
    u.F.value.set(-Math.sin(cam.head), 0, -Math.cos(cam.head)); const off = run.level.off || 0; u.alt.value = Math.max(46, 940 - f.y * 1.24) * lerp(1, .45, smooth(0, LEG.off, off) ** 1.5);
    const tilt = (g, a, D, y) => { g.position.set(p.x - Math.sin(a) * D, p.y + y + Math.sin(f.x) * Math.sin(a - cam.head) * -D * .8, p.z - Math.cos(a) * D); g.quaternion.copy(cam.c.quaternion); g.rotateZ(f.x); };
    for (const c of cards) { // they stand in the air, and we go down past them
      const y = ((c.y0 + f.y * (.55 + .45 * c.far)) % TALL + TALL) % TALL - TALL / 2; c.a -= c.v * dt * .8 / c.D; const h = cam.head + c.a + (cam.x * -.3 / c.D) % 2.4, a = ((h - cam.head + 1.2) % 2.4 + 2.4) % 2.4 - 1.2 + cam.head;
      tilt(c.g, a, c.D, y); const edge = Math.min(1, (TALL / 2 - Math.abs(y)) / 26); c.g.material.uniforms.op.value = c.op * edge * lerp(1, .13 + .12 * c.far, f.z); c.g.material.uniforms.haze.value = lerp(.12, .72, f.z); c.g.material.uniforms.tint.value.setRGB(lerp(1, 1.3, f.z), lerp(.95, .8, f.z), lerp(.86, .4, f.z)); c.g.visible = edge > .01;
    }
  });
}

// ----------------------------------------------------------------------------------
THEMES.back = H => {
  const L = H.level, r = new Rng(23), roads = [], ridge = [], sp = [], lamps = [], ends = [];
  heavens(H); { const R = L.floors.filter(f => f.road); R.forEach((f, i) => { f.gapL = i > 0 && f.x0 - R[i - 1].x1 > 1; f.gapR = i < R.length - 1 && R[i + 1].x0 - f.x1 > 1; }); }
  L.floors.forEach((f, n) => {
    if (!f.road) return; const m = H.batch(), k = partAt(L, (f.x0 + f.x1) / 2), mid = (f.x0 + f.x1) / 2, wide = f.x1 - f.x0, sl = Math.atan2(f.y1 - f.y0, wide), ms = [m], hangs = k === 'crown' || k === 'neck' ? sl : null;
    if (f.look === 'rib') ms.push(sickle(H, m, f)); else {
      const y = deck(H, m, f, k === 'crown' ? { k: 'enamel' } : k === 'spine' ? { k: 'painted', tint: .9 } : {});
      if (!H.nearBend(mid, 1)) { if (k !== 'shell' && k !== 'tail') { m.at(mid, y(mid) - .5, 0, sl); m.box('plate_dark', -wide / 2 + .1, -1.5, -4.6, wide / 2 - .1, -.3, .3, .1, { tint: 1.2 }); m.at(); } (DRESS[k] || DRESS.neck)(H, m, f, r, y, mid, sl, wide); if (r.chance(.5)) { m.at(mid + r.range(-1, 1), y(mid) - .5, .73, sl); m.lamp(0, 0, .02, .5, .1, WARM, 5); m.at(); } }
      if (f.first && f.x0 > 0) { torn(H, m, f.x0, f.y0, -1, r, k === 'tail' ? 3 : 12, hangs); ends.push([f.x0, f.y0]); } if (f.last) { torn(H, m, f.x1, f.y1, 1, r, k === 'tail' ? 3 : 12, hangs); ends.push([f.x1, f.y1]); }
    }
    const q = Object.assign(piece(H, ms, mid, (f.y0 + f.y1) / 2, -1.5), { n }); roads.push(q);
    // A lantern on a post, every few plates. It swings before anything happens, and hangs in the air with you.
    if (n % 3 === 1 && f.look !== 'rib' && !H.nearBend(mid, 2)) lamps.push(lantern(H, q, mid, lerp(f.y0, f.y1, .5)));
  });
  // The backbone the ribs grow from, and the steeples on it.
  const rb = L.parts.find(p => p.name === 'ribs'); for (let x = rb.x0 + 14; x < L.breath.fly.x1 - 6; x += 9) { const y = line(L, x) - 4.8, m = H.batch(), sl = Math.atan2(line(L, x + 6) - line(L, x - 6), 12); m.at(x, y, -13, sl); m.box('plate_dark', -4.7, -1.6, -5, 4.7, 1, .4, .2, { tint: 1.15 }); m.box('bronze', -4.7, 1, -5, 4.7, 1.24, .7, .06, { tint: 1 }); for (const h of [1.7, 2.1]) m.tube('bronze', [[-4.7, h, .6], [4.7, h, .6]], .04, 5); for (let i = 0; i < 6; i++) if (r.chance(.7)) m.lamp(-3.6 + i * 1.4, -.2, .43, .5, .34, WARM, 3); m.at(); ridge.push(piece(H, m, x, y, -13, { cast: false })); }
  const thick = { crown: [6, 7, 16], neck: [7, 9, 20], spine: [4.4, 12, 30], ribs: [9, 9, 19], shell: [17, 8, 15], tail: [1e3, 4, 9] }, solid = x => L.floors.some(f => f.road && x > f.x0 + 1 && x < f.x1 - 1), way = x => x > L.slab.x0 + 8 && x < L.slab.rim - 8;
  const free0 = L.legs[1].to + 2;   // no tower where the first foot comes up: somebody flies into it there
  const spire = skyline(steeple); for (let x = -9; x < L.tip.x - 4;) { const k = partAt(L, x), [step, a, b] = thick[k]; if (k !== 'tail' && !H.nearBend(x, 2) && (k === 'ribs' ? x > rb.x0 + 14 && x < L.breath.fly.x1 - 7 : solid(x) || way(x) && !L.slab.marks.some(q => Math.abs(q.x - x) < 7))) { const m = H.batch(), h = r.range(a, b) * (r.chance(.25) ? 1.25 : 1), d = k === 'ribs' ? -15 : k === 'shell' ? r.range(-22, -17) : r.range(-16, -10.5), y = line(L, x) + (k === 'shell' ? 4.4 : k === 'ribs' ? -3.7 : .6); m.at(x, y, d, r.range(-.04, .04)); spire(m, h, r, k); m.at(); if (x < free0 || x > free0 + 15) ridge.push(piece(H, m, x, y, d, { cast: false })); } x += step * r.range(.6, 1.5); }
  // Others have been up here, with harpoons. The ropes are still on them.
  const s0 = L.parts.find(p => p.name === 'spine'); for (const u of [.2, .47, .53, .8]) { const x = lerp(s0.x0, s0.x1, u); if (!solid(x) || H.nearBend(x, 3)) continue; const y = line(L, x), m = H.batch(), a = r.range(.5, .9); m.at(x, y - .1, -4.1, a); m.tube('bronze', [[0, -.4, 0], [0, 5.4, 0]], .09, 6, { tint: 1.4 }); m.tube('plate_dark', [[0, 5.1, 0], [0, 6.1, 0]], u2 => lerp(.24, .1, u2), 6); m.lathe('bronze', [[.2, .25], [.3, .5], [.12, .8]], 8, { axis: 'y' }); m.at(); const X = x - Math.sin(a) * 5.4, Y = y + Math.cos(a) * 5.4; m.tube('bronze', Array.from({ length: 10 }, (_, i) => { const k = i / 9; return [X - 1.2 * k - 1.4 * Math.sin(k * 3), Y - 5.2 * k + .7 * Math.sin(k * 5), -4.1 + .5 * k]; }), .045, 5, { tint: 1.2 }); ridge.push(piece(H, m, x, y, -4.1)); }
  L.spires.forEach((s, i) => { const m = H.batch(); m.at(s.x, s.y, s.back ? -2.15 : 0, 0, 1, s.back ? Math.PI : 0); mast(m, s.l, r, s.back); m.at(); sp.push(Object.assign(piece(H, m, s.x, s.y, 0), { i })); });
  // The lungs lie under the ribs.
  const lungs = H.lungs = []; for (let x = rb.x0 + 16, i = 0; x < L.breath.fly.x1 - 18; x += 15.5, i++) lungs.push(lung(H, x, line(L, x) - 13, -17, 10.4, 9, 7.5, i * 7 + 3));
  for (const q of L.lungs) lungs.push(Object.assign(lung(H, q.x, q.y - q.b, -1.5, q.a * 1.04, q.b * 1.02, 5.6, q.x), { of: L.lungs.indexOf(q) }));   // and the two he lands on
  const slopes = slope(H, r), plates = sled(H, r), bars = hurdles(H, r);
  // The eye below the ear. It's still looking.
  const eye = eyeOf(H, 13, -6.6), roller = wheel(H), leg = shank(H), loose = floaters(H); H.ridge = ridge; H.leg = leg; H.loose = loose; H.roller = roller; H.bars = bars;
  { const m = H.batch(), { x, y } = L.tip; m.at(x, y - 2.6, -2.1); m.tube('bone_plain', [[-2, 0, 0], [2, -.7, 0], [7, -3.4, 0], [11, -8.6, 0]], u => lerp(2.2, .06, u ** .9), 12); m.at(); roads.push(Object.assign(piece(H, m, x + .5, y - 2.6, -2.1), { n: L.floors.findLastIndex(f => f.road), thorn: true })); }

  let roll = 0, down = 0, view = 21, fly = 0, dust = 0, white = 0, riding = 0, soar = 0, seen = null, awake = false;
  H.live.unshift((run, t, dt, cam) => {
    const tilt = H.view.calm ? .22 : 1;   // Options, CAMERA: CALM
    const S = run.level, p = run.p, s = S.due != null ? run.time - S.due : -9, falling = s >= 0 && s < LEG.fall, legs = (S.falls || 0) - (falling ? 1 : 0) + (falling ? smooth(0, 1, s / LEG.fall) : 0), k = clamp(legs / LEG.legs, 0, 1);
    if (seen !== run) { seen = run; for (const q of ridge) q.gone = false; loose.n = 0; roller.on = false; for (const q of slopes) q.t = 0; down = legs * DEEP + run.time * 1.2; roll = (.03 + .36 * k ** 1.25) * tilt; for (const q of lungs) { q.on = p.x > q.x + 4 ? 0 : 1; q.t = 0; } }   // a fresh try, and they stand again
    down = damp(down, legs * DEEP + run.time * 1.2, 14, dt || 1); roll = damp(roll, (.03 + .36 * k ** 1.25) * tilt, 2.4, dt || 1);
    { // The fifth leg drops us through the cloud: a second and a half of white, and beyond it another sky.
      const u = S.falls === 5 ? run.time - (S.fell ?? -9) : S.falls > 5 ? 9 : -1; white = smooth(0, .55, u) * (1 - smooth(1.3, 2.7, u)); dust = smooth(.7, 1.6, u); }
    FALL.value.set(roll, down, dust, white * .92);
    // The picture: ahead of him and down the slope, wider while everything hangs in the air. At the end it's only him.
    const end = S.off ? smooth(0, .4, S.off) : 0, warn = s > -LEG.tell && s < 0 ? Math.sin(Math.PI * clamp(1 + s / LEG.tell, 0, 1)) : 0, Z = S.slab, go = Z?.st === 'go'; fly = damp(fly, falling || p.st === 'air' && p.vx > 13 ? 1 : 0, falling ? 5 : 2.4, dt || 1); riding = damp(riding, go ? 1 : 0, go ? 2.2 : 3, dt || 1);
    // Just before a leg goes he looks back, a little: there it comes. In the air he looks where he'll come down.
    const lead = clamp(p.vx * .55, -4, 7) + 3 * fly - 6.5 * warn, foot = clamp(p.x + lead, 0, S.length), next = clamp(p.x + 13, 0, S.length); let x = lerp(foot, p.x, end), y = lerp(p.y, lerp(line(S, foot), line(S, next), .5 + .3 * fly), .6 * (1 - end)); view = lerp(21.5 + 5 * fly + 1.2 * k, 10.5, end);
    if (riding > .01 && Z) { const X = go ? Z.x : p.x, u = riding * (1 - end); x = lerp(x, X + 7.5 + .28 * (Z.v || 0), u); y = lerp(y, track(Z, X + 9) + 3.2, u); view = lerp(view, 26, u); }
    { const B = S.breath, F = B?.fly; soar = damp(soar, F && B.out && !p.on && p.x > F.x0 && p.x < F.x1 + 4 ? 1 : 0, 2.2, dt || 1); y += 2.6 * soar; }   // on his breath he flies along under his words
    cam.hold = { view, x: x + 2.4 * end, y: y + 1.2 - 2.9 * end, k: lerp(.88, 1, end) };   // the last picture: him, against the sun
    cam.sway = -.05 * k - .035 * fly;
    const M = H.view.sky.m, K = H.view.sky; if (M !== MOODS.back) return;
    mix(U.fogNear.value, '#22414d', '#2c1f18', dust); mix(U.fogFar.value, '#d3a876', '#a8703f', dust); mix(U.fogGlow.value, '#ffca80', '#e08a44', dust); mix(U.rim.value, '#ffe0a8', '#ffb273', dust); mix(K.key.color, '#ffdfa8', '#ffb46e', dust); mix(K.hemi.color, '#9cc0cc', '#b08a68', dust); mix(K.hemi.groundColor, '#4c3524', '#3c2414', dust);
    { const w = WHITE, c = U.fogFar.value; w[0] = lerp(.86, .72, dust); w[1] = lerp(.8, .54, dust); w[2] = lerp(.7, .36, dust); c.r = lerp(c.r, w[0], white); c.g = lerp(c.g, w[1], white); c.b = lerp(c.b, w[2], white); } DUST[0] = lerp(.56, .62, dust); DUST[1] = lerp(.57, .41, dust); DUST[2] = lerp(.54, .24, dust);
    U.fogDepth.value.set(cam.dist + lerp(2, 3.4, white), lerp(lerp(190, 150, dust), 30, white), lerp(.86, .97, Math.max(white, dust * .7)), 0);
  });
  function ride(run, S, t, dt, fx, cam, D) {
    const Z = S.slab, F = Z.F; if (!F) return; const front = S.wake ?? -99, y0 = Z.y0, m0 = Z.m0 ??= -.34, seat = (q, x) => { const u = (x - F.x0) / (F.x1 - F.x0 || 1), y = F.y0 + (F.y1 - F.y0) * u; return [x - q.x, y - q.y, Math.atan2(F.y1 - F.y0, F.x1 - F.x0) - Math.atan(m0)]; };
    for (const q of slopes) { if (Math.abs(q.x - cam.x) > 62) { q.g.visible = q.x > cam.x && !(q.t > 0); continue; } if (q.x - front > 1.5) { q.g.visible = true; q.t = 0; const k = clamp(1 - (q.x - front - 1.5) / 6, 0, 1) ** 2; pose(q, 0, Math.sin(t * 73 + q.x) * .1 * k, 0, 0); } else { q.t = Math.min(4, (q.t || 0) + dt); away(q, q.t); } }
    const [back, fore] = plates, whole = Z.st !== 'gone' && !Z.marks[2].split, held = Z.st !== 'gone', p = run.p; for (const q of plates) q.g.visible = held && Math.abs(q.x - cam.x) < 400;
    if (held) { const shiver = Z.st === 'rest' ? Math.sin(t * 50) * .03 * smooth(14, 3, Z.x0 - p.x) : 0; { const [a, b, c] = seat(fore, F.x1 - fore.half); pose(fore, a, b + shiver, 0, c); } if (whole) { const [a, b, c] = seat(back, F.x0 + back.half); back.last = [a, b, c]; back.t = 0; pose(back, a, b + shiver, 0, c); } }
    if (!whole && back.last && back.t < 2.6) { back.t += dt; back.g.visible = true; away(back, back.t, back.last[0] + (Z.v || 0) * .35 * back.t, back.last[1], back.last[2]); }
    for (let i = 0; i < bars.length; i++) { const q = bars[i], M = Z.marks[i], near = q.x - front > 1, soon = !M.done && Z.st === 'go' ? smooth(2.5, 1.5, (q.x - Math.max(Z.x, run.p.x)) / Z.v) * .4 : 0; q.g.visible = Math.abs(q.x - cam.x) < 64 && (near || (q.t || 0) < 2.4); if (near || q.jolt > 0) { q.t = 0; q.jolt = Math.max(0, (q.jolt || 0) - dt * .9); pose(q, 0, q.k === 'fin' ? Math.sin(q.jolt * 40) * q.jolt * .12 : 0, 0, q.k === 'fin' ? 0 : Math.sin(q.jolt * 11) * q.jolt * .05); if (soon > 0 || M.done === 1 || M.done === 2) { const b = soon || .55 + .45 * Math.sin(t * 17);   // a glimmer first, and then it flickers: now
      if (q.k === 'fin') { D.streak(q.x - .16, q.y - 1.1, q.x - .1, q.y - .02, .17, .14, [2.3, .62, .05], b, 1.25); D.streak(q.x - .1, q.y - .02, q.x + .95, q.y - .34, .16, .06, [2.3, .62, .05], b, 1.25); D.glow(q.x + .1, q.y - .5, 3.4, [2.4, .62, .07], .3 * b, 1); } else { D.glow(q.x, q.y, 3.2, [2.6, .9, .16], .55 * b, .9); D.streak(q.x - 1.3, q.y - .02, q.x + 1.3, q.y - .02, .09, .09, [3, 1.2, .25], .9 * b, 1.1); } } } else { q.t += dt; away(q, q.t); } }
    // A tile that's sticking up doesn't give way: it cuts the plate open from the nose back, and the cut glows until it's cold.
    if (Z.st === 'go') for (const q of bars) { if (q.k !== 'fin') continue; const x = clamp(q.x + .3, F.x0, F.x1), on = q.x > F.x0 && q.x < F.x1 - .3, Y = x => lerp(F.y0, F.y1, (x - F.x0) / (F.x1 - F.x0)); q.hot = on ? 1 : Math.max(0, (q.hot || 0) - dt * 1.1); if (!q.hot || q.x > F.x1) continue;
      for (const d of [-.35, -1.9, -3.5]) { D.streak(x, Y(x) + .03, F.x1 - .2, Y(F.x1 - .2) + .03, .16 * q.hot, .05, [2.8, 1.0, .16], .85 * q.hot, d + .1); if (on && dt) for (let i = 0; i < 2; i++) fx.spark(fx.at(q.x + .4, Y(q.x) + .1, d + R(-.2, .5)), AX.set(-R(3, 15), R(6, 17), R(-1, 3)), [3, 1.5, .5], R(.25, .6), .055, 26); }
      if (on && dt && Math.random() < .35) fx.chunks(q.x + .5, Y(q.x) + .2, 1, 9, .22); }
    if (Z.st !== 'go' || !dt) return;
    // Steel on steel, all the way down.
    if (Z.v > 14) for (let i = 0; i < Z.v / 12; i++) { const d = R(-7, 3); fx.spark(fx.at(cam.x + R(-6, 30), cam.y + R(-9, 12), d), AX.set(-Z.v * R(.9, 1.5), Z.v * R(.2, .45), 0), [.62, .56, .46], R(.18, .34), .028, 0, 0); }   // the wind of it
    const n = Z.up > .1 || Z.over ? 0 : Z.v / 7; for (let i = 0; i < n; i++) { const u = Math.random(), x = lerp(F.x0, F.x1, u), y = lerp(F.y0, F.y1, u) - .75; fx.spark(fx.at(x, y, R(.4, 1.2)), AX.set(-R(4, 16), R(1, 9), R(0, 3)), [2.8, 1.35, .45], R(.25, .6), .05, 22); } const close = clamp(1.25 - (run.p.x - front) / 17, .06, 1); if (n && Math.random() < close * .9) fx.smoke(F.x0 - .5, F.y0 - .8, 1, DUST, 1.6, { vx: 4, vy: 3, w: 1, grow: 2.2, op: .4, life: .9, d: R(-3, .5) });
  }
  // One of the two lungs he lands on. It breathes a little, glows more the nearer he is, gives under him, and the second goes flat.
  function bellows(q, S, t, dt, D, cam, fx) {
    const M = S.lungs[q.of], near = Math.abs(q.x - cam.x) < 44; q.g.visible = near; if (!near) return; q.push = Math.max(0, (q.push || 0) - dt * 1.5);
    const w = q.push ? -Math.sin((1 - q.push) * 8) * q.push * .17 : 0, calm = M.flat ? 0 : Math.sin(t * 2.2 + q.of) * .02, low = (M.y - M.top) / (2 * M.b), sy = (1 - low) * (1 - w + calm), sx = 1 + w * .4 + low * .5;
    q.g.scale.set(sx, sy, sx); q.g.position.y = q.y - M.b * 1.02 * (1 - sy); q.lit.value = M.flat ? 1.5 * dying(M.flat, 1.15) : (M.last ? .62 : 1) + .12 * Math.sin(t * 5) + q.push * .5;
    if (q.lit.value > .05) D.glow(q.x, M.top - 6, 15, [1, .36, .1], .13 * q.lit.value, -4);
    if (M.flat && dt && M.flat < 1.5) for (let i = 0; i < 3; i++) { const s = Math.random() < .5 ? -1 : 1, x = q.x + s * M.a * R(.75, .95); fx.smoke(x, M.top - R(2.5, 4.5), 1, [.78, .62, .42], .8, { vx: s * R(9, 17) * (1.6 - M.flat), vy: R(-1, 4), w: .7, grow: 2.4, op: .34, life: .8, d: R(-1, 1.6) }); }   // pfff
  }
  // His last breath, between the ribs.
  function breath(run, S, t, dt, fx, cam) {
    const B = S.breath; if (!dt || B?.at == null || B.done) return; const wait = B.at - run.time; if (wait > 0) { for (let i = 0; i < 4; i++) { const h = B.holes[Math.random() * 4 | 0]; fx.spark(fx.at(R(h[0] - 3, h[1] + 3), h[2] + R(0, 10), R(-7, 2)), AX.set(0, -R(12, 26), 0), [1.6, .9, .4], .4, .035, 0, 0); } return; }
    for (const h of B.holes) { if (h[3] || Math.abs((h[0] + h[1]) / 2 - cam.x) > 30 || h[1] < (S.wake ?? -99)) continue; for (let i = 0; i < 4 + 5 * (B.more || 0); i++) fx.spark(fx.at(R(h[0], h[1]), h[2] - R(2, 15) + 8 * (B.more || 0), R(-6, 2.4)), AX.set(R(-1, 1) + 14 * (B.more || 0), R(20, 38) * (1 + (B.more || 0) * .5), 0), Math.random() < .6 ? [2.6, 1.1, .3] : [1.3, 1.1, .8], R(.3, .6), .05, 0, .6); if (Math.random() < .3) fx.smoke(R(h[0], h[1]), h[2] - R(4, 12), 1, [.75, .5, .3], .6, { vy: R(12, 22), w: 1.1, grow: 1.8, op: .2, life: .8, d: R(-6, -1) }); if (Math.random() < .25) fx.ember(fx.at(R(h[0], h[1]), h[2] - R(2, 10), R(-4, 2)), AX.set(R(-1, 1), R(8, 16), 0), [2.6, 1, .25], 1.2, .1); }
  }
  H.live.push((run, t, dt, cam) => {
    const S = run.level, T = run.T, front = S.wake ?? -99, p = run.p, s = S.due != null ? run.time - S.due : -9, tell = s > -LEG.tell && s < 0 ? 1 + s / LEG.tell : 0, falling = s >= 0 && s < LEG.fall, fx = H.view.fx, D = H.view.draw;
    for (const q of roads) { const f = T.floors[q.n]; if (Math.abs(q.x - cam.x) > 62) { q.g.visible = f.live; continue; }
      if (!f.live && f.off === undefined) { q.g.visible = false; continue; } if (!f.live) { const u = run.time - f.off; if (f.torn) { q.g.visible = u < 2.4; pose(q, 5 * u, 34 * u - 9 * u * u, (q.r > .5 ? 2.5 : -7) * u, (q.r > .5 ? 2.6 : -2.1) * u, 1.3 * u); } else away(q, u); continue; }   // the breath takes these up and away
      q.g.visible = true; const go = leaving(f, S, run), near = clamp(1 - (f.x0 - front) / 5, 0, 1); if (go) { pose(q, Math.sin(t * 57 + q.x) * .12 * go, 2 * go ** 2 + Math.sin(t * 71 + q.x) * .14 * go, 0, (q.r > .5 ? .2 : -.2) * go ** 2 + Math.sin(t * 49) * .02 * go);
        if (dt) { const x = R(f.x0, f.x1), y = f.y0 - 2; if (Math.random() < .3 + .6 * go) fx.burst(x, y, 4, [2.8, 1.1, .2], 13, { a: 1.57, arc: .8, life: .45 }); if (Math.random() < .5) fx.smoke(x, y - 1, 1, [.8, .55, .3], 1, { vy: 9, w: .8, grow: 2, op: .4, life: .6, d: R(-2, .6) }); } continue; }
      const k = Math.max(near * near, f.wear ? .35 + f.wear : 0, tell * .16); pose(q, Math.sin(t * 61 + q.x) * .05 * k, Math.sin(t * 73 + q.x * 2) * .11 * k - .22 * near * near - (f.wear || 0) * .3, 0, (Math.sin(t * 47 + q.x) * .012 - .03 * near) * k);
      if (f.whip && f.b0 !== undefined) { const y = q.thorn ? f.y1 - f.b1 : (f.y0 + f.y1 - f.b0 - f.b1) / 2, w = f.x1 - f.x0; pose(q, 0, y, 0, Math.atan2(f.y1 - f.y0, w) - Math.atan2(f.b1 - f.b0, w)); } }
    for (const f of T.floors) { if (!f.live || !(f.road || f.bridge || f.slab) || f.x1 < cam.x - 34 || f.x0 > cam.x + 40) continue; const next = S.leg && s > -LEG.tell && s < LEG.fall && Math.abs(f.x0 - S.leg.to) < 1.5, w = f.slab ? .075 : .055, a = f.slab ? .9 : .62;
      const go = leaving(f, S, run), c = go ? [lerp(1.5, 2.7, go), lerp(1.6, .55, go), lerp(1.75, .08, go)] : [1.5, 1.6, 1.75]; if (go) D.glow((f.x0 + f.x1) / 2, f.y0 + 2 * go ** 2 - .4, 9, [2.6, .7, .1], .25 + .5 * go, .8);
      D.streak(f.x0 + .1, f.y0 - .03 + 2 * go ** 2, f.x1 - .1, f.y1 - .03 + 2 * go ** 2, w * (1 + 2 * go), w * (1 + 2 * go), c, a, 1.02); if (next) { const u = Math.min(9, f.x1 - f.x0), q = (f.y1 - f.y0) / (f.x1 - f.x0); D.streak(f.x0 + .1, f.y0, f.x0 + u, f.y0 + q * u, .16, .02, [2.4, 2.6, 2.9], .8 + .2 * Math.sin(t * 14), 1.04); D.glow(f.x0 + 1, f.y0, 5, [.8, .95, 1.1], .4, .8); } }
    ride(run, S, t, dt, fx, cam, D);
    for (const q of ridge) { if (Math.abs(q.x - cam.x) > 74) { q.g.visible = q.x > cam.x; continue; } const d = q.gone ? -1 : q.x - front - 2 - q.r * 5; if (d > 0) { q.g.visible = true; q.t = 0; pose(q, 0, 0, 0, Math.sin(t * 1.7 + q.x) * .008 + Math.sin(t * 40 + q.x) * .006 * tell); } else { q.t = Math.min(4, (q.t || 0) + dt); const a = q.r * .5 + .3, u = q.t; q.g.visible = u < 3; pose(q, -u * 2, -3 * u * u - 5 * Math.max(0, u - .8) ** 2, 0, (q.r > .5 ? a : -a) * u * u * .8, -.12 * u * u); } }
    for (const q of sp) { const m = S.spires[q.i], a = (m.a ?? Math.PI / 2) - Math.PI / 2; if (m.st === 'off') { const u = run.time - m.off; q.g.visible = u < 2.6; pose(q, -2 * u, -15 * u * u, 0, a - .4 * u); } else { q.g.visible = true; pose(q, 0, 0, 0, a + (m.st === 'up' ? Math.sin(t * 1.3 + q.x) * .012 : 0)); } }
    for (const q of lamps) if (Math.abs(q.x - cam.x) < 34 && q.of.g.visible) q.swing(t, dt, tell, falling, D);
    for (const q of lungs) { if (q.of !== undefined) { bellows(q, S, t, dt, D, cam, fx); continue; } if (q.on && p.x > q.x - 7) q.on = 0; q.t = q.on ? 0 : q.t + dt; const u = q.t; const B = S.breath, blaze = B?.at != null && !B.done ? run.time < B.at ? .9 * smooth(1.2, 0, B.at - run.time) : .9 : 0; q.lit.value = q.on ? .9 + blaze + .1 * Math.sin(t * 2 + q.x) : dying(u, 2.2); const near = Math.abs(q.x - cam.x) < 40; q.g.visible = near; if (near && q.lit.value > .02) D.glow(q.x, q.y + 2, 15, [1, .36, .1], .2 * q.lit.value, q.d + 8); q.push = Math.max(0, (q.push || 0) - dt * 1.4); const w = q.push ? Math.sin(q.push * 19) * q.push * .16 : 0; q.g.scale.set(1 + w * .5, 1 - w, 1 + w * .5); }
    breath(run, S, t, dt, fx, cam); eye(run, t, D); stump(run, leg, dt, fx, cam); roller.step(run, dt, falling, fx, cam); loose.step(dt, run.time - (S.fell ?? -9), cam);
    if (dt) awake = true; else if (!awake) { for (const q of [...lungs, ...roads, ...ridge, ...sp, ...slopes, ...plates, ...bars, leg, H.roller]) q.g.visible = true; prepare(H.view, run); }   // the first picture is black: everything is in it once, so nothing has to be built on the way
    if (!dt) return;
    if (falling) for (let i = 0; i < 3; i++) fx.spark(fx.at(cam.x + R(-28, 28), cam.y + R(-20, 6), R(-9, 3.4)), AX.set(0, R(55, 85), 0), dust > .5 ? [1.1, .8, .45] : [.9, 1, 1], .3, .035, 0, 0);   // the air goes by
    if (S.wake == null) return;
    // Where it's coming apart.
    if (Math.abs(front - cam.x) < 34) { const up = T.floors.find(f => f.bridge && f.live && front > f.x0 && front < f.x1), y = up ? Math.max(line(S, front), T.height(up, front)) : line(S, front);   // along a mast that lies across, or it would catch him up there out of nowhere
     for (let i = 0; i < 3; i++) fx.smoke(front + R(-3, 1.5), y + R(-9, 3), 1, i ? SOOT : DUST, 2.4, { vx: 3, vy: 3, w: R(.7, 1.6), grow: 2, op: i ? .55 : .3, life: 1.2, d: R(-5, .2) }); if (Math.random() < .35) fx.burst(front + R(-1, 1), y + R(-3, .4), 5, [2.6, 1.3, .5], 9, { life: .5 }); if (Math.random() < .05) { const x = front + R(-3, 0), v = y - R(1, 8), c = [3, 1.05, .16]; fx.flash(fx.at(x, v, .4), R(1.4, 2.6), c, .1, false); fx.light(fx.at(x, v, 1), c, 70, 14, .3); fx.burst(x, v, 16, c, 14, { life: .5 }); fx.smoke(x, v, 6, [.16, .13, .12], 3, { w: 1, op: .55, life: 1, r: 1 }); fx.chunks(x, v, 5, 9, .3); } }
    if (tell > 0 && S.leg) { const x = lerp(S.leg.edge + 34, p.x + 3, tell ** .8), y = line(S, x); if (x < cam.x + 34 && x < S.leg.edge && S.road.some(f => f.live && x > f.x0 && x < f.x1)) { fx.burst(x, y + .1, 5, [3, 1.3, .35], 11, { a: 1.57, arc: .9, life: .35 }); D.glow(x, y + .1, 3.4, [3, 1.1, .2], .8, 1); fx.smoke(x, y - .5, 1, [.3, .22, .17], 1, { vy: 4, w: .3, op: .5, life: .5, d: -1.4 }); } }
    // Away from it: the air gets thin and fast. And when it has you by the heels, it's all over the left of the picture.
    if (S.ahead && p.vx > 9 && S.slab.st !== 'go') for (let i = 0; i < 2; i++) fx.spark(fx.at(p.x - R(0, 5), p.y + R(-.1, 2.1), R(-1.2, 1.2)), AX.set(-R(10, 20), R(0, 1.5), 0), [2, 1.5, .7], R(.2, .4), .035, 0, 0);
    { const g = p.x - front; if (g < 7 && S.slab.st !== 'go') for (let i = 0; i < 3; i++) { fx.ember(fx.at(p.x - R(1, 9), p.y + R(-2, 6), R(-2, 2)), AX.set(R(4, 13), R(2, 8), 0), [2.8, 1.1, .25], R(.4, .8), .1); if (i) fx.smoke(front + R(-2, 2 + (7 - g) * .5), p.y + R(-3, 5), 1, [.24, .2, .18], 2.2, { vx: 9, vy: 2, w: 1, grow: 1.8, op: .5, life: .7, d: R(-3, .6) }); } }
    for (const [x, y] of ends) if (Math.abs(x - cam.x) < 24 && x > front + 1 && Math.random() < .03) fx.burst(x, y - R(1, 6), 6, [2.6, 1.3, .5], 6, { life: .5, d: .4 });
  });
};
THEMES.back.walk = () => {};
const cA = new THREE.Color(), cB = new THREE.Color(), mix = (c, a, b, k) => c.copy(cA.set(a)).lerp(cB.set(b), k);

// A lantern that knows which way is down, as long as there is one.
function lantern(H, of, x, y) {
  const post = H.batch(), D0 = -4.4, TOP = 3.5; post.at(x, y, D0); post.tube('bronze', [[0, -.3, 0], [0, TOP, 0], [.12, TOP + .24, .3], [.2, TOP + .2, .9]], .07, 6, { tint: 1.3 }); post.box('bronze', -.2, -.1, -.2, .2, .12, .2, .04); post.at();
  const add = (m, px, py, pd) => { const g = m.build(H.mats, { cast: false }), at = H.path.at(px, py, pd, new V3()); for (const c of g.children) c.geometry.translate(-at.x, -at.y, -at.z); g.position.copy(at).sub(of.at); of.g.add(g); return g; }; add(post, x, y, D0);
  const m = H.batch(), px = x + .2, py = y + TOP + .2, pd = D0 + .9; m.at(px, py, pd); m.tube('bronze', [[0, 0, 0], [0, -.7, 0]], .03, 5); m.box('bronze', -.2, -.82, -.2, .2, -.7, .2, .03); m.box('bronze', -.18, -1.3, -.18, .18, -1.24, .18, .02); m.lamp(0, -1.03, .15, .28, .36, WARM, 8); m.at();
  const g = add(m, px, py, pd); let a = 0, v = 0; const s = of.s, c = of.c, ph = x * 1.7;
  return { x, of, swing(t, dt, tell, falling, D) {
    const h = Math.min(dt, 1 / 30), pull = falling ? Math.sin(a) * 26 + (a >= 0 ? 9 : -9) * (Math.abs(a) < .3 ? 1 : 0) : -Math.sin(a) * 34; v += (pull + tell * tell * 120 * Math.sin(t * 9 + ph) + Math.sin(t * 1.3 + ph) * .8) * h; v *= Math.exp(-(falling ? 1.6 : 1.9) * h); a = clamp(a + v * h, -3, 3); g.quaternion.setFromAxisAngle(AX.set(s, 0, c), a);
    const q = of.g.position, L = 1.03; D.glow(px + Math.sin(a) * L + (q.x - of.at.x) * c, py - Math.cos(a) * L + q.y - of.at.y, 1.5, WARM, .34, pd + .3);
  } };
}
// How a big light goes out: down in soft waves, about one and a half a second. Never a flicker: these fill a good part of the picture, and more
// than three flashes a second can harm people.
const dying = (u, len) => (u >= len ? 0 : (1 - u / len) * (.86 + .14 * Math.cos(u * 9)));
// The topmost eye, a little below where you start. It goes out as you leave.
function eyeOf(H, x, dy) {
  const y = line(H.level, x) + dy, m = H.batch(), lens = { value: 1 }; m.at(x, y, 2.4); m.lathe('bronze', [[3.9, -1.2], [4.8, -.4], [4.9, .4], [4.4, .9], [3.8, .5], [3.6, -.3]], 30, { tint: 1.1 }); m.lathe('plate_dark', [[3.7, -.4], [3.7, .1], [3.4, .2]], 30, { tint: 1.3 }); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; m.bolt(Math.cos(a) * 4.42, Math.sin(a) * 4.42, .86, .18); } m.at(); H.add(m);
  const g = new THREE.Mesh(new THREE.CircleGeometry(3.75, 40), new THREE.ShaderMaterial({ uniforms: { k: lens, t: U.time }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float k, t; void main(){ float r = length(v); vec3 c = mix(vec3(2.8, 1.7, .6), vec3(1.1, .34, .04), smoothstep(.1, .95, r)); c *= .8 + .2 * sin(r * 40. - t * 2.); c = mix(vec3(.05, .035, .03) * (1.4 - r), c, k); gl_FragColor = vec4(c, 1.); }' })); H.path.at(x, y, 2.3, g.position); g.rotation.y = H.path.heading(x); H.group.add(g);
  return (run, t, D) => { const u = run.time - 1.2, k = run.level.falls > 1 ? 0 : u < 0 ? 1 : dying(u, 3); lens.value = k; if (k > .02) D.glow(x, y, 9, [1, .5, .16], .45 * k, 3); };
}
// A leg has broken, and we fall past what's left of it: it goes up beside us like a tower, leans, and is gone.
function stump(run, q, dt, fx) {
  const F = run.level.foot, t = F ? run.time - F.t0 : 9; if (t > 6 || !dt && !F) { q.g.visible = false; return; } const K = F.K, A = ankle(F, t), s = run.path.span(A.x), after = Math.max(0, t - K.rise);
  q.g.visible = true; q.g.scale.setScalar(K.k); run.path.at(A.x, A.y, A.z, q.g.position); q.g.quaternion.setFromAxisAngle(AX.set(s.s, 0, s.c), -A.a).multiply(Q.setFromAxisAngle(UP, s.th)); q.print.visible = F.n > 1 && !!run.flags.shockPrint;
  q.curl(t < K.rise * .55 ? 1 : after ? .35 + .5 * smooth(0, 1.4, after) : lerp(1, -.12, smooth(K.rise * .55, K.rise * .85, t)));   // clenched as it comes up, wide open for a moment, and then it hangs
  if (dt && t < 3 && Math.random() < .7) fx.smoke(F.x + R(-8, 8), F.y + R(-12, 2), 1, DUST, 6, { d: K.d + 5, w: R(2, 4.5), grow: 2.4, op: .4, life: 2, vy: -6 });
}
// The wheel one of his legs turned on. It has come off, and it's going your way, faster than you: it comes from behind, goes past
// in two seconds and is over the rim before you are.
function wheel(H) {
  const m = free(.8), RAD = 5.6, g = new THREE.Group(); m.hub('plate', RAD, { depth: 1.5 }); m.lathe('bronze', [[RAD * .99, -1.6], [RAD * 1.04, -1.2], [RAD * 1.04, 1.1], [RAD * .99, 1.5]], 32, { tint: 1.1 }); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; m.at(Math.cos(a) * RAD * 1.05, Math.sin(a) * RAD * 1.05, 0, a - 1.571); m.box('plate_dark', -.42, -.2, -1.5, .42, .34, 1.2, .08, { tint: 1.3 }); m.at(); } const turn = m.build(H.mats); g.add(turn); g.visible = false; g.traverse(o => { o.frustumCulled = false; }); H.group.add(g);
  const D = -8.2, lift = 1.3, spot = (L, x) => x > L.slab.x0 && x < L.slab.rim || L.road.some(f => f.live && x > f.x0 && x < f.x1);
  return { g, on: false, start(run) { Object.assign(this, { on: true, x: run.p.x - 24, v: 24, vy: 0, a: 0, t: 0 }); this.y = line(run.level, this.x) + lift + RAD; },
    step(run, dt, falling, fx, cam) { g.visible = this.on; if (!this.on || !dt) return; const L = run.level, p = run.p, pv = L.slab.st === 'go' ? L.slab.v : p.vx; this.t += dt; const lead = this.x - p.x; const u = clamp(this.t / 1.6, 0, 1), want = -25 + 54 * u * u * (3 - 2 * u); if (spot(L, this.x)) this.v = damp(this.v, Math.max(12, pv + (want - lead) * 5), 9, dt);   // out in the air it keeps what it has
      this.x += this.v * dt; this.vy -= (falling ? 4 : 42) * dt; this.y += this.vy * dt;
      const floor = spot(L, this.x) ? line(L, this.x) + lift + RAD : -1e9; if (this.y < floor) { const hit = -this.vy; this.y = floor; this.vy = hit > 9 ? hit * .38 : 0; if (hit > 9) { cam.shake(.3, Math.abs(lead)); for (let i = 0; i < 8; i++) fx.smoke(this.x + R(-2, 2), floor - RAD, 1, DUST, 3, { vy: 3, w: 1, op: .5, life: 1, d: D + 2 }); fx.burst(this.x, floor - RAD, 14, [2.6, 1.3, .5], 12, { life: .5, d: D + 2 }); } if (Math.random() < .5) fx.burst(this.x - 1, floor - RAD, 3, [2.6, 1.3, .5], 8, { a: 2.5, arc: .5, life: .35, d: D + 2 }); }
      this.a -= this.v / RAD * dt; run.path.at(this.x, this.y, D, g.position); g.rotation.y = run.path.heading(this.x); turn.rotation.z = this.a; if (this.y < line(L, clamp(this.x, 0, L.length)) - 26 || this.x > L.tip.x + 30 || this.t > 14) this.on = false; } };
}
// Whatever isn't bolted down: it rises when he falls, and comes down with the blow.
function floaters(H) {
  const N = 110, geo = new THREE.BoxGeometry(1, .62, .3, 2, 1, 1), p = geo.attributes.position, r = new Rng(9); for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + r.range(-.16, .16), p.getY(i) + r.range(-.14, .14), p.getZ(i)); geo.computeVertexNormals(); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
  const mesh = new THREE.InstancedMesh(geo, H.mats.get('plate'), N), B = Array.from({ length: N }, () => ({ x: 0, y: 0, d: 0, vy: 0, vx: 0, a: 0, b: 0, w: 0, s: 0, up: 0, late: 0 })), M = new THREE.Matrix4(), E = new THREE.Euler(), v = new V3(); mesh.frustumCulled = false; mesh.count = 0; H.group.add(mesh);
  return { n: 0, rise(run, cx) { this.n = N; for (const b of B) { b.x = cx + R(-24, 34); b.d = Math.random() < .72 ? R(-9, -1.6) : R(1.8, 5); b.y = line(run.level, clamp(b.x, 0, run.level.length)) + (b.d > 0 ? R(-9, -1) : R(-2, .6)); b.vy = 0; b.vx = R(-1.5, 1.5); b.a = R(0, 6); b.b = R(0, 6); b.w = R(-3, 3); b.s = R(.16, .5) * (Math.random() < .14 ? 2.6 : 1); b.up = R(3, 11); b.late = R(0, .25); } },
    step(dt, t) { if (!this.n) { mesh.count = 0; return; } let n = 0; for (const b of B) { if (dt) { if (t < LEG.fall) { if (t > b.late) b.vy = damp(b.vy, b.up, 4, dt); } else b.vy -= 46 * dt; b.y += b.vy * dt; b.x += b.vx * dt; b.a += b.w * dt; b.b += b.w * .7 * dt; } H.path.at(b.x, b.y, b.d, v); M.makeRotationFromEuler(E.set(b.a, b.b, b.a * .6)).scale(AX.set(b.s, b.s, b.s)).setPosition(v); mesh.setMatrixAt(n++, M); } mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (t > LEG.fall + 1.6) this.n = 0; } };
}

// He's run into the hump, or his head into the hanging tower. That has to look like a blow, or it looks like a move nobody asked for.
when('slabClear', (v, e, run, fx, cam) => { cam.kick = .7; fx.ring(fx.at(e.x, e.y, 0), .5, 3.6, [1.2, 1.7, 2.1], .3, .9); for (let i = 0; i < 14; i++) fx.spark(fx.at(e.x + R(-1, 5), e.y + R(-1.2, 1.8), R(-1, 1)), AX.set(-R(18, 34), R(-1, 2), 0), [1.1, 1.6, 2], R(.2, .4), .045, 0, 0); });
when('slabLeap', (v, e, run, fx, cam) => { cam.kick = 1; fx.ring(fx.at(e.x, e.y + .4, 0), .4, 5.5, [1.3, 1.8, 2.2], .42, 1); fx.burst(e.x, e.y, 24, [1.4, 1.8, 2.2], 16, { a: .9, arc: .9, life: .55 }); });
when('slabTrip', (v, e, run, fx, cam) => { const top = e.k === 'wire', y = e.y + (top ? .7 : -.7), p = fx.at(e.x + .5, y, .8); for (const q of v.hull.bars || []) if (q.k === e.k && Math.abs(q.x - e.x) < 6) q.jolt = 1;
  fx.flash(p, 2.6, [3, 2.3, 1.3], .1); fx.ring(p, .2, 3, [2.6, 1.6, .6], .24, .9); fx.light(p, [3, 1.6, .5], 46, 9, .16); fx.burst(e.x + .5, y, 26, [3, 1.6, .5], 15, { a: top ? 2.7 : 1.3, arc: 1.1, life: .45 }); fx.chunks(e.x + .7, y, top ? 8 : 10, 9, .3); cam.trauma = Math.max(cam.trauma, .75); cam.kick = .8; });
when('peel', (v, e, run, fx, cam, near) => { if (near(e.x, e.y) > 40) return; fx.chunks(e.x, e.y, 6, 7, .42); fx.smoke(e.x, e.y - .4, 4, DUST, 2.4, { w: .9, op: .4, r: 2, life: 1, d: -1.5 }); cam.shake(.12, near(e.x, e.y)); });
when('ktFlat', (v, e, run, fx, cam) => { cam.kick = .35; for (let i = 0; i < 12; i++) fx.smoke(e.x + R(-2, 2), e.y + R(-2, 2), 1, [.8, .74, .6], 5, { d: e.z + .6, w: R(.5, 1.1), grow: 2, op: .5, life: .7 }); fx.ring(fx.at(e.x, e.y, e.z + .8), .6, 6, [1.5, 1.3, 1], .3, .8); });
when('legTell', (v, e, run, fx, cam) => { cam.shake(.3); });
when('legFall', (v, e, run, fx, cam) => { cam.shake(.25); cam.kick = .8; const H = v.hull; H.loose?.rise(run, cam.x); });
when('ramp', (v, e, run, fx, cam) => { cam.kick = 1; cam.shake(.4); fx.ring(fx.at(e.x, e.y + .4, 0), .4, 5, [2.2, 1.7, .8], .4, 1); fx.burst(e.x, e.y, 26, [3, 1.6, .5], 17, { a: .6, arc: .8, life: .6 }); fx.chunks(e.x, e.y - .5, 8, 11, .35); });
when('lungBounce', (v, e, run, fx, cam) => { if (!e.n) return up(v, e, run, fx, cam); for (const s of [-1, 1]) fx.smoke(e.x + s * 1.2, e.y + .1, 3, [.85, .6, .35], 1.4, { vx: s * 5, vy: 1, w: .3, op: .35, life: .4 }); });   // it gives (shock.js, SINK), and then
const up = (v, e, run, fx, cam) => { let q = null; for (const l of v.hull.lungs || []) if (!q || Math.abs(l.x - e.x) < Math.abs(q.x - e.x)) q = l; if (q) q.push = 1; cam.kick = .5; fx.ring(fx.at(e.x, e.y, -.5), .4, 4, [2.6, 1.1, .3], .4, 1); fx.burst(e.x, e.y, 12, [2.6, 1, .25], 9, { a: 1.57, arc: 1.2, life: .5 }); };
when('lungThrow', up);
when('caught', (v, e, run, fx, cam) => { cam.trauma = Math.max(cam.trauma, .8); fx.smoke(e.x - 1, e.y + 1, 16, [.34, .28, .24], 5, { vx: 10, w: 1.4, grow: 2, op: .6, life: .9, r: 2.4 }); fx.chunks(e.x - 1, e.y + .5, 14, 13, .4); fx.burst(e.x - .5, e.y + .6, 18, [3, 1.1, .2], 14, { a: .7, arc: 1.4, life: .5 }); });
when('leadOff', (v, e, run, fx, cam) => { for (let i = 0; i < 10; i++) fx.smoke(cam.x - 17 + R(-2, 3), cam.y + R(-7, 4), 2, DUST, 3, { vx: 9, vy: 1, w: 1.2, grow: 2.2, op: .5, life: 1.1, d: R(-4, .5) }); });
when('legLeap', (v, e, run, fx, cam) => { cam.kick = 1; fx.ring(fx.at(e.x, e.y + .6, 0), .3, 3.2, [1.6, 1.4, 1], .35, .9); });
when('legBlow', (v, e, run, fx, cam) => {
  if (e.n === 5) v.hull.roller?.start(run);
  let n = 0; for (const q of v.hull.ridge || []) if (!q.gone && q.x > e.x - 6 && q.x < e.x + 34 && (q.r * 7 % 1 < .5) && n++ < 3) q.gone = true;
  cam.trauma = 1; cam.kick = 1; for (let i = 0; i < 22; i++) { const x = e.x + R(-24, 30), y = line(run.level, x); fx.smoke(x, y + R(0, .8), 2, DUST, 3, { vy: 5, w: R(.6, 1.5), grow: 2.4, op: .5, life: 1.4, d: R(-5, -1.2) }); if (i % 2) fx.chunks(x, y, 2, 9, .35); } });
when('spireHit', (v, e, run, fx, cam) => { for (let i = 0; i < 14; i++) fx.smoke(e.x - (e.way || 1) * Math.random() * e.l, e.y + R(-.3, .6), 2, DUST, 3, { vy: 3, w: 1, grow: 2, op: .55, life: 1.2, d: R(-4, -1) }); fx.chunks(e.x, e.y, 14, 9, .4); fx.burst(e.x, e.y, 16, [2.6, 1.3, .5], 12, { life: .5 }); });
