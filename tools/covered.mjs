// Can you see your shots land? Counts how many shots and hits something hides in a boss fight, and shows the worst moments.
//   node tools/covered.mjs hand [out.jpg] [--at x,y] [--seed 2001] [--sec 45]
// The bot plays with god on. Every tenth of a second there's a small unseen dot at each shot and each hit, and the graphics card
// says whether anything lies over it (an occlusion query). In the pictures: red ring, a hidden hit; white ring, a hidden shot.
// Hits above 5 % or so: look. If something large passes over RIG's plane, the boss's view gets `front: 15` (view.js, LIFT in draw.js):
// shots and sparks then pass before it. Not everywhere: from inside the Macrophage's mouth you shouldn't see what flies outside.
// Not counted: whatever is within 1.6 m of RIG, where hands open up anyway, and what's outside the picture.
import { execFileSync } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { play } from './bot.mjs'; import { own } from './own.mjs'; import { chromium } from './browser.mjs'; import { LEVELS } from '../src/levels/index.js';
const F = {}, words = [], av = process.argv.slice(2); for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) F[av[i].slice(2)] = av[++i]; else words.push(av[i]);
const [level, out = join(mkdtempSync(join(tmpdir(), 'covered-')), level + '.jpg')] = words, seed = +(F.seed || 2001); if (!LEVELS[level]) { console.log('which level? ' + Object.keys(LEVELS).join(' ')); process.exit(1); }

// The last checkpoint from which a boss turns up within ten seconds.
const meets = at => { let k = null; play(level, { seed, human: 'average', god: true, time: 10, at, on: e => { if (e.type === 'boss') k ||= e.k; } }); return k; };
const from = F.at ? [F.at.split(',').map(Number)] : (LEVELS[level]().points || []).map(q => [q.x, q.y]).reverse();
const start = from.map(([x, y]) => ({ x, y, i: -1 })).find(meets); if (!start) { console.log(`${level}: no boss from any checkpoint. Say where: --at x,y`); process.exit(1); }
const game = play(level, { seed, human: 'average', god: true, time: 160, tape: true, at: start });

const { port, srv } = await own(), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => console.log('PAGE', e.message));
  await p.goto(`http://127.0.0.1:${port}/?manual&god&level=${level}&seed=${seed}&at=${start.x},${start.y}`); await p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 90000 });
  await p.evaluate(async tape => {
    const { THREE } = HB, { forward, lift } = await import('/src/view/draw.js'), V = HB.view, G = V.r.getContext(), eye = new THREE.Vector3(), him = new THREE.Vector3(), way = new THREE.Vector3(); let at = 0;
    const sum = window.SUM = { boss: '', shots: 0, shotsHid: 0, hits: 0, hitsHid: 0 }, geo = new THREE.SphereGeometry(.13, 6, 4), mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true });
    const dots = Array.from({ length: 40 }, () => { const m = new THREE.Mesh(geo, mat), q = m.query = G.createQuery(); m.renderOrder = 14; m.visible = false; m.onBeforeRender = () => { m.drawn = true; G.beginQuery(G.ANY_SAMPLES_PASSED, q); }; m.onAfterRender = () => G.endQuery(G.ANY_SAMPLES_PASSED); V.scene.add(m); return m; });
    const step = () => { const R = HB.run; R.step(R.stop > 0 ? {} : tape[at++] || {}); return R; };
    // Where the picture shows it: lifted before the boss if his view asks for it, and a hand's breadth nearer, or a nail would hide its own dot.
    const place = (R, m, s) => {
      const v = R.path.at(s.x, s.y, s.d, m.position); eye.copy(V.cam.c.position); forward(V.boss?.front || 0, V.cam.c, R.path.at(R.p.x, R.p.y + .9, 0, him)); const k = lift(v.x, v.y, v.z); forward(0); v.sub(eye).multiplyScalar(k);
      const room = v.dot(V.cam.c.getWorldDirection(way)) - V.cam.c.near - .2; v.multiplyScalar(1 - Math.max(0, Math.min(.45, room)) / v.length()).add(eye);
    };
    window.LOOK = async () => {
      const hits = []; let R; for (let j = 0; j < 12; j++) {
        R = step(); for (const e of R.events) if (e.type === 'hit') hits.push({ x: e.x, y: e.y, d: .4, hit: true });
        if (j === 11) { const all = [...hits.slice(-14), ...R.shots.slice(-26).map(s => ({ x: s.x, y: s.y, d: .1 }))]; dots.forEach((m, i) => { const s = m.what = all[i]; m.visible = !!s; m.drawn = false; if (s) place(R, m, s); }); }
        if (j % 2) HB.flush(1 / 60, j > 7);
      }
      for (let k = 0; k < 30 && !dots.every(m => !m.drawn || G.getQueryParameter(m.query, G.QUERY_RESULT_AVAILABLE)); k++) await new Promise(r => setTimeout(r, 1));
      const hid = []; for (const m of dots) {
        const s = m.what; m.visible = false; if (!s || !m.drawn || Math.hypot(s.x - R.p.x, s.y - R.p.y - .9) < 1.6) continue; const seen = G.getQueryParameter(m.query, G.QUERY_RESULT);
        sum[s.hit ? 'hits' : 'shots']++; if (!seen) { sum[s.hit ? 'hitsHid' : 'shotsHid']++; const v = m.position.clone().project(V.cam.c); hid.push([Math.round((v.x * .5 + .5) * 1280), Math.round((.5 - v.y * .5) * 720), s.hit]); }
      }
      if (R.boss) sum.boss = R.boss.k; return { t: R.time, over: !R.boss || !!R.won, hid, bad: hid.reduce((n, h) => n + (h[2] ? 2 : 1), 0) };
    };
    while (!HB.run.boss && at < tape.length) { step(); if (at % 2) HB.flush(1 / 60, false); }
  }, game.tape.map(i => ({ ...i })));
  const dir = mkdtempSync(join(tmpdir(), 'covered-')), worst = [];
  for (let i = 0; i < +(F.sec || 45) * 10; i++) {
    const s = await p.evaluate(() => LOOK()); if (s.over) break; if (!s.bad || worst.length === 6 && s.bad <= worst[5].bad || worst.some(q => Math.abs(q.t - s.t) < 1.5 && q.bad >= s.bad)) continue;
    s.file = join(dir, i + '.png'); await p.screenshot({ path: s.file }); worst.push(s); worst.sort((x, y) => y.bad - x.bad); worst.length = Math.min(6, worst.length);
  }
  const s = await p.evaluate(() => SUM), part = (a, n) => `${a} of ${n}${n ? ` (${Math.round(a / n * 100)} %)` : ''}`;
  console.log(`${level}, ${s.boss}, from ${start.x},${start.y}: hidden hits ${part(s.hitsHid, s.hits)}, hidden shots ${part(s.shotsHid, s.shots)}`); if (s.shots + s.hits < 30) console.log('Hardly anything counted: that says nothing. Another --seed or --at?');
  for (const w of worst) execFileSync('magick', [w.file, '-fill', 'none', '-strokewidth', '3', ...w.hid.flatMap(([x, y, hit]) => ['-stroke', hit ? '#ff2020' : '#ffffff', '-draw', `circle ${x},${y} ${x + 11},${y}`]), w.file]);
  if (worst.length) { execFileSync('magick', ['montage', ...worst.map(w => w.file), '-tile', '3x', '-geometry', '850x+3+3', '-background', '#111', '-quality', '86', out]); console.log('the worst, at', worst.map(w => w.t.toFixed(1)).join(' '), 'in', out); }
} finally { await b.close(); srv.kill(); }
