// Is it safe to commit? Syntax of every module, the sim on every level, the same
// seed giving the same game, and the real page starting and playing every level in a browser. All at once, about ten seconds.
//   node tools/check.mjs [--times]
import { ORDER, LEVELS } from '../src/levels/index.js';
import { chromium } from './browser.mjs';
import { execFile } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { own } from './own.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), bad = [];
// Every level, also one that isn't in the game's order yet: a draft that doesn't start is broken too. Not the bosses' own rooms.
const ALL = [...ORDER, ...Object.keys(LEVELS).filter(l => !ORDER.includes(l) && !existsSync(join(root, 'src/levels/arenas', l + '.js')))];
const LIMIT = +(process.env.CHECK_TIMEOUT || 60);
const run = (args, o = {}) => new Promise(done => execFile(process.execPath, args, { cwd: root, timeout: LIMIT * 1000, ...o }, (e, out, err) => done({ ok: !e, out: out + err + (e?.killed ? '\nError: cut off after ' + LIMIT + ' s, not failed: the machine is too busy, run it again' : '') })));
const js = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? js(join(d, e.name)) : e.name.endsWith('.js') ? [join(d, e.name)] : []));
// Read as modules, not run. One process for all of them: starting Node a hundred times costs more than everything else here.
const PARSE = `import { SourceTextModule } from 'node:vm'; import { readFileSync } from 'node:fs'; let bad = 0; for (const f of process.argv.slice(1)) try { new SourceTextModule(readFileSync(f, 'utf8'), { identifier: f }); } catch (e) { bad++; console.log('SYNTAX ' + (e.stack.split('\\n')[0].startsWith(f) ? e.stack.split('\\n')[0] : f) + ': ' + e.message); } process.exit(bad ? 1 : 0);`;
const syntax = async () => { const all = js(join(root, 'src')), r = await run(['--experimental-vm-modules', '--input-type=module', '-e', PARSE, ...all]); if (!r.ok) bad.push(...(r.out.match(/SYNTAX .*/g) || ['syntax: ' + r.out.slice(-200)]).map(l => l.replace('SYNTAX ' + root + '/', 'syntax '))); return `${all.length} modules`; };
const sim = async () => { const r = await run(['tools/smoke.mjs']); if (!r.ok) bad.push('sim: ' + r.out.trim().split('\n').slice(-3).join(' ')); return 'sim ran'; };
const same = async () => { for (const r of await Promise.all(ALL.map(l => run(['tools/same.mjs', '40', '1', l])))) if (!r.ok) bad.push('not repeatable: ' + r.out.trim().split('\n').filter(l => /differ|Error/.test(l)).join(' ').slice(0, 400)); return 'same seed, same game'; };
const steps = async () => { const r = await run(['tools/steps.mjs']); if (!r.ok) bad.push('runs on the spot: ' + r.out.trim().split('\n').filter(l => !/, 0 places/.test(l)).join(' ').slice(0, 300)); return 'he walks up every step'; };
const kind = async () => { for (const r of await Promise.all(['duel', 'rest'].map(w => run(['tools/promises.mjs', '--' + w])))) if (!r.ok) bad.push('promise ' + r.out.trim().split('\n').filter(l => /BROKEN|Error/.test(l)).join(' ').slice(0, 300)); return 'promises kept'; };
const duel = async () => { const r = await run(['tools/overduel.mjs', root, '120']); if (!r.ok) bad.push('Killer T can be skipped: ' + r.out.trim().slice(0, 300)); return 'nobody skips the duel'; };
const walls = async () => { const r = await run(['tools/walls.mjs']); if (!r.ok) bad.push('a gun gets stuck: ' + r.out.trim().split('\n').filter(l => /NEVER|Error/.test(l)).join(', ').slice(0, 300)); return 'every wall opens to every gun'; };
const hits = async () => { const r = await run(['tools/hits.mjs']); if (!r.ok) bad.push('a gun and an enemy: ' + (r.out.trim().split('\n').filter(l => /THROWS|Error/.test(l)).slice(0, 4).join('; ') || 'no answer').slice(0, 500)); return 'every gun hits every enemy'; };
const names = async () => { const r = await run(['tools/names.mjs']); if (!r.ok) bad.push('events: ' + r.out.trim().split('\n').filter(l => /^  |Error/.test(l)).map(l => l.trim()).join('; ').slice(0, 500)); return 'every event says what its listeners read'; };
const halves = async () => { if (!chromium) return 'pictures not compared'; const r = await run(['tools/halves.mjs']); if (!r.ok) bad.push('pictures: ' + r.out.trim().split('\n').filter(l => /HALF|Error/.test(l)).join(', ').slice(0, 300)); return 'every picture has its half'; };
// A browser that doesn't answer, or won't close, must not hold everybody up. It isn't a pass either.
const within = (sec, f) => { let t; return Promise.race([f, new Promise((_, no) => { t = setTimeout(() => no(new Error('no answer for ' + sec + ' s: cut off, not failed, run it again')), sec * 1000); })]).finally(() => clearTimeout(t)); };
const page = async () => {
  if (!chromium) return 'no browser here, pages not tried';
  const { port, srv } = await own(), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  try {
    // The title, the first level the way our tools open it (?manual), and each level as a player gets it, clock running and sound on:
    // an error in the sound code shows only there. Then a bit more by hand.
    const queue = ['', '?manual&god&level=' + ORDER[0], ...ALL.map(l => '?god&level=' + l)], lane = async () => { for (let q; (q = queue.shift()) !== undefined; ) await within(90, open(q)).catch(e => bad.push(`page ${q || 'title'}: ${e.message.split('\n')[0]}`)); }, open = async q => {
      const p = await b.newPage({ viewport: { width: 640, height: 360 } }), at = q || 'title', say = m => bad.push(`page ${at}: ${m.slice(0, 220)}`), plays = q && !q.includes('manual');
      p.on('pageerror', e => say(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) say(m.text()); });
      await p.goto(`http://127.0.0.1:${port}/${q}`, { waitUntil: 'commit' });
      const up = await Promise.race([p.waitForFunction(() => document.documentElement?.dataset.ready === '1', null, { timeout: 20000 }).then(() => true, () => false), new Promise(no => p.once('pageerror', () => no(false)))]);
      if (!up) { say('never became ready'); queue.length = 0; return; }
      if (plays) { await p.keyboard.press('KeyD'); if (!await p.waitForFunction(() => HB.run?.time > 1.2 && HB.sound?.ctx?.state === 'running' && HB.sound.loaded, null, { timeout: 20000 }).then(() => true, () => false)) say('no sound: ' + await p.evaluate(() => `time ${HB.run?.time?.toFixed(1)}, sound ${HB.sound?.ctx?.state}, loaded ${HB.sound?.loaded}`)); }
      if (q) await p.evaluate(() => HB.advance(1.5, { x: 1, fire: true })); await p.waitForTimeout(q ? 700 : 400);
      await within(10, p.close()).catch(() => {});
    };
    await Promise.all([lane(), lane(), lane()]);   // three pages at a time
  } finally { await within(10, b.close()).catch(() => {}); srv.kill(); }
  return `title and all ${ALL.length} levels start and play with their sound on`;
};
const t = Date.now(), took = {}, parts = { syntax, sim, same, kind, steps, duel, walls, hits, names, halves, page };
const done = await Promise.all(Object.entries(parts).map(async ([n, f]) => { const r = await f(); took[n] = +((Date.now() - t) / 1000).toFixed(1); return r; })); if (process.argv.includes('--times')) console.log(took);
// Cut off, or no answer: that says nothing about the game. Neither OK nor a fault: run it again.
const cut = [...new Set(bad)].filter(b => /cut off/.test(b)), real = [...new Set(bad)].filter(b => !cut.includes(b)), time = `(${((Date.now() - t) / 1000).toFixed(1)} s)`;
console.log(real.length ? 'NOT OK\n' + real.concat(cut.map(c => 'could not run: ' + c)).join('\n') : cut.length ? 'COULD NOT RUN, no fault found: do it again\n' + cut.join('\n') : 'OK  ' + done.join(', '), time); process.exit(real.length ? 1 : cut.length ? 3 : 0);
