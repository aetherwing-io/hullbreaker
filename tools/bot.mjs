// A player made of code. It knows the ledges, tries out moves in its head
// (short rollouts of RIG's real physics), takes the best one, and shoots what
// it can see. Not a genius and not meant to be: skill 0..1 sets reaction and
// planning quality.
//   node tools/bot.mjs itch --seeds 6 --skill .7 --time 400 [--human expert|average|novice|clumsy] [--wander [tells]] [--god] [--at x,y] [--v] [--goal x,y] [--falls]
import { Run, DT } from '../src/sim/run.js';
import { stepPlayer, TUNE } from '../src/sim/player.js';
import { LEVELS } from '../src/levels/index.js';
import { BOSSES } from '../src/sim/bosses/index.js';
import { warm } from '../src/sim/brain.js';
import { offset } from '../src/sim/terrain.js';
import { Rng, clamp, hypot } from '../src/core/math.js';
import { gunKey } from '../src/sim/guns/index.js';
import { spare } from '../src/sim/cells.js';
import { clear } from '../src/sim/guns/round.js';

const S = 1 / 60, none = [], BACK = [];
// How much people like each gun, roughly: what two fresh players and range.mjs say. Everyone's taste is a bit their own.
const LIKE = { RS: 8, AB: 8, AS: 7.5, SS: 7.5, SB: 7.5, RA: 7, BB: 7, RR: 6, AA: 5.5, RB: 5.5 };
// What a thumb can do in a sixtieth, as a number: x + 1, (y + 1) * 3, 9 for jump, 18 for dash. And the moments of a plan, added up the way the clock does it.
const PRESS = Array.from({ length: 36 }, (_, c) => Object.freeze({ x: c % 3 - 1, y: (c / 3 | 0) % 3 - 1, jump: c % 18 > 8, dash: c > 17 })), TIME = [0]; for (let i = 1; i < 200; i++) TIME.push(TIME[i - 1] + S);
// Everything he could try from here. The same few dozen every time, so each list is written down once. act(t): what he'd press then.
const LISTS = new Map(), ideas = (p, T) => {
  const side = p.st === 'cling' ? p.side : 0, drop = !!p.on && T.floors[p.on.id] === p.on, key = side * 4 + (T.rungs.length ? 2 : 0) + (drop ? 1 : 0); let C = LISTS.get(key); if (C) return C; C = [];
  const add = (name, act, len = .5) => { const press = []; for (let k = 0; TIME[k] < len + .5; k++) { const i = act(TIME[k]), on = TIME[k] <= len; press.push(i.x + 1 + (i.y + 1) * 3 + (on && i.jump ? 9 : 0) + (on && i.dash ? 18 : 0)); } C.push({ name, act, len, press }); };
  const J = (x, y, t0, hold, t2, h2, d) => t => ({ x, y: d && t > d[0] ? d[2] : y, jump: (t >= t0 && t < t0 + hold) || (t2 && t >= t2 && t < t2 + h2), dash: !!d && t >= d[0] && t < d[0] + .05, ...(d && t > d[0] && t < d[0] + .1 ? { x: d[1] } : {}) });
  for (const x of [-1, 0, 1]) { add('go' + x, t => ({ x, y: 0 }), .28); }
  for (const x of [-1, 1]) for (const t0 of [0, .1, .22]) { add('j' + x, J(x, 0, t0, .34), .9); add('dj' + x, J(x, 0, t0, .3, t0 + .38, .34), 1.35); if (t0 === 0) { add('djl' + x, J(x, 0, t0, .3, t0 + .56, .34), 1.5); add('djd' + x, J(x, 0, t0, .3, t0 + .42, .3, [t0 + .74, x, 0]), 1.6); add('djud' + x, J(x, 0, t0, .3, t0 + .38, .3, [t0 + .68, x, 1]), 1.6); } }
  add('up', J(0, 0, 0, .34), .8); add('upup', J(0, 0, 0, .3, .37, .34), 1.2); for (const x of [-1, 1]) add('upthen' + x, t => ({ x: t > .5 ? x : 0, y: 0, jump: t < .3 || (t > .37 && t < .7) }), 1.35);
  for (const x of [-1, 1]) add('back' + x, t => ({ x: t < .3 ? -x : x, y: 0, jump: t > .02 && t < .3 || t > .42 && t < .75 }), 1.4);
  if (T.rungs.length) { add('climb', t => ({ x: 0, y: 1, jump: t < .12 }), .6); for (const x of [-1, 1]) { add('climbx' + x, t => ({ x, y: 1 }), .5); add('jclimb' + x, t => ({ x: t < .25 ? x : 0, y: 1, jump: t < .2 }), .7); } }
  for (const x of [-1, 1]) { add('wall' + x, t => ({ x, y: 1, jump: t < .22 }), .9); add('wallon' + x, t => ({ x, y: 1 }), .7); add('dash' + x, t => ({ x, y: 0, dash: t < .05 }), .4); }
  if (p.st === 'cling') { add('kick', t => ({ x: -side, y: 0, jump: t < .28 }), .9); add('kickback', t => ({ x: t < .22 ? -side : side, y: 1, jump: t < .25 || (t > .34 && t < .6) }), 1.2); add('hop', t => ({ x: side, y: 1, jump: t < .2 }), .8); }
  if (drop) add('drop', t => ({ x: 0, y: -1, jump: t > .04 && t < .1 }), .6);
  add('wait', () => ({ x: 0, y: 0 }), .3); LISTS.set(key, C); return C;
};
export class Bot {
  constructor(run, o = {}) { this.skill = o.skill ?? .7; this.own = o.seed || 1; this.rng = new Rng(this.own); this.plan = null; this.t = 0; this.goal = o.goal; this.best = new Map(); this.graphAt = -1; this.stuck = 0; this.last = null; this.mark = { t: 0, c: 1e9 }; }

