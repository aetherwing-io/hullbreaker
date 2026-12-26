import { get } from '../core/net.js';
import { el } from './dom.js';
import { covers, TOO_MUCH, EMPTIER } from './room.js';

// What the titan says, written as it says it. The words come from the same file
// as the recordings. Nothing else in the game speaks, and only one line is ever
// up: a new one takes the old one's place.
//
// Captions keep their own clock. While a recording plays it is the recording's;
// otherwise it is the run's, so pausing, slow motion and fast forward all just
// work. The stylesheet describes the breath in and out; --t and --o say how far
// along it is.

// Two lines start over an empty floor that RIG, or the thing under him, is about to fill.
// They play in the same place every time, so they are simply told.
const HIGH = new Set(['rash_1', 'rash_4', 'rash_6', 'end_small', 'five_7', 'shock_falling', 'bite_3']);   // end_small: RIG stands at the bottom of that picture. bite_3: it's the fish that asks, and its head is up there
// One row at the very top. sign_1 is his very first line: at the bottom the first crabs come up at RIG's feet, and any higher it lies across the drawing he's talking about.
const TOP = new Set(['end_small', 'sign_1']);
// Written, not recorded yet. Once lines.json knows one, that counts.
const SOON = { bite_3: 'Is everybody off?', end_felt: 'That one I felt.', end_small: 'You are still very small.' };

// What it says about cells, or RIG's rank, is said in passing. Not while a boss is dying. (sound.js stops the same ones.)
const ASIDE = /^(adapt|mutate|rise|gun|fall|idle)_/;

// Somebody is shooting, or about to. Nobody can read a line that's still being written and stay whole.
const hot = run => { const p = run?.p, D = run?.duel; if (D && !run.over) return D.f?.st !== 'dying' && !D.end;      // Killer T never lets up. What's asked when he's lying there may take its time
  return !!p && !run.ending && !run.over && (run.bolts.some(b => Math.abs(b.x - p.x) < 14 && Math.abs(b.y - p.y) < 9) || run.foes.some(f => !f.dead && f.token && Math.abs(f.x - p.x) < 18 && Math.abs(f.y - p.y) < 11)); };

const extent = p => { const r = document.createRange(); r.selectNodeContents(p); return r.getBoundingClientRect(); };

