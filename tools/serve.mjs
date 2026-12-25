import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), port = +(process.argv[2] ?? 8820);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.m4a': 'audio/mp4', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
const server = createServer(async (q, r) => {
  try {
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
