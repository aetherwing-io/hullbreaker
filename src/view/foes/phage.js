import { THREE } from '../shared.js';
import { VIEWS, BOLT_VIEWS } from '../foes.js';
import { mesher, once, stamp, resist, IVORY } from './parts.js';
import { ACID } from '../mesher.js';
import { damp, clamp } from '../../core/math.js';
import { STAR, GLOW } from '../draw.js';
import { when } from '../events.js';
import { poseLimb, thrift } from './bones.js';

// The twenty faces of the head: ivory plates standing proud of a lit core.
const ico = (() => {
  const V = [[0, 1, 0]], a = 1 / Math.sqrt(5), r = 2 * a;
  for (let i = 0; i < 5; i++) V.push([Math.sin(i * 1.2566) * r, a, Math.cos(i * 1.2566) * r]);
  for (let i = 0; i < 5; i++) V.push([Math.sin(i * 1.2566 + .6283) * r, -a, Math.cos(i * 1.2566 + .6283) * r]);
  V.push([0, -1, 0]);
  const F = [];
  for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; F.push([0, 1 + i, 1 + j], [1 + i, 6 + i, 1 + j], [6 + i, 6 + j, 1 + j], [11, 6 + j, 6 + i]); }
  return F.map(f => f.map(i => V[i]));
})();
function head(m, R, tall) {
  for (const f of ico) {
    const c = [0, 1, 2].map(i => (f[0][i] + f[1][i] + f[2][i]) / 3), at = (p, k, r) => [0, 1, 2].map(i => (c[i] + (p[i] - c[i]) * k) * r * (i === 1 ? tall : 1));
    const top = f.map(p => at(p, .7, R * 1.07)), lip = f.map(p => at(p, .87, R)), low = f.map(p => at(p, .87, R * .86)), up = .8 + .35 * c[1];
    m.poly('bone', top, { hue: IVORY, tint: up });
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; m.poly('bone', [lip[i], lip[j], top[j], top[i]], { hue: IVORY, tint: up * 1.35 }); m.poly('plate_dark', [low[i], low[j], lip[j], lip[i]], { tint: 1.2 }); }
  }
}
// What shows between the plates: nothing at all until it aims, then light.
function core(R, tall, power) { const m = mesher(); for (const f of ico) m.poly(power ? 'glow' : 'dark', f.map(p => [p[0] * R, p[1] * R * tall, p[2] * R]), power ? { hue: ACID.map(c => c * power) } : { tint: .6 }); return m; }

// A leg you can read from across the screen: broad armour to the knee, then one
// long blade with a heel at the knee and a claw at the end. The far three are dark, so the near
// three draw the shape.
function leg(v, near) {
  const key = near ? 'phage.near' : 'phage.far', t = near ? 1.2 : .34, l1 = .98, l2 = 1.32, L = { l1, l2, g: new THREE.Group() };
  L.a = once(key + 'a', v, () => { const m = mesher(6); m.box('plate_dark', 0, -.07, -.08, l1, .07, .06, .03, { tint: near ? 1.5 : .6 });
    m.plate('bone', [[.08, -.06], [.86, -.08], [1.02, .04], [.86, .24], [.3, .13], [.05, .06]], -.09, .12, .04, { hue: IVORY, tint: t });
    m.at(l1, 0, 0); m.lathe('bronze', [[.115, -.13], [.115, .13], [.06, .16], [0, .16]], 10, { tint: near ? 1.2 : .5 }); return m; });
  L.b = once(key + 'b', v, () => { const m = mesher(6);
    m.plate('bone', [[-.1, -.05], [.3, -.1], [l2 - .16, -.035], [l2 - .16, .035], [.34, .12], [-.12, .19]], -.07, .09, .035, { hue: IVORY, tint: t * 1.15 });
    m.plate('plate_dark', [[l2 - .24, -.06], [l2 - .14, -.07], [l2 + .02, -.012], [l2 + .02, .012], [l2 - .14, .07], [l2 - .24, .06]], -.06, .075, .025, { tint: near ? 1.5 : .5 }); return m; });
  L.g.add(L.a, L.b); return L;
}

