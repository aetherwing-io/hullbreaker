import { DIAGNOSIS } from '../sim/run.js';
import { gunSpec } from '../sim/guns/index.js';
import { clamp, damp, lerp } from '../core/math.js';
import { $, kick, commas } from './dom.js';
import { glyph, turn } from './glyphs.js';

const BOSS = { hand: 'THE HAND', macrophage: 'MACROPHAGE', wyrm: 'WYRM', killer: 'KILLER T', face: 'THE FACE' };
// Each element has a sign as well as a colour: the ones the cells carry (view/draw.js).
const MARK = {
  R: '<path d="M12 0L6 10.400H-6L-12 0-6-10.400H6z"/><circle class="eye" r="4.200"/>',
  A: '<path d="M1.800-13L3.400 0H8.600L-1.800 13-3.400 0H-8.600z"/>',
  S: '<path d="M-8-12.500L11 0-8 12.500z"/>',
  B: '<path d="M1.500-13C3-8 8-3 8 3.600A7.800 7.800 0 1 1-7.700 3.600C-7.700-2-2-7 1.500-13z"/><circle class="eye" cy="6" r="2.300"/>',
};
// Scabs: a handful of plates that lock over half of the capsule.
const SCAB = [[[4, 3], [26, 1], [24, 17], [8, 20]], [[26, 1], [52, 3], [46, 18], [24, 17]], [[2, 16], [16, 18], [20, 34], [4, 36]], [[16, 18], [40, 16], [38, 33], [20, 34]], [[40, 14], [57, 12], [57, 32], [38, 33]], [[6, 33], [28, 32], [26, 49], [12, 47]], [[28, 32], [56, 30], [48, 48], [26, 49]]];
const scab = side => `<g class="scab ${side}">${SCAB.map((p, i) => `<path style="--i:${i}" d="M${p.map(([x, y]) => `${side === 'b' ? 124 - x : x + 2} ${y}`).join('L')}z"/>`).join('')}</g>`;
const HALF = { a: 'M18 2H61V48H18L4 34V16z', b: 'M63 2H106L120 16V34L106 48H63z' };
// One cell by itself, for sums.
// Two of them in a row face each other, like the halves they are. dead: it has a scab on it.
export const cell = (c, s = 'a', dead) => `<svg class="cap one" viewBox="${s === 'a' ? -6 : 56} -6 74 62"><g class="half ${s} c${c}"><path d="${HALF[s]}"/><g class="mark" transform="translate(${s === 'a' ? 36 : 88} 25)">${MARK[c]}</g></g>${dead ? scab(s).replace('class="scab ' + s, 'class="scab on ' + s) : ''}</svg>`;
export const capsule = () => `<svg class="cap" viewBox="-6 -6 136 62"><g class="half a"><path d="${HALF.a}"/><g class="mark" transform="translate(36 25)"></g></g><g class="half b"><path d="${HALF.b}"/><g class="mark" transform="translate(88 25)"></g></g>${scab('a')}${scab('b')}</svg>`;
// A cell as it hangs in the level: its ring, its colour, its sign. Without one, any of them.
const ring = c => `<svg class="ring ${c ? 'c' + c : ''}" viewBox="-25 -25 50 50"><circle r="21"/>${c ? `<g>${MARK[c]}</g>` : ''}</svg>`;
// Fill one in: cells are [older, newer].
export function dose(svg, cells, bad) {
  for (const [i, s] of ['a', 'b'].entries()) {
    const c = cells.length === 1 ? (i ? null : cells[0]) : cells[i], h = $('.half.' + s, svg);
    h.setAttribute('class', `half ${s} ${c ? 'c' + c : 'none'}`); $('.mark', h).innerHTML = c ? MARK[c] : '';
    $('.scab.' + s, svg).setAttribute('class', `scab ${s} ${c && c === bad ? 'on' : ''}`);
  }
}

