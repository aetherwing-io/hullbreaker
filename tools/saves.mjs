// The one rule without an exception: nobody's save is ever lost. Here in Node, on save.js itself, in about two seconds:
//   every kind of save there ever was, read by today's code
//   today's save, read and written by every save.js that was ever online (tools/saves/, as they were), and back again
//   an old tab that was left open and writes late; two tabs of today; fields and levels from the future; broken and full storage
//   node tools/saves.mjs [--v]        ready.mjs runs it, and has the same in the page: two monsters, dying, closing, coming back
import { readdirSync } from 'node:fs';
import { ORDER } from '../src/levels/index.js';
import { BEASTS } from '../src/levels/beasts.js';
import { KEY } from '../src/core/finale.js';
const V = process.argv.includes('--v'), LAST = ORDER.length - 1, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), lost = []; let cases = 0, visits = 0;

// ---- One browser's storage. A tab is a save.js of its own on it, today's or an old one, and it has read what was there when it was opened.
let disk = new Map(), refuse = () => false; globalThis.localStorage = { getItem: k => disk.get(k) ?? null, setItem: (k, v) => { if (refuse(k)) throw new Error('QuotaExceededError'); disk.set(k, String(v)); }, removeItem: k => disk.delete(k) };
const tab = async (v = 'today') => (await import(v === 'today' ? `../src/ui/save.js?${++visits}` : `./saves/${v}.js?${++visits}`)).save, OLDER = readdirSync(new URL('./saves/', import.meta.url)).filter(f => /^v.*\.js$/.test(f)).map(f => f.slice(0, -3));
const load = s => { disk = new Map(s === null ? [] : [[KEY, typeof s === 'string' ? s : JSON.stringify(s)]]); return tab(); }, raw = () => JSON.parse(disk.get(KEY)), copy = () => new Map(disk);

// ---- Every kind that was ever out there, made from the orders the levels had then. Whatever it let you start, you can still start; a climb goes on where it
// was; nobody is sent through a level he has done, or told that it's NEW; and whatever is new to him is on his way or marked. (After 68 cases by `finish`.)
const FOUR = ['itch', 'rash', 'fever', 'sepsis'], SIX = ['itch', 'rash', 'nausea', 'fever', 'chills', 'sepsis'], HANDS = ['itch', 'rash', 'fever', 'chills', 'nausea', 'sepsis'];
const begun = (o, far) => 3 | (o.indexOf('nausea') <= far && o.includes('nausea') ? 4 : 0) | (o.indexOf('chills') <= far && o.includes('chills') ? 8 : 0);
const OLD = [['v1.0', FOUR, (o, far) => ({ far })], ['v1.1 to v1.2', FOUR, (o, far) => ({ at: o[far], news: 3 })], ['v2.0 to v2.1', SIX, (o, far) => ({ at: o[far], news: begun(o, far) })], ['v2.2', HANDS, (o, far) => ({ v: 3, at: o[far], here: o[far], past: {}, heard: {}, news: begun(o, far) })], ['v2.3', ORDER, (o, far) => ({ v: 3, at: o[far], here: o[far], past: {}, heard: {}, news: begun(o, far) })]];
const climb = (level, point, score = 777) => ({ level, from: point ? { x: 100, y: 20, i: +point } : null, cells: ['R', 'S'], score, seed: 3, flags: {}, heat: 1 });
async function look(name, order, far, s) {
  cases++; const no = w => lost.push(`${name}: ${w}`), done = Object.keys(s.best || {}), q = await load(s), can = q.open(), gone = order.slice(0, far + 1).filter(l => ORDER.includes(l) && !can.includes(l)); if (gone.length) no(`${gone.join(', ')} can't be started any more`);
  if (!same(q.climb, s.climb || null)) no(`the climb changed: ${JSON.stringify(q.climb)?.slice(0, 80)}`); if (!!q.done !== !!s.done) no(s.done ? 'he had finished it' : 'he had not finished it'); if (s.done && !same(can, ORDER)) no(`he has finished it and can only start ${can}`); if (q.set.sfx !== .5 || !q.taught.slide || !same(Object.keys(q.best).sort(), [...done].sort())) no('records, hints or settings gone');
  const been = new Set([...done, ...(s.news >= 4 ? order.slice(0, far) : [])]), news = ORDER.filter(l => q.fresh(l)), wrong = news.filter(l => been.has(l)); if (wrong.length) no(`NEW on ${wrong.join(', ')}, which he has played`);
  q.put(); const r = await tab(); if (r.far !== q.far || r.here !== q.here || !same(r.climb, q.climb)) no("written and read, it's another save"); if (s.done) return;
  // From where he is to the end, coming back after every level. Who went back to an early one by choice climbs on from there, through all that follow.
  let p = r, l = r.climb?.level || ORDER[r.here]; const way = [l]; for (let k = 0; k < 20 && l !== ORDER[LAST]; k++) { const next = p.after(l); p.score(l, { time: 1, score: 1, grade: 1 }); p = await tab(); way.push(l = next); }
  if (l !== ORDER[LAST]) no(`he never gets to the end: ${way}`); if (new Set(way).size < way.length) no(`the same level twice: ${way}`); const twice = ORDER.indexOf(way[0]) < q.here ? [] : way.slice(1).filter(l => done.includes(l)); if (twice.length) no(`sent through ${twice.join(', ')} once more: ${way}`);
  if (s.climb?.level !== ORDER[LAST]) { const never = ORDER.filter(l => !way.includes(l) && !been.has(l) && !news.includes(l) && !(ORDER.indexOf(l) < q.here && can.includes(l))); if (never.length) no(`${never.join(', ')} neither on his way nor marked NEW: ${way}`); }
  // Any level picked by hand leads back to where he is, and to the end.
  for (const pick of can) { let z = await load(s), l = pick; for (let k = 0; k < 20 && l !== ORDER[LAST]; k++) { const next = z.after(l); z.score(l, { time: 1, score: 1, grade: 1 }); z = await tab(); l = next; } if (l !== ORDER[LAST]) no(`picks ${pick} and never gets to the end`); }
}
const rec = l => Object.fromEntries(l.map(q => [q, { time: 100, score: 5, grade: 1 }])), rest = { done: false, taught: { slide: 1 }, set: { sfx: .5, music: .8, voice: 1, auto: true } };
for (const [v, order, form] of OLD) for (let far = 0; far < order.length; far++) for (const r of [false, true]) for (const c of ['', 'its start', 'a checkpoint'])
  await look(`${v} at ${order[far]}${r ? ', records' : ''}${c && ', climb from ' + c}`, order, far, { ...rest, ...form(order, far), best: r ? rec(order.slice(0, far)) : {}, ...(c && { climb: climb(order[far], c === 'a checkpoint' ? 2 : 0) }) });
