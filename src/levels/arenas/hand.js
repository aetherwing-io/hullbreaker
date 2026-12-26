import { Level } from '../kit.js';

// THE HAND. Four faces, twenty metres of climb. Everything you stand on until
// the last deck is loose (hp: 1): the hand tears it up behind you.
export function handArena(L, y) {
  const loose = { hp: 1 }, deck = { look: 'plate', hp: 1 }, rib = { look: 'rib', hp: 1 };
  const map = { y, faces: [], safe: [] };
  const face = (w, turn, yy) => { const f = L.face(w, turn), q = { x0: f.x0, x1: f.x0 + w, w, y: yy }; map.faces.push(q); return f; };
  const strip = (f, x0, x1, yy, n) => { for (let i = 0; i < n; i++) f.ledge(x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n, yy, yy, deck); };

  // A. Scratch. A wide deck, seven perches, a gate that drops behind you, and
  // one ahead that only the hand can open.
  let f = face(46, 60, y);
  f.ledge(-1, 4.6, y, y, { look: 'plate' }); strip(f, 4.6, 46, y, 7);
  f.block(2.4, y + 8.6, 4.2, y + 46, { slick: true, hp: 1e9, look: 'door', hand: 'left' })
    .block(41.6, y, 43.4, y + 38, { slick: true, hp: 1e9, look: 'door', hand: 'right' })
    .ledge(7, 12.6, y + 4.3, y + 4.3, loose).ledge(17, 23, y + 4.3, y + 4.3, loose).ledge(28, 34, y + 4.3, y + 4.3, loose)
    .ledge(36.2, 41, y + 4.1, y + 4.1, loose).ledge(12, 17.6, y + 8.5, y + 8.5, loose).ledge(23.5, 29, y + 8.5, y + 8.5, loose).ledge(34.4, 39.6, y + 8.3, y + 8.3, loose)
    .point(6.4, y).item(14.8, y + 10.6, '?').item(36.6, y + 10.4, '?', { heal: 1 })
    .wave([10.5, y - 3, 60, y + 60], [], { boss: 'hand', map });
  armor(f, 46, y, 12);

  // B and C. The rake. Always climbing, never more than one jump of thought.
  const climb = (f, y) => {
    strip(f, 0, 9.4, y, 2);
    f.ledge(9.4, 16, y, y + 3, deck).ledge(17.8, 24.4, y + 5, y + 5, loose).ledge(26.6, 32, y + 7.4, y + 8, rib).ledge(33.8, 40, y + 10, y + 10, deck);
    map.safe.push([f.x0 + 4, y], [f.x0 + 12.5, y + 1.6], [f.x0 + 21.5, y + 5], [f.x0 + 29, y + 7.8], [f.x0 + 37, y + 10]);
  };
  f = face(40, 60, y); climb(f, y); armor(f, 40, y + 5, 11);
  f.item(29.4, y + 11, '?');
  f = face(40, 60, y + 10); climb(f, y + 10); armor(f, 40, y + 15, 11);

  // D. Pinch. The first stretch goes like the rest; then the deck is bolted down.
  const d = y + 20;
  f = face(74, 0, d); strip(f, 0, 21, d, 4); armor(f, 24, d - 1, 11);
  f.ledge(21, 38, d, d, { look: 'plate' }).ledge(38, 54, d, d, { look: 'plate' }).ledge(54, 75, d, d, { look: 'plate' })
    .ledge(25, 31, d + 4.4).ledge(50, 56, d + 4.4).ledge(37, 44, d + 8.6).ledge(24, 30, d + 12.8).ledge(50, 57, d + 12.8)
    .block(64, d, 66, d + 15, { slick: true, hp: 1e9, look: 'door', hand: 'knee' }).block(64, d + 15, 75, d + 40, { slick: true }).block(73, d, 75, d + 15, { slick: true })
    .block(66.8, d, 68.2, d + 14.6, { slick: true, hp: 1e9, look: 'none', hand: 'door' })
    .item(28, d + 6.6, '?').item(53, d + 15, '?', { heal: 1 })
    .prop('kneeDoor', 68.5, d);
  // Over the threshold and he goes on by himself, behind the near wall, and the door comes down after him (sim/leave.js).
  map.exit = f.x0 + 67.6; L.exit = { x: f.x0 + 68.6, y: d, how: 'past', to: f.x0 + 72.2, look: f.x0 + 66 }; map.safe.push([f.x0 + 8, d], [f.x0 + 18, d], [f.x0 + 30, d], [f.x0 + 38, d]);
}
// Loose plates over the hull for the claws to peel. Drawn by view/bosses/hand.js.
function armor(f, w, y, h) {
  for (let i = 0; i * 8.4 < w - 7; i++) for (let k = 0; k < 2; k++) f.prop('handPlate', 5.6 + i * 8.4 + (k ? 2.6 : 0), y + 3 + k * (h * .62), { w: 7.6, h: 6.4, n: i * 2 + k });
}

// A short level of just this, for pictures and bots.
export function handLevel() {
  const L = new Level('hand', { title: 'THE HAND', noTeach: true, theme: 'leg', gait: 8.5, start: { x: 16, y: 0 } });
  L.face(20, 60).block(-6, -8, 0, 22, { slick: true }).ledge(-1, 21, 0, 0, { look: 'plate' });
  handArena(L, 0);
  return L;
}
