import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { mesher, once, orb, stamp, flash } from './parts.js';
import { hide } from './hide.js';
import { ACID } from '../mesher.js';
import { damp, clamp } from '../../core/math.js';
import { STAR, RING, SMOKE, GLOW } from '../draw.js';
import { when } from '../events.js';
import { breeze } from '../../sim/foes/cold.js';
import { along } from '../../sim/foes/kite.js';

// Kite: the antibody the body makes against cold has five arms, like a snowflake. Seen
// from the side it's a long flat blade with a keel; it only shows the star when it tips
// over to strike, or rolls. Local space: nose toward +x (upwind), flat on the xz plane.
const RIME = [1.15, 1.25, 1.4], KEEL = [.55, .62, .74], SKIN = [.62, .72, .9], SPAN = 2.1, HOT = [2.4, 1.05, .18], SNOW = [.9, 1, 1.25];
const spin = (a, r, z = 0) => [Math.cos(a) * r, z, Math.sin(a) * r];
const star = v => once('kite.star', v, () => {
  const m = mesher(5);
  // Skin between the arms: two sheets, so it has a top and a belly.
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2566, b = a + 1.2566, c = a + .6283, A = spin(a, SPAN * .96), B = spin(b, SPAN * .96), C = spin(c, SPAN * .5), O = [0, 0, 0], up = q => [q[0], .1, q[2]], dn = q => [q[0], .02, q[2]];
    m.poly('bone', [up(O), up(B), up(C)], { hue: SKIN }); m.poly('bone', [up(O), up(C), up(A)], { hue: SKIN, tint: .9 });
    m.poly('plate_dark', [dn(O), dn(C), dn(B)], { hue: KEEL, tint: 1.5 }); m.poly('plate_dark', [dn(O), dn(A), dn(C)], { hue: KEEL, tint: 1.3 });
  }
  return m;
});
const arm = v => once('kite.arm', v, () => {
  const m = mesher(6);
  m.plate('bone', [[.18, -.02], [SPAN * .98, .02], [SPAN * 1.02, .08], [SPAN * .7, .15], [.2, .2]], -.13, .13, .045, { hue: RIME });
  m.plate('plate_dark', [[.3, -.13], [1.2, -.08], [1.3, 0], [.25, 0]], -.07, .07, .02, { hue: KEEL, tint: 1.6 });
  for (const x of [.9, 1.45]) for (const s of [-1, 1]) m.poly('bone', s > 0 ? [[x, .09, .1], [x + .34, .06, .44], [x + .2, .11, .1]] : [[x + .2, .11, -.1], [x + .34, .06, -.44], [x, .09, -.1]], { hue: RIME, tint: 1.2 });
  return m;
});
const hub = v => once('kite.hub', v, () => {
  const m = mesher(6);
  m.lathe('bone', [[.2, .3], [.34, .22], [.42, .08], [.36, -.06], [.2, -.16]].reverse(), 10, { axis: 'y', hue: RIME, tint: 1.1 });
  m.plate('plate_dark', [[-.5, -.14], [.46, -.14], [.2, -.46], [-.2, -.52]], -.05, .05, .02, { hue: KEEL, tint: 1.5 });
  orb(m, .13, .3, -.12, 0, ACID, 1.7);
  return m;
});
VIEWS.kite = {
  make(v, f) {
    const g = new THREE.Group(), body = new THREE.Group(), arms = []; body.add(star(v), hub(v));
    for (let i = 0; i < 5; i++) { const a = new THREE.Group(); a.add(arm(v)); a.rotation.y = -i * 1.2566; body.add(a); arms.push(a); }
    g.add(body); hide(v, g); return { g, body, arms, parts: body.children.slice(), roll: 0, yaw: 0, tip: 0, trail: [] };
  },
  update(v, f, o, dt) {
    const D = v.draw, W = breeze(v.run), y = f.y + f.h * .5, hunt = f.st === 'aim' || f.st === 'ride', limp = f.st === 'spent' || f.st === 'tack' || f.stun > 0, t = v.t;
    v.place(o.g, f.x, y, .1);
    o.tip = damp(o.tip, f.st === 'aim' ? .75 : f.st === 'ride' ? .34 : f.st === 'hang' ? .3 : .14, 6, dt);   // how much of the star it shows you
    o.yaw += dt * (hunt ? 2.6 : .35); o.body.rotation.set(0, 0, f.rot); o.body.rotateX(o.tip + f.bank); o.body.rotateY(o.yaw);
    const flap = f.st === 'buck' ? Math.sin(t * 60) * .12 : limp ? Math.sin(t * 5) * .07 - .13 : Math.abs(W.v) * Math.sin(t * 38) * .035 + .03;
    o.arms.forEach((a, i) => { a.rotation.z = flap + (limp ? Math.sin(t * 4 + i * 1.3) * .05 : 0); });
    flash(o.g, f);
    if (f.st === 'aim' || f.st === 'ride') { const q = f.st === 'aim' ? clamp(f.stT * 1.6, 0, 1) : 1, c = Math.cos(f.rot), sn = Math.sin(f.rot); D.glow(f.x + W.dir * c * SPAN * .9, y + W.dir * sn * SPAN * .9, .35 + .55 * q, HOT, .9 * q, .3); }
    // Its line, the way it will go: embers running down it, faster and hotter until it can't change its mind.
    if (f.line && hunt) {
      const L = f.line, way = W.dir, k = f.st === 'aim' ? clamp(f.stT * 2, 0, 1) : .4, far = (L.x3 - f.x) * way, n = 16; let px = f.x + way * .6, py = along(L, px, way);
      for (let i = 1; i <= n; i++) { const x = f.x + way * far * i / n, yy = along(L, x, way), on = 1 - ((i * .16 - t * 2.6) % 1 + 1) % 1; D.beam(px, py, x, yy, f.lock || f.st === 'ride' ? .075 : .035 + .03 * Math.max(0, on), HOT, (f.lock ? 1 : .45 + .5 * Math.max(0, on)) * k * (1 - i / n * .45), .1); px = x; py = yy; }
      if (f.st === 'aim') { const u = clamp(f.stT / 1.1, 0, 1); D.sprite(RING, f.x, y, 2.9 - u * 1.8, [1.6, 1, .35], u * .5, .2, 0, .95); }
    }
    // The wind over its arms.
    const sp = Math.hypot(f.vx, f.vy); if (sp > 5) for (const s of [-1, 1]) { const x = f.x + s * SPAN * .92, yy = y + Math.sin(f.rot) * s * SPAN * .9; D.streak(x - f.vx * .13, yy - f.vy * .13, x, yy, .01, .09, SNOW, clamp((sp - 5) / 10, 0, .8), .2); }
    if (f.st === 'ride' && Math.random() < .8) v.fx.smoke(f.x - f.vx * .04, f.y, 1, [.75, .82, .95], 1.2, { w: .3, op: .5, life: .5 });
    if (f.st === 'carry' && Math.random() < .35) v.fx.smoke(f.x + (Math.random() - .5) * 3.4, f.y - .1, 1, [.75, .82, .95], .8, { w: .2, op: .45, life: .4 });
    D.glow(f.x, y - .15, limp ? .3 : .5, [.6, 1.6, .15], hunt ? .7 : .32, .35);
  },
};
const G1 = [1, 2.4, .25];
when('kiteRide', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, 0), .4, 2.6, SNOW, .3, .6); fx.smoke(e.x, e.y, 8, [.78, .85, .98], 4, { w: .4, op: .6, life: .6 }); });
when('kiteBoard', (v, e, run, fx, cam) => { fx.smoke(e.x, e.y + .4, 10, [.8, .87, 1], 3, { w: .3, op: .6, life: .5 }); fx.ring(fx.at(e.x, e.y, .2), .5, 2.4, [.5, 2, 2.7], .25); cam.shake(.08); });
when('kiteBuck', (v, e, run, fx) => { fx.burst(e.x, e.y, 10, SNOW, 6, { life: .4 }); });
when('kiteCrash', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .4), 1.6, [2, 2.2, 2.6], .08); fx.burst(e.x, e.y, 18, SNOW, 11, { life: .4 }); fx.chunks(e.x, e.y, 5, 6, .16); cam.shake(.3, Math.hypot(e.x - run.p.x, e.y - run.p.y)); });
