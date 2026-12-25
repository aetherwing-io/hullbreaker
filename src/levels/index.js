import { itch } from './itch.js';
import { rash } from './rash.js';
import { fever } from './fever.js';
import { sepsis } from './sepsis.js';
import { handLevel } from './arenas/hand.js';
import { rails } from './kit.js';

const guarded = make => () => rails(make());
export const LEVELS = { itch: guarded(itch), rash: guarded(rash), fever: guarded(fever), sepsis: guarded(sepsis), hand: handLevel };
export const ORDER = ['itch', 'rash', 'fever', 'sepsis'];