export class Hud {
  constructor(root, input) {
    this.root = root; this.input = input;
    root.innerHTML = `<div class="tl"><div class="armor">${'<i><b></b></i>'.repeat(5)}</div><div class="gun">${capsule()}<div class="mut"><i></i></div></div><div class="name"></div><div class="word"><b></b><span></span></div></div>
      <div class="tr"><div class="dx">ITCH</div><canvas class="pulse"></canvas><div class="score">0</div><div class="chain"><b></b><i></i></div></div>
      <div class="boss"><div class="bname"></div><div class="bbar"><i class="lag"></i><i class="hp"></i><i class="lock"></i><b class="pad"></b></div></div>`;
    for (const k of ['armor', 'gun', 'name', 'word', 'dx', 'score', 'chain', 'boss', 'bname', 'mut']) this[k] = $('.' + k, root);
    this.cap = $('.cap', root); this.plates = [...this.armor.children]; this.pulse = $('.pulse', root); this.g = this.pulse.getContext('2d');
    this.on = {}; this.tr = $('.tr', root);
    this.phase = 0; this.x = 0; this.beat = 0;
  }
  enter(run) {
    this.hp = run.p.hp; this.key = run.gun.key; this.bad = null; this.d = run.diagnosis; this.shown = run.score; this.chainN = 0; this.bossK = null; this.bossOn = null; this.lag = 1; this.mutating = false;
    this.plates.forEach((p, i) => { p.className = i < this.hp ? 'on' : ''; });
    dose(this.cap, run.cells, null); this.name.className = 'name'; this.word.className = 'word'; this.bar(); this.chain.classList.remove('on'); this.root.classList.remove('mutate');
    this.dx.textContent = DIAGNOSIS[this.d]; this.score.textContent = run.score ? commas(run.score) : ''; this.root.dataset.d = this.d;
    this.on = {}; this.out = false; this.show('armor', 4); this.show('gun', 4); this.show('tr', 4);
  }
  // A new try starts with a full bar, and the old one is gone at once: seeing it slide off at 40% gives false hope.
  bar() { const s = this.boss.style; s.transition = 'none'; this.boss.className = 'boss'; this.lk = 0; this.hd = false; s.setProperty('--hp', 1); s.setProperty('--lag', 1); this.bk = 1; this.nk = 1; this.nt = -1; void this.boss.offsetWidth; s.transition = ''; }
  // Everything is hidden unless it has just changed or still matters.
  show(k, t = 2.6) { this.on[k] = Math.max(this.on[k] || 0, t); }

  event(e, run) {
    if (e.type === 'gun') { this.show('gun', 3); this.say(gunSpec(e.key).name); kick(this.cap, 'slam'); }
    else if (e.type === 'cell') { this.show('gun', 3); kick(this.cap, 'slam'); }
    else if (e.type === 'healFull') { this.show('armor', 1.6); kick(this.armor, 'full'); }   // a cross, and nothing missing: that's why it stays there
    else if (e.type === 'dry') { this.show('gun', 2); kick(this.cap, 'dry'); this.onDry?.(run); }
    else if (e.type === 'adapt') { if (run.cells.includes(e.el)) this.crust(run, e.el); }
    else if (e.type === 'mutate') { this.show('gun', 7); this.show('armor', 2); this.show('tr', 2); this.shout('MUTATION', 'mu', 'DOUBLE DAMAGE. HIT THEM.'); this.root.classList.add('mutate'); kick(this.root, 'surge'); }
    else if (e.type === 'mutateEnd') this.root.classList.remove('mutate');
    else if (e.type === 'hit' && e.shrug && !(this.shrug > run.time - .3 && this.shrug <= run.time)) { this.shrug = run.time; this.show('gun', 2); kick(this.cap, 'shake'); }
    else if (e.type === 'diagnosis') { this.dx.textContent = DIAGNOSIS[e.level]; this.root.dataset.d = e.level; this.show('tr', e.up ? 4 : 2.4); if (e.up) kick(this.dx, 'slam'); }
    else if (e.type === 'kill') this.show('tr', 2.2);
    else if (e.type === 'boss') this.lag = 1;
  }
  // The first few guns are put together where he stands (ui/fuse.js): the corner is empty until the capsule comes back.
  away(run) { this.show('gun', 5); this.out = true; this.name.className = 'name'; this.cap.classList.remove('slam'); dose(this.cap, [], null); }
  back(run) { if (!this.out) return; this.out = false; this.show('gun', 3); dose(this.cap, run.cells, this.bad); this.say(gunSpec(run.gun.key).name); kick(this.cap, 'slam'); }
  // One message at a time: what a gun is called can wait for what has happened.
  say(t) { if (this.told()) return; this.name.textContent = t; kick(this.name, 'go'); }
  told() { return !!this.stamped || this.busy > 0 || !!this.bad && !this.later; }
  // What happened, and what to do about it.
  shout(t, cls, act, key) { this.busy = 2.4; this.name.className = 'name'; this.word.children[0].textContent = t; this.do(act, key); this.word.className = 'word ' + cls; kick(this.word, 'go'); }
  do(act, key) { this.act = [act, key]; this.scheme = this.input?.scheme; this.word.children[1].innerHTML = (key ? glyph(this.input, key) : '') + act; }
  cure(run) { return run.cells.length > 1 ? ['THROW IT', 'purge'] : [`TAKE<span class="which">${ring(this.which)}</span>`]; }
  // Which one? The nearest that hangs there and isn't dead to him as well, and an arrow to it.
  point(run) {
    const p = run.p; let c = null, d = 40; for (const q of run.pickups) { if (q.heal || q.gone || q.lock || q.el === run.adapted) continue; const h = Math.hypot(q.x - p.x, q.y - p.y - .9); if (h < d) { d = h; c = q; } }
    const e = $('.which', this.word); if (!e) return; const el = c?.el || null; if (el !== this.which || e.childElementCount !== (el ? 2 : 1)) { this.which = el; e.innerHTML = ring(el) + (el ? turn(0) : ''); this.act = this.cure(run); }
    if (c) e.lastElementChild.style.transform = `rotate(${Math.round(90 - Math.atan2(c.y - p.y - .9, c.x - p.x) * 57.3)}deg)`;
  }
  // late: RIG picked up a cell it already knew. No 'adapt' event, so no sound of its own.
  crust(run, el, late) { this.bad = el; this.show('gun', 5); this.later = 4; dose(this.cap, run.cells, el); this.onCrust?.(run, el, late); }

