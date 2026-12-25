// Is this a release? READY or NOT READY in about three minutes, and the exit code to match.
//   node tools/ready.mjs            everything, before a release
//   node tools/ready.mjs --quick    under a minute, for in between
//   node tools/ready.mjs --only touch,leak    single parts; never says READY
// It tests what players get: the game packed by tools/site.mjs, in Chrome and in WebKit, with the bot at
// the controls and the clock running ahead (tools/fast.mjs). A part that couldn't run is not a pass.
import { spawn } from 'node:child_process';
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdtempSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORDER, LEVELS } from '../src/levels/index.js';
import { serve, launch, visit, speed, until, press, within, KEY, FINALE } from './fast.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), av = process.argv.slice(2), QUICK = av.includes('--quick'), only = av.includes('--only') ? av[av.indexOf('--only') + 1].split(',') : null;
const LAST = ORDER.length - 1, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), sleep = ms => new Promise(ok => setTimeout(ok, ms));

// Ten cores at most: whoever wants to run says how many he'll need, first come first served.
let free = 10; const line = [], who = new AsyncLocalStorage();
const room = async (n, f) => { if (line.length || free < n) await new Promise(ok => line.push([n, ok])); else free -= n; const me = who.getStore(); if (me) me.t ||= Date.now(); try { return await f(); } finally { free += n; while (line.length && line[0][0] <= free) { const [k, ok] = line.shift(); free -= k; ok(); } } };
const node = (args, onLine, sec = 500) => new Promise(done => { const c = spawn(process.execPath, args, { cwd: root, env: { ...process.env, CHECK_TIMEOUT: '150' } }), t = setTimeout(() => { out += `\nError: cut off after ${sec} s, not failed: the machine is too busy, run it again`; c.kill(); }, sec * 1000); let out = '', rest = ''; const eat = d => { out += d; rest += d; const l = rest.split('\n'); rest = l.pop(); if (onLine) l.forEach(onLine); }; c.stdout.on('data', eat); c.stderr.on('data', eat); c.on('close', code => { clearTimeout(t); done({ ok: code === 0, out }); }); });
const each = async (list, f) => { const r = await Promise.allSettled(list.map(f)), no = r.filter(q => q.status === 'rejected'); if (no.length) throw new Error([...new Set(no.map(q => q.reason?.message || String(q.reason)))].join('\n')); return r.map(q => q.value); };
const must = (ok, why) => { if (!ok) throw new Error(why); }, clean = p => must(!p.bad.size, [...p.bad].slice(0, 4).join(' | '));
const browsers = {}, opened = [], notes = [], get = e => (browsers[e] ||= (q => (opened.push(q), q))(launch(e))), ENGINES = ['chrome', 'webkit'];
// One visitor, one core. His complaints come first: what the page said explains why he got stuck.
const guest = (e, o, f) => room(1, async () => {
  for (let again = false; ; again = true) { let p; try { const b = await within(30, 'the browser', get(e)); p = await within(90, 'the page', visit(b, site.url, o)); const r = await within(500, 'playing', f(p)); clean(p); return r; }
    catch (x) {
      // Now and then a browser just stops answering, whatever it shows. One more try with a new one, and it's said. Errors get no second try.
      if (x.mute && !p?.bad.size && !again) { notes.push(`${e}: ${x.message}, tried again with a new one`); browsers[e] = null; continue; }
      const gone = p && !x.mute && await within(5, 'the page', p.evaluate(() => window.FAST?.lost)).catch(() => null), m = (gone ? gone + ', then: ' : '') + x.message.split('\n')[0].replace(/^page\.evaluate: (Error: )?/, ''), said = [...p?.bad || []].filter(q => !m.includes(q.slice(0, 40))).slice(0, 2).join(' | '); throw new Error(`${e}: ${m}${said && ` (the page said: ${said})`}`);
    } finally { if (p) await within(10, 'closing', p.context().close()).catch(() => {}); } }
});

