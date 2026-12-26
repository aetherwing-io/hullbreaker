import { clamp, damp, hypot } from '../../core/math.js';
import { to } from './index.js';
import { move } from '../body.js';
import { sense, turn, done, nerve, stay, predict } from '../brain.js';
import { acidAt, hiccup, plop, calm } from './gut.js';

// Lodger: a hermit crab that moved into something swallowed. Not the titan's, so the
// titan never teaches it your guns. Shoot it and it slams shut: nothing gets in, and
// every shot shoves the shell along. Off the edge, into its friends, into a wall hard
// enough to crack it. It's only soft while it lunges, and after, with its claw stuck
// in the deck. Fire cooks it out and arcs make it leap out; a dash kicks it like a ball.
// One that falls on you hurts.
const G = 42, SHUT = 1.05, CRACK = 8.5, FAST = 4.5;
// The can is the plain one. The tub is iron: a shot only shoves it half as far. The lamp
// has a second leap in it, and burns bright until that's gone.
export const SHELLS = ['can', 'tub', 'lamp'];

export const lodger = {
  hp: 9, w: 1.7, h: 1.5, points: 140, heat: .05, touch: 1, adapts: false,
  init(run, f, o) {
    f.hw = .68; f.skin = o.skin || run.rng.pick(SHELLS); f.cool = run.rng.range(.1, .4); f.roll = 0; f.quiet = 0; f.on = null; f.heat2 = 0; f.hicT = run.level.hicAt; f.jolt = false;
    f.guard = (r, q, at, els, dmg = 3) => knock(r, q, at, els || 'R', dmg);
    to(f, o.st || 'drop'); if (o.shy) { f.shy = true; f.dir = 1; f.guard = null; f.ghost = true; f.touch = 0; to(f, 'shy'); if (run.flags.lost?.tenant) f.dead = f.lost = true; }
  },
  onDie(run, f) { done(f); run.emit('lodgerDie', { x: f.x, y: f.y + .5, f, skin: f.skin, bare: f.bare }); },
  step(run, f, dt) {
    const T = run.T, p = run.p, s = sense(run, f), n = nerve(run), up = hiccup(run, f);
    if (f.shy) { gawk(run, f, dt); return; }
    f.cool -= dt; f.heat2 = Math.max(0, f.heat2 - dt * .8);
    f.touch = f.st === 'lunge' || f.st === 'drop' && f.vy < -7 || (f.st === 'walk' || f.st === 'rear') && !f.bare ? 1 : f.st === 'shut' && Math.abs(f.vx) > FAST && Math.sign(p.x - f.x) === Math.sign(f.vx) && run.time - (f.mine || -9) > .35 ? 1 : 0;
    if (up) { f.vy = up; f.vx += run.rng.range(-2.5, 2.5); f.on = null; f.y += .02; if (!f.bare && f.st !== 'shut') shut(run, f); }
    const acid = acidAt(run, f.x);
    if (f.y < acid) { sink(run, f, acid, dt); return; }
    if (f.y < run.kill - 6) { f.dead = f.lost = true; return; }
    if (f.stun > 0) { f.vx = damp(f.vx, 0, 6, dt); drop(T, f, dt); return; }
    if (!f.bare && f.st !== 'lunge' && p.st === 'dash' && Math.abs(p.x - f.x) < 1.25 && Math.abs(p.y - f.y) < 1.25) { shut(run, f); f.vx = p.dx * 15; f.vy = 3; f.on = null; f.mine = run.time; run.emit('kickShell', { x: f.x, y: f.y + .5, f }); }

    switch (f.st) {
      case 'drop': drop(T, f, dt); if (f.on) { f.vx = 0; run.emit('clank', { x: f.x, y: f.y, f, v: .5 }); to(f, 'walk'); } return;

      case 'walk': {
        const near = s.sees && s.d < 14 && s.above > -7.5 && s.above < 4.4, v = near ? 3.4 + n * 1.6 : 1.3;
        if (near && Math.abs(s.dx) > .8) f.dir = Math.sign(s.dx);
        if (!room(T, f, f.dir, .75)) { if (near) { f.vx = damp(f.vx, 0, 14, dt); } else { f.dir = -f.dir; f.vx = 0; } } else f.vx = damp(f.vx, f.dir * v, 7, dt);
        stay(T, f, dt); if (!f.on) { to(f, 'drop'); return; }
        if (near && f.cool < 0 && reach(s) && !calm(run) && turn(run, f)) { rear(run, f); }
        return;
      }
      // The tell: up on its back legs, claw open, eyes lit.
      case 'rear': f.vx = damp(f.vx, -f.dir * .8, 8, dt); stay(T, f, dt);
        if (f.beneath) knocks(run, f, dt);
        if (f.stT > (f.again ? .36 : .46 - n * .1) + (f.beneath ? .5 : 0)) { const R = f.beneath, t = clamp((R ? hypot(R.x - f.x, R.y - f.y) : s.d) / 14, .32, .62), q = R ? { x: R.x, y: R.y + .8 } : predict(run, t), d = q.x - f.x; f.dir = Math.sign(d) || f.dir; f.vx = clamp(d / t, -15, 15); f.vy = clamp((q.y - f.y) / t + G * t / 2, 3, 18); f.on = null; f.y += .02; to(f, 'lunge'); run.emit('lunge', { x: f.x, y: f.y, f }); }
        return;
      case 'lunge': drop(T, f, dt); if (f.on || f.stT > 1.6) { f.vx = 0; const more = f.skin === 'lamp' && !f.again && f.on && s.sees && reach(s) && !calm(run); f.again = more; if (more) { f.dir = Math.sign(s.dx) || f.dir; rear(run, f); } else { done(f); to(f, 'stuck'); } run.emit('clank', { x: f.x + f.dir * .6, y: f.y, f, v: .8 }); } return;
      case 'stuck': f.vx = 0; stay(T, f, dt); if (!f.on) { to(f, 'drop'); return; } if (f.stT > 1.05 - n * .3) { f.cool = .9 - n * .4; to(f, 'walk'); } return;

      case 'shut': {
        f.quiet += dt; const was = f.vx, air = !f.on;
        if (!air) f.vx -= Math.sign(f.vx) * Math.min(Math.abs(f.vx), (f.skin === 'tub' ? 11 : 4.2) * dt);
        drop(T, f, dt); f.roll -= f.vx * dt / .75;
        if (f.wall) {
          if (Math.abs(was) > CRACK) { crack(run, f, was); return; }
          if (Math.abs(was) > 1) run.emit('clank', { x: f.x + f.hw * f.wall, y: f.y + .5, f, v: Math.min(1, Math.abs(was) / 8) }); f.vx = -was * .5;
        } else if (air && f.on && Math.abs(was) + 1 > 0 && f.fell > 5) { run.emit('clank', { x: f.x, y: f.y, f, v: Math.min(1, f.fell / 14) }); if (f.fell > 7) { f.vy = f.fell * .28; f.on = null; f.y += .02; } }
        f.fell = f.on ? 0 : Math.max(0, -f.vy);
        if (Math.abs(f.vx) > FAST) for (const q of run.foes) if (q !== f && !q.dead && !q.part && !q.ghost && q !== f.last && Math.abs(q.x - f.x) < .6 + q.w * .45 && q.y < f.y + 1.1 && q.y + q.h > f.y) {
          f.last = q; if (q.k === 'lodger' && !q.bare) { shut(run, q); q.vx = f.vx * .9; q.vy = 2.5; q.on = null; q.mine = f.mine; f.vx *= .25; } else { run.strike(q, 24, 'R', { x: f.x, y: f.y + .5, vx: f.vx, vy: 4, blast: true }); f.vx *= .6; }
          run.emit('clank', { x: q.x, y: q.y + .5, f, v: 1 });
        }
        if (f.quiet > SHUT - n * .35 && Math.abs(f.vx) < .4 && f.on) { f.last = null; f.cool = .35; to(f, 'peek'); }
        return;
      }
      // Out it comes, and it hasn't forgotten who that was.
      case 'peek': f.vx = 0; stay(T, f, dt); f.dir = Math.sign(s.dx) || f.dir; if (f.stT > .3) { if (s.sees && reach(s) && !calm(run) && turn(run, f)) { rear(run, f); } else to(f, 'walk'); } return;
      // Fire under a pot. Out it comes, hopping.
      case 'cooked': if (f.on) { f.vy = 5; f.vx = f.dir * -1.5; f.on = null; f.y += .02; } drop(T, f, dt); if (f.stT > 1.5) to(f, 'walk'); return;

      // No shell. It wants only one thing, and that's to be somewhere else.
      case 'bare': {
        f.dir = Math.sign(f.x - p.x) || f.dir; if (!room(T, f, f.dir, .5)) f.dir = f.stT % 1.2 < .6 ? f.dir : -f.dir;
        f.vx = damp(f.vx, f.dir * 5.4, 6, dt); stay(T, f, dt); if (!f.on) drop(T, f, dt); return;
      }
    }
  },
};
// Up on its back legs. If you're standing on a roof over its head it comes through that, and it knocks
// first: twice, from below, and each time the roof bulges higher under your feet. It hears where you
// walk, until the second knock. After that it has made up its mind, and one step is enough.
function rear(run, f) {
  const p = run.p, o = p.on; to(f, 'rear'); run.emit('rear', { x: f.x, y: f.y + 1, f });
  f.beneath = o && o !== f.on && p.y > f.y + 1.2 && run.T.floors[o.id] === o ? { o, x: p.x, y: p.y, n: 0, u: 0 } : null;
}
function knocks(run, f, dt) {
  const R = f.beneath, p = run.p, at = clamp((f.stT - .1) / .8, 0, 1);
  if (R.n < 2 && p.on === R.o) { R.x = clamp(damp(R.x, p.x, 14, dt), R.o.x0 + R.o.px + .5, R.o.x1 + R.o.px - .5); R.y = run.T.height(R.o, R.x); }
  if (R.n < 2 && f.stT > .14 + R.n * .3) { R.n++; run.emit('clank', { x: R.x, y: R.y, f, v: .35 + R.n * .2 }); run.shake(R.x, R.y, .05 + R.n * .05); }
  R.u = at;
}
// Near enough for a leap: across, up a step, or down on your head.
const reach = s => Math.abs(s.dx) < 9 && s.above > -7 && s.above < 4;
const soft = f => f.bare || ['lunge', 'stuck', 'cooked', 'drop'].includes(f.st);
function shut(run, f) { if (f.st === 'shut') return; done(f); f.again = false; f.quiet = 0; f.last = null; f.fell = 0; to(f, 'shut'); run.emit('shut', { x: f.x, y: f.y + .5, f }); }
function knock(run, f, at, els, dmg) {
  if (soft(f)) return false;
  const pop = (els.includes('B') ? .16 : 0) + (els.includes('A') ? .12 : 0); if (pop && f.stT > .15) { f.heat2 += dmg * pop / els.length; if (f.heat2 > 1) { f.heat2 = 0; done(f); to(f, 'cooked'); run.emit('cooked', { x: f.x, y: f.y + .6, f, els }); return true; } }
  shut(run, f); f.quiet = 0; f.mine = run.time; f.last = null;
  const vx = at.vx || 0, vy = at.vy || 0, v = hypot(vx, vy) || 1, k = Math.min(3.4, .5 + dmg * .36) * (at.blast ? 2.2 : 1) * (f.skin === 'tub' ? .45 : 1);
  f.vx = clamp(f.vx + vx / v * k, -17, 17); if (at.blast || vy > v * .5) { f.vy = Math.max(f.vy, at.blast ? 6 : 3); f.on = null; f.y += .01; }
  run.emit('shove', { x: at.x, y: at.y, vx, vy, f }); return true;
}
function crack(run, f, v) { f.bare = true; f.guard = null; f.hp = Math.min(f.hp, 3); f.vx = -v * .25; f.vy = 5; f.on = null; f.w = .7; f.h = .6; f.hw = .3; run.emit('crackShell', { x: f.x, y: f.y + .5, f, vx: v, skin: f.skin }); run.shake(f.x, f.y, .2); to(f, 'bare'); }
// The one on the bank, before the Tenant. It's only looking at the ferry. Then the ferry
// looks back. Nothing hurts it and it hurts nobody. Not on a second try: once is a joke.
function gawk(run, f, dt) {
  const b = run.boss?.k === 'tenant' ? run.boss : null, p = run.p, up = hiccup(run, f), d = hypot(p.x - f.x, p.y - f.y); f.touch = 0;
  if (up) { f.vy = up * .7; f.on = null; f.y += .02; }
  if (f.st === 'flee') {
    f.vx = damp(f.vx, -10, 5, dt); if (f.on && Math.abs(f.vx) > 3) { f.vy = 4.5; f.on = null; f.y += .02; } drop(run.T, f, dt);
    if (f.stT > 2 || f.y < acidAt(run, f.x)) f.dead = f.lost = true; return;
  }
  f.vx = 0; drop(run.T, f, dt);
  if (b && (b.phase !== 'wake' || b.rim > -3.5)) { f.dir = -1; to(f, 'flee'); run.emit('flee', { x: f.x, y: f.y + 1, f }); return; }
  // Too close, or shot at: into the barrel, and there it sits and shakes till you've gone.
  const scare = d < 3.4 || sense(run, f).shot || run.shots.some(q => Math.abs(q.x - f.x) < 1.6 && Math.abs(q.y - f.y - .7) < 1.4);
  if (f.st === 'cower') {
    if (scare) f.calm = 0; f.calm = (f.calm || 0) + dt; f.roll = Math.sin(f.t * 47) * .05 + Math.sin(f.t * 31) * .04;
    if (f.calm > 1.1 || b && !f.look) { f.roll = 0; to(f, 'shy'); } else return;
  } else if (scare && !b) { f.calm = 0; to(f, 'cower'); run.emit('shut', { x: f.x, y: f.y + .5, f }); return; }
  if (b && !f.look) { f.look = true; f.dir = 1; f.vy = 7; f.on = null; f.y += .02; run.emit('gasp', { x: f.x, y: f.y + 1, f }); }
  // Otherwise it can't stop looking at the ferry, or over its shoulder, and it can't keep its feet still.
  if (!b) { const u = f.t % 5.2, me = u > 3.6 && u < 4.7; f.dir = me ? -1 : 1; f.vx = u > 1.2 && u < 1.6 ? 1.3 : u > 2.6 && u < 3 ? -1.3 : 0; if (f.vx) stay(run.T, f, dt); }
}
// It floats, for as long as it takes something to notice.
function sink(run, f, acid, dt) {
  if (!f.wet) { f.wet = run.time; f.fly = true; done(f); f.vx *= .4; f.vy = 0; plop(run, f.x); if (!f.bare) to(f, 'shut'); }
  const t = run.time - f.wet; f.touch = 0; f.on = null; f.vx = damp(f.vx, 0, 1.5, dt); f.x += f.vx * dt; f.roll -= f.vx * dt; f.y = acid - .35 - Math.max(0, t - 1.4) * 1.1 + Math.sin(t * 6) * .08 * Math.max(0, 1 - t);
  if (t > 2.2) run.slay(f);
}
function drop(T, f, dt) { f.vy = Math.max(f.vy - G * dt, -24); move(T, f, dt); if (f.on) f.vy = 0; }
const room = (T, f, dir, d) => { if (T.solid(f.x + dir * (f.hw + d * .4), f.y + .5)) return false; const g = T.ground(f.x + dir * d, f.y + .5, 0); return !!g && f.y - g.y < .7; };
