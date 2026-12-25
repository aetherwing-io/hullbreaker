import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { when } from '../events.js';
import { thrift } from './bones.js';
import { mesher, once, loft, stamp } from './parts.js';
import { pale } from './lodger.js';
import { edged } from './edge.js';
import { damp, clamp } from '../../core/math.js';
import { DISC } from '../draw.js';
import { acidAt } from '../../sim/foes/gut.js';

// Shoal. Under the surface it's a back fin and a wake. In the air it's a black fish
// that's mostly teeth, bent like a bow.
const INK = [.62, .6, .44], BELLY = [1, .96, .84], SULPHUR = [.72, .62, .16], HOT = [2.8, .7, .08], DEEP = [.05, .035, .015], EYE = [1.6, 1.4, 1];
const head = () => {
  const m = mesher(4); loft(m, 'plate_dark', [[-.02, .02, .2, .13], [.14, .04, .2, .13], [.3, .07, .13, .1], [.46, .08, .05, .05], [.5, .08, .01, .01]], { around: 10, hue: INK, lo: .5, tint: 3.6 });
  for (let i = 0; i < 6; i++) for (const z of [-1, 1]) { m.at(.2 + i * .05, .03 - i * .002, z * (.075 - i * .008), -1.65 - i * .04); m.plate('bone', [[0, -.018], [.12 - i * .008, 0], [0, .018]], -.007, .007, .003, { hue: [1.3, 1.25, 1] }); } m.at(0, 0, 0); return m;
};
const chin = () => { const m = mesher(4); loft(m, 'plate_dark', [[-.04, -.02, .09, .11], [.14, -.04, .07, .1], [.36, -.02, .035, .06], [.5, .03, .01, .015]], { around: 8, hue: INK, lo: .5, tint: 3.2 }); for (let i = 0; i < 6; i++) for (const z of [-1, 1]) { m.at(.16 + i * .06, .02 + i * .005, z * (.075 - i * .009), 1.5 - i * .03); m.plate('bone', [[0, -.018], [.14 - i * .008, 0], [0, .018]], -.007, .007, .003, { hue: [1.3, 1.25, 1] }); } m.at(0, 0, 0); return m; };
const trunk = () => { const m = mesher(4); loft(m, 'plate_dark', [[-.42, .02, .13, .08], [-.2, .03, .2, .12], [.04, .02, .21, .13]], { around: 10, hue: INK, lo: .42, tint: 3.6 }); return m; };
const belly = () => { const m = mesher(4); loft(m, 'dark', [[-.46, -.05, .08, .075], [-.18, -.09, .16, .128], [.1, -.08, .165, .138], [.3, -.05, .07, .08]], { around: 8, hue: BELLY, lo: .7 }); return m; };
const fin = () => { const m = mesher(5); m.plate('plate_dark', [[.16, 0], [.08, .33], [0, .25], [-.1, .4], [-.18, .24], [-.3, .34], [-.22, 0]], -.012, .012, .006, { hue: INK, tint: 3.6 }); return m; };
const tail = () => { const m = mesher(5); loft(m, 'plate_dark', [[-.34, .01, .05, .03], [-.16, .01, .09, .05], [.02, .02, .13, .08]], { around: 8, hue: INK, lo: .45, tint: 3.6 }); m.plate('plate_dark', [[-.3, .02], [-.6, .3], [-.5, .04], [-.62, -.24]], -.012, .012, .006, { hue: INK, tint: 3.6 }); return m; };
const W = new THREE.Vector3();

