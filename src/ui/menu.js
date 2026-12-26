import { el, kick } from './dom.js';

const WAY = {
  ArrowUp: 'up', KeyW: 'up', Pad12: 'up', Stick12: 'up', ArrowDown: 'down', KeyS: 'down', Pad13: 'down', Stick13: 'down',
  ArrowLeft: 'left', KeyA: 'left', Pad14: 'left', Stick14: 'left', ArrowRight: 'right', KeyD: 'right', Pad15: 'right', Stick15: 'right',
  Enter: 'ok', Space: 'ok', KeyJ: 'ok', KeyX: 'ok', KeyZ: 'ok', Pad0: 'ok', Escape: 'back', Backspace: 'back', KeyP: 'back', Pad1: 'back', Pad9: 'start',
};
export const way = k => WAY[k];
// Whoever has been hitting that key for an hour goes on hitting it. So what comes up by itself (the results, the menu after
// the film) takes no press in its first moment, and a while longer none that's one of many.
export const meant = () => { const from = performance.now(); let was = from; return () => { const t = performance.now(), quiet = t - was; was = t; return t - from >= 900 && (quiet >= 450 || t - from >= 2600); }; };

// A short list you can work with keys, pad, mouse or thumb. Rows are
// { label, note?, go?, turn?(by), bar?: { get, set }, flag?: { get, set, words?: [off, on] }, gap?,
// shut?: it's there, but not to be chosen yet: darker, and it does whatever small thing go says, ask?: { label, note } }. A row with ask wants a second press; moving off calls it off.
export class Menu {
  // side(by): left and right, where the row he's on has no use for them.
  constructor(root, sound) { this.root = root; this.sound = sound; this.rows = []; this.i = 0; this.side = null; }
  open(rows, i = 0) {
    this.rows = rows; this.i = i; this.asking = null;
    this.root.replaceChildren(...rows.map((r, n) => {
      const e = r.el = el('row' + (r.bar ? ' slide' : '') + (r.gap ? ' gap' : '') + (r.shut ? ' shut' : ''), '', 'button'); e.type = 'button'; e.tabIndex = -1; e.style.setProperty('--i', n);
      e.innerHTML = `<span class="lab">${r.label}</span>` + (r.bar ? `<span class="bar">${'<i></i>'.repeat(10)}</span>` : r.flag ? '<span class="flag"></span>' : '') + (r.note || r.ask ? `<span class="note">${r.note || ''}</span>` : '');
      e.addEventListener('mousedown', ev => ev.preventDefault());   // never take focus, or Space would press it twice
      e.addEventListener('pointermove', ev => { if (ev.pointerType !== 'touch') this.move(n); });
      if (r.bar) {
        const bar = e.querySelector('.bar'), at = ev => { const b = bar.getBoundingClientRect(); this.set(r, Math.round(Math.min(1, Math.max(0, (ev.clientX - b.left) / b.width)) * 10) / 10); };
        bar.addEventListener('pointerdown', ev => { this.move(n); bar.setPointerCapture(ev.pointerId); at(ev); }); bar.addEventListener('pointermove', ev => { if (ev.buttons) at(ev); });
      }
      e.addEventListener('click', ev => { ev.preventDefault(); this.move(n); if (!r.bar) this.ok(); });
      return e;
    }));
    this.draw();
  }
  set(r, v) { if (v === r.bar.get()) return; r.bar.set(v); this.sound?.ui?.('move'); this.draw(); }
  move(n) { if (n === this.i || !this.rows[n]) return; this.i = n; this.asking = null; this.sound?.ui?.('move'); this.draw(); }
  // Point at a row and press it, for a shortcut key.
  press(r) { const n = this.rows.indexOf(r); if (n < 0) return; if (n !== this.i) this.move(n); this.ok(); }
  ok() { const r = this.rows[this.i]; if (!r) return; if (r.flag) { r.flag.set(!r.flag.get()); this.sound?.ui?.('move'); this.draw(); } else if (r.ask && this.asking !== r) { this.asking = r; this.at = performance.now(); this.sound?.ui?.('move'); this.draw(); } else if (r.go && !(r.ask && performance.now() - this.at < 250)) { this.sound?.ui?.('go'); kick(r.el, 'hit'); r.go(); } }
  draw() { this.rows.forEach((r, n) => { r.el.classList.toggle('sel', n === this.i); if (r.ask) { const a = this.asking === r; r.el.classList.toggle('asking', a); r.el.querySelector('.lab').textContent = a ? r.ask.label : r.label; r.el.querySelector('.note').innerHTML = a ? r.ask.note : r.note || ''; } if (r.bar) { const v = Math.round(r.bar.get() * 10); r.el.querySelectorAll('.bar i').forEach((q, k) => q.classList.toggle('on', k < v)); } if (r.flag) r.el.querySelector('.flag').textContent = r.flag.get() ? r.flag.words?.[1] || 'ON' : r.flag.words?.[0] || 'OFF'; }); }
  key(k) {
    const w = way(k), r = this.rows[this.i], n = this.rows.length;
    if (w === 'up') this.move((this.i + n - 1) % n); else if (w === 'down') this.move((this.i + 1) % n);
    else if (w === 'left' || w === 'right') { const by = w === 'left' ? -1 : 1; if (r?.bar) this.set(r, Math.min(1, Math.max(0, Math.round(r.bar.get() * 10 + by) / 10))); else if (r?.turn) r.turn(by); else if (r?.flag) this.ok(); else this.side?.(by); }
    else if (w === 'ok') this.ok(); else return false;
    return true;
  }
}
