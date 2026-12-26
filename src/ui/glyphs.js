import { save } from './save.js';

// Pictures of the controls: single keys for prompts, and one drawing per scheme.
const S = (box, body, cls = '') => `<svg viewBox="${box}" class="${cls}" aria-hidden="true">${body}</svg>`;
const key = (t, w = '') => `<kbd class="key ${w}">${t}</kbd>`;
const arrow = r => `<svg viewBox="0 0 24 24" style="transform:rotate(${r}deg)"><path d="M12 4l8 9h-5v7H9v-7H4z"/></svg>`;
const mouse = b => S('0 0 40 56', `<path class="ln" d="M12 2h16l10 10v32L28 54H12L2 44V12z"/><path class="${b === 'l' ? 'on' : 'off'}" d="M12 4.500h6.500V22H4.500V13z"/><path class="${b === 'r' ? 'on' : 'off'}" d="M28 4.500h-6.500V22h14v-9z"/>`, 'mouse');
const face = { // pad face buttons
  xb: ['A', 'B', 'X', 'Y'].map(t => `<b>${t}</b>`),
  ps: ['<path d="M7 7l10 10M17 7L7 17"/>', '<circle cx="12" cy="12" r="6"/>', '<path d="M6.500 6.500h11v11h-11z"/>', '<path d="M12 6l7 12H5z"/>'].map(p => `<svg viewBox="0 0 24 24" class="st">${p}</svg>`),
};
const pad = (i, kind) => `<kbd class="pad">${face[kind][i]}</kbd>`;
const stick = `<kbd class="pad"><svg viewBox="0 0 24 24"><path d="M12 1l4 5H8zM12 23l4-5H8zM1 12l5-4v8zM23 12l-5-4v8z"/><path d="M9 7.500h6l1.500 1.500v6L15 16.500H9L7.500 15V9z"/></svg></kbd>`;
const THUMBSTICK = '<kbd class="pad"><svg viewBox="0 0 24 24"><path d="M7 1.500h10L22.500 7v10L17 22.500H7L1.500 17V7zM8 4L4 8v8l4 4h8l4-4V8l-4-4z" fill-rule="evenodd"/><path d="M12.500 7.500h4L19 10v4l-2.500 2.500h-4L10 14v-4z"/></svg></kbd>';

// Marks shared by the touch buttons and the touch drawing.
export const ICON = {
  jump: S('0 0 48 48', '<path d="M24 6l15 15-5 5L24 16 14 26l-5-5zM24 21l15 15-5 5-10-10-10 10-5-5z"/>'),
  dash: S('0 0 48 48', '<path d="M42 24L27 39l-5-5 10-10-10-10 5-5zM27 24L12 39l-5-5 10-10L7 14l5-5z"/>'),
  purge: S('0 0 48 48', '<path d="M24 2l4 11 9-7-3 11 12 1-10 6 10 6-12 1 3 11-9-7-4 11-4-11-9 7 3-11-12-1 10-6-10-6 12-1-3-11 9 7z"/>'),
  fire: S('0 0 48 48', '<path d="M21 3h6v10h-6zM21 35h6v10h-6zM3 21h10v6H3zM35 21h10v6H35zM20 20h8v8h-8z"/>'),
  pause: S('0 0 48 48', '<path d="M13 9h8v30h-8zM27 9h8v30h-8z"/>'),
};

const MAP = {
  mouse: { move: [key('W'), key('A'), key('S'), key('D')].join(''), up: key('W'), down: key('S'), left: key('A'), right: key('D'), aim: mouse(), fire: mouse('l'), jump: key('SPACE', 'wide'), dash: key('SHIFT', 'mid'), purge: key('E') },
  keys: { move: [270, 0, 180, 90].map(r => key(arrow(r))).join(''), up: key(arrow(0)), down: key(arrow(180)), left: key(arrow(270)), right: key(arrow(90)), fire: key('X'), jump: key('Z'), dash: key('C'), purge: key('V') },
};
export function glyph(input, a) {
  const s = input.scheme;
  if (s === 'pad') { const k = input.padKind; return { move: stick, up: stick, down: stick, left: stick, right: stick, aim: stick, jump: pad(0, k), ok: pad(0, k), dash: pad(1, k), back: pad(1, k), fire: pad(2, k), purge: pad(3, k), pause: '<kbd class="pad"><b>≡</b></kbd>' }[a] || ''; }
  if (s === 'touch') return ICON[a] ? `<kbd class="pad">${ICON[a]}</kbd>` : '';
  if (a === 'ok') return s === 'mouse' ? mouse('l') : key('ENTER', 'mid');
  if (a === 'back' || a === 'pause') return key('ESC', 'mid');
  return MAP[s]?.[a] || '';
}
// An arrow for which way to push a stick.
export const turn = deg => `<svg class="way" viewBox="0 0 24 24" style="transform:rotate(${deg}deg)"><path d="M12 2l9 10h-5.500v10h-7V12H3z"/></svg>`;

