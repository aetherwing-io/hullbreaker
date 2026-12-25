// The titan's measurements: where his joints are and where he stands. Pure numbers, for those who draw
// him (view/strider.js, view/fall.js) and for the one who works out how he comes down (sim/fall.js).
// Lengths are pixels of the painting (studio/beast). The front gear is the origin, x runs toward the head, y is up.
export const GROUND = -529;
export const ARM = { near: [208, 93], far: [358, 135] }, STRUT = [182, -230], TALL = 1107;   // the shoulders; from a gear to its pillar, and that one's height, unscaled
export const EYES = [[684, 145], [696, 57], [696, -22]], NECK = [500, 270];
// The near row. x, y: the gear. g: its scale, w: the pillar's width; how high it is follows from the ground.
export const ROW = [[0, 0, .446, .385], [-187, -40, .36, .31], [-330, -75, .33, .285], [-475, -120, .3, .255], [-615, -160, .265, .235]].map(([x, y, g, w], k) => ({ x, y, g, w, ground: GROUND, late: k * .2, haze: 0 }));
export const BEHIND = ROW.slice(0, 4).map((q, k) => ({ x: q.x - 98 + k * 8, y: q.y - 30, g: q.g * .8, w: q.w * .8, ground: GROUND + 30, late: k * .2 + .5, haze: .3, behind: true }));
