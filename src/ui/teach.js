import { glyph, turn as way } from './glyphs.js';
import { save } from './save.js';
import { el } from './dom.js';
import { ahead } from '../sim/brain.js';
import { left } from './offer.js';
import * as cells from '../sim/cells.js';
import { cell as half } from './hud.js';
import { Berth } from './room.js';

// One key and one word, the first time it would help. One hint at a time, up long
// enough to read and to try, and never while RIG is taking a beating. Gone once
// it's been used, and never shown to anyone who worked it out alone.
//
// done: the event that proves it. word: what the key is for. max: give up after
// this long, however many times it came and went, and leave it a while. at: 'cell' hangs by the capsule, not by RIG.
// Throwing a dead cell isn't here: the corner says so, and one key gets one prompt.
const LESSONS = {
  finger: {},
  shake: { word: 'SHAKE IT OFF' },            // a wing on RIG's back: the dash key throws it. Comes back every time one holds on
  rail: { word: 'NOT THIS WAY' },             // leaning on the railing of a dead end. Never learnt either
  bomb: { word: 'THROW IT', done: 'purge', max: 9 },   // a crowd, and a full gun: half of it is a bomb. With a picture of the half that would fly
  kick: { word: 'KICKS YOU UP', max: 7 },     // FLAK: a shot straight down throws him, a third jump. After a single one it gets him no higher than a double jump
  under: { word: 'DUCK', done: 'wyrmUnder' }, // the Wyrm's broken ribs: until he's been under one, or shot one off
  // BRITTLE. A hump comes down the road: nothing the first time, it explains itself; JUMP once it has thrown him. The arm falls, and he takes it
  // for a film: RUN. Two pieces of a ring: SLIDE for the second, if the first has caught him. None of them is ever learnt: they belong to the place.
  hump: { word: 'JUMP' }, flee: { word: 'RUN' }, hoop: { word: 'SLIDE' },
  move: { word: 'RUN' },
  climb: { word: 'CLIMB', done: 'climb' },
  wall: { word: 'CLIMB', max: 9 },            // a lesson of its own: whoever took the ladder first was never told that he can climb a wall
  jump: { word: 'JUMP', done: 'jump' },
  spin: { word: 'DOUBLE JUMP', done: 'spin', max: 9 },
  drop: { word: 'DROP DOWN', done: 'drop', max: 9 },
  fire: { word: 'FIRE', done: 'fire' },
  cell: { word: 'SHOOT TO CHANGE' },          // what to do, not what happens: "change cell" read as "click to swap"
  dash: { word: 'DASH', done: 'dash', max: 4 },
  // Three he can do without. Each once in a lifetime, where it would help, and never two in the same minute.
  slide: { word: 'SLIDE', done: 'slide', max: 5 },
  dive: { word: 'LAND ON IT', max: 6 },
  leap: { word: 'LONG JUMP', max: 6 },
};
const EXTRA = new Set(['slide', 'dive', 'leap', 'kick']), APART = 60, READ = 1.5, TRIES = 2, FIRST = 100;   // seconds between any two; up this long, it's been read and never comes back; how often one may be cut short; how long the others let SLIDE go first
const LOST = 8;   // seconds of standing still, after the Face
const URGENT = ['under', 'hump', 'flee', 'hoop'];   // these can't wait for calm: there's a second or two to act on them
const NOW = new Set(['finger', 'shake', 'rail', 'drop', ...URGENT]);   // true this second or not at all
const ORDER = Object.keys(LESSONS), DONE = Object.fromEntries(ORDER.filter(k => LESSONS[k].done).map(k => [LESSONS[k].done, k]));
const UP = 5.4, HOLD = 3.5, REST = 2, SNOOZE = 25, BEATEN = 1.6, GRIP = .6, LEAN = 1, LINGER = 3;
// Hints that send him forward, and how far ahead a railing silences them, in metres.
const PUZZLED = 8;   // seconds before a gate he hasn't understood is explained, even to somebody who has shot a cell before (sim/lock.js)
const FORWARD = { move: 14, jump: 5, spin: 5 };

export class Teach {
  // Start over: every lesson counts as new, this minute.
  again() { this.pokes = this.hurts = this.blows = 0; this.drop(.4); this.snooze = {}; this.up = {}; this.tries = {}; this.wait = 0; this.quiet = 0; if (this.input.touch?.ghosts) this.input.touch.ghosts.t = 0; }
  constructor(root, input) { this.berth = new Berth(); this.input = input; this.box = el('teach'); root.append(this.box); this.k = null; this.thrown = false; this.pokes = 0; this.hurts = 0; this.blows = 0; this.tries = {}; this.wait = 0; }
  enter(run) {
    this.drop(0); this.fused = -99; this.still = 0; this.need = {}; this.snooze = {}; this.up = {}; this.quiet = 1.2; this.fell = false; this.pinch = null; this.off = !!run.level.noTeach; this.held = this.lean = 0; this.nest = { x: 0, y: 0, t: 0 }; this.spot = { o: null, t: 0, all: 0, back: 0, up: 0, need: null, asked: null }; this.covered = false; this.rails = run.T.blocks.filter(b => b.look === 'rail');
  }
  // Put the hint away. rest: seconds before another may come up.
  drop(rest) { this.k = null; this.age = this.lost = 0; this.step = null; this.rest = rest; this.need = {}; this.box.className = 'teach'; this.input.touch?.point(null); }