// ---- The parts
let site; const dir = mkdtempSync(join(tmpdir(), 'hbready-'));
const pack = async () => {
  const r = await node(['tools/site.mjs', dir]); must(r.ok, r.out.trim().split('\n').slice(-3).join(' ')); site = await serve(dir);
  const base = join(dir, 'g', readdirSync(join(dir, 'g'))[0]), man = JSON.parse(readFileSync(join(base, 'sound/manifest.json'))), all = [...Object.values(man.sfx).flatMap(m => m.files), ...Object.values(man.music).map(m => m.file), ...Object.values(man.voice).map(m => m.file)].map(f => 'sound/' + f), gone = all.filter(f => !existsSync(join(base, f)));
  must(!gone.length, `not in the pack: ${gone.slice(0, 5).join(', ')}`); return r.out.trim().replace(/, in .*/, '');
};
const check = () => room(5, async () => { const r = await node(['tools/check.mjs']); must(r.ok && /^OK/m.test(r.out) && !/not tried/.test(r.out), r.out.trim().split('\n').slice(-6).join('\n')); return r.out.match(/\d+ modules/)[0]; });

// Three players through all levels in Node, no cheats, guns, score and flags carried along. The first
// one's saves, as he stood before each level's last boss, are where the browsers go on.
const had = ORDER.map(() => { let ok; const p = new Promise(q => (ok = q)); return Object.assign(p, { ok }); });
const full = () => each([[1, 'average'], [2, 'novice'], [3, 'expert']], ([s, who], i) => room(1, async () => {
  const r = await node(['tools/full.mjs', '--seed', String(4100 + s), '--human', who, '--saves'], l => { if (!i && l.startsWith('SAVE ')) { const c = JSON.parse(l.slice(5)); had[ORDER.indexOf(c.level)].ok(c); } });
  if (!i) had.forEach(h => h.ok(null)); must(r.ok, `${who}, ${r.out.trim().split('\n').filter(l => !l.startsWith('SAVE')).slice(-2).join(' / ')}`); return r.out.match(/(\d+) min (\d+) s, (\d+) deaths/).slice(1).map(Number);
})).then(l => `3 players finish, ${l.map(([m, s, d]) => `${m}:${String(s).padStart(2, '0')} with ${d} death${d === 1 ? '' : 's'}`).join(', ')}`);

