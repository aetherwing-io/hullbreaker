import { THREE } from '../shared.js';
import { VIEWS, BOLT_VIEWS } from '../foes.js';
import { when } from '../events.js';
import { thrift } from './bones.js';
import { hide } from './hide.js';
import { mesher, once, shell, orb, loft, prow, Limb, Feet, stamp, stampAt, swing, spring, resist, IVORY } from './parts.js';
import { ACID } from '../mesher.js';
import { damp, clamp } from '../../core/math.js';

const EDGE = [.42, 1.02, .07], DUST = [.3, .26, .22], STEAM = [.5, .62, .66], HOT = [1.1, 2.6, .25];

// The wall: three overlapping slabs of ivory on a dark frame, toothed at the
// foot, with one slit it looks through. Outlines are [z, y].
const slabs = [
  [[-.62, -1.28], [.62, -1.28], [.86, -.98], [.92, -.36], [-.92, -.36], [-.86, -.98]],
  [[-.94, -.42], [.94, -.42], [1.0, .12], [.94, .5], [-.94, .5], [-1.0, .12]],
  [[-.92, .44], [.92, .44], [.82, 1.02], [.4, 1.34], [-.4, 1.34], [-.82, 1.02]],
];
const wall = i => () => {
  const m = mesher(4), y = i * 0, lean = [.12, .0, -.1][i];
  prow(m, 'bone', slabs[i], [.1, .2, .08][i], y, -.12, .12, .07, { tint: [.95, 1.05, 1.12][i], lift: (a, b) => -(a * a) * .22 + 0 * lean, strips: 7 });
  const S = slabs[i], y0 = S[0][1], y1 = S[3][1], w = Math.max(...S.map(q => q[0]));
  for (const z of [-1, 1]) { m.at([.02, .1, 0][i], (y0 + y1) / 2, z * (w - .06), 0, 1, 0); m.box('plate_dark', -.16, -(y1 - y0) / 2 + .04, -.07, .1, (y1 - y0) / 2 - .04, .07, .03, { tint: 1.5 }); m.at([.02, .1, 0][i], (y0 + y1) / 2, z * (w - .06), 0, 1, Math.PI); m.box('plate_dark', -.1, -(y1 - y0) / 2 + .04, -.07, .16, (y1 - y0) / 2 - .04, .07, .03, { tint: 1.5 }); }
  if (i === 0) for (let k = -2; k <= 2; k++) prow(m, 'bone', [[k * .25 - .09, 0], [k * .25 + .09, 0], [k * .25, -.26]].reverse(), .12, -1.24, -.05, .05, .02, { tint: 1.25 });
  if (i === 1) { m.at(.335, .26, 0, 0, 1, Math.PI / 2); m.box('dark', -.42, -.07, -.05, .42, .07, 0, .02); m.lamp(0, 0, .012, .7, .04, ACID, 2.5); for (const z of [-.6, -.2, .2, .6]) { m.at(.33 - z * z * .22, -.16, 0, 0, 1, Math.PI / 2); m.bolt(-z, 0, 0, .05); } }
  if (i === 2) prow(m, 'bone', [[-.12, 1.2], [.12, 1.2], [.16, 1.52], [0, 1.72], [-.16, 1.52]], .06, 0, -.07, .09, .03, { tint: 1.2 });
  m.at(0, 0, 0); return m;
};
const frame = () => { const m = mesher(4); m.at(-.06, 0, 0); m.box('plate_dark', -.1, -1.1, -.5, .08, 1.1, .5, .05, { tint: 1.3 }); for (const y of [-.7, 0, .7]) { m.at(-.1, y, 0); m.box('bronze', -.12, -.08, -.62, .06, .08, .62, .03, { tint: 1.3 }); } m.at(0, 0, 0); return m; };
const torso = () => {
  const m = mesher(4.5); loft(m, 'plate_dark', [[-.72, -.02, .2, .22], [-.5, .0, .42, .42, 2.4], [.0, .04, .5, .5, 2.4], [.34, .0, .36, .38], [.5, -.04, .2, .22]], { around: 12, tint: 1.35, lo: .3 });
  m.at(-.08, .02, 0); shell(m, 'plate_dark', .72, .64, .6, { seg: 5, arch: .1, pow: 2.6, around: 14, hue: [2.9, 2.7, 2.3] }); m.at(0, 0, 0);
  // Two stacks that vent before it goes, and the furnace you see from behind.
  for (const z of [-.24, .24]) { m.at(-.5, .5, z, .5); m.lathe('bronze', [[.0, .3], [.075, .3], [.1, .34], [.12, .3], [.1, .0]].reverse(), 9, { axis: 'y', tint: 1.5 }); }
  m.at(-.74, .0, 0, 0, 1, -Math.PI / 2); m.lathe('bronze', [[.3, -.12], [.3, .06], [.22, .1], [.2, .02]], 14, { tint: 1.4 }); m.lathe('dark', [[.2, .03], [0, .05]], 14); for (let i = 0; i < 3; i++) m.box('plate_dark', -.22, -.13 + i * .11, .05, .22, -.09 + i * .11, .09, .01);
  m.at(0, 0, 0); return m;
};
const head = () => { const m = mesher(5); loft(m, 'plate_dark', [[-.16, 0, .1, .12, 3], [-.12, 0, .19, .2, 3], [.14, -.01, .17, .19, 3], [.27, -.05, .09, .12, 3], [.29, -.05, 0, 0]], { around: 12, lo: .45 }); for (const z of [-1, 1]) { m.at(.13, .03, z * .19, 0, 1, z > 0 ? .45 : Math.PI - .45); m.lamp(0, 0, 0, .16, .04, ACID, 2.2); } m.at(.0, .16, 0, 2.4); m.plate('bone', [[0, -.05], [.26, 0], [0, .05]], -.02, .022, .01, { hue: IVORY }); m.at(0, 0, 0); return m; };
const foot = () => { const m = mesher(5); m.at(0, 0, 0); loft(m, 'bone', [[-.24, .07, .07, .13, 4], [-.2, .09, .1, .17, 4], [.1, .08, .09, .18, 4], [.34, .04, .045, .14, 3], [.38, .035, 0, 0]], { around: 10, lo: .4 }); return m; };