  event(e, run) {
    if (e.type === 'hurt') { this.hurts++; this.blows = Math.min(4, this.blows + 1); }
    if (e.type === 'reel' && !this.railing(run.p.safe || run.p, 0, 5)) this.fell = true, this.fall = 30;   // off a dead end, jumping higher is no answer
    // One change by a stray shot teaches nobody. With the hint up it counts.
    if (e.type === 'cycle' && (this.k === 'cell' && this.age > .3 || ++this.pokes > 4)) this.learnt('cell');
    if (e.type === 'fuse') this.fused = run.time;
    if (e.type === 'fire' && e.quiet) return;
    if (e.type === 'fire' && e.k === 'flak' && Math.sin(e.a) < -.8) this.learnt('kick');
    if (e.type === 'spin' && this.clung) return this.learnt('shake');   // that was the dash key, not a second jump
    if (e.type === 'spin' || e.type === 'kick') this.learnt('jump');   // off a wall or in mid-air: he has found the key. Only a jump from the floor used to count, and JUMP stayed with him for 15 s at the Face
    if (e.type === 'spin') this.spun = (this.spun || 0) + 1;   // twice by himself: he knows. Then it only comes back if he keeps falling short
    if (e.type === 'slide') save.told(1); if (e.type === 'rigDive') save.told(2);
    if (e.leap === 'dash') this.learnt('leap');
    if (e.type === 'stomp' && e.side === 0) this.learnt('dive');   // on to something: into the deck proves nothing
    if (e.type === 'wyrmCrown') this.learnt('under');
    if (e.type === 'climb' && run.p.st === 'cling') this.learnt('wall');
    if (DONE[e.type]) this.learnt(DONE[e.type]);
  }
  learnt(k) {
    if (save.taught[k] && this.k !== k) return;
    save.taughtOne(k);
    if (this.k === k) { this.drop(REST); this.box.className = 'teach on hit'; this.gone = .5; }
  }