// save.js itself, fresh, on a storage that holds `kept`. It also writes what stands in the storage of somebody who came as far as this climb.
let kept, visits = 0; globalThis.localStorage = { getItem: () => (kept ? JSON.stringify(kept) : null), setItem: (_, v) => { kept = JSON.parse(v); } };
let turn = Promise.resolve(); const alone = f => (turn = turn.then(f, f));   // there's only one storage, and everybody wants to write in it
const open = async s => { kept = s; return (await import(`../src/ui/save.js?${++visits}`)).save; };
const saved = c => alone(async () => { const s = await open(null), i = ORDER.indexOf(c.level); for (let k = 0; k < i; k++) { s.score(ORDER[k], { time: 150, score: 1000, grade: 1 }); if (s.after) s.after(ORDER[k]); else s.reach(k + 1); } s.told(15); s.hold({ ...c, tally: { id: c.level, time: 0, hits: 0, chain: 0, kills: 0, deaths: 0, base: c.score }, carry: { cells: c.cells, score: c.score, flags: c.flags } }); return kept; });
const before = l => room(1, async () => { const r = await node(['tools/full.mjs', '--level', l, '--seed', '8', '--human', 'average', '--saves']), c = /^SAVE (.*)$/m.exec(r.out); must(r.ok && c, `${l}, Node: ${r.out.trim().split('\n').filter(q => !q.startsWith('SAVE')).at(-1)}`); return JSON.parse(c[1]); });   // --quick: each level by itself
// Good enough to look at a place for a few seconds, not to win from: what he did on the way there isn't in it.
const spot = l => { const P = LEVELS[l]().points; return { from: { ...P.at(-1), i: P.length - 1 }, cells: ['R', 'B'] }; };
// The results, then CLIMB ON with the real key: is the next level really the next, and does RIG walk in with what he had?
async function climbOn(p, i) {
  const next = ORDER[i + 1], a = await p.evaluate(l => FAST.state(l), next), s = JSON.parse(await p.evaluate(k => localStorage.getItem(k), KEY));
  must(s?.climb?.level === next && s.climb.cells.join('') === a.cells && s.climb.score === a.score, `after ${a.level} the save says ${s?.climb?.level} with ${s?.climb?.cells} and ${s?.climb?.score}, RIG has ${a.cells} and ${a.score}`);
  await sleep(950); await press(p); must(await p.evaluate(() => FAST.leave()), `${a.level}: CLIMB ON does nothing`); const b = await p.evaluate(() => FAST.state());
  must(b.level === next, `${a.level} leads to ${b.level}, not to ${next}`); for (const k of ['cells', 'score']) must(a[k] === b[k], `${a.level} to ${next}: ${k} ${a[k]} became ${b[k]}`); const [was, is] = [a.kept, b.flags].map(q => JSON.parse(q)), other = [...new Set([...Object.keys(was), ...Object.keys(is)])].filter(k => !same(was[k], is[k])); must(!other.length, `${a.level} to ${next}: the titan's memory changes: ${other.map(k => `${k} ${JSON.stringify(was[k])} became ${JSON.stringify(is[k])}`).join(', ').slice(0, 300)}`); must(Math.abs(b.heat - a.heat * .6) < .01, `${a.level} to ${next}: heat ${a.heat} became ${b.heat}`);
}
const enter = async (p, level) => { await speed(p, p.speed); await press(p); must(await p.evaluate(() => FAST.leave()), 'the title: nothing happens on Enter'); const b = await p.evaluate(() => FAST.state()); must(b.level === level, `the title leads to ${b.level}, not to ${level}`); return b; };
// One page for each level. It comes from a save, as a player does: plays the last act of the level before, climbs on
// and plays this one to its end. The first starts at the title without a save, the last goes on through the ending to
// the title. With --quick only the last acts, each with a few seconds of what comes after.
const game = e => each(ORDER, async (l, i) => {
  const act = QUICK ? i : i - 1, c = act < 0 ? null : QUICK ? await before(l) : await had[act]; must(act < 0 || c, `${ORDER[act]}: no save to start from, the whole game in Node didn't get that far`);
  const save = c && await saved(c); return guest(e, { save }, async p => {
    let sec = 0, died = 0; const go = async (what, o) => { const r = await until(p, what, o); sec += r.time; died += r.deaths; must(r.sound === 'running', `${r.level}: the sound is ${r.sound || 'not there'}`); };
    // The ear goes over into SHOCK by itself: no results, no key, and what he has goes with him.
    const over = async () => { await go('play'); const b = await p.evaluate(() => FAST.state()), s = JSON.parse(await p.evaluate(k => localStorage.getItem(k), KEY)); must(b.level === 'shock' && s.climb?.level === 'shock' && s.climb.cells.join('') === b.cells && s.climb.score === b.score && !s.done, `after the shot he's in ${b.level} with ${b.cells} and ${b.score}, the save says ${s.climb?.level} with ${s.climb?.cells} and ${s.climb?.score}`); };
    const win = async () => { await go('won'); await p.evaluate(() => FAST.mark()); await go('done'); }, end = async () => { await go('title'); const s = JSON.parse(await p.evaluate(k => localStorage.getItem(k), KEY)); must(s.done && !s.climb, 'the end of the game is not in the save'); };
    const b = await enter(p, c ? c.level : l); if (c) must(b.cells === c.cells.join('') && b.score === c.score && b.point === c.from.i, `CONTINUE in ${b.level}: ${b.cells}, ${b.score}, checkpoint ${b.point} instead of ${c.cells.join('')}, ${c.score}, ${c.from.i}`);
    if (act >= 0 && act < LAST) { if (FINALE && ORDER[act] === 'sepsis') await over(); else { await win(); await climbOn(p, act); } if (QUICK) await go('time', { game: 8 }); }
    if (!QUICK && i < LAST) { if (FINALE && l === 'sepsis') await over(); else { await win(); if (!i) await climbOn(p, 0); } } if (i === LAST) await end();
    const { split, lost, ...pic } = await p.evaluate(() => ({ split: FAST.split, lost: FAST.lost, worst: FAST.pic.worst, stuck: FAST.pic.stuck })); must(!lost, lost); must(!split, `the picture or the sound changes the game: ${split} RIG is somewhere else than without them`); must(pic.worst < 8, `${l}: ${pic.worst.toFixed(0)} s of black`); must(pic.stuck < 4, `${l}: the picture stands still for ${pic.stuck.toFixed(0)} s`);
    // A sound that isn't there is only silence to a player. The sound keeps its own list of those; where it happened is in what the page said.
    const slips = await p.evaluate(() => [...(HB.sound.slips || [])]); must(!slips.length, `sound: ${[...p.bad].filter(q => q.startsWith('sound:')).slice(0, 4).join(' | ') || slips.join(' | ')}`);
    return [sec, died, pic.worst];
  });
}).then(r => `${QUICK ? 'the last acts of ' : ''}${ORDER.length} levels, ${Math.round(r.reduce((a, b) => a + b[0], 0))} s of play, ${r.reduce((a, b) => a + b[1], 0)} deaths, black at most ${Math.max(...r.map(q => q[2])).toFixed(1)} s`);

