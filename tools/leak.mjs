// Play the levels back to back in one page: does anything from one level leak into the next?
//   node tools/leak.mjs
// Only a quick look at sky, light and camera. Memory, over three rounds: node tools/ready.mjs --only evening
import { ORDER } from '../src/levels/index.js';
import { chromium } from './browser.mjs';
import { own } from './own.mjs';
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import { existsSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';

const { port, srv } = await own();
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const S = () => { const V = HB.view, s = V.sky; HB.advance(1, { x: 1 }); return JSON.stringify({ hold: !!V.cam.hold, free: !!V.cam.free, dome: s.dome.visible, fill: +s.fill.intensity.toFixed(2), fillC: s.fill.color.getHexString(), hemi: +s.hemi.intensity.toFixed(2), bg: V.scene.background?.getHexString?.() || null, kids: V.scene.children.length, near: +V.cam.c.near.toFixed(0) }); };
try { const alone = {}; for (const l of ORDER) { const p = await b.newPage({ viewport: { width: 480, height: 270 } }); await p.goto(`http://127.0.0.1:${port}/?manual&god&level=${l}`); await p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 }); alone[l] = await p.evaluate(S); await p.close(); }
  const p = await b.newPage({ viewport: { width: 480, height: 270 } }); let bad = 0; p.on('pageerror', e => { bad++; console.log('PAGE', e.message); }); await p.goto(`http://127.0.0.1:${port}/?manual&god&level=${ORDER[0]}`); await p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
  for (const l of [...ORDER.slice(1), ORDER[0]]) { await p.evaluate(l => { HB.start(l); HB.run.god = true; }, l); const got = await p.evaluate(S); bad += got !== alone[l]; console.log(l.padEnd(7), got === alone[l] ? 'same as on its own' : `\n  alone ${alone[l]}\n  after ${got}`); } process.exitCode = bad ? 1 : 0;
} finally { await b.close(); srv.kill(); }
