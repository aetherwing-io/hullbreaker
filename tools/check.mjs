// Is it safe to commit? Syntax of every module, the sim on every level, the same
// seed giving the same game, and the real page starting every level in a browser. All at once, about ten seconds.
//   node tools/check.mjs
import { ORDER, LEVELS } from '../src/levels/index.js';
// Every level, also the ones not in the game's order yet: a draft that doesn't start is broken too.
const ALL = [...ORDER, ...['nausea', 'chills'].filter(l => LEVELS[l] && !ORDER.includes(l))];
import { chromium } from './browser.mjs';
import { execFile } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { own } from './own.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), bad = [];
const LIMIT = +(process.env.CHECK_TIMEOUT || 60);
const run = (args, o = {}) => new Promise(done => execFile(process.execPath, args, { cwd: root, timeout: LIMIT * 1000, ...o }, (e, out, err) => done({ ok: !e, out: out + err + (e?.killed ? '\nError: cut off after ' + LIMIT + ' s, not failed: the machine is too busy, run it again' : '') })));
const js = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? js(join(d, e.name)) : e.name.endsWith('.js') ? [join(d, e.name)] : []));
const syntax = async () => { const all = js(join(root, 'src')); for (let i = 0; i < all.length; i += 8) await Promise.all(all.slice(i, i + 8).map(async f => { const r = await run(['--check', f]); if (!r.ok) bad.push('syntax ' + f.slice(root.length + 1) + ': ' + (r.out.match(/SyntaxError.*/) || [''])[0]); })); return `${all.length} modules`; };
const sim = async () => { const r = await run(['tools/smoke.mjs']); if (!r.ok) bad.push('sim: ' + r.out.trim().split('\n').slice(-3).join(' ')); return 'sim ran'; };
const same = async () => { for (const r of await Promise.all(ALL.map((l, i) => i % 2 ? 0 : ALL.slice(i, i + 2).join(',')).filter(Boolean).map(l => run(['tools/same.mjs', '40', '1', l])))) if (!r.ok) bad.push('not repeatable: ' + r.out.trim().split('\n').filter(l => /differ|Error/.test(l)).join(' ').slice(0, 400)); return 'same seed, same game'; };
const steps = async () => { const r = await run(['tools/steps.mjs']); if (!r.ok) bad.push('runs on the spot: ' + r.out.trim().split('\n').filter(l => !/, 0 places/.test(l)).join(' ').slice(0, 300)); return 'he walks up every step'; };
const kind = async () => { const r = await run(['tools/promises.mjs']); if (!r.ok) bad.push('promise ' + r.out.trim().split('\n').filter(l => /BROKEN|Error/.test(l)).join(' ').slice(0, 300)); return 'promises kept'; };
const duel = async () => { const r = await run(['tools/overduel.mjs', root, '120']); if (!r.ok) bad.push('Killer T can be skipped: ' + r.out.trim().slice(0, 300)); return 'nobody skips the duel'; };
const halves = async () => { if (!chromium) return 'pictures not compared'; const r = await run(['tools/halves.mjs']); if (!r.ok) bad.push('pictures: ' + r.out.trim().split('\n').filter(l => /HALF|Error/.test(l)).join(', ').slice(0, 300)); return 'every picture has its half'; };
const page = async () => {
  if (!chromium) return 'no browser here, pages not tried';
  const { port, srv } = await own();
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const queue = ['', ...ALL], lane = async () => { for (let level; (level = queue.shift()) !== undefined; ) {   // two pages at a time
      const p = await b.newPage({ viewport: { width: 640, height: 360 } }), at = level || 'title', say = m => bad.push(`page ${at}: ${m.slice(0, 220)}`);
      p.on('pageerror', e => say(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) say(m.text()); });
      await p.goto(`http://127.0.0.1:${port}/${level ? '?manual&god&level=' + level : ''}`);
      const up = await Promise.race([p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 }).then(() => true, () => false), new Promise(q => p.once('pageerror', () => q(false)))]);
      if (!up) { say('never became ready'); queue.length = 0; break; }
      if (level) await p.evaluate(() => HB.advance(1.5, { x: 1, fire: true })); else await p.waitForTimeout(400);
      await p.close();
    } };
    await Promise.all([lane(), lane()]);
  } finally { await b.close(); srv.kill(); }
  return `title and all ${ALL.length} levels start`;
};
// The same pages again as a player gets them: clock running, sound on. An error in the sound code shows only here.
const heard = async () => {
  if (!chromium) return 'sound not tried';
  const { port, srv } = await own(), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  try {
    const queue = [...ALL], lane = async () => { for (let level; (level = queue.shift()); ) {
      const p = await b.newPage({ viewport: { width: 480, height: 270 } }), say = m => bad.push(`playing ${level}: ${m.slice(0, 220)}`);
      p.on('pageerror', e => say(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) say(m.text()); });
      await p.goto(`http://127.0.0.1:${port}/?god&level=${level}`, { waitUntil: 'commit' });
      if (!await p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 20000 }).then(() => true, () => false)) { say('never became ready'); break; }
      await p.keyboard.press('KeyD'); if (!await p.waitForFunction(() => HB.run?.time > 1.2 && HB.sound?.ctx?.state === 'running' && HB.sound.loaded, null, { timeout: 20000 }).then(() => true, () => false)) say('no sound: ' + await p.evaluate(() => `time ${HB.run?.time?.toFixed(1)}, sound ${HB.sound?.ctx?.state}, loaded ${HB.sound?.loaded}`)); else await p.waitForTimeout(700);
      await p.close();
    } };
    await Promise.all([lane(), lane()]);
  } finally { await b.close(); srv.kill(); }
  return 'every level plays with its sound on';
};
const t = Date.now(), done = await Promise.all([syntax(), sim(), same(), kind(), steps(), duel(), halves(), page(), heard()]);
console.log(bad.length ? 'NOT OK\n' + [...new Set(bad)].join('\n') : 'OK  ' + done.join(', '), `(${((Date.now() - t) / 1000).toFixed(1)} s)`); process.exit(bad.length ? 1 : 0);
