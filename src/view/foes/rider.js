import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { when } from '../events.js';
import { thrift } from './bones.js';
import { mesher, once, loft, Limb, stamp, spring, resist } from './parts.js';
import { damp, clamp, lerp } from '../../core/math.js';
import '../../sim/foes/index.js';   // first: the foes and their list import each other
import { RIDER } from '../../sim/foes/rider.js';
import { teeth } from '../arm.js';

// Rider. He lives in the gap between two plates, and somebody has left the door open. He comes up
// slowly, holds on to both rims, looks at you for a moment, and pulls it shut.
const IVORY = [1.45, 1.36, 1.1], FIRE = [2.4, .9, .2], OUT = { crack: 0, claws: .24, out: 1, pull: .3 }, AMBER = [2.6, 1.05, .22];
// The plate before his joint; its own one comes after it.
const before = (f, L) => { const P = L.fall ? L.ramp.P : L.plates; for (const q of P || []) if (Math.abs(q.f.x1 - f.q.f.x0) < .02 && Math.abs(q.f.y1 - f.q.f.y0) < .02) return q.f; return null; };
const rise = o => (o ? (o.y1 - o.y0) / Math.max(.1, o.x1 - o.x0) : 0);
const band = i => () => { // one plate of his back, flared at the bottom, over the next: a woodlouse, and as wide as the gap is long
  const m = mesher(3), w = [.5, .6, .64, .61, .52][i], h = .24, seg = 18, row = (y, k, d) => Array.from({ length: seg + 1 }, (_, j) => { const a = -.35 + j / seg * (Math.PI + .7), c = Math.cos(a), n = Math.sin(a), rag = y < 0 ? .025 * Math.sin(j * 2.6 + i) : 0; return [-c * w * k, y + rag - Math.abs(c) ** 3 * .06, n * .36 * k + d]; });
  m.grid('bone_plain', [row(-h * .72, 1.06, 0), row(-h * .5, 1.08, 0), row(h * .1, 1, 0), row(h * .55, .9, 0), row(h * .8, .72, -.02)], { hue: IVORY, shade: r => [.45, 1.25, 1, .9, .5][r] }); m.box('dark', -w * .8, -h * .6, -.3, w * .8, h * .7, .16, .05, { hue: [1.6, 1.2, 1] });
  for (const [x, y] of [[-.55, .02], [.1, -.04], [.62, .05]]) { m.at(x * w, y * (i % 2 ? 1 : -1), .36 * Math.sqrt(1 - x * x) + .005, 0, 1, Math.asin(x)); m.plate('painted', [[-.035, -.03], [.03, -.035], [.05, .01], [0, .04], [-.045, .015]], -.03, .008, .005, { hue: [.75, .45, .28] }); } m.at(0, 0, 0); return m; };
const hood = () => { // the last one, bent forward. Under it, in the dark, two small tired eyes
  const m = mesher(3), seg = 18, row = (y, k, d) => Array.from({ length: seg + 1 }, (_, j) => { const a = -.35 + j / seg * (Math.PI + .7), c = Math.cos(a), n = Math.sin(a); return [-c * .5 * k, y - Math.abs(c) ** 3 * .1 + (n > .8 ? .04 * n : 0), n * .42 * k + d]; });
  m.grid('bone_plain', [row(-.06, 1.02, .02), row(0, 1.04, .02), row(.12, .94, 0), row(.24, .68, -.04), row(.31, .3, -.08), row(.32, .02, -.1)], { hue: IVORY, shade: r => [.4, 1.3, 1.1, 1.1, 1.2, 1.2][r] }); m.box('dark', -.4, -.26, -.3, .4, .1, .22, .08, { hue: [1.3, 1, .9] });
  for (const x of [-.09, .09]) { m.lamp(x, -.11, .235, .055, .03, [1, .6, .22], 1.7); m.box('bone_plain', x - .055, -.1, .1, x + .055, -.06, .26, .012, { hue: [.9, .8, .62] }); }
  for (const s of [-1, 1]) m.tube('bone_plain', [[s * .16, .0, .36], [s * .3, .1, .56], [s * .26, .3, .66]], u => lerp(.02, .006, u), 5, { hue: IVORY }); return m; };
const fist = () => { const m = mesher(3); for (let i = 0; i < 3; i++) m.tube('bone_plain', [[-.02, .05, -.09 + i * .09], [.08, .09, -.08 + i * .09], [.15, .02, -.08 + i * .09], [.13, -.12, -.07 + i * .08]], u => lerp(.05, .012, u ** 1.4), 6, { hue: IVORY }); m.lathe('plate_dark', [[.02, -.1], [.08, -.07], [.08, .07], [.02, .1]], 8, { axis: 'd', tint: 1.6 }); return m; };