  // Cost to reach the goal from every ledge: Dijkstra backwards over a graph of
  // hops RIG could plausibly make.
  graph(run) {
    const T = run.T; // In a fight, head for where the boss says a sensible player would be.
    const post = this.wants(run), moved = !!post !== !!this.post || (post && this.post && hypot(post.x - this.post.x, post.y - this.post.y) > 2.5);
    if (moved && run.time - (this.graphAt ?? -9) > .5) { this.post = post && { ...post }; this.key = null; this.graphAt = -9; }
    if (this.N && run.time - this.graphAt < 4) return; const key = T.blocks.filter(b => b.live).length + ':' + T.floors.filter(f => f.live).length + ':' + T.driven.floors.length; if (this.key === key) return; this.key = key; this.graphAt = run.time; Bot.maps = (Bot.maps || 0) + 1; const t0 = performance.now();
    const N = [], place = q => N.push({ o: q.o, x0: q.x0, x1: q.x1, lo: q.lo, hi: q.hi, y0: q.y0, y1: q.y1, mv: q.mv, side: q.side, rung: q.rung, bar: q.bar, out: q.out, c: Infinity, next: null, done: undefined, leap: undefined }), swing = q => q.mv ? [Math.min(0, q.mv.x || 0, -(q.mv.r || 0)), Math.max(0, q.mv.x || 0, q.mv.r || 0), Math.min(0, q.mv.y || 0, -(q.mv.r || 0)), Math.max(0, q.mv.y || 0, q.mv.r || 0)] : [0, 0, 0, 0];
    // Only the parts with room for RIG count: a ledge that runs into a wall, or a
    // wall sealed by a ceiling, is cut into the stretches he could really use.
    const runs = (lo, hi, open) => { const out = []; let from = null; const n = Math.max(1, Math.ceil((hi - lo) / .5)); for (let i = 0; i <= n; i++) { const v = lo + (hi - lo) * i / n; if (open(v)) { if (from === null) from = v; if (i === n) out.push([from, v]); } else if (from !== null) { out.push([from, v - (hi - lo) / n]); from = null; } } return out.filter(q => q[1] - q[0] > .2 || hi - lo < .6); };
    const room = (x, y) => { const q = T.solid(x, y + .55); return !q || !!q.hp || !!q.mv; };
    const flat = (o, x0, x1, yAt, w) => { for (const [a, c] of o.mv ? [[x0, x1]] : runs(x0, x1, x => room(x, yAt(x)))) place({ o, x0: a + w[0], x1: c + w[1], lo: Math.min(yAt(a), yAt(c)) + w[2], hi: Math.max(yAt(a), yAt(c)) + w[3], y0: yAt(a), y1: yAt(c), mv: o.mv }); };
    for (const f of T.floors) if (f.live) flat(f, f.x0, f.x1, x => f.y0 + (f.y1 - f.y0) * (x - f.x0) / (f.x1 - f.x0 || 1), swing(f));
    for (const b of T.blocks) if (b.live) {
      flat(b, b.x0, b.x1, () => b.y1, swing(b));
      if (!b.slick && b.y1 - b.y0 > 1.2) for (const s of [0, 1]) { const x = s ? b.x1 : b.x0, out = x + (s ? .45 : -.45); for (const [lo, hi] of b.mv ? [[b.y0, b.y1]] : runs(b.y0, b.y1, y => room(out, y))) place({ side: true, o: b, x0: x - .4, x1: x + .4, lo, hi, y0: lo, y1: hi, out }); }
    }
    for (const r of T.rungs) place({ rung: true, o: r, x0: r.x0, x1: r.x1, lo: r.y0 - 1, hi: r.y1 - .6, y0: r.y0, y1: r.y1 });
    for (const b of T.bars) place({ bar: true, o: b, x0: b.x0, x1: b.x1, lo: b.y - 1.95, hi: b.y - 1.95, y0: b.y - 1.95, y1: b.y - 1.95 });
    const g = this.goal || this.post || run.level.exit || (() => { const q = run.level.floors.reduce((a, b) => (b.x1 + b.y1 * .5 > a.x1 + a.y1 * .5 ? b : a)); return { x: q.x1 - 2, y: q.y1 }; })();
    this.g = g;
    let end = null, bd = 1e9; for (const n of N) { const d = Math.max(0, n.x0 - g.x, g.x - n.x1) + Math.max(0, n.lo - g.y, g.y - n.hi) * 1.3 + (n.side ? 1 : 0); if (d < bd) { bd = d; end = n; } }
    end.c = 0; const open = [{ n: end, c: 0 }];
    const hop = (a, b) => { // a -> b possible? returns cost
      const gap = Math.max(0, b.x0 - a.x1, a.x0 - b.x1), up = b.lo - a.hi; // best case heights
      if (gap > 30 || up > 34 || up < -40) return 0;
      const reach = up > 10.4 ? -1 : up > 5.9 ? 3.2 : up > 3.4 ? 7.5 : up > 0 ? 10.5 : 11.5 + Math.min(5, -up * .5);
      if (gap <= reach && gap + Math.abs(up) > 1.5) { // is there open air between them: straight, or up and over?
        const ax = a.out ?? clamp((b.x0 + b.x1) / 2, a.x0 + .3, a.x1 - .3), ay = a.hi + .9, bx = b.out ?? clamp(ax, b.x0 + .3, b.x1 - .3), by = Math.max(b.lo + .9, Math.min(ay, b.hi + .9)), wall = (x0, y0, x1, y1) => { const r = T.ray(x0, y0, x1, y1); return !!r && !r.o.hp && !r.o.mv && r.k < .97; };
        if (wall(ax, ay, bx, by) && (wall(ax, ay, ax, by + .8) || wall(ax, by + .8, bx, by + .8)) && (wall(ax, ay, bx, ay) || wall(bx, ay, bx, by))) return 0;
      }
      // Too far to jump. Something may carry RIG across (a boss, a wheel, the
      // wind), so it stays possible, at a price that makes it a last resort.
      if (gap > reach) return gap < 30 && up < 34 ? 25 + gap + Math.max(0, up) * 2 : 0;
      const mid = v => (v.x0 + v.x1) / 2, h0 = a.side || a.rung ? Math.max(0, b.lo - a.lo) * .02 : 0;
      return .45 + (a.mv ? Math.max(0, Math.min(a.hi, b.lo) - a.lo) * .14 : 0) + gap * .11 + Math.max(0, up) * .13 + Math.abs(mid(a) - mid(b)) * .06 + (up > 3.4 ? .6 : 0) + (up > 5.9 ? 3 : 0) + (gap > 7.5 ? 1 : 0) + Math.max(0, -up) * .05 + (b.side || b.rung ? Math.max(0, Math.min(b.hi, b.next ? b.next.lo : b.hi) - Math.max(a.hi, b.lo)) * .14 : 0);
    };
    const sortIn = n => { let lo = 0, hi = open.length; while (lo < hi) { const m = (lo + hi) >> 1; if (open[m].c > n.c) lo = m + 1; else hi = m; } open.splice(lo, 0, { n, c: n.c }); };
    const spread = () => { while (open.length) { const b = open.pop().n; if (b.done) continue; b.done = true; for (const a of N) { if (a.done) continue; const c = hop(a, b); if (c && b.c + c < a.c) { a.c = b.c + c; a.next = b; a.leap = c > 24; sortIn(a); } } } };
    spread();
    // Stretches with no way across on foot (a boss carries RIG over): join the
    // nearest two ends and go on, so there is always a direction to head in.
    for (let tries = 0; tries < 12; tries++) {
      let u = null, r = null, d = 1e9; for (const a of N) if (!a.done) for (const b of N) if (b.done) { const q = Math.max(0, b.x0 - a.x1, a.x0 - b.x1) + Math.max(0, b.lo - a.hi, a.lo - b.hi) * 1.3 + (b.x0 < a.x0 ? 20 : 0); if (q < d) { d = q; u = a; r = b; } }
      if (!u) break; u.c = r.c + 40 + d; u.next = r; u.leap = true; sortIn(u); spread();
    }
    this.N = N; Bot.mapMs = (Bot.mapMs || 0) + performance.now() - t0; Bot.nodes = N.length;
  }
  // What the boss tells a bot: where to be, and how bad it is to be at (x, y) in t seconds.
  wants(run) { return run.post(); }
  hint(run, x, y, t) { return run.peril(x, y, t); }
  node(run, p) { // which ledge a body is on (or over)
    let best = null, bd = 1e9;
    for (const n of this.N) {
      if (p.x < n.x0 - .5 || p.x > n.x1 + .5) continue;
      if (p.on && n.o === p.on && !n.side && p.x > n.x0 - .6 && p.x < n.x1 + .6) return n;
      if (p.st === 'cling' && n.side && n.o === p.holdO) { if (p.side > 0 === n.x0 < n.o.x0 + .01 && p.y > n.lo - 1.2 && p.y < n.hi + .6) return n; }
      if (p.st === 'rungs' && n.rung && n.o === p.rung) return n;
      if (p.st === 'hang' && n.bar && n.o === p.barO) return n;
      const top = n.side || n.rung ? clamp(p.y, n.lo, n.hi) : n.mv ? clamp(p.y, n.lo, n.hi) : n.y0 + (n.y1 - n.y0) * clamp((p.x - n.x0) / (n.x1 - n.x0 || 1), 0, 1);
      const d = p.y - top; if (d > -.4 && d < bd && !n.side && !n.rung && !n.bar) { bd = d; best = n; }
    }
    return best;
  }
  value(run, p, from) {
    if (p.y < run.kill + 1 || (run.tide && p.y < run.tide.y + 1.2)) return 1e4;
    const n = this.node(run, p); if (!n || n.c === Infinity) return 1500 + Math.max(0, (from?.y ?? 0) - p.y);   // over nothing: worse than any route
    let c = n.c; if (run.tide?.line > p.y + .1) c += 4;   // it's written on the wall that the flood comes up to here next (RASH)
    if (n.next) { const q = n.next, dx = Math.max(0, Math.max(0, q.x0 - p.x, p.x - q.x1) - Math.max(0, q.x0 - n.x1, n.x0 - q.x1)); c += dx * .075; if (n.side || n.rung) c += Math.max(0, Math.min(n.hi, q.lo) - p.y) * .14; if (q.lo > p.y && !n.side && !n.rung) { c += n.mv ? -Math.max(0, p.y - n.lo) * .14 : Math.min(4, q.lo - p.y) * .05; if (Math.abs(n.y1 - n.y0) > .8 && q.lo - p.y > 5.4) c += .6 + Math.abs(p.x - (n.y1 > n.y0 ? n.x1 : n.x0)) * .12; } }
    else c += Math.abs(p.x - this.g.x) * .1;
    if (!p.on && p.st === 'air') c += .5 + Math.max(0, -p.vy) * .02 + (n.mv && !n.side ? 3 : 0);   // between a wheel's pedals is not on a pedal
    if (n.mv && p.on && n.next && n.next.lo > p.y) c -= Math.sign(Math.round((p.on.dy || 0) * 1e4)) * 1.4;   // a pedal on its way up beats one on its way down
    return c;
  }
  // Danger along a path: enemies and bolts, assumed to keep going as they are.
  threat(run, p, t) {
    const y = p.y + p.h * .5, tx = Math.min(t, .4), ty = Math.min(t, .3); let k = run.boss || run.level.danger ? this.hint(run, p.x, y, t) * 1.5 : 0;
    for (const b of this.bolts) if (Math.abs(b.x + b.vx * t - p.x) < b.w && Math.abs(b.y + b.vy * t - y) < b.h) k += 1;
    for (const f of this.foes) if (Math.abs(f.x + f.vx * tx - p.x) < f.w && Math.abs(f.y + f.vy * ty - y) < f.h) k += .8;
    return k;
  }
  // What threat() asks of every step he imagines, looked up once: while he thinks, nothing in the game moves.
  heed(run) {
    this.bolts = []; for (const b of run.bolts) if (!b.harmless) this.bolts.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, w: b.r + .75, h: b.r + 1.1 });
    this.foes = []; for (const f of run.foes) if (!f.dead && f.touch && !(f.stun > 0)) this.foes.push({ x: f.x, y: f.y + f.h / 2, vx: f.vx || 0, vy: f.vy || 0, w: f.w * .5 + .6, h: f.h * .5 + 1 });
  }
  think(run) {
    const p = run.p;
    if (p.st === 'down' || p.st === 'recover') { this.plan = null; return {}; }
    this.graph(run);
    if (!this.plan || this.t >= this.plan.until || (p.hurtT > 0 && !this.plan.hurt)) this.choose(run);
    const i = this.plan.act(this.t); this.t += DT * (this.sub || 1);
    return this.shoot(run, i);
  }
  // A full gun changes only if he wants it to: he presses down in a ring that makes one he likes better.
  // Somebody with a reaction time presses for where he'll be by then.
  swap(run, i) {
    if (run.cells.length < 2) return; const p = run.p, lag = this.h?.lag || 0, x = p.x + p.vx * lag, y = p.y + (p.on ? 0 : p.vy * lag) + .9;
    const T = this.taste ||= (r => Object.fromEntries(Object.entries(LIKE).map(([k, v]) => [k, v + r.range(-1.5, 1.5)])))(new Rng(this.own * 17 + 5)), like = c => (T[gunKey(c)] ?? 4) - (run.adapted && c.includes(run.adapted) ? 4 : 0);
    for (const c of run.pickups) if (!c.heal && hypot(c.x - x, c.y - y) < 1.2) { const n = [...run.cells, c.el]; spare({ cells: n, adapted: run.adapted }, 2); if (like(n) > like(run.cells) + .3 && run.frame % 16 < 8) { i.y = -1; return; } }
  }
  // Aim and fire at whatever matters most and is actually visible.
  shoot(run, i) {
    this.swap(run, i);
    const e = run.eye(); let tgt = null, bs = 1e9;
    for (const f of run.foes) { if (f.dead || f.ghost || f.hidden || f.flees) continue; const fx = f.x, fy = f.y + f.h / 2, d = hypot(fx - e.x, fy - e.y); if (d > 17 || !clear(run, e.x, e.y, f)) continue; const s = d - (f.k === 'platelet' ? 6 : f.weak ? 9 : f.k === 'iris' && f.open < .5 ? -8 : 0) + (f.part && !f.weak ? 6 : 0); if (s < bs) { bs = s; tgt = f; } }
    // Nobody to shoot at, and a gate across the way: its lock is what everybody's gun ends up on (sim/lock.js).
    if (!tgt) { const q = run.locks?.find(q => !q.open && Math.abs(q.x - e.x) < 12 && Math.abs(q.y - e.y) < 3); if (q) { const a = Math.atan2(q.y - e.y, q.x - e.x); i.aim = { x: Math.cos(a), y: Math.sin(a) }; i.fire = run.frame % 150 < 140; } }
    if (tgt) { const d = hypot(tgt.x - e.x, tgt.y - e.y), t = d / 46; const j = (1 - this.skill) * .16; const a = Math.atan2(tgt.y + tgt.h / 2 + (tgt.vy || 0) * t - e.y, tgt.x + (tgt.vx || 0) * t - e.x) + this.rng.range(-j, j); i.aim = { x: Math.cos(a), y: Math.sin(a) }; i.fire = true; }
    else if (run.flags.atEar) { const [x, y] = run.level.earAt || [e.x + 1, e.y + 1], a = Math.atan2(y - e.y, x - e.x); i.aim = { x: Math.cos(a), y: Math.sin(a) }; i.fire = !!((run.frame >> 5) & 1); }   // he asks, and waits: the last shot is the player's
    else if (this.door(run, e, i)) { /* shooting a way through */ }
    else { let c = null; for (const q of run.pickups) if (q.cap && !q.heal && hypot(q.x - e.x, q.y - e.y) < 8 && run.cells.includes(q.el) && run.cells.length > 1) c = q; if (c) { const a = Math.atan2(c.y - e.y, c.x - e.x); i.aim = { x: Math.cos(a), y: Math.sin(a) }; i.fire = (run.frame >> 5) & 1; } }
    if (run.cells.length > 1 && (run.bolts.length > 9 || run.foes.filter(f => !f.dead && run.dist(f) < 7).length > 5) && run.frame % 90 === 0) i.purge = true;
    if (run.gun.key === 'AA' && run.gun.charge >= 1) i.fire = false;   // the rail fires when you let go
    return i;
  }
  // Something breakable close by and in the way? Shoot it.
  door(run, e, i) {
    let b = null, bd = 9; for (const q of run.T.blocks) { if (!q.live || !q.hp) continue; const x = clamp(e.x, q.x0 + q.px, q.x1 + q.px), y = clamp(e.y, q.y0 + q.py, q.y1 + q.py), d = hypot(x - e.x, y - e.y); if (d < bd) { const h = run.T.ray(e.x, e.y, x + (x - e.x) * .02, y + (y - e.y) * .02); if (!h || h.o === q) { bd = d; b = { x: (x + (q.x0 + q.x1) / 2 + q.px) / 2, y: (y + (q.y0 + q.y1) / 2 + q.py) / 2 }; } } }
    if (!b) return false; const a = Math.atan2(b.y - e.y, b.x - e.x); i.aim = { x: Math.cos(a), y: Math.sin(a) }; i.fire = true; return true;
  }
  // The bolts and foes he has noticed.
  noticed(run) { return [run.bolts, run.foes]; }
  // Tries out every idea in his head, on RIG's real physics, and takes the best. Many begin alike (a jump, a double jump and a
  // jump with a dash are the same thing for a third of a second), so what they share is played once: `set` are those who have
  // pressed the same so far, and where they part, each goes on from there. Not a hair's breadth different from playing each by itself.
  choose(run, p0 = run.p, lag = 0) {
    const T = run.T, now = run.time + lag, where = [], M = T.movers.filter(o => Math.max(o.x0 - p0.x, p0.x - o.x1) - Math.abs(o.mv.x || 0) - (o.mv.r || 0) < 150), all = [...M, ...T.driven.floors, ...T.driven.blocks];   // in two seconds nobody gets to what's further away
    // Everything that moves goes back to where it really is afterwards. BACK[k]: where it all is after k steps, the same whatever he does, so it's noted once, and only where ideas part.
    const noted = [], note = k => { if (noted[k]) return; noted[k] = true; if (!(BACK[k]?.length >= all.length * 4)) BACK[k] = new Float64Array(all.length * 4 + 40); const B = BACK[k]; for (let i = 0, j = 0; i < all.length; i++) { const o = all[i]; B[j++] = o.px; B[j++] = o.py; B[j++] = o.dx; B[j++] = o.dy; } };
    // As T.step does it, but where each of them is at a given moment is worked out once for all ideas.
    const ride = (k, t) => { const W = where[k] ||= M.map(o => offset(o.mv, t)); for (let i = 0; i < M.length; i++) { const o = M[i], [x, y] = W[i]; o.dx = x - o.px; o.dy = y - o.py; o.px = x; o.py = y; } };
    const put = k => { const B = BACK[k]; for (let i = 0, j = 0; i < all.length; i++) { const o = all[i]; o.px = B[j++]; o.py = B[j++]; o.dx = B[j++]; o.dy = B[j++]; } };
    note(0); const C = ideas(p0, T), still = !all.length, v0 = this.value(run, p0), noise = (1 - this.skill) * .5, tried = [];
    // The dice in the order they've always fallen: does he think of it at all, what has he noticed (once), and how far off his judgement is.
    // For as long as he thinks, the game holds only what he has noticed: a boss that says what's coming looks there too.
    const real = [run.bolts, run.foes]; let some = null; for (const c of C) { if (this.rng.next() > .55 + this.skill * .45) continue; some ||= this.noticed(run); tried.push({ c, press: c.press, len: c.len, off: this.rng.next() * noise, v: 0, t: 0, land: false, end: null }); }
    const fake = { dream: true, foes: none, sees() { return false; }, T, path: run.path, p: null, kill: run.kill, emit() {}, hurt() { this.ouch = true; }, rng: run.rng, tide: run.tide }, push = run.level.push ? run.level : null, sure = .5 + this.skill;
    const play = (set, k, p, harm, ouch) => {
      for (fake.p = p, fake.ouch = ouch; ; ) {
        const press = set[0].press[k]; let same = true; for (let i = 1; i < set.length; i++) if (set[i].press[k] !== press) { same = false; break; }
        if (!same) {   // here they part
          const ways = new Map(); for (const q of set) { const w = ways.get(q.press[k]); if (w) w.push(q); else ways.set(q.press[k], [q]); }
          if (!still && k) note(k); let left = ways.size;
          for (const w of ways.values()) { if (left !== ways.size && !still) put(k); play(w, k, --left ? { ...p, held: { ...p.held }, safe: { ...p.safe } } : p, harm, ouch); }
          return;
        }
        const t = TIME[k]; ride(k, now + t); if (push) push.push(fake, S, now + t); stepPlayer(fake, PRESS[press], S);
        if (t < 1) harm += this.threat(run, p, t + lag) * S * 9; k++; if (fake.ouch) { ouch = true; harm += 1; }
        const u = TIME[k], land = p.on || p.st !== 'air', low = p.y < run.kill; let v = null, gone = 0;
        for (const q of set) if (low || (u > q.len && land) || !(u < q.len + .5)) { v ??= this.value(run, p, p0); q.v = v + harm * sure + u * .32 + (land ? 0 : 1.5) + q.off; if (p.st === 'dash') q.v += .5; q.t = u; q.land = land; q.end = this.log && [+p.x.toFixed(1), +p.y.toFixed(1), p.st]; q.press = null; gone++; }
        if (gone) { if (gone === set.length) return; set = set.filter(q => q.press); }
      }
    };
    if (some) { [run.bolts, run.foes] = some; this.heed(run); try { play(tried, 0, { ...p0, held: { ...p0.held }, safe: { ...p0.safe } }, 0, false); } finally { [run.bolts, run.foes] = real; } }
    put(0); let best = null;
    for (const q of tried) { if (this.tabu && q.c.name === this.tabu) q.v += 1.2; this.log?.push([q.c.name, +q.v.toFixed(2), ...q.end, +q.t.toFixed(2)]); if (!best || q.v < best.v) best = q; }
    best ||= { c: { act: () => ({}), len: .1, name: 'none' }, t: .1 };
    // Not getting anywhere? Stop trusting the favourite.
    if (v0 < this.mark.c - .15) this.mark = { t: run.time, c: v0 }; this.tabu = run.time - this.mark.t > 3 ? (this.rng.chance(.7) ? best.c.name : null) : null; if (run.time - this.mark.t > 9) this.mark = { t: run.time, c: v0 + 3 };
    const quick = best.land && !p0.on && p0.st === 'air' ? .12 : best.c.name.startsWith('go') || best.c.name === 'wait' ? .16 + (1 - this.skill) * .12 : best.t;
    this.plan = { act: best.c.act, name: best.c.name, until: quick, hurt: p0.hurtT > 0 }; this.t = 0;
  }
}

