// The packed game in a real browser, played by the bot about ten times as fast as by hand.
// Nothing is left out but pictures: the page's own loop runs, 1/60 s a turn, with every step of
// the sim, every frame of the views, the words and the sound. It just doesn't wait for the screen
// between two turns, and draws only one in `every`. Used by tools/ready.mjs.
import { createServer } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from './browser.mjs';
import { FINALE, KEY } from '../src/core/finale.js';
export { FINALE, KEY };
const here = dirname(fileURLToPath(import.meta.url));

// Serves a packed site with the headers GitHub Pages sends, and keeps the books: what was asked for, and what wasn't there.
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.m4a': 'audio/mp4', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2' };
// dir: a folder, or what pack() made, straight from memory.
export async function serve(dir) {
  const asked = new Set(), missing = new Set(), srv = createServer((q, r) => {
    if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405); return r.end(); }   // as GitHub Pages does
    const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); let f = dir instanceof Map ? p : join(dir, p);
    try {
      if (dir instanceof Map) { f = f.slice(1) || 'index.html'; const b = dir.get(f); if (!b) throw 0; asked.add(p); r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream', 'content-length': b.length, 'cache-control': 'max-age=600', 'access-control-allow-origin': '*' }); r.end(b); return; }
      if (statSync(f).isDirectory()) f = join(f, 'index.html'); const n = statSync(f).size; asked.add(p); r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream', 'content-length': n, 'cache-control': 'max-age=600', 'access-control-allow-origin': '*' }); createReadStream(f).pipe(r); }
    catch { missing.add(p); r.writeHead(404); r.end('not found'); }
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); return { url: `http://127.0.0.1:${srv.address().port}/`, asked, missing, files: dir, type: f => T[extname(f)] || 'application/octet-stream', close: () => { srv.close(); srv.closeAllConnections?.(); } };
}

// Nothing here may wait for ever: a page that hangs, a browser that doesn't answer or won't close.
export const within = (sec, what, f) => { let t; return Promise.race([f, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error(`${what}: no answer for ${sec} s, not tested`), { mute: true })), sec * 1000); })]).finally(() => clearTimeout(t)); };
export const launch = engine => {
  const B = engine === 'webkit' ? webkit : chromium; if (!B) throw new Error('no browser here');
  return engine === 'webkit' ? B.launch() : B.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
};

// A visitor of his own: empty cache, own storage. Whatever the page complains about lands in `bad`,
// warnings too: a missing painting or a reset camera is only a warning, but no release.
export async function visit(browser, url, { save, w = 960, h = 540, query = '', before, ...ctx } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, ...ctx }), p = await c.newPage(), bad = p.bad = new Set();
  p.on('pageerror', e => bad.add('error: ' + e.message.slice(0, 220))); p.on('crash', () => bad.add('the page crashed'));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/^Failed to load resource/.test(m.text())) bad.add(m.text().slice(0, 220)); });   // which file failed, the answer below says better
  p.on('response', r => { if (r.status() >= 400 && r.status() !== 405) bad.add(r.status() + ' ' + r.url().split('/').slice(-3).join('/')); });
  await p.addInitScript(([key, save]) => { if (top === self && save && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save)); }, [KEY, save]);
  if (before) await before(p); await p.addInitScript(DRIVER); p.t0 = Date.now(); await p.goto(url + query, { waitUntil: 'commit' });
  const up = await p.waitForFunction(() => document.documentElement?.dataset.ready === '1', null, { timeout: 60000 }).then(() => true, () => false);
  if (!up) { bad.add('never became ready'); throw new Error([...bad].join(' | ')); }
  p.load = (Date.now() - p.t0) / 1000; return p;
}

