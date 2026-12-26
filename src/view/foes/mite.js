import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { when } from '../events.js';
import { thrift } from './bones.js';
import { hide } from './hide.js';
import { mesher, once, shell, orb, loft, Limb, gait, stamp, swing, spring, resist, IVORY } from './parts.js';
import { ACID } from '../mesher.js';
import { damp, clamp } from '../../core/math.js';

const hull = big => () => {
  const m = mesher(6);
  shell(m, 'bone', .52, big ? .44 : .36, .34, { seg: big ? 7 : 5, y: .3, arch: big ? .1 : .05 });
  m.at(0, .3, 0); m.box('plate_dark', -.4, -.14, -.24, .4, .1, .24, .06, { tint: 1.4 });
  for (const z of [-1, 1]) { m.at(.5, .2, .1 * z, -.35); m.plate('bone', [[0, -.05], [.34, -.02], [.38, .02], [.05, .09]], -.02, .03, .012, { hue: IVORY }); }
  orb(m.at(.5, .32, 0), .05, 0, 0, 0, ACID, 1.6);          // one dim eye: this one's a nobody
  if (big) for (let i = 0; i < 3; i++) for (const z of [-1, 1]) { m.at(-.28 + i * .24, .66 - Math.abs(i - 1) * .05, .16 * z, 2.0); m.plate('bone', [[0, -.05], [.2, 0], [0, .05]], -.015, .018, .01, { hue: IVORY, tint: 1.1 }); }
  m.at(0, 0, 0); return m;
};
const rider = () => { const m = mesher(6); shell(m, 'bone', .3, .2, .2, { seg: 4 }); return m; };
// What shows between the plates when it's about to spring.
const fire = big => () => { const m = mesher(4), h = big ? .41 : .33; loft(m, 'glow', [[-.5, .34, .02, .02], [-.4, .36, h * .55, .2], [-.1, .38, h, .325], [.2, .37, h * .92, .3], [.42, .33, h * .5, .18], [.49, .32, .02, .02]], { around: 10, hue: ACID.map(c => c * 2.3), lo: .8 }); return m; };

VIEWS.mite = {
  make(v, f) {
    const big = f.size > 1.3, g = new THREE.Group(), flip = new THREE.Group(), body = new THREE.Group(), legs = [], parts = [body], kids = [];
    const hot = once('mite.hot' + big, v, fire(big)); body.add(once('mite.' + big, v, hull(big)), hot); flip.add(body); g.add(flip);
    if (big) for (const x of [-.24, .16]) { const k = once('mite.kid', v, rider); k.position.set(x, .72, 0); body.add(k); kids.push(k); }
    for (let i = 0; i < 6; i++) { const l = new Limb(v, .34, .46, .035); legs.push(l); flip.add(l.g); if (i % 2) parts.push(l.g); }
    thrift(v, g); hide(v, g);
    return { g, flip, body, hot, legs, kids, parts, travel: 0, lx: f.x, ly: f.y, sq: { x: 0, v: 0 }, tilt: 0 };
  },
  update(v, f, o, dt) {
    const z = f.size || 1, air = f.st === 'leap' || f.st === 'drop', wind = f.st === 'wind' || f.st === 'hop', x = air || f.ax === undefined ? f.x : f.ax, y = air || f.ay === undefined ? f.y : f.ay;
    v.place(o.g, x, y, f.d ?? .1); o.g.rotateZ(f.up || 0); o.g.scale.setScalar(z); o.flip.rotation.set(0, 0, 0); swing(o.flip, o, f.dir || 1, dt, 14, .22);
    const s = o.flip.scale.x, d = Math.hypot(x - o.lx, y - o.ly) / z; o.travel += d < 2 ? d : 0; o.lx = x; o.ly = y;
    // Squats to spring, stretches in the air, lands and bounces on its knees.
    if (o.air && !air) o.sq.v = -5; o.air = air;
    const sq = spring(o.sq, wind ? -.17 : air ? .08 : 0, 420, 22, dt), run = Math.min(1, d / Math.max(dt, .001) / 6), by = .02 + sq + (air ? 0 : Math.sin(o.travel * 6) * .025 * run), t = v.t + f.id;
    const shake = f.st === 'wind' ? Math.sin(t * 80) * .022 : f.scare > 0 ? Math.sin(t * 50) * .012 : 0;
    o.tilt = damp(o.tilt, air ? clamp(f.vy * .032, -.6, .7) : wind ? -.24 : Math.sin(t * 2.3) * .04, 16, dt);
    // Squats dark, then swells and lights through its seams for the last sixth of a second. A crumb is so small that it glows all the while.
    const lit = f.st === 'wind' ? clamp((f.stT - (f.crumb ? 0 : (f.tell || .34) - .17)) / .08, 0, 1) : f.st === 'leap' ? clamp(1 - f.stT / .16, 0, 1) : 0; o.hot.visible = lit > .15;
    o.body.position.set(shake, by, 0); o.body.rotation.z = o.tilt; o.body.scale.set(1 + lit * .1, 1 + lit * .3, 1 + lit * .16);
    o.kids.forEach((k, i) => { k.rotation.z = Math.sin(t * 6 + i * 2) * .12; k.position.y = .74 + Math.abs(Math.sin(t * 5 + i)) * .03; });
    o.legs.forEach((l, i) => {
      const near = i % 2 ? 1 : -1, n = i >> 1, hx = -.26 + n * .26, zz = near * .26, [gx, gy] = gait(o.travel, (n * .33 + (i % 2) * .5) % 1, .62, .15), b = n === 0 ? -1 : 1;
      if (f.row) { const k = t * 17 + i * 1.4; l.pose(hx, .3 + by, zz, hx + (n - 1) * .3 + Math.cos(k) * .24, .02 + Math.sin(k) * .2, zz + near * .16, b); }   // nothing under it: it rows
      else if (air) l.pose(hx, .3 + by, zz, hx + (n - 1) * (f.vy > 0 ? .2 : .5) + (n - 1 ? 0 : .05 * near), f.vy > 0 ? -.18 : .12 - Math.abs(n - 1) * .1, zz + near * .16, b);
      else l.pose(hx, .3 + by, zz, (n - 1) * .48 + (n === 1 ? .04 * near : 0) + gx, gy, zz + near * .22, b);
    });
    stamp(v, o, f); resist(v, f, .85 * z);
    if (lit > 0) { const c = Math.cos(f.up || 0), q = Math.sin(f.up || 0); v.draw.glow(x - q * .42 * z, y + c * .42 * z, (.75 + lit * .55) * (f.crumb ? 1.1 : z), [.6, 1.5, .12], lit * .6, .2); }
  },
};
when('tap', (v, e, run, fx) => { fx.smoke(e.x, e.y + .05, 2, [.3, .26, .22], 1, { w: .16, op: .3, life: .35 }); });