// The bot above sees everything at once and never mistimes a jump, whatever its
// skill. This one has human limits: what it decides happens a reaction time
// later, its aim drifts, its thumbs are early or late, and some threats it only
// notices when they are close. Use it to ask "is this fair for a person?".
const PEOPLE = { expert: { lag: .2, aim: .04, miss: .05, thumb: .02 }, average: { lag: .28, aim: .08, miss: .2, thumb: .045 }, novice: { lag: .38, aim: .13, miss: .35, thumb: .08 } };
export class Human extends Bot {
  constructor(run, o = {}) { super(run, { ...o, skill: { expert: .85, average: .7, novice: .5 }[o.human] || .7 }); this.h = PEOPLE[o.human] || PEOPLE.average; this.q = []; this.off = 0; this.seen = new WeakMap(); }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.rng.next())) * Math.cos(6.283 * this.rng.next()); }
  think(run) {
    const p = run.p, h = this.h; if (p.st === 'down' || p.st === 'recover') { this.plan = null; this.q.length = 0; return {}; }
    this.graph(run);
    if (!this.plan || this.t >= this.plan.until || (p.hurtT > 0 && !this.plan.hurt)) {
      this.choose(run, this.ahead(run), h.lag); const j = this.gauss() * h.thumb; if (!this.plan.name.startsWith('go') && this.plan.name !== 'wait') { this.t = -Math.max(0, j); if (j < 0) this.t = -j * .5; this.plan.until += Math.max(0, j) * 0; }
    }
    const i = { ...this.plan.act(Math.max(0, this.t)) }; if (this.t < 0) i.jump = i.dash = false; this.t += DT; this.shoot(run, i);
    this.off += -this.off * DT / .5 + h.aim * Math.sqrt(2 * DT / .5) * this.gauss();
    if (i.aim) { const c = Math.cos(this.off), s = Math.sin(this.off); i.aim = { x: i.aim.x * c - i.aim.y * s, y: i.aim.x * s + i.aim.y * c }; }
    this.q.push(i); return this.q.length > h.lag / DT ? this.q.shift() : {};
  }
  // Where RIG will be once the presses already on their way have landed.
  ahead(run) {
    const T = run.T, save = [...T.movers, ...T.driven.floors, ...T.driven.blocks].map(o => [o, o.px, o.py, o.dx, o.dy]), p = { ...run.p, held: { ...run.p.held }, safe: { ...run.p.safe } };
    const fake = { foes: none, sees() { return false; }, T, path: run.path, p, kill: run.kill, emit() {}, hurt() {}, rng: new Rng(1), tide: run.tide };
    let t = 0; for (let k = 0; k < this.q.length; k += 2) { T.step(run.time + t, S); run.level.push?.(fake, S, run.time + t); stepPlayer(fake, { x: 0, y: 0, ...this.q[k], ...(this.q[k + 1]?.jump ? { jump: true } : {}) }, S); t += S; }
    for (const [o, a, b, c, d] of save) { o.px = a; o.py = b; o.dx = c; o.dy = d; } return p;
  }
  notice(run, o) {
    let s = this.seen.get(o); if (!s) this.seen.set(o, s = { t: run.time, blind: this.rng.chance(this.h.miss) ? 9 : 0 });
    return run.time - s.t >= s.blind || hypot(o.x - run.p.x, o.y - run.p.y) < 3.5;
  }
  noticed(run) { return [run.bolts.filter(b => this.notice(run, b)), run.foes.filter(f => this.notice(run, f))]; }
}

