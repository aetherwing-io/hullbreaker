// What somebody marked while playing (N in playtest mode, see src/ui/mark.js), for whoever is going to fix it.
//   node tools/mark.mjs                        all marks, newest last
//   node tools/mark.mjs <mark>                 one of them: his words, where, when, what's under each ring, and the pictures
//     --live                                   lives through it again and says whether it's the same game: replay.jpg
//     --film                                   from 3 s before to 2 s after: film.mp4
//     --with <your copy of the game>           the same moment with your files next to it: before | after
//     --bd                                     makes a backlog entry of it, once
// <mark>: its folder, part of its name (18-31, or: last), or a file saved from the options on the site.
// He plays while everybody works, so each mark knows the program it was made with (playtests/versions), and that's what is
// lived through. Pictures and sound are today's. A life takes about a tenth of the time it took him.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { join, dirname, resolve, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), MARKS = process.env.HB_PLAYTESTS || resolve(root, '..', 'playtests'), av = process.argv.slice(2), opt = k => av.includes('--' + k), arg = k => (opt(k) ? av[av.indexOf('--' + k) + 1] : null), stop = s => { console.log(s); process.exit(1); };
const json = f => JSON.parse(readFileSync(f, 'utf8')), days = d => (existsSync(d) ? readdirSync(d).filter(n => /^\d{4}-/.test(n)).sort().flatMap(n => readdirSync(join(d, n)).sort().map(t => join(d, n, t))).filter(f => existsSync(join(f, 'mark.json'))) : []);

// A file from the options of the site becomes folders like the others.
function unpack(f) { return json(f).marks.map(({ picture, marked, life, before, after, ...m }) => { const to = join(MARKS, ...m.id.split('_')); mkdirSync(to, { recursive: true }); for (const [n, p] of [['picture', picture], ['marked', marked]]) writeFileSync(join(to, n + '.jpg'), Buffer.from(p.split(',')[1], 'base64')); writeFileSync(join(to, 'mark.json'), JSON.stringify(m, null, 1)); if (life) writeFileSync(join(to, 'life.json'), JSON.stringify({ life, before })); if (after) writeFileSync(join(to, 'after.json'), JSON.stringify(after)); return to; }); }
const line = f => { const m = json(join(f, 'mark.json')); return `${m.id}  ${m.level.toUpperCase().padEnd(7)} ${`${m.at.x},${m.at.y}`.padEnd(14)} ${String(m.seconds).padStart(6)} s  ${m.boss ? (m.boss.k + ' ' + (m.boss.phase ?? m.boss.stage ?? '')).padEnd(16) : ''}${m.rings.length} ring${m.rings.length === 1 ? '' : 's'}  ${m.note || '(no words)'}${existsSync(join(f, 'bd.txt')) ? '  ' + readFileSync(join(f, 'bd.txt'), 'utf8').trim() : ''}`; };
let which = av.find((a, i) => !a.startsWith('--') && av[i - 1] !== '--with'); if (which && existsSync(which) && /\.json$/.test(which)) { const l = unpack(which); console.log(`${l.length} marks from the file`); l.forEach(f => console.log(line(f))); process.exit(0); }
const all = days(MARKS); if (!which) { all.forEach(f => console.log(line(f))); console.log(`${all.length} marks in ${MARKS}`); process.exit(0); }
const dir = existsSync(join(which, 'mark.json')) ? resolve(which) : which === 'last' ? all.at(-1) : (l => (l.length === 1 ? l[0] : stop(l.length ? `Which one?\n${l.map(line).join('\n')}` : `no mark like ${which} in ${MARKS}`)))(all.filter(f => f.slice(MARKS.length + 1).replace('/', '_').includes(which)));
const m = json(join(dir, 'mark.json')), short = o => Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k} ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ');
const about = () => [`"${m.note || '(no words)'}"`, `${m.level.toUpperCase()} at ${m.at.x},${m.at.y}, ${m.seconds} s into this life, checkpoint ${m.checkpoint.i} at ${m.checkpoint.x.toFixed(1)},${m.checkpoint.y.toFixed(1)}${m.mode === 'play' ? '' : `, on screen: ${m.ui}`}${m.film ? `, ${m.film} s into the ending` : ''}`, `RIG: ${short(m.rig)}`, m.boss ? `Boss: ${short(Object.fromEntries(['k', 'name', 'phase', 'stage', 'st', 'hp', 'max', 't'].map(k => [k, m.boss[k]])))}` : '', m.foes.length ? `Enemies: ${m.foes.slice(0, 8).map(f => `${f.k} ${f.st || ''} at ${f.x},${f.y}`).join('; ')}` : '',
  ...m.rings.flatMap((r, i) => [`Ring ${i + 1}: ${r.under.place ? `at ${r.under.place.x},${r.under.place.y}` : 'nowhere on the plane'}${r.w ? `, a box of ${r.w.toFixed(0)}x${r.h.toFixed(0)}` : ''}`, ...Object.entries(r.under).filter(([k]) => k !== 'place').map(([k, v]) => `   ${k}: ${Array.isArray(v) ? v.map(q => short(q)).join('  |  ') : v}`)]),
  `Screen ${m.screen.w}x${m.screen.h} at ${m.screen.ratio}, drawn at ${Math.round(m.screen.drawn * 100)}%, played with ${m.screen.hands}; a frame takes ${m.frames.usual} ms, one in twenty ${m.frames.slow}, the worst ${m.frames.worst}`, `Version ${m.version?.id}${m.version?.commit ? ` (after ${m.version.commit})` : ''}, ${/Firefox/.test(m.browser) ? 'Firefox' : /Chrome/.test(m.browser) ? 'Chrome' : 'Safari'}`].filter(Boolean).join('\n');
