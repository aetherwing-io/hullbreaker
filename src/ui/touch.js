import { clamp, angDiff, hypot } from '../core/math.js';
import { ICON } from './glyphs.js';
import { save } from './save.js';
import { $ } from './dom.js';
import { Ghosts } from './ghosts.js';
import * as cells from '../sim/cells.js';
import { muzzle } from '../sim/guns/index.js';

// Two thumbs. A tablet is held at its sides, where a thumb reaches 7 or 8 cm in from
// the edge, around the middle of the height: never the bottom corner. So everything
// here is in centimetres, from the thumb's own edge and from the bottom.
//
// One thumb runs: the stick is wherever it lands. The other has JUMP under it, DASH
// and THROW beside that, and all the rest of its half is for aiming: land, drag, and
// RIG shoots that way. Three things make running, jumping and aiming possible at once:
//   a drag that starts on JUMP aims too, with the jump still held;
//   after a drag he goes on shooting that way a moment, so the thumb can hop to JUMP;
//   a short flick is a dash that way.
// And the running thumb can jump as well: a flick up on the stick.
const short = Math.min(screen.width, screen.height), apple = /iPad|iPhone|Macintosh/.test(navigator.userAgent);
export const TABLET = short >= 600;
export const CM = !TABLET ? 61 : !apple ? 63 : short === 744 ? 64 : 52;      // CSS pixels: no browser will say, so go by the screen
export const PADS = ['stick', 'jump', 'dash', 'purge', 'fire'];
// [from the edge, above JUMP, radius]. LIFT is how high JUMP itself sits.
const HOME = TABLET ? { stick: [4.2, .5, 1.35], jump: [4, 0, 1.1], fire: [4.6, 3.2, 1.15], dash: [6.7, -.5, .85], purge: [7, 1.95, .75] }
  : { stick: [2.3, .6, .75], jump: [1.5, 0, .75], fire: [1.6, 1.7, .57], dash: [3.1, -.25, .56], purge: [3.05, 1.05, .48] };
const REACH = TABLET ? 1.1 : .75, DEAD = TABLET ? .28 : .2, DRAG = TABLET ? .75 : .5;   // full stick, still thumb, from press to aim
const HOP_UP = TABLET ? .75 : .5, HOP_IN = 60;                                           // cm upwards in that many ms is a jump
const ARROW = TABLET ? 2.6 : 2;                                                           // cm: half the size of the aim arrow, so it stays outside the thumb
const FLICK = 280, HOLD = 90, HOP = 260, STAY = 620, ROLL = 220;                         // milliseconds
const KEEP = 800, SWING = 130;                                                             // so long THROW remembers where he last aimed, and so long the gun may take to get there
export const hops = () => save.set.flickup ?? true;
export const auto = () => save.set.autofire ?? !TABLET;
const LETGO = { AS: 1, AA: 1 };                                                            // guns whose shot is the letting go

// Where a finger has been in the last moment, as t, x, y, t, x, y: the older of it is dropped.
const lately = (W, t) => { while (W.length > 6 && W[3] < t - 50) W.splice(0, 3); return W; };

