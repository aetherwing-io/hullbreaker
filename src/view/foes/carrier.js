import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { mesher, once, shell, orb, Limb, flash, IVORY } from './parts.js';
import { ACID } from '../mesher.js';
import { damp, clamp } from '../../core/math.js';
import { ORB, RING, SMOKE } from '../draw.js';
import { when } from '../events.js';
import { poseLimb, thrift } from './bones.js';

const A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3();
VIEWS.carrier = {
  make(v) {
    const g = new THREE.Group(), body = new THREE.Group(), face = new THREE.Group();
    body.add(once('carrier.body', v, () => {
    const m = mesher(5);
    // A barrel of a back over an open cage of a belly.
    shell(m, 'bone', .98, .66, .74, { seg: 5, y: .12, arch: .1, pow: 2.6 });
    for (let i = 0; i < 5; i++) { const x = -.62 + i * .31, r = Math.sqrt(1 - (x / 1.05) ** 2); m.tube('bronze', Array.from({ length: 9 }, (_, j) => { const a = -.12 + (Math.PI + .24) * j / 8; return [x, .1 - Math.sin(a) * .72 * r, Math.cos(a) * .7 * r]; }), .045, 6, { tint: 1.4 }); }
    m.tube('plate_dark', [[-.95, .12, .5], [0, .1, .78], [.9, .12, .5]], .07, 7, { tint: 1.7 }); m.tube('bronze', [[-.7, -.5, 0], [0, -.66, 0], [.7, -.5, 0]], .06, 6);
    m.at(-1.0, .14, 0); m.lathe('plate_dark', [[.1, .05], [.2, -.02], [.24, -.2], [.2, -.24], [.1, -.1], [0, -.08]].reverse(), 10, { axis: 'x', tint: 1.6 }); // the rude end
    for (let i = 0; i < 4; i++) { m.at(-.5 + i * .33, .52, .5, 0, 1, 0, -.6); m.lamp(0, 0, 0, .1, .06, ACID, 2.4); }
    return m;
    }));
    // A small worried face: two big eyes on stalks, a jaw that never quite shuts.
    face.add(once('carrier.face', v, () => {
    const m = mesher(6); m.tube('plate_dark', [[-.3, -.02, 0], [0, .02, 0], [.12, .04, 0]], .16, 9, { tint: 1.6 });
    m.at(.16, -.02, 0); shell(m, 'bone', .34, .27, .32, { seg: 3, around: 9, y: .02 }); m.at(.14, -.1, 0); m.box('plate_dark', -.2, -.1, -.24, .24, .06, .24, .05, { tint: 1.7 }); m.lamp(.02, -.02, .245, .2, .035, ACID, 2);
    for (const z of [-1, 1]) { m.at(0, 0, 0); m.tube('bronze', [[.12, .18, .13 * z], [.18, .3, .19 * z]], .07, 7, { tint: 1.4 }); }
    return m;
    }));
    face.position.set(1.02, .22, 0);
    const eyes = [-1, 1].map(z => { const e = new THREE.Group(); e.add(once('carrier.eye', v, () => { const q = mesher(6); orb(q, .17, 0, 0, 0, [.75, 1, .45], .95); return orb(q, .08, .125, 0, 0, [.02, .03, .01], 1); })); const l = once('carrier.lid', v, () => shell(mesher(6), 'bone', .2, .2, .2, { seg: 2, around: 8, y: 0 })); const top = new THREE.Group(); top.add(e, l); top.position.set(.2, .34, .2 * z); top.userData = { e, l }; face.add(top); return top; }); body.add(face);
    const legs = []; for (let i = 0; i < 6; i++) { const l = new Limb(v, .3, .42, .045); legs.push(l); g.add(l.g); }
    g.add(body); thrift(v, g); return { g, body, face, eyes, legs, parts: [body.children[0], face, ...legs.map(l => l.g)], dir: 1, squash: 0, pitch: 0 };
  },
  update(v, f, o, dt) {
    const D = v.draw, y = f.y + f.h / 2, scared = f.st === 'flee' || f.st === 'startle', p = v.run.p;
    v.place(o.g, f.x, y, .1);
    // It turns its whole bulk; the belly follows late.
    o.dir = damp(o.dir, f.look, 9, dt); o.g.rotateY((1 - o.dir) * Math.PI / 2);
    o.pitch = damp(o.pitch, f.st === 'taunt' ? .35 : clamp(-Math.abs(f.vx) * .02 + f.vy * .02, -.4, .5), 7, dt); o.squash = damp(o.squash, 0, 8, dt);
    const huff = f.st === 'pant' ? Math.sin(f.stT * 14) * .07 : Math.sin(v.t * 3.2) * .015, tremble = scared ? Math.sin(v.t * 60) * .012 : 0, waggle = f.st === 'taunt' && f.stT > .35 && f.stT < 1.1 ? Math.sin(f.stT * 30) * .3 : 0;
    o.body.rotation.set(waggle, waggle * .5, o.pitch + Math.sin(v.t * 9) * .02 + (scared ? Math.sin(v.t * 18) * .04 : 0)); o.body.position.x = tremble;
    o.body.scale.set(1 + o.squash * .3 - huff * .4, 1 - o.squash * .3 + huff, 1 + huff * .7);
    // Head swings round to see if you're still there; the eyes never leave you.
    const back = scared && Math.sign(p.x - f.x) !== f.look, near = o.dir < 0 ? -1 : 1; o.face.rotation.y = damp(o.face.rotation.y, near * (back ? -2.35 : f.st === 'taunt' ? -.4 : -.68), 10, dt); o.face.rotation.z = damp(o.face.rotation.z, f.st === 'taunt' ? .3 : scared ? .12 : -.06, 8, dt);
    const up = clamp((p.y + 1 - y) * .12, -.6, .7), wide = f.st === 'startle' ? .34 : scared ? .16 : 0;
    for (const q of o.eyes) { q.scale.setScalar(damp(q.scale.x, 1 + wide, 20, dt)); q.userData.e.rotation.set(0, back ? 0 : -.35 * near, up + (scared ? Math.sin(v.t * 41 + q.position.z * 9) * .1 : 0)); q.userData.l.rotation.set(q.position.z * -1.4, 0, f.st === 'startle' ? .9 : scared ? .55 : f.st === 'taunt' ? -.35 : f.st === 'doze' ? -.55 : .1); }
    o.legs.forEach((l, i) => { const n = i >> 1, z = i % 2 ? 1 : -1, k = v.t * (scared ? 24 : 5) + i * 2.1, sw = (scared ? .2 : .05) * Math.sin(k); A.set(-.42 + n * .42, -.4, z * .42); B.set(-.46 + n * .5 + sw, -1.0 + (scared ? Math.cos(k) * .1 : 0), z * .5); P.set(-1, 0, z * .5); A.applyEuler(o.body.rotation); B.applyEuler(o.body.rotation); poseLimb(l, A, B, P); });
    flash(o.g, f);
    // The prize, sloshing in the cage.
    const h = v.hue[f.cell], bx = f.x - f.vx * .012, by = y - .2 - o.squash * .1 + Math.sin(v.t * 5) * .03, k = 1 + .08 * Math.sin(v.t * 7);
    D.sprite(ORB, bx, by, .7 * k, h, .5, .1); D.glow(bx, by, 1.0, h, .3, -.1);
    // Four wings, too small, too fast to see.
    const cr = Math.cos(o.pitch), sr = Math.sin(o.pitch) * f.look; for (let i = 0; i < 4; i++) { const wx = (.36 - (i >> 1) * .5) * f.look, x0 = f.x + wx * cr - .66 * sr, y0 = y + .66 * cr + wx * sr; for (let j = 0; j < 3; j++) { const a = 1.57 + (i % 2 ? 1 : -1) * (.45 + .42 * Math.sin(v.t * (scared ? 88 : 52) + i * 2 + j * .5)) + o.pitch * f.look; D.streak(x0, y0, x0 + Math.cos(a) * .92, y0 + Math.sin(a) * .92, .03, .15, [.75, 1, .6], .26, i % 2 ? -.2 : .3); } }
    D.sprite(RING, bx, by, .7 + (v.t * .8 % 1) * .9, h, (1 - (v.t * .8 % 1)) * .35, .3, 0, .7);
    if (f.st === 'pant' && Math.random() < .12) v.fx.spark(v.fx.at(f.x + f.look * .9, y + .5, .5), v.fx.dir(f.x, f.look * 1.5, 3), [.5, 1.2, 1.4], .5, .035, 14); // sweat
    if (f.st === 'bolt') { D.streak(f.x - f.vx * .06, y - .6 - f.vy * .07, f.x, y - .5, .05, .4, h, .9, .1); }
  },
};
const o = (v, e) => v.foes.live.get(e.f), H = (v, e) => v.foes.hue[e.f.cell];
when('carrierStartle', (v, e, run, fx) => { const q = o(v, e); if (q) q.squash = -.8; fx.ring(fx.at(e.x, e.y, .3), .4, 1.8, [2, 2.2, 1], .22, .7); fx.burst(e.x, e.y + .8, 6, [2, 2.2, 1], 7, { a: 1.57, arc: .8, life: .3 }); });
when('carrierYelp', (v, e, run, fx) => { const q = o(v, e); if (q) q.squash = .7; fx.burst(e.x, e.y - .3, 5, H(v, e), 6, { life: .4 }); });
when('raspberry', (v, e, run, fx) => { for (let i = 0; i < 14; i++) fx.smoke(e.x, e.y, 1, [.3, .42, .14], 1.4, { vx: e.dir * (3 + i * .5), vy: .4, w: .22, grow: 2.6, op: .6, life: .9 }); fx.burst(e.x, e.y, 10, [.9, 1.8, .2], 8, { a: e.dir > 0 ? 0 : Math.PI, arc: .4, life: .3 }); });
when('carrierBolt', (v, e, run, fx, cam) => { fx.ring(fx.at(e.x, e.y, 0), .4, 3.4, H(v, e), .35); fx.smoke(e.x, e.y - .6, 9, [.3, .3, .26], 4, { w: .5, op: .5, life: .7 }); cam.shake(.15, Math.hypot(e.x - run.p.x, e.y - run.p.y)); });
when('carrierCaught', (v, e, run, fx, cam) => { fx.ring(fx.at(e.x, e.y, .3), .4, 4, H(v, e), .4); fx.burst(e.x, e.y, 26, H(v, e), 14, { life: .5, g: 6 }); cam.kick = Math.max(cam.kick, .5); });
