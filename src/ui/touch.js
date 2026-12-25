import { clamp, angDiff, hypot } from '../core/math.js';
import { ICON } from './glyphs.js';
import { save } from './save.js';
import { el, $ } from './dom.js';

// Two thumbs. The left one lands anywhere on its half and that is the stick. The
// right one has four buttons and can roll between them. Built on touch events,
// because e.touches always says exactly which fingers are down: whatever isn't in
// it is let go, so nothing can stick.
const BTN = { jump: { x: 92, y: 74, r: 46 }, dash: { x: 190, y: 58, r: 34 }, fire: { x: 98, y: 176, r: 35 }, purge: { x: 186, y: 138, r: 29 } };
const REACH = 46;

export class Touch {
  constructor(root, input) {
    this.root = root; this.input = input; this.stick = null; this.held = {}; this.taps = {}; this.fingers = new Map(); this.game = null; this.pulse = 0;
    root.innerHTML = `<div class="stick"><i></i></div>${Object.keys(BTN).map(k => `<div class="btn ${k}">${ICON[k]}</div>`).join('')}<div class="btn pause">${ICON.pause}</div>`;
    this.base = $('.stick', root); this.knob = $('.stick i', root); this.b = {}; for (const k of [...Object.keys(BTN), 'pause']) this.b[k] = $('.btn.' + k, root);
    const on = (t, f) => root.addEventListener(t, f, { passive: false });
    on('touchstart', e => this.sync(e)); on('touchmove', e => this.sync(e)); on('touchend', e => this.sync(e)); on('touchcancel', e => this.sync(e));
    addEventListener('resize', () => this.place()); this.place();
  }
  place() {
    const cs = getComputedStyle(this.root), sr = parseFloat(cs.getPropertyValue('padding-right')) || 0, sb = parseFloat(cs.getPropertyValue('padding-bottom')) || 0;
    this.w = innerWidth; this.h = innerHeight; this.k = clamp(this.h / 390, .82, 1.5);
    this.at = {};
    for (const [k, b] of Object.entries(BTN)) { const r = b.r * this.k, x = this.w - sr - b.x * this.k, y = this.h - sb * .6 - b.y * this.k; this.at[k] = { x, y, r }; const s = this.b[k].style; s.width = s.height = r * 2 + 'px'; s.transform = `translate(${x - r}px,${y - r}px)`; }
  }
  sync(e) {
    if (e.cancelable) e.preventDefault(); this.input.scheme = 'touch'; this.input.any = true;
    const live = new Set();
    for (const t of e.touches) {
      live.add(t.identifier); let f = this.fingers.get(t.identifier);
      if (!f) { f = this.land(t.clientX, t.clientY); this.fingers.set(t.identifier, f); }
      this.move(f, t.clientX, t.clientY);
    }
    for (const id of this.fingers.keys()) if (!live.has(id)) this.fingers.delete(id);
    this.settle();
  }
  land(x, y) {
    if (this.game?.run?.ending) { this.input.menu.push('Tap'); return { k: 'none' }; }
    const p = this.b.pause.getBoundingClientRect();
    if (x > p.left - 14 && x < p.right + 14 && y < p.bottom + 14) { this.input.menu.push('Escape'); return { k: 'none' }; }
    if (x < this.w * .46) return { k: 'stick', x0: x, y0: y, x, y };
    const b = this.near(x, y); if (b) this.taps[b] = true;   // counts even if it's gone before the next frame
    return { k: 'btn', b, x0: x, y0: y, x, y };
  }
  near(x, y) { let best = null, bd = 1.75; for (const [k, a] of Object.entries(this.at)) { const d = hypot(x - a.x, y - a.y) / a.r; if (d < bd) { bd = d; best = k; } } return best; }
  move(f, x, y) {
    f.x = x; f.y = y;
    if (f.k === 'stick') { // the base follows a thumb that wanders
      const dx = x - f.x0, dy = y - f.y0, d = hypot(dx, dy), m = REACH * this.k * 1.25; if (d > m) { f.x0 += dx * (1 - m / d); f.y0 += dy * (1 - m / d); }
    } else if (f.k === 'btn' && f.b !== 'fire') { const n = this.near(x, y); if (n && n !== f.b && hypot(x - this.at[n].x, y - this.at[n].y) < this.at[n].r * 1.1 && n !== 'fire') f.b = n; }
  }
  settle() {
    let s = null; const h = {};
    for (const f of this.fingers.values()) { if (f.k === 'stick') s ||= f; else if (f.k === 'btn' && f.b) h[f.b] = f; }
    for (const k in BTN) if (!!h[k] !== !!this.held[k]) this.b[k].classList.toggle('dn', !!h[k]);
    
    this.held = h; this.stick = s;
    this.base.classList.toggle('on', !!s);
    if (s) { const m = REACH * this.k, dx = s.x - s.x0, dy = s.y - s.y0, d = Math.max(1, hypot(dx, dy) / m); this.base.style.transform = `translate(${s.x0}px,${s.y0}px)`; this.knob.style.transform = `translate(${dx / d}px,${dy / d}px)`; }
  }
  release() { this.fingers.clear(); this.taps = {}; this.settle(); }
  point(k) { this.hint(k === 'up' || k === 'right' ? 'stick' : k); }
  hint(k) { if (this.hinted) (this.b[this.hinted] || this.base).classList.remove('hint'); this.hinted = k; if (k) (this.b[k] || this.base).classList.add('hint'); if (k === 'stick' && !this.stick) this.base.style.transform = `translate(${this.w * .16}px,${this.h * .68}px)`; }
  frame(run) {
    // The purge button wears the colour of the cell it would throw.
    const c = run && run.cells.length > 1 ? run.cells[0] : ''; if (c !== this.cell) { this.cell = c; this.b.purge.className = `btn purge ${c ? 'c' + c : 'none'}`; }
    this.root.classList.toggle('auto', save.set.auto);
  }
  // Input's hook. Writes x, y, buttons and aim.
  read(o) {
    const s = this.stick, run = this.game?.run;
    if (s) {
      const dx = s.x - s.x0, dy = s.y0 - s.y, d = hypot(dx, dy) / (REACH * this.k);
      if (d > .24) { // eight ways, with wide lanes for running
        const a = Math.atan2(dy, dx) * 180 / Math.PI, v = Math.abs(a) > 90 ? 180 - Math.abs(a) : Math.abs(a);
        if (v < 63) o.x = Math.abs(a) > 90 ? -1 : 1;
        if (v > 29) o.y = a > 0 ? 1 : -1;
      }
    }
    const h = this.held, q = this.taps; this.taps = {}; o.jump ||= !!(h.jump || q.jump); o.dash ||= !!(h.dash || q.dash); o.purge ||= !!(h.purge || q.purge); o.fire ||= !!q.fire;
    if (h.fire) { o.fire = true; const dx = h.fire.x - h.fire.x0, dy = h.fire.y0 - h.fire.y; if (hypot(dx, dy) > 16) o.aim = { x: dx, y: dy }; }
    if (run && save.set.auto && !o.aim) this.auto(run, o);
    return o;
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
    // A gun that charges has to be let go of.
    if (run.gun.key === 'AA' && !this.held.fire) o.fire = this.was ? false : run.gun.charge > 0 ? !(run.gun.charge >= 1 && best) : o.fire;
    this.was = !!this.held.fire;
  }
}
