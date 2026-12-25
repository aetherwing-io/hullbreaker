import { clamp } from '../../core/math.js';
import { FOES } from '../registry.js';
import { shake } from './cold.js';

// Casket: somebody you know, in a block of ice. You see it long before you're near it,
// and it sees you. Shots crack the ice, fire goes through it three times as fast, and
// every shiver cracks it too. Shoot it out yourself and it comes loose dazed and half
// dead; leave it, and the titan lets it out behind you, in good health and a bad mood.
//   ['casket', x, y, { holds: 'hound', shivers: 2, o: {...options for what's inside} }]
// The ice is solid: you can stand on it. f.inner is who's in there, not in run.foes yet.
const ICE = 48, LONG = { hound: 2.1, whitecell: 1.2 };   // some are longer than they are wide
export const casket = {
  hp: ICE, w: 2, h: 2, points: 40, heat: .02, touch: 0, adapts: false,
  init(run, f, o) {
    f.holds = FOES[o.holds] ? o.holds : 'hound'; f.jolt = false; f.shivers = o.shivers || 2; f.seenN = null; f.vy = 0; f.on = null; f.melt = 0;
    const q = run.addFoe(f.holds, f.x, f.y, { ...(o.o || {}) }); run.foes.splice(run.foes.indexOf(q), 1);
    q.dir = f.dir; q.st = q.st || 'drop'; f.inner = q; f.w = Math.max(1.7, q.w + (LONG[f.holds] || .9)); f.h = Math.max(1.7, q.h + .7); f.hw = f.w / 2;
    f.block = run.T.addDriven('block', { x0: f.x - f.hw + .15, y0: f.y, x1: f.x + f.hw - .15, y1: f.y + f.h - .08, slick: true, casket: true, hp: ICE }); f.was = ICE;
    f.st = 'ice'; f.shy = true;   // nothing opens this for you
  },
  onHit(run, f, hurt) { if ((f.lastHit?.els || '').includes('B')) { f.hp -= hurt * 2; f.melt = 1; } f.byHand = true; run.emit('casketChip', { x: f.lastHit.x, y: f.lastHit.y, f }); },
  onDie(run, f) { open(run, f); },
  onLost(run, f) { f.block.live = false; },
  step(run, f, dt) {
    const T = run.T, q = f.inner, S = shake(run); f.melt = Math.max(0, f.melt - dt * 2);
    // From close up every shot meets the ice before it meets what's drawn in it. That counts as well.
    const B = f.block, bit = f.was - B.hp; if (bit > .01) { const p = run.p, e = Math.sign(p.x - f.x) || 1; B.live = true; run.strike(f, bit, run.gun.key, { x: f.x + e * f.hw, y: clamp(p.y + 1.1, f.y + .2, f.y + f.h - .2), vx: -e * 8, vy: 0 }); if (f.dead) return; }
    B.hp = f.was = Math.max(1, f.hp);
    // Boots first, or shoulder first: a slide or a dash goes right through. Running only gets you a cold nose.
    { const p = run.p; if (p.wallO === B && p.st !== 'cling' && (p.hot > 0 || p.slide > 0)) { const s = Math.sign(f.x - p.x) || 1; f.byHand = true; f.hp = 0; p.vx = s * 10.2; p.grace = Math.max(p.grace, .5); run.shake(f.x, f.y, .35); return run.slay(f, 'R'); } }
    // It stands on whatever it was put on, and goes where that goes. Take it away and it falls, and that's half the job done.
    if (f.on && f.on.live) { f.x += f.on.dx || 0; f.y = T.height && f.on.y0 !== undefined && !f.on.slab ? topOf(T, f.on, f.x) : f.y; f.vy = 0; }
    else {
      f.on = null; const was = f.y; f.vy = Math.max(f.vy - 46 * dt, -26); f.y += f.vy * dt; f.block.live = false; const g = T.ground(f.x, was + .1, .1); f.block.live = true;
      if (g && f.y <= g.y) { f.y = g.y; f.on = g.o; if (f.vy < -9) { f.hp -= ICE * .5; run.emit('casketThud', { x: f.x, y: f.y, f }); run.shake(f.x, f.y, .3); if (f.hp <= 0) return run.slay(f, 'R'); } f.vy = 0; }
      if (f.y < run.kill - 8) { f.dead = f.lost = true; f.block.live = false; return; }
    }
    T.place(f.block, f.x - f.hw + .15, f.y, f.x + f.hw - .15, f.y + f.h - .08);
    // Each shiver takes its share, as long as he's near enough to have seen it.
    if (S.k > .6 && f.shook !== true) { f.shook = true; if (Math.abs(run.p.x - f.x) < 16 && Math.abs(run.p.y - f.y) < 9) { f.byHand = false; f.hp -= f.max / f.shivers + .01; run.emit('casketCrack', { x: f.x, y: f.y + f.h / 2, f }); if (f.hp <= 0) return run.slay(f, 'R'); } } else if (S.k < .1) f.shook = false;
    q.x = f.x; q.y = f.y + .25; q.dir = Math.sign(run.p.x - f.x) || 1; q.t += dt;
  },
};
const topOf = (T, o, x) => (T.blocks[o.id] === o ? o.y1 + o.py : T.height(o, clamp(x, o.x0 + o.px, o.x1 + o.px)));
function open(run, f) {
  const q = f.inner; f.block.live = false; if (!q || q.out) return; q.out = true;
  q.x = f.x; q.y = f.y + .1; q.on = null; q.vx = 0; q.vy = f.byHand ? 3 : 7; q.stT = 0;
  if (f.byHand) { q.hp = Math.max(1, q.hp * .55); q.stun = 1.3; } else q.stun = .25;
  q.whirl ??= 9;   // a stunned Y-wing tumbles, and it has never been hit before
  run.foes.push(q); run.emit('casketOpen', { x: f.x, y: f.y + f.h / 2, w: f.w, h: f.h, f: q, by: f.byHand ? 'hand' : 'shiver' });
}