// What the page did and what it was told, kept there: a jump (off the ground, in the air, off a wall) is over before we'd have asked. RIG also goes up when
// he's hit, and stands still at a wall, so only the game's own words count.
const listen = p => p.evaluate(() => { window.JUMPS = 0; window.READ = {}; const V = HB.view, on = V.on, I = HB.ui.game.input, read = I.read; V.on = function (e, r) { if (e.type === 'jump' || e.type === 'spin' || e.type === 'kick') JUMPS++; return on.call(this, e, r); }; I.read = function (s) { return (window.READ = read.call(this, s)); }; });
// No tricks: real time, real keys, real sound, from the title and in each level.
const real = e => each(['', ...ORDER], l => guest(e, { query: l ? '?god&level=' + l : '', w: 1194, h: 672 }, async p => {
  const get = f => p.evaluate(f), wait = (f, why, ms = 20000) => p.waitForFunction(f, null, { timeout: ms }).catch(() => { throw new Error(`${l || 'title'}: ${why}`); });
  const tick = async t => { await p.evaluate(t => { window.TILL = HB.run.time + t; }, t); await wait(() => HB.run.time >= TILL, 'the game stands still'); };   // its seconds, not ours
  if (!l) { must(await get(() => HB.ui.state === 'title'), 'no title'); await sleep(1500); await press(p); await wait(() => HB.ui.state === 'play' && HB.run.time > 1, 'Enter does not start the game'); }
  await wait(() => !HB.view.mats.opening && HB.run.time > .5, 'the level never begins'); await get(() => { window.X = HB.run.p.x; }); await p.keyboard.down('KeyD'); await wait(() => HB.run.p.x > X + 5, 'RIG does not run'); await listen(p); for (let k = 0; k < 5 && !await get(() => JUMPS); k++) { await tick(.02); await p.keyboard.down('Space'); await tick(.2); await p.keyboard.up('Space'); await tick(.15); } if (!await get(() => JUMPS)) throw new Error(`${l || 'title'}: RIG does not jump, ${await get(() => { const q = HB.run.p; return `at ${q.x.toFixed(1)},${q.y.toFixed(1)}, ${q.st}, after ${HB.run.time.toFixed(1)} s, the page hears ${JSON.stringify(READ)}`; })}`); await p.keyboard.up('KeyD'); await wait(() => !READ.x && !READ.jump, 'keys let go still count');
  await wait(() => HB.sound.ctx?.state === 'running' && HB.sound.loaded, 'no sound'); await sleep(600); must(!l || await p.evaluate(l => HB.run.level.id === l, l), `${l} is another level`); return p.load;
})).then(r => `title and ${ORDER.length} levels by hand, ready after ${Math.max(...r).toFixed(1)} s at most`);

