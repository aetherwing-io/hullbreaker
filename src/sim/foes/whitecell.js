import { clamp, damp, hypot } from '../../core/math.js';
import { to } from './index.js';
import { shake } from './cold.js';
import { sense, travel, stay, predict, jumpTo, know, nerve, done, turn, nav } from '../brain.js';
import { move } from '../body.js';

// White cell: the only thing in here with no armour, no legs and no edges, and in snow
// it doesn't need them. It lies in the drift you're about to walk through. What you can
// see is its breath: a small cloud, every two seconds, all the time. When it stops
// breathing it has seen you. Half a second later it comes, in a long low arc, for where
// you'll be. Shoot the cloud and you've found it first: it's helpless for a moment
// out in the open. So it is when the titan shivers and the snow slides off it. Miss, and it flows off to the next drift and starts breathing again.
//   states: lie (breathing), hush (not breathing), leap, bare (spread out on the deck, winded), flow (to a new drift), dig
const ICY = know({ jump: 5, speed: 13, run: 7.4, g: 46, w: .7, h: .9 });
export const BREATHS = 2, HUSH = .6;
export const whitecell = {
  hp: 30, w: 2, h: .95, points: 230, heat: .1, touch: 0, adapts: false,
  init(run, f, o) { f.hw = ICY.w; f.breath = run.rng.range(0, BREATHS); f.on = null; f.hidden = false; f.tries = 0; f.jolt = false; to(f, o.st || 'drop'); f.first = true; },
  onDie(run, f) { done(f); },
  onHit(run, f) {
    if (f.st !== 'lie' && f.st !== 'hush') return;
    f.hidden = false; f.vx = 0; done(f); f.long = 1.1; to(f, 'bare'); run.emit('whiteFound', { x: f.x, y: f.y + .5, f });
  },
  step(run, f, dt) {
    const T = run.T, p = run.p, s = sense(run, f), n = nerve(run);
    f.touch = f.st === 'leap' ? 1 : 0; f.shy = f.st === 'lie';
    if (f.y < run.kill - 8) { f.dead = f.lost = true; return; }
    if (f.stun > 0) { if (f.st === 'lie' || f.st === 'hush') { f.hidden = false; done(f); f.long = .8; to(f, 'bare'); } f.vx = damp(f.vx, 0, 10, dt); fall(T, f, dt); return; }
    switch (f.st) {
      case 'drop': fall(T, f, dt); if (f.on) { f.vx = 0; if (f.first) { f.first = false; f.hidden = true; to(f, 'lie'); } else { f.long = .8; to(f, 'bare'); } } return;
      case 'lie': {
        f.hidden = true; f.vx = 0; stay(T, f, dt); if (!f.on) { f.hidden = false; to(f, 'drop'); return; }
        const was = f.breath; f.breath = (f.breath + dt) % BREATHS; if (f.breath < was) run.emit('whiteBreath', { x: f.x + (f.dir || 1) * .7, y: f.y + .45, f });
        f.dir = Math.sign(s.dx) || 1;
        // The titan shivers, the snow slides off, and there it is.
        if (shake(run).k > .7 && f.stT > .5) { f.hidden = false; f.long = 1.2; to(f, 'bare'); run.emit('whiteFound', { x: f.x, y: f.y + .5, f }); return; }
        if (f.stT > .7 && s.sees && !s.safe && p.st !== 'down' && Math.abs(s.dx) < 6.4 + n && s.above > -2.8 && s.above < 3.4 && turn(run, f)) { to(f, 'hush'); run.emit('whiteHush', { x: f.x, y: f.y + .4, f, T: HUSH - n * .12 }); }
        return;
      }
      case 'hush':
        f.vx = 0; stay(T, f, dt); f.dir = Math.sign(s.dx) || f.dir;
        if (f.stT > HUSH - n * .12) {
          const q = p.on ? predict(run, .34) : run.landing(.7), x = f.x + clamp(q.x - f.x, -7.5, 7.5), v = jumpTo(f, x, Math.max(q.y, p.y - 1) + .5, ICY.g, { speed: 16, jump: 4.5, lift: .5 }) || { vx: f.dir * 13, vy: 11 };
          f.hidden = false; f.vx = v.vx; f.vy = v.vy; f.dir = Math.sign(v.vx) || f.dir; f.on = null; f.y += .05; f.tries++; to(f, 'leap'); run.emit('whiteLeap', { x: f.x, y: f.y + .5, f });
        }
        return;
      case 'leap': {
        f.vy = Math.max(f.vy - ICY.g * dt, -28); const vx = f.vx; move(T, f, dt);
        if (f.on || f.wall) { if (f.wall) f.vx = -vx * .2; done(f); f.long = 1.35 - n * .25; to(f, 'bare'); run.emit('whiteSplat', { x: f.x, y: f.y, f }); }
        return;
      }
      // Winded. It has no bones to get up with.
      case 'bare': f.vx = damp(f.vx, 0, 5, dt); fall(T, f, dt); if (f.on && f.stT > (f.long || 1)) { f.goal = drift(run, f, s); to(f, 'flow'); } return;
      case 'flow': {
        const r = travel(run, f, f.goal, dt, { ab: ICY, speed: ICY.run + n * 1.5, prep: .1, accel: 30, stop: .5 }); if (Math.abs(f.vx) > .5) f.dir = Math.sign(f.vx);
        if (f.on && (r === 'there' || f.stT > 2.6)) to(f, 'dig'); return;
      }
      case 'dig': f.vx = damp(f.vx, 0, 14, dt); stay(T, f, dt); if (!f.on) { to(f, 'drop'); return; } if (f.stT > .55) { f.breath = .3; f.hidden = true; to(f, 'lie'); } return;
    }
  },
};
function fall(T, f, dt) { f.vy = Math.max(f.vy - ICY.g * dt, -28); move(T, f, dt); if (f.on) f.vy = 0; }
// Snow to disappear into: not under his feet, not far, and for choice on his way.
const SNOWY = new Set(['snow', 'arm', 'ice']);
function drift(run, f, s) {
  const p = run.p, G = nav(run, ICY), any = !G.S.some(q => SNOWY.has(q.o.look)); let best = null, bs = -Infinity;
  for (const q of G.S) {
    if (q.o.bar || !any && !SNOWY.has(q.o.look) || q.x1 - q.x0 < 2.4 || q.x1 < f.x - 14 || q.x0 > f.x + 14 || Math.abs(q.lo - f.y) > 6) continue;
    for (const d of [-8, -5, 5, 8]) { const x = clamp(p.x + d, q.x0 + 1, q.x1 - 1), e = Math.abs(x - p.x); if (e < 3.4) continue; const v = -Math.abs(e - 6.5) - Math.abs(x - f.x) * .5 - Math.abs(q.lo - f.y) * 1.2 - Math.abs(q.lo - p.y) * .8; if (v > bs) { bs = v; best = { x, y: q.lo, on: q.o }; } }
  }
  return best || { x: f.x - (Math.sign(s.dx) || 1) * 5, y: f.y };
}
