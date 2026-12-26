import { THREE } from '../shared.js';
import { VIEWS, BOLT_VIEWS } from '../foes.js';
import { mesher, once, orb, flash, resist, IVORY } from './parts.js';
import { ACID } from '../mesher.js';
import { ORB, RING, STAR } from '../draw.js';
import { when } from '../events.js';
import { damp, clamp } from '../../core/math.js';
import { hide } from './hide.js';

VIEWS.iris = {
  make(v, f) {
    const g = new THREE.Group(), petals = [], eye = new THREE.Group();
    g.add(once('iris.base', v, () => {
    const b = mesher(3); b.lathe('plate_dark', [[1.05, -2.6], [1.05, -.3], [.9, -.05], [.72, -.05], [.66, -.5], [0, -.55]], 14, { tint: 1.5 }); b.lathe('bronze', [[.98, -.34], [1.12, -.28], [1.12, -.08], [.98, 0]], 14, { tint: 1.4 });
    for (let i = 0; i < 8; i++) { const a = i * .785 + .39; b.at(); b.at(0, 0, 0); b.bolt(Math.cos(a) * .86, Math.sin(a) * .86, -.04, .05); }
    return b;
    }));
    // The one that sweeps a ray isn't the one that spits: it wears two long cheeks, like a searchlight's,
    // and they turn to where the ray will come out. You see which it is from afar, and shut.
    let hood = null; if (f.mode === 'beam') { hood = new THREE.Group(); hood.add(once('iris.hood', v, () => { const h = mesher(4);
      for (const s of [-1, 1]) { const q = [[-.55, .98], [.5, .96], [1.75, .6], [2.1, .66], [2.0, .98], [.75, 1.42], [-.5, 1.36]].map(([x, y]) => [x, y * s]); h.at(); h.plate('plate_dark', s > 0 ? q : q.reverse(), -.5, .22, .07, { tint: 1.7 }); h.tube('bronze', [[-.45, 1.4 * s, .1], [.75, 1.46 * s, .1], [2.04, 1.02 * s, .1]], .055, 6, { tint: 1.7 }); }
      h.at(); h.plate('plate_dark', [[-1.3, -.62], [-.5, -1.3], [-.5, -1.02], [-1.06, -.5], [-1.06, .5], [-.5, 1.02], [-.5, 1.3], [-1.3, .62]], -.5, .1, .06, { tint: 1.4 }); return h; })); g.add(hood); }
    // Shut, six dark blades meet over the socket like a camera's, and nothing shows.
    // Open, they stand up round it as lashes and there's a ring of light, a dark
    // eyeball, a bright iris and a pupil with a gun in it, looking at you.
    const ring = once('iris.ring', v, () => { const m = mesher(3); m.lathe('glow', [[.575, -.3], [.665, -.24]].reverse(), 40, { hue: ACID.map(q => q * 1.5) }); return m; }); g.add(ring);
    for (let i = 0; i < 6; i++) {
      const pg = new THREE.Group();
      pg.add(once('iris.petal', v, () => { const p = mesher(5); p.plate('plate_dark', [[-.43, -.02], [.43, -.02], [.4, .1], [.05, .72], [-.09, .72], [-.42, .1]], -.03, .06, .03, { tint: .95 }); p.plate('bone', [[-.2, .02], [.2, .02], [.02, .5], [-.02, .5]], -.1, -.03, .02, { hue: IVORY, tint: 1.2 }); return p.box('bronze', -.2, -.09, -.04, .2, .03, .12, .03, { tint: .8 }); }));
      const h = new THREE.Group(); h.rotation.z = i * 1.047; pg.position.set(0, -.72, .03); pg.rotation.y = .09; h.add(pg); g.add(h); petals.push(pg);
    }
    // What's in the socket says what it does: three nozzles, a long lens, or a bowl.
    eye.add(once('iris.' + f.mode, v, () => {
    const e = mesher(6); orb(e, .5, 0, 0, 0, [.5, .5, .5], .5, 'dark');
    // The iris is a band painted round the ball; its spokes are what make it an eye and not a lamp.
    const at = (a, b) => [Math.sin(a) * Math.cos(b) * .512, Math.sin(a) * Math.sin(b) * .512, Math.cos(a) * .512];
    for (let i = 0; i < 36; i++) { const b0 = i / 36 * 6.2832, b1 = (i + 1) / 36 * 6.2832, k = i % 3 === 0 ? .5 : i % 3 === 1 ? 1.35 : 1; e.poly('glow', [at(.52, b0), at(.86, b0), at(.86, b1), at(.52, b1)], { hue: ACID.map(q => q * k) }); }
    e.lathe('plate_dark', [[.27, .43], [.23, .47], [0, .5]], 18, { tint: .25 });
    if (f.mode === 'beam') { e.lathe('plate_dark', [[.2, .3], [.2, .5], [.17, .58], [.17, .98], [.14, 1.04], [.09, 1.04], [.09, .7]], 6, { tint: 1.7 }); e.lathe('bronze', [[.2, .6], [.23, .64], [.21, .7], [.17, .72]], 12, { tint: 1.4 }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; e.at(0, 0, 0, a); e.plate('bone', [[-.05, .15], [.05, .15], [.03, .27], [-.03, .27]], .62, 1.08, .025, { hue: IVORY }); } }
    else if (f.mode === 'orb') { e.lathe('bronze', [[.16, .4], [.2, .58], [.3, .76], [.26, .79], [.17, .64], [.06, .52]], 14, { tint: 1.4 }); for (let i = 0; i < 6; i++) { e.at(0, 0, 0, i * 1.047); e.plate('bone', [[-.035, .24], [.035, .24], [.02, .36], [-.02, .36]], .66, .86, .015, { hue: IVORY }); } }
    else for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.57; e.at(Math.cos(a) * .115, Math.sin(a) * .115, 0); e.lathe('plate_dark', [[.095, .4], [.095, .66], [.07, .71], [.04, .71], [.04, .5]], 9, { tint: 1.7 }); e.lathe('bronze', [[.1, .58], [.115, .61], [.1, .65]], 9, { tint: 1.3 }); }
    return e;
    }));
    eye.position.z = -.2; g.add(eye); hide(v, g);
    const spots = [30, 90, 150, 210, 270, 330].map(q => [g, Math.cos(q / 57.296) * .985, Math.sin(q / 57.296) * .985, .02]);   // round the rim
    return { g, spots, petals, ring, eye, hood, parts: [...petals, eye], a: f.aim, kick: 0 };
  },
  update(v, f, o, dt) {
    const D = v.draw, y = f.y + .75, c = Math.cos(f.aim), s = Math.sin(f.aim), u = clamp(f.stT / (f.mode === 'beam' ? 1 : f.mode === 'orb' ? .7 : .55), 0, 1);
    v.place(o.g, f.x, y, -.55); o.kick = damp(o.kick, 0, 9, dt);
    o.ring.visible = o.eye.visible = f.open > .04;   // behind the lid there's nothing to leak
    for (const p of o.petals) p.rotation.x = f.open * 1.75 + (f.st === 'fire' ? Math.sin(v.t * 50) * .03 : 0);
    if (o.hood) { const d = Math.atan2(Math.sin(f.aim - o.hood.rotation.z), Math.cos(f.aim - o.hood.rotation.z)); o.hood.rotation.z += d * Math.min(1, dt * 14); }
    o.eye.rotation.set(-s * .34, c * .34, 0); o.eye.position.set(c * .07, s * .07, -1.35 + f.open * 1.36 - o.kick * .25);   // it leans your way, and the iris stays a whole ring
    // Three barrels, turning while they fire: five thirds of a turn in the 1.3 s that takes, so it ends looking as it began.
    if (f.mode === 'fan' && f.st === 'fire') o.eye.rotateZ(f.stT * 8.055);
    flash(o.g, f); if (f.open > .5) resist(v, f, 1.2);
    if (f.open > .04) D.glow(f.x, y, 1.5 * f.open, [.5, 1.3, .1], f.open * (f.st === 'fire' ? .16 : .07), .1);
    if (f.mode === 'beam') {
      const w = v.run, L = f.end && f.st === 'fire' ? f.end : ray(w, f, 21), x0 = f.x + c * .8, y0 = y + s * .8;
      if (f.st === 'open') { D.beam(x0, y0, L.x, L.y, .02 + .015 * u, [.8, 2, .2], .55, .15); D.glow(L.x, L.y, .3, [.9, 2.2, .2], .7, .2); D.sprite(STAR, x0, y0, .25 + u * .4, [1, 2.4, .25], u, .5, v.t * 5); }
      else if (f.hot) {
        const k = Math.min(1, f.stT * 14) * Math.min(1, (1.12 - f.stT) * 9), j = 1 + Math.sin(v.t * 90) * .12;
        D.beam(x0, y0, L.x, L.y, .3 * k * j, [.35, 1.1, .08], .8, .1); D.beam(x0, y0, L.x, L.y, .11 * k * j, [.8, 1.7, .25], 1, .2);
        D.sprite(STAR, L.x, L.y, .9 * k, [1.2, 2.8, .3], .9, .3, v.t * 11); D.glow(x0, y0, .7, [.9, 2.4, .2], .7, .4);
        if (L.wall) { v.fx.burst(L.x, L.y, 2, [1.4, 2.4, .4], 9, { a: f.aim + Math.PI, arc: 1.1, life: .3 }); if (Math.random() < .3) v.fx.smoke(L.x, L.y, 1, [.14, .15, .12], 1.2, { w: .3, op: .5, life: .6 }); }
      }
    } else if (f.st === 'open') {
      if (f.mode === 'orb') { D.sprite(ORB, f.x + c * .85, y + s * .85, .2 + u * .7, [.45, 1.25, .1], u, .5); D.sprite(RING, f.x + c * .85, y + s * .85, 1.5 - u, [.7, 2, .2], u * .7, .5, 0, .8); }
      else for (let i = 1; i <= 7; i++) for (const q of [-.17, 0, .17]) D.glow(f.x + Math.cos(f.aim + q * u) * (1 + i * .55), y + Math.sin(f.aim + q * u) * (1 + i * .55), .07 + .06 * u, [.9, 2, .2], u * (1 - i / 9) * (q ? .5 : 1), .3);
    }
  },
};
function ray(run, f, len) { const x = f.x, y = f.y + .75; let ex = x + Math.cos(f.aim) * len, ey = y + Math.sin(f.aim) * len; const b = run.path.bendBetween(x, ex); if (b) { ey = y + (ey - y) * (b.x - x) / (ex - x); ex = b.x; } return run.T.ray(x, y, ex, ey) || { x: ex, y: ey }; }
BOLT_VIEWS.tracker = (v, b) => {
  const D = v.draw, t = b.t, p = 1 + Math.sin(t * 11) * .08, late = b.life - t < 1.2 ? .5 + .5 * Math.sin(t * 40) : 1, a = Math.atan2(b.vy, b.vx);
  D.sprite(ORB, b.x, b.y, .9 * p, [.45, 1.25, .1], late, .2); D.glow(b.x, b.y, 1, [.3, .9, .06], .4, .1);
  for (let i = 0; i < 3; i++) { const q = t * 5 + i * 2.094; D.glow(b.x + Math.cos(q) * .62, b.y + Math.sin(q) * .62, .16, [1.2, 2.8, .4], .9, .3); }
  D.streak(b.x - Math.cos(a) * 1.5, b.y - Math.sin(a) * 1.5, b.x, b.y, .04, .32, [.5, 1.4, .1], .5, .05);
};
const G1 = [1, 2.4, .25];
when('irisShot', (v, e) => { const q = v.foes.live.get(e.f); if (q) q.kick = 1; });
when('irisBeam', (v, e, run, fx, cam) => { const p = fx.at(e.f.x, e.f.y + .75, .5); fx.flash(p, 1.5, G1, .1); fx.light(p, G1, 60, 13, .3); cam.shake(.12, Math.hypot(e.f.x - run.p.x, e.f.y - run.p.y)); });
when('orbPop', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, .3), .2, 1.4, G1, .22); fx.burst(e.x, e.y, 12, G1, 9, { life: .3 }); });