// An iPad and two thumbs.
const touch = () => guest('chrome', { w: 1194, h: 834, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }, async p => {
  const cdp = await p.context().newCDPSession(p), put = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, radiusX: 12, radiusY: 12, force: 1 })) }), wait = (f, why, ms = 12000) => p.waitForFunction(f, null, { timeout: ms }).catch(() => { throw new Error(why); }), mid = async (q, why) => { const b = await p.locator(q).first().boundingBox(); must(b?.width > 20, why); return [b.x + b.width / 2, b.y + b.height / 2, b.width]; };
  await sleep(1500); const [cx, cy] = await mid('#title .menu > *', 'no menu to tap'); await p.touchscreen.tap(cx, cy); await wait(() => HB.ui.state === 'play' && HB.run.time > .5 && !HB.view.mats.opening, 'a tap on CLIMB does nothing');
  const L = [155, 500, 1], R = [L[0] + 45, L[1], 1]; await p.evaluate(() => { window.X = HB.run.p.x; }); await put('touchStart', L); await put('touchMove', R); await wait(() => HB.run.p.x > X + 4, 'the left thumb does not move RIG'); must(await p.evaluate(() => document.body.dataset.scheme === 'touch'), 'the game did not notice the thumbs');
  const [jx, jy, jw] = await mid('.btn.jump', 'no jump button'); must(jw > 60, `the jump button is ${jw.toFixed(0)} px`); await listen(p); await put('touchStart', R, [jx, jy, 2]); await wait(() => JUMPS && READ.jump, 'JUMP does not jump'); await put('touchMove', R, [jx + 50, jy - 50, 2]); await wait(() => HB.run.gun.firing && HB.run.shots.length, 'dragging from JUMP does not fire');
  await put('touchEnd'); await wait(() => !READ.x && !READ.y && !READ.jump && !READ.dash, 'both thumbs are off and the game still feels them', 3000); return 'tap, run, jump, aim, let go';
});

