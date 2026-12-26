// save.js exactly as it was online from v2.4.0 to v2.4.0, only its imports are written out here. Never change it: tools/saves.mjs needs to know what it does to a save of today.
const ORDER = ["itch","rash","fever","chills","nausea","sepsis","shock"], KEY = 'hullbreaker.titan.1';
const BEASTS = [
  { id: 'titan', name: 'TITAN', levels: ORDER, end: ORDER[ORDER.length - 1] },
  { id: 'brittle', name: 'BRITTLE', levels: ['five'], end: null, after: 'titan' },
];
const TITAN = BEASTS[0].id;
const beastOf = level => BEASTS.find(b => b.levels.includes(level)) || null;

// What we remember between visits. Storage may be full, blocked or absent
// (private windows); then everything still works and is forgotten on close.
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
const blank = () => ({ far: 0, here: 0, done: false, past: {}, best: {}, taught: {}, heard: {}, climb: null, others: {}, felled: {}, who: TITAN, guns: {}, hound: false, news: 3, set: { sfx: 1, music: .8, voice: 1, auto: true } });
// One climb for each monster: the titan's is `climb`, as it always was, everybody else's is in `others`, by name.
// felled: which of the others he has beaten (for the titan that's `done`). who: the one he was last at.
// Until v2.3.3 a level opened by its link was written over the titan's climb. One like that is put where it belongs.
// A half-finished climb: { level, from: { x, y, i } or null for its start, cells,
// score, flags, seed, heat, tally, carry }. Anything odd is dropped, not repaired.
const num = v => typeof v === 'number' && isFinite(v);
const sane = c => (c && typeof c.level === 'string' && Array.isArray(c.cells) && c.cells.length > 0 && c.cells.length < 3 && c.cells.every(e => 'RASB'.includes(e)) && num(c.score) && num(c.seed) && (!c.from || (num(c.from.x) && num(c.from.y) && num(c.from.i))) ? c : null);
// Whose climb is whose. Only a level that's still there and belongs to somebody counts.
function ours(d, s) {
  for (const b of BEASTS) if (b.id !== TITAN) { const c = sane(s.others?.[b.id]); if (c && beastOf(c.level) === b) d.others[b.id] = c; if (s.felled?.[b.id] === true) d.felled[b.id] = true; }
  const c = sane(s.climb), who = c && beastOf(c.level)?.id; if (who === TITAN) d.climb = c; else if (who) d.others[who] ||= c;
  if (BEASTS.some(b => b.id === s.who)) d.who = s.who;
}
function load() {
  const d = blank();
  try {
    let s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') { s = moved(s); Object.assign(d.past, s.past); d.far = place(s.at || FIRST[s.far | 0]); d.here = Math.min(d.far, s.here ? place(s.here) : d.far); d.hound = !!s.hound; if (d.done = !!s.done) d.far = d.here = ORDER.length - 1; if (num(s.last?.g) && Array.isArray(s.last.seen)) d.last = { g: s.last.g, seen: s.last.seen.filter(l => typeof l === 'string') }; Object.assign(d.best, s.best); Object.assign(d.taught, s.taught); Object.assign(d.heard, s.heard); for (const k in s.guns) if (/^[RASB]{1,2}$/.test(k)) d.guns[k] = 1; Object.assign(d.set, s.set); ours(d, s); d.news = s.news ?? (d.far || d.climb || Object.keys(d.taught).length ? 0 : 3); d.news |= LATER[d.climb?.level] || 0; }
  } catch {}
  return d;
}
export const save = {
  ...load(),
  // The climb he has in this monster, and how things stand there: 'down' when it's beaten and nobody has begun again, or 'up'.
  of(who) { return (who === TITAN ? this.climb : this.others[who]) || null; },
  stands(who) { return (who === TITAN ? this.done : this.felled[who]) && !this.of(who) ? 'down' : 'up'; },
  // The monsters he may go to.
  beasts() { return BEASTS.filter(b => !b.after || (b.after === TITAN ? this.done : this.felled[b.after]) || this.of(b.id)); },
  put() { try { localStorage.setItem(KEY, JSON.stringify({ v: MOVED ? V : undefined, at: ORDER[this.far], here: ORDER[this.here], done: this.done, past: this.past, best: this.best, taught: this.taught, heard: this.heard, last: this.last, hound: this.hound, climb: this.climb, others: this.others, felled: this.felled, who: this.who, guns: this.guns, set: this.set, news: this.news })); } catch {} },
  // null: there's nothing to go on with in `who`. A level that belongs to no monster (an arena) isn't kept.
  hold(climb, who = climb ? beastOf(climb.level)?.id : TITAN) {
    if (!who) return; let c = null; try { c = climb && JSON.parse(JSON.stringify(climb)); } catch { /* then there's none */ }
    if (who === TITAN) this.climb = c; else if (c) this.others[who] = c; else delete this.others[who]; this.put();
  },
  // Every level he may start at.
  open() { return ORDER.filter((id, i) => i <= this.far || this.best[id]); },
  // He has finished `id`: which one is next? The one after it, but not one he's been through before
  // its turn. And if this one was before its turn, it's back to where he really is.
  after(id) {
    const i = ORDER.indexOf(id), past = { ...this.past }; if (i > this.here && id in past) { this.past[id] = 1; this.put(); return ORDER[this.here]; }
    let n = i + 1; while (n < ORDER.length - 1 && past[ORDER[n]]) delete past[ORDER[n++]];
    this.past = past; if (i >= this.here) this.here = n; this.far = Math.max(this.far, this.here); this.put(); return ORDER[n];
  },
  again() { for (const id in this.past) this.past[id] = 0; this.put(); },   // from the start: all of it, in its order
  // Who has a save from before RIG learnt his new moves is told once. 1: has slid, 2: has dived, 3: knows. New players are taught as they go.
  told(n) { if ((this.news | n) !== this.news) { this.news |= n; this.put(); } },
  fresh(id) { return !!LATER[id] && !(this.news & LATER[id]) && !this.best[id] && ORDER.includes(id) && ORDER.indexOf(id) < this.here; },
  begun(id) { if (LATER[id]) this.told(LATER[id]); },
  // Every gun he has had in his life, by its key.
  had(key) { if (!this.guns[key]) { this.guns[key] = 1; this.put(); } },
  taughtOne(k) { if (!this.taught[k]) { this.taught[k] = 1; this.put(); } },
  // Keeps the best of each figure separately. Returns which ones were beaten.
  // last: what he was told, so that nobody reads the same line twice in one climb.
  score(id, r, last) {
    const b = (this.best[id] ||= {}), up = {};
    if (!(b.time <= r.time)) { up.time = b.time !== undefined; b.time = r.time; }
    if (!(b.score >= r.score)) { up.score = b.score !== undefined; b.score = r.score; }
    if (!(b.grade >= r.grade)) { up.grade = b.grade !== undefined; b.grade = r.grade; }
    if (last) this.last = last; this.put();
    return up;
  },
};
