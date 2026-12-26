// Is this a release? READY or NOT READY in about three minutes, and the exit code to match.
//   node tools/ready.mjs            everything, before a release
//   node tools/ready.mjs --quick    under a minute, for in between
//   node tools/ready.mjs --only touch,leak    single parts; never says READY
// It tests what players get: the game packed by tools/site.mjs, in Chrome and in WebKit, with the bot at
// the controls and the clock running ahead (tools/fast.mjs). A part that couldn't run is not a pass: it says so (??), and it isn't READY.
// Exit code 0: READY. 1: something is wrong. 3: nothing found, but not everything could run: do it again. Nothing here waits for ever.
// What a clock that runs ahead can't show: how long the results wait for the titan to finish its line, sounds that crowd each other
// or come late, frames that take too long, a slow line. `by hand` and `touch` are in real time, but only for seconds.
import { spawn } from 'node:child_process';
import { AsyncLocalStorage } from 'node:async_hooks';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORDER, LEVELS } from '../src/levels/index.js';
import { serve, launch, visit, speed, until, press, within, KEY, FINALE } from './fast.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), av = process.argv.slice(2), QUICK = av.includes('--quick'), only = av.includes('--only') ? av[av.indexOf('--only') + 1].split(',') : null;
// So long a part may take from its first piece of work, and so long all of it. A frozen browser never answers, not even to being closed: it's killed with us.
const LIMIT = QUICK ? { part: 300, all: 420 } : { part: 540, all: 900 }, CUT = /no answer for \d+ s|cut off|not finished after \d+ s, not tested|COULD NOT RUN/, kids = new Set();
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130)); process.on('exit', () => { for (const k of kids) k.kill('SIGKILL'); });
const LAST = ORDER.length - 1, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), sleep = ms => new Promise(ok => setTimeout(ok, ms));

// Ten cores at most: whoever wants to run says how many he'll need, first come first served.
let free = 10; const line = [], who = new AsyncLocalStorage();
const room = async (n, f) => { if (line.length || free < n) await new Promise(ok => line.push([n, ok])); else free -= n; const me = who.getStore(); if (me) me.t ||= Date.now(); try { if (me?.over) throw me.over; return await f(); } finally { free += n; while (line.length && line[0][0] <= free) { const [k, ok] = line.shift(); free -= k; ok(); } } };
const node = (args, onLine, sec = 500) => new Promise(done => { const c = spawn(process.execPath, args, { cwd: root, env: { ...process.env, CHECK_TIMEOUT: '150' } }), mine = who.getStore()?.kids, t = setTimeout(() => { out += `\nError: cut off after ${sec} s, not failed: the machine is too busy, run it again`; c.kill('SIGKILL'); }, sec * 1000); kids.add(c); mine?.add(c); let out = '', rest = ''; const eat = d => { out += d; rest += d; const l = rest.split('\n'); rest = l.pop(); if (onLine) l.forEach(onLine); }; c.stdout.on('data', eat); c.stderr.on('data', eat); c.on('close', code => { clearTimeout(t); kids.delete(c); mine?.delete(c); done({ ok: code === 0, out }); }); });
const each = async (list, f) => { const r = await Promise.allSettled(list.map(f)), no = r.filter(q => q.status === 'rejected'); if (no.length) throw new Error([...new Set(no.map(q => q.reason?.message || String(q.reason)))].join('\n')); return r.map(q => q.value); };
const must = (ok, why) => { if (!ok) throw new Error(why); }, clean = p => must(!p.bad.size, [...p.bad].slice(0, 4).join(' | '));
const browsers = {}, opened = [], notes = [], get = e => (browsers[e] ||= (q => (opened.push(q), q))(launch(e))), ENGINES = ['chrome', 'webkit'];
// One visitor, one core. His complaints come first: what the page said explains why he got stuck.
const guest = (e, o, f) => room(1, async () => {
  for (let again = false; ; again = true) { let p; try { const b = await within(30, 'the browser', get(e)); const { at = site.url, ...how } = o; p = await within(90, 'the page', visit(b, at, how)); const r = await within(500, 'playing', Promise.race([f(p), who.getStore()?.stop || new Promise(() => {})])); clean(p); return r; }
    catch (x) {
      // Now and then a browser just stops answering, whatever it shows. One more try with a new one, and it's said. Errors get no second try.
      if (x.mute && !p?.bad.size && !again) { notes.push(`${e}: ${x.message}, tried again with a new one`); browsers[e] = null; continue; }
      if (x.mute && again) x.message = x.message.replace(/: no answer.*/, ': two browsers in a row stopped answering here');   // that's no accident any more
      const gone = p && !x.mute && await within(5, 'the page', p.evaluate(() => window.FAST?.lost)).catch(() => null), why = x.message.split('\n')[0].replace(/^page\.evaluate: (Error: )?/, ''), m = (gone && gone !== why ? gone + ', then: ' : '') + why, said = [...p?.bad || []].filter(q => !m.includes(q.slice(0, 40))).slice(0, 2).join(' | '); throw new Error(`${e}: ${m}${said && ` (the page said: ${said})`}`);
    } finally { if (p) await within(10, 'closing', p.context().close()).catch(() => {}); } }
});

