import { clamp, angDiff, hypot } from '../core/math.js';
import { ICON } from './glyphs.js';
import { save } from './save.js';
import { $ } from './dom.js';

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
const short = Math.min(screen.width, screen.height), apple = /iPad|iPhone|Macintosh/.test(navigator.userAgent);
export const TABLET = short >= 600;
export const CM = !TABLET ? 61 : !apple ? 63 : short === 744 ? 64 : 52;      // CSS pixels: no browser will say, so go by the screen
export const PADS = ['stick', 'jump', 'dash', 'purge', 'fire'];
// [from the edge, above JUMP, radius]. LIFT is how high JUMP itself sits.
const HOME = TABLET ? { stick: [4.2, .5, 1.35], jump: [4, 0, 1.1], fire: [4.6, 3.2, 1.15], dash: [6.7, -.5, .85], purge: [7, 1.95, .75] }
  : { stick: [2.3, .6, .75], jump: [1.5, 0, .75], fire: [1.6, 1.7, .57], dash: [3.1, -.25, .56], purge: [3.05, 1.05, .48] };
const REACH = TABLET ? 1.1 : .75, DEAD = TABLET ? .28 : .2, DRAG = TABLET ? .75 : .5;   // full stick, still thumb, from press to aim
const FLICK = 180, HOLD = 90, HOP = 260, STAY = 620, ROLL = 220;                         // milliseconds
export const auto = () => save.set.autofire ?? !TABLET;

