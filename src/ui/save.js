import { ORDER } from '../levels/index.js';
import { BEASTS, FIRST as TITAN, beastOf } from '../levels/beasts.js';
import { KEY, TWIN } from '../core/finale.js';

// What we remember between visits. Storage may be full, blocked or absent
// (private windows); then everything still works and is forgotten on close.
//
// Nobody's save is ever lost. An old tab may write late, two tabs may play at once, a release may be taken back. So
// 1. nothing is ever written over what's there: put() reads it first and joins the two (join: nothing gets less);
// 2. everything stands there twice. KEY is what every version ever online reads and writes, and an old one writes over it
//    without looking. TWIN the old ones don't know. Whatever is missing or broken in one comes back from the other;
// 3. what one can't join has a time in it, `when`: the climbs, the settings, the hints, and the whole. An old version hands on
//    the times inside those without knowing them, but not the one of the whole. That's how we see that it wrote last;
// 4. what he ends or resets himself leaves a time behind too (`gone`, and the one in `taught`), or it would come back;
// 5. what this version doesn't know was written by a newer one, and stays (`rest`, `aside`).
// tools/saves.mjs tries all that, with every save.js there ever was.
//
// How far we got is kept by name, so new levels may come in between. FIRST: version 1.0 counted.
const FIRST = ['itch', 'rash', 'fever', 'sepsis'];
// Levels that joined later, each with its own bit of news. Whoever was already past them is told until he starts one.
const LATER = { nausea: 4, chills: 8 };
// The order of version 2.0 and 2.1: the gut came third. Now the hands drop RIG into it, and it comes fifth.
const SECOND = ['itch', 'rash', 'nausea', 'fever', 'chills', 'sepsis'];
// New saves say in which order they were made (v: 3). One without that mark is put right once, here, and
// the rule is that nobody loses a level he could start:
//   far    the furthest level open to him: whatever was open in his order still is
//   here   where he really is: the first level of the new order he hasn't been to, or was in. CONTINUE means this one
//   past   the open levels beyond that. 1: he's been through it, so his way leads past it once. 0: he hasn't
//   climb  goes on where it was, in any level. Finish one that's beyond `here`, and `here` is next
const MOVED = ORDER.indexOf('nausea') > ORDER.indexOf('fever'), V = 3, place = id => Math.max(0, ORDER.indexOf(id));
function moved(s) {
  if (!MOVED || s.v >= V || s.done) return s;
  // Version 1.0 counted, and knew neither the gut nor the shoulder. Later ones wrote the name.
  const at = s.at || FIRST[s.far | 0], upTo = l => l.slice(0, Math.max(0, l.indexOf(at)) + 1), open = upTo(s.at ? SECOND : FIRST), through = upTo(SECOND).slice(0, -1).concat(Object.keys(s.best || {}));
  let here = 0; while (here < ORDER.length - 1 && through.includes(ORDER[here])) here++;
  const far = Math.max(here, ...open.map(place)), past = {}; for (const id of ORDER.slice(here + 1, far + 1)) past[id] = s.best?.[id] ? 1 : 0;
  return { ...s, at: ORDER[far], here: ORDER[here], past };
}
const blank = () => ({ when: 0, far: 0, here: 0, done: false, past: {}, best: {}, taught: {}, heard: {}, climb: null, others: {}, felled: {}, who: TITAN, guns: {}, hound: false, last: undefined, news: 3, gone: {}, seen: {}, rest: {}, aside: {}, set: { sfx: 1, music: .8, voice: 1, auto: true } });
// One climb for each monster: the titan's is `climb`, as it always was, everybody else's is in `others`, by name.
// felled: which of the others he has beaten (for the titan that's `done`). who: the one he was last at.
// Until v2.3.3 a level opened by its link was written over the titan's climb. One like that is put where it belongs.
// A half-finished climb: { level, from: { x, y, i } or null for its start, cells,
// score, flags, seed, heat, tally, carry }. Anything odd is dropped, not repaired.
const num = v => typeof v === 'number' && isFinite(v);
const sane = c => (c && typeof c.level === 'string' && Array.isArray(c.cells) && c.cells.length > 0 && c.cells.length < 3 && c.cells.every(e => 'RASB'.includes(e)) && num(c.score) && num(c.seed) && (!c.from || (num(c.from.x) && num(c.from.y) && num(c.from.i))) ? c : null);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
// Our own clock never goes back, not even when the computer's does: later is always more.
let latest = 0; const time = v => { v = num(v) && v > 0 && v < 9e15 ? v : 0; latest = Math.max(latest, v); return v; }, now = () => (latest = Math.max(Date.now(), latest + 1));

