// Hands for somebody who plays the game for the first time and can only look at still pictures: an agent. The real page in
// its own Chrome, and time only passes while their steps run, so nobody has to be quick. docs/newcomers.md says how to send one.
//   node tools/player.mjs [<their folder>] ["level=rash&at=30,9"]     run it in the background, from a copy of your own; without a level: the title
// Without a folder it takes the next free one, players/1, 2, 3 beside the copy, and says which. A folder somebody has played in is refused:
// two players once shared one, and their steps went into each other's game. The ports are free ones, picked by the system.
// It serves the game itself, waits until it's up, pauses it, takes pics/start.jpg and writes step.sh into their folder:
//   <their folder>/step.sh '[{"down":"d"},{"film":"a01","n":6,"every":150,"cols":3},{"up":"d"}]'
// Steps: down, up (a key, or several), tap + hold, mouse [x,y], mdown, mup, click [x,y], run (ms), shot (name), film + n, every, cols, quit.
// guns.txt keeps, without a word to them, what becomes of their gun: which half they give up for which ring, and whether they
// asked for it, what a blow or a thief takes, and what they throw. That's how we find out which guns people want.
// log.txt keeps every step with the time played. It ends with {"quit":true}, or by itself after an hour without a step.
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from './browser.mjs';
import { own } from './own.mjs';
const args = process.argv.slice(2), folder = args[0] && !args[0].includes('=') ? args.shift() : '', query = args[0] || '', no = why => { console.log(why); process.exit(1); };
process.title = 'player';   // whoever looks for their game in the list of processes shouldn't read the level's name there
// mkdir fails if somebody has it, so two who start in the same moment never get the same number.
function free() {
  const beside = join(dirname(fileURLToPath(import.meta.url)), '../..'); if (existsSync(join(beside, '.git'))) no('This is the shared folder, it changes while they play. Run it from a copy: node tools/safe.mjs --copy <folder>');
  mkdirSync(join(beside, 'players'), { recursive: true }); for (let n = 1; ; n++) try { const d = join(beside, 'players', '' + n); mkdirSync(d); return d; } catch (e) { if (e.code !== 'EEXIST') throw e; }
}
const D = folder ? resolve(folder) : free(), STEP = join(D, 'step.sh'), KEY = randomBytes(6).toString('hex'), IDLE = 3600e3, W = 1280, H = 720; mkdirSync(join(D, 'pics'), { recursive: true });
try { writeFileSync(STEP, '#!/bin/sh\necho "the game is not up yet"\n', { flag: 'wx', mode: 0o755 }); } catch (e) { if (e.code !== 'EEXIST') throw e; no(`Somebody has played in ${D}, or still does. Take another folder, or none: then it finds a free one by itself.`); }
const { port, srv } = await own(), ctx = await chromium.launchPersistentContext(join(D, 'profile-' + Date.now()), { channel: 'chrome', headless: true, viewport: { width: W, height: H }, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let paused = false, played = 0, errs = [], idle;
const end = async () => { setTimeout(() => process.exit(0), 4000); srv.kill(); try { await ctx.close(); } finally { process.exit(0); } }, awake = () => { clearTimeout(idle); idle = setTimeout(end, IDLE); };
const page = await ctx.newPage(), wait = ms => new Promise(q => setTimeout(q, ms)), list = k => [].concat(k);
page.on('pageerror', e => errs.push('ERROR ' + e.message)); page.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text().slice(0, 300)));
const tick = async ms => { if (paused) await page.clock.runFor(ms); else await wait(ms); played += ms; };
const shot = f => page.screenshot({ path: join(D, 'pics', f + '.jpg'), type: 'jpeg', quality: 82 }), button = b => ({ button: b === true ? 'left' : b });
const KNOWN = ['down', 'up', 'tap', 'hold', 'mouse', 'mdown', 'mup', 'click', 'run', 'shot', 'film', 'n', 'every', 'cols', 'quit'];
async function step(s) {
  const odd = Object.keys(s).filter(k => !KNOWN.includes(k)); if (odd.length) throw new Error(`no such step: ${odd.join(', ')}. There are: ${KNOWN.join(' ')}`);
  if (s.down) for (const k of list(s.down)) await page.keyboard.down(k);
  if (s.up) for (const k of list(s.up)) await page.keyboard.up(k);
  if (s.tap) { await page.keyboard.down(s.tap); await tick(s.hold ?? 70); await page.keyboard.up(s.tap); await tick(30); }
  if (s.mouse) await page.mouse.move(...s.mouse);
  if (s.mdown) await page.mouse.down(button(s.mdown));
  if (s.mup) await page.mouse.up(button(s.mup));
  if (s.click) { await page.mouse.move(...s.click); await tick(40); await page.mouse.down(); await tick(60); await page.mouse.up(); await tick(40); }
  if (s.run) await tick(s.run);
  if (s.shot) await shot(s.shot);
  if (s.film) { const n = s.n || 4, c = s.cols || 2, all = []; for (let i = 1; i <= n; i++) { await tick(s.every || 500); await shot(`${s.film}-${i}`); all.push(join(D, 'pics', `${s.film}-${i}.jpg`)); }
    execFileSync('magick', ['montage', ...all, '-tile', c + 'x', '-geometry', c > 2 ? '520x293+3+3' : '800x450+4+4', '-background', 'black', join(D, 'pics', s.film + '.jpg')]); }
}
await page.clock.install(); await page.goto(`http://127.0.0.1:${port}/?${query}`);
await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 30000 }).catch(() => {});
// A level begins in the dark. Stop it in its first moment, however long this machine took to load, then give it the time to light up.
if (/level=/.test(query)) await page.waitForFunction(() => HB.ui.state === 'play' && HB.run.time > 0, null, { timeout: 60000 }).catch(() => errs.push('the level did not start within a minute')); else await wait(4000);
await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 50)); paused = true; if (/level=/.test(query)) await tick(1500); await shot('start');
// The game plays the same with it: it only reads what the simulation says anyway.
await page.evaluate(async () => {
  const { Run } = await import('/src/sim/run.js'), { gunSpec } = await import('/src/sim/guns/index.js'), say = Run.prototype.emit, name = k => (k ? gunSpec(k).name.toUpperCase() : 'nothing'), L = window.gunLog = [];
  const how = { cell: e => e.heal ? '' : `took ${e.el}${e.out ? ` and gave up ${e.out}` : ' into a free slot'}${e.asked ? ', by the key' : e.out ? ', without the key' : ''}`, hurt: e => `hurt (${e.why})`, purge: () => 'threw a half', ywingLatch: () => 'thief: clings to him', ywingSteal: e => `thief: took ${e.el || 'a half'}`, ywingBack: () => 'thief: he has it back', ywingGone: () => 'thief: got away with it' };
  Run.prototype.emit = function (type, e) { const run = this, w = how[type]?.(e || {}); if (w && run === window.HB.run) { const was = run.gunWas ?? run.gun.key; queueMicrotask(() => { L.push(`${run.level.id} ${run.p.x.toFixed(0)},${run.p.y.toFixed(0)}  ${w}: ${name(was)}${run.gun.key !== was ? ` -> ${name(run.gun.key)}` : ''}`); }); } return say.call(this, type, e); };
  const step = Run.prototype.step; Run.prototype.step = function (i) { if (this === window.HB.run) this.gunWas = this.gun.key; return step.call(this, i); };
}).catch(e => errs.push('guns.txt: ' + e.message));
// What they read says nothing about where they are: no address, no file names. The log has it all.
const plain = s => s.replace(/https?:\/\/\S+/g, '(the game)').replace(/[\w./-]+\.js\b(:\d+)*/g, '(a file)');
const S = http.createServer(async (q, r) => {
  if (q.url !== '/' + KEY) { r.end('this step.sh belongs to a game that is over\n'); return; }
  let b = ''; for await (const c of q) b += c; awake(); const out = [];
  try { for (const s of JSON.parse(b)) { if (s.quit) { r.end('bye\n'); return end(); } await step(s); } } catch (e) { out.push('FAILED ' + e.message); }
  const did = await page.evaluate(() => window.gunLog?.splice(0) || []).catch(() => []); if (did.length) appendFileSync(join(D, 'guns.txt'), did.map(l => `${(played / 1000).toFixed(1)} ${l}\n`).join(''));
  out.push(...errs.splice(0)); appendFileSync(join(D, 'log.txt'), `${(played / 1000).toFixed(1)} ${b}\n${out.map(l => '  ' + l + '\n').join('')}`); r.end([...out.map(plain), `[${(played / 1000).toFixed(1)} s played]`].join('\n') + '\n');
}).listen(0, '127.0.0.1', () => {
  writeFileSync(STEP, `#!/bin/sh\n# usage: step.sh '<json list of steps>'\ncurl -s --max-time 170 -X POST --data-binary "$1" http://127.0.0.1:${S.address().port}/${KEY} || echo "no answer: the game is closed, or that was too much for one call"\n`); chmodSync(STEP, 0o755);
  console.log(`up: ${STEP}\npicture: ${join(D, 'pics/start.jpg')}`); awake();
});