const HEAD = .64, TALL = 1.1, UPTO = .66, NECK = .62;   // metres. The bigger head sits closer in, so it reaches no further out than the small one did
const RING = .3;   // the legs' ring is turned a little, so no two of the six line up
const LEGS = 6, A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3();
VIEWS.phage = {
  make(v) {
    const g = new THREE.Group(), body = new THREE.Group(), sheath = new THREE.Group(), top = new THREE.Group(), pin = new THREE.Group();
    body.add(once('phage.hips', v, () => {
      const m = mesher(6);
    m.lathe('plate_dark', [[.12, -.16], [.3, -.14], [.4, -.04], [.4, .08], [.3, .16], [.16, .2]], 6, { axis: 'y', tint: 1.7 });
    m.lathe('bronze', [[.4, -.05], [.46, -.02], [.46, .05], [.4, .08]], 6, { axis: 'y', tint: 1.5 });
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + .52; m.at(Math.cos(a) * .37, .02, Math.sin(a) * .37); m.lathe('bronze', [[.1, -.12], [.1, .12], [.05, .15]], 8, { axis: 'y', tint: 1.2 }); } m.at(0, 0, 0);
      return m;
    }));
    sheath.add(once('phage.sheath', v, () => { const m = mesher(6), rib = []; for (let i = 0; i < 6; i++) { const y = .16 + i * .125; rib.push([.17, y], [.25, y + .03], [.25, y + .085], [.17, y + .115]); } rib.push([.17, .92]);
    m.lathe('bone', rib, 12, { axis: 'y', hue: IVORY, shade: r => (r % 4 === 1 || r % 4 === 2 ? 1.15 : .4) }); return m; })); body.add(sheath);
    top.add(once('phage.head', v, () => {
      const m = mesher(6); m.lathe('bronze', [[.17, -.06], [.46, -.03], [.5, .02], [.46, .07], [.2, .1]], 12, { axis: 'y', tint: 1.4 });
    for (let i = 0; i < 6; i++) { const a = i * 1.047; m.tube('plate_dark', [[Math.cos(a) * .42, 0, Math.sin(a) * .42], [Math.cos(a) * .6, -.1, Math.sin(a) * .6], [Math.cos(a) * .66, -.3, Math.sin(a) * .66]], k => .03 * (1 - k * .75), 5, { tint: 1.6 }); }
    m.lathe('plate_dark', [[.16, .08], [.16, .2]], 8, { axis: 'y' }); return m;
    }));
    // The head: big, pale, and dark inside until it means it.
    const skull = once('phage.skull', v, () => { const m = mesher(6); head(m, HEAD, TALL); return m; }), dark = once('phage.dark', v, () => core(HEAD * .85, TALL, 0)), dim = once('phage.dim', v, () => core(HEAD * .87, TALL, 1.1)), hot = once('phage.hot', v, () => core(HEAD * .9, TALL, 3));
    for (const q of [skull, dark, dim, hot]) q.position.y = UPTO; top.add(skull, dark, dim, hot); body.add(top);
    pin.add(once('phage.pin', v, () => { const m = mesher(6); m.lathe('bronze', [[.02, -1.02], [.045, -.8], [.075, -.3], [.09, 0]], 8, { axis: 'y', tint: 2 }); m.lathe('plate_dark', [[.08, -.34], [.13, -.3], [.13, -.2], [.08, -.16]], 8, { axis: 'y', tint: 1.6 }); return m; }));
    const sting = once('phage.sting', v, () => mesher(6).lathe('glow', [[.012, -1.1], [.045, -.9], [.03, -.86]], 6, { axis: 'y', hue: ACID.map(c => c * 3) })); pin.add(sting);
    body.add(pin); g.add(body);
    const legs = []; for (let i = 0; i < LEGS; i++) { const l = leg(v, i < 3); legs.push(l); g.add(l.g); l.foot = new THREE.Vector3(); }
    thrift(v, g); const spots = legs.slice(0, 3).flatMap(l => [[l.a, .66, .06, .12], [l.b, .3, .01, .09]]), parts = [body, ...legs.flatMap(l => [l.a, l.b])];
    return { g, parts, spots, body, sheath, top, skull, sting, pin, dark, dim, hot, legs, jerk: 0, pull: 0, tx: 0, ty: 1, fresh: true, tap: 0 };
  },
  update(v, f, o, dt) {
    const hx = f.x, hy = f.y + .75, q = f.perch, hang = f.st !== 'hop' && f.st !== 'tumble' && f.st !== 'flop', D = v.draw;
    v.place(o.g, hx, hy, .1);
    const lock = f.st === 'lock', aim = f.st === 'aim' || lock;
    o.jerk = damp(o.jerk, 0, 9, dt); o.pull = damp(o.pull, lock ? .3 : f.st === 'coil' ? .22 : aim ? .12 : 0, 14, dt);
    const shut = clamp(o.pull + o.jerk * .55, 0, .72), shake = lock ? Math.sin(v.t * 95) * .02 : 0;
    o.body.rotation.z = f.rot - Math.PI / 2; o.body.position.set(shake, 0, 0);
    o.sheath.scale.y = (1 - shut) * NECK; o.top.position.y = .12 + .76 * NECK * (1 - shut); o.pin.position.y = -.06 - o.jerk * .45 + (lock ? .14 : 0);
    o.top.rotation.y += dt * (aim ? 5 : f.st === 'hop' ? 7 : .5) * (lock ? 0 : 1);
    o.hot.visible = lock || o.jerk > .3 || (f.st === 'aim' && Math.sin(f.stT * (18 + f.stT * 26)) > .2); o.dim.visible = f.st === 'aim' && !o.hot.visible; o.dark.visible = !o.hot.visible && !o.dim.visible; o.sting.visible = aim;
    // The plates lift off the light as it takes aim, and slam down when it fires.
    o.lift = damp(o.lift || 0, lock ? 1 : f.st === 'aim' ? .6 : 0, 12, dt); o.skull.scale.setScalar(1 + .09 * o.lift);

    // Feet hold the wall while the body swings; in the air they trail, then reach.
    const nx = hang ? q.nx : f.nx, ny = hang ? q.ny : f.ny, k = f.st === 'hop' ? clamp(f.stT / f.T, 0, 1) : 0, cr = Math.cos(f.rot), sr = Math.sin(f.rot);
    const reach = f.st === 'hop' ? clamp((k - .6) / .4, 0, 1) : 0, ux = f.st === 'hop' && k > .5 ? q.nx : nx, uy = f.st === 'hop' && k > .5 ? q.ny : ny;
    o.legs.forEach((l, i) => {
      const a = i * 1.047 + RING, c = Math.cos(a), z = Math.sin(a);
      if (hang || reach > 0) {
        const wide = 1.3 - (f.st === 'coil' ? -.1 : 0), tick = f.st === 'perch' ? Math.max(0, Math.sin(f.t * 2.1 + i * 2.6) - .93) * 3 : 0;
        P.set(q.x - hx + -uy * c * wide + ux * tick, q.y - hy + ux * c * wide + uy * tick, z * wide * .72 - .1);
      } else P.set(0, 0, 0);
      if (!hang) {
        if (f.st === 'hop') A.set(-cr * 1.7 - sr * c * .3, -sr * 1.7 + cr * c * .3, z * .3);
        else { const w = Math.sin(v.t * (f.st === 'flop' ? 13 : 21) + i * 1.9) * .35, r = f.st === 'flop' ? 1.1 : 1.5; A.set(-cr * .55 * r - sr * c * r + w * .5, -sr * .55 * r + cr * c * r + Math.abs(w) + (f.st === 'flop' ? .5 : 0), z * r * .6 + w * .4); }
        P.lerpVectors(A, P, reach);
      }
      if (o.fresh) l.foot.copy(P); else l.foot.lerp(P, 1 - Math.exp(-(hang ? 34 : 17) * dt));
      A.set(-sr * c * .36, cr * c * .36, z * .36 + shake);
      if (hang) A.set(-ny * c * .38, nx * c * .38, z * .34);
      B.copy(l.foot); P.set(hang || reach ? ux * 1.1 - uy * c * 1.5 : cr - sr * c, hang || reach ? uy * 1.1 + ux * c * 1.5 : sr + cr * c, z * .5);
      poseLimb(l, A, B, P);
    });
    o.fresh = false;
    stamp(v, o, f); if (f.resist) resist(v, f, 1.35);

    const c = -cr, s = -sr, tx = hx + c * 1.05, ty = hy + s * 1.05;
    if (aim) {
      // The line you see is the line it takes.
      const p = v.run.p, ca = Math.cos(f.aim), sa = Math.sin(f.aim), w = v.run.T.ray(tx, ty, tx + ca * 26, ty + sa * 26), ex = w ? w.x : tx + ca * 26, ey = w ? w.y : ty + sa * 26, u = clamp(f.stT / .9, 0, 1);
      if (lock) { D.beam(tx, ty, ex, ey, .03 + .035 * Math.abs(Math.sin(v.t * 60)), [1.2, 2.8, .3], .95, .15); D.sprite(STAR, tx, ty, .55 + Math.sin(v.t * 60) * .15, [1.2, 2.6, .3], .9, .3, v.t * 7); D.glow(ex, ey, .5, [1.4, 2.6, .3], .8, .2); }
      else { D.beam(tx, ty, ex, ey, .018 + .012 * u, [.8, 2, .2], .28 + .4 * u, .12); D.glow(ex, ey, .28, [.9, 2.2, .2], .5 * u, .2); D.glow(tx, ty, .25 + u * .3, [.9, 2.2, .2], .5 + .4 * u, .3); }
      const up = o.top.position.y + UPTO, qx = hx + Math.cos(f.rot) * up, qy = hy + Math.sin(f.rot) * up; D.glow(qx, qy, 1.2, [.5, 1.3, .1], lock ? .34 : .1 + .16 * u, .3);
    }
    if (f.st === 'hop' && Math.random() < .5) D.sprite(GLOW, hx, hy, .5, [.4, 1, .1], .25);
  },
};
BOLT_VIEWS.needle = (v, b) => {
  const D = v.draw;
  if (b.stuck) { const c = Math.cos(b.a + Math.sin(b.t * 60) * .12 * Math.exp(-b.t * 5)), s = Math.sin(b.a + Math.sin(b.t * 60) * .12 * Math.exp(-b.t * 5)), k = 1 - b.t / b.life; D.beam(b.x - c * .8, b.y - s * .8, b.x, b.y, .035, [1.2 * k + .2, 2 * k + .2, .3], k, .15); return; }
  D.streak(b.x - b.vx * .05, b.y - b.vy * .05, b.x + b.vx * .012, b.y + b.vy * .012, .02, .13, [1.8, 3.2, .5], 1, .15); D.glow(b.x, b.y, .55, [.9, 2.2, .2], .6, .2);
};
const G1 = [1, 2.4, .25], DUST = [.3, .26, .22], o = (v, e) => v.foes.live.get(e.f);
when('phageShot', (v, e, run, fx) => { const q = o(v, e); if (q) q.jerk = 1; const p = fx.at(e.x, e.y, .3); fx.flash(p, 1.6, [2, 3.2, .6], .08); fx.light(p, G1, 50, 11, .12); fx.burst(e.x, e.y, 10, G1, 14, { a: e.a, arc: .35, life: .2 }); });
when('phageLock', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, .3), 1.5, .3, G1, .2, .8); });
when('phageHop', (v, e, run, fx) => { fx.smoke(e.x, e.y, 4, DUST, 2.4, { w: .3, op: .4, life: .4 }); });
when('phageLand', (v, e, run, fx) => { const q = o(v, e); if (q) q.jerk = .4; fx.smoke(e.x, e.y, 5, DUST, 2, { w: .28, op: .45, life: .45 }); fx.burst(e.x, e.y, 6, [1.6, 1.2, .5], 6, { life: .2 }); });
when('phageTumble', (v, e, run, fx) => { const p = fx.at(e.x, e.y, .3); fx.flash(p, 2, [2.4, 2.8, 1], .08); fx.burst(e.x, e.y, 18, G1, 13, { life: .4 }); });
when('phageFlop', (v, e, run, fx, cam) => { fx.smoke(e.x, e.y, 9, DUST, 3, { w: .4, op: .5, life: .6 }); fx.burst(e.x, e.y, 10, [2, 1.4, .5], 8, { life: .3 }); cam.shake(.12, Math.hypot(e.x - run.p.x, e.y - run.p.y)); });
when('needleStick', (v, e, run, fx) => { fx.burst(e.x, e.y, 9, G1, 9, { a: Math.atan2(e.ny, e.nx), arc: 1, life: .25 }); });
