import { BOLTS, FOES } from '../registry.js';
export { BOLTS, FOES };
import { hypot } from '../../core/math.js';
import { mite } from './mite.js';
import { iris } from './iris.js';
import { part } from './part.js';
import { hound } from './hound.js';
import { bulwark } from './bulwark.js';
import { mast, pod } from './mast.js';
import { platelet } from './platelet.js';
import { phage } from './phage.js';
import { ywing } from './ywing.js';
import { carrier } from './carrier.js';
import { killer } from './killer.js';
import { kite } from './kite.js';
import { whitecell } from './whitecell.js';
import { casket } from './casket.js';
import { lodger } from './lodger.js';
import { shoal } from './shoal.js';
import { scrap } from './scrap.js';
import { rod } from './rod.js';
import { rider } from './rider.js';
import { washing } from './flee.js';
import { comeOut, hangBack, landed, outside } from './enter.js';

// onLost(run, f): it left without dying (too far off, fell). Take your floors and blocks along.
// An enemy kind is { hp, w, h, points, heat, touch, init?(run,f,o), step(run,f,dt), ... }.
// f.x is its centre, f.y its feet. Kinds register here by name.
Object.assign(FOES, { mite, iris, part, hound, bulwark, mast, pod, platelet, phage, ywing, carrier, killer, lodger, shoal, kite, whitecell, casket, washing, scrap, rod, rider });

export function addFoe(run, k, x, y, o = {}) {
  const K = FOES[k];
  if (!K) { console.warn('no such foe', k); return null; }
  const far = run.atDoor && outside(run, k, x, y); if (far) [x, y] = far;
  const f = {
    id: (run.uid = (run.uid || 0) + 1), k, x, y, vx: 0, vy: 0, w: K.w, h: K.h, hw: K.w / 2, hp: K.hp, points: K.points, heat: K.heat,
    dir: x > run.p.x ? -1 : 1, st: '', stT: 0, t: 0, flash: 0, token: 0, touch: K.touch ?? 1, ...o,
  };
  if (far) f.came = 'in';
  f.hp *= 1 + run.diagnosis * .12; f.max = f.hp;
  if (run.adapted && K.adapts !== false && run.rng.chance(.75)) f.resist = run.adapted;
  if (K.onDie) f.onDie = K.onDie;
  if (K.onHit) f.onHit = K.onHit;
  if (K.guard) f.guard = K.guard;
  if (K.init) K.init(run, f, o);
  run.foes.push(f);
  run.emit('foe', { f });
  return f;
}
export const to = (f, st) => { if (f.st !== st) { f.st = st; f.stT = 0; } };

export function stepFoes(run, dt) {
  const p = run.p;
  for (let n = 0; n < run.foes.length; n++) {
    const f = run.foes[n], K = FOES[f.k];
    if (f.dead) { if (f.lost && !f.deadT) K.onLost?.(run, f); f.deadT = (f.deadT || 0) + dt; continue; }
    f.t += dt; f.stT += dt; f.flash = Math.max(0, f.flash - dt);
    if (f.stun > 0) f.stun -= dt;
    if (f.lid) comeOut(run, f, dt); else if (f.grit > 0) hangBack(f, dt); else if (f.flees) f.flees(run, f, dt); else K.step(run, f, dt);   // flees: a part to play, in place of its own mind (flee.js)
    if (f.meek) landed(run, f);
    if (f.touch && !f.meek && !f.dead && !(f.stun > 0) && overlap(f, p)) run.hurt(f.touch, f.x, f.y, f.k);
    if (run.tide && !run.level.pools && f.y < run.tide.y - .5 && !f.part) { const told = run.tide.line !== undefined; if (f.lastHit || !told) run.slay(f); else f.dead = f.lost = true; if (told) run.emit('scald', { f, x: f.x, y: run.tide.y }); }   // a level with pools drowns its own. In RASH (line) one sees it dissolve, and it's only your kill if you had hit it
    // Left far below or behind: gone. The climb never waits for stragglers.
    if (!f.keep && !run.boss && (f.y < p.y - 30 || Math.abs(f.x - p.x) > 60)) f.dead = f.lost = true;
  }
  if (run.foes.some(f => f.dead && f.deadT > .1)) run.foes = run.foes.filter(f => !(f.dead && f.deadT > .1));
}
export function overlap(f, p) {
  const py = p.y + p.h * .5;
  if (f.shape) return !!f.shape(p.x, py - .4, p.x, py + .4, .3);
  return Math.abs(f.x - p.x) < f.w * .42 + p.hw * .8 && Math.abs(f.y + f.h * .5 - py) < f.h * .42 + p.h * .42;
}

// Enemy fire. kind: 'orb' (default, slow and round), 'needle' (fast), 'gas'...
export function bolt(run, k, x, y, vx, vy, o = {}) {
  const b = { k, x, y, vx, vy, px: x, py: y, r: .26, dmg: 1, life: 4, t: 0, ...o };
  run.bolts.push(b);
  return b;
}
export function stepBolts(run, dt) {
  const p = run.p;
  for (const b of run.bolts) {
    const K = BOLTS[b.k];
    b.t += dt; b.px = b.x; b.py = b.y;
    const own = K?.step && K.step(run, b, dt) === false;   // it moves itself; its time runs out all the same
    if (own) { if (b.t > b.life && !b.gone) { b.gone = true; if (K.end) K.end(run, b); } continue; }
    if (!b.still) { b.x += b.vx * dt; b.y += b.vy * dt; }
    if (!b.through) {
      const q = run.path.bendBetween(b.px, b.x);
      const w = q ? { x: b.x, y: b.y, nx: -Math.sign(b.vx), ny: 0 } : run.T.ray(b.px, b.py, b.x, b.y);
      if (w) { if (K?.wall) K.wall(run, b, w); else { b.gone = true; run.emit('fizz', { x: w.x, y: w.y, b }); } }
    }
    if (!b.gone && !b.harmless && hypot(Math.max(0, Math.abs(b.x - p.x) - p.hw * .7), Math.max(0, Math.abs(b.y - (p.y + p.h * .5)) - p.h * .36)) < b.r) {
      if (run.hurt(b.dmg, b.x - b.vx, b.y, b.k) && !b.stay) b.gone = true;
    }
    if (b.t > b.life) { b.gone = true; if (K?.end) K.end(run, b); }
  }
  if (run.bolts.some(b => b.gone)) run.bolts = run.bolts.filter(b => !b.gone);
}