// ---- One of the two places, as it stands there. null: nothing, or nothing that can be read.
const KNOWN = new Set(['v', 'far', 'at', 'here', 'done', 'past', 'best', 'taught', 'heard', 'last', 'hound', 'climb', 'others', 'felled', 'who', 'guns', 'set', 'news', 'when', 'gone', 'seen']);
function read(key) {
  let s; try { s = JSON.parse(localStorage.getItem(key)); } catch { return null; } if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
  const d = blank(); for (const k in s) if (!KNOWN.has(k)) d.rest[k] = s[k];
  for (const k of ['at', 'here']) if (typeof s[k] === 'string' && !ORDER.includes(s[k])) d.aside[k] = s[k];   // a level from a newer version
  s = moved({ ...s, best: obj(s.best) }); d.when = time(s.when); d.done = !!s.done; d.hound = !!s.hound; Object.assign(d.past, obj(s.past));
  for (const id in s.best) if (s.best[id] && typeof s.best[id] === 'object') d.best[id] = s.best[id];
  d.far = place(s.at || FIRST[s.far | 0]); d.here = Math.min(d.far, s.here ? place(s.here) : d.far); if (d.done) d.far = d.here = ORDER.length - 1;
  for (const k of ['taught', 'heard', 'gone']) Object.assign(d[k], obj(s[k])); for (const id in d.gone) d.gone[id] = time(d.gone[id]);
  for (const k in obj(s.set)) if (!(k in d.set) || typeof s.set[k] === typeof d.set[k]) d.set[k] = s.set[k]; if (d.set.pads) d.set.pads = obj(d.set.pads);
  if (num(s.last?.g) && Array.isArray(s.last.seen)) d.last = { g: s.last.g, seen: s.last.seen.filter(l => typeof l === 'string') };
  for (const id in obj(s.seen)) if (typeof s.seen[id]?.what === 'string') d.seen[id] = { what: s.seen[id].what, when: time(s.seen[id].when), doubt: s.seen[id].doubt === true };
  // Whose climb is whose. One in a level or a monster nobody here knows is kept for whoever does.
  for (const id in obj(s.others)) { const c = sane(s.others[id]), b = c && beastOf(c.level); if (c && id !== TITAN && (!b || b.id === id)) d.others[id] = c; }
  for (const id in obj(s.felled)) if (s.felled[id] === true) d.felled[id] = true;
  for (const k in obj(s.guns)) if (/^[RASB]{1,2}$/.test(k)) d.guns[k] = 1;
  const c = sane(s.climb), b = c && beastOf(c.level); if (b?.id === TITAN) d.climb = c; else if (b) d.others[b.id] ||= c; else if (c) d.aside.climb = c;
  if (BEASTS.some(b => b.id === s.who)) d.who = s.who;
  d.news = num(s.news) ? s.news : d.far || d.climb || Object.keys(d.taught).length ? 0 : 3; d.news |= LATER[d.climb?.level] || 0;
  return d;
}

// ---- Two memories of one player become one, and nothing gets less. Where there's nothing to compare, the later one counts.
const each = (a, b, f) => Object.fromEntries([...new Set([...Object.keys(b), ...Object.keys(a)])].map(k => [k, k in a && k in b ? f(a[k], b[k]) : k in a ? a[k] : b[k]]));
const most = (x, y) => (num(x) && num(y) ? Math.max(x, y) : x || y), later = (x, y) => (!x || !y ? x || y : time(y.when) > time(x.when) ? y : x);
const better = (x, y) => ({ ...y, ...x, ...each(x, y, (p, q) => (num(p) && num(q) ? Math.max(p, q) : p)), ...(num(x.time) && num(y.time) && { time: Math.min(x.time, y.time) }) });
function join(a, b) {
  if (b.when > a.when) [a, b] = [b, a];
  const d = { ...blank(), when: a.when, done: a.done || b.done, far: Math.max(a.far, b.far), here: Math.max(a.here, b.here), news: a.news | b.news, who: a.who, last: a.last || b.last, hound: a.done || !b.done ? a.hound : b.hound, seen: each(a.seen, b.seen, later) };
  // The way there is his who has come further. Every open level beyond it says whether he's been through.
  const w = b.here > a.here ? [b, a] : [a, b]; for (const id of ORDER.slice(d.here + 1, d.far + 1)) d.past[id] = w[0].past[id] ?? w[1].past[id] ?? (a.best[id] || b.best[id] ? 1 : 0);
  d.best = each(a.best, b.best, better); d.heard = each(a.heard, b.heard, most); d.gone = each(a.gone, b.gone, most); d.felled = { ...b.felled, ...a.felled }; d.guns = { ...b.guns, ...a.guns };
  d.set = later(a.set, b.set); d.taught = time(a.taught.when) === time(b.taught.when) ? each(a.taught, b.taught, most) : later(a.taught, b.taught);   // SHOW HINTS AGAIN forgets them, in every tab
  const alive = (c, id) => (c && !(d.gone[id] >= time(c.when)) ? c : null);
  d.climb = alive(later(a.climb, b.climb), TITAN); d.others = each(a.others, b.others, later); for (const id in d.others) if (!alive(d.others[id], id)) delete d.others[id];
  d.rest = { ...b.rest, ...a.rest }; d.aside = { ...b.aside, ...a.aside }; return d;
}

