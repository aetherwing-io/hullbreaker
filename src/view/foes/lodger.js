import { THREE } from '../shared.js';
import { surface } from '../materials.js';
import { VIEWS } from '../foes.js';
import { when } from '../events.js';
import { thrift } from './bones.js';
import { mesher, once, loft, Limb, gait, stamp, swing, spring } from './parts.js';
import { damp, clamp } from '../../core/math.js';

// Lodger. Black against the haze: a piece of junk with legs. Dark means shut. What's
// pale is soft, and you only see it while it's out of its shell.
const PALE = [1, .96, .84], INK = [.62, .58, .46], LIT = [1.5, 1.3, .9], HOT = [2.6, .85, .1], SPARK = [1.8, 1.1, .4], DUST = [.34, .31, .2], SULPHUR = [.62, .54, .16];

// Wet, and never seen the sun.
let wet = null; const skin = () => (wet ||= surface(new THREE.MeshStandardMaterial({ color: '#e6d6a4', emissive: '#5a4a26', emissiveIntensity: .5, roughness: .22, metalness: 0, vertexColors: true }), false));
export const pale = o => { o.traverse(m => { if (m.isMesh) m.material = skin(); }); return o; };
// Shells are modelled standing up, open end down, and laid over by the pose.
const SKIN = {
  can() { // dented, half its label left, the lid still hanging on
    const m = mesher(3); m.lathe('plate_dark', [[0, .5], [.36, .5], [.42, .46], [.43, .3], [.4, .27], [.43, .24], [.43, -.02], [.39, -.05], [.43, -.08], [.43, -.4], [.45, -.46], [.38, -.46], [.36, -.1], [0, 0]], 14, { axis: 'y', tint: 3.4, hue: [1.05, .95, .78] });
    m.lathe('plate', [[.438, .2], [.444, .18], [.444, .02], [.438, 0]], 14, { axis: 'y', tint: 1.9, hue: [1.1, 1.15, .95] });
    m.at(.3, -.5, 0, -.9); m.plate('plate_dark', Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 6.283; return [.3 + Math.cos(a) * .36, Math.sin(a) * .36]; }), -.02, .02, .01, { tint: 3.4 }); m.at(0, 0, 0); return m;
  },
  bell() { // off some ship
    const m = mesher(3); m.lathe('bronze', [[0, .5], [.12, .5], [.2, .44], [.28, .3], [.33, .05], [.38, -.2], [.52, -.42], [.53, -.47], [.44, -.47], [.3, -.2], [.24, .1], [0, .2]], 18, { axis: 'y', tint: 1.7 });
    m.lathe('bronze', [[.345, .06], [.365, .04], [.365, 0], [.35, -.02]], 18, { axis: 'y', tint: 3 }); m.tube('plate_dark', [[-.1, .48, 0], [-.08, .64, 0], [.08, .64, 0], [.1, .48, 0]], .035, 6, { tint: 1.6 }); return m;
  },
  lamp() { // a street lamp, and it still works
    const m = mesher(3), N = 6; m.lathe('plate_dark', [[0, .66], [.05, .64], [.05, .56], [.16, .52], [.46, .3], [.46, .25], [.36, .25]], N, { axis: 'y', tint: 2.8 });
    m.lathe('glow', [[.33, .24], [.27, -.28]], N, { axis: 'y', hue: [.62, .47, .24] }); m.lathe('plate_dark', [[.27, -.28], [.34, -.28], [.34, -.38], [.3, -.44], [.2, -.44], [0, -.2]], N, { axis: 'y', tint: 2.8 });
    for (let i = 0; i < N; i++) { const a = i / N * 6.283; m.tube('plate_dark', [[Math.cos(a) * .35, .26, Math.sin(a) * .35], [Math.cos(a) * .29, -.3, Math.sin(a) * .29]], .022, 4, { tint: 1.7 }); } return m;
  },
};
const flesh = () => { const m = mesher(4); loft(m, 'dark', [[-.34, -.02, .02, .02], [-.26, 0, .16, .18], [-.05, .02, .22, .24], [.14, .02, .19, .21], [.3, -.02, .12, .14], [.38, -.04, .03, .04]], { around: 10, hue: PALE, lo: .55, rib: 2 }); return m; };
const stalk = () => { const m = mesher(6); m.tube('dark', [[0, 0, 0], [.03, .16, 0], [.09, .3, 0]], .034, 6, { hue: PALE }); return m; };
// Two halves of a claw. The big one is half as long as it is.
const jaw = up => () => { const m = mesher(5), s = up ? 1 : -1; m.plate('plate_dark', [[0, 0], [.14, s * .13], [.36, s * .16], [.56, s * .06], [.66, -s * .03], [.5, s * .01], [.34, s * .035], [.12, s * .01]].sort(() => 0).map(q => q)[up ? 'slice' : 'reverse'](), -.1, .1, .04, { hue: INK, tint: 3.4 }); return m; };
const arm = () => { const m = mesher(6); m.box('plate_dark', 0, -.05, -.05, .3, .05, .05, .03, { hue: INK, tint: 3.4 }); return m; };
const thigh = () => { const m = mesher(7); m.box('plate_dark', 0, -.035, -.035, .3, .035, .035, .02, { hue: INK, tint: 3 }); return m; };
const shin = () => { const m = mesher(7); m.poly('plate_dark', [[0, -.035, .03], [.42, 0, .01], [.42, .01, .01], [0, .035, .03]], { hue: INK, tint: 3.4 }); m.poly('plate_dark', [[0, .035, -.03], [.42, .01, -.01], [.42, 0, -.01], [0, -.035, -.03]], { hue: INK, tint: 1.4 }); m.poly('plate_dark', [[0, .035, .03], [.42, .01, .01], [.42, .01, -.01], [0, .035, -.03]], { hue: INK, tint: 2.4 }); return m; };
const leg = v => { const l = Object.create(Limb.prototype); l.l1 = .3; l.l2 = .42; l.g = new THREE.Group(); l.a = once('ld.thigh', v, thigh); l.b = once('ld.shin', v, shin); l.g.add(l.a, l.b); return l; };
const W = new THREE.Vector3();