// Our lettering has a plus the size of a crumb.
export const SIGN = { plus: '<svg class="sg" viewBox="0 0 12 12"><path d="M4.800 1h2.400v3.800H11v2.400H7.200V11H4.800V7.200H1V4.800h3.800z"/></svg>', is: '<svg class="sg" viewBox="0 0 12 12"><path d="M1.500 2.800h9v2.400h-9zM1.500 6.800h9v2.400h-9z"/></svg>' };
const PLUS = `<i>${SIGN.plus}</i>`, THEN = '<i class="then">THEN</i>';
const ways = input => { const s = input.scheme, touch = s === 'touch', to = { up: 0, right: 90, down: 180 }; return a => (touch || s === 'pad' ? (touch ? THUMBSTICK : stick) + turn(to[a]) : glyph(input, a)); };
// What's new since he last climbed: name, what to press, three words, and RIG doing it.
export function news(input) {
  const touch = input.scheme === 'touch', g = a => glyph(input, a), d = ways(input);
  return `<div class="news">${[
    ['SLIDE', d('down'), 'WHILE YOU RUN'], ['LONG JUMP', g('dash') + THEN + g('jump'), 'OR OUT OF A SLIDE'], ['WALL RUN', d('right') + PLUS + g('jump'), 'INTO THE WALL'],
    ['DIVE', touch ? g('fire') + turn(180) : d('down') + PLUS + g('dash'), touch ? 'FLICK DOWN IN THE AIR' : 'IN THE AIR'], ['CATCH AN EDGE', d('right'), 'JUST HOLD ON'],
  ].map(([n, k, w], i) => `<div><i class="clip" style="background-image:url(art/ui/moves.webp);--n:${i}"></i><span><b>${n}</b><span class="k">${k}</span><em>${w}</em></span></div>`).join('')}</div>`;
}
// Everything RIG can do, for whoever looks it up. Name, what to press, and when.
export function moves(input) {
  const s = input.scheme, touch = s === 'touch', g = a => glyph(input, a), d = ways(input);
  const aim = touch ? g('fire') : s === 'mouse' ? mouse('l') : g('fire');
  return `<dl class="moves">${[
    ['RUN', touch ? THUMBSTICK : s === 'pad' ? stick : g('left') + g('right'), ''], ['FIRE', aim, touch ? 'DRAG TO AIM' : s === 'mouse' ? 'POINT TO AIM' : s === 'pad' ? 'RIGHT STICK AIMS AND FIRES' : 'THE ARROWS AIM'],
    ['SHOOT DOWN', d('down') + PLUS + aim, 'IN THE AIR'], ['JUMP', g('jump'), 'AGAIN IN THE AIR'], ['CLIMB', d('up'), 'AT A WALL OR LADDER'], ['DROP DOWN', d('down') + PLUS + g('jump'), 'THROUGH A THIN FLOOR'], ['DASH', g('dash'), 'UNTOUCHABLE WHILE IT LASTS'],
    ['SLIDE', d('down'), 'WHILE RUNNING'], ['LONG JUMP', g('dash') + THEN + g('jump'), 'OR SLIDE, THEN JUMP'], ['DIVE', touch ? g('fire') + turn(180) : d('down') + PLUS + g('dash'), touch ? 'FLICK DOWN IN THE AIR' : 'IN THE AIR'], ['WALL RUN', d('right') + PLUS + g('jump'), 'INTO A WALL'],
    ['CATCH AN EDGE', d('right'), 'HOLD TOWARDS IT'], ['THROW CELL', g('purge'), 'WITH TWO CELLS'],
  ].map(([n, k, w]) => `<dt>${n}</dt><dd class="k">${k}</dd><dd>${w}</dd>`).join('')}</dl>`;
}
export const press = input => ({ touch: 'TAP', mouse: 'CLICK' })[input.scheme] || 'PRESS';

// One line of controls for the title.
export function line(input) {
  const w = { touch: [['move', 'MOVE'], ['fire', 'DRAG TO AIM'], ['jump', 'JUMP'], ['dash', 'DASH']], mouse: [['move', 'MOVE'], ['aim', 'AIM'], ['fire', 'FIRE'], ['jump', 'JUMP'], ['dash', 'DASH']] }[input.scheme] || [['move', 'MOVE'], ['fire', 'FIRE'], ['jump', 'JUMP'], ['dash', 'DASH']];
  return w.map(([a, t]) => { const g = a === 'move' && input.scheme === 'touch' ? THUMBSTICK : glyph(input, a); return `<span>${g}${t}</span>`; }).join('');
}