for (const [v, order, form] of OLD) { const far = order.length - 1, s = { ...rest, ...form(order, far), done: true }; await look(v + ' finished', order, far, { ...s, best: rec(order) }); await look(v + ' finished, climbing again', order, far, { ...s, best: rec(order), climb: climb('fever', 2) });
  for (const l of order.slice(0, far)) await look(`${v} at ${order[far]}, back in ${l}`, order, far, { ...rest, ...form(order, far), best: rec(order.slice(0, far)), climb: climb(l, 2) }); }
{ cases++; const s = await load({ ...rest, at: 'chills', best: rec(['itch', 'rash', 'nausea', 'fever']), news: 15 }); s.again(); let l = ORDER[0]; const way = [l]; for (let k = 0; k < 20 && l !== ORDER[LAST]; k++) way.push(l = s.after(l)); if (!same(way, ORDER)) lost.push(`starting all over leads through ${way}`); }
for (const s of [null, { at: 'xx', far: 'q', climb: { cells: 5 } }, { at: 'moon', best: null, taught: null, set: null, climb: { level: 5 }, past: 'x' }, 7, 'oops', '{"at":"sep', { far: 99 }, { others: 5, felled: 3, who: 7 }, { others: { brittle: 'x', moon: climb('five') }, felled: { brittle: 'yes' }, who: 'moon' }]) { cases++; try { const q = await load(s); if (q.climb || q.done || q.open().join() !== ORDER[0] || BEASTS.some(b => q.of(b.id)) || BEASTS.some(b => q.felled[b.id])) lost.push(`${JSON.stringify(s)} is taken for a save`); q.put(); } catch (e) { lost.push(`${JSON.stringify(s)}: ${e.message}`); } }

