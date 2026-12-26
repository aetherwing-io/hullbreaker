// Whoever is hit lights up, and nobody turns black in a white glow. Every kind of enemy, in the levels that have it, is hit once,
// and the raw picture is searched for values that are none (see raw() in fast.mjs). Whether he was in the picture at all, and lit up, the
// picture says too: the same moment without the flash has to look different.
//   node tools/flashes.mjs [level,level] [--v]
import { serve, launch, visit, within } from './fast.mjs';
import { pack } from './pack.mjs';
import { FOES } from '../src/sim/registry.js';
import { LEVELS, ORDER } from '../src/levels/index.js';
const av = process.argv.slice(2), V = av.includes('--v'), only = av.find(a => !a.startsWith('--'))?.split(','), of = Object.fromEntries([...new Set([...ORDER, 'five'])].filter(l => LEVELS[l]).map(l => [l, new Set(LEVELS[l]().waves.flatMap(w => (w.foes || []).map(f => f[0])))])), home = new Set(Object.values(of).flatMap(s => [...s]));
// Not here: parts are drawn by their boss, and washing hangs on a line only SHOCK can put up. The whole games look at those.
const ELSEWHERE = ['part', 'washing', 'louse'], WITH = { pod: { vx: 0, vy: 1, eta: 1 } };   // a pod is thrown
for (const k in FOES) if (!home.has(k) && !ELSEWHERE.includes(k)) of[ORDER[0]].add(k);   // whom no wave names: others bring them along
const site = await serve(pack().site), b = await launch('chrome'), bad = [], unseen = []; let n = 0;
try {
  const p = await within(60, 'the page', visit(b, site.url, { query: '?manual&god&level=' + ORDER[0], w: 640, h: 360 }));
  for (const [l, kinds] of Object.entries(of)) if (!only || only.includes(l)) {
    const r = await within(60, l, p.evaluate(async ([l, kinds, WITH, from]) => {
      HB.start(l, undefined, { seed: 3, from }); await HB.view.mats.opened(true); const run = HB.run, out = []; run.god = true; HB.advance(.6, {}); run.director.waves.length = 0; run.level.ambient = null; const clear = FAST.raw(); if (clear) return [['the empty level', clear, true]];
      for (const k of kinds) { run.foes.length = 0; HB.advance(1 / 60, {}); let f; /* some hide first, and can't be hit until they come out */ try { f = run.addFoe(k, run.p.x + 3.5, run.p.y + 1.5, { ...WITH[k] }); } catch (e) { out.push([k, { error: e.message }]); continue; } if (!f) continue; HB.advance(.25, {}); for (let i = 0; i < 40 && f.ghost && !f.dead; i++) HB.advance(.1, {}); f.dead = false; f.ghost = false; f.guard = null; f.hp = 50; let worst = null, lit = 0; const copy = () => { FAST.raw(); return FAST.pic.raw.slice(); };
        for (const el of ['R', 'B']) { run.strike(f, 1, el, { x: f.x, y: f.y + .5, vx: 5, vy: 0 }); f.flash = Math.max(f.flash, .09); for (let i = 0; i < 3; i++) { HB.advance(1 / 60, {}); const q = FAST.raw(); if (q && (!worst || q.n > worst.n)) worst = q; if (!i && !q) { const a = copy(), was = f.flash; f.flash = 0; HB.flush(0); const b = copy(); f.flash = was; let n = 0; /* a third brighter: halves have 1024 steps to the double, and snow and fog move by less */ for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) > 420 && Math.abs(a[k + 1] - b[k + 1]) > 420) n++; lit = Math.max(lit, n); } } f.hp = 50; f.dead = false; HB.advance(.12, {}); }
        out.push([k, worst, lit]); }
      run.foes.length = 0; return out;
    }, [l, [...kinds], WITH, (P => ({ ...P[1], i: 1 }))(LEVELS[l]().points)]));   // from a checkpoint: at the start some levels are still showing their film await p.evaluate(() => 1);
    for (const [k, q, seen] of r) { n++; if (q) bad.push(`${l.toUpperCase()} ${k}: ${q.error || `${q.n} pixels without a value when it's hit`}`); else if (seen < 25) unseen.push(`${l} ${k}`); } if (V) console.log(l.padEnd(7), r.map(([k, q, seen]) => k + (q ? ' BAD' : ' ' + seen)).join(', '));
  }
  for (const m of [...p.bad].filter(m => !/404/.test(m)).slice(0, 5)) bad.push('the page says: ' + m);
} catch (e) { bad.push(e.message.split('\n')[0]); } finally { await within(5, 'closing', b.close()).catch(() => {}); site.close(); }
if (!n) bad.push('nobody was hit at all'); for (const m of bad) console.log('BLACK ' + m); for (const u of unseen) console.log('DARK ' + u + ': hit, and nothing in the picture changes'); console.log(`${n} hit, ${bad.length + unseen.length ? bad.length + ' turn black, ' + unseen.length + ' stay dark' : 'all of them light up as they should'}`); process.exit(bad.length + unseen.length ? 1 : 0);
