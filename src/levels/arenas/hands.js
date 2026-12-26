import { Level } from '../kit.js';

// BOTH HANDS. One long flat shoulder, wide enough for a hand on either side, and a
// few shelves to get off the floor. Everything above it is the way out: the hands
// carry RIG straight up from the middle, past the jaw, to the mouth.
export function handsArena(L, y, looks = {}, turn = 0) {
  const deck = { look: looks.deck || 'plate' }, shelf = { look: looks.ledge || 'girder', loose: 99 }, gate = { slick: true, hp: 1e9, look: looks.gate || 'door' };
  const f = L.face(64, turn), map = { x0: f.x0, x1: f.x0 + 64, cx: f.x0 + 32, y, mouth: { x: f.x0 + 32, y: y + 45 } };
  f.ledge(-1, 11, y, y, deck); for (let x = 11; x < 53; x += 7) f.ledge(x, x + 7, y, y, { ...deck, loose: 99 });   // one floor, until they come for him: then it breaks away around him
  f.ledge(53, 65, y, y, deck);
  f.ledge(8, 14, y + 4.3, y + 4.3, shelf).ledge(27, 37, y + 4.3, y + 4.3, shelf).ledge(50, 56, y + 4.3, y + 4.3, shelf)
    .ledge(17.5, 24, y + 8.5, y + 8.5, shelf).ledge(40, 46.5, y + 8.5, y + 8.5, shelf).ledge(28.5, 35.5, y + 12.6, y + 12.6, shelf);
  f.block(3, y + 9, 4.5, y + 40, { ...gate, hands: 'left', drop: 9 }).block(60, y - 2, 65, y + 40, { slick: true, hp: 1e9, look: looks.wall || 'armor', hands: 'right' });
  f.item(11, y + 6.4, '?').item(53, y + 6.4, '?', { heal: 1 }).point(7, y)
    .wave([11, y - 3, 64, y + 40], [], { boss: 'hands', map });
  f.prop('jaw', 32, y + 45); L.exit = { x: map.cx, y };   // for the bots: this is as far as you walk
  return map;
}

// Just the fight, for pictures and bots.
export function handsLevel() {
  const L = new Level('hands', { title: 'BOTH HANDS', noTeach: true, theme: 'leg', gait: 8.5, start: { x: 14, y: 0 } });
  L.face(20, 0).block(-6, -8, 0, 22, { slick: true }).ledge(-1, 21, 0, 0, { look: 'plate' });
  handsArena(L, 0);
  return L;
}