// ---- Both places together. If an old version wrote KEY last, its half-finished climbs have no time, or the one we gave them.
// The first time we see one it's new, and that's when it was written. The same one again is an old tab that still remembers it.
// Is it behind ours, or have we ended ours? Then it may be a tab that has slept since before us: we only make a note of it (doubt),
// and believe the next one that's different, because then he's really playing there. Unless that tab has read what we wrote: it has our
// time in its settings. Then it knew ours, and what it has now came later.
const print = c => [c.level, c.score, c.seed, c.from?.x, c.from?.i].join(), way = c => (beastOf(c.level)?.levels.indexOf(c.level) ?? 0) * 100 + (c.from?.i ?? -1), behind = (x, y) => way(x) < way(y);
function stored(noted = {}) {   // noted: what this tab has seen since it last wrote
  const a = read(KEY), b = read(TWIN); if (!a) return b; if (a.when) return b ? join(a, b) : a;
  const first = !b?.when;   // this version has never run here. A TWIN without a time isn't ours
  if (!first) a.seen = each(b.seen, noted, later);
  const knew = a.set.when > 0 && a.set.when === b?.set.when;
  for (const [id, c] of Object.entries({ ...a.others, ...(a.climb && { [TITAN]: a.climb }) })) if (!c.when) {
    const what = print(c), old = a.seen[id], ours = first ? null : id === TITAN ? b.climb : b.others[id];
    if (old?.what !== what) a.seen[id] = { what, when: now(), doubt: !first && !knew && !old?.doubt && (ours ? behind(c, ours) : !!b.gone[id]) };
    if (!first) c.when = a.seen[id].doubt ? 0 : a.seen[id].when;
  }
  if (first) return a;
  // An old tab that isn't as far as we know him to be has slept since: its climbs are long over. If he has beaten the titan there, ours is.
  if (a.done !== b.done ? b.done : a.far < b.far) { a.climb = null; a.others = {}; } else if (a.done && !b.done) { a.gone[TITAN] = now(); if (a.climb) a.climb.when = now(); }
  // Settings with our time in them that aren't ours any more: he has changed them there.
  if (a.set.when && a.set.when === b.set.when && JSON.stringify(a.set) !== JSON.stringify(b.set)) a.set.when = now();
  return join(b, a);
}
// An old version gets no level it doesn't know: that stands only in TWIN.
function write(d) {
  const { far, here, rest, aside, ...is } = d, s = { ...rest, ...is, v: MOVED ? V : undefined, at: ORDER[far], here: ORDER[here] };
  for (const [key, t] of [[KEY, s], [TWIN, { ...s, ...aside }]]) try { localStorage.setItem(key, JSON.stringify(t)); } catch { /* full or forbidden: then the other one, or none */ }
}
// What throws here nobody has thought of: then he plays on without it, and it stays as it stands there.
function load() { let d = null; try { d = stored(); } catch (e) { console.error('save:', e); } if (!d) return blank(); d.when = now(); d.set.when ||= d.when; write(d); return d; }   // at once: from here on it stands there twice
const first = load(), FIELDS = Object.keys(first); let was = JSON.stringify(first.set);
export const save = {
  ...first,
  // Take in what others have written since. The settings stay the same object: an open menu holds on to them.
  // false: it couldn't be read. Then nothing is written over it either, and the game goes on.
  sync() {
    const { set } = this; let j; try { const d = stored(this.seen); if (!d) return true; if (JSON.stringify(set) !== was) set.when = now(); j = join(this, d); } catch { return false; }   // set: he has just changed them himself
    if (j.set !== set) { for (const k in set) delete set[k]; Object.assign(set, j.set); } Object.assign(this, j, { set }); was = JSON.stringify(set); return true;
  },
  // First read and join, then change, then write: what he does now is later than anything that stands there.
  put(change) { const ok = this.sync(); change?.(); this.when = now(); if (ok) write(Object.fromEntries(FIELDS.map(k => [k, this[k]]))); },
  // Another tab has written, or this one has come back to the front. Only read, never answered, or two tabs would never stop.
  // changed: whoever shows any of it (ui.js) hears about it. A climb that's under way goes on as it is; its next checkpoint joins them.
  look() { const all = () => JSON.stringify(FIELDS.map(k => (k === 'when' ? 0 : this[k]))), old = all(); this.sync(); if (all() !== old) this.changed?.(); },
  // The climb he has in this monster, and how things stand there: 'down' when it's beaten and nobody has begun again, or 'up'.
  of(who) { const c = who === TITAN ? this.climb : this.others[who]; return c && beastOf(c.level) ? c : null; },
  stands(who) { return (who === TITAN ? this.done : this.felled[who]) && !this.of(who) ? 'down' : 'up'; },
  // The monsters he may go to.
  beasts() { return BEASTS.filter(b => !b.after || (b.after === TITAN ? this.done : this.felled[b.after]) || this.of(b.id)); },
  // null: there's nothing to go on with in `who`. A level that belongs to no monster (an arena) isn't kept.
  hold(climb, who = climb ? beastOf(climb.level)?.id : TITAN) {
    if (!who) return; let c = null; try { c = climb && JSON.parse(JSON.stringify(climb)); } catch { /* then there's none */ }
    this.put(() => {
      if (c) c.when = now(); else this.gone[who] = now();
      if (who === TITAN) { this.climb = c; delete this.aside.climb; } else if (c) this.others[who] = c; else delete this.others[who];
    });
  },
  // Every level he may start at.
  open() { return ORDER.filter((id, i) => i <= this.far || this.best[id]); },
  // He has finished `id`: which one is next? The one after it, but not one he's been through before
  // its turn. And if this one was before its turn, it's back to where he really is.
  after(id) {
    this.sync(); const i = ORDER.indexOf(id), past = { ...this.past }; if (i > this.here && id in past) { this.past[id] = 1; this.put(); return ORDER[this.here]; }
    let n = i + 1; while (n < ORDER.length - 1 && past[ORDER[n]]) delete past[ORDER[n++]];
    this.past = past; if (i >= this.here) this.here = n; this.far = Math.max(this.far, this.here); this.put(); return ORDER[n];
  },
  again() { this.sync(); for (const id in this.past) this.past[id] = 0; this.put(); },   // from the start: all of it, in its order
  // Who has a save from before RIG learnt his new moves is told once. 1: has slid, 2: has dived, 3: knows. New players are taught as they go.
  told(n) { if ((this.news | n) !== this.news) { this.news |= n; this.put(); } },
  fresh(id) { return !!LATER[id] && !(this.news & LATER[id]) && !this.best[id] && ORDER.includes(id) && ORDER.indexOf(id) < this.here; },
  begun(id) { if (LATER[id]) this.told(LATER[id]); },
  // Every gun he has had in his life, by its key.
  had(key) { if (!this.guns[key]) { this.guns[key] = 1; this.put(); } },
  forget() { this.put(() => { this.taught = { when: now() }; }); },   // SHOW HINTS AGAIN
  taughtOne(k) { if (!this.taught[k]) { this.taught[k] = 1; this.put(); } },
  // Keeps the best of each figure separately. Returns which ones were beaten.
  // last: what he was told, so that nobody reads the same line twice in one climb.
  score(id, r, last) {
    this.sync(); const b = (this.best[id] ||= {}), up = {};
    if (!(b.time <= r.time)) { up.time = b.time !== undefined; b.time = r.time; }
    if (!(b.score >= r.score)) { up.score = b.score !== undefined; b.score = r.score; }
    if (!(b.grade >= r.grade)) { up.grade = b.grade !== undefined; b.grade = r.grade; }
    if (last) this.last = last; this.put();
    return up;
  },
};
if (globalThis.document) { for (const e of ['storage', 'pageshow']) addEventListener(e, () => save.look()); document.addEventListener('visibilitychange', () => { if (!document.hidden) save.look(); }); }
