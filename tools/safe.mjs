// How files get into the shared folder without stopping everybody else. Work in a copy of your own:
//   node tools/safe.mjs --copy <new folder>      makes one, and remembers what you started from (in .base)
//   node tools/safe.mjs <file> [<file> ...]      your files, as they are in your copy: tests them together with
//                                                what's in the shared folder now, and only then puts them in, all at once
// They stay out if they break something, or if somebody has changed the shared file since you started from it. Then:
//   git merge-file <yours> <copy>/.base/<file> <shared>/<file>    takes the others' changes into yours; and again, with
//   --seen <hash>                                for the version you've merged with or looked at (it prints the hash)
// Tested: both ways into the sim (levels first, run.js first), a second of every level in Node, and in Chrome the title and a
// second of every level with their views and their sound. That's enough for "it runs", not for "it's good": check.mjs is still yours to run.
// One at a time, and it waits in line by itself. It uses two cores at most.
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = join(dirname(fileURLToPath(import.meta.url)), '..'), av = process.argv.slice(2), say = (...a) => console.log(...a), stop = (...a) => { say(...a); process.exit(1); };
const hash = f => (existsSync(f) ? createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 10) : 'none'), LEAVE = new Set(['studio', 'undefined', '.base', '.git', 'node_modules']);
const parts = d => readdirSync(d).filter(n => !LEAVE.has(n) && (!n.startsWith('.') || n === '.github'));
// A clone: takes no space and no time, and what happens to one later doesn't touch the other. Elsewhere an ordinary copy.
const clone = (from, to) => { mkdirSync(to, { recursive: true }); const all = parts(from).map(n => join(from, n)); try { execFileSync('cp', ['-cR', ...all, to], { stdio: 'ignore' }); } catch { execFileSync('cp', ['-R', ...all, to]); } };