const BOT = readFileSync(join(here, 'bot.mjs'), 'utf8').replaceAll("'../src/", "'hb/src/");
// From here on the page's clock is ours.
export const speed = (p, o = {}) => p.evaluate(([src, o]) => FAST.on(src, o), [BOT, { every: 20, seed: 5, human: 'average', ...o }]);
// Plays until something is reached: 'won' the level is his, 'done' the results, 'title' the title, 'play' a level that runs,
// 'point' another checkpoint, 'time' so many seconds. Says why if it doesn't get there.
export async function until(p, what, { game = 900, wall = 300 } = {}) {
  let r, on = false; do { r = await within(60, p.last || 'the page', p.evaluate(a => FAST.until(...a), [what, game, wall, on])); on = true; p.last = `${r.level}, last seen at ${r.at}`; } while (r.more);   // it reports every few seconds, or it hangs
  if (r.why === 'busy') throw Object.assign(new Error(`${r.level} cut off after ${wall} s at ${r.at}: machine too busy, or the page hangs`), { cut: true });
  if (r.why) throw new Error(`${r.level}: ${what === 'done' || what === 'won' ? `not finished after ${Math.round(r.time)} s of play` : `no '${what}'`}, stuck at ${r.at}, deaths ${r.deaths}`);
  return r;
}
export const press = async (p, key = 'Enter') => { await p.keyboard.press(key); };

