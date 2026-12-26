import { clamp } from '../../core/math.js';
import { to } from './index.js';
import { move } from '../body.js';
import { askToken, giveToken } from '../director.js';

// Scrap: the end of an arm that's been cut off and hasn't noticed. It goes on about its business,
// which is looking for the rest of itself. Shot in two, it's two, and each is sure it's the front.
// Three sizes; the smallest dies. A slide or a pair of heels sends it off the edge in one piece,
// for three times the points. Fire closes the wound: a burnt one doesn't come apart.
// Whoever hasn't fired a shot for PEACE seconds isn't bitten. It comes up, stops, sniffs at his boots
// (f.sniff, counting down) and goes its way: it has met him. Until somebody shoots it.
const SIZE = [1, .72, .52], MOST = 6, G = 46, COIL = .45, REACH = 3.4, PEACE = 2, SNIFF = 1.3;

export const scrap = {
  hp: 9, w: 1.4, h: .8, points: 70, heat: .03, touch: 0, adapts: false,
  init(run, f, o) { f.gen = o.gen || 0; const z = f.size = SIZE[f.gen]; f.w *= z; f.h *= z; f.hw = f.w / 2; f.hp = f.max = f.hp * z; f.points = Math.round(70 * z); f.speed = 2.2 + f.gen * .7; f.rest = run.rng.range(.6, 1.4); f.on = null; to(f, 'walk'); },
  onHit(run, f, n, at) { f.met = false; f.sniff = 0; f.sore = run.time; if (at.k === 'heel') { f.kicked = run.time; giveToken(f); f.vx = (Math.sign(f.vx) || 1) * 17; f.vy = 10; f.touch = 0; to(f, 'thrown'); run.emit('scrapKick', { x: f.x, y: f.y, f }); } },
  onDie(run, f) {
    giveToken(f); const burnt = (f.lastHit?.els || '').includes('B'), many = run.foes.filter(q => q.k === 'scrap' && !q.dead).length;
    if (burnt || f.gen >= SIZE.length - 1 || many + 2 > MOST) { run.emit('scrapDie', { x: f.x, y: f.y, f, burnt }); return; }
    for (const s of [-1, 1]) run.addFoe('scrap', f.x + s * .3, f.y + .1, { gen: f.gen + 1, dir: s, vx: s * 5, vy: 8 });
    run.emit('scrapTwo', { x: f.x, y: f.y, f });
  },
  step(run, f, dt) {
    const p = run.p, T = run.T; if (run.gun.firing) run.loud = run.time; const calm = run.time - Math.max(run.loud ?? -9, f.sore ?? -9) > PEACE; f.touch = f.st === 'leap' && f.stT > .05 ? 1 : 0; f.rest -= dt;
    if (f.y < run.kill - 8) { if (f.kicked) { run.score += f.points * 3; run.emit('scrapOff', { x: f.x, y: f.y, f }); } f.dead = f.lost = true; return; }
    f.vy = Math.max(f.vy - G * dt, -26); if (f.on) f.vy = Math.min(f.vy, 0);
    if (f.st === 'walk' && f.sniff > 0) { f.sniff -= dt; f.vx = 0; f.dir = Math.sign(p.x - f.x) || f.dir; if (f.sniff <= 0) { f.met = true; f.dir = -f.dir; } if (!calm) f.sniff = 0; }
    else if (f.st === 'walk' && f.on && !(f.stun > 0)) {
      // Along, and round again at the edge. It never falls off by itself; it's careful.
      const o = f.on, ahead = f.x + f.dir * (f.hw + .25); if (!T.ground(ahead, f.y + .5, .1) || T.ground(ahead, f.y + .5, .1).y < f.y - 1.2 || f.wall === f.dir) f.dir = -f.dir;
      // It walks like a caterpillar: a hump, a stop, a hump.
      f.hump = (f.hump || 0) + dt * (1.5 + f.gen * .4); f.vx = f.dir * f.speed * (.35 + 1.3 * Math.max(0, Math.sin(f.hump * 6.283)));
      const dx = p.x - f.x; if (calm) { if (!f.met && Math.abs(dx) < REACH && Math.abs(p.y - f.y) < 1.2) { f.dir = Math.sign(dx) || 1; if (Math.abs(dx) < 1.25) { f.sniff = SNIFF; run.emit('scrapSniff', { x: f.x, y: f.y, f }); } } }
      else if (f.rest < 0 && Math.abs(dx) < REACH && Math.abs(p.y - f.y) < 2.2 && p.st !== 'recover' && !run.path.bendBetween(f.x, p.x) && askToken(run, f)) { f.dir = Math.sign(dx) || 1; f.vx = 0; to(f, 'coil'); run.emit('scrapCoil', { x: f.x, y: f.y, f }); }
    } else if (f.st === 'coil') { f.vx = 0; if (f.stun > 0) { giveToken(f); to(f, 'walk'); } else if (f.stT > COIL) { const L = run.landing(.35); f.vx = clamp((L.x - f.x) / .42, -9, 9); f.vy = 10; f.on = null; f.dir = Math.sign(f.vx) || f.dir; to(f, 'leap'); run.emit('scrapLeap', { x: f.x, y: f.y, f }); } }
    else if (f.on && f.st !== 'walk' && f.stT > .1) { f.vx *= Math.exp(-7 * dt); if (f.stT > .5 && Math.abs(f.vx) < 1 && !(f.stun > 0)) { giveToken(f); f.rest = run.rng.range(1.2, 2); f.kicked = 0; to(f, 'walk'); } }
    move(T, f, dt);
  },
};