// With a full gun it takes down to change a cell (sim/cells.js). On the run that's a long way round
// for a thumb that holds the stick to one side: in reach of a ring a dip is enough.
const DIP = .4, DIP_IN = 180, ring = run => run?.cells.length > 1 && run.pickups.some(c => !c.heal && !c.gone && cells.inReach(run.p, c));
export class Touch {
  constructor(root, input) {
    this.root = root; this.input = input; this.held = {}; this.taps = {}; this.fingers = new Map(); this.game = null; this.flick = null; this.last = null; this.lane = [0, 0];
    root.innerHTML = `<div class="zone run"><i></i></div><div class="zone fire">${ICON.fire}<i></i></div>${['jump', 'dash', 'purge'].map(k => `<div class="btn ${k}">${ICON[k]}</div>`).join('')}<div class="btn pause">${ICON.pause}</div><div class="spot"></div><div class="spot"></div><i class="toss"></i><div class="aimer"><svg viewBox="-50 -50 100 100"><path d="M32-24A40 40 0 0 1 32 24"/><path class="tip" d="M43-13L62 0 43 13z"/></svg></div>`;
    this.b = {}; for (const k of [...PADS, 'pause']) this.b[k] = $(k === 'stick' ? '.zone.run' : k === 'fire' ? '.zone.fire' : '.btn.' + k, root);
    this.knob = { stick: $('.run i', root), fire: $('.zone.fire i', root) }; this.spots = [...root.querySelectorAll('.spot')]; this.aimer = $('.aimer', root); this.ray = $('.toss', root);
    // The whole page, not only the buttons: after a key or a trackpad they're hidden, and the thumb that brings them back has to count.
    const mine = e => root.contains(e.target) || this.fingers.size || document.body.dataset.ui === 'play';
    for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) document.addEventListener(t, e => { if (mine(e)) this.sync(e); }, { passive: false });
    this.ghosts = TABLET ? new Ghosts(root, CM) : null; addEventListener('resize', () => this.place()); this.place();
  }

  // ---- Where things are. at[k] = { x, y, r } in pixels.
  get mine() { const S = save.set; return ((S.pads ||= {})[(TABLET ? 'tablet' : 'phone') + (innerWidth < Math.max(screen.width, screen.height) * .7 ? '-split' : '')] ||= {}); }
  home(k) {
    const [x, y, r] = HOME[k], h = this.h / CM, z = TABLET ? 1 : clamp(this.h / 390, .82, 1.5), lift = TABLET ? clamp(h * .36, 3.4, 7.6) : 1.2;
    return { x: x * z, y: (lift + y) * z, r: r * z };
  }
  place() {
    const cs = getComputedStyle(this.root), side = k => parseFloat(cs.getPropertyValue('padding-' + k)) || 0, L = side('left'), R = side('right'), B = side('bottom'), M = this.mine, size = M.size || 1;
    this.w = innerWidth; this.h = innerHeight; this.lefty = !!save.set.lefty; this.at = {}; this.pad = { L, R, B };
    for (const k of PADS) {
      const H = this.home(k), [cx, cy] = M[k] || [H.x, H.y], r = H.r * size * CM, near = (k === 'stick') !== this.lefty;   // on the left of the screen
      const x = clamp(near ? L + cx * CM : this.w - R - cx * CM, r + 4, this.w - r - 4), y = clamp(this.h - B * .6 - cy * CM, r + 4, this.h - r - 4);
      this.at[k] = { x, y, r, near }; const s = this.b[k].style; s.width = s.height = r * 2 + 'px'; this.rest(k);
    }
    const u = CM * 1.5; for (const s of this.spots) s.style.width = s.style.height = u * 2 + 'px'; this.aimer.style.width = this.aimer.style.height = CM * ARROW * 2 + 'px'; this.ghosts?.place(this.at, this.lefty);
  }
  rest(k) { const a = this.at[k]; this.b[k].style.transform = `translate(${a.x - a.r}px,${a.y - a.r}px)`; if (this.knob[k]) this.knob[k].style.transform = ''; }
  // Which button is there? The nearest, with some room round it for a thumb that isn't looking.
  hit(x, y, room = 1.3) { let best = null, bd = room; for (const k of ['jump', 'dash', 'purge']) { const a = this.at[k], d = hypot(x - a.x, y - a.y) / a.r; if (d < bd) { bd = d; best = k; } } return best; }

  // ---- Fingers. e.touches says exactly who is down: whoever isn't in it has let go, so nothing can stick.
  sync(e) {
    if (e.cancelable) e.preventDefault(); this.input.scheme = 'touch'; this.input.any = true; if (this.editing) return;   // see arrange.js
    // When the finger moved, not when we got round to it: a stutter mustn't turn a flick into a drag.
    const here = performance.now(), now = e.timeStamp > here - 1000 && e.timeStamp <= here ? e.timeStamp : here, live = new Set(), F = this.fingers;
    for (const t of e.touches) {
      const id = t.identifier, x = t.clientX, y = t.clientY, f = F.get(id); live.add(id);
      if (f) { if (x !== f.x || y !== f.y) this.move(f, x, y, now); }
      else if (e.type === 'touchstart' || (x < this.w / 2) !== this.lefty) F.set(id, this.land(x, y, now));   // a thumb that stayed down through a pause may go on running, but never jumps by itself
    }
    for (const [id, f] of F) if (!live.has(id)) {
      if (e.type === 'touchend') { for (const t of e.changedTouches || []) if (t.identifier === id && (t.clientX !== f.x || t.clientY !== f.y)) this.move(f, t.clientX, t.clientY, now); this.lift(f, now); }   // up to where it left the glass
      F.delete(id);
    }
    this.settle();
  }
  land(x, y, t) {
    const f = { k: 'none', x0: x, y0: y, sx: x, sy: y, x, y, t, t0: t };
    if (this.game?.run?.ending) { this.input.menu.push('Tap'); return f; }
    const p = this.b.pause.getBoundingClientRect(); if (x > p.left - 12 && x < p.right + 12 && y < p.bottom + 12) { f.k = 'pause'; return f; }
    if ((x < this.w / 2) !== this.lefty) { f.k = 'stick'; return f; }
    f.k = 'act'; f.b = this.hit(x, y); if (f.b) this.press(f.b, t);
    return f;
  }
  // The thumb that aimed has to let go of aiming to reach THROW: 3 cm, and nobody does that in HOP. So the cell still flies where he last aimed.
  press(b, t) { this.taps[b] = true; if (b === 'purge' && this.past && t < this.past.t + KEEP && this.game?.run?.cells.length > 1) this.cast = { x: this.past.x, y: this.past.y, t }; if (this.last && t < this.last.t) this.last.t = t + STAY; }   // counts even if it's gone before the next frame
  move(f, x, y, t) {
    const rest = f.y; f.x = x; f.y = y; if (f.k !== 'stick' && f.k !== 'act') return; if (f.k === 'stick') this.up(f, y, t, rest); else { (f.way ||= [f.t0, f.sx, f.sy]).push(t, x, y); lately(f.way, t); }
    let dx = x - f.x0, dy = y - f.y0, d = hypot(dx, dy);
    if (f.k === 'act' && !f.aims) {
      if (f.rolled && t - f.t < 180) { f.x0 = x; f.y0 = y; return; }   // still arriving
      // Rolling from one button on to the next.
      if (f.b && t - f.t < ROLL * (f.b === 'jump' ? 1 : 9)) { const n = this.hit(x, y, 1); if (n && n !== f.b) { f.b = n; f.x0 = x; f.y0 = y; f.t = t; f.rolled = true; this.press(n, t); return; } }
      if (f.b && f.b !== 'jump' && t - f.t < 400 && Math.abs(angDiff(Math.atan2(dy, dx), Math.atan2(this.at.jump.y - f.y0, this.at.jump.x - f.x0))) < .6) return;   // on its way to JUMP: a roll, not a drag
      if (d < (f.b ? DRAG : DEAD) * CM) return; f.aims = true;
    }
    // The middle comes along with a thumb that wanders, so turning back always answers at once.
    const m = REACH * CM * 1.2; if (d > m) { f.x0 += dx * (1 - m / d); f.y0 += dy * (1 - m / d); }
  }
  // Quick, and mostly up: that's a jump, held for as long as the thumb stays up there. It has to come down before the next.
  up(f, y, t, rest) {
    // And quickly down is down, wherever he's steering: see ring().
    const S = f.sink ||= []; if (!S.length || t - S[S.length - 2] > 40) S.push(t - 16, rest); S.push(t, y); while (S.length > 2 && t - S[0] > DIP_IN) S.splice(0, 2);
    let high = y; for (let i = 1; i < S.length; i += 2) high = Math.min(high, S[i]); if (y - high > DIP * CM) f.dipT = t;
    const T = f.trail ||= []; if (!T.length || t - T[T.length - 2] > 40) T.push(t - 16, rest);   // a thumb at rest sends nothing: it was there until now
    T.push(t, y); while (T.length > 2 && t - T[0] > HOP_IN) T.splice(0, 2);
    if (f.hop) { f.top = Math.min(f.top, y); if (y > f.top + .16 * CM) { f.hop = false; T.length = 0; } return; }
    let low = y; for (let i = 1; i < T.length; i += 2) low = Math.max(low, T[i]);
    if (hops() && low - y > HOP_UP * CM) { f.hop = true; f.top = y; f.hopT = t; this.press('jump', t); }
  }
  lift(f, t) {
    if (f.k === 'pause') { const p = this.b.pause.getBoundingClientRect(); if (f.x > p.left - 16 && f.x < p.right + 16 && f.y < p.bottom + 20) this.input.menu.push('Escape'); return; }
    if (f.k !== 'act') return;
    const dx = f.x - f.sx, dy = f.sy - f.y, d = hypot(dx, dy);
    // A flick is still moving when it leaves the glass. A drag that aims has come to rest.
    const W = lately(f.way || [t, f.x, f.y], t), going = hypot(f.x - W[1], f.y - W[2]) > 4.5 * CM * Math.max(.016, t - W[0]) / 1000;   // cm a second, over the last moment
    if (!f.rolled && going && t - f.t0 < FLICK && d > CM * (f.b === 'jump' ? 1.5 : .9)) { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, dive = dy < 0 && Math.abs(dx) < -.8 * dy; this.flick = { x: dive ? 0 : Math.round(Math.cos(a)), y: dive ? -1 : Math.round(Math.sin(a)), t }; }
    else if (f.aims) { this.last = { x: f.x - f.x0, y: f.y0 - f.y, t: t + HOP }; this.past = { x: this.last.x, y: this.last.y, t }; this.loose = true; }
    else if (!f.b) this.taps.fire = true;
  }
  // Show it, now: this runs inside the touch itself.
  settle() {
    let stick = null, aim = null, n = 0; const h = {};
    for (const f of this.fingers.values()) {
      if (f.k === 'stick') stick ||= f; else if (f.k === 'act') { if (f.b) h[f.b] = f; if (f.aims || !f.b) aim = f; } else if (f.k === 'pause') h.pause = f;
      const s = f.k !== 'none' && this.spots[n++]; if (s) { s.style.transform = `translate(${f.x - CM * 1.5}px,${f.y - CM * 1.5}px)`; s.classList.add('on'); }
    }
    for (; n < this.spots.length; n++) this.spots[n].classList.remove('on');
    for (const k of ['jump', 'dash', 'purge', 'pause']) if (!!h[k] !== !!this.held[k]) this.b[k].classList.toggle('dn', !!h[k]);
    this.held = h; this.stick = stick; this.aim = aim;
    this.follow('stick', stick); this.follow('fire', aim && !aim.b ? aim : null);
    this.aimer.classList.toggle('on', !!aim?.aims); if (aim?.aims) this.aimer.style.transform = `translate(${aim.x - CM * ARROW}px,${aim.y - CM * ARROW}px) rotate(${Math.atan2(aim.y - aim.y0, aim.x - aim.x0)}rad)`;
  }
  follow(k, f) {
    const e = this.b[k]; if (e.classList.contains('dn') !== !!f) { e.classList.toggle('dn', !!f); if (!f) this.rest(k); } if (!f) return;
    const r = this.at[k].r, dx = f.x - f.x0, dy = f.y - f.y0, d = Math.max(1, hypot(dx, dy) / (r * .8)); e.style.transform = `translate(${f.x0 - r}px,${f.y0 - r}px)`; this.knob[k].style.transform = `translate(${dx / d}px,${dy / d}px)`;
  }
  release() { this.fingers.clear(); this.taps = {}; this.flick = this.last = this.past = this.cast = null; this.loose = false; this.settle(); }

  // ---- Prompts light up the thing they're about.
  point(k) { this.hint(k === 'up' || k === 'right' || k === 'left' || k === 'down' ? 'stick' : k); }
  hint(k) { if (this.hinted) this.b[this.hinted]?.classList.remove('hint'); this.hinted = k; if (k) this.b[k]?.classList.add('hint'); }
  // A button with something behind it that he needs to see is only an outline, unless a thumb is on it.
  thin(run, dt, at) {
    if ((this.look = (this.look || 0) - dt) > 0) return; this.look = .1; const pts = this.behind ||= [], S = run.boss?.soft; pts.length = 0;
    const m = Math.abs(at(run.p.x, run.p.y + 1).y - at(run.p.x, run.p.y).y), add = (x, y, r) => { const q = at(x, y); pts.push(q.x, q.y, r * m); };
    if (S?.kind) add(S.x, S.y, S.r || 1); for (const f of run.foes) if (!f.dead && !f.ghost && !f.part && !f.shape && pts.length < 60) add(f.x, f.y + (f.h || 1) * .5, Math.max(f.w || 1, f.h || 1) * .5);
    for (const k of PADS) { const a = this.at[k], e = this.b[k].classList, busy = e.contains('dn') || e.contains('hint'), room = this.thinned?.[k] ? 1.25 : 1; let hit = false; if (!busy) for (let i = 0; i < pts.length && !hit; i += 3) hit = hypot(pts[i] - a.x, pts[i + 1] - a.y) < a.r * room + pts[i + 2]; (this.thinned ||= {})[k] = hit; e.toggle('thin', hit); }
  }
  // Where the cell would fly, for as long as THROW remembers. at(x, y): a point of the level on the screen.
  line(run, at) {
    const P = this.past, on = !!P && run.cells.length > 1 && !run.over && !this.aim?.aims && performance.now() < P.t + KEEP - 120; if (on !== !!this.lined) { this.lined = on; this.ray.classList.toggle('on', on); } if (!on) return;
    const lock = this.lock, d = this.steer(run, P); this.lock = lock;   // only looked: his next shot mustn't notice
    const m = muzzle(run, Math.atan2(d.y, d.x)), fly = t => at(m.ex + (m.c * 24 + run.p.vx * .4) * t, m.ey + (m.s * 24 + 5) * t - 17 * t * t), a = fly(.06), b = fly(.22);   // as purge() in sim/guns throws it
    const c = 'toss on c' + cells.spare({ cells: [...run.cells], adapted: run.adapted }); if (this.ray.className !== c) this.ray.className = c;   // from a copy: asked with the real gun, it would lose the cell
    this.ray.style.transform = `translate(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px) rotate(${Math.atan2(b.y - a.y, b.x - a.x).toFixed(3)}rad) scaleX(${(hypot(b.x - a.x, b.y - a.y) / 100).toFixed(3)})`;
  }
  frame(run, dt = 0) {
    this.ghosts?.frame(run, dt, this);
    // THROW wears the colour of the cell it would throw.
    const c = run && run.cells.length > 1 ? run.cells[0] : ''; if (c !== this.cell) { this.cell = c; const s = this.b.purge.classList; s.remove('cR', 'cA', 'cS', 'cB', 'none'); s.add(c ? 'c' + c : 'none'); }
  }

  // ---- Input's hook. Writes x, y, buttons and aim.
  read(o) {
    const run = this.game?.run, now = performance.now(), s = this.stick, q = this.taps, h = this.held; this.taps = {};
    if (s) this.lanes(o, s.x - s.x0, s.y0 - s.y, run?.p); else this.lane[0] = this.lane[1] = 0;
    o.jump ||= !!(h.jump || q.jump || s?.hop && now - s.hopT < 450); o.dash ||= !!(h.dash || q.dash); const C = this.cast; o.purge ||= !C && !!(h.purge || q.purge);
    if (s && now - (s.dipT ?? -999) < 110 && ring(run)) o.y = -1;
    // A dash pressed a moment too early still happens. Until it does, the flick's direction counts, not the stick's.
    const F = this.flick; if (F && F.sent && (!run || run.p.st === 'dash' || run.p.dashWait <= 0 || now - F.t > 110)) this.flick = null;
    if (this.flick) { o.x = F.x; o.y = F.y; o.dash = !F.sent; F.sent = true; if (!(run?.p.dashWait <= .11)) this.flick = null; return o; }
    // With one of those he doesn't go on for a moment, and firing by itself waits its turn.
    const G = run?.gun, loose = this.loose && LETGO[G?.key]; this.loose = false;
    const a = this.aim, l = this.last, going = l && now < l.t && !(G?.charge > 0) && !LETGO[G?.key]; let to = null;   // a gun that charges goes off when the thumb lifts
    if (a?.aims) { to = { x: a.x - a.x0, y: a.y0 - a.y }; o.fire = true; } else if (going) { to = l; o.fire = true; } else if (q.fire || a && now - a.t0 > HOLD) o.fire = true;
    if (C) to ||= C;   // the gun swings round without a shot, and then the cell leaves
    if (to) o.aim = this.steer(run, to); else this.lock = null;
    if (C && (!run || now - C.t > SWING || Math.abs(angDiff(run.p.aim, Math.atan2(o.aim.y, o.aim.x))) < .1)) { o.purge = true; this.cast = this.past = null; }
    if (run && !to && !o.fire && !loose && auto()) this.auto(run, o);
    return o;
  }
  // Eight ways, with wide lanes for running, and a little stubborn: a thumb on the
  // line between two lanes stays in the one it's in. On a wall, up is most of it. Down is
  // further off while he runs, where it's a slide, and wider in the air, where it's a dive.
  lanes(o, dx, dy, p) {
    if (hypot(dx, dy) < DEAD * CM) return; const v = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI, up = p && (p.st === 'cling' || p.st === 'rungs'), L = this.lane;
    const low = dy < 0 && !up, x = v < (up ? 40 : low && p?.st === 'air' ? 52 : 62) + (L[0] ? 4 : -4), y = v > (up ? 16 : low && p?.on ? 36 : 31) + (L[1] ? -4 : 4);
    if (x) o.x = dx > 0 ? 1 : -1; if (y || !x) o.y = dy > 0 ? 1 : -1; L[0] = x; L[1] = y;
  }
  // A drag that nearly points at something points at it. Nothing in the way, no opinion.
  steer(run, d) {
    if (!run) return d; const p = run.p, ex = p.x, ey = p.y + (p.crouch ? .7 : 1.2), a = Math.atan2(d.y, d.x); let best = null, bs = 1;
    const look = (o, tx, ty, w, near) => {
      const D = hypot(tx - ex, ty - ey); if (D > 20 || D < .6) return; const cone = near * (o === this.lock ? 1.45 : 1) + Math.atan(w * .5 / D), off = Math.abs(angDiff(a, Math.atan2(ty - ey, tx - ex))), s = off / cone + D * .008;
      if (off < cone && s < bs && run.sees(ex, ey, tx, ty)) { bs = s; best = { o, x: tx - ex, y: ty - ey }; }
    };
    for (const f of run.foes) if (!f.dead && !f.ghost && !f.armor && f.shy !== true) look(f, f.x, f.y + (f.h || 1) * .5, f.w || 1, .2);
    if (!best) for (const c of run.pickups) if (c.cap && !c.heal && !cells.settled?.(run, c)) look(c, c.x, c.y, 1, .1);
    this.lock = best?.o || null; return best || d;
  }
  // Fires by itself at whatever is roughly where the thumb points.
  auto(run, o) {
    const p = run.p, ex = p.x, ey = p.y + 1.2, a = o.x || o.y ? Math.atan2(o.y, o.x) : p.dir > 0 ? 0 : Math.PI, wide = o.y ? .62 : 1.1;
    let best = null, bs = Infinity;
    for (const f of run.foes) {
      if (f.dead || f.ghost || f.shy === true) continue;   // true: a truce, an ambush, a closed block. A platelet keeps something else under that name
      const fy = f.y + (f.h || 1) * .5, d = hypot(f.x - ex, fy - ey); if (d > 17) continue;
      const off = Math.abs(angDiff(a, Math.atan2(fy - ey, f.x - ex))); if (off > (d < 4 ? 2 : wide) || !run.sees(ex, ey, f.x, fy)) continue;
      const v = d + off * 7; if (v < bs) { bs = v; best = { x: f.x - ex, y: fy - ey }; }
    }
    if (best) { o.aim = best; o.fire = true; }
    if (run.gun.key === 'AA') o.fire = run.gun.charge > 0 ? !(run.gun.charge >= 1 && best) : o.fire;   // a gun that charges has to be let go of
  }
}