// The whole scheme as a drawing, for the pause sheet.
export function picture(input) {
  const s = input.scheme, note = (a, t) => `<span class="n">${glyph(input, a)}<em>${t}</em></span>`, drop = `<span class="n">${glyph(input, 'down')}${glyph(input, 'jump')}<em>DROP DOWN</em></span>`;
  if (s === 'mouse') return `<div class="pic pm"><div class="wasd"><kbd class="key k1">W</kbd><kbd class="key k2">A</kbd><kbd class="key k3">S</kbd><kbd class="key k4">D</kbd><em>MOVE, CLIMB</em></div><div class="col">${note('jump', 'JUMP, AGAIN IN AIR')}${drop}${note('dash', 'DASH')}${note('purge', 'THROW A CELL, AS A BOMB')}</div><div class="big">${mouse('l')}<em>AIM, FIRE</em></div></div>`;
  if (s === 'keys') return `<div class="pic pm"><div class="wasd"><kbd class="key k1">${arrow(0)}</kbd><kbd class="key k2">${arrow(270)}</kbd><kbd class="key k3">${arrow(180)}</kbd><kbd class="key k4">${arrow(90)}</kbd><em>MOVE, CLIMB, AIM</em></div><div class="col">${note('jump', 'JUMP, AGAIN IN AIR')}${drop}${note('fire', 'FIRE')}${note('dash', 'DASH')}${note('purge', 'THROW A CELL, AS A BOMB')}</div></div>`;
  const t = (x, y, w, a = 'start') => `<text x="${x}" y="${y}" text-anchor="${a}">${w}</text>`, ln = d => `<path class="lead" d="${d}"/>`;
  if (s === 'pad') {
    const k = input.padKind === 'ps' ? ['✕', '○', '□', '△'] : ['A', 'B', 'X', 'Y'], c = [[430, 172], [462, 140], [398, 140], [430, 108]];
    return S('0 0 620 300', `<path class="ln" d="M170 66h64l14 16h124l14-16h64l44 40 34 126-26 30h-36l-52-62H206l-52 62h-36l-26-30 34-126z"/>
      <path class="ln" d="M170 122l14-14h28l14 14v28l-14 14h-28l-14-14z"/><path class="on" d="M184 128l8-8h12l8 8v14l-8 8h-12l-8-8z"/><path class="ln" d="M330 200l10-10h22l10 10v20l-10 10h-22l-10-10z"/>
      ${c.map(([x, y], i) => `<path class="${i === 0 ? 'on' : 'ln'}" d="M${x - 14} ${y - 6}l8-8h12l8 8v12l-8 8h-12l-8-8z"/>`).join('')}
      ${ln('M198 108V30h-60')}${t(130, 35, 'MOVE, CLIMB, AIM', 'end')}${ln('M444 172h88')}${t(538, 177, 'JUMP')}${ln('M476 140h56')}${t(538, 145, 'DASH')}${ln('M430 94V30h102')}${t(538, 35, 'THROW CELL')}${ln('M398 126V52h134')}${t(538, 57, 'FIRE')}${ln('M351 230v44h181')}${t(538, 279, 'AIM AND FIRE')}
      ${c.map(([x, y], i) => `<text class="in" x="${x}" y="${y + 5}" text-anchor="middle">${k[i]}</text>`).join('')}`, 'pic');
  }
  const b = (x, y, r, a) => `<path class="ln" d="M${x - r} ${y - r * .45}l${r * .55} ${-r * .55}h${r * .9}l${r * .55} ${r * .55}v${r * .9}l${-r * .55} ${r * .55}h${-r * .9}l${-r * .55} ${-r * .55}z"/><svg x="${x - r * .5}" y="${y - r * .5}" width="${r}" height="${r}" viewBox="0 0 48 48" class="fill">${ICON[a].replace(/<\/?svg[^>]*>/g, '')}</svg>`;
  // Two thumbs on a tablet, or its mirror.
  const L = save.set.lefty, X = x => (L ? 620 - x : x), way = a => (L ? { start: 'end', end: 'start' }[a] || a : a), T = (x, y, w, a = 'middle') => t(X(x), y, w, way(a)), O = (x, y, r, on) => `<path class="${on ? 'on' : 'ln'}" d="M${X(x) - r} ${y - r * .42}l${r * .58} ${-r * .58}h${r * .84}l${r * .58} ${r * .58}v${r * .84}l${-r * .58} ${r * .58}h${-r * .84}l${-r * .58} ${-r * .58}z"/>`, I = (x, y, r, a) => `${O(x, y, r)}<svg x="${X(x) - r * .5}" y="${y - r * .5}" width="${r}" height="${r}" class="in">${ICON[a]}</svg>`;
  return S('0 0 620 300', `<path class="ln" d="M40 14h540l20 20v190l-20 20H40l-20-20V34z"/>${O(112, 138, 38)}${O(126, 128, 17, true)}${T(112, 200, 'MOVE, CLIMB')}${T(112, 220, 'FLICK UP: JUMP')}
    ${O(470, 74, 34)}${O(492, 58, 14, true)}${T(424, 64, 'DRAG:', 'end')}${T(424, 84, 'AIM, FIRE', 'end')}${I(512, 156, 32, 'jump')}${T(512, 214, 'JUMP')}${I(434, 164, 23, 'dash')}${T(434, 214, 'DASH')}${I(372, 134, 20, 'purge')}${T(362, 178, 'THROW')}
    ${t(310, 270, 'PRESS JUMP AND DRAG: AIM IN THE AIR', 'middle')}${t(310, 294, 'FLICK: DASH THAT WAY', 'middle')}`, 'pic');
}