// ---- What he has, as today's code reads it, and what's missing in it afterwards.
const have = async () => { const q = await tab(); return { levels: q.open(), done: q.done, felled: { ...q.felled }, best: JSON.parse(JSON.stringify(q.best)), taught: { ...q.taught }, heard: { ...q.heard }, guns: { ...q.guns }, news: q.news, set: { ...q.set }, climbs: Object.fromEntries(BEASTS.map(b => [b.id, q.of(b.id)])), stands: Object.fromEntries(BEASTS.map(b => [b.id, q.stands(b.id)])) }; };
function less(a, b, o = {}) {
  const out = [], keys = k => Object.keys(a[k] || {}).filter(q => a[k][q] && !b[k]?.[q]); const gone = a.levels.filter(l => !b.levels.includes(l)); if (gone.length) out.push(`${gone.join(', ')} can't be started any more`); if (a.done && !b.done) out.push("the titan isn't beaten any more");
  for (const [k, w] of [['felled', 'beaten'], ['taught', 'hint'], ['heard', 'heard'], ['guns', 'gun']]) { const g = keys(k); if (g.length) out.push(`${w}: ${g.join(', ')} gone`); } if ((a.news & b.news) !== a.news) out.push('told once more what he knows');
  for (const l in a.best) for (const k in a.best[l]) { const x = a.best[l][k], y = b.best[l]?.[k]; if (y === undefined || (k === 'time' ? y > x : y < x)) out.push(`record in ${l}: ${k} ${x} is ${y}`); }
  if (!o.climbs) for (const w in a.climbs) if (!same(a.climbs[w], b.climbs[w])) out.push(`${w}: ${a.climbs[w] ? `the climb in ${a.climbs[w].level} (${a.climbs[w].score}) is ${b.climbs[w] ? `${b.climbs[w].level} (${b.climbs[w].score})` : 'gone'}` : `a climb out of nowhere, ${b.climbs[w].level} (${b.climbs[w].score})`}`);
  if (!o.set && !same(a.set, b.set)) out.push('settings changed'); return out;
}
const check = async (name, was, o) => { cases++; let is; try { is = await have(); } catch (e) { lost.push(`${name}: ${e.message}`); return; } const l = less(was, is, o); if (l.length) lost.push(`${name}: ${l.slice(0, 3).join('; ')}`); return is; };

