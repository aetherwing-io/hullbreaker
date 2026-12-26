import { ORDER } from './index.js';

// The monsters, in the order he meets them. Each has its own climb in the save (ui/save.js).
//   levels  in their order; the first is where its climb starts
//   end     the level whose end beats it. null: its last level isn't built yet, so nobody can have beaten it
//   after   open to him once this one is down. Whoever has a climb in it already (by a link) may go on with it anyway
// The arenas belong to nobody: they're for testing, and nothing of them is kept.
export const BEASTS = [
  { id: 'titan', name: 'TITAN', levels: ORDER, end: ORDER[ORDER.length - 1] },
  { id: 'brittle', name: 'BRITTLE', levels: ['five'], end: null, after: 'titan' },
  { id: 'meal', name: '?', levels: [], end: null, after: 'titan' },   // a fin, so far, and no name. Nobody can climb it yet
];
export const FIRST = BEASTS[0].id;
export const beastOf = level => BEASTS.find(b => b.levels.includes(level)) || null;
