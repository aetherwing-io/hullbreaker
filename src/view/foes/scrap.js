import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { when } from '../events.js';
import { thrift } from './bones.js';
import { mesher, once, loft, Limb, gait, stamp, swing, spring, resist } from './parts.js';
import { damp, clamp, lerp } from '../../core/math.js';

// Scrap. The end of an arm that hasn't noticed it was cut off. It walks torn end first, quite sure
// that this is the front, with its rolled-up tip held high behind it. Joint after joint, never a wave.
const RUST = [1.7, .85, .44], IVORY = [1.5, 1.4, 1.14], FIRE = [2.6, .85, .16], N = 10;
const at = i => .9 ** i;      // each link a little smaller than the one before
const link = i => () => { const m = mesher(3), ivory = i % 3 === 1, k = ivory ? 'bone_plain' : 'painted', h = .3, w = .3;
  loft(m, k, [[-.17, 0, h * .84, w * .84, 2.4], [-.15, 0, h, w, 2.4], [.06, 0, h * 1.02, w * 1.02, 2.4], [.08, 0, h * 1.1, w * 1.1, 2.4], [.16, 0, h * 1.1, w * 1.1, 2.4], [.19, 0, h * .9, w * .9, 2.4]], { hue: ivory ? IVORY : RUST, around: 14, lo: .4 });
  for (const z of [-1, 1]) for (const x of [-.07, .1]) { m.tube('bone_plain', [[x, .22, z * .16], [x - .03, .38, z * .24], [x - .1, .52, z * .24]], u => lerp(.035, .004, u), 5, { hue: IVORY }); } m.at(.12, 0, .33); m.bolt(0, .1, 0, .028); m.bolt(0, -.1, 0, .028); m.at(0, 0, 0); return m; };
const wound = () => { const m = mesher(3), n = 11; loft(m, 'dark', [[.3, 0, .27, .27], [.1, 0, .22, .22], [.02, 0, .02, .02]], { hue: [2, .7, .3], around: 12 });
  for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + .9) / n * 6.283, c = (a + b) / 2, l = [.2, .1, .26, .14, .22][i % 5], p = (q, r, x) => [x, Math.sin(q) * r, Math.cos(q) * r]; m.poly('painted', [p(a, .29, .16), p(c, .36, .18 + l), p(b, .29, .16)], { hue: RUST, shade: [.9, .4, .9] }); m.poly('painted', [p(b, .28, .16), p(c, .35, .18 + l), p(a, .28, .16)], { hue: [2.4, .8, .3], shade: [.9, .4, .9] }); } return m; };
const fire = () => { const m = mesher(3); loft(m, 'glow', [[.05, 0, .01, .01], [.13, 0, .24, .24], [.2, 0, .2, .2], [.24, 0, .02, .02]], { hue: FIRE.map(c => c * .9), around: 12, lo: .5 }); return m; };