VIEWS.shoal = {
  make(v) {
    const g = new THREE.Group(), B = new THREE.Group(), H = once('sh.head', v, head), C = once('sh.chin', v, chin), T = new THREE.Group(), F = once('sh.fin', v, fin), L = once('sh.tail', v, tail);
    H.position.set(.06, .02, 0); C.position.set(.08, -.05, 0); F.position.set(-.14, .16, 0); L.position.set(-.4, 0, 0); T.add(once('sh.trunk', v, trunk), pale(once('sh.belly', v, belly))); B.add(H, C, T, F, L); g.add(B); g.scale.setScalar(1.8); thrift(v, g); for (const q of [H, T, F, L]) edged(q); return { g, B, H, C, T, F, L, a: 0, gape: 0, parts: [H, C, T, L] };
  },
  update(v, f, o, dt) {
    const st = f.st, t = v.t + f.id * 1.7, under = st === 'swim' || st === 'boil', acid = acidAt(v.run, f.x);
    v.place(o.g, f.x, under ? acid - .52 : f.y + (st === 'flop' ? .22 : .28), .25); const s = f.dir < 0 ? -1 : 1; o.g.scale.x = s * 1.8;
    o.a = under ? 0 : f.a; o.gape = damp(o.gape, st === 'leap' ? (f.vy > -4 ? 1 : .3) : st === 'flop' ? .4 + .5 * Math.max(0, Math.sin(t * 13)) : .1, 16, dt);
    const wag = st === 'flop' ? Math.sin(t * 26) * .7 : Math.sin(t * (st === 'leap' ? 30 : 9)) * (st === 'leap' ? .3 : .18);
    o.B.rotation.set(st === 'flop' ? 1.2 * Math.cos(t * 5) : 0, 0, o.a); o.H.rotation.z = o.gape * .5 + (under ? 0 : -wag * .15); o.C.rotation.z = -o.gape * .75; o.L.rotation.z = under ? 0 : wag * .6 + (st === 'leap' ? -.35 * Math.sign(f.vy) * Math.min(1, Math.abs(f.vy) / 10) : 0); o.L.rotation.y = under ? wag : 0;
    for (const q of [o.H, o.C, o.T, o.L]) q.visible = !under;        // all you get to see is the fin
    stamp(v, o, f);
    if (under) {
      const D = v.draw, k = Math.min(1, Math.abs(f.vx) / 5); D.beam(f.x - s * .2, acid + .03, f.x - s * (.9 + k * 1.3), acid + .02, .05 + .04 * k, SULPHUR, .25 + .4 * k, .55, 1);
      // The tell: something dark comes up right here, and it boils hotter till it's out. Orange alone is lost on yellow acid.
      if (st === 'boil') { const u = clamp(f.stT / f.wait, 0, 1); D.sprite(DISC, f.from, acid - .02, .5 + u * .75, DEEP, .35 + u * .5, .45); D.glow(f.from, acid + .1, .4 + u * .7, HOT, .25 + u * .75, .5); D.sprite(2, f.from, acid + .08, .9 - u * .45, HOT, .3 + u * .7, .5, 0, .3); if (Math.random() < .35 + u * .6) v.fx.burst(f.from, acid + .05, 1 + (u > .6 ? 1 : 0), Math.random() < .5 ? HOT : SULPHUR, 2.5 + u * 4.5, { a: Math.PI / 2, arc: .4, life: .35, g: 16, d: .5 }); if (Math.random() < .3) v.fx.smoke(f.from, acid + .1, 1, SULPHUR, .8, { vy: 1.6, w: .25 + u * .2, op: .4, life: .5 }); }
    } else { o.H.localToWorld(W.set(.2, .1, .1)); v.draw.world(6, W, .085, EYE, 1); v.draw.world(1, W, .3, EYE, .45); if (st === 'leap') { const k = Math.max(0, 1 - Math.abs(f.vy) / 7); o.T.localToWorld(W.set(0, -.12, .16)); v.draw.world(1, W, .8 + k * .6, BELLY, .16 + k * .4); if (k > .5) v.draw.world(3, W, .34 * k, BELLY, k * .8, t); } if (st === 'leap' && Math.random() < .5) v.fx.burst(f.x - s * .4, f.y + .2, 1, SULPHUR, 2, { life: .4, g: 18 }); }
  },
};
when('fishUp', (v, e, run, fx) => { fx.burst(e.x, e.y + .1, 16, SULPHUR, 9, { a: Math.PI / 2, arc: .5, life: .45, g: 20, d: .4 }); fx.smoke(e.x, e.y + .2, 4, SULPHUR, 2, { vy: 3, w: .35, op: .5, life: .5 }); fx.ring(fx.at(e.x, e.y + .05, .4), .3, 1.9, SULPHUR, .4, .8); });
when('flop', (v, e, run, fx) => { fx.smoke(e.x, e.y + .05, 2, SULPHUR, 1.2, { w: .2, op: .4, life: .35 }); });
