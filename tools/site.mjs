// Pack what a player needs into a folder that can be served as it is.
//   node tools/site.mjs <out> [--old <folder of the release before>]
// The game goes into its own folder, named after its content, and the page at the top
// points there. So a page from the cache never mixes files of two releases. The release
// before can be packed along for those who still have its page open.
import { cpSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), [out, , old] = process.argv.slice(2);
if (!out) { console.error('node tools/site.mjs <out>'); process.exit(2); }
if (existsSync(out) && readdirSync(out).length) { console.error(`${out} isn't empty`); process.exit(2); }
const PARTS = ['src', 'art', 'sound', 'vendor', 'style.css'], SKIP = /(^|\/)\.|\.(md|map|psd|wav|py)$/i;
const files = d => (statSync(d).isDirectory() ? readdirSync(d).sort().flatMap(n => files(join(d, n))) : [d]), all = PARTS.flatMap(p => files(join(root, p))).filter(f => !SKIP.test(relative(root, f)));
const h = createHash('sha256'); for (const f of [...all, join(root, 'index.html')]) h.update(relative(root, f)).update(readFileSync(f));
const id = h.digest('hex').slice(0, 10), base = `g/${id}/`; let bytes = 0;
for (const f of all) { const to = join(out, base, relative(root, f)); mkdirSync(dirname(to), { recursive: true }); cpSync(f, to); bytes += statSync(f).size; }
if (old && existsSync(join(old, 'g'))) for (const d of readdirSync(join(old, 'g'))) if (d !== id) cpSync(join(old, 'g', d), join(out, 'g', d), { recursive: true });
const page = readFileSync(join(root, 'index.html'), 'utf8'), n = page.split('<head>').length - 1; if (n !== 1) throw new Error('index.html: no single <head>');
writeFileSync(join(out, 'index.html'), page.replace('<head>', `<head><base href="${base}">`).replace('src="src/main.js"', `src="src/main.js" data-release="${id}"`));
if (existsSync(join(root, 'art/ui/share.jpg'))) cpSync(join(root, 'art/ui/share.jpg'), join(out, 'share.jpg'));
writeFileSync(join(out, '404.html'), '<!doctype html><meta charset="utf-8"><title>HULLBREAKER</title><meta http-equiv="refresh" content="0;url=/">');
writeFileSync(join(out, 'release.json'), JSON.stringify({ id, files: all.length, bytes }) + '\n');
console.log(`release ${id}: ${all.length} files, ${(bytes / 1e6).toFixed(1)} MB, in ${out}`);
