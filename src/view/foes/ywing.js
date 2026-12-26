import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { mesher, once, orb, stamp, resist, IVORY } from './parts.js';
import { hide } from './hide.js';
import { ACID } from '../mesher.js';
import { damp, clamp } from '../../core/math.js';
import { STAR, RING } from '../draw.js';
import { when } from '../events.js';
import { drawHalf } from '../guns.js';
import { HUE } from '../fx.js';

const FLAME = [.75, 2.2, .22], WAKE = [.85, 1.2, .62];   // between the shell's ivory and the rocket's green: nothing new
// Outlines are drawn for the upper arm; the lower one is its mirror image.
const side = (s, pts) => (s > 0 ? pts : pts.map(([x, y]) => [x, -y]).reverse());
// Local space: claws toward +x, rocket toward -x.
function arm(v, s) {
  const g = new THREE.Group(), tip = new THREE.Group();
  g.add(once('ywing.arm' + s, v, () => {
    const m = mesher(6);
  // Heavy chain, light chain: the two halves of an antibody's arm.
  m.box('plate_dark', 0, -.075, -.1, .62, .075, .1, .035, { tint: 1.7 });
  m.plate('bone', side(s, [[.02, .04], [.6, .05], [.66, .12], [.5, .24], [.1, .2]]), -.13, .14, .045, { hue: IVORY, tint: 1.3 });
  m.plate('bone', side(s, [[.16, .22], [.5, .26], [.42, .36], [.2, .33]]), -.08, .1, .03, { hue: IVORY, tint: .85 });
  m.lathe('bronze', [[.13, -.13], [.13, .13], [.07, .16], [0, .16]], 10, { tint: 1.3 }); m.at(.62, 0, 0); m.lathe('bronze', [[.1, -.12], [.1, .12], [.05, .15], [0, .15]], 10, { tint: 1.3 });
    return m;
  }));
  tip.add(once('ywing.claw' + s, v, () => {
    const m = mesher(6); m.plate('bone', side(s, [[0, -.09], [.3, -.2], [.4, -.02], [.3, .06], [.04, .1]]), -.07, .09, .035, { hue: IVORY, tint: 1.5 });
  m.plate('bone', side(s, [[.28, -.2], [.68, -.48], [.54, -.14], [.36, 0]]), -.05, .06, .035, { hue: IVORY, tint: 2 });
  m.plate('plate_dark', side(s, [[.02, -.14], [.3, -.25], [.32, -.18], [.04, -.06]]), -.09, .06, .02, { tint: 1.6 });
    return m;
  }));
  tip.position.x = .62; g.add(tip); g.position.set(.12, s * .06, 0); return { g, tip, s };
}
VIEWS.ywing = {
  make(v, f) {
    const g = new THREE.Group(), body = new THREE.Group();
    body.add(once('ywing.stem', v, () => {
    const m = mesher(6);
    m.box('plate_dark', -.62, -.1, -.13, .06, .1, .13, .04, { tint: 1.6 });
    for (const s of [-1, 1]) m.plate('bone', side(s, [[-.56, .05], [.02, .06], [-.04, .2], [-.46, .15]]), -.15, .16, .04, { hue: IVORY });
    for (let i = 0; i < 3; i++) m.box('bronze', -.52 + i * .15, -.115, -.15, -.46 + i * .15, .115, .17, .02, { tint: 1.3 });
    m.at(.04, 0, 0); m.lathe('bronze', [[.2, -.2], [.25, -.12], [.25, .12], [.19, .2], [.13, .2]], 14, { tint: 1.3 }); m.lathe('plate_dark', [[.14, .19], [.12, .15], [0, .15]], 12, { tint: 1.5 }); orb(m, .085, 0, 0, .16, ACID, 1.7);
    m.at(-.6, 0, 0); m.lathe('plate_dark', [[.09, 0], [.14, -.06], [.2, -.24], [.17, -.25], [.1, -.08], [0, -.05]].reverse(), 12, { axis: 'x', tint: 1.7 });
    m.at(0, 0, 0); for (const s of [-1, 1]) m.poly('bone', s > 0 ? [[-.62, .1, 0], [-.34, .12, 0], [-.6, .36, -.02], [-.8, .34, -.02]] : [[-.8, -.34, -.02], [-.6, -.36, -.02], [-.34, -.12, 0], [-.62, -.1, 0]], { hue: IVORY });
    return m;
    }));
    const arms = [arm(v, 1), arm(v, -1)]; arms.forEach(a => body.add(a.g)); g.add(body); body.scale.setScalar(1.35); hide(v, g);
    const spots = [...arms.map(a => [a.g, .33, a.s * .15, .15]), ...arms.map(a => [a.tip, .24, a.s * -.09, .1]), [body, -.3, .13, .17], [body, -.3, -.13, .17]];
    return { g, spots, wx: 0, wy: 0, body, arms, parts: [arms[0].g, arms[1].g, body.children[0]], push: 0, roll: 0, claw: .35, shut: 0 };
  },
  update(v, f, o, dt) {
    const y = f.y + f.h / 2, D = v.draw, c = Math.cos(f.rot), s = Math.sin(f.rot), k = 1.35, cling = f.st === 'cling', latch = f.st === 'latch' || cling, dive = f.st === 'dive', limp = f.st === 'flung' || cling;   // cling: both claws round a rope, and the rocket out (SHOCK)
    v.place(o.g, f.x, y, f.d ?? (latch ? .45 : .15)); if (f.big) o.g.scale.setScalar(f.big);
    o.roll = f.st === 'dodge' ? f.roll : damp(o.roll > Math.PI ? o.roll % 6.2832 - 6.2832 : o.roll % 6.2832, dive ? Math.sin(f.t * 9) * .35 : clamp(-f.vx * .035, -.5, .5), 9, dt);
    o.body.rotation.set(0, 0, f.rot); o.body.rotateX(o.roll);
    // Claws spread to strike and snap shut on contact.
    o.claw = damp(o.claw, f.claw, latch ? 40 : 18, dt); o.shut = damp(o.shut, latch ? 1 : 0, 30, dt);
    const buzz = f.st === 'peel' ? Math.sin(v.t * 80) * .05 : latch ? Math.sin(v.t * 34) * .09 : Math.sin(v.t * 3 + f.bob) * .04;
    for (const a of o.arms) { a.g.rotation.z = a.s * (.42 + o.claw * .55 + buzz); a.tip.rotation.z = a.s * (-o.shut * .7 + (dive || f.st === 'peel' ? .28 : 0)); }
    stamp(v, o, f);
    // What it's after comes out of its place a little further with every tug. And what it has, it holds up for everyone to see.
    if (f.st === 'latch' && f.eyes) {
      const p = v.run.p, k3 = f.pull < .3 ? f.pull * .5 : f.pull < .55 ? .3 + (f.pull - .3) * .5 : f.pull < .78 ? .6 + (f.pull - .55) * .5 : .9 + (f.pull - .78) * .45, gx = p.x + Math.cos(p.aim) * .55, gy = p.y + 1.15 + Math.sin(p.aim) * .55, x0 = f.eyes.k === 'cell' ? gx : p.x, y0 = f.eyes.k === 'cell' ? gy : p.y + (f.eyes.k === 'scarf' ? 1.5 : 1.05), q = Math.min(1, k3) * .8, x = x0 + (f.x - x0) * q + Math.sin(v.t * 41) * .04, yy = y0 + (y - y0) * q + .25 * Math.sin(q * 3);
      D.streak(x, yy, f.x, y, .05, .02, G1, .8, .7); prize(D, f.eyes, x, yy, .75, 0, .9, v.t);
    }
    if (f.loot) { const hx = f.x + c * 1.25, hy = y + s * 1.25 + Math.sin(v.t * 9) * .05; prize(D, f.loot, hx, hy, .7, Math.sin(v.t * 5) * .35, 1.5, v.t, f.vx); if (f.ghost) D.glow(hx, hy, 2.4, [1.6, 1.5, 1.1], .6, .4); }
    if (f.resist || o.tiles) resist(v, f, .8);
    // Each wingtip leaves a short line behind it, along the way it's going, so a
    // flight draws itself in the sky. A wing that hangs still leaves nothing.
    const tips = o.arms.map(a => { const A = a.g.rotation.z, q = A + a.tip.rotation.z, bx = .12 + Math.cos(A) * .62 + Math.cos(q) * .66 + Math.sin(q) * a.s * .46, by = a.s * .06 + Math.sin(A) * .62 + Math.sin(q) * .66 - Math.cos(q) * a.s * .46, r = by * Math.cos(o.roll); return [f.x + (bx * c - r * s) * k, y + (bx * s + r * c) * k]; });
    o.wx = damp(o.wx, latch ? 0 : f.vx, 11, dt); o.wy = damp(o.wy, latch ? 0 : f.vy, 11, dt);
    const sp = Math.hypot(o.wx, o.wy), on = clamp((sp - 3) / 6, 0, 1), L = Math.min(2.6, sp * .15) / (sp || 1);
    if (on > 0 && !latch) for (const [x, yy] of tips) D.streak(x - o.wx * L, yy - o.wy * L, x, yy, .008, .07, WAKE, .9 * on, .16, .75);
    if (f.lit > 0) for (const [x, yy] of tips) D.glow(x, yy, .5, [.6, 1.7, .15], .5, .3);
    D.glow(f.x + c * .05, y + s * .05, f.lit > 0 ? .42 : .2, [.7, 1.8, .16], f.lit > 0 ? .8 : .3, .4);
    if (f.st === 'peel') { const u = f.stT / f.T; D.sprite(RING, f.x, y, 1.8 - u * 1.1, [.6, 1.7, .15], u * .6, .2, 0, .9); D.sprite(STAR, f.x + c * .1, y + s * .1, .3 + u * .55, [1.2, 2.6, .3], u, .4, v.t * 6); }
    // The rocket works as hard as it's being asked to.
    o.push = damp(o.push, limp ? 0 : latch ? 1.1 : dive ? 1.8 : clamp(Math.hypot(f.ax, f.ay + 40) / 60, .35, 1.4), 14, dt);
    if (!limp) { const l = (.55 + Math.random() * .25) * o.push, bx = f.x - c * .98, by = y - s * .98; D.streak(bx - c * l * 1.5, by - s * l * 1.5, bx, by, .02, .15, FLAME, .9, .12); D.streak(bx - c * l * .7, by - s * l * .7, bx, by, .02, .09, [2, 2.6, 1.2], .9, .14); D.glow(bx, by, .34, FLAME, .5 * o.push, .15); if (dive && Math.random() < .6) v.fx.spark(v.fx.at(bx, by, .1), v.fx.dir(f.x, -c * 6 + (Math.random() - .5) * 5, -s * 6 + (Math.random() - .5) * 5), FLAME, .3, .04, 4); }
    else if (Math.random() < .35) v.fx.smoke(f.x - c * .8, y - s * .8, 1, [.16, .17, .15], .8, { w: .22, op: .5, life: .6 });
  },
};
const G1 = [1, 2.4, .25], PLATE = [2.6, .95, .14], SCARF = [2.4, .3, .08];
function prize(D, L, x, y, d, a, s, t, vx = 0) {
  if (L.k === 'cell') { drawHalf(D, L.el, x, y, d, a, s); D.glow(x, y, 1.5 * s, HUE[L.el], .28 + .1 * Math.sin(t * 8), d - .2); D.sprite(RING, x, y, 1.05 * s, HUE[L.el], .5, d + .05, 0, .85); }
  else if (L.k === 'plate') { const c = Math.cos(a) * .3 * s, q = Math.sin(a) * .3 * s; D.streak(x - c, y - q, x + c, y + q, .26 * s, .26 * s, PLATE, 1, d, 1); D.glow(x, y, 1.3 * s, PLATE, .3, d - .2); }
  else if (L.k === 'scarf') { let px = x, py = y; for (let i = 1; i < 7; i++) { const nx = x - Math.sign(vx || 1) * i * .2 * s, ny = y - i * .03 + Math.sin(t * 13 - i * .9) * .07 * i * .5; D.streak(px, py, nx, ny, .15 * s, .13 * s, SCARF, 1, d, 1); px = nx; py = ny; } }
}
when('ywingTug', (v, e, run, fx, cam) => { fx.burst(e.x, e.y, 7, [2.6, 2, .8], 9, { life: .25, w: .05 }); cam.shake(.1 + e.k * .12); });
when('ywingSteal', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .5), 2, [2.6, 2.2, 1.2], .1); fx.ring(fx.at(run.p.x, run.p.y + 1.1, .4), .3, 2.6, e.el ? HUE[e.el] : PLATE, .3, .8); fx.burst(run.p.x, run.p.y + 1.1, 22, [2.8, 2, .8], 14, { life: .4 }); cam.kick = Math.max(cam.kick, .5); });
when('ywingBack', (v, e, run, fx) => { const c = e.el ? HUE[e.el] : e.what === 'scarf' ? SCARF : PLATE; fx.ring(fx.at(e.x, e.y, .4), .3, 3, c, .35, .9); fx.burst(e.x, e.y, 20, c, 12, { life: .45 }); if (e.hand) fx.flash(fx.at(run.p.x, run.p.y + 1.2, .6), 1.6, c, .1); });
when('ywingDodge', (v, e, run, fx) => { fx.burst(e.x, e.y, 6, FLAME, 9, { a: Math.atan2(-e.f.vy, -e.f.vx), arc: .5, life: .2 }); });
when('ywingPeel', (v, e, run, fx) => { fx.flash(fx.at(e.x, e.y, .4), .9, G1, .1); });
when('ywingDive', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, 0), .2, 1.2, G1, .18, .5); });
when('ywingLatch', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .5), 1.5, G1, .09); fx.burst(e.x, e.y, 14, [2.2, 2, .8], 9, { life: .3 }); cam.shake(.3); });
when('ywingFling', (v, e, run, fx, cam) => { fx.ring(fx.at(e.x, e.y, .3), .3, 2.2, [.5, 2, 2.7], .25); fx.burst(e.x, e.y, 18, G1, 13, { life: .4 }); cam.shake(.22); });
when('ywingCrash', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .4), 1.6, [2.4, 2, .8], .08); fx.burst(e.x, e.y, 16, [2.4, 1.5, .5], 12, { life: .35 }); fx.smoke(e.x, e.y, 5, [.3, .26, .22], 2.5, { w: .35, op: .5, life: .5 }); cam.shake(.16, Math.hypot(e.x - run.p.x, e.y - run.p.y)); });
when('ywingBind', (v, e, run, fx) => { const c = v.foes.hue[e.el]; fx.ring(fx.at(e.x, e.y, .3), 1.3, .4, c, .35); fx.flash(fx.at(e.x, e.y, .4), .9, c, .12); });