// ---- The parts
let site;
const pack = async () => {
  const p = (await import('./pack.mjs')).pack(); site = await serve(p.site);   // from memory: nothing stays on the disk
  const man = JSON.parse(p.site.get(p.base + 'sound/manifest.json')), all = [...Object.values(man.sfx).flatMap(m => m.files), ...Object.values(man.music).map(m => m.file), ...Object.values(man.voice).map(m => m.file)].map(f => 'sound/' + f), gone = all.filter(f => !p.site.has(p.base + f));
  must(!gone.length, `not in the pack: ${gone.slice(0, 5).join(', ')}`); return p.said;
};
const check = () => room(5, async () => { const r = await node(['tools/check.mjs', '--all']); if (/^COULD NOT RUN/m.test(r.out)) throw Object.assign(new Error(r.out.trim().split('\n').slice(-4).join('\n')), { cut: true }); must(r.ok && /^OK/m.test(r.out) && !/not tried/.test(r.out), r.out.trim().split('\n').slice(-6).join('\n')); return r.out.match(/\d+ modules/)[0]; });

// Three players through all levels in Node, no cheats, guns, score and flags carried along. The first
// one's saves, as he stood before each level's last boss, are where the browsers go on.
const had = ORDER.map(() => { let ok; const p = new Promise(q => (ok = q)); return Object.assign(p, { ok }); });
const full = () => each([[1, 'average'], [2, 'novice'], [3, 'expert']], ([s, who], i) => room(1, async () => {
  const r = await node(['tools/full.mjs', '--seed', String(4100 + s), '--human', who, '--saves', '--won'], l => { if (!i && l.startsWith('SAVE ')) { const c = JSON.parse(l.slice(5)); had[ORDER.indexOf(c.level)].ok(c); } });
  if (!i) had.forEach(h => h.ok(null)); must(r.ok, `${who}, ${(r.out.match(/^WRONG .*$/gm) || r.out.trim().split('\n').filter(l => !l.startsWith('SAVE')).slice(-2)).slice(0, 3).join(' / ')}`); return r.out.match(/(\d+) min (\d+) s, (\d+) deaths/).slice(1).map(Number);
})).then(l => `3 players finish, ${l.map(([m, s, d]) => `${m}:${String(s).padStart(2, '0')} with ${d} death${d === 1 ? '' : 's'}`).join(', ')}; once he has won, nobody steers him`);

