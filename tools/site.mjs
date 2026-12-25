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
const PARTS = ['src', 'art', 'sound', 'vendor', 'style.css'], SKIP = /(^|\/)\.|_preview\.|\.(md|map|psd|wav|py)$/i;
const files = d => (statSync(d).isDirectory() ? readdirSync(d).sort().flatMap(n => files(join(d, n))) : [d]), all = PARTS.flatMap(p => files(join(root, p))).filter(f => !SKIP.test(relative(root, f)));
const h = createHash('sha256'); for (const f of [...all, join(root, 'index.html'), fileURLToPath(import.meta.url)]) h.update(relative(root, f)).update(readFileSync(f));
const id = h.digest('hex').slice(0, 10), base = `g/${id}/`; let bytes = 0;
for (const f of all) { const to = join(out, base, relative(root, f)); mkdirSync(dirname(to), { recursive: true }); cpSync(f, to); bytes += statSync(f).size; }
if (old && existsSync(join(old, 'g'))) for (const d of readdirSync(join(old, 'g'))) if (d !== id) cpSync(join(old, 'g', d), join(out, 'g', d), { recursive: true });
const page = readFileSync(join(root, 'index.html'), 'utf8'), n = page.split('<head>').length - 1; if (n !== 1) throw new Error('index.html: no single <head>');
// The program is some hundred files that ask for each other, and any one of them can get stuck
// on its way. So they travel as one, code.json, and the page starts them from there: each file
// is a blob, and an import map says which is which. Browsers from before import maps load the
// files one by one.
//
// Some connections crawl for as long as they live while the next one flies. A request without
// credentials gets a connection of its own, so there are two roads: if the program isn't here
// after two seconds we try the other road alongside, and stay on the faster one (data-road).
const FETCH = `(async main => { const d = document.documentElement, put = o => document.body.append(Object.assign(document.createElement('script'), o)), now = () => performance.now(), rest = ms => new Promise(r => setTimeout(r, ms));
  const pull = (n, road) => { const s = { n: 0, at: now(), road, stop: new AbortController() }; s.text = (async () => { const r = await fetch('code.json' + (n ? '?again=' + n : ''), { signal: s.stop.signal, credentials: road ? 'omit' : 'same-origin' }), b = r.body.getReader(), parts = []; if (!r.ok) throw r.status;
    for (;;) { const c = await b.read(); if (c.done) break; s.n += c.value.length; s.at = now(); parts.push(c.value); } const t = JSON.parse(await new Blob(parts).text()); d.dataset.road = road; return t; })(); s.text.catch(() => {}); return s; };
  let code;
  if (HTMLScriptElement.supports && HTMLScriptElement.supports('importmap')) { d.dataset.fetching = '1';
    for (let n = 0; n < 16 && !code; n += 2) { const a = pull(n, 0); let b, a0, t; const w = setInterval(() => { const T = now();
        if (!b && T - start > 2000) { b = pull(n + 1, 1); a0 = a.n; t = T; go(); }
        if (b && t && T - t > 2000) { const x = a.n - a0; if (b.n > 2 * x) a.stop.abort(); else if (b.n < 1.3 * x) b.stop.abort(); if (b.n || x) t = 0; }
        if (T - Math.max(a.at, b ? b.at : 0) > 6000) { a.stop.abort(); if (b) b.stop.abort(); } }, 250), start = now(); let go; const later = new Promise(r => { go = r; });
      code = await Promise.any([a.text, later.then(() => b.text)].map((p, i) => i ? p : p.catch(e => { if (!b) { b = pull(n + 1, 1); a0 = 0; go(); } throw e; }))).catch(() => null); clearInterval(w); a.stop.abort(); if (b) b.stop.abort(); if (!code) await rest(200 * n); }
    delete d.dataset.fetching; }
  if (!code) return put({ type: 'module', src: main });
  const imports = {}; for (const k in code) imports['hb/' + k] = URL.createObjectURL(new Blob([code[k], '\\n//# sourceURL=hb/' + k], { type: 'text/javascript' }));
  put({ type: 'importmap', textContent: JSON.stringify({ imports }) }); put({ type: 'module', textContent: 'import ' + JSON.stringify('hb/' + main) }); })`;
const code = {}, name = (f, to) => 'hb' + new URL(to, 'http://x/' + f).pathname;
for (const f of all.map(f => relative(root, f)).filter(f => /^(src|vendor)\/.*\.js$/.test(f))) code[f] = readFileSync(join(root, f), 'utf8')
  .replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.\.?\/[^'"\n]+\.js)\2/g, (_, a, q, to) => a + q + name(f, to) + q)
  .replace(/\bimport\((\w+)\)/g, (_, v) => `import('hb' + new URL(${v}, 'http://x/${f}').pathname)`);
for (const [f, c] of Object.entries(code)) for (const [, , k] of c.matchAll(/(\bfrom\s*|\bimport\s*\(?\s*)['"]hb\/([^'"]+)['"]/g)) if (!code[k]) throw new Error(`${f} imports ${k}, which isn't there`);
writeFileSync(join(out, base, 'code.json'), JSON.stringify(code));
if (!page.includes('<link rel="stylesheet" href="style.css">')) throw new Error('index.html: style.css not where we expect it');   // inline: a style sheet that gets stuck holds up everything after it
if (!page.includes('<script type="module" src="src/main.js"></script>')) throw new Error('index.html: main.js not where we expect it');
writeFileSync(join(out, 'index.html'), page.replace('<head>', `<head><base href="${base}">`).replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, f) => `<style>\n${readFileSync(join(root, f), 'utf8')}</style>`).replace('<script type="module" src="src/main.js"></script>', () => `<script data-release="${id}">\n${FETCH}\n('src/main.js');\n</script>`));
if (existsSync(join(root, 'art/ui/share.jpg'))) cpSync(join(root, 'art/ui/share.jpg'), join(out, 'share.jpg'));
writeFileSync(join(out, '404.html'), '<!doctype html><meta charset="utf-8"><title>HULLBREAKER</title><meta http-equiv="refresh" content="0;url=/">');
writeFileSync(join(out, 'release.json'), JSON.stringify({ id, files: all.length, bytes }) + '\n');
console.log(`release ${id}: ${all.length} files, ${(bytes / 1e6).toFixed(1)} MB, in ${out}`);
