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
const h = createHash('sha256'); for (const f of [...all, join(root, 'index.html'), fileURLToPath(import.meta.url)]) h.update(relative(root, f)).update(readFileSync(f));
const id = h.digest('hex').slice(0, 10), base = `g/${id}/`; let bytes = 0;
for (const f of all) { const to = join(out, base, relative(root, f)); mkdirSync(dirname(to), { recursive: true }); cpSync(f, to); bytes += statSync(f).size; }
if (old && existsSync(join(old, 'g'))) for (const d of readdirSync(join(old, 'g'))) if (d !== id) cpSync(join(old, 'g', d), join(out, 'g', d), { recursive: true });
const page = readFileSync(join(root, 'index.html'), 'utf8'), n = page.split('<head>').length - 1; if (n !== 1) throw new Error('index.html: no single <head>');
// The program is some hundred files that ask for each other, and any one of them can get stuck
// on its way. So they travel as one, code.json, and the page starts them from there: each file
// is a blob, and an import map says which is which. The page watches the bytes come in and asks
// again if none has come for a while. Browsers from before import maps load the files one by one.
const FETCH = `(async main => { const d = document.documentElement, put = o => document.body.append(Object.assign(document.createElement('script'), o)), now = () => performance.now(); let code;
  if (HTMLScriptElement.supports && HTMLScriptElement.supports('importmap')) { d.dataset.fetching = '1';
    for (let n = 0; n < 9 && !code; n++) { const stop = new AbortController(); let byte = now(); const w = setInterval(() => { if (now() - byte > 5000) stop.abort(); }, 500);
      try { const r = await fetch('code.json' + (n ? '?again=' + n : ''), { signal: stop.signal }), b = r.body.getReader(), parts = []; if (!r.ok) throw r.status; for (;;) { const c = await b.read(); if (c.done) break; byte = now(); parts.push(c.value); } code = JSON.parse(await new Blob(parts).text()); } catch { await new Promise(r => setTimeout(r, 200 * n)); } finally { clearInterval(w); } }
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
writeFileSync(join(out, 'index.html'), page.replace('<head>', `<head><base href="${base}">`).replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${readFileSync(join(root, 'style.css'), 'utf8')}</style>`).replace('<script type="module" src="src/main.js"></script>', () => `<script data-release="${id}">\n${FETCH}\n('src/main.js');\n</script>`));
if (existsSync(join(root, 'art/ui/share.jpg'))) cpSync(join(root, 'art/ui/share.jpg'), join(out, 'share.jpg'));
writeFileSync(join(out, '404.html'), '<!doctype html><meta charset="utf-8"><title>HULLBREAKER</title><meta http-equiv="refresh" content="0;url=/">');
writeFileSync(join(out, 'release.json'), JSON.stringify({ id, files: all.length, bytes }) + '\n');
console.log(`release ${id}: ${all.length} files, ${(bytes / 1e6).toFixed(1)} MB, in ${out}`);