// ---- Where he may stand today, played by today's code itself.
const upTo = async n => { disk = new Map(); const s = await tab(); for (const l of ORDER.slice(0, n)) { s.begun?.(l); s.score(l, { time: 150, score: 900, grade: 2 }); s.after(l); } s.told(3); s.taughtOne('slide'); s.had?.('RS'); s.set.sfx = .5; s.put(); return s; }, down = s => { s.done = true; s.hold(null); return s; };
const STAND = {
  'half way up': async () => { (await upTo(2)).hold(climb('fever', 2, 1800)); },
  'half way up, and in BRITTLE by its link': async () => { const s = await upTo(2); s.hold(climb('fever', 2, 1800)); s.hold(climb('five', 1, 60)); },
  'the morning after': async () => { down(await upTo(LAST + 1)); },
  'the titan beaten, climbing it again': async () => { const s = down(await upTo(LAST + 1)); s.again(); s.hold(climb('fever', 3, 2100)); },
  'the morning after, half way up BRITTLE': async () => { down(await upTo(LAST + 1)).hold(climb('five', 2, 75)); },
  'climbing both': async () => { const s = down(await upTo(LAST + 1)); s.hold(climb('chills', 1, 3300)); s.hold(climb('five', 2, 75)); },
  'both beaten': async () => { const s = down(await upTo(LAST + 1)); s.score('five', { time: 80, score: 70, grade: 3 }); s.felled.brittle = true; s.hold(null, 'brittle'); },
};
const at = async n => { await STAND[n](); return have(); }, tiny = s => s.taughtOne('late');
for (const n in STAND) {
  const was = await at(n), before = copy(), reset = () => { disk = new Map(before); };
  { reset(); tiny(await tab()); await check(`${n}: read and written once more`, was); }
  for (const v of OLDER) {
    // A release was taken back: the old one reads what the new one wrote, writes it, and later the new one is there again.
    reset(); tiny(await tab(v)); await check(`${n}, through ${v} and back`, was); reset(); { const o = await tab(v); o.score('itch', { time: 40, score: 5, grade: 0 }); const is = await check(`${n}, a record in ${v}`, was); if (is && is.best.itch?.time !== 40) lost.push(`${n}, a record in ${v}: it isn't there afterwards`); }
    // An old tab, opened long ago, writes late.
    disk = new Map(); const e = await tab(v); e.hold(climb('itch', 1, 12)); reset(); tiny(e); await check(`${n}, and an old tab with ${v} writes late`, was);
    // The same with today's tab still open: it writes after the old one, and what both have done is there.
    reset(); const N = await tab(); e.score('rash', { time: 33, score: 1, grade: 0 }); tiny(N); { const is = await check(`${n}, an old tab with ${v} beside today's`, was); if (is && is.best.rash?.time !== 33) lost.push(`${n}, an old tab with ${v} beside today's: its record is gone`); }
    // And what he does today counts, whoever has written in between: he ends the climb, or begins another.
    reset(); const M = await tab(); tiny(e); M.done = true; M.hold(null); { cases++; const is = await have(); if (is.stands.titan !== 'down') lost.push(`${n}, an old tab with ${v} writes while he wins: the morning after is gone, there's a climb in ${is.climbs.titan?.level}`); }
    reset(); const L = await tab(); tiny(e); L.hold(climb('rash', 1, 501)); { cases++; const is = await have(); if (is.climbs.titan?.score !== 501) lost.push(`${n}, an old tab with ${v} writes while he climbs: his checkpoint is gone, it says ${is.climbs.titan?.level} (${is.climbs.titan?.score})`); }
  }
  // Two tabs of today, each does something.
  reset(); { const a = await tab(), b = await tab(); a.score('rash', { time: 20, score: 1, grade: 0 }); b.score('itch', { time: 21, score: 1, grade: 0 }); a.hold(climb('five', 3, 88)); b.taughtOne('other'); const is = await check(`${n}, two tabs`, was, { climbs: true }); if (is && (is.best.rash?.time !== 20 || is.best.itch?.time !== 21 || !is.taught.other || is.climbs.brittle?.score !== 88)) lost.push(`${n}, two tabs: only one of them counts (rash ${is.best.rash?.time}, itch ${is.best.itch?.time}, BRITTLE ${is.climbs.brittle?.score})`); if (is && !same(is.climbs.titan, was.climbs.titan)) lost.push(`${n}, two tabs: the titan's climb changed`); }
  // What he ends on purpose stays ended, while another tab of today is open and writes after him. And the later climb counts, also when it's further down.
  for (const [what, by] of [['the titan', 'titan'], ['BRITTLE', 'brittle']]) {
    reset(); { const a = await tab(), b = await tab(); b.hold(by === 'titan' ? climb('chills', 4, 4000) : climb('five', 4, 99)); tiny(a); const c = await tab(); a.hold(null, by); tiny(b); tiny(c); cases++; const is = await have(); if (is.climbs[by]) lost.push(`${n}: he ends his climb on ${what}, another tab writes, and it's back`); }
    reset(); { const a = await tab(), b = await tab(), low = by === 'titan' ? climb('itch', 0, 3) : climb('five', 0, 3); b.hold(by === 'titan' ? climb('chills', 4, 4000) : climb('five', 4, 99)); a.hold(low); tiny(b); cases++; const is = await have(); if (is.climbs[by]?.score !== 3) lost.push(`${n}: he begins ${what} anew, another tab writes, and it's the old climb again (${is.climbs[by]?.score})`); }
  }
  reset(); { const a = await tab(), b = await tab(); if (a.forget) { a.forget(); b.score('itch', { time: 9, score: 1, grade: 0 }); a.score('rash', { time: 9, score: 1, grade: 0 }); cases++; const is = await have(); if (is.taught.slide) lost.push(`${n}: he wants to see the hints again, another tab writes, and they're gone`); if (is.best.itch?.time !== 9 || is.best.rash?.time !== 9) lost.push(`${n}: hints again, and a record is gone`); } }
  // Today's tab and one with the version before it, writing in turns, each with something of its own.
  reset(); { const a = await tab(), o = await tab(OLDER.at(-1)); for (let k = 0; k < 6; k++) { a.score('itch', { time: 90 - k, score: 1000 + k, grade: 0 }); a.hold(climb('five', 3, 100 + k)); o.score('rash', { time: 80 - k, score: 1000 + k, grade: 0 }); o.taughtOne('o' + k); a.taughtOne('a' + k); } const is = await check(`${n}, in turns with ${OLDER.at(-1)}`, was, { climbs: true }); if (is && (is.best.itch.time !== 85 || is.best.rash.time !== 75 || is.climbs.brittle?.score !== 105 || !is.taught.o5 || !is.taught.a5 || !is.taught.o0)) lost.push(`${n}, in turns with ${OLDER.at(-1)}: not all of it counts: ${JSON.stringify([is.best.itch, is.best.rash, is.climbs.brittle?.score, Object.keys(is.taught)])}`); }
  // From the future: whatever this version doesn't know goes through it and comes out whole. A level it doesn't know: at least one of the keys still says so.
  reset(); { const f = { ...raw(), lungs: { a: [1, 2] } }; f.others = { ...f.others, kraken: climb('deep', 4, 41) }; f.felled = { ...f.felled, kraken: true }; f.best = { ...f.best, deep: { time: 3, score: 3, grade: 1, air: 7 } }; f.set = { ...f.set, fog: 2 }; for (const k of disk.keys()) disk.set(k, JSON.stringify(f)); tiny(await tab()); const is = raw(); cases++; const no = ['lungs', 'others.kraken', 'felled.kraken', 'best.deep', 'set.fog'].filter(k => { const g = o => k.split('.').reduce((q, w) => q?.[w], o); return !same(g(is), g(f)); }); if (no.length) lost.push(`${n}, from the future: ${no.join(', ')} gone`); }
  reset(); { const f = { ...raw(), at: 'deep', here: 'deep', climb: climb('deep', 1, 43), done: false }; for (const k of disk.keys()) disk.set(k, JSON.stringify(f)); tiny(await tab()); cases++; const all = [...disk.values()].map(t => JSON.parse(t)); if (!all.some(q => q.at === 'deep')) lost.push(`${n}, a level from the future: he was at DEEP, now it says ${all.map(q => q.at)}`); if (!all.some(q => q.climb?.level === 'deep')) lost.push(`${n}, a level from the future: his climb in it is gone`); }
  // Storage that's broken, or full.
  const keys = [...before.keys()]; for (const k of keys) if (keys.length > 1) for (const junk of ['', '{"v":3,"at":"sh', 'null', '7', '[]', '"x"']) { reset(); disk.set(k, junk); await check(`${n}, ${k} is broken (${junk})`, was); }
  for (const k of keys) { if (keys.length < 2) break; reset(); disk.delete(k); await check(`${n}, ${k} is gone`, was, k === KEY ? {} : {}); }
  for (const k of keys) { reset(); const s = await tab(); refuse = q => q === k; try { s.score('itch', { time: 5, score: 1, grade: 0 }); } catch (e) { lost.push(`${n}, no room for ${k}: ${e.message}`); } refuse = () => false; if (keys.length > 1) { const is = await check(`${n}, no room for ${k}`, was); if (is && is.best.itch?.time !== 5) lost.push(`${n}, no room for ${k}: the record isn't there`); } }
}
{ cases++; const g = globalThis.localStorage; globalThis.localStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } }; try { const s = await tab(); s.score('itch', { time: 5, score: 1, grade: 0 }); s.hold(climb('rash', 1)); if (s.climb?.level !== 'rash') lost.push('storage denied: he has nothing until he closes the page either'); } catch (e) { lost.push(`storage denied: ${e.message}`); } globalThis.localStorage = g; }

