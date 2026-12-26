import { Rng, clamp, damp, hypot } from '../core/math.js';
import { Path } from './path.js';
import { Terrain } from './terrain.js';
import { makePlayer, stepPlayer, reel, eye, TUNE, STEER } from './player.js';
import { stepGun, stepShots, gunKey } from './guns/index.js';
import { beside } from './guns/kit.js';
import { stepFoes, addFoe, stepBolts } from './foes/index.js';
import { settle } from './foes/settle.js';
import { stepDirector, makeDirector } from './director.js';
import { stepCells, dropCell } from './cells.js';
import { makeLocks, stepLocks } from './lock.js';
import { stepTitan, makeTitan, blow, loosen } from './titan.js';
import { BOSSES } from './bosses/index.js';
import { leave, stroll, arriving, arrive, stepLift } from './leave.js';

export const DT = 1 / 120;
export const DIAGNOSIS = ['SPECK', 'IRRITANT', 'PATHOGEN', 'PLAGUE'];   // what it thinks you are
const STILL = { x: 0, y: 0 };
export const EL = { R: 'rivet', A: 'arc', S: 'seek', B: 'burn' };

// One life-to-death attempt at one level. All state lives here. The view reads
// it and drains run.events; nothing outside ever writes to it except input.
export class Run {
  constructor(level, o = {}) {
    this.level = level;
    this.path = new Path(level.faces);
    this.T = new Terrain(level);
    this.rng = new Rng(o.seed || 7);
    this.time = 0; this.frame = 0;
    this.events = [];
    let at = o.from || level.start;
    { const g = this.T.ground(at.x, at.y + .6); if (g && g.y > at.y) at = { ...at, y: g.y + .02 }; }   // never start inside a floor
    this.p = makePlayer(at.x, at.y);
    this.p.hp = o.hp ? Math.min(TUNE.armor, o.hp) : TUNE.armor;
    this.checkpoint = { x: at.x, y: at.y, i: at.i ?? -1 };
    this.cells = o.cells ? [...o.cells] : ['R'];    // [older, newer]
    this.gun = { key: gunKey(this.cells), t: 0, heat: 0, charge: 0 };
    this.shots = []; this.bolts = []; this.foes = []; this.pickups = []; this.zones = [];
    this.heat = o.heat || 0;                         // 0..4, whole part = diagnosis
    this.score = o.score || 0; this.kills = 0; this.chain = 0; this.chainT = 0; this.hits = 0;
    this.immune = { R: 0, A: 0, S: 0, B: 0 }; this.adapted = null; this.adaptT = 0; this.mutate = 0;
    // Freeze-frames on a big hit. They stop everything, input included, and they
    // are for show: how long one lasts never changes what happens after it.
    this.stop = 0;
    this.slow = 1;
    this.top = at.y;
    this.kill = at.y - 14;
    this.tide = null;
    this.boss = null; this.over = null; this.won = false;
    this.titan = makeTitan(level);
    this.director = makeDirector(this);
    this.flags = o.flags || {};                      // what the titan remembers between levels
    if (!o.from) delete this.flags.fell;             // hatches shot off the wall: they stay off if you come back to a checkpoint (sim/director.js)
    this.locks = makeLocks(this); this.knowsLock = !!o.knowsLock; this.lessons = o.lessons || 0; this.made = new Set(o.made || []); this.fusing = 0;   // what he knows already: from his save (ui.knows), and settled before the first step, or the same presses wouldn't make the same game
    this.used = this.flags.used ||= { R: 0, A: 0, S: 0, B: 0 };
    this.taken = false;                              // somebody has RIG: the controls do nothing
    this.out = this.stay = this.lift = null; this.arrival = o.from ? null : arriving(this);   // see leave.js
  }
  emit(type, data) { this.events.push(data ? { type, ...data } : { type }); }
  get diagnosis() { return clamp(Math.floor(this.heat), 0, 3); }

  step(input) {
    if (this.stop > 0) { this.stop -= DT; return false; }
    const dt = DT;
    this.time += dt; this.frame++;
    this.T.step(this.time, dt);
    stepTitan(this, dt);
    loosen(this, dt);
    blow(this, dt);
    if (this.taken || this.won || this.arrival || this.boss?.cup?.on) input = STILL;   // cup: two hands have him
    input = this.level.step?.(this, input, dt) || input;   // a level may run its own machinery, or take the controls
    settle(this, true);   // who sleeps or lives there has been there all along
    if (this.boss?.still) input = { x: 0, y: 0, aim: input.aim };   // a face-off: hands off until it starts
    if (this.lift) stepLift(this, dt);
    if (this.won) input = leave(this, dt);
    if (this.arrival) arrive(this, dt);
    else if (input) {
      stepPlayer(this, input, dt); if (this.won) stroll(this);
      this.bounds(dt);
      if (this.p.st !== 'down' && this.p.st !== 'recover') stepGun(this, input, dt);
    }
    stepShots(this, dt); this.wear(dt);
    stepFoes(this, dt);
    stepBolts(this, dt);
    if (this.boss) BOSSES[this.boss.k].step(this, this.boss, dt);
    if (this.locks.length) stepLocks(this, dt);
    stepCells(this, dt);
    if (!this.won && !this.arrival) stepDirector(this, dt);
    this.level.tick?.(this, dt);
    this.temper(dt);
  }