  // The railing at the end of this floor, on that side of him (0: either), if it's this close.
  railing(p, d, r) { return this.rails.find(b => { const x = b.x0 - p.x; return Math.abs(x) < r && x * d > -.6 && Math.abs(b.y0 - p.y) < 1.5 + Math.abs(x) * .3; }); }
  // Nor for a key that does nothing here, however long the hint has been up: under a low roof he ducks by himself and can't
  // slide, and a dash at a wall or over an edge is the wrong advice. A newcomer held both keys under RASH's valve, and one dashed off a ledge.
  closed(run, k) {
    if (run.level.up && k !== 'shake') return true;   // up here the picture says it all: DROP DOWN led into a mouth, DASH had nothing to dash over. Only what sits on his back he can't guess
    if (k === 'fire' && (run.level.first?.st === 'tell' || run.level.first?.st === 'run')) return true;   // the hump settles it
    if ((run.boss || run.duel) && (k === 'jump' || k === 'spin')) return true;   // in a fight he looks at the other one
    const p = run.p, s = Math.abs(p.vx) > 1 ? Math.sign(p.vx) : p.dir; if (k === 'slide' && p.on) return !level(run.T, p, s, 3) || roofed(run.T, p, s); if (k === 'dash' && p.on) return !level(run.T, p, s, 4.5);
    // Nowhere to run: in a small boat above a row of teeth it said D RUN, and a newcomer did. Another ran off RASH's first ledge: there JUMP comes first.
    if (k === 'move' && p.on && (!level(run.T, p, 1, 4.5) || !save.taught.jump && this.gap(run))) return true;
    return FORWARD[k] && this.railing(p, k === 'move' ? 1 : Math.abs(p.vx) > 1 ? Math.sign(p.vx) : p.dir, FORWARD[k]);
  }
  // He stands there, and the next thing on his way is a jump, close by.
  gap(run) { const n = this.still > 1.6 && ahead(run, 1)[0]; return !!n && n.kind === 'jump' && Math.abs(n.fx - run.p.x) < 9; }
  // Is this what the way on asks for, right here, and does he keep ending up where he was? One lucky press long
  // ago proves nothing, so this comes even when it counts as learnt. It only takes a little longer then.
  nowhere(run, k) {
    const p = run.p, T = run.T, S = this.spot, was = save.taught[k]; if (this.k === k) return S.need === k && (!p.on || p.on === S.o);
    // Ducking on a floor he could drop through: he's asking. In a ring he's asking for the cell.
    if (k === 'drop' && run.cells.length > 1 && run.pickups.some(c => !c.heal && cells.inReach(p, c))) return false;
    if (k === 'drop' && this.duck > (was ? 1.2 : .6)) { S.need = S.last = k; return true; }
    S.need = null; if (!p.on || p.on.mv || p.on !== S.o || S.asked === p.on || run.boss || run.duel) return false;   // mv: who rides a wheel or a lift for eight seconds isn't lost
    if (!(was ? S.all > 9 && S.back > 2 || S.t > 9 && !(k === 'spin' && this.spun > 1) : S.all > 3 && S.back > 0 || S.t > 4)) return false;
    const n = ahead(run, 1)[0]; if (!n || k === 'spin' && Math.abs(n.fx - p.x) > 6) return false;
    const need = n.kind === 'jump' && (n.y - p.y > 3.6 || n.y - p.y > -1 && Math.max(n.x0 - n.fx, n.fx - n.x1) > 5.5) ? 'spin' : n.y < p.y - 1.2 && thin(run) && !upward(T, p) ? 'drop' : null;
    if (need === k) S.need = S.last = k; return need === k;
  }
  // The ghost thumbs are saying it already.
  told(k) { const G = this.input.scheme === 'touch' && this.input.touch?.ghosts; return !!G && (k === 'move' && G.showing('stick') || k === 'fire' && G.showing('fire')); }
  // Which lesson does this moment call for? Each returns true while it applies.
  wants(run, k) {
    const p = run.p, T = run.T, d = p.dir, foes = run.foes.filter(f => f.shy !== true), close = r => foes.some(f => !f.dead && !f.ghost && Math.hypot(f.x - p.x, f.y - p.y) < r);
    if (this.closed(run, k) || k !== 'shake' && this.told(k)) return false;
    if (k === 'finger') return this.pinch !== null && run.boss.t - this.pinch > 6 && !!ramp(run.boss);
    if (k === 'shake') return this.clung && (!save.taught.shake || this.held > GRIP);
    if (k === 'bomb') { // five of them to begin with, three to go on. Not while the gun is new: first he gets to see what it does
      if (run.cells.length < 2 || !(save.taught.fuse > 1) || run.time - (this.fused ?? -99) < 9 || run.boss || run.duel || foes.filter(f => !f.dead && !f.ghost && !f.part && !f.armor && Math.hypot(f.x - p.x, f.y - p.y) < 11 && run.sees(p.x, p.y + 1.2, f.x, f.y + f.h * .5)).length < (this.k === k ? 3 : 5)) return false;
      const c = [...run.cells]; this.toss = cells.spare({ cells: c, adapted: run.adapted }); return true;
    }
    if (k === 'kick') { // he's had it for a moment, it's quiet, and there's something up there that only this shot reaches. The level says where
      const K = run.level.kick; return !!K && p.x > K[0] && p.x < K[1] && Math.abs(p.y - K[2]) < 1 && run.gun.key === 'RB' && !!p.on && !!save.taught.jump && !run.boss && !run.duel && !run.level.hurry && run.time - (this.fused ?? -99) > 2.5 && !foes.some(f => !f.dead && !f.ghost && !f.den && !f.asleep && Math.hypot(f.x - p.x, f.y - p.y) < (this.k === k ? 5 : 7)) && !run.bolts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 8) && !T.ray(p.x, p.y + 1, p.x, p.y + 6);
    }
    if (k === 'rail') return this.lean > 0 && (this.lean > LEAN || this.k === k);
    if (k === 'under') return !save.taught.under && !!run.boss?.low && !!p.on;
    if (k === 'hump') { const H = run.level.first; return this.thrown && !!p.on && H?.st === 'run' && !H.hit && H.at > p.x - .5 && H.at - p.x < 8; }
    if (k === 'flee') return run.level.fall?.stage === 'throw' && !!p.on && this.still > .5;
    if (k === 'hoop') { const H = run.level.fall?.hoops, b = H?.hits < 2 && H.list?.find(h => !h.hit && (h.st === 'tell' || h.st === 'on') && h.x > run.p.x - 1); return !!b && (b.st === 'on' || H.t > .9); }
    if (k === 'move') return this.still > 1.6 && p.on && !run.boss && !run.duel;   // whoever stands still in a fight has a reason
    if (k === 'climb') return p.on && !!ladder(T, p) || p.st === 'rungs';
    if (k === 'wall') { // too tall to jump, right there
      if (p.on && ladder(T, p)) return false;
      for (const s of [d, -d]) { const b = T.solid(p.x + s * 1.3, p.y + 1); if (b && !b.slick && b.y1 + b.py - p.y > 3.8) { this.side = s; return true; } }
      return p.st === 'cling';
    }
    if (k === 'jump') { if (!p.on) return this.k === k; const gap = !below(T, { x: p.x + d * 1.6, y: p.y + .6 }, 1.6), wall = T.solid(p.x + d * .9, p.y + .5), up = T.ground(p.x, p.y + 4.6, 0); return (this.still > 2.2 && up && up.y > p.y + 1) || (p.wall && wall) || (gap && run.time > 1) || this.gap(run); }
    if ((k === 'spin' || k === 'drop') && this.nowhere(run, k)) return true;
    if (k === 'spin') return save.taught.jump && (p.on ? this.fell || high(T, p) : this.k === k);
    if (k === 'drop') return !(run.cells.length > 1 && run.pickups.some(c => !c.heal && cells.inReach(p, c))) && save.taught.jump && this.nest.t > LINGER && !!p.on && !p.on.mv && under(run, this.k === k ? 9 : 5);
    if (k === 'fire') return foes.some(f => !f.dead && !f.ghost && Math.hypot(f.x - p.x, f.y - p.y) < 13 && run.sees(p.x, p.y + 1.2, f.x, f.y + f.h * .5));
    if (k === 'cell') { const c = this.k === k && run.pickups.includes(this.cap) ? this.cap : run.pickups.find(c => c.cap && !c.heal && !(c.lock && c.lock.t < PUZZLED) && Math.hypot(c.x - p.x, c.y - p.y) < 12); this.cap = c; return !!c && !cells.settled?.(run, c) && !close(this.k === k ? 9 : 17) && Math.hypot(c.x - p.x, c.y - p.y) < 14 && run.sees(p.x, p.y + 1.2, c.x, c.y); }
    if (EXTRA.has(k)) {
      if (!save.taught.jump || !save.taught.spin || run.duel || run.boss || run.level.hurry || run.flags.quiet) return false;   // quiet: after the duel he looks for the way up, and SLIDE sent him along the floor
      // Up already? Only as long as there's something to do it to, here.
      if (this.k === k) { const M = this.mark; return !!M && Math.hypot(p.x - M.x, p.y - M.y) < (k === 'slide' ? 40 : 9) && (k === 'dive' ? !!M.f && !M.f.dead && M.f.y < p.y + 1 : k === 'leap' || !!p.on); }
      if (k !== 'slide' && !save.taught.slide && this.able < FIRST || k === 'leap' && !save.taught.dive && this.able < FIRST * 2) return false;   // in this order, unless one never gets its chance
      const small = f => !f.dead && !f.ghost && !f.part && !f.duel && !f.armor && f.k !== 'killer' && (f.w || 1) <= 1.5;
      if (k === 'slide') { // room, a run, and nothing that needs his attention. Somebody small far enough ahead is welcome
        const s = Math.sign(p.vx); if (!p.on || Math.abs(p.vx) < 8.5 || run.time < 2.5 || run.bolts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 10)) return false;
        if (foes.some(f => !f.dead && !f.ghost && Math.hypot(f.x - p.x, f.y - p.y) < 10 && !(small(f) && (f.x - p.x) * s > 6)) || !level(T, p, s, 14)) return false;
        const n = ahead(run, 1)[0]; return !n || (n.x - p.x) * s > 0;   // whoever tries it goes on sliding and running: never off an edge, never back the way he came
      }
      if (k === 'dive') { // on to somebody, or it explains nothing. From a floor that holds, with nobody else about
        if (!firm(p.on) || run.bolts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 10)) return false;
        this.under = foes.find(f => small(f) && Math.abs(f.x - p.x) < 6 && drops(T, p, f)); return !!this.under && !foes.some(f => f !== this.under && !f.dead && !f.ghost && Math.hypot(f.x - p.x, f.y - p.y) < 8);
      }
      return this.fall > 0 && !!p.on && wide(T, p);
    }
    if (k === 'dash') return this.hurts > 0 && !!p.on && (close(16) || run.bolts.length > 0);     // after a hit, once there's room to think. And room to dash: see closed()
  }

  // at: RIG on screen. screen(x, y): anything else.
  frame(run, dt, at, screen, u) {
    const p = run.p, b = run.boss, d = p.dir;
    // One knock hides a hint for a moment. A real beating, for a good while longer.
    this.blows = Math.max(0, this.blows - dt * .16); this.quiet = p.hurtT > 0 ? BEATEN * Math.max(1, this.blows) : Math.max(0, this.quiet - dt); this.rest = Math.max(0, this.rest - dt); this.gone = Math.max(0, (this.gone || 0) - dt);
    this.still = Math.abs(p.vx) + Math.abs(p.vy) < 1 ? this.still + dt : 0;
    if (save.taught.jump && save.taught.spin) this.able = (this.able || 0) + dt;   // has the basics
    this.wait = Math.max(0, this.wait - dt); this.fall = Math.max(0, (this.fall || 0) - dt); for (const k in this.snooze) this.snooze[k] -= dt;
    for (const k in this.up) if (k !== this.k) this.up[k] = Math.max(0, this.up[k] - dt * LESSONS[k].max / SNOOZE);   // seconds it's been read lately
    // How long he's been about the same few metres of floor. On his way up, never long.
    const n = this.nest, up = p.st === 'cling' || p.st === 'rungs' || p.st === 'hang';
    if (up || p.on && (Math.abs(p.x - n.x) > 5 || Math.abs(p.y - n.y) > 1.2)) Object.assign(n, { x: p.x, y: p.y, t: 0 }); else if (p.on) n.t += dt;
    // The ledge he's on, how long, and how often he left it in vain.
    this.duck = p.crouch && !(p.slide > 0) && thin(run) ? (this.duck || 0) + dt : p.on ? 0 : this.duck;
    const S = this.spot; S.all += dt; if (p.on && p.on !== S.o) Object.assign(S, { o: p.on, t: 0, all: 0, back: 0, up: 0, need: null }); else if (p.on) { S.t += dt; if (S.up > 1.8) S.back++; S.up = 0; } else if (S.o) S.up = Math.max(S.up, p.y - S.y || 0); if (p.on) S.y = p.y;
    if (run.level.first?.hit) this.thrown = true;
    this.clung = run.foes.some(f => f.st === 'latch' && !f.dead); this.held = this.clung ? this.held + dt : 0;
    this.lean = p.on && p.wallO?.look === 'rail' ? Math.min(LEAN + .5, this.lean + dt) : Math.max(0, this.lean - dt * 2);
    if (!save.taught.move && Math.abs(p.vx) > 6) this.learnt('move');
    // The Hand's last phase is won by running up its finger. Six seconds to see it alone.
    if (b?.k === 'hand' && b.phase === 'pinch') { this.pinch ??= b.t; if (b.aboard) this.learnt('finger'); } else this.pinch = null;

    if (run.flags.still && !run.ending && !this.mute) return this.farewell(run, at, dt);
    if (this.off || this.mute || hushed(run) || run.hush > 0 && !this.wants(run, 'hoop') || (shy(run) || this.busy || this.row && (this.k ? this.k !== 'cell' : this.gone > 0)) && !this.clung) { if (this.k || this.gone) this.drop(1); this.gone = 0; this.box.className = 'teach'; return; }
    // Out of sight while he's being hit, but it's the same hint that comes back.
    // The one lesson that can't wait for calm: there's a second and a half to act on it.
    if (this.k !== 'shake' && this.wants(run, 'shake')) { this.drop(0); this.k = 'shake'; }
    else if (this.k !== 'shake' && !URGENT.includes(this.k) && URGENT.some(k => this.wants(run, k))) { const k = URGENT.find(k => this.wants(run, k)); this.drop(0); this.k = k; }
    else if (this.k !== 'shake' && this.k !== 'rail' && this.wants(run, 'rail')) { this.drop(0); this.k = 'rail'; }
    const calm = (this.quiet <= 0 && !this.covered || (this.k === 'shake' || URGENT.includes(this.k)) && p.hurtT <= 0) && p.st !== 'down' && p.st !== 'recover', L = LESSONS[this.k];
    if (EXTRA.has(this.k) && !calm) this.drop(REST);   // these don't come back after a knock
    if (this.k && !(NOW.has(this.k) && !this.wants(run, this.k)) && !this.closed(run, this.k)) {
      if (calm && !this.berth.dim) { this.age += dt; if (EXTRA.has(this.k) && this.age > READ) save.taughtOne(this.k); if (L.max) this.up[this.k] = (this.up[this.k] || 0) + dt; }
      this.lost = this.wants(run, this.k) ? 0 : this.lost + dt;
      if (L.max && this.up[this.k] > L.max) { this.snooze[this.k] = SNOOZE; this.up[this.k] = 0; this.drop(REST); }
      else if (this.age > HOLD && this.lost > .4) this.drop(REST);
      else if (this.k === 'dive' && (!this.mark?.f || this.mark.f.dead)) this.drop(REST);
      else if (this.k === 'cell' && !run.pickups.includes(this.cap)) this.drop(REST);   // the ring is gone: nothing left to do it with. This comes first, the next one asks the ring
      else if (this.k === 'cell' && cells.settled?.(run, this.cap)) this.drop(.3);   // that close it stays what it is
      else if (this.k === 'cell' && this.lost > .5) this.drop(.3);     // a fight: not now
      else if (this.age > HOLD && calm) { // something is in the way now, and this isn't it
        const k = ORDER.slice(0, ORDER.indexOf(this.k)).find(k => !save.taught[k] && this.wants(run, k)); if (k) this.drop(.4);
      }
    } else if (this.k) this.drop(0);
    if (!this.k && calm && this.rest <= 0 && !this.gone) for (const k of ORDER) {
      if (this.row && k !== 'cell' && k !== 'shake') continue;   // a bubble he can simply take, and what it would make of his gun: that comes first (ui/offer.js)
      if (save.taught[k] && !((k === 'spin' || k === 'drop') && this.nowhere(run, k)) && !(k === 'cell' && run.locks.some(q => !q.open && q.t > PUZZLED)) || this.snooze[k] > 0 || EXTRA.has(k) && (this.wait > 0 || this.tries[k] >= TRIES)) continue;
      this.need[k] = this.wants(run, k) ? (this.need[k] || 0) + dt : 0;
      if (this.need[k] > (k === 'cell' ? 1 : EXTRA.has(k) ? .1 : .35)) { if (EXTRA.has(k)) { this.wait = APART; this.tries[k] = (this.tries[k] || 0) + 1; this.side = Math.sign(p.vx) || d; this.mark = { x: p.x, y: p.y, f: this.under }; } if (this.spot.need === k) { this.spot.asked = p.on; this.snooze[k] = 30; } this.k = k; this.age = this.lost = 0; this.step = null; break; }
    }

    if (!this.k) { if (!this.gone) this.box.className = 'teach'; }
    else if (!calm) { this.box.className = 'teach'; this.step = null; this.input.touch?.point(null); }
    else {
      const step = this.k === 'finger' ? (p.on || !this.step ? aboard(p, ramp(b)) : this.step) : this.k === 'rail' ? onward(run, this.railing(p, 1, 3)) : this.k;
      if (step !== this.step) { this.step = step; this.draw(this.k, step); this.w = this.box.firstChild.offsetWidth; }
    }
    const it = this.k === 'cell' ? this.cap : this.k === 'dive' && this.mark?.f ? { x: this.mark.f.x, y: this.mark.f.y + (this.mark.f.h || 1) * .5 } : null, q = it && screen ? screen(it.x, it.y) : at;
    if (q !== at) { // the crosshair stays on what it's about, and its size, even if the words can't
      const s = this.box.style; s.setProperty('--m', Math.abs(screen(it.x, it.y + 1).y - q.y).toFixed(1) + 'px'); s.setProperty('--dy', Math.min(0, q.y - innerHeight * .1).toFixed(1) + 'px');
    }
    if (this.k) {
      const B = this.berth; this.x = q.x; this.y = Math.max(innerHeight * .1, q.y); this.side = it ? left(p, it, q, this.side, Math.max(200, innerWidth * .21)) : q.x > innerWidth * .72;
      B.settle(run, dt, screen, i => this.area(u, i), this.k !== this.shown); this.flip = this.side !== !!(B.i & 1); this.box.classList.toggle('left', this.flip); this.box.classList.toggle('up', B.i > 1); this.box.classList.toggle('dim', B.dim);
    }
    this.shown = this.k;
    if (this.k || this.gone) this.box.style.transform = `translate(${this.x.toFixed(1)}px,${this.y.toFixed(1)}px)`;
  }

  // Out of the way of the titan's words. It comes back when they've gone.
  cover(on) { this.covered = on; if (on) { this.box.className = 'teach'; this.step = null; } }
  // Where the words are, in pixels, or would be in another of its places (room.js). u: one rem.
  area(u, i = this.berth.i) { const it = this.k === 'cell' || this.k === 'dive', w = this.w || 18 * u, d = (it ? 4.6 : 2.6) * u, l = this.k === 'last' ? this.flip : this.side !== !!(i & 1), y = this.y + (it ? 1.7 : -4.8) * u - (i & 2 ? UP * u : 0); return { left: l ? this.x - d - w : this.x + d, right: l ? this.x - d : this.x + d + w, top: y - .3 * u, bottom: y + 3 * u }; }
  // After the Face there's nothing left to teach. Only if he stands there for long: the one key that goes on, and no word.
  farewell(run, at, dt) {
    // Under the last eye the way on is up, and out of sight. Four seconds down there, standing or running the wrong way, and it's pointed out until he's on it.
    const w = run.face?.way?.[0]?.f, under = w && !run.flags.atEar && run.p.y < w.y0 - 22; this.astray = under ? (this.astray || 0) + dt : 0;
    if (this.astray > 4 && !this.covered) {
      if (this.k && this.k !== 'last') this.drop(0); this.k = 'last'; this.x = at.x; this.y = Math.max(innerHeight * .1, at.y); this.flip = at.x > innerWidth * .72; this.box.style.transform = `translate(${this.x.toFixed(1)}px,${this.y.toFixed(1)}px)`;
      const dx = (w.x0 + w.x1) / 2 - run.p.x, step = 'up ' + (Math.abs(dx) < 4 ? 0 : Math.sign(dx) * 45); if (step === this.step) return; this.step = step; this.input.touch?.point?.('jump');
      this.box.innerHTML = `<div>${glyph(this.input, 'jump')}${way(+step.slice(3))}</div>`; this.box.className = 'teach on' + (this.flip ? ' left' : ''); return;
    }
    if (this.step?.startsWith?.('up ')) { this.step = null; this.k = null; this.box.className = 'teach'; }
    if (under) { if (this.k) this.drop(0); this.step = null; return; }   // no single key down there: it would be the wrong one
    const p = run.p, lost = run.flags.atEar ? 19 : LOST, step = this.still > lost && p.on && !this.covered ? needed(run) : null;   // at the ear he has been asked something: only one button answers
    if (this.k && this.k !== 'last') this.drop(0);
    if (this.still > lost && p.on) { this.k = 'last'; this.x = at.x; this.y = Math.max(innerHeight * .1, at.y); this.flip = at.x > innerWidth * .72; this.box.classList.toggle('left', this.flip); this.box.style.transform = `translate(${this.x.toFixed(1)}px,${this.y.toFixed(1)}px)`; }
    else if (this.k) return this.drop(0);
    if (step === this.step) return; this.step = step; if (!step) { this.box.className = 'teach'; return; }
    const s = this.input.scheme, stick = (s === 'touch' || s === 'pad') && TURN[step] !== undefined;   // a stick has no keys, so show which way
    if (s === 'touch') this.input.touch?.point(stick ? 'up' : step);
    this.box.innerHTML = `<div>${glyph(this.input, step)}${stick ? way(TURN[step]) : ''}</div>`; this.box.className = 'teach on' + (this.flip ? ' left' : '') + (stick ? ' hold' : '');
  }
  draw(k, step) {
    const g = a => glyph(this.input, a), touch = this.input.scheme === 'touch', into = k === 'hoop' || this.side > 0 ? 'right' : 'left';   // the ring comes from ahead
    if (k === 'finger') { // keys, and an arrow along the way up
      const [act, turn, twice] = step.split(' '); if (touch) this.input.touch?.point(act.includes('jump') ? 'jump' : 'right');
      this.box.innerHTML = `<div>${act.split('+').map(g).join('').repeat(twice ? 2 : 1)}${way(turn)}</div>`;
      this.box.className = 'teach on' + (act.includes('jump') ? '' : ' hold'); return;
    }
    if (k === 'rail') { // where to go instead
      const [turn, word] = step.split(' ');
      this.box.innerHTML = `<div>${turn === 'none' ? '' : way(turn)}${word ? `<b>${LESSONS[k].word}</b>` : ''}</div>`; this.box.className = 'teach on'; return;
    }
    const keys = { hump: ['jump'], flee: ['right'], hoop: [into, 'down'], under: ['down'], move: ['right'], climb: ['up'], wall: [into, 'up'], spin: ['jump', 'jump'], drop: ['down', 'jump'], cell: ['fire'], bomb: ['purge'], shake: ['dash'], slide: [into, 'down'], dive: ['jump', 'down', 'dash'], kick: ['jump', 'jump', 'down', 'fire'], leap: ['dash', 'jump'] }[k] || [k];
    if (touch) this.input.touch?.point(k === 'climb' || k === 'wall' ? 'up' : k === 'slide' || k === 'hoop' || k === 'under' ? 'down' : k === 'dive' ? 'fire' : k === 'leap' ? 'dash' : keys.includes('jump') ? 'jump' : keys[0]);
    // A stick is one thing to hold, however many ways it goes: for a climb, show which way.
    if (touch && k === 'dive') keys.pop();   // no button: the aiming thumb flicks down
    const row = [...new Set(keys.map(g))].length < keys.length && k !== 'spin' && k !== 'kick' ? [g(keys[0])] : keys.map(g);
    if ((k === 'climb' || k === 'wall') && (touch || this.input.scheme === 'pad')) row.push(way(k === 'climb' ? 0 : this.side * 45));
    if (touch || this.input.scheme === 'pad') { if (k === 'slide' || k === 'hoop') row.push(way(k === 'hoop' ? 130 : this.side * 130)); if (k === 'drop') row.splice(1, 0, way(180)); if (k === 'under') row.push(way(180)); if (k === 'dive' || k === 'kick') row.splice(k === 'kick' ? 3 : 2, 0, way(180)); }
    if (k === 'bomb') row.push(half(this.toss));
    const word = touch && k === 'fire' ? 'DRAG TO AIM AND FIRE' : touch && k === 'dive' ? 'FLICK DOWN: LAND ON IT' : LESSONS[k].word;
    if (k === 'dive' || k === 'kick') row.splice(k === 'kick' ? 2 : 1, 0, '<i>THEN</i>');   // first up, then the two together
    if (k === 'kick') row.push(way(0));
    const on = k === 'cell' || k === 'dive'; this.box.innerHTML = `<div>${row.join('')}<b>${word}</b></div>${on ? AIM : ''}`;
    this.box.className = 'teach on' + (k === 'climb' || k === 'wall' ? ' hold' : '') + (on ? ' cell' : '');
  }
}