// save.js itself, fresh, on a storage that holds `kept`. It also writes what stands in the storage of somebody who came as far as this climb.
let kept, visits = 0; globalThis.localStorage = { getItem: () => (kept ? JSON.stringify(kept) : null), setItem: (_, v) => { kept = JSON.parse(v); } };
let turn = Promise.resolve(); const alone = f => (turn = turn.then(f, f));   // there's only one storage, and everybody wants to write in it
const open = async s => { kept = s; return (await import(`../src/ui/save.js?${++visits}`)).save; };
const saved = c => alone(async () => { const s = await open(null), i = ORDER.indexOf(c.level); for (let k = 0; k < i; k++) { s.score(ORDER[k], { time: 150, score: 1000, grade: 1 }); if (s.after) s.after(ORDER[k]); else s.reach(k + 1); } s.told(15); s.hold({ ...c, tally: { id: c.level, time: 0, hits: 0, chain: 0, kills: 0, deaths: 0, base: c.score }, carry: { cells: c.cells, score: c.score, flags: c.flags } }); return kept; });
const before = l => room(1, async () => { const r = await node(['tools/full.mjs', '--level', l, '--seed', '8', '--human', 'average', '--saves']), c = /^SAVE (.*)$/m.exec(r.out); must(r.ok && c, `${l}, Node: ${r.out.trim().split('\n').filter(q => !q.startsWith('SAVE')).at(-1)}`); return JSON.parse(c[1]); });   // --quick: each level by itself
// Good enough to look at a place for a few seconds, not to win from: what he did on the way there isn't in it.
const spot = l => { const P = LEVELS[l]().points; return { from: { ...P.at(-1), i: P.length - 1 }, cells: ['R', 'B'] }; };
// He has been hitting that key all along. It mustn't start anything: not from the results, and not from the menu that comes after the film.
const patient = async (p, where) => { const h = await p.evaluate(() => FAST.hammer()); if (h.after === undefined) return; if (h.slow > 400) { notes.push(`${where}: the page was too slow to say whether hitting a key there starts something`); return; } throw new Error(`${where}: somebody who just goes on hitting jump starts something new after ${h.after.toFixed(1)} s (${h.was}, then ${h.is})`); };
// The results, then CLIMB ON with the real key: is the next level really the next, and does RIG walk in with what he had?
async function climbOn(p, i) {
  await patient(p, 'the results'); const next = ORDER[i + 1], a = await p.evaluate(l => FAST.state(l), next), s = JSON.parse(await p.evaluate(k => localStorage.getItem(k), KEY));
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
    const over = async () => { let b; for (let k = 0; k < 40; k++) { await go('play'); b = await p.evaluate(() => FAST.state()); if (b.level !== 'sepsis') break; }   // whoever dies on the way starts a new run there too
      const s = JSON.parse(await p.evaluate(k => localStorage.getItem(k), KEY)); must(b.level === 'shock' && s.climb?.level === 'shock' && s.climb.cells.join('') === b.cells && s.climb.score === b.score && !s.done, `after the shot he's in ${b.level} with ${b.cells} and ${b.score}, the save says ${s.climb?.level} with ${s.climb?.cells} and ${s.climb?.score}`); };
    const win = async () => { await go('won'); await p.evaluate(() => FAST.mark()); await go('done'); }, end = async () => { await go('title'); const s = JSON.parse(await p.evaluate(k => localStorage.getItem(k), KEY)); must(s.done && !s.climb, 'the end of the game is not in the save'); await patient(p, 'the menu after the film'); };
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
  const get = f => p.evaluate(f), wait = (f, why, ms = 20000) => p.waitForFunction(f, null, { timeout: ms }).catch(async () => { const s = await within(5, 'the page', get(() => ({ ui: HB.ui.state, blurs: window.BLURS || 0, text: `${HB.ui.state}, ${HB.run.over ? 'RIG is dead' : 'RIG ' + HB.run.p.st}, ${HB.run.time.toFixed(1)} s into the level${HB.view.mats.opening ? ', pictures still missing' : ''}${document.hidden ? ', hidden' : ''}` }))); if (s.ui === 'paused' && s.blurs) throw new Error(`${l || 'title'}: the page lost its focus and paused, as it should: cut off, not tested`); throw new Error(`${l || 'title'}: ${why} (${s.text})`); });
  // The game's own seconds, not ours, and across a death: a new life starts at nought again.
  const clock = () => get(() => { HB.run.god = true; let of = HB.run, t = of.time; window.SEC = 0; const V = HB.view, f = V.frame; V.frame = function (r, ...a) { if (r !== of) { of = r; t = 0; } SEC += Math.max(0, r.time - t); t = r.time; return f.call(this, r, ...a); }; }), tick = async t => { await p.evaluate(t => { window.TILL = SEC + t; }, t); await wait(() => SEC >= TILL, 'the game stands still'); };
  if (!l) { must(await get(() => HB.ui.state === 'title'), 'no title'); await sleep(1500); await press(p); await wait(() => HB.ui.state === 'play' && HB.run.time > 1, 'Enter does not start the game'); }
  await wait(() => !HB.view.mats.opening && HB.run.time > .5, 'the level never begins'); await clock(); await get(() => { window.X = HB.run.p.x; }); await p.keyboard.down('KeyD'); await wait(() => HB.run.p.x > X + 5, 'RIG does not run'); await listen(p); for (let k = 0; k < 5 && !await get(() => JUMPS); k++) { await tick(.02); await p.keyboard.down('Space'); await tick(.2); await p.keyboard.up('Space'); await tick(.15); } if (!await get(() => JUMPS)) throw new Error(`${l || 'title'}: RIG does not jump, ${await get(() => { const q = HB.run.p; return `at ${q.x.toFixed(1)},${q.y.toFixed(1)}, ${q.st}, after ${HB.run.time.toFixed(1)} s, the page hears ${JSON.stringify(READ)}`; })}`); await p.keyboard.up('KeyD'); await wait(() => !READ.x && !READ.jump, 'keys let go still count');
  await wait(() => HB.sound.ctx?.state === 'running' && HB.sound.loaded, 'no sound', 75000);   // 3 s for one page, 30 for eight at once in WebKit on a busy machine: unpacking them all is work
  await sleep(600); must(!l || await p.evaluate(l => HB.run.level.id === l, l), `${l} is another level`); return p.load;
})).then(r => `title and ${ORDER.length} levels by hand, ready after ${Math.max(...r).toFixed(1)} s at most`);

