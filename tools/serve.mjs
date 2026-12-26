import { createServer } from 'node:http';
import { readFile, stat, mkdir, writeFile, cp, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), port = +(process.argv[2] ?? 8820);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.m4a': 'audio/mp4', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
// Marks while playtesting (src/ui/mark.js) go into <next to this folder>/playtests/<day>/<time>, and with them the program as it
// was when he started playing: tomorrow it's another one. Only from a page of our own, whatever else is open in his browser.
const MARKS = process.env.HB_PLAYTESTS || join(root, '..', 'playtests'), pic = s => Buffer.from(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(s)?.[1] || '', 'base64'), git = (...a) => new Promise(ok => execFile('git', ['-C', root, ...a], (e, out) => ok(e ? '' : out.trim())));
async function version() {
  const all = (await readdir(join(root, 'src'), { recursive: true, withFileTypes: true })).filter(e => e.isFile() && !e.name.startsWith('.')).map(e => join(e.parentPath, e.name)).concat(join(root, 'index.html'), join(root, 'style.css')).sort(), h = createHash('sha256'); for (const f of all) h.update(f.slice(root.length)).update(await readFile(f));
  const id = h.digest('hex').slice(0, 10), to = join(MARKS, 'versions', id); if (!await stat(to).catch(() => null)) { await mkdir(to, { recursive: true }); for (const f of ['src', 'index.html', 'style.css']) await cp(join(root, f), join(to, f), { recursive: true }); } return { id, commit: await git('rev-parse', '--short', 'HEAD'), kept: true };
}
async function mark(q, r) {
  const say = (n, o) => { r.writeHead(n, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); }; if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(q.headers.host || '') || q.headers.origin !== 'http://' + q.headers.host || !/^application\/json/.test(q.headers['content-type'] || '')) return say(403, {});
  const parts = []; let n = 0; for await (const p of q) { if ((n += p.length) > 9e7) return say(413, {}); parts.push(p); } const o = JSON.parse(Buffer.concat(parts)); if (o.hello) return say(200, await version());
  const m = /^(\d{4}-\d\d-\d\d)_(\d\d-\d\d-\d\d-\d{3})$/.exec(o.id || ''); if (!m) return say(400, {}); const to = join(MARKS, m[1], m[2]); await mkdir(to, { recursive: true });
  if (o.after) { await writeFile(join(to, 'after.json'), JSON.stringify(o.after)); return say(200, {}); }
  const { picture, marked, life, before, ...mark } = o; await writeFile(join(to, 'picture.jpg'), pic(picture)); await writeFile(join(to, 'marked.jpg'), pic(marked)); if (life) await writeFile(join(to, 'life.json'), JSON.stringify({ life, before })); await writeFile(join(to, 'mark.json'), JSON.stringify(mark, null, 1)); console.log('mark', to); say(200, { to });
}
const server = createServer(async (q, r) => {
  try {
    if (q.method === 'POST' && q.url === '/playtest') return await mark(q, r).catch(e => { console.log('mark lost:', e.message); if (!r.headersSent) r.writeHead(500); r.end(); });
    const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); let f = join(root, p);
    if (!f.startsWith(root)) throw 0;
    const s = await stat(f); if (s.isDirectory()) f = join(f, 'index.html');
    const b = await readFile(f), h = { 'content-type': T[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
    if (m) { const a = +m[1], e = m[2] ? +m[2] : b.length - 1; r.writeHead(206, { ...h, 'content-range': `bytes ${a}-${e}/${b.length}` }); r.end(b.subarray(a, e + 1)); }
    else { r.writeHead(200, h); r.end(b); }
  } catch { r.writeHead(404); r.end('not found'); }
}).listen(port, '127.0.0.1', () => console.log(`HULLBREAKER on http://127.0.0.1:${server.address().port}/`));
if (process.argv[3] === 'owned') process.stdin.on('end', () => process.exit()).resume();   // started by a tool: go when it goes
