import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { when } from '../events.js';
import { thrift } from './bones.js';
import { mesher, once, Limb, stamp, spring, resist, IVORY } from './parts.js';

import { damp, clamp, lerp } from '../../core/math.js';

// Rod. A fat storm fly on the best seat in the house, and it's waiting for the lightning.
// Everything about it sags except the spike. What it has had so far glows in its belly.
const BLUE = [.35, 1.1, 3], DEEP = [.05, .5, 2.6], PALE = [1.1, 1.9, 2.9], SKIN = [1.2, 1.1, .9];
const belly = () => { // a pear that has been sitting for years, in rolls
  const m = mesher(4), P = [[.02, 0], [.72, .01], [.98, .1], [1.1, .3], [1.09, .52], [.97, .72], [.9, .78], [.9, .84], [.82, 1.02], [.68, 1.18], [.62, 1.23], [.58, 1.3], [.42, 1.42], [.02, 1.48]];
  m.lathe('bone_plain', P.map(([r, y]) => [r, y]), 22, { axis: 'y', hue: SKIN, shade: r => [.4, .5, .75, 1, 1.15, 1.1, .72, 1, 1.2, 1.1, .72, 1.1, 1.2, 1.2][r] });
  for (const [a, y, r] of [[.75, .62, 1.02], [-.62, .95, .86], [.95, 1, .82], [-1.1, .5, 1.08], [.18, 1.26, .6], [-.25, 1.34, .52]]) { m.at(Math.sin(a) * r, y, Math.cos(a) * r * .98, 0, 1, a); m.plate('painted', [[-.05, -.05], [.03, -.06], [.07, -.01], [.05, .05], [-.02, .06], [-.07, .01]], -.03, .012, .008, { hue: [.85, .5, .3] }); } m.at(0, 0, 0); return m;
};
const head = () => { // round, and nothing on it: no eyes, no mouth. Only the socket for the spike
  const m = mesher(4), P = [[.02, -.3], [.2, -.25], [.32, -.1], [.33, .06], [.26, .22], [.12, .31], [.02, .33]]; m.lathe('bone_plain', P, 16, { axis: 'y', hue: [1.35, 1.25, 1.02], shade: r => [.5, .65, .95, 1.15, 1.25, 1.3, 1.3][r] });
  m.lathe('bronze', [[.13, .27], [.15, .33], [.1, .4], [.07, .42]], 10, { axis: 'y', tint: 1.3 }); m.lathe('plate_dark', [[.3, -.2], [.36, -.17], [.3, -.12]], 14, { axis: 'y', tint: 1.6 }); return m;
};
const spike = () => { const m = mesher(4); for (const [r, a, b] of [[.05, 0, .42], [.036, .38, .8], [.022, .76, 1.2]]) m.tube(r > .04 ? 'bronze' : 'plate_dark', [[0, a, 0], [0, (a + b) / 2, 0], [0, b, 0]], r, 7, { hue: [1.7, 1.7, 1.8] }); for (const y of [.4, .78]) { m.at(0, y, 0); m.lathe('bronze', [[.03, -.04], [.065, -.03], [.065, .03], [.03, .04]], 8, { axis: 'y', tint: 1.4 }); } m.at(0, 0, 0); return m; };
const wing = () => { // two sizes too small for him
  const m = mesher(3), E = [[0, 0], [.2, .1], [.46, .13], [.6, .04], [.5, -.09], [.24, -.1]]; m.poly('bone_plain', E.map(([x, y]) => [x, y, 0]), { hue: [1.1, 1.25, 1.3], tint: 1.1 }); m.poly('bone_plain', E.map(([x, y]) => [x, y, -.01]).reverse(), { hue: [1.1, 1.25, 1.3], tint: .7 });
  for (const [x, y] of [[.5, .1], [.56, .02], [.44, -.07]]) m.tube('bronze', [[0, 0, .01], [x * .5, y * .6, .015], [x, y, .01]], .011, 4); return m;
};