// An iPad and two thumbs.
const touch = () => guest('chrome', { w: 1194, h: 834, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }, async p => {
  const cdp = await p.context().newCDPSession(p), put = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, radiusX: 12, radiusY: 12, force: 1 })) }), wait = (f, why, ms = 12000) => p.waitForFunction(f, null, { timeout: ms }).catch(() => { throw new Error(why); }), mid = async (q, why) => { const b = await p.locator(q).first().boundingBox(); must(b?.width > 20, why); return [b.x + b.width / 2, b.y + b.height / 2, b.width]; };
  await sleep(1500); const [cx, cy] = await mid('#title .menu > *', 'no menu to tap'); await p.touchscreen.tap(cx, cy); await wait(() => HB.ui.state === 'play' && HB.run.time > .5 && !HB.view.mats.opening, 'a tap on CLIMB does nothing');
  const L = [155, 500, 1], R = [L[0] + 45, L[1], 1]; await p.evaluate(() => { window.X = HB.run.p.x; }); await put('touchStart', L); await put('touchMove', R); await wait(() => HB.run.p.x > X + 4, 'the left thumb does not move RIG'); must(await p.evaluate(() => document.body.dataset.scheme === 'touch'), 'the game did not notice the thumbs');
  const [jx, jy, jw] = await mid('.btn.jump', 'no jump button'); must(jw > 60, `the jump button is ${jw.toFixed(0)} px`); await listen(p); await put('touchStart', R, [jx, jy, 2]); await wait(() => JUMPS && READ.jump, 'JUMP does not jump'); await put('touchMove', R, [jx + 50, jy - 50, 2]); await wait(() => HB.run.gun.firing && HB.run.shots.length, 'dragging from JUMP does not fire');
  await put('touchEnd'); await wait(() => !READ.x && !READ.y && !READ.jump && !READ.dash, 'both thumbs are off and the game still feels them', 3000); return 'tap, run, jump, aim, let go';
});

// Marks while playtesting, on the site as it's published: switched on in the address, frozen, kept, on he goes; and the next visit without the address.
// Then with a mark.js that's broken: the game has to start all the same, and the visit after that mustn't know about it any more.
// It isn't on 127.0.0.1 there, and from such a place nothing may be sent, not even a question: whatever isn't a plain GET of a file of ours is counted.
const ABROAD = 'http://titan.test/', abroad = sent => async p => { p.context().on('request', q => { if (q.method() !== 'GET' || !/^(http:\/\/titan\.test\/|blob:|data:)/.test(q.url())) sent.push(`${q.method()} ${q.url()} ${(q.postData() || '').slice(0, 60)}`); }); await p.context().route(ABROAD + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname).slice(1) || 'index.html', b = r.request().method() === 'GET' && site.files.get(f); return b ? r.fulfill({ status: 200, contentType: site.type(f), body: b }) : r.fulfill({ status: r.request().method() === 'GET' ? 404 : 405 }); }); };
const marks = (e, sent = []) => guest(e, { at: ABROAD, before: abroad(sent), query: '?playtest', w: 1280, h: 720 }, async p => {
  const wait = (p, f, why, ms = 20000) => p.waitForFunction(f, null, { timeout: ms }).catch(() => { throw new Error(why); }), at = p => p.evaluate(() => ({ on: !!HB.ui.game.mark, frozen: !!HB.ui.game.mark?.frozen, kept: HB.ui.game.mark?.count, t: HB.run.time })); await sleep(900); await press(p); await wait(p, () => HB.ui.state === 'play' && HB.run.time > 1, 'with ?playtest Enter does not start the game');
  await p.keyboard.press('KeyN'); const a = await at(p); await sleep(300); const b = await at(p); must(b.frozen && a.t === b.t, 'N does not freeze the picture'); await p.mouse.click(400, 260); await p.keyboard.type('ready'); await press(p); await wait(p, () => HB.ui.game.mark.count === 1 && !HB.ui.game.mark.frozen, 'Enter does not keep the mark'); await p.evaluate(() => { window.T0 = HB.run.time; }); await wait(p, () => HB.run.time > T0 + .5, 'after a mark the game does not go on');
  const kept = await wait(p, () => HB.ui.game.mark.shelf('all').then(l => l.length === 1 && l[0].note === 'ready' && l[0].picture.length > 20000 && l[0].life.F.length > 30), 'the mark is not in the browser, or something is missing in it'); clean(p);
  const q = await p.context().newPage(); await q.goto(ABROAD, { waitUntil: 'commit' }); await wait(q, () => document.documentElement?.dataset.ready === '1' && HB.ui.game.mark?.count === 1, 'the next visit does not start, or has forgotten the marks', 60000); must(!sent.length, `something is sent by itself: ${sent.slice(0, 3).join(' | ')}`);
  return kept;
}).then(() => guest(e, { query: '?playtest', w: 640, h: 360, before: p => p.route('**/code.json*', async r => { const f = await r.fetch(), c = await f.json(); c['src/ui/mark.js'] = 'throw new Error("broken on purpose")'; await r.fulfill({ response: f, json: c }); }) }, async p => {
  await sleep(900); await press(p); must(await p.waitForFunction(() => HB.ui.state === 'play' && HB.run.time > 1, null, { timeout: 20000 }).then(() => true, () => false), 'a broken mark.js stops the game'); must([...p.bad].some(b => /marks are off.*broken on purpose/.test(b)), 'a broken mark.js, and the console does not say so'); must(await p.evaluate(() => localStorage.getItem('hullbreaker.playtest') === null && !HB.ui.game.mark), 'a broken mark.js is tried again on every visit'); p.bad.clear(); return 'kept on the published site, nothing sent, and a broken one does not stop the game';
}));

