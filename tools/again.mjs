// Does the picture after dying match a fresh start? A level that remembers objects of the
// run it was built for (movers, floors) draws them in the wrong place from the second try on.
//   node tools/again.mjs chills [folder for the pictures]
// Prints the difference at every checkpoint in percent. Above 6 look at the pair: the camera
// (ITCH 3 and 4), beams (SEPSIS 7) and FEVER's lungs, dark until the first breath, may differ.
import { mkdtempSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os'; import { execFileSync } from 'node:child_process';
import { chromium } from './browser.mjs';
import { own } from './own.mjs';
const [level, dir = mkdtempSync(join(tmpdir(), 'again-'))] = process.argv.slice(2), { port, srv } = await own();
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } }); await p.goto(`http://127.0.0.1:${port}/?manual&god&level=${level}`); await p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 60000 });
  await p.addStyleTag({ content: '#hud,#near,#say,#card,#cut{display:none!important}' }); const pts = await p.evaluate(() => HB.run.level.points.map(q => ({ x: q.x, y: q.y }))), out = [];
  const settle = () => p.evaluate(async () => { await HB.view.mats.opened(true); for (let k = 0; k < 34; k++) { const r = HB.run; r.god = true; r.foes = r.foes.filter(f => f.part); r.director.pending.length = 0; r.level.waves = []; HB.advance(.1, {}); } });
  for (let i = 0; i < pts.length; i++) {
    const from = { ...pts[i], i }, a = join(dir, `${level}-${i}-fresh.png`), c = join(dir, `${level}-${i}-again.png`);
    await p.evaluate(([l, from]) => HB.start(l, undefined, { from, seed: 5 }), [level, from]); await settle(); await p.screenshot({ path: a });
    await p.evaluate(([l, from]) => { HB.advance(1.7, { x: 1 }); HB.run.checkpoint = from; HB.start(l, true); }, [level, from]); await settle(); await p.screenshot({ path: c });
    let d; try { d = execFileSync('magick', ['compare', '-metric', 'RMSE', a, c, 'null:'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString(); } catch (e) { d = e.stderr.toString(); } out.push(`${i}: ${((+(d.match(/\(([\d.e-]+)\)/)?.[1] || 0)) * 100).toFixed(1)}`);
  }
  console.log(level, out.join('  '), '\npictures in', dir);
} finally { await b.close(); srv.kill(); }
