import { DIAGNOSIS } from '../sim/run.js';

// One short line under the grade, about this climb and no other. Rarest thing first:
// whatever comes first here and has a line for this grade is what gets said.
const WHEN = {
  clean: t => t.hits === 0,
  boss1: t => t.tries === 1 && !t.two,     // two different bosses in one level (SEPSIS): nobody could tell which one is meant
  bossN: t => t.tries > 2 && !t.two,       // the try that won counts too
  many: t => t.deaths > 3,
  chain: t => t.chain >= 12,
  sore: t => t.hits >= 8,
  once: t => t.deaths === 1,
  fast: (t, par) => t.time <= par,
  slow: (t, par) => t.time > par * 2,
  whole: t => t.deaths === 0,
  same: (t, par, g, last) => last?.g === g,
  any: () => true,
};
// {deaths}, {hits}, {kills} and {tries} are filled in.
// The titan says them, about you, as about a complaint it has. "It" is you; at the boss (boss1, bossN) it's the boss.
export const LINES = {
  SPECK: {
    any: ['Did something happen?', 'I thought you were dust.', 'Were you there the whole time?'],
    many: ['Were there {deaths} of you?'],
    once: ['Something fell off. Was that you?'],
    whole: ['You got through. I did not notice.'],
    fast: ['Was that you, just now?'],
    slow: ['I had forgotten you were there.'],
    boss1: ['It usually takes longer.'],
    bossN: ['It enjoyed all {tries} of you.'],
    chain: ['Some of them had just woken up.'],
    same: ['Still a speck. Is that all right?'],
    sore: ['I hit you {hits} times. Sorry about that.'],
  },
  IRRITANT: {
    any: ['Is it supposed to itch?', 'It is only bad when you move.', 'I keep thinking about the spot.'],
    many: ['It went away {deaths} times. Never for long.'],
    once: ['It went away once. I was so pleased.'],
    whole: ['It did not go away at all.'],
    clean: ['I scratched. Where were you?'],
    fast: ['Could you go a little slower?'],
    slow: ['You could have asked for the way.'],
    boss1: ['It was not ready. Could you come back?'],
    bossN: ['{tries} tries. It has grown fond of you.'],
    chain: ['They were standing so close together.'],
    same: ['The same itch as before.'],
    sore: ['I hit you {hits} times. Sorry about that.'],
  },
  PATHOGEN: {
    any: ['It is worse in the evening.', 'Should somebody have a look at that?', 'I am sure it is nothing.'],
    many: ['You died {deaths} times. I feel worse.'],
    once: ['I thought that was the end of it.'],
    whole: ['Nothing I have seems to help.'],
    clean: ['I could not find you anywhere.'],
    fast: ['Is it meant to spread that fast?'],
    slow: ['It came on slowly.'],
    boss1: ['It works on everyone else.'],
    bossN: ['It nearly had you. It keeps saying so.'],
    chain: ['{kills} of them were fine this morning.'],
    same: ['No better. No worse.'],
  },
  PLAGUE: {
    any: ['I do not think I can walk this off.', 'How many of you are in there?', 'I may have to lie down.'],
    once: ['You died once. It did not help.'],
    whole: ['Are you supposed to be able to do that?'],
    clean: ['I tried everything. Did you notice?'],
    fast: ['I had only just noticed you.'],
    boss1: ['That was the best one I had.'],
    chain: ['There is nobody left to send.'],
    same: ['It has not gone away, then.'],
  },
};

// t: the tally (ui.js), par: the target time, g: the grade, last: { g, seen } from the level before.
// seen: the lines he's read lately, the newest last. None of them comes again while there's another that fits;
// after that, the one he read longest ago.
export function verdict(t, par, g, last) {
  const all = LINES[DIAGNOSIS[g]], seen = last?.seen || [], fits = Object.keys(WHEN).filter(k => all[k] && WHEN[k](t, par, g, last));
  for (const k of fits) { const free = all[k].filter(l => !seen.includes(l)); if (free.length) return free[Math.floor(Math.random() * free.length)]; }
  return fits.flatMap(k => all[k]).sort((a, b) => seen.indexOf(a) - seen.indexOf(b))[0] || '';
}
export const read = (last, g, line) => ({ g, seen: [...(last?.seen || []).filter(l => l !== line), line].slice(-12) });
export const filled = (line, t) => line.replace(/\{(\w+)\}/g, (_, k) => t[k] ?? '');