const TURN = { up: 0, right: 90, down: 180, left: -90 };
// One key from here to the ear, by RIG's map. At the ear any key will do.
function needed(run) {
  const p = run.p, n = !run.flags.atEar && ahead(run, 1)[0]; if (run.flags.atEar) return 'fire'; if (!n) return 'right';
  const off = n.fx - p.x; if (n.kind === 'walk' || Math.abs(off) > 1.5) return (n.kind === 'walk' ? n.x - p.x : off) < 0 ? 'left' : 'right';
  return { jump: 'jump', drop: 'down' }[n.kind] || 'up';
}
const AIM = '<svg class="aim" viewBox="-20 -20 40 40"><path d="M0-15v5M0 15v-5M-15 0h5M15 0h-5"/></svg>';
// From a railing, the turn to the next ledge RIG needs, by his own map of the level,
// and whether this really is the wrong way. If the ledge is past the railing it isn't.
function onward(run, rail) {
  const p = run.p, n = ahead(run, 1)[0]; if (!n) return 'none word';
  const x = Math.min(n.x1, Math.max(n.x0, p.x)), dx = Math.abs(x - p.x) < 1 ? 0 : x - p.x;
  return `${Math.round(Math.atan2(dx, n.y - p.y) * 12 / Math.PI) * 15}${rail && x > rail.x1 ? '' : ' word'}`;
}
// Holding up takes a ladder, even from the ground.
const ladder = (T, p) => { const r = T.rungAt(p.x, p.y + 1) || T.rungAt(p.x, p.y + 1.7); return !!r && r.y1 > p.y + 1.2; };
// It holds: nothing that crumbles, moves or can be shot away.
const firm = o => !!o && !o.loose && !o.mv && !(o.hp > 0);
// Deck in front of him for that many metres, on that side, flat or nearly: room for a slide.
const level = (T, p, s, far) => { for (let x = 1.5; x <= far; x += 1.5) { const g = T.ground(p.x + x * s, p.y + .5 + x * .25, 0); if (!g || !firm(g.o) || Math.abs(g.y - p.y) > .3 + x * .25 || T.solid(p.x + x * s, p.y + 1)) return false; } return true; };
// Something so low overhead, here or in the next few metres, that he has to duck.
const roofed = (T, p, s) => { for (let x = 0; x <= 3; x += .5) { const q = T.solid(p.x + x * s, p.y + 1.72); if (q && q.y0 + q.py > p.y + 1.04) return true; } return false; };   // as in sim/player.js, p.low
// It stands on a floor below this one, with nothing between it and his heels, and the edge is right here.
const drops = (T, p, f) => { const h = p.y - f.y; if (h < 2.5 || h > 9) return false; const g = T.ground(f.x, p.y + .3, 0); return !!g && Math.abs(g.y - f.y) < 1.2; };
// A gap that a jump and a second jump only just make, with somewhere to land behind it.
function wide(T, p) {
  let gap = 0; for (let x = 1; x <= 15; x += .5) { const g = T.ground(p.x + x * p.dir, p.y + 1.5, 0), ok = g && p.y - g.y < 3; if (!ok) gap += .5; else if (gap) return gap >= 7.5; if (T.solid(p.x + x * p.dir, p.y + 1)) return false; }
  return false;
}
// The next floor up is out of reach of one jump, and nothing nearer will do.
function high(T, p) {
  let far = false;
  for (let dx = -1; dx <= 3; dx += .5) {
    const g = T.ground(p.x + dx * p.dir, p.y + 5.4, 0); if (!g || g.y < p.y + .8) continue;
    const low = T.ground(p.x + dx * p.dir, p.y + 3.5, 0); if (low && low.y > p.y + .8) return false;
    if (g.y > p.y + 3.7) far = true;
  }
  return far && !T.solid(p.x, p.y + 2.2);
}
// Something to jump up to, right here. Then nobody is told to drop, even if the shortest way leads down and round: he wants to go up.
const upward = (T, p) => { for (let dx = -5; dx <= 5; dx++) { const g = T.ground(p.x + dx, p.y + 5.4, 0); if (g && g.y > p.y + 1.5) return true; } return false; };
// He could drop through this one, and there's something to land on.
const thin = run => { const p = run.p, T = run.T; if (!p.on || !T.floors.includes(p.on)) return false; const g = T.ground(p.x, p.y - .4, 0); return !!g && p.y - g.y > 1.2 && p.y - g.y < 9; };
// Something worth having sits under the floor RIG is standing on.
function under(run, near) {
  const p = run.p, T = run.T; if (p.on.finger !== undefined || !T.floors.includes(p.on)) return false;
  const g = T.ground(p.x, p.y - .4, 0); if (!g || g.y > p.y - 1.5 || p.y - g.y > 8) return false;
  return run.pickups.some(c => c.y < p.y - .5 && c.y > g.y && c.y - g.y < 3 && c.x > g.o.x0 - .5 && c.x < g.o.x1 + .5 && Math.abs(c.x - p.x) < near);
}
// The Hand's index finger while it is gripping, which is the only time it holds
// still enough to board: { tip, top, at(x) }. Between grips the thumb lands there.
function ramp(b) {
  const f = b.f?.[0]?.mode === 'stuck' ? b.floors.filter(q => q.live && q.finger === 0) : []; if (!f.length) return null;
  const at = x => { const q = f.find(o => x >= o.x0 && x <= o.x1); return q ? q.y0 + (q.y1 - q.y0) * (x - q.x0) / (q.x1 - q.x0) : null; };
  return { tip: Math.max(...f.map(q => q.x1)), top: Math.min(...f.map(q => q.x0)), at };
}
// What to press from here: on it, run for the wrist; under it, jump up through it;
// anywhere else, go to it. Pressing up does nothing, so it is never asked for.
function aboard(p, r) {
  // The bulb is always to the left, and never shown as down. From the middle bone running drops him, however it stands: he has to jump.
  if (p.on?.finger === 0 && p.on.seg === 1) return 'left+jump -45';
  if (p.on?.hand) return `left ${Math.max(-90, Math.round(-90 + Math.atan2(p.on.y0 - p.on.y1, Math.max(.1, p.on.x1 - p.on.x0)) * 57.3))}`;
  if (p.x > r.tip - .2) return 'left -90';
  if (p.x < r.top) return p.y > r.at(r.top) - 1.5 ? 'left -58' : 'right 90';   // over the back of the Hand already, or still beside it
  return r.at(p.x) - p.y > 3.3 && p.on ? 'jump 0 twice' : 'jump 0';
}
// Moments that aren't for lessons: a boss making its entrance, the ear, the ending.
// The last eye says PLEASE, and whether anybody shoots is up to them: no key may answer for them there.
export const hushed = r => { const b = r.boss; return !!(b?.quiet || r.ending || r.won || r.flags.still || (b && (b.t < 2 || b.phase === 'arrive' || b.st === 'rise' || b.st === 'wake' || b.k === 'face' && b.stage === 3)) || r.duel?.t < 2.5); };
// Somebody who hasn't raised a hand is near: a truce, an ambush, something frozen in a block. Not a word.
// (true, no more: a platelet keeps the place of a scab under that name.)
const shy = r => r.foes.some(f => f.shy === true && !f.dead && Math.hypot(f.x - r.p.x, f.y - r.p.y) < 15);
const below = (T, p, d) => { const g = T.ground(p.x, p.y, .1); return g && p.y - g.y < d; };