// Somebody who has never seen this boss. In a fight it gets no advice: every few seconds it
// wants to be on some other ledge, half the time simply onward where the fight has no fixed
// place, and it takes no notice of what the boss is about to do. It still sees bolts and
// bodies, and still shoots what it can see. { wander: 'tells' } does dodge what is announced.
// Between fights it's the same as Human.
export class Wanderer extends Human {
  constructor(run, o = {}) { super(run, o); this.whim = new Rng((o.seed || 1) * 31 + 7); this.next = -1; this.spot = null; this.tells = o.wander === 'tells'; }
  fight(run) { return run.boss && !run.beaten; }
  wants(run) {
    const post = run.post(); if (!this.fight(run)) { this.next = -1; return post; }
    const fixed = !!BOSSES[run.boss.k]?.stand; if (fixed && !post) { this.next = -1; return null; }   // the boss is busy arriving, or leaving
    if (run.time < this.next) return this.spot;
    this.next = run.time + this.whim.range(2, 4.5); this.spot = null; if (!fixed && this.whim.chance(.5)) return null;
    const c = post || run.p, w = fixed ? 27 : 20, low = Math.max(run.kill + 3, run.tide ? run.tide.y + 1.5 : -1e9, c.y - (fixed ? 12 : 5)), all = [];
    let sum = 0; for (const f of run.T.floors) { const px = f.px || 0, y0 = f.y0 + (f.py || 0), y1 = f.y1 + (f.py || 0); if (!f.live || f.mv || f.hand || Math.min(y0, y1) < low || Math.max(y0, y1) > c.y + 12) continue; const a = Math.max(f.x0 + px + .6, c.x - w), b = Math.min(f.x1 + px - .6, c.x + w); if (b > a) { all.push([a, b, x => y0 + (y1 - y0) * (x - f.x0 - px) / (f.x1 - f.x0 || 1)]); sum += b - a; } }
    let u = this.whim.next() * sum; for (const [a, b, at] of all) { if (u > b - a) { u -= b - a; continue; } this.spot = { x: a + u, y: at(a + u) }; break; }
    return this.spot;
  }
  hint(run, x, y, t) { return this.fight(run) && !this.tells ? 0 : run.peril(x, y, t); }
}