console.log(`${dir}\n${about()}`);

// ---- Living through it again
// layers: folders that lie over each other, the first that has a file gives it.
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.m4a': 'audio/mp4', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2' };
const serve = layers => new Promise(ok => { const s = createServer((q, r) => { const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).slice(1) || 'index.html'; for (const l of layers) try { const b = readFileSync(join(l, p)); r.writeHead(200, { 'content-type': TYPE[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); return r.end(b); } catch { /* the next one */ } r.writeHead(404); r.end(); }).listen(0, '127.0.0.1', () => ok(s)); });
// A release is named after its content (pack.mjs), so git can tell which commit that was. Half a second for each it has to try.
function commit(id) {
  const git = (a, o = {}) => execFileSync('git', ['-C', process.env.HB_GIT || root, ...a], { maxBuffer: 1 << 30, stdio: ['pipe', 'pipe', 'pipe'], ...o }), SKIP = /(^|\/)\.|_preview\.|\.(md|map|psd|wav|py)$/i, order = ['src', 'art', 'sound', 'vendor', 'style.css'];
  for (const c of git(['log', '--format=%h', '-60', '--', 'src', 'art', 'sound']).toString().trim().split('\n')) {
    const tree = new Map(git(['ls-tree', '-r', c, '--', ...order, 'index.html', 'tools/pack.mjs', 'tools/site.mjs']).toString().trim().split('\n').map(l => [l.split('\t')[1], l.split(' ')[2].split('\t')[0]])), key = f => f.split('/'), less = (a, b) => { const A = key(a), B = key(b); for (let i = 0; i < A.length && i < B.length; i++) if (A[i] !== B[i]) return A[i] < B[i] ? -1 : 1; return A.length - B.length; };
    const tool = tree.has('tools/pack.mjs') ? 'tools/pack.mjs' : 'tools/site.mjs', all = [...order.flatMap(p => [...tree.keys()].filter(f => (f === p || f.startsWith(p + '/')) && !SKIP.test(f)).sort(less)), 'index.html', tool]; if (!all.every(f => tree.has(f))) continue;
    const out = git(['cat-file', '--batch'], { input: all.map(f => tree.get(f)).join('\n') + '\n' }), h = createHash('sha256'); let at = 0; for (const f of all) { const e = out.indexOf(10, at), n = +out.subarray(at, e).toString().split(' ')[2]; h.update(f).update(out.subarray(e + 1, e + 1 + n)); at = e + 2 + n; } if (h.digest('hex').slice(0, 10) === id) return c;
  } return null;
}
// Our own marks keep their files; for those from the site we get them from git.
function program() { const v = m.version || {}, d = join(MARKS, 'versions', String(v.id)); if (existsSync(join(d, 'src'))) return [d, root]; const c = v.kept || !/^[0-9a-f]{10}$/.test(v.id) ? null : commit(v.id); if (c) { console.log(`release ${v.id} is commit ${c}`); mkdirSync(d, { recursive: true }); execFileSync('sh', ['-c', 'git -C "$1" archive "$2" src index.html style.css | tar -x -C "$3"', 'sh', process.env.HB_GIT || root, c, d], { stdio: 'pipe' }); return [d, root]; } console.log(`(version ${v.id} isn't kept here: trying it with today's program)`); return [root]; }
async function relive(layers, name, film) {
  const { chromium, webkit } = await import('./browser.mjs'), safari = !/Chrome|Firefox/.test(m.browser), srv = await serve(layers), b = safari ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--hide-scrollbars'] }), said = new Set();
  try {
    const p = await b.newPage({ viewport: { width: m.screen.w, height: m.screen.h }, deviceScaleFactor: m.screen.ratio }); p.on('pageerror', e => said.add(e.message.slice(0, 160))); p.on('console', q => { if (q.type() === 'error') said.add(q.text().slice(0, 160)); }); p.setDefaultTimeout(120000);
    await p.goto(`http://127.0.0.1:${srv.address().port}/?manual&level=${m.level}`, { waitUntil: 'commit' }); await p.waitForFunction(() => document.documentElement?.dataset.ready === '1');
    const { life, before } = json(join(dir, 'life.json')), first = before?.level === life.level ? before : null, after = existsSync(join(dir, 'after.json')) ? json(join(dir, 'after.json')) : [];
    const r = await p.evaluate(async ([L, B, m, seconds]) => {
      const { dice } = await import(new URL('src/ui/mark.js', document.baseURI)), view = HB.view, frame = view.frame; let draw = false; view.pace = () => {}; view.frame = function (r, dt, mode) { return frame.call(this, r, dt, mode, !draw); };
      HB.input.scheme = m.screen.hands; view.calm = view.cam.still = m.screen.calm; const begin = l => { HB.start(l.level, undefined, { ...l.keep, sure: true }); }, roll = l => { HB.run.god = l.god; view.t = l.t; Math.random = dice(l.seed); }; begin(B || L); await view.mats.opened(true); view.quality = m.screen.drawn; view.post.part(m.screen.drawn); roll(B || L);
      // A short life comes with the one before: he fell, and the picture is still on its way back from there. It ends by itself, as it did.
      const N = B ? B.F.length : 0; let whole = HB.run; const cross = () => { for (let j = 0; j < 3 && whole.over && HB.run === whole; j++) { HB.told(() => ({ i: {}, n: 0, m: 0 })); HB.tick(.001); } if (HB.run === whole) begin(L); roll(L); };
      let k = 0, last = null, astray = null, ran = performance.now(); const C = new Map([...(B ? B.C : []), ...[...L.C, m.end].map(c => [c[0] + N, ...c.slice(1)])].map(c => [c[0], c])), F = [...(B ? B.F : []), ...L.F]; let back = 0, from = F.length; while (from > 0 && back < seconds) back += F[--from][0];
      window.PLAY = (upTo, shown) => { let t = 0; for (; k < upTo; k++) { if (N && k === N) cross(); const q = F[k]; if (q[2]) last = q[2]; const i = structuredClone(last); HB.told(() => ({ i, n: q[1], m: q[3] ?? q[1] })); draw = shown && k === upTo - 1; HB.tick(q[0]); t += q[0]; const c = C.get(k + 1); if (c && !astray) { const r = HB.run, now = [k + 1, r.frame, r.p.x, r.p.y, r.p.hp, r.rng.s, r.foes.length], at = c.findIndex((v, n) => v !== now[n]); if (at >= 0) astray = { frame: k + 1, seconds: r.time, what: ['', 'steps', 'x', 'y', 'armor', 'dice', 'enemies'][at], was: c[at], is: now[at] }; } } return t; };
      window.LIVED = { F, at: () => k, end: F.length, from, astray: () => astray }; for (let to = 0; to < from;) { to = Math.min(from, to + 600); PLAY(to); await new Promise(q => setTimeout(q)); } return { from, frames: F.length, took: (performance.now() - ran) / 1000 };
    }, [life, first, m, film ? 3 : .25]);
    console.log(`${name}: ${r.frames} frames, ${r.took.toFixed(1)} s to get there`); const shoot = async () => p.screenshot({ type: 'jpeg', quality: 90 });
    const sheet = []; if (film) { let t = 0, next = 0; const upTo = async (n, take) => { while (await p.evaluate(() => LIVED.at()) < n) { t += await p.evaluate(() => PLAY(LIVED.at() + 1, true)); while (t >= next - 1e-4) { sheet.push(take()); await sheet.at(-1); next += 1 / 30; } } }; await upTo(r.frames, shoot); film.push(...await Promise.all(sheet)); }
    else await p.evaluate(() => PLAY(LIVED.end, true));
    // The same way the mark took its picture: the last frame once more, straight off the glass. And how far is it from his?
    const end = await p.evaluate(async was => { const v = HB.view; if (!v.ending || !v.ending.frame(HB.run, 0)) v.post.render(v.scene, v.cam.c); const c = document.createElement('canvas'), g = v.r.domElement; c.width = g.width; c.height = g.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(g, 0, 0); const url = c.toDataURL('image/jpeg', .93);
      const load = async u => { const i = new Image(); i.src = u; await i.decode(); return i; }, w = 860, h = Math.round(w * c.height / c.width), px = i => { const q = document.createElement('canvas'); q.width = w; q.height = h; const z = q.getContext('2d', { willReadFrequently: true }); z.drawImage(i, 0, 0, w, h); return z.getImageData(0, 0, w, h).data; }, a = px(await load(url)), z = await load(was), b = px(z); let sum = 0, far = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); sum += d; if (d > 24) far++; }
      return { url, size: [c.width, c.height], was: [z.naturalWidth, z.naturalHeight], mean: sum / (a.length / 4), far: far / (a.length / 4), astray: LIVED.astray(), at: [HB.run.p.x, HB.run.p.y] }; }, 'data:image/jpeg;base64,' + readFileSync(join(dir, 'picture.jpg')).toString('base64'));
    const shot = await shoot(); writeFileSync(join(dir, name + '.jpg'), Buffer.from(end.url.split(',')[1], 'base64')); writeFileSync(join(dir, name + '.screen.jpg'), shot);
    if (film && after.length) { await p.evaluate(a => { LIVED.F.push(...a); }, after); let t = 0, next = 1 / 30; const n = r.frames + after.length; while (await p.evaluate(() => LIVED.at()) < n) { t += await p.evaluate(() => PLAY(LIVED.at() + 1, true)); while (t >= next) { film.push(await shoot()); next += 1 / 30; } } }
    console.log(end.astray ? `   ANOTHER GAME from ${end.astray.seconds.toFixed(1)} s on: ${end.astray.what} was ${end.astray.was}, is ${end.astray.is}` : `   the same game to the last step; RIG at ${end.at.map(v => v.toFixed(2))}`); console.log(`   the picture: ${end.size.join('x')}${end.size.join() === end.was.join() ? '' : ` instead of ${end.was.join('x')}`}, ${(end.far * 100).toFixed(2)}% of it clearly different, on average ${end.mean.toFixed(1)} of 255`);
    for (const s of said) console.log('   the page said: ' + s); return !end.astray;
  } finally { await Promise.race([b.close(), new Promise(q => setTimeout(q, 4000))]); srv.closeAllConnections(); srv.close(); }
}
const movie = (reels, out) => new Promise((ok, no) => { // one reel, or two side by side
  const n = Math.max(...reels.map(r => r.length)), w = Math.min(1720, m.screen.w) & ~1, c = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...reels.flatMap((_, i) => ['-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '30', '-i', `pipe:${3 + i}`]), '-filter_complex', reels.length > 1 ? `[0]scale=${w >> 1 & ~1}:-2[a];[1]scale=${w >> 1 & ~1}:-2[b];[a][b]hstack` : `scale=${w}:-2`, '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['ignore', 'inherit', 'inherit', ...reels.map(() => 'pipe')] });
  reels.forEach((r, i) => { const s = c.stdio[3 + i]; s.on('error', () => {}); (async () => { for (let k = 0; k < n; k++) if (!s.write(r[k] || r.at(-1))) await new Promise(q => s.once('drain', q)); s.end(); })(); }); c.on('close', code => (code ? no(new Error('ffmpeg: ' + code)) : ok(out))); });