VIEWS.bulwark = {
  make(v) {
    const g = new THREE.Group(), body = new THREE.Group(), sh = new THREE.Group(), T = once('bul.torso', v, torso), H = once('bul.head', v, head), W = [0, 1, 2].map(i => once('bul.wall' + i, v, wall(i))), F = once('bul.frame', v, frame);
    body.add(T, H); sh.add(F, ...W); g.add(body, sh);
    const legs = [0, 1].map(i => new Limb(v, .72, .8, .13, { k1: 'plate_dark' })), arms = [0, 1].map(() => new Limb(v, .6, .62, .085)), shoes = [0, 1].map(() => once('bul.foot', v, foot));
    for (const l of [...legs, ...arms]) g.add(l.g); g.add(...shoes);
    thrift(v, g); hide(v, g);
    const o = { g, body, sh, W, F, H, legs, arms, shoes, parts: [T, H, W[0], W[1], W[2], legs[0].a, legs[0].b, legs[1].a, arms[0].a, arms[1].b, shoes[0]], bob: { x: 0, v: 0 }, lean: { x: 0, v: 0 }, push: { x: 0, v: 0 }, lift: 0, look: 0 };
    o.feet = new Feet([[.3, .34, 0], [-.32, -.34, 1]], { reach: .5, lift: .34, quick: .34, step: q => { o.bob.v -= 1.5; o.stomp = q; } }); return o;
  },
  update(v, f, o, dt) {
    const p = v.run.p, st = f.st, t = v.t + f.id, air = !f.on, bare = f.shield <= 0;
    v.place(o.g, f.x, f.y, f.d || 0); if (f.up) o.g.rotateZ(f.up); if (f.big) o.g.scale.setScalar(f.big); const s = swing(o.g, o, f.dir, dt, 7, .42), holds = st === 'hug' || st === 'dangle';
    const brace = st === 'brace' ? Math.min(1, f.stT / .4) : 0, ram = st === 'ram', dug = st === 'spent' || st === 'dazed', shed = st === 'shed';
    const bob = spring(o.bob, brace ? -.16 : air ? .1 : dug ? -.24 : bare ? -.12 : st === 'asleep' ? -.2 + Math.sin(t * 1.6) * .03 : 0, 190, 15, dt), lean = spring(o.lean, brace ? .3 : ram ? -.34 : dug ? -.36 + Math.sin(t * 9) * .02 : shed ? .26 : air ? clamp(f.vy * .02, -.2, .25) : bare ? -.3 : st === 'asleep' ? -.16 + Math.sin(t * 1.6) * .02 : -.06, 170, 15, dt), push = spring(o.push, -f.recoil * .22, 300, 20, dt);
    if (o.stomp) { v.fx.smoke(o.stomp.x, o.stomp.y + .06, 2, DUST, 1.1, { w: .26, op: .4, life: .45 }); o.stomp = null; }
    const by = 1.42 + bob, bx = -.42 + push * .5 - brace * .16, cl = Math.cos(lean), sl = Math.sin(lean), jit = brace ? Math.sin(t * 66) * .012 : 0;
    o.body.position.set(bx + jit, by, 0); o.body.rotation.z = lean;
    const a = Math.atan2(p.y + 1 - f.y - 2, (p.x - f.x) * s || .01); o.look = damp(o.look, Math.abs(a) > 1.8 ? 0 : clamp(a, -.4, .7), 8, dt);
    o.H.position.set(.42, .36, 0); o.H.rotation.z = o.look - lean * .7;
    if (holds) { o.H.position.set(.3, .42, .3); o.H.rotation.z = -.25 + Math.sin(t * 31) * .05 * f.fright; }   // cheek against it
    // The shield: carried upright, hauled up in the brace, buried after.
    if (bare) for (const w of o.W) w.visible = false; o.sh.visible = !bare; o.lift = damp(o.lift, brace ? .42 : dug ? -.1 : 0, 10, dt);
    const turn = f.st === 'turn' ? Math.sin(Math.min(1, f.swing) * Math.PI) : 0, hurt = 1 - f.shield / (f.full || 1);
    o.sh.position.set(.78 + push - brace * .3 + (ram ? .16 : 0) - turn * .1, 1.32 + o.lift + bob * .35, 0); o.sh.rotation.set(Math.sin(t * 40) * .02 * f.recoil, 0, lean * .55 + (ram ? -.12 : 0) + (dug ? -.12 : 0) + push * .3);
    o.W.forEach((w, i) => { const loose = Math.max(0, hurt - .25 - i * .12) * .5; w.position.set(loose * .18, 0, 0); w.rotation.set((i - 1) * loose * .35, 0, loose * .25 * (i % 2 ? 1 : -1)); });
    const F = o.feet.update(v, f, s, dt, !air);
    o.legs.forEach((l, i) => {
      const z = i ? -.32 : .32, hx = bx - .08, hy = by - .32; let fx, fy; if (air) { fx = hx + (i ? -.25 : .3); fy = hy - 1.02; } else { fx = (F[i].x - f.x) * s; fy = F[i].y - f.y; }
      l.pose(hx, hy, z, fx, fy + .14, z * 1.15, 1); o.shoes[i].position.set(fx, fy, z * 1.15); o.shoes[i].rotation.z = air ? -.4 : F[i].u >= 0 ? -.35 * Math.sin(F[i].u * Math.PI) : 0;
    });
    o.arms.forEach((l, i) => {
      const z = i ? -.5 : .5, ax = bx + .16 * cl - .12 * sl, ay = by + .16 * sl + .12 * cl;
      if (!bare) l.pose(ax, ay, z, o.sh.position.x - .1, o.sh.position.y + (i ? .3 : -.35), z * .8, -1);
      else { const k = shed ? .4 + Math.sin(t * 22) * .15 : 0, w = Math.sin(o.feet.p[i].x * 2.2) * .3; l.pose(ax, ay, z, ax + .5 + w + k * .3, ay - .55 + k, z * 1.1, -1); }
    });
    if (holds) embrace(o, f, t, bx, by);
    stamp(v, o, f); resist(v, f, 1.7);
    // The lit edge is the part you can't shoot through. Three lengths of it, one to a
    // slab, and each goes out as that slab gives. It dims while the wall swings edge-on.
    const k = brace, lean2 = o.sh.rotation.z, cx = o.sh.position.x, cy = f.y + o.sh.position.y, R = (lx, ly) => [f.x + s * (cx + lx * Math.cos(lean2) - ly * Math.sin(lean2)), cy + lx * Math.sin(lean2) + ly * Math.cos(lean2)];
    if (!bare) {
      const open = st === 'asleep' ? .16 + .1 * Math.sin(t * 1.6) : 1 - turn * .85, hitf = f.flashS > 0 ? 1 : 0; if (hitf) f.flashS -= dt;
      if (!f.up) for (let i = 0; i < 3; i++) { const [y0, y1] = [[-1.24, -.44], [-.4, .46], [.52, 1.3]][i], lost = hurt > [.85, .3, .58][i], flick = lost ? 0 : hurt > [.7, .18, .44][i] ? .45 + .4 * Math.sin(t * 31 + i * 2) : 1; if (flick <= 0) continue; const w = .042 + k * .035 + hitf * .05; for (const lx of [.3, -.16]) { const [x0, a0] = R(lx, y0), [x1, a1] = R(lx, y1); v.draw.beam(x0, a0, x1, a1, lx > 0 ? w * 1.3 : w, k > .2 || hitf ? HOT : EDGE, flick * open * (lx > 0 ? .9 : .35), .98); } }
      if (hurt < .58 && !f.up) { const [x0, a0] = R(.3, 1.3), [x1, a1] = R(-.16, 1.34); v.draw.beam(x0, a0, x1, a1, .045, k > .2 ? HOT : EDGE, .8 * open, .98); }
      const [gx, gy] = R(.36, .0); v.draw.glow(gx, gy, .9 + k * .6 + hitf * .4, [.45, 1.1, .1], (.08 + k * .34 + hitf * .3) * open, .7); if (k > .5) { const [qx, qy] = R(.42, .26); v.draw.sprite(3, qx, qy, .8 * k, HOT, k * .8, 1, .3); }
    } else if (k > 0) v.draw.glow(f.x + s * .3, f.y + by + .36, .3 + k * .5, [.6, 1.5, .12], k * .7, .5);
    if (brace && Math.random() < .5) for (const z of [-.3, .3]) v.fx.smoke(f.x - s * .95, f.y + 2.2, 1, STEAM, .8, { vx: -s * 1.8, vy: 3.4, w: .24, op: .5, life: .5, d: z });
    if (ram && f.on) { if (Math.random() < .8) v.fx.burst(f.x + s * 1.1, f.y + .08, 3, [2.6, 1.5, .4], 9, { a: s > 0 ? 2.4 : .75, arc: .5, life: .25 }); v.fx.smoke(f.x - s * .5, f.y + .1, 1, DUST, 1.6, { w: .4, op: .45, life: .5 }); }
    if (dug && Math.random() < .12) v.fx.smoke(f.x - s * .9, f.y + 1.5, 1, STEAM, .8, { vy: 2, w: .2, op: .4, life: .6 });
  },
};
// Both arms and both legs round something thicker than he is (SHOCK). In front of it you see one
// of each. Under the bridge his feet have lost it: they go on walking.
function embrace(o, f, t, bx, by) {
  const k = f.fright, w = f.st === 'dangle', shiver = Math.sin(t * 43) * .02 * k;
  o.arms.forEach((l, i) => l.pose(bx + .3, by + .2, i ? -.5 : .72, bx + 1.42 + shiver, by + .34 + (i ? .1 : -.08), i ? -1.5 : 2.5, -1));
  o.legs.forEach((l, i) => {
    const z = i ? -.36 : .6, hx = bx - .02, hy = by - .34, a = t * 9 + i * Math.PI, fx = w ? hx - .25 + Math.cos(a) * .55 : hx + 1.05 + shiver, fy = w ? hy - 1.15 + Math.max(0, Math.sin(a)) * .4 : hy - .42 - i * .1;
    l.pose(hx, hy, z, fx, fy + .14, w ? z : i ? -1.3 : 2.1, 1); o.shoes[i].position.set(fx, fy, w ? z : i ? -.9 : 1.5); o.shoes[i].rotation.z = w ? -.5 + Math.sin(a) * .5 : .9;
  });
}
let slab = null;
BOLT_VIEWS.slab = (v, b) => {
  if (!slab) { slab = new THREE.Group(); const q = new THREE.Group(); q.add(once('bul.frame', v, frame), ...[0, 1, 2].map(i => once('bul.wall' + i, v, wall(i)))); slab.add(q); slab.userData.q = q; }
  const flat = Math.min(1, b.t / .32), end = Math.max(0, Math.min(1, (b.life - b.t) * 3)); v.place(slab, b.x, b.y + .02 + (1 - flat * flat) * 1.1, 0);
slab.scale.x = b.dir < 0 ? -1 : 1; slab.userData.q.rotation.set(0, 0, Math.PI / 2 * flat * (2 - flat)); slab.userData.q.scale.setScalar(.92 * end + .001); stampAt(v, slab);
  if (b.hot && Math.abs(b.vx) > 3) { if (!b.air && Math.random() < .8) v.fx.burst(b.x - Math.sign(b.vx) * .8, b.y, 3, [2.6, 1.5, .4], 9, { a: Math.atan2(1, -Math.sign(b.vx)), arc: .5, life: .22 }); v.draw.streak(b.x - b.vx * .09, b.y + .1, b.x, b.y + .1, .1, .3, [.5, 1.2, .1], .3, .3); }
};
when('wake', (v, e, run, fx) => { for (const z of [-.3, .3]) fx.smoke(e.x, e.y + .8, 3, STEAM, 1.2, { vy: 3, w: .25, op: .5, life: .5, d: z }); fx.flash(fx.at(e.x + e.f.dir, e.y, .9), 1.2, [1.1, 2.6, .25], .1); });
when('slam', (v, e, run, fx, cam, near) => { for (const s of [-1, 1]) fx.smoke(e.x + s * .7, e.y + .1, Math.round(4 * e.v) + 1, DUST, 2, { vx: s * 4, w: .4, op: .45, life: .6 }); fx.burst(e.x, e.y + .1, Math.round(9 * e.v), [2.4, 1.5, .5], 9, { a: Math.PI / 2, arc: 1.2, life: .3 }); cam.shake(.2 * e.v, near(e.x, e.y)); });
when('shed', (v, e, run, fx, cam) => { fx.burst(e.x, e.y, 26, [2.2, 2.3, 1.6], 14, { life: .45 }); fx.flash(fx.at(e.x, e.y, .6), 2.4, [1.6, 2.4, .6], .09); cam.shake(.35); });
when('kickSlab', (v, e, run, fx, cam) => { fx.burst(e.x, e.y, 14, [2.6, 1.6, .4], 11, { life: .3 }); fx.flash(fx.at(e.x, e.y, .5), 1.3, [1.6, 2.4, .6], .06); cam.shake(.2); });
