// save.js exactly as it was online from v2.0.0 to v2.1.2, only its imports are written out here. Never change it: tools/saves.mjs needs to know what it does to a save of today.
const ORDER = ["itch","rash","nausea","fever","chills","sepsis"], KEY = 'hullbreaker.titan.1';

// What we remember between visits. Storage may be full, blocked or absent
// (private windows); then everything still works and is forgotten on close.
// How far we got is kept by name, so new levels may come in between. FIRST: version 1.0 counted.
const FIRST = ['itch', 'rash', 'fever', 'sepsis'];
// Levels that joined later, each with its own bit of news. Whoever was already past them is told until he starts one.
const LATER = { nausea: 4, chills: 8 };
const blank = () => ({ far: 0, done: false, best: {}, taught: {}, climb: null, news: 3, set: { sfx: 1, music: .8, voice: 1, auto: true } });
// A half-finished climb: { level, from: { x, y, i } or null for its start, cells,
// score, flags, seed, heat, tally, carry }. Anything odd is dropped, not repaired.
const num = v => typeof v === 'number' && isFinite(v);
const sane = c => (c && typeof c.level === 'string' && Array.isArray(c.cells) && c.cells.length > 0 && c.cells.length < 3 && c.cells.every(e => 'RASB'.includes(e)) && num(c.score) && num(c.seed) && (!c.from || (num(c.from.x) && num(c.from.y) && num(c.from.i))) ? c : null);
function load() {
  const d = blank();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') { d.far = Math.max(0, ORDER.indexOf(s.at || FIRST[s.far | 0])); if (d.done = !!s.done) d.far = ORDER.length - 1; Object.assign(d.best, s.best); Object.assign(d.taught, s.taught); Object.assign(d.set, s.set); d.climb = sane(s.climb); d.news = s.news ?? (d.far || d.climb || Object.keys(d.taught).length ? 0 : 3); }
  } catch {}
  return d;
}
export const save = {
  ...load(),
  put() { try { localStorage.setItem(KEY, JSON.stringify({ at: ORDER[this.far], done: this.done, best: this.best, taught: this.taught, climb: this.climb, set: this.set, news: this.news })); } catch {} },
  hold(climb) { try { this.climb = climb && JSON.parse(JSON.stringify(climb)); } catch { this.climb = null; } this.put(); },
  reach(i) { if (i > this.far) { this.far = i; this.put(); } },
  // Who has a save from before RIG learnt his new moves is told once. 1: has slid, 2: has dived, 3: knows. New players are taught as they go.
  told(n) { if ((this.news | n) !== this.news) { this.news |= n; this.put(); } },
  fresh(id) { return !!LATER[id] && !(this.news & LATER[id]) && !this.best[id] && ORDER.includes(id) && ORDER.indexOf(id) < this.far; },
  begun(id) { if (LATER[id]) this.told(LATER[id]); },
  taughtOne(k) { if (!this.taught[k]) { this.taught[k] = 1; this.put(); } },
  // Keeps the best of each figure separately. Returns which ones were beaten.
  score(id, r) {
    const b = (this.best[id] ||= {}), up = {};
    if (!(b.time <= r.time)) { up.time = b.time !== undefined; b.time = r.time; }
    if (!(b.score >= r.score)) { up.score = b.score !== undefined; b.score = r.score; }
    if (!(b.grade >= r.grade)) { up.grade = b.grade !== undefined; b.grade = r.grade; }
    this.put();
    return up;
  },
};
