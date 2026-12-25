import { itch } from './itch.js';
import { rash } from './rash.js';
import { nausea } from './nausea.js';
import { fever } from './fever.js';
import { chills } from './chills.js';
import { sepsis } from './sepsis.js';
import { shock } from './shock.js';
import { five } from './five.js';
import { handLevel } from './arenas/hand.js';
import { tenantLevel } from './arenas/tenant.js';
import { handsLevel } from './arenas/hands.js';
import { rails } from './kit.js';
import { FINALE } from '../core/finale.js';
export { FINALE };

const guarded = make => () => rails(make());
export const LEVELS = { itch: guarded(itch), rash: guarded(rash), nausea: guarded(nausea), fever: guarded(fever), chills: guarded(chills), sepsis: guarded(sepsis), shock, five, hand: handLevel, tenant: tenantLevel, hands: handsLevel };
export const ORDER = ['itch', 'rash', 'fever', 'chills', 'nausea', 'sepsis', ...(FINALE ? ['shock'] : [])];