// Somebody who holds the controls for the first time. Knows which way is up, no more: stands there
// for a while after every landing, looking around and shooting (until a blow is on its way, the
// water comes or it has just been hit), and gets every other jump wrong,
// because the thumb lets go too early or stays on too long. The three above never miss a ledge they
// have worked out; this one shows where missing one costs a lot (--falls lists the places).
// It does learn: what gave way under it once, plates or ice, it never lingers on again.
export class Clumsy extends Human {
  constructor(run, o = {}) { super(run, { ...o, human: 'novice' }); this.dice = new Rng((o.seed || 1) * 977 + 13); this.wait = 0; this.was = null; this.slip = null; this.air = 0; this.knows = o.knows ||= {}; }
  think(run) {
    const p = run.p, d = this.dice, kind = f => f?.frost ? 'ice' : f?.loose ? 'plates' : 'floor';
    if (!p.on && this.was?.live === false && kind(this.was) !== 'floor') this.knows[kind(this.was)] = true;
    if (p.on && p.on !== this.was) { this.was = p.on; this.wait = this.knows[kind(p.on)] ? 0 : d.range(1, 4); this.slip = null; }
    if (this.wait > 0 && (p.hurtT > 0 || run.tide?.y > p.y - 5 || run.tide?.line > p.y - 1 || run.peril(p.x, p.y + 1, .5) > 0)) this.wait = DT;
    if (p.on && this.wait > 0) { this.wait -= DT; this.air = 0; if (this.wait <= 0) this.plan = null; const i = { x: 0, y: 0 }; this.shoot(run, i); return i; }
    const i = { ...super.think(run) }; if (p.on || p.st !== 'air') { this.air = 0; } else { if (!this.air) this.slip = d.chance(.55) ? { early: d.chance(.5), t: d.range(.12, .4), dir: Math.sign(p.vx) } : null; this.air += DT; }
    const s = this.slip; if (s?.dir) { if (s.early && this.air > s.t) i.x = 0; if (!s.early && this.air < .45 + s.t) i.x = s.dir; } return i;
  }
}