  bounds(dt) {
    const p = this.p;
    if (p.y > this.top) { this.heat = Math.min(3.99, this.heat + (p.y - this.top) * .012); this.score += Math.round((p.y - this.top) * 10); this.top = p.y; }
    this.kill = this.arenaKill ?? p.safe.y - 15;
    // The line reels in whoever would fall for ever. A floor close below that he's about to land on catches him just as well, for nothing.
    // One he can still steer to counts too: as long as he's above it, the fall isn't lost.
    if (this.arenaKill === undefined && p.y < p.safe.y - 9) for (const d of STEER) { const g = this.T.ground(p.x + d, p.y, .5); if (g && g.y > p.safe.y - 20 && !(this.tide && g.y < this.tide.y)) { this.kill = Math.min(this.kill, g.y - 1.5); break; } }
    if (p.y < this.kill) reel(this);
    if (this.tide && !this.won) {
      const t = this.tide;
      t.y = Math.min(t.max ?? Infinity, t.y + (t.v + Math.max(0, p.y - t.y - 20) * .35) * dt);
      if (p.y < t.y - .1 && p.st !== 'recover' && p.st !== 'down') {
        if (!(t.spare > 0)) this.hurt(1, p.x, p.y - 1, 'tide');   // spare: it has just had him, and only throws him
        if (p.st !== 'down') { p.vy = 25; p.cutable = false; p.on = null; p.st = 'air'; p.air = 1; p.airDash = 1; p.y = t.y; p.hurtT = 0; }   // letting go of jump doesn't cut it short
      }
    }
  }

  // Diagnosis cools slowly, faster the higher it is. Playing well outruns it.
  temper(dt) {
    this.chainT -= dt;
    if (this.chainT <= 0) this.chain = 0;
    const before = this.lastD ?? 0;
    this.heat = Math.max(0, this.heat - dt * (.006 + this.heat * .006));
    if (this.diagnosis !== before) { this.emit('diagnosis', { level: this.diagnosis, up: this.diagnosis > before }); this.lastD = this.diagnosis; }
    if (this.mutate > 0) { this.mutate -= dt; if (this.mutate <= 0) this.emit('mutateEnd'); }
    for (const k in this.immune) this.immune[k] = Math.max(0, this.immune[k] - dt * .018);
    // Four seconds with nothing but a dead gun, and a cell shakes loose above him. In a
    // boss fight there may be nothing small to kill for one.
    this.strandT = this.stranded ? (this.strandT || 0) + dt : 0;
    if (this.strandT > 4 && this.time > (this.gift || 0) && !this.over) { this.gift = this.time + 8; dropCell(this, this.p.x + this.p.dir * 2.5, this.p.y + 7, '?', { life: 14 }).seek = true; }
    if (this.adapted) { this.adaptT -= dt; if (this.adaptT <= 0) { this.immune[this.adapted] = 0; this.adapted = null; this.emit('adaptEnd'); } }
  }

