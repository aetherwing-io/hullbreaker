import { el } from './dom.js';
import { save } from './save.js';

// The first time on a tablet: two ghost thumbs, one on each half, doing what yours
// should. Each goes once you've done it yourself, and neither comes back.
const WAIT = 2.6, SURE = .35, GIVE_UP = 30;   // seconds: the level's name first; that was on purpose; enough of this
const THUMB = '<svg viewBox="0 0 60 130"><path d="M18 2h24l14 14v34l-6 14v66H10V64L4 50V16z"/><path class="nail" d="M21 9h18l8 8v17l-6 6H19l-6-6V17z"/></svg>';

export class Ghosts {
  constructor(root, cm) {
    this.cm = cm; this.all = [['run', 'stick', 'RUN'], ['aim', 'fire', 'DRAG TO AIM AND FIRE']].map(([k, at, word]) => { const box = el('ghost ' + k, `<i>${THUMB}</i><b>${word}</b>`); box.style.setProperty('--cm', cm + 'px'); root.append(box); return { k, at, box, done: 0 }; });
  }
  place(at, lefty) { for (const g of this.all) { const a = at[g.at]; g.box.style.transform = `translate(${a.x}px,${a.y}px)`; g.box.classList.toggle('left', a.near); } }
  // Is this half still being shown? Then no prompt says it a second time.
  showing(k) { return !save.taught.thumbs && !(this.t > GIVE_UP) && this.all.some(g => g.at === k && g.done < SURE); }
  frame(run, dt, touch) {
    const quiet = !run || run.time < WAIT || run.over || run.hush > 0 || !!run.boss || run.p.hurtT > 0;
    if (save.taught.thumbs || this.t > GIVE_UP) { if (this.on) this.set(false); if (!save.taught.thumbs && !run?.time) this.t = 0; return; }
    if (run && !quiet) {
      this.t = (this.t || 0) + dt; const s = touch.stick, a = touch.aim;
      if (s && Math.abs(s.x - s.x0) > touch.at.stick.r * .25) this.all[0].done += dt; if (a?.aims) this.all[1].done += dt;
      if (this.all.every(g => g.done >= SURE)) { save.taughtOne('thumbs'); for (const g of this.all) g.done = 0; this.t = 0; return this.set(false); }
    }
    this.set(!quiet, touch);
  }
  set(on, touch) { this.on = on; const down = { run: !!touch?.stick, aim: !!touch?.aim }; for (const g of this.all) { const s = on && g.done < SURE; if (s !== g.s) { g.s = s; g.box.classList.toggle('on', s); } if (down[g.k] !== g.d) { g.d = down[g.k]; g.box.classList.toggle('held', g.d); } } }
}