// ---- Chance: three tabs, two of today and an old one, do whatever they do, in any order. What only grows never shrinks.
let r = 7; const dice = n => (r = (r * 48271) % 2147483647) % n;
for (let k = 0; k < 60; k++) {
  const names = Object.keys(STAND); let was = await at(names[dice(names.length)]); const T = [await tab(), await tab(), await tab(OLDER[dice(OLDER.length)])], did = []; let last;   // the climb a tab of today wrote last. If an old version writes afterwards, nobody can say which is the later one: the further one is taken cases++;
  for (let j = 0; j < 14; j++) {
    const i = dice(3), s = T[i], l = ORDER[dice(3)], w = ['score', 'hint', 'climb', 'end', 'again', 'come back', 'BRITTLE'][dice(i === 2 ? 4 : 7)]; did.push(`${'AB-'[i]} ${w}`); if (i === 2) last = undefined;
    if (w === 'score') s.score(l, { time: 30 + dice(200), score: dice(2000), grade: dice(5) }); if (w === 'hint') s.taughtOne('h' + dice(9)); if (w === 'climb') { const c = climb(l, dice(4), dice(3000)); s.hold(c); if (i !== 2) last = c.score; } if (w === 'end') { if (i === 2 && !s.after) s.reach?.(1); else s.after(l); } if (w === 'again') s.again(); if (w === 'BRITTLE') { if (dice(3)) s.hold(climb('five', dice(4), dice(90))); else { s.felled.brittle = true; s.hold(null, 'brittle'); } } if (w === 'come back') T[i] = await tab();
    const is = await have(), no = less(was, is, { climbs: true, set: true }); if (last !== undefined && i !== 2 && is.climbs.titan?.score !== last) no.push(`the climb he wrote last (${last}) is ${is.climbs.titan?.score}`); if (no.length) { lost.push(`chance ${k}, ${did.join(', ')}: ${no.slice(0, 2).join('; ')}`); break; } was = is;
  }
}
for (const l of V ? lost : lost.slice(0, 12)) console.log('LOST ' + l); if (!V && lost.length > 12) console.log(`LOST ... and ${lost.length - 12} more, --v shows them all`);
console.log(`${cases} cases, ${lost.length ? lost.length + ' lose something' : 'nobody loses anything'}; ${OLDER.length} older versions read and wrote today's save`); process.exit(lost.length ? 1 : 0);
