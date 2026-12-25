import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { when } from '../events.js';
import { thrift } from './bones.js';
import { mesher, once, Limb, stamp, spring, resist, IVORY } from './parts.js';

import { damp, clamp, lerp } from '../../core/math.js';

// Rod. A fat storm fly on the best seat in the house, and it's waiting for the lightning.
// Everything about it sags except the spike. What it has had so far glows in its belly.
const BLUE = [.5, 1.1, 2.6], PALE = [1.1, 1.9, 2.9], SKIN = [1.2, 1.1, .9];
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
    const t = v.t + f.id * 1.7, st = f.st, T = f.stT || 0, D = v.draw, full = f.full || 0, want = st === 'raise' || st === 'hum' || st === 'bolt' ? 1 : .34, hum = st === 'hum' ? clamp(T / 1.1, 0, 1) : 0;
    v.place(o.g, f.x, f.y, -.15); const vx = (f.x - o.lx) / Math.max(dt, .001); o.lx = f.x; o.lean = damp(o.lean, clamp(vx * -.12, -.2, .2), 8, dt);
    if (st !== o.st) { if (st === 'bolt') o.sq.v = -7; if (st === 'glow') { o.sq.v = 3; o.clap = 1.4; } if (st === 'raise') o.sq.v = 2.4; o.st = st; }
    spring(o.up, want, 260, 15, dt); spring(o.sq, 0, 120, 7, dt); o.clap = Math.max(0, o.clap - dt); const sq = clamp(o.sq.x, -.3, .3), fat = 1 + full * .07, br = .018 * Math.sin(t * 1.6);
    o.body.scale.set((1 - sq * .5 + br) * fat, 1 + sq + br, (1 - sq * .5 + br) * fat); o.body.rotation.z = o.lean; const h = 1.6 * (1 + sq + br); o.top.position.set(-Math.sin(o.lean) * h, h, .04); o.top.rotation.z = o.lean * .5 + (want === 1 ? 0 : .1 * Math.sin(t * .7)) + (st === 'raise' || hum ? .02 * Math.sin(t * 70) : 0); o.horn.scale.set(1, o.up.x, 1);
    const flap = o.clap > 0 ? .75 * Math.sin(t * 34) : hum ? .16 * Math.sin(t * 60) : .06 * Math.sin(t * 2.1); o.wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.set(0, s * (-.35 - Math.abs(flap) * .7), s * (.25 + flap)); });
    // Legs crossed in front of it, arms folded over it. It has settled in. When the spike goes up, so do the hands.
    o.legs.forEach((l, i) => { const s = i ? 1 : -1; l.pose(s * .86, .74, .8, -s * .4, .07, 1.36 + i * .1, s); });
    o.arms.forEach((a, i) => { const s = i < 2 ? -1 : 1, n = i % 2, k = o.up.x > .6 ? 1 : 0; o['k' + i] = damp(o['k' + i] || 0, k, 10, dt); const q = o['k' + i]; a.pose(s * (.66 + n * .12), 1.16 - n * .2, .66, lerp(s * .1, s * .98, q), lerp(1.0 - n * .17, 1.66 - n * .34, q), lerp(1.14 + n * .1, .7, q), s); });
    stamp(v, o, f); resist(v, f, 1);
    // The light in it: every bolt stays. Behind the crossed legs, where it's thinnest.
    const lit = .12 + full * .3 + hum * .5 + (st === 'glow' ? .9 * Math.exp(-T * 1.2) : 0), y = f.y + .66; if (lit > .14) { D.glow(f.x, y - .08, 1.05 * fat, BLUE, lit * (.55 + .15 * Math.sin(t * 13)), 1.4); for (let i = 0; i < full; i++) { const a = t * (1.3 + i * .4) + i * 2.1, x = f.x + Math.cos(a) * .4, z = y + Math.sin(a * 1.3) * .24; D.streak(x, z, x + Math.sin(a * 5) * .28, z + Math.cos(a * 4) * .22, .02, .035, PALE, .8, 1.45); } }
    const ty = f.y + h + .36 + 1.2 * o.up.x; if (st === 'raise' || hum) { D.glow(f.x, ty, .45 + hum * .7, BLUE, .35 + hum * .45, .1); if (Math.random() < .2 + hum * .6) { const a = Math.random() * 6.283, r = .3 + hum * .7; D.streak(f.x, ty, f.x + Math.cos(a) * r, ty + Math.sin(a) * r, .015, .04, PALE, .9, .1); } }
  },
};
// The strike. It has been looking forward to this.
const jag = (D, x0, y0, x1, y1, w, d, k) => { const n = 9; let px = x0, py = y0; for (let i = 1; i <= n; i++) { const u = i / n, x = lerp(x0, x1, u) + (i < n ? (Math.random() - .5) * 1.5 : 0), y = lerp(y0, y1, u); D.beam(px, py, x, y, w, PALE, k, d); px = x; py = y; } };
const strikes = []; when('rodBolt', (v, e, run, fx, cam) => { strikes.push({ x: e.x, y: e.y, t: 0, r: run }); const p = fx.at(e.x, e.y + 2.8, .2); fx.flash(p, 3, PALE, .12); fx.light(p, [.6, .8, 1], 170, 34, .35); fx.burst(e.x, e.y + .1, 30, PALE, 13, { a: Math.PI / 2, arc: 1.5, life: .4 }); cam.shake(.3); v.sky.strike = .5; v.hull.strike?.(cam, 1.2); });
export function drawStrikes(v, dt) { for (let i = strikes.length - 1; i >= 0; i--) { const s = strikes[i]; s.t += dt; if (s.t > .22 || s.r !== v.hull.run) { strikes.splice(i, 1); continue; } const k = s.t < .06 ? 1 : 1 - (s.t - .06) / .16; jag(v.draw, s.x + 3, s.y + 26, s.x, s.y + 2.9, .16, .1, k); jag(v.draw, s.x + 3, s.y + 26, s.x, s.y + 2.9, .07, .1, k); } }
