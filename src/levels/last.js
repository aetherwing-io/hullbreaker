// How it ends, in seconds. The view (view/ending.js) reads the same clock, run.ending.t, and
// everything you hear is an event from here. What falls when comes from sim/fall.js.
import { fall, FALL, LAST, LEGS } from '../sim/fall.js';
import { FINALE } from '../core/finale.js';

// shot: the trigger. white: nothing left to see. out: from outside, light in every seam. dark: two eyes go.
// ride: along the body, while its fire goes out. knee: still there. wide: from far away. dust, eye, morning, title.
export const AT = { gather: 0, shot: .5, hit: 1.15, white: 1.75, out: 3.1, oh: 5.3, dark: [6.2, 7.2], ride: 8.8, beats: [9.7, 13], knee: 14, wide: 16.2 };
// done: three seconds with the name alone, then any key counts (13.5 s was too long: "does it want a key?"). The picture and the song go on by themselves.
// Everything after the cut to the plain counts from there. The sounds do too: nobody else keeps these numbers.
for (const [k, s] of Object.entries({ eye: 27.2, small: 29.8, last: 34, morning: 38.6, title: 45.1, done: 48.3 })) AT[k] = AT.wide + s;
// Sound is slow, and he is far away. What you see down there you hear a second later.
export const LATE = 1;
// One way of coming down: when the far view opens, when the head hits, when the tail does, and the last blow of all.
const way = (q, wide) => { const F = fall(q), hit = k => F.hits.find(h => h.k === k)?.t; return { F, wide, head: wide + hit('skull'), tail: wide + (hit('tail') ?? -1.2), blow: wide + (hit('tail') ?? hit('skull')), dust: wide + (q.breaks.filter(b => b[0] > 0)[2]?.[0] ?? -1) }; };
export const ALL = way(FALL, AT.wide);
AT.snap = AT.wide + FALL.breaks[0][0]; AT.felt = AT.snap + LATE + 1.9; AT.wall = ALL.blow + 3.4;
// After SHOCK only the last leg is left. It joins the same clock, so that its last blow is this one's.
const late = way(LAST, 0); export const REST = way(LAST, ALL.blow - late.blow);
REST.felt = REST.wide + LAST.breaks.at(-1)[0] + LATE + 1.9;   // there it's the last one he feels

const heard = (K, q) => K.F.hits.filter(h => h.k !== 'tip' && h.t > 0).map(h => [K.wide + h.t + LATE, { leg: 'endLeg', pillar: 'endPillar', skull: 'endHead', nose: 'endNose', tail: 'endTail', spire: 'endSpire' }[h.k], { n: h.k === 'leg' ? q.breaks.findIndex(b => b[1] === h.i) : h.i, near: LEGS[h.i]?.near, v: h.v }]);
export const BEATS = [
  [AT.gather, 'endGather'], [AT.shot, 'endShot'], [AT.hit, 'endHit'], [AT.white, 'endWhite'], [AT.out, 'endOut'], [AT.oh, 'say', { id: 'end_1' }], ...AT.dark.map((t, n) => [t, 'endDark', { n }]).slice(FINALE ? 1 : 0), [AT.ride, 'endRide'],
  ...AT.beats.map((t, n) => [t, 'endBeat', { n, last: n === AT.beats.length - 1 }]), [AT.knee, 'endKnee'], [AT.wide, 'endWide'], [AT.felt, 'say', { id: 'end_felt' }], ...heard(ALL, FALL), [AT.wall, 'endHush'],
  [AT.eye - 2.7, 'endDust'], [AT.eye, 'endEye'], [AT.small, 'say', { id: 'end_small' }], [AT.last, 'endLast'], [AT.morning, 'endMorning'], [AT.title, 'endTitle'], [AT.done, 'endDone'],
].sort((a, b) => a[0] - b[0]);
const TAIL = [[REST.wide, 'endWide'], [REST.felt, 'say', { id: 'end_felt' }], ...heard(REST, LAST), ...BEATS.filter(b => b[0] >= AT.wall)].sort((a, b) => a[0] - b[0]);

// The whole of it, from the ear; or, after SHOCK, from the last leg.
export function begin(run, rest) {
  run.ending = { t: rest ? REST.wide : 0, n: 0, done: false, rest: !!rest }; run.p.vx = 0; run.titan.walk = false; run.shots.length = 0; run.bolts.length = 0;
}
const STILL = { x: 0, y: 0, aim: { x: 0, y: 1 } };
// One step of it. What it returns is what RIG's hands do.
export function ending(run, dt) {
  const e = run.ending, B = e.rest ? TAIL : BEATS, on = FINALE && !e.rest; if (!e.into) e.t += dt;
  // On the way through SHOCK this half ends when the middle eye has gone. The clock stops on that picture, and main.js cuts to the next level.
  // The top eye goes in there, under RIG's feet, and the lowest looks on to the end.
  if (on && !e.into && (e.t >= AT.ride || e.skip)) { e.t = Math.min(e.t, AT.ride); e.into = 'shock'; e.skip = false; }
  while (e.n < B.length && e.t >= B[e.n][0]) { const [, type, data] = B[e.n++]; run.emit(type, data || {}); }
  if (e.skip && !e.done) { if (e.t < AT.title) { e.t = AT.title; e.n = B.findIndex(b => b[1] === 'endTitle'); } else if (e.t > AT.title + 1.5) e.done = true; e.skip = false; }
  if (e.t > AT.done) e.done = true;
  const [x, y] = run.level.earAt || [run.p.x + 1, run.p.y + 1], dx = x - run.p.x, dy = y - run.p.y - 1.2, l = Math.hypot(dx, dy) || 1; STILL.aim.x = dx / l; STILL.aim.y = dy / l; return STILL;
}
