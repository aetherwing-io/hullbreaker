// THE MEAL has no door yet: only its address (?level=bite) opens it, and nobody else loads anything of it, neither code nor pictures.
// Node has no address and gets it always, so every test that goes through all levels goes through this one too. The day it gets a door: true.
export const MEAL = !globalThis.location || /[?&]level=bite(&|$)/.test(globalThis.location.search);
