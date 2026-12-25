import { save } from '../ui/save.js';

// What the titan says when he has said it before.
//
// A line belongs to a place or to a moment in a fight, and the level asks for it by name: run.emit('say', { id }).
// The first time it's always the known one. The next time, in the next climb or on the next try, it's one of the
// others here, and when he has nothing new to say about it, he says nothing. He never talks much: the silence in
// between is what makes a line.
//
// What has been said is remembered between visits (save.heard), so a second climb doesn't sound like the first.
const SAYS = {   // what the level asks for: everything he can say there, in this order
  itch_2: ['itch_2', 'itch_5'], itch_4: ['itch_4', 'itch_6'], hand_3: ['hand_3', 'hand_5'], rash_2: ['rash_2', 'rash_8'], rash_4: ['rash_4', 'rash_6'],
  fever_1: ['fever_1', 'fever_9'], fever_3: ['fever_3', 'fever_11'], fever_6: ['fever_6', 'fever_12'], chills_1: ['chills_1', 'chills_4'], nausea_3: ['nausea_3', 'nausea_5'],
  tenant_1: ['tenant_1', 'tenant_5', 'tenant_6'], sepsis_1: ['sepsis_1', 'sepsis_4'], sepsis_2: ['sepsis_2', 'kt_1'], kt_6: ['kt_9', 'kt_6'], kt_7: ['kt_10', 'kt_7'], end_felt: ['end_felt', 'shock_1'], shock_falling: ['shock_falling', 'shock_falling2'],
};

// A climb is known by its flags: they go with it from level to level, and outlive a death. n: what he has said in it, and how often.
// here: what he has said in the level RIG is in. No line comes twice in one level, whoever asks for it, and however often RIG dies there.
const climbs = new WeakMap();
const climb = run => { let m = climbs.get(run.flags); if (!m) climbs.set(run.flags, m = { n: {}, here: new Set(), level: '' }); if (m.level !== run.level.id) { m.level = run.level.id; m.here.clear(); m.last = null; } return m; };
const told = (run, id) => climb(run).n[id] || 0;
export const before = (run, id) => (save.heard[id] || 0) > told(run, id);     // did he say it in an earlier climb?
export const spent = (run, what) => climb(run).here.has(what);                // a line, or a kind of line, that this level has had
export function note(run, id, kind) {   // written down for good with the next checkpoint
  const m = climb(run); m.n[id] = (m.n[id] || 0) + 1; m.here.add(id); if (kind) m.here.add(kind); m.last = { id, run, t: run.time }; save.heard[id] = (save.heard[id] || 0) + 1;
}
// RIG went down in the middle of it. Nobody has heard that one.
export function unsaid(run) { const m = climb(run), q = m.last; if (!q || q.run !== run || run.time - q.t > 1.2) return; m.n[q.id]--; m.here.delete(q.id); save.heard[q.id]--; m.last = null; }

// The one of these he has said least, the first of them if it's a tie, so the known one leads. once: never one from this climb.
export function pick(run, ids, once) {
  let best = null, n = Infinity; for (const id of ids) if (!spent(run, id) && !(once && told(run, id)) && (save.heard[id] || 0) < n) { best = id; n = save.heard[id] || 0; } return best;
}
// A line on its way to the voice, the caption and the mouth. All three have to get the same one, so it's chosen once, before any of them.
export function retell(e, run) {
  const id = SAYS[e.id] ? pick(run, SAYS[e.id], true) : spent(run, e.id) ? null : e.id; if (!id) return null;
  note(run, id); return id === e.id ? e : { ...e, id };
}
