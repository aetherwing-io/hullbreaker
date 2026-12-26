// Ways in and out of a level (sim/leave.js): the lift on its cable, and a doorway to step out of.
import { PROPS } from '../props.js';
import { when } from '../events.js';
import { mesher } from '../foes/parts.js';
import { WARM } from '../mesher.js';

const DUST = [.3, .26, .22], IRON = [.9, .95, 1];

// The lift: a cage as old as the ladders, one lamp in its roof. It hangs just behind the
// play plane, so whoever is in it is behind its bars. Only there while run.lift is.
PROPS.lift = (H, m, q) => {
  const c = mesher(1), W = 1.75, T = 3.7, B = -2.95, F = -.62;
  c.box('plate_dark', -W, -.34, B, W, 0, F + .12, .1, { tint: 1.7 }); c.box('bronze', -W - .06, -.2, F, W + .06, .02, F + .2, .05, { tint: 1.5 });
  c.box('plate_dark', -W, T, B, W, T + .5, F + .16, .14, { tint: 1.6 }); c.box('painted', -W + .24, T + .1, F + .1, W - .24, T + .4, F + .24, .05, { tint: 1.1 });
  for (const s of [-1, 1]) { const a = s * (W - .12); c.box('bronze', a - .12, 0, F - .24, a + .12, T, F + .12, .05, { tint: 1.25 }); c.box('plate_dark', a - .1, 0, B, a + .1, T, B + .2, .04, { tint: 1.4 }); for (let k = 0; k < 4; k++) c.bolt(a, .4 + k * .98, F + .12, .06); }
  for (let i = -3; i <= 3; i++) c.tube('guts', [[i * .46, 0, B + .1], [i * .46, T, B + .1]], .045, 5, { hue: IRON });   // the back is only bars
  for (const y of [1.15, 2.4]) c.tube('guts', [[-W, y, B + .14], [W, y, B + .14]], .05, 5, { hue: IRON });
  c.lamp(0, T - .06, F - .1, 1.5, .12, WARM, 4.5);
  c.at(0, T + .95, -1.8); c.lathe('bronze', [[.5, -.16], [.5, .16], [.4, .22], [.18, .1], [.12, .26]], 18); c.at(0, 0, 0);
  for (const s of [-.46, .46]) c.tube('plate_dark', [[s, T + .9, -1.8], [s, T + 44, -1.8]], .05, 5, { tint: 1.3 });
  const g = c.build(H.mats), b = mesher(1);
  for (let i = -4; i <= 4; i++) b.tube('bronze', [[i * .36, .1, F - .04], [i * .36, T - .1, F - .04]], .04, 5); for (const y of [.12, 1.3, 2.5, T - .12]) b.box('bronze', -W + .2, y - .06, F - .1, W - .2, y + .06, F + .02, .03, { tint: 1.4 });
  const gate = b.build(H.mats); g.add(gate); g.visible = false; g.traverse(o => { o.frustumCulled = false; }); H.group.add(g);
  H.live.push((run, t) => {
    const w = run.lift; if (!(g.visible = !!w)) return;
    H.path.at(w.x, w.y + w.up, 0, g.position); g.rotation.y = H.path.heading(w.x); gate.scale.y = Math.max(.04, w.gate); gate.position.y = T * (1 - gate.scale.y);
    const D = H.view.draw, y = w.y + w.up; D.glow(w.x, y + 2.6, 2.6, [1.5, .86, .36], .22, -1.6); if (w.st === 'here' && !w.shut) D.glow(w.x, y + .2, 3.4, [1.5, .86, .36], .1 + .03 * Math.sin(t * 5), .1);
  });
};
when('liftHere', (v, e, run, fx) => { for (const s of [-1, 1]) fx.smoke(e.x + s * 1.5, e.y + .1, e.soft ? 3 : 8, DUST, 2, { vx: s * 4, w: .5, op: .5, life: .7, d: -1 }); if (!e.soft) { fx.burst(e.x, e.y + .1, 12, [2.4, 1.3, .5], 8, { life: .35 }); fx.light(fx.at(e.x, e.y + 2.4, .6), [1, .62, .26], 60, 12, .5); } });
when('liftGate', (v, e, run, fx) => { fx.burst(e.x, e.y + .1, 8, [2.4, 1.3, .5], 6, { life: .25 }); v.cam.shake(.2); });

