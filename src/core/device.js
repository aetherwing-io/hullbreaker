// A tablet has a fraction of the memory of a desk: half-size pictures there (view/materials.js) and smaller sounds (audio/sound.js).
// One test for both. An iPad with a keyboard or a trackpad says it has a mouse, so the touch points count too. ?small forces it.
const G = globalThis, nav = G.navigator;
export const SMALL = /[?&]small\b/.test(G.location?.search || '') || !!G.matchMedia?.('(pointer: coarse)').matches || nav?.maxTouchPoints > 1 && /Mac|iP/.test(nav.platform);