if (av[0] === '--copy') {
  const to = resolve(av[1] || stop('node tools/safe.mjs --copy <new folder>')); if (existsSync(to) && readdirSync(to).length) stop(`${to} isn't empty`); if (existsSync(join(here, '.base'))) stop('This is a copy already. Make a new one from the shared folder: ' + readFileSync(join(here, '.base/shared'), 'utf8'));
  clone(here, to); clone(to, join(to, '.base')); writeFileSync(join(to, '.base/shared'), resolve(here)); say(`Your copy: ${to}\nWork there. Then: node ${join(resolve(here), 'tools/safe.mjs')} ${to}/src/...`); process.exit(0);
}
const seen = av.includes('--seen') ? av.splice(av.indexOf('--seen'), 2)[1].split(',') : [], dry = av.includes('--dry') && av.splice(av.indexOf('--dry'), 1);   // --dry: only the test
if (!av.length || av[0].startsWith('-')) stop(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport')[0].replace(/^\/\/ ?/gm, ''));

// Whose copy is it, and which file?
const top = f => { let d = dirname(resolve(f)); while (!existsSync(join(d, 'src/main.js'))) { if (d === dirname(d)) stop(`${f} isn't in a copy of the game`); d = dirname(d); } return d; };
const mine = top(av[0]), shared = existsSync(join(here, '.base/shared')) ? readFileSync(join(here, '.base/shared'), 'utf8') : resolve(here), files = [...new Set(av.map(f => relative(mine, resolve(f))))];
if (resolve(mine) === resolve(shared)) stop('That is the shared folder itself. Work in a copy: node tools/safe.mjs --copy <new folder>');
for (const f of files) { if (f.startsWith('..')) stop(`${f}: all files of one call have to come from one copy`); if (!existsSync(join(mine, f))) stop(`${f} isn't there`); if (LEAVE.has(f.split('/')[0])) stop(`${f}: not this folder`); }

// One at a time: whoever has this door open is at it. It shuts by itself, whatever happens to him.
const door = async () => { for (let told = 0, t = Date.now(); ; ) { const s = createServer(); if (await new Promise(ok => { s.once('error', () => ok(false)); s.listen(47311, '127.0.0.1', () => ok(true)); })) return s; if (Date.now() - t > 1000 && !told++) say('somebody else is putting something in, waiting ...'); if (Date.now() - t > 300000) stop('waited five minutes for the others: NOT in, try again'); await new Promise(ok => setTimeout(ok, 300)); } };
// Has the shared file changed since? Then somebody's work would be lost.
const moved = () => files.flatMap(f => { const now = hash(join(shared, f)), base = existsSync(join(mine, '.base')) ? hash(join(mine, '.base', f)) : 'unknown', me = hash(join(mine, f)); if (now === base || now === me || seen.includes(now)) return [];
  return [now === 'none' ? `${f}: gone from the shared folder since you made your copy` : base === 'none' ? `${f}: somebody else has made a file of that name (${now})` : base === 'unknown' ? `${f}: I don't know which version you started from. Compare it with the shared one, take in what's missing, then --seen ${now}` : `${f}: changed by somebody else since you started (${base}, now ${now}).\n    git merge-file ${join(mine, f)} ${join(mine, '.base', f)} ${join(shared, f)}\n    then look at it, and --seen ${now}`]; });

const run = (args, sec, cwd) => new Promise(done => { const c = spawn(process.execPath, args, { cwd }); let out = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); const t = setTimeout(() => { out += `\nWRONG no answer for ${sec} s`; c.kill('SIGKILL'); }, sec * 1000); c.on('close', code => { clearTimeout(t); done({ code, out }); }); });
// What's wrong with the game in this folder? Every complaint on a line of its own.
const SIM = (first, then, play) => `const say = (w, e) => { console.log('WRONG ' + w + ': ' + [e.message.split('\\n')[0], ...(e.stack || '').split('\\n').filter(l => /src\\//.test(l)).slice(0, 2).map(l => l.trim())].join(' ').replaceAll(process.cwd() + '/', '').replaceAll('file://', '')); }; try { const A = await import('./src/${first}'), B = await import('./src/${then}'), { LEVELS } = A.LEVELS ? A : B, { Run } = A.Run ? A : B; if (${play}) for (const id in LEVELS) try { const r = new Run(LEVELS[id](), { seed: 3 }); for (let k = 0; k < 120; k++) { r.step({ x: 1, y: 0, fire: true, jump: k % 60 < 20 }); r.events.length = 0; } if (!Number.isFinite(r.p.x + r.p.y)) throw new Error('RIG has no place'); } catch (e) { say(id + ' in Node', e); } } catch (e) { say('${first} first', e); }`;
const PAGE = `import { chromium } from ${JSON.stringify(join(resolve(here), 'tools/browser.mjs'))}; import { own } from './tools/own.mjs'; import { LEVELS } from './src/levels/index.js';
  const within = (sec, what, f) => Promise.race([f, new Promise((_, no) => setTimeout(() => no(new Error(what + ': no answer for ' + sec + ' s')), sec * 1000))]), told = new Set(), say = t => { t = t.replace(/http:\\/\\/127[^/]*\\//g, '').slice(0, 260); if (!told.has(t)) { told.add(t); console.log('WRONG ' + t); } };
  const { port, srv } = await own(), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] }), all = Object.keys(LEVELS);
  const lane = async (list, title) => { let at = 'title'; const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.on('pageerror', e => say(at + ': ' + e.message + ' ' + ((e.stack || '').split('\\n')[1] || '').trim())); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/^Failed to load resource/.test(m.text())) say(at + ': ' + m.text()); }); p.on('response', r => { if (r.status() >= 400) say(at + ': ' + r.status() + ' ' + r.url()); });
    try { await within(25, 'title', (async () => { await p.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'commit' }); await p.waitForFunction(() => document.documentElement?.dataset.ready === '1', null, { timeout: 20000 }).catch(() => { throw new Error('title: never became ready'); }); await p.evaluate(() => HB.sound.wake?.()); if (title) await p.waitForTimeout(700); })());
      for (const l of list) { at = l; await within(25, l, p.evaluate(async l => { HB.ui.hideTitle(); HB.start(l); HB.run.god = true; HB.advance(1, { x: 1, fire: true }); await new Promise(ok => setTimeout(ok, 120)); if (HB.run.level.id !== l) throw new Error('is ' + HB.run.level.id); }, l)); } } catch (e) { say(e.message.startsWith(at) ? e.message.split('\\n')[0] : at + ': ' + e.message.split('\\n')[0].replace('page.evaluate: ', '')); } };
  const half = Math.ceil(all.length / 2); await Promise.all([lane(all.slice(0, half), true), lane(all.slice(half))]); await Promise.race([b.close(), new Promise(ok => setTimeout(ok, 3000))]); srv.kill(); process.exit(0);`;
