# Guns and rings

RIG's gun holds two halves, and the gun is whatever they make together: four kinds, fourteen guns, no menu. The table of all of them and the rules of a ring are in [DESIGN.md](../DESIGN.md). The owner played for days without understanding this, and nobody had asked. So it's taught by doing now, in ITCH's first two minutes, and it's worth asking every newcomer: "How does your gun work?"

## How it's built
| file | what |
|---|---|
| `src/sim/guns/index.js` | the contract, all guns and shots by their key: `R`, `RA`, `SB` ... always in the order R A S B |
| `rivet.js`, `arc.js`, `seek.js`, `burn.js` | the plain ones. `fused.js`: the ten made of two |
| `kit.js` | what they share: `within`, `touches`, `due` (one bite per enemy every so often), `nip`, `flinch`, `fair` (may a shot that picks its own target pick this one?) |
| `src/sim/cells.js` | rings: floating, changing, taking, dropping |
| `src/sim/lock.js` | the gate with a ring for its lock |

A gun is `{ name, els, fire(run, g, dt, hold, muzzle) }`, called every step. A kind of shot is `{ step?, hit?, wall?, end? }`. `run.gun` starts new whenever the halves change, so nothing in it may be needed later.

## Rules, and why
- **A pair is never clearly worse than its plain halves**, at any range they reach. Otherwise picking something up is a punishment.
- **What finds its own way hits a little less hard** than what you aim. Aiming has to pay.
- **Nothing of ours hangs in the air.** It sticks in something or it falls. The owner saw at once that nails were stuck in nothing.
- **Every gun hurts every enemy and opens every wall**, or somebody stands there with the wrong one and can't go on. `hits.mjs` and `walls.mjs` check that. But a gun that takes four seconds to do anything to a wall is as good as one that never does: a newcomer held FIREFLIES at a lump for half a second at a time and gave up. `walls.mjs` has a time limit since.
- **What he aims at is what he means.** Guns that pick their own target leave walls alone, because the first levels got harder without that. But if there's nobody in sight to shoot at and he aims at or just beside something that can be shot down, up to 6 m away, they take that.
- **No gun is taken away in passing.** With both halves full he has to press down in the ring. Four times in one climb a player lost the gun they liked by running through one.
- **A ring changes when it's shot, but not under his nose**: from three metres off, or half a second before he touches it, it stays what it is.
- **Put the ring just before its occasion.** People go back for a gun if they've just seen what it's for: NAILBOMB's bubble hangs before a heap of crabs, SUNLANCE's before a row. It's cheaper than any change to the gun. (An opinion so far, from few players: `guns.txt` in a newcomer's folder will show whether it's true.)
- **RIG and incoming fire read first.** Our own shots stay thin and bright; bloom does the rest. If a shot covers half the screen, nobody can see what's coming back.
- **The key appears only where it works.** A hint that names a key which then does nothing is worse than none.

## Try it
```
node tools/guns.mjs [key ...]     every gun on a bench: damage near, far, into a crowd, and the rules above
node tools/range.mjs [key ...]    the same guns in a person's hands, against things that move
node tools/hits.mjs               every gun at every enemy: does anything crash?
node tools/walls.mjs [level]      every gun at every wall
```
Run the first two before and after. The saw did no damage at all fourteen metres away. Nobody had measured it until the owner said they often couldn't shoot at things with it.

Then look at it from barrel to hit, in close-up strips (`look.mjs`). The one shot at the end of the game was calculated correctly and never drawn, and four films of it had been made before a newcomer noticed.
