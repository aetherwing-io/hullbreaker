import { HUE } from './fx.js';
import { ORB, STAR, GLOW, DISC, SIGN } from './draw.js';
import { settled, filled } from '../sim/cells.js';

// How each kind of shot looks. (draw, fx, shot, time) -> pushes light.
export const SHOT_VIEWS = {
  rivet(D, fx, s) { D.streak(s.x - s.vx * .024, s.y - s.vy * .024, s.x + s.vx * .006, s.y + s.vy * .006, .03, .13, HUE.R, 1, .1); D.glow(s.x, s.y, .42, HUE.R, .35, .05); },
  slug(D, fx, s) { D.streak(s.x - s.vx * .03, s.y - s.vy * .03, s.x + s.vx * .008, s.y + s.vy * .008, .04, .17, [3.2, 1.7, .6], 1, .1); D.glow(s.x, s.y, .6, HUE.R, .35, .05); },
  purge(D, fx, s, t) { const c = HUE[s.els[0]]; D.sprite(ORB, s.x, s.y, .75 + Math.sin(t * 60) * .1, c, 1, .2); D.sprite(STAR, s.x, s.y, 1.9, c, .8, .15, t * 9); D.glow(s.x, s.y, 2.4, c, .4); },
};
// Drawn every frame whether or not anything is in flight: charge glows, barrels, tethers.
export const GUN_FRAMES = []; // (run, D, fx, t)
export function drawShots(run, D, fx, t) {
  for (const s of run.shots) {
    const V = SHOT_VIEWS[s.k];
    if (V) V(D, fx, s, t);
    else { const c = HUE[s.els?.[0]] || HUE.R; D.streak(s.x - s.vx * .03, s.y - s.vy * .03, s.x, s.y, .03, s.r, c, 1, .1); D.glow(s.x, s.y, s.r * 3, c, .4); }
  }
  for (const f of GUN_FRAMES) f(run, D, fx, t);
}
// The cells' colours as signs: as bright as print, not as bright as fire.
const INK = { R: [1.35, .78, .16], A: [.22, .95, 1.3], S: [.95, .32, 1.35], B: [1.45, .27, .07], heal: [1.15, 1.15, 1.05] };
const FULL = [1.7, 1.6, 1.25], PI2 = Math.PI * 2;
export function drawCells(run, D, t) {
  for (const c of run.pickups) {
    if (run.level.sunken?.(run, c)) continue;   // lies in another storey's acid: from up here you'd see it hang in the sea
    // A dark disc with a sign on it, so it can't be taken for a lamp, a shot or an eye.
    const h = c.heal ? INK.heal : INK[c.el] || INK.R, fade = !c.cap && c.life - c.t < 2 ? (Math.floor(c.t * 12) % 2 ? .35 : 1) : 1, z = 1 + Math.sin(t * 5) * .03;
    D.sprite(DISC, c.x, c.y, .7 * z, [.012, .017, .022], .9 * fade, .05); D.sprite(2, c.x, c.y, .84 * z, h, fade, .12, 0, .78); D.sprite(c.heal ? SIGN.heal : SIGN[c.el] || SIGN.R, c.x, c.y, .46 * z, h, fade, .16);
    D.glow(c.x, c.y, 1.35, h, .2 * fade, -.1); D.sprite(2, c.x, c.y, .85 + (t * .9 % 1) * .5, h, (1 - (t * .9 % 1)) * .4 * fade, .1, 0, .6);
    // Three sparks go round one that a shot still changes. Near him they stand still, joined up: this one, now.
    const sure = settled(run, c);
    if (c.cap && !c.heal) for (let i = 0; i < 3; i++) {
      const a = sure ? Math.PI / 2 + i * PI2 / 3 : t * 1.6 + i * PI2 / 3; D.glow(c.x + Math.cos(a) * .95, c.y + Math.sin(a) * .95, sure ? .3 : .22, h, .9 * fade, .2);
      if (sure) for (let k = 0; k < 4; k++) { const b = a + .3 + k * .37, e = b + .38; D.beam(c.x + Math.cos(b) * .95, c.y + Math.sin(b) * .95, c.x + Math.cos(e) * .95, c.y + Math.sin(e) * .95, .045, h, .85, .18, 1); }
    }
    // His gun is full: standing in it fills the ring, and then they change places. The arrow over it: down does it at once.
    if (!c.heal && run.cells.length > 1 && run.p.st !== 'down') {
      const u = filled(c), d = Math.hypot(c.x - run.p.x, c.y - run.p.y - .9);
      if (u > 0) { const n = Math.max(1, Math.round(u * 24)); for (let i = 0; i < n; i++) { const a = Math.PI / 2 - i / 24 * PI2, b = a - PI2 / 24 * 1.1; D.beam(c.x + Math.cos(a) * .78, c.y + Math.sin(a) * .78, c.x + Math.cos(b) * .78, c.y + Math.sin(b) * .78, .1, FULL, 1, .24, 1); } }
      if (d < 2.6 && !c.left) { const y = c.y + 1.2 + Math.abs(Math.sin(t * 5)) * .12, k = Math.min(1, (2.6 - d) * 2); for (const q of [-1, 1]) D.beam(c.x + q * .3, y + .24, c.x, y, .085, FULL, k, .2, 1); }
    }
    if (c.swap > .28) D.sprite(STAR, c.x, c.y, 2.2, h, (c.swap - .28) * 7, .2);
  }
}
