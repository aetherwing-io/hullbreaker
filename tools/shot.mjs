// Take pictures of the running game on the real GPU.
//   node tools/shot.mjs out.jpg "level=itch" "HB.advance(1,{x:1})" "HB.advance(.5,{x:1,jump:true})"
// Each script is run in turn and followed by a picture. More than one makes a
// contact sheet. Flags: --w 1600 --h 900 --cols 2 --port 8820 --errors-only
import { chromium } from './browser.mjs';
import { own } from './own.mjs';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const av = process.argv.slice(2), flags = {}, pos = [];
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) flags[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else pos.push(av[i]);
const [out, query = 'level=itch', ...scripts] = pos, w = +(flags.w || 1600), h = +(flags.h || 900);
const { port, srv } = await own();
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
try {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: +(flags.dpr || 1) });
  const errs = [];
  p.on('console', m => { if (['error', 'warning'].includes(m.type())) errs.push(m.type() + ': ' + m.text().slice(0, 900)); });
  p.on('pageerror', e => errs.push('PAGE ' + e.message + '\n' + (e.stack || '').split('\n').slice(1, 4).join('\n')));
  await p.goto(`http://127.0.0.1:${port}/?manual&${query}`);
  await Promise.race([p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: +(flags.wait || 15000) }), new Promise((_, no) => { const t = setInterval(() => { if (errs.some(e => e.startsWith('PAGE'))) { clearInterval(t); no(new Error('page error')); } }, 100); setTimeout(() => clearInterval(t), 15000); })]).catch(() => errs.push('never became ready'));
  const dir = mkdtempSync(join(tmpdir(), 'hbshot-')), files = [];
  for (const [i, s] of (scripts.length ? scripts : ['HB.advance(.1,{})']).entries()) {
    const v = await p.evaluate(async c => { try { const r = await (0, eval)(`(async()=>{ return ${c} })()`); return typeof r === 'object' ? JSON.stringify(r) : r; } catch (e) { return 'ERR ' + e.message + e.stack; } }, s);
    if (v !== undefined && v !== null) console.log(i, v);
    const f = join(dir, i + '.png'); await p.screenshot({ path: f }); files.push(f);
  }
  if (files.length === 1) execFileSync('magick', [files[0], '-quality', '90', out]);
  else execFileSync('magick', ['montage', ...files, '-tile', `${flags.cols || 2}x`, '-geometry', `${Math.round(w * (flags.scale || .62))}x+4+4`, '-background', '#111', '-quality', '88', out]);
  if (errs.length) console.log([...new Set(errs)].slice(0, 12).join('\n'));
  console.log('gpu', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'none'; }));
} finally { await b.close(); srv.kill(); }
