import { Level } from '../kit.js';

// THE TENANT. A bank, a drowned ferry you walk across, and a sunken road in ten
// slabs. The ferry stands up. Later the road breaks and you're on islands.
//   x (from the face's left edge): bank 0..6, slabs 7..53, bank 53.4..60; the two
//   slabs that break away (3 and 6) are narrow, so the holes they leave are kind
// y is the height of the road; the acid lies ACID below it.
export const ACID = 2.2, DEEP = 7, SLABS = [7, 11.85, 16.7, 21.55, 25.15, 30, 34.85, 38.45, 43.3, 48.15, 53];   // six of the slabs wait under the ferry
export function tenantArena(L, y, turn = 0, o = {}) {
  const f = L.face(60, turn, o), map = { x0: f.x0, y, w: 60, acid: y - ACID, exit: f.x0 + 57 };
  f.ledge(-1, 6.6, y, y, { look: 'plate' }).ledge(53.4, 61, y, y, { look: 'plate' })
    .ledge(6.4, 31.4, y, y, { look: 'none', loose: 99, ten: 'deck' })                     // the ferry and its gangplank, before anybody knows
    .ledge(13.8, 26.2, y + 3.8, y + 3.8, { look: 'none', loose: 99, ten: 'roof' });               // and the white canopy on top (HULL.roof)
  for (let i = 0; i < 10; i++) f.ledge(SLABS[i], SLABS[i + 1], y - (i < 6 ? DEEP : 0), y - (i < 6 ? DEEP : 0), { look: 'plate', loose: 99, slab: i });
  f.block(4.8, y + 14, 6.2, y + 44, { slick: true, loose: 99, look: 'tenGate', ten: 'left' })
    .block(53.8, y - 2, 55.2, y + 30, { slick: true, loose: 99, look: 'tenGate', ten: 'right' })
    .point(2.6, y).item(10, y + 4.6, '?').item(50.4, y + 4.6, '?', { heal: 1 })
    .prop('tenant', 0, y, { map })
    .wave([17.5, y - 3, 60, y + 40], [], { boss: 'tenant', map });
  return map;
}

// Just the fight, for pictures and bots.
export function tenantLevel() {
  const L = new Level('tenant', { title: 'THE TENANT', noTeach: true, theme: 'lair', gait: 0, start: { x: 10, y: 0 } });
  L.face(16, 0).block(-6, -8, 0, 40, { slick: true }).ledge(-1, 17, 0, 0, { look: 'plate' });
  const map = tenantArena(L, 0); L.exit = { x: map.exit, y: 0 };
  L.step = run => { run.tide ||= { y: map.acid, v: 0, max: map.acid }; };
  return L;
}