// Every kind of save that was ever out there. Whatever it let you start, you can still start.
const FOUR = ['itch', 'rash', 'fever', 'sepsis'], SIX = ['itch', 'rash', 'nausea', 'fever', 'chills', 'sepsis'];
const OLD = [['v1.0', FOUR, (o, far) => ({ far })], ['v1.1 to v1.2', FOUR, (o, far) => ({ at: o[far] })], ['v2.0 to v2.1', SIX, (o, far) => ({ at: o[far], news: 3 })]];
const saves = async () => {
  const lost = []; await alone(async () => {
  for (const [v, order, form] of OLD) for (let far = 0; far < order.length; far++) {
    const best = Object.fromEntries(order.slice(0, far).map(l => [l, { time: 100, score: 5, grade: 1 }])), s = await open({ ...form(order, far), done: false, best, taught: { slide: 1 }, set: { sfx: .5, music: .8, voice: 1, auto: true }, climb: { level: order[far], from: null, cells: ['R', 'S'], score: 777, seed: 3, flags: {} } });
    const can = s.open?.() || ORDER.slice(0, s.far + 1), no = order.slice(0, far + 1).filter(l => ORDER.includes(l) && !can.includes(l)); if (no.length) lost.push(`${v} at ${order[far]}: ${no.join(', ')} can't be started any more`);
    if (!same(Object.keys(s.best), Object.keys(best)) || s.set.sfx !== .5 || !s.taught.slide) lost.push(`${v} at ${order[far]}: records, hints or settings gone`); if (s.climb?.score !== 777 || s.climb.level !== order[far]) lost.push(`${v} at ${order[far]}: the climb is gone`);
    s.put(); const again = await open(kept); if (again.far !== s.far || !same(again.climb, s.climb)) lost.push(`${v} at ${order[far]}: written and read, it's another save`);
    // Whoever goes on from there comes to the end: with his half-finished climb, or from where the title would send him. A level he hasn't seen is on that way, or open to him.
    const old = kept, seen = new Set(order.slice(0, far)); for (const from of [order[far], ORDER[s.here ?? s.far]]) { const q = await open(old); let l = from; seen.add(l); for (let k = 0; k < 20 && l !== ORDER[LAST]; k++) { l = q.after ? q.after(l) : ORDER[ORDER.indexOf(l) + 1]; seen.add(l); } if (l !== ORDER[LAST]) lost.push(`${v} at ${order[far]}: from ${from} he never gets to the end`); }
    const never = ORDER.filter(q => !seen.has(q) && !can.includes(q)); if (never.length) lost.push(`${v} at ${order[far]}: ${never.join(', ')} neither on his way nor open to him`);
  }
  if ((await open({ far: 3, done: true })).far !== LAST) lost.push('whoever finished v1.0 has not reached the last level'); for (const s of [null, { at: 'xx', far: 'q', climb: { cells: 5 } }, 7]) { const q = await open(s); if (q.far || q.climb || q.done) lost.push(`${JSON.stringify(s)} is taken for a save`); }
  });
  must(!lost.length, lost.join('\n'));
  // And in the page: go on from an old one, climb to the next checkpoint, close the page there, come back.
  const mid = LEVELS.rash().points[2], v1 = { far: 1, done: false, best: { itch: { time: 100, score: 9, grade: 2 } }, taught: {}, set: { sfx: 1, music: .8, voice: 1, auto: true }, climb: { level: 'rash', from: { ...mid, i: 2 }, cells: ['A', 'S'], score: 4242, flags: {}, seed: 5, heat: .5, carry: { cells: ['A'], score: 4000, flags: {} }, tally: { id: 'rash', time: 61, hits: 1, chain: 2, kills: 3, deaths: 0, base: 4000 } } };
  await each(ENGINES.flatMap(e => [[e, v1], [e, null]]), ([e, old]) => guest(e, { save: old, w: 640, h: 360 }, async p => {
    const b = await enter(p, old ? 'rash' : ORDER[0]); must(!old || b.cells === 'AS' && b.score === 4242 && b.point === 2, `an old save goes on with ${b.cells}, ${b.score}, checkpoint ${b.point} instead of AS, 4242, 2`);
    await until(p, 'point', { game: 300 }); await p.evaluate(() => FAST.turn()); const a = await p.evaluate(() => FAST.state()); clean(p); await p.reload({ waitUntil: 'commit' }); p.bad.clear();   // Safari calls every file it was still fetching an error
    must(await p.waitForFunction(() => document.documentElement?.dataset.ready === '1', null, { timeout: 60000 }).then(() => true, () => false), 'not ready after coming back');
    const c = await enter(p, a.level); for (const k of ['cells', 'score', 'flags', 'point', 'x', 'y']) must(a[k] === c[k], `coming back: ${k} ${a[k]} became ${c[k]}`);
  })); return `${OLD.reduce((s, [, o]) => s + o.length, 0)} old ones keep all they had, come back and go on in both browsers`;
};