// Every kind of save that was ever out there, made from the orders the levels had then. Whatever it let you start, you can still start; a climb goes on where it
// was; nobody is sent through a level he has done, or told that it's NEW; and whatever is new to him is on his way or marked. (After 68 cases by `finish`.)
const FOUR = ['itch', 'rash', 'fever', 'sepsis'], SIX = ['itch', 'rash', 'nausea', 'fever', 'chills', 'sepsis'], HANDS = ['itch', 'rash', 'fever', 'chills', 'nausea', 'sepsis'];
const begun = (o, far) => 3 | (o.indexOf('nausea') <= far && o.includes('nausea') ? 4 : 0) | (o.indexOf('chills') <= far && o.includes('chills') ? 8 : 0);
const OLD = [['v1.0', FOUR, (o, far) => ({ far })], ['v1.1 to v1.2', FOUR, (o, far) => ({ at: o[far], news: 3 })], ['v2.0 to v2.1', SIX, (o, far) => ({ at: o[far], news: begun(o, far) })], ['v2.2', HANDS, (o, far) => ({ v: 3, at: o[far], here: o[far], past: {}, heard: {}, news: begun(o, far) })]];
const climb = (level, point) => ({ level, from: point ? { x: 100, y: 20, i: 2 } : null, cells: ['R', 'S'], score: 777, seed: 3, flags: {}, heat: 1 });
let cases = 0;
const saves = async () => {
  { const r = await node(['tools/saves.mjs']); must(r.ok, r.out.trim().split('\n').slice(0, 3).join('; ').slice(0, 500)); }   // old versions, old tabs, broken storage: in Node, five seconds
  const lost = []; await alone(async () => {
  const look = async (name, order, far, s) => {
    cases++; const no = w => lost.push(`${name}: ${w}`), done = Object.keys(s.best || {}), q = await open(s), can = q.open(), gone = order.slice(0, far + 1).filter(l => ORDER.includes(l) && !can.includes(l)); if (gone.length) no(`${gone.join(', ')} can't be started any more`);
    if (!same(q.climb, s.climb || null)) no(`the climb changed: ${JSON.stringify(q.climb)?.slice(0, 80)}`); if (!!q.done !== !!s.done) no(s.done ? 'he had finished it' : 'he had not finished it'); if (s.done && !same(can, ORDER)) no(`he has finished it and can only start ${can}`); if (q.set.sfx !== .5 || !q.taught.slide || !same(Object.keys(q.best).sort(), [...done].sort())) no('records, hints or settings gone');
    const been = new Set([...done, ...(s.news >= 4 ? order.slice(0, far) : [])]), news = ORDER.filter(l => q.fresh(l)), wrong = news.filter(l => been.has(l)); if (wrong.length) no(`NEW on ${wrong.join(', ')}, which he has played`);
    q.put(); const r = await open(kept); if (r.far !== q.far || r.here !== q.here || !same(r.climb, q.climb)) no("written and read, it's another save"); if (s.done) return;
    // From where he is to the end, coming back after every level. Who went back to an early one by choice climbs on from there, through all that follow.
    let p = r, l = r.climb?.level || ORDER[r.here]; const way = [l]; for (let k = 0; k < 20 && l !== ORDER[LAST]; k++) { const next = p.after(l); p.score(l, { time: 1, score: 1, grade: 1 }); p = await open(kept); way.push(l = next); }
    if (l !== ORDER[LAST]) no(`he never gets to the end: ${way}`); if (new Set(way).size < way.length) no(`the same level twice: ${way}`); const twice = ORDER.indexOf(way[0]) < q.here ? [] : way.slice(1).filter(l => done.includes(l)); if (twice.length) no(`sent through ${twice.join(', ')} once more: ${way}`);
    if (s.climb?.level !== ORDER[LAST]) { const never = ORDER.filter(l => !way.includes(l) && !been.has(l) && !news.includes(l) && !(ORDER.indexOf(l) < q.here && can.includes(l))); if (never.length) no(`${never.join(', ')} neither on his way nor marked NEW: ${way}`); }
    // Any level picked by hand leads back to where he is, and to the end.
    for (const pick of can) { let z = await open(s), l = pick; for (let k = 0; k < 20 && l !== ORDER[LAST]; k++) { const next = z.after(l); z.score(l, { time: 1, score: 1, grade: 1 }); z = await open(kept); l = next; } if (l !== ORDER[LAST]) no(`picks ${pick} and never gets to the end`); }
  };
  const rec = l => Object.fromEntries(l.map(q => [q, { time: 100, score: 5, grade: 1 }])), rest = { done: false, taught: { slide: 1 }, set: { sfx: .5, music: .8, voice: 1, auto: true } };
  for (const [v, order, form] of OLD) for (let far = 0; far < order.length; far++) for (const r of [false, true]) for (const c of ['', 'its start', 'a checkpoint'])
    await look(`${v} at ${order[far]}${r ? ', records' : ''}${c && ', climb from ' + c}`, order, far, { ...rest, ...form(order, far), best: r ? rec(order.slice(0, far)) : {}, ...(c && { climb: climb(order[far], c === 'a checkpoint') }) });
  for (const [v, order, form] of OLD) { const far = order.length - 1, s = { ...rest, ...form(order, far), done: true }; await look(v + ' finished', order, far, { ...s, best: rec(order) }); await look(v + ' finished, climbing again', order, far, { ...s, best: rec(order), climb: climb('fever', true) });
    for (const l of order.slice(0, far)) await look(`${v} at ${order[far]}, back in ${l}`, order, far, { ...rest, ...form(order, far), best: rec(order.slice(0, far)), climb: climb(l, true) }); }
  { cases++; const s = await open({ ...rest, at: 'chills', best: rec(['itch', 'rash', 'nausea', 'fever']), news: 15 }); s.again(); let l = ORDER[0]; const way = [l]; for (let k = 0; k < 20 && l !== ORDER[LAST]; k++) way.push(l = s.after(l)); if (!same(way, ORDER)) lost.push(`starting all over leads through ${way}`); }
  for (const s of [null, { at: 'xx', far: 'q', climb: { cells: 5 } }, { at: 'moon', best: null, taught: null, set: null, climb: { level: 5 }, past: 'x' }, 7, 'oops', { far: 99 }]) { cases++; try { const q = await open(s); if (q.climb || q.done || q.open().join() !== ORDER[0]) lost.push(`${JSON.stringify(s)} is taken for a save`); } catch (e) { lost.push(`${JSON.stringify(s)}: ${e.message}`); } }
  });
  if (lost.length > 6) lost.splice(6, lost.length, `and ${lost.length - 6} more`);
  must(!lost.length, lost.join('\n'));
  // And in the page: go on from an old one, climb to the next checkpoint, close the page there, come back.
  const mid = LEVELS.rash().points[2], v1 = { far: 1, done: false, best: { itch: { time: 100, score: 9, grade: 2 } }, taught: {}, set: { sfx: 1, music: .8, voice: 1, auto: true }, climb: { level: 'rash', from: { ...mid, i: 2 }, cells: ['A', 'S'], score: 4242, flags: {}, seed: 5, heat: .5, carry: { cells: ['A'], score: 4000, flags: {} }, tally: { id: 'rash', time: 61, hits: 1, chain: 2, kills: 3, deaths: 0, base: 4000 } } };
  await each(ENGINES.flatMap(e => [[e, v1], [e, null]]), ([e, old]) => guest(e, { save: old, w: 640, h: 360 }, async p => {
    const b = await enter(p, old ? 'rash' : ORDER[0]); must(!old || b.cells === 'AS' && b.score === 4242 && b.point === 2, `an old save goes on with ${b.cells}, ${b.score}, checkpoint ${b.point} instead of AS, 4242, 2`);
    await until(p, 'point', { game: 300 }); await p.evaluate(() => FAST.turn()); const a = await p.evaluate(() => FAST.state()); clean(p); await p.reload({ waitUntil: 'commit' }); p.bad.clear();   // Safari calls every file it was still fetching an error
    must(await p.waitForFunction(() => document.documentElement?.dataset.ready === '1', null, { timeout: 60000 }).then(() => true, () => false), 'not ready after coming back');
    const c = await enter(p, a.level); for (const k of ['cells', 'score', 'flags', 'point', 'x', 'y']) must(a[k] === c[k], `coming back: ${k} ${a[k]} became ${c[k]}`);
  })); return `${cases} kinds keep all they had, one of them goes on and comes back in both browsers`;
};