VIEWS.rider = {
  make(v, f) {
    const g = new THREE.Group(), body = new THREE.Group(), bands = Array.from({ length: 5 }, (_, i) => once('rider.band' + i, v, band(i))), top = once('rider.hood', v, hood), fists = [-1, 1].map(s => { const q = once('rider.fist', v, fist); q.scale.x = s; g.add(q); return q; }), arms = [0, 1].map(() => { const a = new Limb(v, .42, .46, .06); g.add(a.g); return a; }); body.add(...bands, top); g.add(body);
    thrift(v, g); return { g, body, bands, top, fists, arms, up: { x: -.2, v: 0 }, reach: 0, look: 0 };
  },
  update(v, f, o, dt) {
    const T = f.stT || 0, st = f.st === 'gap' ? T > .3 ? 'claws' : 'crack' : f.st === 'shut' ? 'pull' : f.st, D = v.draw, t = v.t + f.id * 3.1, p = v.run.p, want = OUT[st]; v.place(o.g, f.x, f.y, -.35); if (st === 'pull' && o.st !== 'pull') o.up.v = -4; o.st = st;
    spring(o.up, want === undefined ? -.35 : want, st === 'pull' ? 320 : 70, st === 'pull' ? 26 : 12, dt); const k = o.up.x, show = k > -.2 || st && want !== undefined; o.reach = damp(o.reach, want === undefined || st === 'crack' ? 0 : 1, 12, dt); o.g.visible = show;
    if (st === 'crack' || st === 'claws') { const a = st === 'crack' ? clamp(T / .5, 0, 1) : 1; D.glow(f.x, f.y - .35, 1 + a * .4, FIRE, .25 + .55 * a, .9); D.streak(f.x - .02, f.y - 1.3, f.x + .02, f.y + .05, .05, .09, FIRE, a, 1); } if (!show) return;
    // Up out of the gap, one roll after the other. He turns to you, tired rather than angry.
    o.look = damp(o.look, clamp((p.x - f.x) * .18, -1, 1), 4, dt); const base = -1.7 + 1.5 * k; o.bands.forEach((b, i) => { const u = i / 4; b.position.set(o.look * .05 * u * u * 2, base + i * .31, .02 * Math.sin(t * 2 + i)); b.rotation.z = -o.look * .07 * u + .02 * Math.sin(t * 1.4 + i * .7); }); o.top.position.set(o.look * .13, base + 1.62, .08); o.top.rotation.set(.12, o.look * .5, -o.look * .12 + (st === 'out' ? .05 * Math.sin(t * 1.1) : 0));
    const right = f.q?.f, left = f.q ? before(f, v.run.level) : null, gap = lerp(.46, st === 'pull' ? lerp(.46, .2, clamp(T / .15, 0, 1)) : .5, o.reach); o.arms.forEach((a, i) => { const s = i ? 1 : -1, fx = s * gap * 1.55, fy = lerp(-.7, .16 + fx * rise(i ? right : left), o.reach); a.pose(s * .46, base + 1.1, .3, fx, fy, .92, s * -1); const q = o.fists[i]; q.position.set(fx, fy, .95); q.scale.set(s * 1.5, 1.5, 1.5); q.rotation.z = Math.atan(rise(i ? right : left)) + (st === 'pull' ? s * -.3 : 0); q.visible = o.reach > .15; });
    // As far as it'll catch your ankles there are teeth, more and more of them, from both ends towards him. When they meet, it shuts. The shy ones only shut the door.
    if (st === 'out' && !f.shy && !(f.stun > 0)) { const k = clamp(T / RIDER.out, 0, 1), y = f.y + .1; for (let s = -1; s < 2; s += 2) { const m = rise(s > 0 ? right : left), e = s * RIDER.reach; teeth(D, f.x + e, y + e * m, f.x, y, k, t); } D.glow(f.x, f.y + .1, 1 + k, AMBER, .15 + .35 * k, 1); }
    stamp(v, o, f); resist(v, f, .6);
  },
};
when('riderShut', (v, e, run, fx, cam) => { for (const s of [-1, 1]) fx.smoke(e.x + s * .3, e.y + .1, 5, [.36, .32, .28], 2, { vx: s * 3, w: .3, op: .45, life: .5 }); fx.burst(e.x, e.y, 16, [2.4, 1.3, .5], 9, { a: Math.PI / 2, arc: 1, life: .35 }); cam.shake(.2); });
// The arm went straight while he was out. The door has shut by itself.
when('riderDie', (v, e, run, fx, cam) => { if (!e.crunch) return; fx.smoke(e.x, e.y + .2, 8, [.42, .38, .32], 2, { w: .4, op: .55, life: .7 }); fx.chunks(e.x, e.y + .2, 6, 7, .16); cam.shake(.2); });
