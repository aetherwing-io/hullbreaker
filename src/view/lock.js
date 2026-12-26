import { BLOCKS } from './hull.js';
import { when } from './events.js';
import { SIGN, DISC } from './draw.js';
import { INK, GUN_FRAMES } from './shots.js';
import { HUE } from './fx.js';

// The gate with a cell for its lock (sim/lock.js). Two bars and a frame, all of it behind the
// line he walks, so nothing ever stands in front of the cell. Over the cell a plate with the
// sign it's waiting for: when the two are the same, up it goes.
BLOCKS.gate = (H, m, b) => {
  const x = (b.x0 + b.x1) / 2, h = b.y1 - b.y0; m.at(x, b.y0, 0);
  // Pale steel, or it's lost among the ladders: two thick posts, close rungs, and a striped foot.
  const pale = { hue: [3.1, 3, 2.75] };
  for (const s of [-.4, .4]) for (const z of [-2.7, -1.5, -.3]) m.box('plate_dark', s - .13, 0, z - .13, s + .13, h, z + .13, .04, pale);
  for (let y = 4.1; y < h; y += 1.15) m.box('plate_dark', -.52, y, -2.8, .52, y + .24, -.14, .04, pale);
  m.box('plate_dark', -.6, -.02, -2.9, .6, .3, -.1, .05, pale); m.box('plate_dark', -.6, 3.72, -2.9, .6, 4.02, -.1, .05, pale);
  for (const y of [.03, 3.77]) for (let i = 0; i < 4; i++) { const a = -.56 + i * .3; m.poly('glow', [[a, y, -.08], [a + .14, y, -.08], [a + .24, y + .2, -.08], [a + .1, y + .2, -.08]], { hue: [.95, .5, .08] }); }
  // The lock: a heavy eight-sided box round the cell, and the plate over it.
  const o = (r, k) => [[-r, -r * k], [-r * k, -r], [r * k, -r], [r, -r * k], [r, r * k], [r * k, r], [-r * k, r], [-r, r * k]];
  m.at(x, b.y0 + 1.45, 0); m.plate('plate_dark', o(1.2, .45), -.95, -.42, .16, pale); m.plate('plate_dark', o(.9, .42), -.5, -.34, .05, { tint: .6 });
  for (const [bx, by] of [[-.92, .38], [.92, .38], [-.92, -.38], [.92, -.38]]) m.bolt(bx, by, -.42, .09);
  m.at(x, b.y0 + 3.15, 0); m.plate('plate_dark', [[-.62, -.5], [.62, -.5], [.72, -.36], [.72, .4], [.6, .52], [-.6, .52], [-.72, .4], [-.72, -.36]], -.9, -.42, .1, pale);
  m.at();
};
GUN_FRAMES.push((run, D, fx, t) => {
  for (const q of run.locks) {
    if (q.open >= 9 || Math.abs(q.x - run.p.x) > 30) continue;
    const y = q.y + 1.7 + q.b.py, h = INK[q.want], same = q.open > 0, k = same ? 1 : .62 + .2 * Math.sin(t * 3);
    D.sprite(DISC, q.x, y, .5, [.012, .017, .022], .9, -.36); D.sprite(SIGN[q.want], q.x, y, .44, h, k, -.3); D.glow(q.x, y, same ? 2.2 : 1, h, same ? .5 : .14, -.34);
    // The two belong together: a thin line of its colour from one to the other.
    for (const s of [-.62, .62]) D.beam(q.x + s, q.y + .86 + q.b.py, q.x + s * .8, y - .5, .035, h, same ? 1 : .35, -.32, 1);
  }
});
when('cycle', (v, e, run, fx, cam) => { if (!e.lock) return; const c = HUE[e.el]; fx.ring(fx.at(e.x, e.y, .3), .5, 2.4, c, .26); fx.burst(e.x, e.y, 10, c, 9, { life: .3 }); fx.burst(e.x, e.y, 6, [2.2, 1.9, 1.4], 8, { life: .25, w: .05 }); cam.shake(.12); });
when('lockOpen', (v, e, run, fx, cam) => { const c = HUE[e.el]; for (const y of [0, 1.7]) { fx.flash(fx.at(e.x, e.y + y, .5), 3.4, c, .12); fx.ring(fx.at(e.x, e.y + y, .3), .4, 3.6, c, .4); } fx.smoke(e.x, e.y - 1.3, 14, [.3, .27, .23], 4, { w: .6, op: .5, life: .8 }); cam.shake(.3); });
when('lockUp', (v, e, run, fx, cam) => { cam.shake(.35); });
