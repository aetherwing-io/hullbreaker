import { hand } from './hand.js';
import { macrophage } from './macrophage.js';
import { wyrm } from './wyrm.js';
import { face } from './face.js';
import { tenant } from './tenant.js';
import { hands } from './hands.js';
import { grip } from './grip.js';
import { duel } from '../foes/killer.js';

// A boss is { start(run, o) -> state, step(run, state, dt) }. State carries
// { hp, max, name, focus: {x, y, k}, view: extra metres of framing }. Its hittable
// pieces are ordinary foes made with run.addFoe('part', ...) and a shape().
export const BOSSES = { hand, macrophage, wyrm, face, tenant, hands, grip, killer: duel };