if (opt('live') || opt('film') || opt('with')) {
  if (!existsSync(join(dir, 'life.json'))) stop('Nobody was playing there: only the pictures.');
  const mine = arg('with'), a = opt('film') ? [] : null, b = opt('film') ? [] : null, same = await relive(program(), 'replay', a); if (mine) await relive([resolve(mine), root], 'after', b);
  if (mine) { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(dir, 'replay.screen.jpg'), '-i', join(dir, 'after.screen.jpg'), '-filter_complex', 'hstack', '-q:v', '3', join(dir, 'before-after.jpg')]); console.log(join(dir, 'before-after.jpg')); }
  if (a) console.log(await movie(mine ? [a, b] : [a], join(dir, mine ? 'before-after.mp4' : 'film.mp4'))); if (!same) process.exitCode = 1;
}
if (opt('bd')) {
  const f = join(dir, 'bd.txt'); if (existsSync(f)) stop('It has one already: ' + readFileSync(f, 'utf8').trim());
  const out = execFileSync('bd', ['--no-daemon', 'create', `${m.level.toUpperCase()}: ${m.note || 'marked while playing'}`.slice(0, 120), '-t', 'bug', '-p', '1', '-l', 'playtest', '-d', `${about()}\n\nPictures: ${join(dir, 'marked.jpg')}\nLive through it: node tools/mark.mjs ${m.id} --film`], { cwd: join(root, '..'), encoding: 'utf8' }), id = /\b(hb-\w+)/.exec(out)?.[1]; if (!id) stop('bd said: ' + out); writeFileSync(f, id + '\n'); console.log('backlog: ' + id);
}