VIEWS.rod = {
  make(v, f) {
    const g = new THREE.Group(), body = new THREE.Group(), top = new THREE.Group(), horn = once('rod.spike', v, spike), wings = [-1, 1].map(s => { const w = once('rod.wing', v, wing); w.position.set(s * .4, 1.3, .2); w.scale.set(s * 1.25, 1.25, 1); return w; });
    top.add(once('rod.head', v, head), horn); horn.position.y = .36; body.add(once('rod.belly', v, belly), ...wings); g.add(body, top);
    const legs = [], arms = []; for (const s of [-1, 1]) { const l = new Limb(v, .66, .86, .07); legs.push(l); g.add(l.g); for (const y of [0, 1]) { const a = new Limb(v, .34, .4, .05); arms.push(a); body.add(a.g); } }
    thrift(v, g); return { g, body, top, horn, wings, legs, arms, up: { x: .3, v: 0 }, sq: { x: 0, v: 0 }, lx: f.x, clap: 0, lean: 0 };
  },
  update(v, f, o, dt) {
    const t = v.t + f.id * 1.7, st = f.st, T = f.stT || 0, D = v.draw, full = f.full || 0, want = st === 'spike' || st === 'hum' || st === 'bliss' && T < .25 ? 1 : .34, hum = f.hot || 0;
    v.place(o.g, f.x, f.y, -.15); const vx = (f.x - o.lx) / Math.max(dt, .001); o.lx = f.x; o.lean = damp(o.lean, clamp(vx * -.12, -.2, .2), 8, dt);
    if (st !== o.st) { if (st === 'bliss') { o.sq.v = -7; o.clap = 1.3; } if (st === 'spike') o.sq.v = 2.4; o.st = st; }
    spring(o.up, want, 260, 15, dt); spring(o.sq, 0, 120, 7, dt); o.clap = Math.max(0, o.clap - dt); const sq = clamp(o.sq.x, -.3, .3), fat = 1 + full * .07, br = .018 * Math.sin(t * 1.6);
    o.body.scale.set((1 - sq * .5 + br) * fat, 1 + sq + br, (1 - sq * .5 + br) * fat); o.body.rotation.z = o.lean; const h = 1.6 * (1 + sq + br); o.top.position.set(-Math.sin(o.lean) * h, h, .04); o.top.rotation.z = o.lean * .5 + (want === 1 ? 0 : .1 * Math.sin(t * .7)) + (st === 'spike' || hum ? .02 * Math.sin(t * 70) : 0); o.horn.scale.set(1, o.up.x, 1);
    const flap = o.clap > 0 ? .75 * Math.sin(t * 34) : hum ? .16 * Math.sin(t * 60) : .06 * Math.sin(t * 2.1); o.wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.set(0, s * (-.35 - Math.abs(flap) * .7), s * (.25 + flap)); });
    // Legs crossed in front of it, arms folded over it. It has settled in. When the spike goes up, so do the hands.
    o.legs.forEach((l, i) => { const s = i ? 1 : -1; l.pose(s * .86, .74, .8, -s * .4, .07, 1.36 + i * .1, s); });
    o.arms.forEach((a, i) => { const s = i < 2 ? -1 : 1, n = i % 2, k = o.up.x > .6 ? 1 : 0; o['k' + i] = damp(o['k' + i] || 0, k, 10, dt); const q = o['k' + i]; a.pose(s * (.66 + n * .12), 1.16 - n * .2, .66, lerp(s * .1, s * .98, q), lerp(1.0 - n * .17, 1.66 - n * .34, q), lerp(1.14 + n * .1, .7, q), s); });
    stamp(v, o, f); resist(v, f, 1);
    // The light in it: every bolt stays. Behind the crossed legs, where it's thinnest.
    const lit = .12 + full * .3 + hum * .5 + (st === 'bliss' ? .9 * Math.exp(-T * 1.2) : 0), y = f.y + .66; if (lit > .14) { D.glow(f.x, y - .08, 1.05 * fat, BLUE, lit * (.55 + .15 * Math.sin(t * 13)), 1.4); for (let i = 0; i < full; i++) { const a = t * (1.3 + i * .4) + i * 2.1, x = f.x + Math.cos(a) * .4, z = y + Math.sin(a * 1.3) * .24; D.streak(x, z, x + Math.sin(a * 5) * .28, z + Math.cos(a * 4) * .22, .02, .035, PALE, .8, 1.45); } }
    const ty = f.y + h + .36 + 1.2 * o.up.x; if (st === 'spike' || hum) { D.glow(f.x, ty, .45 + hum * .7, BLUE, .35 + hum * .45, .1); if (Math.random() < .2 + hum * .6) { const a = Math.random() * 6.283, r = .3 + hum * .7; D.streak(f.x, ty, f.x + Math.cos(a) * r, ty + Math.sin(a) * r, .015, .04, PALE, .9, .1); } }
  },
};
// The strike. It has been looking forward to this.
const jag = (D, x0, y0, x1, y1, w, d, k) => { const n = 9; let px = x0, py = y0; for (let i = 1; i <= n; i++) { const u = i / n, x = lerp(x0, x1, u) + (i < n ? (Math.random() - .5) * 1.5 : 0), y = lerp(y0, y1, u); D.beam(px, py, x, y, w, PALE, k, d); px = x; py = y; } };
const strikes = [], SIDES = [.9, -1.4], BANDS = [[-.2, .16, .9], [-.42, .2, .55], [.24, .2, .5]];
when('rodBolt', (v, e, run, fx, cam) => { const x = e.x, y = e.f.y; strikes.push({ x, y, t: 0, r: run, steel: e.steel || [] }); const p = fx.at(x, y + 2.8, .2); fx.flash(p, 3, PALE, .12); fx.light(p, [.6, .8, 1], 170, 34, .35); fx.burst(x, y + .1, 30, PALE, 13, { a: Math.PI / 2, arc: 1.5, life: .4 }); cam.shake(.3); v.sky.strike = .5; v.hull.strike?.(cam, 1.2); });
// Three was one too many.
when('rodBurst', (v, e, run, fx, cam) => { fx.boom(e.x, e.y, 3.2, [.6, 1.3, 2.8]); fx.ring(fx.at(e.x, e.y, .3), .5, 4.4, PALE, .4); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; fx.burst(e.x, e.y, 6, PALE, 17, { a, arc: .12, life: .4 }); } cam.shake(.5); });
export function drawStrikes(v, dt) { for (let i = strikes.length - 1; i >= 0; i--) { const s = strikes[i]; s.t += dt; if (s.t > .22 || s.r !== v.hull.run) { strikes.splice(i, 1); continue; } const k = s.t < .06 ? 1 : 1 - (s.t - .06) / .16; jag(v.draw, s.x + 3, s.y + 26, s.x, s.y + 2.9, .16, .1, k); jag(v.draw, s.x + 3, s.y + 26, s.x, s.y + 2.9, .07, .1, k); for (const q of s.steel) for (const d of SIDES) jag(v.draw, q.x0, q.y0 + .1, q.x1, q.y1 + .1, .06, d, k); }
  // Steel that's about to be struck goes blue, and the closer the bolt, the bluer. Not on its white edge, where blue
  // would only make it whiter and white means "stand here": below it, all along the front, and above it, in little sparks that stand up.
  const D = v.draw, t = v.t; for (const q of v.hull.run.T.floors) { if (!(q.hot > 0) || !q.live) continue; const h = q.hot, w = q.x1 - q.x0, beat = .75 + .25 * Math.sin(t * (14 + 30 * h));
    for (const [y, r, k] of BANDS) D.streak(q.x0, q.y0 + y, q.x1, q.y1 + y, r * (.6 + .6 * h), r * (.6 + .6 * h), DEEP, k * (.35 + .65 * h) * beat, 1.14, 1);
    const n = Math.max(3, Math.round(w / .62)); for (let i = 0; i < n; i++) { const u = (i + .5) / n, tick = Math.floor(t * 22 + i * 7.3), r = Math.abs(Math.sin(tick * 12.9898 + i * 78.233) * 43758.5453) % 1; if (r > .35 + .6 * h) continue; const x = q.x0 + u * w + (r - .3) * .5, y = lerp(q.y0, q.y1, u), a = (.3 + 1.1 * h) * (.45 + .55 * r), m = (r * 7 % 1 - .5) * .34; D.streak(x, y, x + m, y + a * .5, .035, .05, BLUE, .9, .95); D.streak(x + m, y + a * .5, x + m * .2, y + a, .012, .035, BLUE, .9, .95); } } }