// A doorway in the wall behind the first deck: a dark hole with a light somewhere down inside.
PROPS.wayIn = (H, m, q) => {
  const b = H.batch(), d = q.d ?? -2.6; b.at(q.x, q.y, 0);
  b.poly('dark', [[-1.5, 0, d], [1.5, 0, d], [1.5, 3.7, d], [-1.5, 3.7, d]], { tint: .25 });
  for (const s of [-1, 1]) { b.box('plate_dark', s > 0 ? 1.4 : -2.3, -.5, d - .6, s > 0 ? 2.3 : -1.4, 4.2, d + .75, .16, { tint: 1.35 }); b.box('bronze', s > 0 ? 1.3 : -1.5, 0, d - .2, s > 0 ? 1.5 : -1.3, 3.7, d + .9, .06, { tint: 1.4 }); for (let k = 0; k < 4; k++) b.bolt(s * 1.86, .5 + k * 1, d + .75, .08); }
  b.box('plate_dark', -2.5, 3.7, d - .6, 2.5, 4.8, d + .95, .2, { tint: 1.3 }); b.box('bronze', -1.5, 3.55, d - .2, 1.5, 3.75, d + .98, .06, { tint: 1.4 });
  b.lamp(0, 4.2, d + .96, .9, .16, WARM, 3.4); b.at(); H.add(b);
};
when('wayShut', (v, e, run, fx) => { for (const s of [-1, 1]) fx.smoke(e.x + s * .8, e.y + .1, 9, DUST, 2, { vx: s * 5, w: .5, op: .5, life: .8 }); fx.burst(e.x, e.y + .1, 12, [2.4, 1.3, .5], 8, { life: .35 }); });

// Lit arrows, the same boards as in SEPSIS (throat.js): where somebody has to choose, and the way doesn't show itself. A light
// runs along them from the first to the last. They hang free and well above the deck, or they'd look like one more step.
//   .prop('arrows', x, y, { more: [[x, y, up], ..], up })   the first at x, y; the others in level metres; up: points up, else right
const WAYLIGHT = [3, 1.75, .6];
PROPS.arrows = (H, m, q) => {
  const boards = [[q.x, q.y, q.up], ...(q.more || [])], b = H.batch();
  for (const [x, y] of boards) {
    b.at(x, y, -1.7); b.plate('plate_dark', [[-1.15, -.85], [1.15, -.85], [1.3, -.7], [1.3, .7], [1.15, .85], [-1.15, .85], [-1.3, .7], [-1.3, -.7]], -.22, 0, .08, { tint: 1.5 });
    for (const [u, v] of [[-1.1, -.65], [1.1, -.65], [1.1, .65], [-1.1, .65]]) b.bolt(u, v, .02, .08);
    for (const s of [-.8, .8]) b.tube('bronze', [[s, .8, -.1], [s * 1.05, 1.9, -.5], [s * 1.1, 3, -1.4], [s * 1.1, 3.4, -4.4]], .05, 5, { tint: 1.3 });
  }
  b.at(); H.add(b);
  H.live.push((run, t) => {
    const D = H.view.draw, p = run.p;
    for (let n = 0; n < boards.length; n++) { const [x, y, up] = boards[n]; if (Math.abs(p.y - y) > 22 || Math.abs(p.x - x) > 40) continue;
      for (let j = 0; j < 2; j++) { const a = .4 + .9 * Math.max(0, Math.sin(t * 4.4 - (n + j * .5) * .8)) ** 3, c = (j - .5) * .62;
        for (let g = -1; g < 2; g += 2) up ? D.beam(x + g * .55, y + c - .22, x, y + c + .3, .13, WAYLIGHT, a, -1.6) : D.beam(x + c - .22, y + g * .55, x + c + .3, y, .13, WAYLIGHT, a, -1.6); } }
  });
};