  frame(run, dt) {
    const p = run.p;
    if (p.hp !== this.hp) {
      const up = p.hp > this.hp;
      this.plates.forEach((q, i) => { const on = i < p.hp, was = i < this.hp; if (on !== was) { q.className = on ? 'on in' : 'off'; q.style.setProperty('--i', up ? i - this.hp : this.hp - 1 - i); } });
      this.hp = p.hp; this.hurt = 5; this.show('armor', 3); this.armor.classList.toggle('last', p.hp === 1);
    }
    // Life and cells step back only when it's really quiet: nobody awake in the picture or close by, not a shot for
    // three seconds, no knock or cure for five. And never on the last two plates.
    this.shot = run.gun.firing ? 3 : Math.max(0, (this.shot || 0) - dt); this.hurt = Math.max(0, (this.hurt || 0) - dt);
    if ((this.peek = (this.peek || 0) - dt) <= 0) { this.peek = .15; this.near = run.foes.some(f => !f.dead && !f.ghost && !f.asleep && f.shy !== true && (Math.hypot(f.x - p.x, f.y - p.y) < 14 || !!this.sees?.(f.x, f.y + (f.h || 1) * .5))); }
    const fight = this.near || this.shot > 0 || this.hurt > 0 || p.hp <= 2 || run.bolts.length > 0 || run.boss && !run.boss.done || !!run.duel;
    if (fight) this.show('gun', .5); if (fight || p.hp < this.plates.length) this.show('armor', .5);
    const key = run.cells.join('') + '|' + run.adapted;
    if (key !== this.key) {
      this.key = key;
      const bad = run.adapted && run.cells.includes(run.adapted) ? run.adapted : null;
      if (bad && bad !== this.bad) this.crust(run, bad, true); else { this.bad = bad; if (!this.out) dose(this.cap, run.cells, bad); if (bad && !this.later) this.do(...this.cure(run)); }
      this.show('gun', 2.5);
    }
    // What to do about a dead cell, once he has a moment to read it. The picture and the sound were there at once.
    this.busy = Math.max(0, (this.busy || 0) - dt); if (!this.bad) this.later = 0;
    if (this.later > 0 && (!this.stamped && (this.later -= dt) <= 0 || !this.stamped && p.hurtT <= 0 && !run.bolts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 7) && !(run.boss && run.peril(p.x, p.y + .9, .5) > .3))) { this.later = 0; this.shout('', 'ab', ...this.cure(run)); }
    // Healthy again: gone this frame. Only unpinning it would play its entrance.
    const last = run.beaten || !!run.boss && run.boss.hp < run.boss.max * .03;   // with its bar as good as empty there's nothing left to throw it at
    if ((!this.bad || last) && this.word.classList.contains('ab')) { this.word.className = 'word'; this.busy = 0; }
    this.word.classList.toggle('stay', !!this.bad && !this.later && !last); if (this.bad && !this.later && !last && this.scheme !== this.input?.scheme) this.do(...this.act);
    if (this.bad && !this.later && run.cells.length < 2) this.point(run);
    if (this.bad) this.show('gun', .5);                        // a dead cell stays in view until it's gone
    if (run.mutate > 0) { this.show('gun', .5); this.mut.style.setProperty('--k', clamp(run.mutate / 6, 0, 1)); }

    // A dying boss's points roll in once it's done.
    if (!this.hold && Math.abs(this.shown - run.score) > .5) { this.shown = run.score - this.shown < 3 ? run.score : damp(this.shown, run.score, 12, dt); this.score.textContent = commas(this.shown); }
    const n = run.chainT > 0 ? run.chain : 0;
    if (n !== this.chainN) {
      if (n > 1) { $('b', this.chain).textContent = '×' + n; this.chain.style.setProperty('--s', Math.min(1.7, .9 + n * .05)); this.chain.classList.add('on'); kick(this.chain, 'tick'); this.show('tr', 2.4); }
      else this.chain.classList.remove('on');
      this.chainN = n;
    }
    if (n > 1) $('i', this.chain).style.transform = `scaleX(${clamp(run.chainT / 2.4, 0, 1)})`;