VIEWS.lodger = {
  make(v, f) {
    const g = new THREE.Group(), flip = new THREE.Group(), home = new THREE.Group(), body = new THREE.Group(), big = new THREE.Group(), small = new THREE.Group(), wears = SKIN[f.skin] ? f.skin : 'can';
    const sh = once('ld.' + wears, v, SKIN[wears]); home.add(sh); body.add(pale(once('ld.flesh', v, flesh))); const eyes = [-1, 1].map(z => { const e = pale(once('ld.stalk', v, stalk)); e.position.set(.16, .12, .08 * z); body.add(e); return e; });
    const claw = (G, k) => { const u = once('ld.jawU', v, jaw(true)), d = once('ld.jawD', v, jaw(false)), a = once('ld.arm', v, arm); u.position.x = d.position.x = .26; G.add(a, u, d); G.scale.setScalar(k); body.add(G); return { u, d }; };
    const A = claw(big, 1.5), B = claw(small, .75); big.position.set(.2, .02, .2); small.position.set(.22, 0, -.18);
    const legs = [0, 1, 2, 3, 4, 5].map(() => leg(v)); flip.add(home, body, ...legs.map(l => l.g)); g.add(flip); g.scale.setScalar(1.28); thrift(v, g);
    return { g, flip, home, body, big, small, A, B, eyes, legs, parts: [home, body, ...legs.map(l => l.g)], out: 1, travel: 0, lx: f.x, sq: { x: 0, v: 0 }, up: { x: 0, v: 0 }, open: 0, tip: 0 };
  },
  update(v, f, o, dt) {
    const st = f.st, shut = st === 'shut', rear = st === 'rear', stuck = st === 'stuck', lunge = st === 'lunge', air = !f.on, t = v.t + f.id;
    v.place(o.g, f.x, f.y, .1); o.flip.rotation.set(0, 0, 0); swing(o.flip, o, f.dir, dt, 12, .25);
    const s = o.flip.scale.x, d = Math.abs(f.x - o.lx); o.travel += d < 1.5 ? d : 0; o.lx = f.x;
    // In like a drawer slamming; out again a bit at a time.
    o.out = damp(o.out, shut ? 0 : st === 'peek' ? .45 + .2 * Math.sin(t * 9) : 1, shut ? 40 : 7, dt); const out = o.out;
    if (shut && o.was !== 'shut') o.sq.v = -4; if (o.air && !air) o.sq.v = -3.4; o.air = air; o.was = st;
    const sq = spring(o.sq, 0, 380, 18, dt), up = spring(o.up, rear ? 1 : lunge ? .5 : stuck ? -.35 : 0, 210, 17, dt), walk = Math.min(1, d / Math.max(dt, .001) / 2);
    const lift = f.bare ? .2 : .5 + up * .16 + out * .1 + sq * .4 + Math.sin(o.travel * 7) * .03 * walk;
    // The shell rides on its back, open end forward. Shut, it's just a thing that tumbles.
    o.home.visible = !f.bare; o.tip = damp(o.tip, shut ? 0 : 1, shut ? 22 : 8, dt); const roll = shut ? f.roll * s : 0;
    o.home.position.set(-.16 * out - up * .06, shut ? .46 + sq * .2 : lift + .1, 0); o.home.rotation.z = (shut ? Math.PI / 2 : 0) + roll + o.tip * (1.15 + up * .45 - (stuck ? .5 : 0) + Math.sin(t * 2.2) * .03); if (shut) f.roll = f.roll || 0;
    o.body.visible = out > .12; o.body.position.set(-.1 + out * .32, lift - .04 - (1 - out) * .1, 0); o.body.rotation.z = up * .5 - (stuck ? .35 : 0) + Math.sin(t * 3) * .03 * out; o.body.scale.setScalar(.35 + .65 * out);
    o.eyes.forEach((e, i) => { e.rotation.z = (rear ? .15 : stuck ? .9 + Math.sin(t * 30) * .15 : Math.sin(t * 1.7 + i * 2) * .22) - .1; });
    // Claw: closed, then wide open over its head, then buried in the deck.
    o.open = damp(o.open, rear ? 1 : lunge ? .7 : stuck ? 0 : .12 + .1 * Math.sin(t * 2.6), rear ? 14 : 18, dt); o.A.u.rotation.z = o.open * .62; o.A.d.rotation.z = -o.open * .62; o.B.u.rotation.z = .2 + .15 * Math.sin(t * 4); o.B.d.rotation.z = -o.B.u.rotation.z;
    o.big.rotation.z = rear ? 1.05 + Math.sin(t * 34) * .05 : lunge ? -.1 : stuck ? -.75 : -.12 + Math.sin(t * 2.1) * .1; o.small.rotation.z = rear ? .7 : -.3 + Math.sin(t * 2.7) * .12;
    o.legs.forEach((l, i) => {
      l.g.visible = out > .25; if (!l.g.visible) return; const near = i % 2 ? 1 : -1, n = i >> 1, hx = -.2 + n * .2, zz = near * .2, [gx, gy] = gait(o.travel, (n * .33 + (i % 2) * .5) % 1, .4, .13);
      if (air) l.pose(hx, lift - .12, zz, hx + (n - 1) * .22 - .1, lift - .62 + Math.sin(t * 22 + i) * .04, zz + near * .18, n ? 1 : -1); else l.pose(hx, lift - .12, zz, (n - 1) * .42 + gx * out, Math.max(0, gy), zz + near * .24, n ? 1 : -1);
    });
    stamp(v, o, f);
    // Two eyes, warm and small. They go orange just before it jumps.
    if (out > .5) for (const e of o.eyes) { e.localToWorld(W.set(.1, .36, 0)); const h = rear ? 1 : 0; v.draw.world(6, W, .06 + h * .04, h ? HOT : LIT, 1); if (h) v.draw.world(1, W, .3 + f.stT * .5, HOT, .5 + f.stT * .6); }
    if (f.skin === 'lamp' && !f.bare) { o.home.localToWorld(W.set(0, 0, 0)); v.draw.world(1, W, .75, [.9, .74, .42], (shut ? .3 : .42) + .06 * Math.sin(t * 11) * Math.sin(t * 3.7), .2); }
    if (shut && Math.abs(f.vx) > 3 && f.on && Math.random() < .5) v.fx.smoke(f.x - Math.sign(f.vx) * .4, f.y + .05, 1, DUST, 1, { w: .2, op: .35, life: .4 });
  },
};
const near = (v, e) => v.fx.at(e.x, e.y, .5);
when('shut', (v, e) => { v.fx.flash(near(v, e), .5, LIT, .05); v.fx.burst(e.x, e.y, 4, SPARK, 5, { life: .2, d: .5 }); });
when('shove', (v, e) => { v.fx.burst(e.x, e.y, 5, SPARK, 9, { a: Math.atan2(-e.vy, -e.vx), arc: .9, life: .22, d: .4 }); });
when('clank', (v, e) => { v.fx.smoke(e.x, e.y + .05, 1 + Math.round(e.v * 3), DUST, 1.6, { w: .24, op: .4, life: .45 }); if (e.v > .6) v.fx.burst(e.x, e.y + .2, 7, SPARK, 7, { life: .3, d: .4 }); });
when('kickShell', (v, e, run, fx, cam) => { fx.ring(near(v, e), .2, 1.6, LIT, .22); fx.burst(e.x, e.y, 10, SPARK, 10, { life: .3 }); cam.shake(.14); });
when('cooked', (v, e, run, fx) => { fx.burst(e.x, e.y, 8, [2.2, .7, .1], 6, { life: .35 }); fx.smoke(e.x, e.y + .3, 5, [.2, .2, .2], 2, { vy: 2.5, w: .3, op: .5, life: .7 }); });
when('crackShell', (v, e, run, fx, cam) => { fx.flash(near(v, e), 1.3, LIT, .08); fx.burst(e.x, e.y, 18, e.skin === 'lamp' ? LIT : SPARK, 12, { life: .5 }); fx.smoke(e.x, e.y, 5, DUST, 2.4, { w: .4, op: .5, life: .7 }); fx.chunks(e.x, e.y, 9, 9, .2); cam.shake(.2); });
// Falling in: a crown of it, a ring, and drips.
when('plop', (v, e, run, fx) => { const b = e.big || 1; fx.burst(e.x, e.y + .1, Math.round(12 * b + 4), SULPHUR, 7 + 4 * b, { a: Math.PI / 2, arc: .55, life: .5, g: 20, d: .3 }); fx.smoke(e.x, e.y + .15, Math.round(3 + 3 * b), SULPHUR, 2.2 * b, { vy: 2.4, w: .4 * b + .1, op: .5, life: .6 }); fx.ring(fx.at(e.x, e.y + .05, .3), .3, 1.5 + b, SULPHUR, .5, .7); });