// A long evening in one page: three times round all levels, a few seconds of the last act and a retry in each. The third round may
// not weigh more than the second, and a level must look the same whatever was played before it.
const mood = () => { const V = HB.view, s = V.sky; return JSON.stringify({ hold: !!V.cam.hold, free: !!V.cam.free, dome: s.dome.visible, fill: +s.fill.intensity.toFixed(2), tint: s.fill.color.getHexString(), hemi: +s.hemi.intensity.toFixed(2), back: V.scene.background?.getHexString?.() || null, things: V.scene.children.filter(c => c.visible && !c.isInstancedMesh && !c.geometry?.isInstancedBufferGeometry && !c.userData.keep).length, near: Math.round(V.cam.c.near) }); };
const begin = async (p, l, o) => { await p.evaluate(([l, o]) => { HB.start(l, undefined, { seed: 5, ...o }); HB.run.god = true; }, [l, o]); await until(p, 'time', { game: 1 }); };
// Something stays: who made it? Only asked when it's red, because every shape and picture then carries its birthplace along. (After player2 and the lead.)
const whokeeps = () => guest('chrome', { query: '?god&level=' + ORDER[0], w: 480, h: 270 }, async p => {
  await speed(p, { every: 30 }); await p.evaluate(() => {
    Error.stackTraceLimit = 40; window.LIVE = new Set(); let shape, pic; HB.view.scene.traverse(o => { shape ||= o.geometry; for (const m of [].concat(o.material || [])) pic ||= m.map; });   // three makes some pictures deep inside itself: with a short stack nobody of ours would be on it
    for (const [q, own, is] of [[shape, 'setAttribute', 'isBufferGeometry'], [pic, 'updateMatrix', 'isTexture']]) { let P = q; while (!Object.hasOwn(P, own)) P = Object.getPrototypeOf(P); const top = Object.getPrototypeOf(P), add = top.addEventListener, off = top.removeEventListener;
      Object.defineProperty(P, 'uuid', { configurable: true, set(v) { Object.defineProperty(this, 'uuid', { value: v, writable: true, configurable: true, enumerable: true }); this.born = new Error().stack; } });
      top.addEventListener = function (t, f) { if (t === 'dispose' && this[is]) { LIVE.add(this); this.where = HB.run?.level?.id; } return add.call(this, t, f); }; top.removeEventListener = function (t, f) { if (t === 'dispose' && this[is]) LIVE.delete(this); return off.call(this, t, f); }; } });
  for (const r of [1, 2, 3]) { for (const l of ORDER) { await begin(p, l); await begin(p, l, spot(l)); await until(p, 'time', { game: 3 }); await p.evaluate(l => { HB.start(l, true); HB.run.god = true; }, l); await until(p, 'time', { game: 1 }); } await begin(p, ORDER[0]); if (r === 2) await p.evaluate(() => { window.OLD = new Set(LIVE); }); }
  return p.evaluate(() => { const used = new Set(), n = {}; HB.view.scene.traverse(o => { used.add(o.geometry); used.add(o.skeleton?.boneTexture); for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) used.add(v); }); for (const g of LIVE) if (!OLD.has(g) && !used.has(g) && !(g.isTexture && g.where === HB.run.level.id)) { const what = g.isTexture ? `${g.constructor.name} ${g.image?.width || 0}x${g.image?.height || 0}${g.name ? ' ' + g.name : ''}` : 'shape', k = `${what}, ${FAST.named(g.born || '').split('\n').slice(2).map(l => l.trim().replace(/^at /, '').replace('hb/', '')).filter(l => !/three|^new /.test(l)).slice(0, 3).join(' < ')} [${g.where}]`; n[k] = (n[k] || 0) + 1; } return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${v} x ${k}`).join(' | ') || 'and nobody can be found who made them'; });
});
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
    const by = more.includes('shapes') || more.includes('pictures') ? await within(150, 'looking for them', whokeeps()).catch(e => e.message) : ''; must(!more.length, `something stays behind: ${more.map(k => `${k} ${b[k]}, a round later ${c[k]}`).join('; ')}${by && `. Made by: ${by}`}`); return `${3 * (ORDER.length * 3 + 1)} starts in one page, ${c.shapes} shapes and ${c.MB} MB before and after the last ${ORDER.length * 3 + 1}`;
  });
};

// ---- What looks like floor is floor: every level's picture, against what carries (tools/lies.mjs), and all the bites (tools/floors.mjs). Anything new is a NO, and a missed proof too.
const lies = () => room(3, async () => { const f = await node(['tools/floors.mjs']); must(f.ok, f.out.trim().split('\n').filter(l => /bad|^   |Error/.test(l)).slice(0, 6).join('\n')); const r = await node(['tools/lies.mjs']); must(r.ok, r.out.trim().split('\n').filter(l => /^  [a-z]+ x |Error/.test(l)).slice(0, 8).join('\n')); const q = await node(['tools/lies.mjs', '--prove']); must(q.ok, 'a floor taken away was not noticed: ' + q.out.trim().split('\n').filter(l => /NOT|Error/.test(l)).join('; ')); const old = r.out.match(/no longer needed/g)?.length; return 'what looks like floor is floor, and it carries' + (old ? `, ${old} places in its lists are mended: take them out` : ''); });

// In a boss fight his hands are his own (tools/hands.mjs), and whoever is hit lights up instead of turning black (tools/flashes.mjs).
const tool = (f, what, said) => () => room(1, async () => { const r = await node([f]); must(r.ok, (r.out.match(what) || r.out.trim().split('\n').slice(-3)).slice(0, 5).join('\n')); return said(r.out.trim().split('\n').at(-1)); });
const hands = tool('tools/hands.mjs', /^TAKEN .*$/gm, l => l), flashes = tool('tools/flashes.mjs', /^(BLACK|DARK) .*$/gm, l => l);

// ---- Every boss, fought by a bot: what lies about can be fetched, and afterwards the way on is in the picture (tools/bosses.mjs).
const after = () => room(1, async () => { const r = await node(['tools/bosses.mjs']); must(r.ok, r.out.trim().split('\n').filter(l => /BAD|^   |Error/.test(l)).slice(0, 8).join('\n')); return 'all can be fetched, and after every boss the way on is in the picture'; });

// ---- Who runs, what came of it. The order is who gets a core first: the players in Node, because others wait for their saves.
const PARTS = [
  { name: 'whole game, Node', run: full }, { name: 'check.mjs', run: check, quick: true },
  ...ENGINES.map(e => ({ name: 'whole game, ' + e, run: () => game(e), quick: e === 'chrome' })),
  ...ENGINES.map(e => ({ name: 'by hand, ' + e, run: () => real(e), quick: e === 'webkit' })),
  { name: 'touch', run: touch }, ...ENGINES.map(e => ({ name: 'marks, ' + e, run: () => marks(e), quick: e === 'chrome' })), { name: 'saves', run: saves, quick: true }, { name: 'floors', run: lies }, { name: 'after a boss', run: after }, { name: 'long evening', run: leak }, { name: 'his hands', run: hands }, { name: 'hits', run: flashes },
];
const t0 = Date.now(), tired = [], secs = t => `${((Date.now() - t) / 1000).toFixed(1)} s`.padStart(8), why = [];
const part = q => who.run({}, async () => {
  const me = who.getStore(), t = Date.now(); let cut; me.t = 0; me.kids = new Set(); me.stop = new Promise((_, no) => { cut = no; }); me.stop.catch(() => {});
  const dog = setInterval(() => { const w = me.t && Date.now() - me.t > LIMIT.part * 1000 ? `not finished after ${LIMIT.part} s, not tested` : Date.now() - t0 > LIMIT.all * 1000 ? `cut off, all of it has taken ${LIMIT.all} s` : ''; if (w && !me.over) { me.over = Object.assign(new Error(w), { cut: true }); for (const k of me.kids) k.kill('SIGKILL'); cut(me.over); } }, 500);
  try { const said = await Promise.race([q.run(), me.stop]); console.log(`ok   ${q.name.padEnd(20)}${secs(me.t || t)}   ${said}`); }
  catch (e) { const mute = e.cut || e.message.split('\n').every(l => CUT.test(l)); (mute ? tired : why).push(`${q.name}: ${e.message}`); console.log(`${mute ? '??' : 'NO'}   ${q.name.padEnd(20)}${secs(me.t || t)}   ${mute ? 'could not run: ' : ''}${e.message.split('\n')[0].slice(0, 200)}`); }
  finally { clearInterval(dog); }
});
const todo = PARTS.filter(q => (only ? only.some(o => q.name.includes(o)) : !QUICK || q.quick)); if (only && !todo.length) { console.error('no such part: ' + only); process.exit(2); }
if (todo.some(q => /^whole game, [cw]/.test(q.name)) && !QUICK && !todo.includes(PARTS[0])) todo.unshift(PARTS[0]);   // the browsers go on from his saves
process.on('unhandledRejection', e => { console.log('NOT READY: ' + (e?.message || e)); process.exit(1); });
await part({ name: 'the pack', run: pack }); if (site) await Promise.all(todo.map(part));
if (site?.missing.size) why.push('asked for and not there: ' + [...site.missing].slice(0, 6).join(', '));
await Promise.all(opened.map(b => within(10, 'closing', b.then(b => b.close())).catch(() => {}))); site?.close();
for (const n of notes) console.log('note ' + n);
const all = `(${((Date.now() - t0) / 1000).toFixed(0)} s)`;
const tell = l => l.map(w => '  ' + w.replace(/\n/g, '\n  ')).join('\n'); if (!why.length && !tired.length && !only && !QUICK) console.log('not tested, listen and look: the wait for a line before the results, sounds that crowd each other, late frames, a slow line');
console.log(why.length ? `NOT READY ${all}\n${tell(why)}${tired.length ? `\nand could not run:\n${tell(tired)}` : ''}` : tired.length ? `NOT READY ${all}: no fault found, but not everything could run. Do it again\n${tell(tired)}` : only ? `these parts are fine, the rest wasn't tried ${all}` : `READY${QUICK ? ' so far: --quick is no release test' : ''} ${all}`); process.exit(why.length ? 1 : tired.length ? 3 : 0);