  // Nobody should be stuck on a boss for an evening. Every loss to one makes our
  // shots bite 10% deeper into it, up to three times. Never said out loud.
  // (The Hand does the same with its own health.)
  get foe() { return this.boss?.k || (this.duel ? 'killer' : null); }
  mercy() { const n = this.flags.lost?.[this.foe] || 0; return this.foe === 'hand' ? 1 : 1 / Math.max(.7, 1 - n * .1); }
  // Something of ours touched something of theirs.
  strike(f, dmg, els, at) {
    if (f.dead || f.ghost) return 0;
    let k = 1, shrug = false;
    if (f.resist) { const n = [...els].filter(e => e === f.resist).length / els.length; if (n) { k = n === 1 ? (this.stranded ? .45 : .22) : .55; shrug = n === 1; } }
    if (this.mutate > 0) k *= 2;
    if (f.part || f.k === 'part' || f.duel) k *= this.mercy();
    if (f.guard && !at.rail && f.guard(this, f, at, els, dmg)) { this.emit('ping', { x: at.x, y: at.y, vx: at.vx || 0, vy: at.vy || 0, f }); return 0; }
    if (f.soak) { k *= f.soak; shrug ||= !!f.proof; }   // thick skin: this much of it gets through
    const hurt = dmg * k;
    f.hp -= hurt; f.flash = .09; f.hitT = 0;
    f.lastHit = { x: at.x, y: at.y, vx: at.vx || 0, vy: at.vy || 0, els };
    this.emit('hit', { x: at.x, y: at.y, vx: at.vx || 0, vy: at.vy || 0, els, dmg: hurt, shrug, f, k: at.k });
    for (const e of els) this.learn(e, hurt / els.length);
    if (f.onHit) f.onHit(this, f, hurt, at);
    if (f.hp <= 0 && !f.dead) this.slay(f, els);
    return hurt;
  }
  slay(f, els = 'R') {
    f.dead = true;
    this.kills++; this.chain++; this.chainT = 2.4;
    const pts = (f.points || 100) * Math.min(8, this.chain) * (1 + this.diagnosis);
    this.score += pts;
    this.heat = Math.min(3.99, this.heat + (f.heat || .05) * (1 + Math.min(1, this.chain * .08)));
    this.emit('kill', { x: f.x, y: f.y + (f.h || 1) * .5, f, k: f.k, els, pts, chain: this.chain });
    if (f.onDie) f.onDie(this, f);
    if (f.cell) dropCell(this, f.x, f.y + f.h * .5, f.cell);
    // Down to the one cell it's immune to: the first thing you kill anyway brings a new one.
    else if (this.stranded && !f.part && this.time > (this.gift || 0)) { this.gift = this.time + 8; dropCell(this, f.x, f.y + f.h * .5, '?', { vy: 9, life: 14 }).seek = true; }
  }
  // One cell left, and it's the one the titan has antibodies for.
  get stranded() { return !!this.adapted && this.cells.length === 1 && this.cells[0] === this.adapted; }
  // The titan studies whatever you hurt it with most.
  learn(el, amount) {
    this.used[el] += amount;
    // Not before you've held two cells once: until then there's nothing you could do about it.
    if (this.adapted || !(this.flags.two ||= this.cells.length > 1)) return;
    if (this.boss?.k === 'face' && this.boss.hp < this.boss.max * .15) return;   // too late to learn anything
    this.immune[el] += amount / 260;
    if (this.immune[el] >= 1 && this.level.adapts !== false) {
      this.adapted = el; this.adaptT = 26;
      for (const k in this.immune) this.immune[k] *= .3;
      this.emit('adapt', { el });
    }
  }
  regun() {
    const was = this.gun.key, key = gunKey(this.cells); if (this.cells.length > 1) this.flags.two = true;
    if (key === was) return;
    if (this.adapted && was.includes(this.adapted) && !key.includes(this.adapted)) {
      this.mutate = 6; this.adaptT = Math.min(this.adaptT, 10); this.emit('mutate', {});
    }
    this.gun = { key, t: .05, heat: 0, charge: 0 };
    this.emit('gun', { key, was });
  }

  // The boss is dying: from here on RIG has won, whatever is still in the air. Not
  // for ever, though: a boss may stay on the books after it's done.
  get beaten() {
    const b = this.boss; if (!b || !(b.hp <= 0 || b.f?.st === 'dying')) return false;
    if (this.fell?.b !== b) this.fell = { b, t: this.time };
    return this.time - this.fell.t < 14;
  }
  hurt(n, x, y, why) {
    const p = this.p;
    if (p.st === 'down' || this.won) return false;
    if (why !== 'fall' && (p.grace > 0 || p.st === 'recover')) return false;
    if (this.god) { p.grace = .5; return false; }
    if (this.beaten || this.flags.still) return false;   // still: the walk to the ear costs nothing
    p.hp -= n; p.grace = TUNE.grace; this.hits++;
    this.heat = Math.max(0, this.heat - .55); this.chain = 0;
    const away = Math.sign(p.x - x) || -p.dir;
    if (why !== 'fall') { p.st = 'air'; p.stT = 0; p.on = null; p.hurtT = TUNE.hurtTime; p.vx = away * 8; p.vy = 9; p.h = 1.7; p.crouch = false; }
    this.stop = .07;
    this.emit('hurt', { x: p.x, y: p.y + .9, why, hp: p.hp });
    if (this.cells.length > 1 && why !== 'fall') {
      const el = this.cells.shift();
      dropCell(this, p.x, p.y + 1.4, el, { vx: away * -5, vy: 13, loose: true });
      this.regun();
    }
    if (p.hp <= 0) { p.hp = 0; p.st = 'down'; p.stT = 0; p.vx = away * 7; p.vy = 12; this.over = { t: this.time, why }; if (this.foe) { const l = this.flags.lost ||= {}; l[this.foe] = (l[this.foe] || 0) + 1; } this.stop = .16; this.emit('down', { x: p.x, y: p.y, why }); }
    return true;
  }
  heal(n) { this.p.bare = false; this.p.hp = Math.min(TUNE.armor, this.p.hp + n); }

