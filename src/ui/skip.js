// The ending can be skipped, but not by accident: whoever has been jumping for an hour goes on hitting
// that key, and would never hear his last words. So it takes a second of holding anything down, and a
// tap only says so. In the first seconds nobody has asked for anything: that's still the last shot.
const LONG = 1, EARLY = 3, SAY = 2;
let el = null, cur = null, age = 0, free = false, was = false, held = 0, say = 0, fingers = 0;
for (const k of ['touchstart', 'touchend', 'touchcancel']) addEventListener(k, e => { fingers = e.touches.length; }, { capture: true, passive: true });
const down = q => q.down.size > 0 || q.buttons > 0 || fingers > 0 || q.pads.some(({ g }) => g.buttons.some(b => b.pressed));
export function skip(run, input, dt) {
  const e = run?.ending || null; if (e !== cur) { cur = e; age = held = say = 0; free = false; }
  if (e) {
    const on = down(input); age += dt; if (age < EARLY) free = false; else if (!on) free = true;   // let go first
    if (free && on && !was) say = SAY; was = on; held = free && on ? held + dt : 0; say = Math.max(0, say - dt);
    if (held > LONG) { held = say = 0; free = false; e.skip = true; }
  }
  const show = !!e && (say > 0 || held > .1); if (!show && !el) return;
  if (!el) { el = document.createElement('div'); el.id = 'skip'; el.innerHTML = '<span>Hold to skip</span><i><b></b></i>'; document.body.append(el); }
  el.classList.toggle('on', show); el.querySelector('b').style.transform = `scaleX(${Math.min(1, held / LONG).toFixed(3)})`;
}