export function play(id, o = {}) {
  let run = new Run(LEVELS[id](), { seed: o.seed, from: o.at, cells: o.cells, heat: o.heat, flags: o.flags, score: o.score, hp: o.hp, lessons: o.lessons, knowsLock: o.knowsLock, made: o.made }), total = 0; run.god = o.god; warm(run);   // as the page does, or the two drift apart
  const Player = o.wander ? Wanderer : o.human === 'clumsy' ? Clumsy : o.human ? Human : Bot; let bot = new Player(run, o); const R = { deaths: [], hits: {}, fights: {}, path: [], fires: 0, marks: [], falls: [], tape: o.tape ? [] : null };
  // How this life began. With the tape since then it can be lived again, step by step (tools/won.mjs).
  const life = q => { if (R.tape) { R.tape.length = 0; R.life = { ...q, god: o.god, flags: structuredClone(q.flags || {}) }; } return q; }; life({ seed: o.seed, from: o.at, cells: o.cells && [...o.cells], heat: o.heat, flags: o.flags, score: o.score, hp: o.hp, lessons: o.lessons, knowsLock: o.knowsLock, made: o.made });
  let nx = -1, stood = null;   // the ledge it last stood on: where a fall began
  while (total < (o.time || 400)) {
    if (run.stop > 0) { run.step({}); run.events.length = 0; total += DT; continue; }   // frozen for show: nobody's turn
    const i = bot.think(run); R.tape?.push(i); run.step({ x: 0, y: 0, ...i }); total += DT;
    const b = run.boss, F = b && (R.fights[b.k] ||= { hits: 0, deaths: 0, time: 0 }); if (F && F.b !== b) { if (F.run !== run) F.time = 0; F.b = b; F.run = run; F.up = false; }
    if (F && !F.won) { F.time += DT; if (b.hp > 0) F.up = true; else if (F.up) F.won = true; F.hits += run.events.filter(e => e.type === 'hurt').length; if (run.over && !F.dead) { F.deaths++; F.dead = true; } if (!run.over) F.dead = false; }
    for (const e of run.events) { if (e.type === 'hurt') R.hits[e.why] = (R.hits[e.why] || 0) + 1; if (e.type === 'checkpoint') R.marks.push(+total.toFixed(1)); if (e.type === 'reel' && stood) { R.falls.push({ ...stood, lost: null, boss: b?.k }); stood = null; } if (o.on) o.on(e, run, total); }
    run.events.length = 0;
    if (run.p.on && !run.over) { const { x, y } = run.p; if (stood && y < stood.y - 6) R.falls.push({ ...stood, lost: stood.y - y, boss: b?.k }); stood = { x, y }; }
    if (Math.floor(total / 5) !== nx) { nx = Math.floor(total / 5); R.path.push(`${total.toFixed(0)}s ${run.p.x.toFixed(0)},${run.p.y.toFixed(0)}`); }
    if (run.won || run.ending) break;
    const f = run.path.face(run.p.x); R.far = Math.max(R.far || 0, f.i); R.top = Math.max(R.top || -99, run.p.y);
    if (run.over && run.time - run.over.t > 1) { R.deaths.push({ x: +run.p.x.toFixed(0), y: +run.p.y.toFixed(0), why: run.over.why, t: +total.toFixed(0), from: stood }); stood = null; if (R.deaths.length > (o.lives ?? 30)) break; const c = run.checkpoint, cells = run.cells; const old = run; run = new Run(LEVELS[id](), life({ seed: total * 7 | 0, from: c, cells: [...cells], flags: old.flags, score: old.score, lessons: old.lessons, knowsLock: old.knowsLock, made: [...old.made] })); run.god = o.god; warm(run); bot = new Player(run, o); }
  }
  return { run, won: run.won || !!run.ending, time: +total.toFixed(1), ...R, kills: run.kills, end: { x: +run.p.x.toFixed(1), y: +run.p.y.toFixed(1) }, faces: run.path.faces.length };
}