  // Clear sight between two points: no block, and not round a corner.
  sees(x0, y0, x1, y1) { return !this.path.bendBetween(x0, x1) && !this.T.ray(x0, y0, x1, y1); }
  // Where RIG will come down if nothing changes. Enemies aim at this.
  landing(max = 1.2) {
    const p = this.p;
    if (p.on || p.st === 'cling' || p.st === 'rungs' || p.st === 'hang') return { x: p.x + p.vx * .25, y: p.y, t: 0 };
    let x = p.x, y = p.y, vy = p.vy;
    for (let t = 0; t < max; t += .04) {
      const ny = y + vy * .04; x += p.vx * .04; vy = Math.max(vy - 62 * .04, -27);
      if (vy < 0) { const g = this.T.ground(x, y, .05); if (g && g.y >= ny) return { x, y: g.y, t }; }
      y = ny;
    }
    return { x, y, t: max };
  }
  dist(o) { return hypot(o.x - this.p.x, o.y + (o.h || 0) * .5 - this.p.y - .9); }
  shake(x, y, power) { this.emit('shake', { x, y, power }); }
  burst(x, y, r, dmg, els, o = {}) {
    this.emit('boom', { x, y, r, els, size: o.size || (r > 5 ? 'l' : r > 2.4 ? 'm' : 's'), ...o });
    for (const f of this.foes) {
      if (f.dead) continue;
      const d = hypot(f.x - x, f.y + f.h * .5 - y) - Math.max(f.w, f.h) * .4;
      if (d < r && !this.path.bendBetween(x, f.x)) this.strike(f, dmg * (1 - .5 * clamp(d / r, 0, 1)), els, { x: f.x, y: f.y + f.h * .5, vx: (f.x - x) * 6, vy: 6, blast: true, bx: x, by: y });
    }
    for (const b of this.T.blocks) if (b.live && b.hp && x > b.x0 - r && x < b.x1 + r && y > b.y0 - r && y < b.y1 + r) this.crack(b, dmg);
  }
  // Whatever can be broken gives way to every gun. Some of them seek, hover or skip and never
  // touch a wall, so a wall you keep firing at from close by loses a quarter each second that
  // your gun hasn't done as much by itself.
  wear(dt) {
    const p = this.p, w = this.worn; if (!this.gun.firing) return;
    if (w && w.b.live && (w.t += dt) < 1) return;
    if (w && w.b.live && w.hp - w.b.hp < w.full * .2) this.crack(w.b, w.full * .25);
    const e = eye(p), hit = this.T.ray(e.x, e.y, e.x + Math.cos(p.aim) * 9, e.y + Math.sin(p.aim) * 9), b = hit && !(hit.o?.hp > 0) ? beside(this, hit.x, hit.y)?.o : hit?.o;
    this.worn = b?.live && b.hp > 0 && b.hp < 1e6 ? { b, t: 0, hp: b.hp, full: b.full ||= b.max || b.hp } : null;
  }
  crack(b, dmg) {
    if (b.lock !== undefined) return this.locks[b.lock].hit();
    b.hp -= dmg; b.flash = .08;
    if (b.hp <= 0) { b.live = false; this.emit('break', { b, x: (b.x0 + b.x1) / 2 + b.px, y: (b.y0 + b.y1) / 2 + b.py }); }
    else this.emit('chip', { b });
  }
  addFoe(k, x, y, o) { return addFoe(this, k, x, y, o); }
  eye() { return eye(this.p); }
  // What a player can already see coming from the boss at (x, y), t seconds from now: 0 safe, 1 hit.
  peril(x, y, t) { const K = BOSSES[this.boss?.k]; return Math.max(K?.danger ? K.danger(this, this.boss, x, y, t) : 0, this.level.danger?.(this, x, y, t) || 0); }
  // Where a sensible player would stand in this fight right now, if the boss has a view on that.
  post() { return BOSSES[this.boss?.k]?.stand?.(this, this.boss) || this.level.stand?.(this) || null; }
  startBoss(k, o) { this.boss = BOSSES[k].start(this, o || {}); this.boss.k = k; this.emit('boss', { k }); }
}