// After these it's quiet, on the screen too: his last breath, just before RIG comes down on his lungs.
const HUSH = new Set(['shock_falling']);
const ASTRAY = { shock_falling: '15vw 0' };   // off to one side: he flies right through the middle
export class Voice {
  constructor(root, sound) { this.root = root; this.sound = sound; this.lines = {}; this.line = null; this.run = null; this.at = 0; }
  async load() { try { this.lines = await get('sound/voice/lines.json'); if (this.sound) this.sound.lines = this.lines; } catch {} }
  clear() { this.root.replaceChildren(); this.line = null; }
  // The recording leads whenever there is sound. Without it, the words go alone.
  cue(id) { const q = this.sound; if (!(q?.awake && q.man?.voice[id])) this.show(id); }
  // Low, unless that would sit on the fight and high would not. Decided once: the words never move.
  high(id, p, ink) {
    const run = this.run; if (HIGH.has(id) || TOP.has(id) || run?.boss?.k === 'face') return true;      // the Face: RIG stands at the bottom, and it looks at you from the middle
    if (!run || !this.look || run.ending || run.over) return false;
    const cover = () => covers(run, (x, y) => this.look(run, x, y), extent(ink));
    const low = cover(); if (low <= TOO_MUCH) return false;
    p.classList.add('high'); const top = cover(); p.classList.remove('high');
    return low - top > EMPTIER;
  }
  // A line that's on its way out already goes on going: cut now, it would come back at full strength and fade a second time.
  hush() { const L = this.line; if (L && L.t < L.end) L.cut ??= L.t; }
  // In the middle of a word: what hasn't been said yet doesn't come any more.
  breakOff(id) { const L = this.line; if (L?.id === id && L.t < L.end) { L.quick = true; L.cut = L.stop = L.t; L.clip = null; } }
  frame(run, dt) {
    let d = run ? run.time - this.at : 0;
    if (run !== this.run || d < 0) d = dt;                      // back at a checkpoint, or a new level
    this.run = run; this.at = run?.time || 0;
    const s = this.sound?.saying;
    if (s && !s.wait && s !== this.said) { this.said = s; if (!(this.solemn && ASIDE.test(s.id))) this.show(s.id, s.dur, s); }
    const L = this.line; if (!L) return;
    if (this.solemn && !L.quick && ASIDE.test(L.id)) { L.quick = true; L.cut = Math.min(L.t, L.cut ?? L.end); }
    if (L.clip && L.clip === s) L.t = Math.max(L.t, s.t); else L.t += d;
    if (L.id === 'ear_1' && run?.ending?.t > .5) L.cut ??= L.t;   // the shot was the answer, however we got past it
    // In the ending a line stays a while, and takes its time going.
    const slow = !!run?.ending && L.cut === undefined, out = L.t - (L.cut ?? (slow ? Math.max(L.end, L.stay) : L.end)), len = slow ? 3.6 : L.quick ? .5 : 1.8;
    if (out >= len) return this.clear();
    if (!L.whole && L.stop === undefined && hot(run)) L.all = -1;      // all of it, now
    if (!L.whole) L.el.style.setProperty('--t', (L.stop ?? L.t).toFixed(3)); if (!L.whole && L.stop === undefined && L.t > L.all) { L.whole = true; L.el.classList.add('whole'); }
    if (out > 0) { L.el.style.setProperty('--len', len + 's'); L.el.style.setProperty('--o', out.toFixed(3)); L.el.classList.add('out'); }
  }
  show(id, dur, clip) {
    const L = this.lines[id] || SOON[id], text = (typeof L === 'string' ? L : L?.text || '').trim();
    if (!text) return;
    dur ||= L.dur || .8 + text.length * .085;
    const words = text.toUpperCase().split(/\s+/), size = words.map(w => w.length + 1.5), all = size.reduce((a, b) => a + b, 0);
    const p = el(id.startsWith('rig') ? 'line rig' : 'line'), n = text.length, last = TOP.has(id), rows = n > 24 && !(last && innerWidth > innerHeight * 1.3) ? 2 : 1; if (last) p.classList.add('top'); if (id === 'bite_3') p.classList.add('left');
    p.style.setProperty('--size', Math.min(rows > 1 ? 4.2 : 6.4, 80 / (n / rows * 1.12)).toFixed(2)); p.style.setProperty('--t', 0);
    // Several sentences: a line breaks between them, never inside one.
    const parts = text.match(/[^.!?]+[.!?]+/g) || [], whole = parts.length > 1 && parts.every(s => s.trim().length <= 24);
    let at = 0;
    const when = words.map((w, i) => { const t = (L.words?.[i] ?? at / all * dur * .92).toFixed(2); at += size[i]; return t; });
    if (words[1] && words[0].length === 1) when[1] = when[0];   // an I standing there by itself looks like a fault
    // Four copies on top of each other: the shadow, the letters, and the same letters breathed
    // on, twice. Each is drawn once. Fading a line with its shadow and a blur on it meant drawing
    // those huge letters anew in every picture; now only how much you see of each copy changes.
    const copy = k => { const c = el(k, '', 'i'); if (k !== 'ink') c.setAttribute('aria-hidden', 'true'); let room = c; words.forEach((w, i) => { if (whole && room === c) c.append(room = el('keep', '', 'b')); const q = el('', w, 'span'); q.style.setProperty('--at', when[i]); room.append(q, ' '); if (whole && /[.!?]$/.test(w)) (room = c).append(' '); }); return c; };
    const ink = copy('ink'); p.append(copy('shade'), ink, copy('soft'), copy('mist'));
    this.root.replaceChildren(p); if (this.high(id, p, ink)) p.classList.add('high'); if (ASTRAY[id]) p.style.translate = ASTRAY[id]; if (this.run?.boss?.k === 'face' && !this.run.ending) p.classList.add('lidline'); const box = extent(ink);
    p.style.setProperty('--wide', (1 + (id.startsWith('rig') ? .12 : .04) * parseFloat(getComputedStyle(p).fontSize) * (n / rows) / Math.max(1, box.width)).toFixed(4));   // letters drift apart as they go
    // The last question stays up until it's answered.
    this.line = { id, el: p, clip, box, t: 0, all: Math.max(...when) + 1.1, end: id === 'ear_1' ? 60 : dur + (HUSH.has(id) ? .05 : .9), stay: Math.max(3.5, dur + (HUSH.has(id) ? .3 : 1.6)) };
  }
}
