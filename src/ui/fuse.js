import { gunSpec } from '../sim/guns/index.js';
import { el, calm } from './dom.js';
import { capsule, dose } from './hud.js';
import { busy } from './room.js';

// The first few times in his life that two halves become a gun, everybody gets to see it. The one he had comes out of
// the corner, the new one out of its bubble, they slam together beside him, and that's what it's called. Then the
// finished capsule goes up into the corner, and from then on he knows what the thing up there is.
// The world is slow meanwhile (sim/cells.js), so this runs on real time, by the browser's own clock.
const WIDE = 23, MEET = 170, HOLD = 640, HOME = 290, SLAM = 'cubic-bezier(.6,0,.9,.5)';
export class Fuse {
  constructor(root, hud) {
    this.root = root; this.hud = hud; this.box = null;
  }
  get on() { return !!this.box; }
  // e: the event. at(x, y): a point of the level in pixels. u: one rem. said: where the titan's words are, if he's talking.
  start(e, run, at, u, said) {
    this.stop(); this.off = false; this.hits = run.hits; this.pair = run.cells.join(''); const H = this.hud, bad = run.adapted && run.cells.includes(run.adapted) ? run.adapted : null, home = H.cap.getBoundingClientRect(), W = WIDE * u, h = W * .456, still = calm();
    const box = this.box = el('fuse', `<i class="veil"></i><div class="duo">${capsule()}${capsule()}<i class="spark">${'<u></u>'.repeat(10)}</i></div><b></b>`), [veil, duo, name] = box.children, [A, B, spark] = duo.children;
    dose(A, [e.a, e.b], bad); dose(B, [e.a, e.b], bad); A.classList.add('L'); B.classList.add('R'); name.textContent = gunSpec(e.key).name; this.root.append(box);
    // Above him; if there's no room or something is in the way there, beside him or below.
    const p = at(run.p.x, run.p.y + .9), w = Math.max(W, name.offsetWidth), tall = h + 4.9 * u, m = Math.abs(at(run.p.x, run.p.y + 1.9).y - p.y), gap = 1.2 * u;
    const keep = (x, y) => [Math.min(innerWidth - w / 2 - 2 * u, Math.max(w / 2 + 2 * u, x)), Math.min(innerHeight * .95 - tall, Math.max(innerHeight * .06, y))];
    let best = null, least = 1e9; for (const q of [[p.x, p.y - m - gap - tall], [p.x + w / 2 + m + gap, p.y - tall / 2], [p.x - w / 2 - m - gap, p.y - tall / 2], [p.x, p.y + m + gap]]) { const [x, y] = keep(...q), B = { left: x - w / 2, right: x + w / 2, top: y, bottom: y + tall }, c = (busy(run, at, B) + (said && B.left < said.right && B.right > said.left && B.top < said.bottom && B.bottom > said.top ? 9 : 0)) * 100 + Math.hypot(x - q[0], y - q[1]) / u; if (c < least) { least = c; best = [x, y]; } }
    const [X, Y] = best, cy = Y + h / 2, s = home.width / W, hx = home.left + home.width / 2 - X, hy = home.top + home.height / 2 - cy, c = at(e.x, e.y), corner = `translate(${hx}px,${hy}px) scale(${s})`;
    duo.style.cssText = `left:${X - W / 2}px;top:${Y}px;width:${W}px;height:${h}px`; name.style.cssText = `left:${X - name.offsetWidth / 2}px;top:${Y + h + .9 * u}px`;
    // Until it's back, the corner is empty: that's where he took it from.
    H.away(run); const go = (e, k, o) => e.animate(k, { fill: 'both', ...o });
    go(veil, [{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .62 }, { opacity: 0 }], { duration: HOLD + HOME });
    if (still) go(duo, [{ opacity: 0 }, { opacity: 1 }], { duration: 120 }); else {
      go(A, [{ transform: corner, easing: SLAM }, { transform: 'none', offset: .55 }, { transform: 'translateX(-4%)', offset: .7 }, { transform: 'none' }], { duration: MEET / .55 });
      go(B, [{ transform: `translate(${c.x - X - .19 * W * .3}px,${c.y - cy}px) scale(.3)`, easing: SLAM }, { transform: 'none', offset: .55 }, { transform: 'translateX(4%)', offset: .7 }, { transform: 'none' }], { duration: MEET / .55 });
      go(spark, [{ transform: 'scale(.55)', opacity: 0 }, { transform: 'scale(.8)', opacity: 1, offset: .12 }, { transform: 'scale(1.18)', opacity: 0 }], { duration: 330, delay: MEET - 20 });
    }
    go(name, still ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(2.1)' }, { opacity: 1, transform: 'none', offset: .75, easing: 'ease-out' }, { transform: 'scale(1.04)', offset: .88 }, { opacity: 1, transform: 'none' }], { duration: 150, delay: MEET + 25, easing: SLAM });
    name.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, delay: HOLD, fill: 'forwards' });
    const last = duo.animate(still ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none' }, { transform: `translate(${hx * .28}px,${hy * .5}px) scale(${1 + (s - 1) * .3})`, offset: .45 }, { transform: corner }], { duration: HOME, delay: HOLD, easing: 'cubic-bezier(.5,0,.75,.6)', fill: 'forwards' });
    last.onfinish = () => { if (this.box !== box) return; this.stop(); H.back(this.run); }; this.run = run;
  }
  // It says what he has. Hurt, or one half gone while it's still up: the picture is his again at once.
  frame(run) {
    const box = this.box; if (!box || this.off || run.hits === this.hits && run.cells.join('') === this.pair) return;
    this.off = true; box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: 'forwards' }).onfinish = () => { if (this.box !== box) return; this.stop(); this.hud.back(run); };
  }
  // A new level, a new try, or the next pair already: gone, and the corner is right again.
  stop() { this.box?.remove(); this.box = null; }
}