if (process.argv[1]?.endsWith('bot.mjs')) {
  const av = process.argv.slice(2), F = {}; const id = av[0]?.startsWith('--') ? 'itch' : av[0] || 'itch';
  for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) F[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
  const xy = s => s && (([x, y]) => ({ x, y, i: -1 }))(s.split(',').map(Number));
  const n = +(F.seeds || 3), t0 = performance.now(), all = [];
  for (let s = +(F.seed || 1), last = s + n; s < last; s++) {
    const r = play(id, { seed: s, skill: +(F.skill || .7), human: F.human === true ? 'average' : F.human, wander: F.wander, time: +(F.time || 400), god: !!F.god, at: xy(F.at), goal: xy(F.goal), cells: F.cells?.split('') }); all.push(r);
    console.log(`#${s} ${r.won ? 'WON ' : 'no  '} ${String(r.time).padStart(6)}s  face ${r.far + 1}/${r.faces} top ${r.top.toFixed(0)}  deaths ${r.deaths.length}  hits ${JSON.stringify(r.hits)}  checkpoints ${r.marks.join(' ')}  end ${r.end.x},${r.end.y}`);
    if (F.wander || F.fights) for (const [k, f] of Object.entries(r.fights)) console.log(`    ${k}: ${f.won ? 'beaten' : 'not beaten'}, last try ${f.time.toFixed(0)}s, hits ${f.hits}, deaths ${f.deaths}`);
    if (r.deaths.length) console.log('    died at', r.deaths.map(d => `${d.x},${d.y}(${d.why})`).join(' '));
    if (F.v) console.log('    ' + r.path.join(' | '));
  }
  if (F.falls) {   // reeled in, or landed more than 6 m further down: the ledges where that began three times or more
    const at = {}; all.forEach((r, k) => r.falls.forEach(f => { const q = at[`${Math.round(f.x / 4) * 4},${Math.round(f.y / 3) * 3}${f.boss ? ' ' + f.boss : ''}`] ||= { n: 0, reel: 0, lost: 0, who: new Set() }; q.n++; if (f.lost === null) q.reel++; else q.lost += f.lost; q.who.add(k); }));
    for (const [k, q] of Object.entries(at).filter(q => q[1].n > 2).sort((a, b) => b[1].n - a[1].n)) console.log(`  fell ${q.n}x near ${k}: reeled in ${q.reel}, ${q.n - q.reel} down${q.n > q.reel ? ` by ${(q.lost / (q.n - q.reel)).toFixed(0)} m` : ''}, in ${q.who.size} of ${n} climbs`);
  }
  console.log(`map: ${Bot.nodes} places, drawn ${Bot.maps} times, ${Bot.mapMs.toFixed(0)} ms in all`);
  console.log(`won ${all.filter(r => r.won).length}/${n}   ${((performance.now() - t0) / 1000).toFixed(1)}s of computing`);
}
