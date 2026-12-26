// Tops that look like floor to tools/lies.mjs and carry nobody: [x from, x to, y from, y to, ...]. Anything else is new, and red.
// OPEN: faults that wait for their repair, each with its backlog number. ACCEPTED: somebody has looked, and why it may stay.
// lies.mjs says when a place is no longer found. Then take it out: these lists only get shorter.
export const OPEN = {
};
export const ACCEPTED = {
  itch: [
    [65.4, 72.4, 32.6, 32.6, 'the dark torn edge of the wall behind'],
    [237.4, 238.5, 110.1, 110.1, 'a dark ledge behind the pillar'],
    [239.6, 252.6, 119.2, 119.2, 'the dark torn wall behind the plank bridges, no light edge; right at the limit of the test'],
    [291.6, 302.8, 138, 138, 'wall plates behind the walk line, no light edge'],
    [304.7, 308.3, 138, 138, 'wall plates behind the walk line, no light edge'],
    [423.7, 435.9, 164.6, 164.6, 'wall plates behind the walk line, no light edge'],
  ],
  rash: [
    [2.1, 38.9, 10.2, 10.2, 'the torn plate, bent up like a tin lid'],
    [98.9, 107.1, 27.4, 27.4, 'the hub of the wheel'],
    [155.9, 156.8, 81.1, 81.1, 'a tooth of the wheel'],
    [156.6, 158.2, 68.8, 68.8, 'the hub of the wheel'],
    [213.4, 220.1, 138.4, 138.4, 'the rim of the wheel'],
    [214.4, 221.8, 134.1, 134.1, 'spokes of the wheel'],
    [220.7, 229.8, 164.8, 164.8, 'a railing in the haze'],
    [291.6, 294.2, 260.4, 260.4, 'a bracket under the ledge'],
  ],
  nausea: [
    [11.8, 17.5, -0.2, -0.2, 'two barrels lying on a raft that carries'],
    [351, 351.9, 188.2, 188.2, 'the raised tip of the bow, half a metre above the deck he stands on'],
    [84.1, 95.4, 19.8, 19.8, 'the dark sill inside the tram'],
    [94.6, 96.7, 19.7, 19.7, 'the dark sill inside the tram'],
  ],
  shock: [
    [43.5, 46.1, -7.6, -7.6, 'torn shards at a gap, pointed'],
    [150.9, 152.7, -32.6, -30.6, 'torn shards and cables at a gap, pointed'],
    [178.4, 180, -27.3, -25.3, 'the top of a tower far above'],
    [279.9, 280.9, -72.9, -70.9, 'a piece of road that has let go, tipping as it falls'],
    [301.7, 302.8, -72.7, -70.7, 'torn shards and cables at a gap, pointed'],
    [302.2, 303.4, -74.2, -72.2, 'torn shards and cables at a gap, pointed'],
    [338.1, 340.8, -68.3, -66.3, 'the tip of a tower that has jammed halfway: a ramp, he is thrown off before it'],
    [481.9, 483, -109.5, -107.5, 'plates of the ribs that have let go, and what sits at the edge'],
    [511.4, 517.8, -109.2, -107.2, 'a rib his breath has torn off, already on its way up'],
    [522.7, 530.2, -111.8, -109.8, 'a rib his breath has torn off, already on its way up'],
    [554.1, 563.3, -106.6, -104.6, 'the crown of the second lung: it throws him'],
    [578.2, 579.2, -127.9, -125.9, 'torn shards and cables at a gap, pointed'],
    [617.3, 621.8, -134.2, -132.2, 'scales beside the plate he rides on'],
    [623.7, 626.3, -135.4, -133.4, 'the prow of the plate he rides on: he is kept back from it (SLAB.bow)'],
    [625.8, 630.7, -137.6, -135.6, 'scales beside the plate he rides on'],
  ],
  five: [
    [1, 2, 5, 6, 'the handle on the roof of the lift. The roof itself carries (five.js)'],
    [73.9, 78.3, 24.6, 24.6, 'what the hands hold on to: short, dark, 1.8 m back, and it must not carry'],
    [86.4, 87.6, 23.2, 23.2, 'the end of the road, seen round the corner'],
    [93, 125, 47, 51, 'the far edge of the real road, seen where it turns the corner'],
    [177.4, 178.5, 59.3, 59.3, 'the bent point of a torn end'],
    [278.5, 287.7, 102.5, 102.5, 'what the hands hold on to: short, dark, 1.8 m back, and it must not carry'],
    [323.3, 343.4, 130.2, 131.2, 'what the hands hold on to: short, dark, 1.8 m back, and it must not carry'],
    [351.3, 373.4, 136.6, 136.6, 'the pipe the five hold on to: lies flat against the face of a beam'],
    [358, 394.4, 136, 137, 'the pipe the five hold on to: lies flat against the face of a beam'],
  ],
  sepsis: [
    [36, 38, 34.1, 34.1, 'the round mouth of a fire pipe'],
    [76, 79, 41.5, 41.5, 'the round mouth of a fire pipe'],
    [306, 311, 175, 175, 'the closed lid of the first eye'],
    [315, 318, 189.5, 189.5, '3.2 m back in the wall, only seen across the corner'],
    [361, 367, 207.8, 207.8, 'the round lamp you shoot at'],
  ],
  fever: [
    [453.5, 454.6, 176, 176, 'the dark rim of a steam funnel under the bone'],
    [123.8, 127.2, 52.6, 52.6, 'the wind\'s pennant, orange, 2.4 m back'],
    [212.2, 215.4, 79.5, 79.5, 'the foot of the ring, seen round the corner'],
    [382.4, 385.1, 162.4, 162.4, 'a dark rib behind the way'],
  ],
  chills: [
    [428.6, 432.1, 177.7, 181.2, 'the top of an icicle in the well: it glows and comes down'],
    [-8.4, -1, 4.2, 4.2, 'the dark hub behind the start'],
    [166.5, 172.2, 45, 45, 'the slanted iron plate the icicles hang from'],
    [233.7, 236.1, 75.3, 75.3, 'the slanted iron cap of an icicle'],
    [348.6, 349.5, 121.6, 121.6, 'the slanted iron cap of an icicle'],
    [372.1, 373, 130.2, 130.2, 'a seam in the wall'],
  ],
  bite: [
    [34.3, 46.1, 13, 13.2, 'the round back of a louse sitting on the first shelf: the shelf a metre below carries'],
  ],
};
