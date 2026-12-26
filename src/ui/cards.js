import { $, el, clock, commas } from './dom.js';
import { save } from './save.js';
import { DIAGNOSIS } from '../sim/run.js';
import { verdict, filled, read } from './verdict.js';

export const PLACE = { itch: 'THE LEG', rash: 'THE KNEE', nausea: 'THE GUT', fever: 'THE RIBS', chills: 'THE SHOULDER', sepsis: 'THE THROAT', shock: 'THE FALL' };
export const GRADES = DIAGNOSIS;
const ARTICLE = ['A', 'AN', 'A', 'THE'];

// A good time for this level, in seconds.
function target(level) {
  const len = level.faces.reduce((a, f) => a + f.w, 0), ys = level.floors.map(f => Math.max(f.y0, f.y1)), high = Math.max(...ys) - Math.min(...ys);
  return level.par || 55 + len / 5 + high / 1.3 + (level.waves.some(w => w.boss) ? 45 : 0);
}
// How bad an infection were you? Fast, untouched, in chains, in one go.
export function grade(t, level) {
  const par = target(level);
  const n = (t.time <= par ? 3 : t.time <= par * 1.4 ? 2 : t.time <= par * 2 ? 1 : 0) + (t.hits <= 1 ? 3 : t.hits <= 4 ? 2 : t.hits <= 9 ? 1 : 0) + (t.chain >= 12 ? 3 : t.chain >= 7 ? 2 : t.chain >= 4 ? 1 : 0) - t.deaths * 1.5;
  return n >= 7.5 ? 3 : n >= 5 ? 2 : n >= 2.5 ? 1 : 0;
}

// The whole climb, level by level, for the morning after. trip: run.flags.trip (ui.js, toll()), in the order he finished them.
export function journey(trip, score) {
  const all = Object.entries(trip), sum = k => all.reduce((a, [, q]) => a + (q[k] || 0), 0), row = (cls, ...c) => c.map((t, i) => `<span class="${cls}${i && i < 4 ? ' n' : ''}">${t}</span>`).join('');
  return el('trip', row('h', '', 'TIME', 'HITS', 'DEATHS', '') + all.map(([id, q]) => row('', id.toUpperCase(), clock(q.time), q.hits, q.deaths, GRADES[q.grade] || '')).join('') + row('all', 'TOTAL', clock(sum('time')), sum('hits'), sum('deaths'), commas(score)) + '<i><u class="okkey"></u></i>');
}

export class Cards {
  constructor(root, cut, sound) { this.root = root; this.cutEl = cut; this.sound = sound; cut.innerHTML = '<div class="refit">' + '<i></i>'.repeat(5) + '</div>'; }

  // Size a word so it runs off both edges of the screen.
  fill(node, over = 1.03) {
    node.style.fontSize = '100px'; const w = node.scrollWidth || node.getBoundingClientRect().width || 1;
    const px = Math.min(100 * innerWidth * over / w, innerHeight * 1.02); node.style.fontSize = `${px}px`; return px;
  }
  // One word, the width of the world, for a second and a half. Play goes on under it.
  level(word, small, shake) {
    const c = this.slab = el('slab'), w = `<div class="half h1"><b>${word}</b></div><div class="half h2"><b>${word}</b></div>`;
    c.innerHTML = `<div class="big">${w}</div><div class="small">${small}</div>`;
    this.root.replaceChildren(c); let px = 0; c.querySelectorAll('b').forEach(b => { px = this.fill(b); }); c.style.setProperty('--px', px + 'px');
    this.t = 0; this.hit = shake; this.sound?.ui?.('slam');
  }
  // Timed in frames, so a slow first frame doesn't eat the word.
  frame(dt) {
    if (!this.slab) return;
    this.t += dt;
    if (this.hit && this.t > .11) { this.hit(); this.hit = null; }
    if (this.t > 1.18) this.slab.classList.add('out');
    if (this.t > 1.58) { this.clear(); this.onGone?.(); }
  }
  clear() { this.slab = this.hit = null; this.root.replaceChildren(); }

  // Black, five plates back on, and you are climbing again.
  black(on, refit) { this.cutEl.className = on ? 'on' + (refit ? ' go' : '') : ''; if (refit) for (let i = 0; i < 5; i++) setTimeout(() => this.sound?.ui?.('plate'), 60 + i * 62); }

  results(t, level) {
    const g = grade(t, level), old = { ...save.best[level.id] }, line = verdict(t, target(level), g, save.last), up = save.score(level.id, { time: t.time, score: t.score, grade: g }, read(save.last, g, line));
    const rows = [['TIME', clock(t.time), up.time], ['HITS TAKEN', t.hits], ['BEST CHAIN', '×' + Math.max(1, t.chain)], ['KILLS', t.kills], ['SCORE', commas(t.score), up.score]];
    if (t.deaths) rows.splice(2, 0, ['DEATHS', t.deaths]);
    const s = el('chart');
    s.innerHTML = `<div class="who"><span>YOU ARE ${ARTICLE[g]}<i>${level.title}, ${PLACE[level.id] || ''}</i></span><b>${GRADES[g]}</b>${line ? `<em>${filled(line, t)}</em>` : ''}</div><dl>${rows.map(([k, v, n], i) => `<div style="--i:${i}"><dt>${k}</dt><dd>${v}${n ? '<em>BEST</em>' : ''}</dd></div>`).join('')}</dl><div class="on"></div>`;
    rows.forEach((_, i) => setTimeout(() => this.sound?.ui?.('row'), 260 + i * 90)); setTimeout(() => this.sound?.ui?.('grade'), 360 + rows.length * 90);
    s.style.setProperty('--n', rows.length);
    return { s, g, fit: () => this.fill($('.who b', s), .94) };
  }
}