VIEWS.scrap = {
  make(v, f) {
    const g = new THREE.Group(), flip = new THREE.Group(), links = [], legs = []; g.add(flip); for (let i = 0; i < N; i++) { const q = once('scrap.link' + i % 3, v, link(i % 3)); links.push(q); flip.add(q); }
    const w = once('scrap.wound', v, wound), hot = once('scrap.fire', v, fire, { cast: false }); links[0].add(w, hot); for (let i = 0; i < 6; i++) { const l = new Limb(v, .16, .22, .03); legs.push(l); flip.add(l.g); }
    thrift(v, g); return { g, flip, links, legs, hot, travel: 0, lx: f.x, ly: f.y, roll: 0, sq: { x: 0, v: 0 }, a: Array.from({ length: N }, () => 0) };
  },
  update(v, f, o, dt) {
    const s0 = (f.size || 1) * 1.2, t = v.t + f.id * 2.3, D = v.draw, st = f.st, T = f.stT || 0, air = st === 'leap' || !f.on && Math.abs(f.vy || 0) > 2; v.place(o.g, f.x, f.y, .1); o.g.scale.setScalar(s0); if (f.spin) o.g.rotateZ(f.spin); o.flip.rotation.set(0, 0, 0); swing(o.flip, o, f.dir || 1, dt, 10, .16); const s = o.flip.scale.x;
    const d = Math.abs(f.x - o.lx); o.travel += d < 2 ? d / s0 : 0; o.lx = f.x; o.roll = damp(o.roll, st === 'coil' ? 1 : air ? .55 : 0, st === 'coil' ? 14 : 9, dt); if (o.air && !air) o.sq.v = -3; o.air = air; spring(o.sq, 0, 260, 14, dt);
    // One joint lifts at a time, and the next only when this one is down again: click, click, click.
    const hump = air || o.roll > .5 ? 0 : Math.max(0, Math.sin((f.hump || 0) * 6.283)), now = Math.floor((f.hump || 0) * 10 % 5), up = hump; const sn = o.sn = damp(o.sn || 0, f.sniff > 0 && !air ? 1 : 0, 8, dt), nose = sn * .12 * Math.sin(t * 11); /* it has met somebody: up on its hind plates, and it sniffs at his boots */ let x = .62 - .3 * sn, y = .5 + o.sq.x + .72 * sn, a = air ? .25 : 0; const search = .1 * Math.sin(t * 2.6) * (1 - o.roll);
    for (let i = 0; i < N; i++) { const k = at(i), tail = Math.max(0, i - 3), to = lerp(tail * .13 + (tail ? .34 : 0) + (i === 0 ? search : 0), .3 + i * .1, o.roll) + (i > 5 ? .06 * Math.sin(t * 5 + i) : 0); o.a[i] = damp(o.a[i], to + sn * (i === 0 ? -.9 + nose : i === 1 ? -nose : i === 2 || i === 3 ? .45 : 0), 16, dt); const q = o.links[i]; a -= o.a[i]; q.position.set(x, y + (i < 5 ? up * (.13 * Math.exp(-((i - 2) ** 2) * .5) + (i === now ? .05 : 0)) : 0), 0); q.rotation.z = a; q.scale.setScalar(k); x -= Math.cos(a) * .36 * k; y -= Math.sin(a) * .36 * k; }
    o.legs.forEach((l, i) => { const n = i >> 1, z = i % 2 ? 1 : -1, q = o.links[n], hx = q.position.x, hy = q.position.y - .16, [gx, gy] = gait(o.travel, (n * .33 + (i % 2) * .5) % 1, .4, .1); if (air || o.roll > .5) l.pose(hx, hy, z * .18, hx + .12 * z, hy - .22, z * .34, 1); else if (!n && sn > .3) l.pose(hx, hy, z * .18, hx + .26 + .05 * Math.sin(t * 13 + z), hy - .14, z * .3, -1); else l.pose(hx, hy, z * .18, hx + gx, gy, z * .36, n ? 1 : -1); });
    const burnt = (f.lastHit?.els || '').includes('B'); o.hot.visible = !burnt; stamp(v, o, f); resist(v, f, .8 * s0);
    if (!burnt) { const q = o.links[0], c = Math.cos(q.rotation.z), n = Math.sin(q.rotation.z), hx = f.x + s * s0 * (q.position.x + c * .28), hy = f.y + s0 * (q.position.y + n * .28), wind = st === 'coil' ? clamp(T / .4, 0, 1) : 0, k = .34 + .08 * Math.sin(t * 17) + wind * .9; D.glow(hx, hy, (.62 + wind * .7) * s0, FIRE, k, .35); if (Math.random() < .05 + wind * .4) v.fx.ember(v.fx.at(hx, hy, .2), v.fx.dir(f.x, s * (1 + wind * 3), 1.4 + Math.random(), 0), FIRE, .6, .05); }
  },
};
when('scrapTwo', (v, e, run, fx) => { fx.burst(e.x, e.y + .4, 20, FIRE, 11, { life: .45 }); fx.flash(fx.at(e.x, e.y + .4, .3), 1.3, FIRE, .07); fx.smoke(e.x, e.y + .3, 3, [.2, .16, .14], 2, { w: .3, op: .4, life: .5 }); });
when('scrapKick', (v, e, run, fx) => { fx.burst(e.x, e.y + .3, 12, FIRE, 9, { life: .3 }); fx.smoke(e.x, e.y + .1, 4, [.34, .32, .28], 2, { w: .3, op: .4, life: .4 }); });