    for (const k of ['armor', 'gun', 'tr']) { this.on[k] = Math.max(0, (this.on[k] || 0) - dt); const v = this.on[k] > 0; if (v !== this['v' + k]) { this['v' + k] = v; this[k].classList.toggle('show', v); } }
    // A boss that wants to be looked at: no names and nothing to press beside it.
    // And the titan's words, when they're up here, win over ours: whatever they'd run through steps aside.
    const over = this.said && !run.boss?.quiet; for (const e of [this.word, this.name]) {
      const q = over && e.getBoundingClientRect(), hush = !!run.boss?.quiet || !!this.stamped || !!q && q.left < this.said.right && q.right > this.said.left && q.top < this.said.bottom && q.bottom > this.said.top;
      if (hush !== e.hushed) { e.hushed = hush; e.style.transition = 'opacity .2s'; hush ? e.style.setProperty('opacity', '0', 'important') : e.style.removeProperty('opacity'); }
    }
    this.bossBar(run, dt);
    if (this.vtr) this.trace(run, dt);
  }
  bossBar(run, dt) {
    const b = run.boss, live = b && b.max > 1 && b.hp > 0 && !b.quiet;
    if (live !== this.bossOn) { this.bossOn = live; this.boss.classList.toggle('on', !!live); this.boss.classList.remove('told'); this.named = 4.5; if (live) { this.bname.textContent = (b.name || BOSS[b.k] || b.k).toUpperCase(); this.boss.classList.toggle('acts', b.acts === 3); this.lag = clamp(b.hp / b.max, 0, 1) || 0; } else if (b && b.hp <= 0) this.boss.style.setProperty('--hp', 0); }
    if (!live) return;
    if (this.named > 0 && (this.named -= dt) <= 0) this.boss.classList.add('told');   // he knows by now who that is, and the name lies over things he has to see
    const k = clamp(b.hp / b.max, 0, 1);
    // Whatever he takes off it leaves a nick at the end of the bar, and small shots add up to a twitch of all of it.
    if (k < this.nk && Math.abs(run.time - this.nt) > .08) { kick(this.boss, 'nick'); this.nt = run.time; } this.nk = k;
    if (k < this.bk - .002) { kick(this.boss, 'hit'); this.bk = k; } else if (k > this.bk) this.bk = k;
    this.lag = k > this.lag ? k : damp(this.lag, k, 3, dt);
    this.boss.style.setProperty('--hp', k); this.boss.style.setProperty('--lag', this.lag);
    // Health nobody can get at yet (b.lock, a share of the whole) is barred, with a padlock on it. b.held: you're down to it.
    const L = b.lock || 0; if (L !== this.lk) { this.lk = L; if (L) this.boss.style.setProperty('--lock', L); this.boss.classList.toggle('locked', L > 0); } if (!!b.held !== this.hd) this.boss.classList.toggle('held', this.hd = !!b.held);
  }
  // The titan's pulse. It is not yours.
  trace(run, dt) {
    const c = this.pulse, g = this.g, r = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r);
    if (!w) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.pts = new Float32Array(w).fill(0); this.x = 0; }
    const heat = run.heat, period = lerp(1.25, .3, clamp(heat / 3.8, 0, 1)), amp = lerp(.42, 1, clamp(heat / 3, 0, 1)), speed = w / 2.3;
    const steps = Math.min(w, Math.max(1, Math.round(speed * dt))), n = this.pts;
    for (let i = 0; i < steps; i++) {
      this.phase = (this.phase + dt / steps / period) % 1; const u = this.phase;
      const bump = (a, s) => Math.exp(-(((u - a) / s) ** 2));
      n[this.x] = amp * (.16 * bump(.2, .035) - .22 * bump(.355, .012) + 1 * bump(.385, .013) - .42 * bump(.42, .015) + .24 * bump(.62, .05)) + (heat > 3 ? (Math.random() - .5) * .16 : 0);
      this.x = (this.x + 1) % w;
    }
    g.clearRect(0, 0, w, h); g.lineWidth = 1.7 * r; g.lineJoin = 'bevel';
    const y = v => h * .68 - v * h * .62, gap = Math.round(w * .07), col = this.root.classList.contains('mutate') ? '255,79,216' : '185,255,60';
    for (const [a, b, o] of [[0, this.x, 1], [this.x + gap, w, .38]]) {
      if (b - a < 2) continue;
      g.strokeStyle = `rgba(${col},${o})`; g.beginPath(); for (let x = a; x < b; x++) x === a ? g.moveTo(x, y(n[x])) : g.lineTo(x, y(n[x])); g.stroke();
    }
    g.fillStyle = `rgb(${col})`; g.fillRect(this.x - 1.5 * r, y(n[(this.x + w - 1) % w]) - 2 * r, 4 * r, 4 * r);
  }
}