// Runs in the page, before the game does.
function DRIVER() {
  if (top !== self) return;
  const raf = requestAnimationFrame.bind(window), rest = ms => new Promise(ok => setTimeout(ok, ms)), pipe = new MessageChannel(), breathe = () => new Promise(ok => { pipe.port1.onmessage = ok; pipe.port2.postMessage(0); });
  let line = [], fast = false, now = 0, n = 0, bot = null, of = null, twin = null, deaths = 0, job = null, born = null; const pic = { black: 0, still: 0, worst: 0, stuck: 0, last: 0, px: null };
  window.requestAnimationFrame = f => (fast ? line.push(f) : raf(f));
  let ev = ''; addEventListener('blur', () => { window.BLURS = (window.BLURS || 0) + 1; });   // it pauses the game then, as it should
  const place = () => { const r = window.HB?.run; return r ? ` [${r.level.id} ${r.p.x.toFixed(0)},${r.p.y.toFixed(0)} after ${r.time.toFixed(1)} s${ev && `, at '${ev}'`}]` : ''; };
  // In the pack every module is a blob. Their names, for whoever reads a stack.
  let names = null; const named = s => { names ||= Object.entries(JSON.parse(document.querySelector('script[type=importmap]')?.textContent || '{}').imports || {}).map(([n, u]) => [u, n.replace(/^hb\//, '')]); for (const [u, n] of names) s = s.replaceAll(u, n); return s; };
  for (const k of ['error', 'warn']) { const say = console[k].bind(console); console[k] = (...a) => say(...a, place()); }   // whoever complains says where
  const turn = () => { const l = line; line = []; now += 1000 / 60; for (const f of l) try { f(now); } catch (e) { throw new Error(named(e.stack || e.message).split('\n').slice(0, 2).join(' ').replace(/\s+/g, ' ').slice(0, 260) + place()); } };
  const game = () => HB.ui.game, where = () => { const r = HB.run; return { level: r.level.id, at: `${r.p.x.toFixed(0)},${r.p.y.toFixed(0)}`, deaths, mode: game().mode }; };
  // Black for seconds on end, or the same picture again and again while the game runs: nobody would call that a release.
  // The raw picture, before the glow and the lens: is there a value in it that's no number, or without end? One of those comes out as a black
  // body in a huge white glow (hb-9bu: every hit on an eye, for days, and nobody's test looked). How many, and where on the screen.
  const raw = () => {
    const v = HB.view, t = v.post.main, w = t.width, h = t.height; if (pic.raw?.length !== w * h * 4) pic.raw = new Uint16Array(w * h * 4); v.r.readRenderTargetPixels(t, 0, 0, w, h, pic.raw); const q = pic.raw, no = i => (q[i] & 0x7c00) === 0x7c00; let n = 0, x = 0, y = 0;
    for (let i = 0; i < q.length; i += 4) if (no(i) || no(i + 1) || no(i + 2)) { n++; x += (i / 4) % w; y += Math.floor(i / 4 / w); } return n ? { n, x: Math.round(x / n / w * 100), y: Math.round(100 - y / n / h * 100) } : null;
  };
  const bare = r => { const b = raw(); if (b) window.FAST.lost ||= `${b.n} pixels without a value at ${b.x}% ${b.y}% of the screen, they come out black in a white glow${place()}, beside him: ${r.foes.filter(f => !f.dead).sort((a, c) => Math.hypot(a.x - r.p.x, a.y - r.p.y) - Math.hypot(c.x - r.p.x, c.y - r.p.y)).slice(0, 3).map(f => f.k + (f.flash > 0 ? ' (just hit)' : '')).join(', ') || 'nobody'}`; };
  const look = (r, sec) => {
    bare(r);
    const v = HB.view, gl = v.r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; pic.px ||= new Uint8Array(w * h * 4); v.r.setRenderTarget(null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pic.px);
    let top = 0, sum = 0; for (let i = 0; i < pic.px.length; i += 388) { const q = pic.px[i] + pic.px[i + 1] + pic.px[i + 2]; if (q > top) top = q; sum = (sum * 31 + q) | 0; }
    pic.black = top < 40 ? pic.black + sec : 0; pic.still = sum === pic.last && top >= 40 ? pic.still + sec : 0; pic.last = sum; pic.worst = Math.max(pic.worst, pic.black); pic.stuck = Math.max(pic.stuck, pic.still);
  };
  window.FAST = {
    turn, where, pic, named, raw,
    async on(src, o) {
      globalThis.process ||= { argv: [] }; const M = await import(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); delete globalThis.process;
      const [{ LEVELS }, { warm }] = await Promise.all([import('hb/src/levels/index.js'), import('hb/src/sim/brain.js')]), Player = o.human ? M.Human : M.Bot, Run = HB.run.constructor, step = Run.prototype.step, view = HB.view, frame = view.frame;
      // Which event was it? A slam without a `v`, and the camera has no place any more: the name says who sent it. And a number that is none is caught where it's sent.
      const hear = view.on, emit = Run.prototype.emit; view.on = function (e, r) { ev = e.type; try { return hear.call(this, e, r); } finally { ev = ''; } };
      Run.prototype.emit = function (type, d) { if (this === HB.run && d) for (const k in d) if (d[k] !== d[k]) window.FAST.lost ||= `'${type}' is sent with a ${k} that is no number${place()} ${named(new Error().stack).split('\n').filter(l => /src\/sim|src\/levels/.test(l)).slice(-2).join(' ').replace(/\s+/g, ' ').slice(0, 160)}`; return emit.call(this, type, d); };
      // Beside every run goes a twin nobody sees or hears, with the same dice and the same inputs. If the two part ways,
      // something that draws, writes or sounds has its fingers in the sim.
      born = (id, flags) => new Run(LEVELS[id](), { flags: structuredClone(flags) }).flags;
      let k = 0; const pair = r => { /* arrival: he makes an entrance, but only without a `from` */ twin = new Run(LEVELS[r.level.id](), { from: r.arrival ? undefined : { ...r.checkpoint }, cells: r.cells, heat: r.heat, score: r.score, lessons: r.lessons, knowsLock: r.knowsLock, made: [...r.made], flags: structuredClone(r.flags) }); twin.rng.s = r.rng.s; twin.god = r.god; warm(twin); };
      const differ = (a, b) => a.p.x !== b.p.x || a.p.y !== b.p.y || a.rng.s !== b.rng.s || a.foes.length !== b.foes.length || a.p.hp !== b.p.hp || a.score !== b.score;
      Run.prototype.step = function (i) {
        if (this !== HB.run || game().mode !== 'play' || this.stop > 0 || this.ending) return step.call(this, i);
        if (of !== this) { if (of?.over && of.level.id === this.level.id) deaths++; of = this; bot = new Player(this, { seed: o.seed, human: o.human, skill: .85 }); twin = null; if (!this.time) pair(this); }
        const a = { x: 0, y: 0, ...bot.think(this) };
        if (this.frame % 30 === 0) for (const f of [this.p, ...this.foes, ...this.bolts]) if (!Number.isFinite(f.x) || !Number.isFinite(f.y)) window.FAST.lost ||= `${f === this.p ? 'RIG' : f.k} has no place any more${place()}`;   // it's drawn nowhere, and spoils whatever asks how far away it is
        if (!twin) return step.call(this, a);
        const b = structuredClone(a), out = step.call(this, a); while (twin.stop > 0) step.call(twin, {}); step.call(twin, b); twin.events.length = 0;
        if (++k % 30 === 0 && differ(this, twin)) { window.FAST.split ||= `${this.level.id} after ${this.time.toFixed(1)} s`; twin = null; } return out;
      };
      // A hit lights up for a tenth of a second, and we draw three times a second: so the first three on every kind, in every level, are drawn and looked at.
      const lit = {}; view.frame = function (r, dt, m) { const hit = m === 'play' && r.foes.find(f => f.flash > .03 && !f.dead && (lit[r.level.id + (r.boss?.k || '') + f.k] || 0) < 3), draw = n++ % o.every === 0 || !!hit, out = frame.call(this, r, dt, m, !draw); if (hit) { lit[r.level.id + (r.boss?.k || '') + hit.k] = (lit[r.level.id + (r.boss?.k || '') + hit.k] || 0) + 1; bare(r); } if (n % (o.every * 3) === 1 && m === 'play') look(r, o.every * 3 / 60); return out; };
      // The results wait for the titan to finish its line, and what it says is up to chance and to how fast a recording unpacks. Ask, but don't wait: every run has to be the same run.
      const talk = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(HB.ui), 'talking'); if (talk) Object.defineProperty(HB.ui, 'talking', { get() { talk.get.call(this); return false; } });
      await new Promise(raf); fast = true; now = performance.now(); await new Promise(raf); await new Promise(raf); if (!line.length) throw new Error('the page has no loop');
    },
    async until(what, game_, wall, on) {
      if (!on) { job = { t0: performance.now(), run0: HB.run, i0: HB.run?.checkpoint.i, t: 0 }; deaths = 0; } const { t0, run0, i0 } = job, since = performance.now(), g = game(); let t = job.t;
      const there = () => what === 'time' ? t >= game_ : what === 'won' ? HB.run.won || g.mode === 'done' : what === 'point' ? HB.run.checkpoint.i > i0 : what === 'play' ? g.mode === 'play' && HB.run !== run0 : g.mode === what;
      for (;;) {
        if (there()) { const y = HB.ui.tally; return { ...where(), time: t, wall: (performance.now() - t0) / 1000, tally: y && { time: +y.time.toFixed(2), hits: y.hits, kills: y.kills, deaths: y.deaths, score: y.score }, rng: HB.run.rng.s, cells: HB.run.cells.join(''), sound: HB.sound.ctx?.state }; }
        if (performance.now() - since > 5000 && !there()) { job.t = t; if (performance.now() - t0 < wall * 1000) return { ...where(), more: true }; }
        if (performance.now() - t0 > wall * 1000) return { ...where(), why: 'busy' }; if (what !== 'time' && t > game_) return { ...where(), time: t, why: 'stuck' };
        if (g.mode === 'play' && HB.view.mats.opening) { turn(); await rest(16); continue; }   // behind its card, waiting for its pictures
        const a = performance.now(); do { turn(); t += 1 / 60; } while (performance.now() - a < 24 && !there() && !(g.mode === 'play' && HB.view.mats.opening)); await breathe();
      }
    },
    // From a menu into a level. From the results no turn more than it takes: the sim behind them goes on, and the next level would get another seed.
    async leave() { const was = HB.run, title = game().mode === 'title'; turn(); turn(); for (let k = 0; k < 400 && HB.run === was; k++) { await rest(20); if (title) turn(); } return HB.run !== was; },
    // Whoever has been hitting a key for an hour goes on hitting it, ten times a second. Did that start something he never asked for?
    async hammer(ms = 1500, code = 'Space') {
      const run = HB.run, was = HB.ui.state, a = performance.now(); let last = a, slow = 0;
      while (performance.now() - a < ms) { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code, key: code === 'Space' ? ' ' : code, bubbles: true, cancelable: true })); turn(); slow = Math.max(slow, performance.now() - last); last = performance.now(); if (HB.run !== run || HB.ui.state !== was) return { after: (performance.now() - a) / 1000, slow, was, is: HB.ui.state }; await rest(90); }
      return { slow }; },
    // Something nobody else has: a lone R could just as well be what's left when everything got lost.
    mark() { const r = HB.run; twin = null; r.cells = ['S', 'A']; r.regun(); r.score += 1234; r.flags.marked = r.level.id; },
    // next: what a level that starts now makes of the titan's memory. Some of it is only for the place where it happened.
    state(next) { const r = HB.run; return { kept: next && JSON.stringify(born(next, r.flags)), level: r.level.id, cells: r.cells.join(''), score: r.score, flags: JSON.stringify(r.flags), heat: +r.heat.toFixed(6), point: r.checkpoint.i, x: +r.checkpoint.x.toFixed(2), y: +r.checkpoint.y.toFixed(2), hp: r.p.hp }; },
  };
}