async function wrong(dir) {
  const js = ['--input-type=module', '-e'], sims = [[SIM('levels/index.js', 'sim/run.js', true)], [SIM('sim/run.js', 'levels/index.js', false)]], bad = [];
  const take = (r, what) => { const l = [...r.out.matchAll(/^WRONG (.*)$/gm)].map(m => m[1]); if (!l.length && r.code) l.push(`${what}: ${r.out.trim().split('\n').slice(-3).join(' ').slice(0, 300)}`); bad.push(...l); };
  for (const r of await Promise.all(sims.map(([s]) => run([...js, s], 40, dir)))) take(r, 'Node'); if (bad.length) return bad;   // no page would start
  take(await run([...js, PAGE], 70, dir), 'the page'); return [...new Set(bad)];
}

const t0 = Date.now(), s = await door(), list = files.join(', '); const no = moved(); if (no.length) stop(`NOT in.\n  ${no.join('\n  ')}`);
const same = files.filter(f => hash(join(mine, f)) === hash(join(shared, f))); if (same.length === files.length) stop(`Nothing to do: ${list} ${files.length > 1 ? 'are' : 'is'} in the shared folder just like that`);
const box = join(mkdtempSync(join(tmpdir(), 'hbsafe-')), 'game'); clone(shared, box); const as = new Map(files.map(f => [f, hash(join(mine, f))]));
for (const f of files) { mkdirSync(dirname(join(box, f)), { recursive: true }); copyFileSync(join(mine, f), join(box, f)); }
let bad = await wrong(box);
if (bad.length) { // Is it him, or was it broken before?
  const plain = join(mkdtempSync(join(tmpdir(), 'hbsafe-')), 'game'); clone(shared, plain); const before = await wrong(plain), key = q => q.replace(/[\d.]+/g, '#'), old = new Set(before.map(key)), his = bad.filter(q => !old.has(key(q)));
  if (his.length || !before.length) stop(`NOT in: ${list} (${((Date.now() - t0) / 1000).toFixed(1)} s)\n  ${his.concat(his.length ? [] : bad).slice(0, 12).join('\n  ')}${before.length ? `\nAnd without your files the shared folder has this already:\n  ${before.slice(0, 6).join('\n  ')}` : ''}`);
  say(`Not yours, the shared folder has this already:\n  ${bad.slice(0, 6).join('\n  ')}`);
}
const late = [...moved(), ...files.filter(f => hash(join(mine, f)) !== as.get(f)).map(f => `${f}: you changed it while it was being tested`)]; if (late.length) stop(`NOT in.\n  ${late.join('\n  ')}`);
if (dry) { say(`Clean: ${list} (${((Date.now() - t0) / 1000).toFixed(1)} s). --dry, so nothing was put in`); process.exit(0); }
// First everything next to its place, then all names at once: nobody ever sees half a file or half a change.
const put = files.map(f => { const to = join(shared, f), next = join(dirname(to), `.${process.pid}-${f.split('/').at(-1)}`); mkdirSync(dirname(to), { recursive: true }); copyFileSync(join(box, f), next); return [next, to]; }); for (const [next, to] of put) renameSync(next, to);
if (existsSync(join(mine, '.base'))) for (const f of files) { mkdirSync(dirname(join(mine, '.base', f)), { recursive: true }); copyFileSync(join(box, f), join(mine, '.base', f)); }
say(`In: ${list} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); s.close(); process.exit(0);
