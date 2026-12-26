# Bosses

A boss is the monster itself noticing you. It does what its body would do, on a scale that makes RIG small, and it's readable: somebody who has never seen it knows after two tries what hit them and where to shoot.

## A new one
`src/sim/bosses/<name>.js` with `{ start(run, o) -> b, step(run, b, dt) }`, registered in `bosses/index.js`; its body in `src/view/bosses/`. A wave with `boss: '<name>'` starts it.

- `b` carries `hp`, `max`, `name` (they make the bar), `view` (metres of extra picture), `focus: { x, y, k }` (where the picture leans).
- What can be hit are ordinary enemies: `run.addFoe('part', x, y, { weak: true, shape })`. Armor is a part too, with `armor: true`, so that shots ring on it instead of passing through.
- Floors it moves by hand: `run.T.addDriven('floor', { ... })`, then `run.T.place(...)` every step. RIG rides them.
- `run.arenaKill = y` fixes how far down a fall is caught. `run.beaten` is true while it's dying: from then on nothing hurts RIG, so a tie goes to the player.
- What should survive a death (a phase already reached) goes into `run.flags`.

## Two numbers before you build a phase
1. **Seconds of notice**: from seeing the blow to being hit, measured from where players really stand.
2. **The longest stretch in which nothing they do has an effect.**

The Wyrm's ride was planned for the middle of its back. Everybody runs to the head, and there it was .4 s of notice instead of 2. And the one thing everybody does up there, shooting forward, did nothing for 15 s.

Check both with a small script that plays the phase from every spot in three ways: do nothing, do what you intended, do what everybody does anyway. Hits from bots won't show it: ours can't duck, they ran into every rib, and the averages still looked fine.

## Rules, and why
- **Orange glow: it's about to strike there. A soft green light: shoot here.** A mark that fills on the floor: something lands when it's full. (That green says both "immune system" and "shoot here" is an open question, hb-700.) The Hand's lights are the model, and they're closed: the owner likes them as they are.
- **The bar always answers.** Whoever hits something and sees nothing move thinks it can't be hurt. The Macrophage's bar once stopped at 60 and healed, and the same newcomer stumbled over it twice.
- **Whatever takes no damage looks like it.** In THE HAND's chase the bar was locked while the screen said DOUBLE DAMAGE, HIT THEM. In BOTH HANDS a newcomer shot for 13 s at something that couldn't be hurt, and nothing told them.
- **No safe spot, nothing endless.** Twice the Face had a place to stand where nothing came, and once a pupil that never closed. Bots had fought it twenty times and looked healthy; a newcomer found it 17 minutes after it was online. Play it yourself and stand still in every corner.
- **What it does has an answer.** If the player has to duck, jump on or let go, a hint may say so the first time.
- **Everything he needs can be reached while its walls are up**, gun cells included.
- **Its limbs bend the way limbs bend.** Eighty-five in a hundred finger joints were once impossible. The owner saw it at a glance, bots and tests never did.
- **Shots stay visible.** Whatever hangs nearer to the camera than RIG covers his shots and the sparks where they hit: 74 % of the hits on THE HAND were hidden, and it was the owner who noticed. Bots read the health, not the picture. So `front: 15` in its view from the start, then `node tools/covered.mjs <boss>`. Above about 5 %, look at the pictures it makes. The exception is a place one shouldn't see into, like the inside of the Macrophage's mouth.
- **When it's over, it's over.** The screen is clear, nothing new comes, and the way on is lit ([levels](levels.md)).

## Tell the bot what a player can see
Without this, bots know nothing about your boss and their numbers mean nothing.

- `danger(run, b, x, y, t)`: how dangerous is (x, y) in `t` seconds (0 to about 1.6), from 0 to 1. **Only what's already showing**, nothing before its warning starts, or the bot cheats for you. It's called thousands of times a second: no events, no `run.rng`, no writing. A level can have one too, for hazards that belong to nobody.
- `stand(run, b)`: where a sensible player would be now, `{ x, y }` or null.

## Try it
`node tools/bot.mjs <arena> --human average --wander tells --seeds 10` is somebody who doesn't know it; compare with `--human average` alone. The rooms are `hand`, `hands` and `tenant`, for others use the level with `--at x,y`. Then a newcomer, starting one scene earlier: everybody who was set down in front of a boss missed what goes wrong on the way there and out again.
`run.flags.ktAt = 2` or `3` starts Killer T's duel at that part, for pictures.
