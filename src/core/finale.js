// The way from the ear through SHOCK to the morning, until it's everybody's: ?finale in the address, FINALE=1 for the
// tools, which have none. Without it the game ends as it always has. It keeps a save of its own meanwhile, a copy of
// the real one, because the real one mustn't hear of a level that the game without the switch doesn't know.
export const FINALE = typeof location === 'undefined' ? !!globalThis.process?.env?.FINALE : new URLSearchParams(location.search).has('finale');
const REAL = 'hullbreaker.titan.1';
export const KEY = FINALE ? REAL + '.finale' : REAL;
if (FINALE && typeof location !== 'undefined') try { if (!localStorage.getItem(KEY) && localStorage.getItem(REAL)) localStorage.setItem(KEY, localStorage.getItem(REAL)); } catch {}