// A long evening in one page: three times round all levels, a few seconds of the last act and a retry in each. The third round may
// not weigh more than the second, and a level must look the same whatever was played before it.
const mood = () => { const V = HB.view, s = V.sky; return JSON.stringify({ hold: !!V.cam.hold, free: !!V.cam.free, dome: s.dome.visible, fill: +s.fill.intensity.toFixed(2), tint: s.fill.color.getHexString(), hemi: +s.hemi.intensity.toFixed(2), back: V.scene.background?.getHexString?.() || null, things: V.scene.children.filter(c => c.visible && !c.isInstancedMesh && !c.geometry?.isInstancedBufferGeometry && !c.userData.keep).length, near: Math.round(V.cam.c.near) }); };
const begin = async (p, l, o) => { await p.evaluate(([l, o]) => { HB.start(l, undefined, { seed: 5, ...o }); HB.run.god = true; }, [l, o]); await until(p, 'time', { game: 1 }); };
const leak = async () => {
  const alone = Object.fromEntries(await each(ORDER, l => guest('chrome', { query: '?god&level=' + l, w: 480, h: 270 }, async p => { await speed(p, { every: 30 }); await begin(p, l); return [l, await p.evaluate(mood)]; })));
  return guest('chrome', { query: '?god&level=' + ORDER[0], w: 480, h: 270 }, async p => {
    const cdp = await p.context().newCDPSession(p), W = []; await cdp.send('Performance.enable'); await speed(p, { every: 30 });
    for (const round of [1, 2, 3]) {
      for (const l of round === 3 ? [...ORDER].reverse() : ORDER) { await begin(p, l); const m = await p.evaluate(mood); must(m === alone[l], `${l} is not itself after another level: ${m} instead of ${alone[l]}`); await begin(p, l, spot(l)); await until(p, 'time', { game: 5 }); await p.evaluate(l => { HB.start(l, true); HB.run.god = true; }, l); await until(p, 'time', { game: 1 }); }
      await begin(p, ORDER[0]); await sleep(300); await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(q => [q.name, q.value]));
      W.push({ ...await p.evaluate(() => { const i = HB.view.r.info; return { shapes: i.memory.geometries, pictures: i.memory.textures, shaders: i.programs.length }; }), nodes: m.Nodes, listeners: m.JSEventListeners, MB: +(m.JSHeapUsedSize / 1048576).toFixed(1) });
    }
    if (av.includes('--v')) console.log(W); const [, b, c] = W, SOME = { shapes: 4, pictures: 2, shaders: 2, nodes: 20, listeners: 4, MB: 5 }, more = Object.keys(SOME).filter(k => c[k] - b[k] > SOME[k]);
    must(!more.length, `something stays behind: ${more.map(k => `${k} ${b[k]}, a round later ${c[k]}`).join('; ')}`); return `${3 * (ORDER.length * 3 + 1)} starts in one page, ${c.shapes} shapes and ${c.MB} MB before and after the last ${ORDER.length * 3 + 1}`;
  });
};

// ---- Who runs, what came of it. The order is who gets a core first: the players in Node, because others wait for their saves.
const PARTS = [
  { name: 'whole game, Node', run: full }, { name: 'check.mjs', run: check, quick: true },
  ...ENGINES.map(e => ({ name: 'whole game, ' + e, run: () => game(e), quick: e === 'chrome' })),
  ...ENGINES.map(e => ({ name: 'by hand, ' + e, run: () => real(e), quick: e === 'webkit' })),
  { name: 'touch', run: touch }, { name: 'saves', run: saves, quick: true }, { name: 'long evening', run: leak },
];
const t0 = Date.now(), secs = t => `${((Date.now() - t) / 1000).toFixed(1)} s`.padStart(8), why = [];
const part = q => who.run({}, async () => {
  const me = who.getStore(); me.t = 0; const t = Date.now();
  try { const said = await q.run(); console.log(`ok   ${q.name.padEnd(20)}${secs(me.t || t)}   ${said}`); }
  catch (e) { why.push(`${q.name}: ${e.message}`); console.log(`NO   ${q.name.padEnd(20)}${secs(me.t || t)}   ${e.message.split('\n')[0].slice(0, 200)}`); }
});
const todo = PARTS.filter(q => (only ? only.some(o => q.name.includes(o)) : !QUICK || q.quick)); if (only && !todo.length) { console.error('no such part: ' + only); process.exit(2); }
if (todo.some(q => /^whole game, [cw]/.test(q.name)) && !QUICK && !todo.includes(PARTS[0])) todo.unshift(PARTS[0]);   // the browsers go on from his saves
process.on('unhandledRejection', e => { console.log('NOT READY: ' + (e?.message || e)); process.exit(1); });
await part({ name: 'the pack', run: pack }); if (site) await Promise.all(todo.map(part));
if (site?.missing.size) why.push('asked for and not there: ' + [...site.missing].slice(0, 6).join(', '));
await Promise.all(opened.map(b => within(10, 'closing', b.then(b => b.close())).catch(() => {}))); site?.close();
for (const n of notes) console.log('note ' + n);
const all = `(${((Date.now() - t0) / 1000).toFixed(0)} s)`;
console.log(why.length ? `NOT READY ${all}\n` + why.map(w => '  ' + w.replace(/\n/g, '\n  ')).join('\n') : only ? `these parts are fine, the rest wasn't tried ${all}` : `READY${QUICK ? ' so far: --quick is no release test' : ''} ${all}`); process.exit(why.length ? 1 : 0);