export class Touch {
  constructor(root, input) {
    this.root = root; this.input = input; this.held = {}; this.taps = {}; this.fingers = new Map(); this.game = null; this.flick = null; this.last = null; this.lane = [0, 0];
    root.innerHTML = `<div class="zone run"><i></i></div><div class="zone fire">${ICON.fire}<i></i></div>${['jump', 'dash', 'purge'].map(k => `<div class="btn ${k}">${ICON[k]}</div>`).join('')}<div class="btn pause">${ICON.pause}</div><div class="spot"></div><div class="spot"></div><div class="aimer"><svg viewBox="-50 -50 100 100"><path d="M34-17A38 38 0 0 1 34 17"/><path class="tip" d="M42-9L54 0 42 9z"/></svg></div>`;
    this.b = {}; for (const k of [...PADS, 'pause']) this.b[k] = $(k === 'stick' ? '.zone.run' : k === 'fire' ? '.zone.fire' : '.btn.' + k, root);
    this.knob = { stick: $('.run i', root), fire: $('.zone.fire i', root) }; this.spots = [...root.querySelectorAll('.spot')]; this.aimer = $('.aimer', root);
    for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) root.addEventListener(t, e => this.sync(e), { passive: false });
    addEventListener('resize', () => this.place()); this.place();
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
    const u = CM * 1.5; for (const s of this.spots) s.style.width = s.style.height = u * 2 + 'px'; this.aimer.style.width = this.aimer.style.height = CM * 4.6 + 'px';
  }
  rest(k) { const a = this.at[k]; this.b[k].style.transform = `translate(${a.x - a.r}px,${a.y - a.r}px)`; if (this.knob[k]) this.knob[k].style.transform = ''; }
  // Which button is there? The nearest, with some room round it for a thumb that isn't looking.
  hit(x, y, room = 1.3) { let best = null, bd = room; for (const k of ['jump', 'dash', 'purge']) { const a = this.at[k], d = hypot(x - a.x, y - a.y) / a.r; if (d < bd) { bd = d; best = k; } } return best; }

  // ---- Fingers. e.touches says exactly who is down: whoever isn't in it has let go, so nothing can stick.
  sync(e) {
    if (e.cancelable) e.preventDefault(); this.input.scheme = 'touch'; this.input.any = true; if (this.editing) return;   // see arrange.js
    const now = performance.now(), live = new Set(), F = this.fingers;
    for (const t of e.touches) {
      const id = t.identifier, x = t.clientX, y = t.clientY, f = F.get(id); live.add(id);
      if (f) { if (x !== f.x || y !== f.y) this.move(f, x, y, now); }
      else if (e.type === 'touchstart' || (x < this.w / 2) !== this.lefty) F.set(id, this.land(x, y, now));   // a thumb that stayed down through a pause may go on running, but never jumps by itself
    }
    for (const [id, f] of F) if (!live.has(id)) { F.delete(id); if (e.type === 'touchend') this.lift(f, now); }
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
  press(b, t) { this.taps[b] = true; if (this.last && t < this.last.t) this.last.t = t + STAY; }   // counts even if it's gone before the next frame
  move(f, x, y, t) {
    f.x = x; f.y = y; if (f.k !== 'stick' && f.k !== 'act') return;
    let dx = x - f.x0, dy = y - f.y0, d = hypot(dx, dy);
    if (f.k === 'act' && !f.aims) {
      // Rolling from one button on to the next.
      if (f.b && t - f.t < ROLL * (f.b === 'jump' ? 1 : 9)) { const n = this.hit(x, y, 1); if (n && n !== f.b) { f.b = n; f.x0 = x; f.y0 = y; f.t = t; this.press(n, t); return; } }
      if (d < (f.b ? DRAG : DEAD) * CM) return; f.aims = true;
    }
    // The middle comes along with a thumb that wanders, so turning back always answers at once.
    const m = REACH * CM * 1.2; if (d > m) { f.x0 += dx * (1 - m / d); f.y0 += dy * (1 - m / d); }
  }
  lift(f, t) {
    if (f.k === 'pause') { const p = this.b.pause.getBoundingClientRect(); if (f.x > p.left - 16 && f.x < p.right + 16 && f.y < p.bottom + 20) this.input.menu.push('Escape'); return; }
    if (f.k !== 'act') return;
    const dx = f.x - f.sx, dy = f.sy - f.y, d = hypot(dx, dy);
    if (t - f.t0 < FLICK && d > CM * (f.b === 'jump' ? 1.5 : .9)) { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4; this.flick = { x: Math.round(Math.cos(a)), y: Math.round(Math.sin(a)) }; }
    else if (f.aims) this.last = { x: f.x - f.x0, y: f.y0 - f.y, t: t + HOP };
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
    this.aimer.classList.toggle('on', !!aim?.aims); if (aim?.aims) this.aimer.style.transform = `translate(${aim.x0 - CM * 2.3}px,${aim.y0 - CM * 2.3}px) rotate(${Math.atan2(aim.y - aim.y0, aim.x - aim.x0)}rad)`;
  }
  follow(k, f) {
    const e = this.b[k]; if (e.classList.contains('dn') !== !!f) { e.classList.toggle('dn', !!f); if (!f) this.rest(k); } if (!f) return;
    const r = this.at[k].r, dx = f.x - f.x0, dy = f.y - f.y0, d = Math.max(1, hypot(dx, dy) / (r * .8)); e.style.transform = `translate(${f.x0 - r}px,${f.y0 - r}px)`; this.knob[k].style.transform = `translate(${dx / d}px,${dy / d}px)`;
  }
  release() { this.fingers.clear(); this.taps = {}; this.flick = this.last = null; this.settle(); }

  // ---- Prompts light up the thing they're about.
  point(k) { this.hint(k === 'up' || k === 'right' || k === 'left' || k === 'down' ? 'stick' : k); }
  hint(k) { if (this.hinted) this.b[this.hinted]?.classList.remove('hint'); this.hinted = k; if (k) this.b[k]?.classList.add('hint'); }
  frame(run) {
    // THROW wears the colour of the cell it would throw.
    const c = run && run.cells.length > 1 ? run.cells[0] : ''; if (c !== this.cell) { this.cell = c; const s = this.b.purge.classList; s.remove('cR', 'cA', 'cS', 'cB', 'none'); s.add(c ? 'c' + c : 'none'); }
  }

  // ---- Input's hook. Writes x, y, buttons and aim.
  read(o) {
    const run = this.game?.run, now = performance.now(), s = this.stick, q = this.taps, h = this.held; this.taps = {};
    if (s) this.lanes(o, s.x - s.x0, s.y0 - s.y, run?.p); else this.lane[0] = this.lane[1] = 0;
    o.jump ||= !!(h.jump || q.jump); o.dash ||= !!(h.dash || q.dash); o.purge ||= !!(h.purge || q.purge);
    if (this.flick) { o.x = this.flick.x; o.y = this.flick.y; o.dash = true; this.flick = null; return o; }
    const a = this.aim, l = this.last, going = l && now < l.t && !(run?.gun.charge > 0); let to = null;   // a gun that charges goes off when the thumb lifts
    if (a?.aims) { to = { x: a.x - a.x0, y: a.y0 - a.y }; o.fire = true; } else if (going) { to = l; o.fire = true; } else if (q.fire || a && now - a.t0 > HOLD) o.fire = true;
    if (to) o.aim = this.steer(run, to); else this.lock = null;
    if (run && !to && !o.fire && auto()) this.auto(run, o);
    return o;
  }
  // Eight ways, with wide lanes for running, and a little stubborn: a thumb on the
  // line between two lanes stays in the one it's in. On a wall, up is most of it.
  lanes(o, dx, dy, p) {
    if (hypot(dx, dy) < DEAD * CM) return; const v = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI, up = p && (p.st === 'cling' || p.st === 'rungs'), L = this.lane;
    const x = v < (up ? 40 : 62) + (L[0] ? 4 : -4), y = v > (up ? 16 : 31) + (L[1] ? -4 : 4);
    if (x) o.x = dx > 0 ? 1 : -1; if (y || !x) o.y = dy > 0 ? 1 : -1; L[0] = x; L[1] = y;
  }
  // A drag that nearly points at something points at it. Nothing in the way, no opinion.
  steer(run, d) {
    if (!run) return d; const p = run.p, ex = p.x, ey = p.y + (p.crouch ? .7 : 1.2), a = Math.atan2(d.y, d.x); let best = null, bs = 1;
    const look = (o, tx, ty, w, near) => {
      const D = hypot(tx - ex, ty - ey); if (D > 20 || D < .6) return; const cone = near * (o === this.lock ? 1.45 : 1) + Math.atan(w * .5 / D), off = Math.abs(angDiff(a, Math.atan2(ty - ey, tx - ex))), s = off / cone + D * .008;
      if (off < cone && s < bs && run.sees(ex, ey, tx, ty)) { bs = s; best = { o, x: tx - ex, y: ty - ey }; }
    };
    for (const f of run.foes) if (!f.dead && !f.ghost && !f.armor) look(f, f.x, f.y + (f.h || 1) * .5, f.w || 1, .2);
    if (!best) for (const c of run.pickups) if (c.cap && !c.heal) look(c, c.x, c.y, 1, .1);
    this.lock = best?.o || null; return best || d;
  }
  // Fires by itself at whatever is roughly where the thumb points.
  auto(run, o) {
    const p = run.p, ex = p.x, ey = p.y + 1.2, a = o.x || o.y ? Math.atan2(o.y, o.x) : p.dir > 0 ? 0 : Math.PI, wide = o.y ? .62 : 1.1;
    let best = null, bs = Infinity;
    for (const f of run.foes) {
      if (f.dead || f.ghost) continue;
      const fy = f.y + (f.h || 1) * .5, d = hypot(f.x - ex, fy - ey); if (d > 17) continue;
      const off = Math.abs(angDiff(a, Math.atan2(fy - ey, f.x - ex))); if (off > (d < 4 ? 2 : wide) || !run.sees(ex, ey, f.x, fy)) continue;
      const v = d + off * 7; if (v < bs) { bs = v; best = { x: f.x - ex, y: fy - ey }; }
    }
    if (best) { o.aim = best; o.fire = true; }
    if (run.gun.key === 'AA') o.fire = run.gun.charge > 0 ? !(run.gun.charge >= 1 && best) : o.fire;   // a gun that charges has to be let go of
  }
}
