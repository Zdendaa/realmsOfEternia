# C.5 design: noise and the sleeping dragon (save v5)

_Written 2026-12-12, for review before any code. Builds on [phase-9c-plan.md](phase-9c-plan.md) (section 3, C.5) and the decisions of 2026-12-11: the loudest digger is the target, the dragon returns to sleep, cave ore stays infinite._

## 1. What the player sees happen

Mines in the cave are noisy. Enough noise for long enough and the dragon wakes, goes for the Town Hall of whoever dug loudest, burns what it meets, and after a while (or when its time is up) walks home and sleeps again with the noise spent. Killing it pays a hoard and ends the danger for good. Nothing in this slice makes a match winnable or losable by itself: a rampage is capped (section 5).

## 2. State (all optional, absent on every map without a lair)

```ts
// GameState.cave?  (set only when map.cave.lair exists)
interface CaveState {
  /** Noise of the whole cave, integer. Public (the omen meter). */
  noise: number;
  /** Each digger's own share, integer. A viewer sees only their own. */
  byPlayer: Readonly<Record<PlayerId, number>>;
  dragonId: EntityId;
  dragon:
    | { mode: 'asleep'; stir: number } // stir: ticks the noise has stayed over the wake level
    | { mode: 'awake'; target: PlayerId; since: number; quietSince: number | null }
    | { mode: 'returning' }
    | { mode: 'slain'; by: PlayerId | null; at: number };
}
```

- `MapDefinition.cave.lair?: { x, z }` is the new optional map field; The Deep sets it to the chamber (-19, 19). `createInitialState` spawns the dragon there (after the camps, so ids on old maps never move), owned by the monsters, and sets `state.cave`.
- `UnitInstance.asleep?: true`: set only on the dragon while `mode === 'asleep'`. `updateFighters` skips such a unit (no scanning, activity `idle`). This is the only change in combat code, and it is one line behind a flag that no old unit has.
- Old maps: `stepGame` runs `updateCave` only `if (state.cave)`, and copies `cave` into the next state only when it exists (never `cave: undefined`), so `hashState`, JSON and deep-equality of old states are unchanged.

## 3. Noise model (integers, per tick at 10 Hz; numbers in `CAVE_RULES`, game-data)

- **Source:** a worker whose task is `work` at a mine (a building with `depositOf`) standing on the cave floor, in any phase but `waiting`, adds `perMiner` (4) to the cave and to its owner. Read from the tick's unit copies after `updateWorkers`; no hook inside production code. Construction noise and other sources are later.
- **Decay:** `x' = max(0, x + gain − ceil(x / 128))` for the cave and for every player separately (half-life about 9 s; one steady digger levels off near 500).
- **Levels:** `tremble` 600 (event; re-arms below 300), `wake` 1300, held for `stirTicks` 150 (15 s). While noise is at or over `wake`, `stir` rises by 1 a tick, otherwise it falls by 1 to 0. At `stir ≥ stirTicks` the dragon wakes. A hit on the sleeping dragon wakes it at once (health below the tick's start).
- **Calibration, by a test, not by feel:** one or two mines never wake it, three wake it in about a minute, four in about half a minute. Measured (`cave/noise.test.ts`): workers dig almost without a break, so one mine levels the noise off at 385, two at 897 (over the tremble level, under the wake level), three at 1409 and four at 1827; `wake` is therefore 1300, which wakes the dragon after about 47 s with three mines and 31 s with four. (So 2 mines each is safe, and the third mine is the contested decision.)

## 4. The dragon

States and transitions, evaluated once a tick after hits and deaths (`updateCave`, before path planning, so a new order is planned the same tick):

| From            | When                                                                                              | To                                                                                                                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| asleep          | `stir ≥ stirTicks`, or the dragon lost health this tick                                           | awake: `target` = the player with the highest own noise that still has a Town Hall (ties: first in seat order); clears `asleep`; task `attackMove` to that Town Hall (the wave's existing way); `since` = tick |
| awake           | its target has no Town Hall left                                                                  | retarget to the next loudest with a Town Hall; none → returning                                                                                                                                                |
| awake           | `quietSince` set for `quietTicks` (300 = 30 s): no combat target and at the goal or the goal gone | returning                                                                                                                                                                                                      |
| awake           | `tick − since ≥ rampageTicks` (1800 = 3 min)                                                      | returning (the safety valve: it stops even in the middle of a fight)                                                                                                                                           |
| awake/returning | health 0                                                                                          | slain: `by` = killer's owner; the dragon's `bounty` (the hoard) is paid by the existing `payBounties`; noise stops for good (no more gain)                                                                     |
| returning       | within 2 of the lair                                                                              | asleep: `asleep` set again, noise and every `byPlayer` entry reset to 0, `stir` 0, health regenerates to full over 120 s while asleep                                                                          |

- Returning is a plain `move` (ignores enemies), so it never turns back to fight; it can still be killed on the way.
- **Fire breath:** the dragon's attack becomes the existing ranged splash shot (as the catapult's: `weapon: 'fire'`, `splash` radius 2.5, range 6, `launchHeight` 2.2, an orange `orb` shot), with burning if `applySplashImpacts` can carry it (a small `burn` on the attack otherwise; decided when I read it again in code). Its `building` bonus stays low (0.5): it is a unit-killer first.
- **Size:** radius 1.2 against ramps 12 wide is already checked by C.2's route test; C.5 adds a test that it walks from the chamber to each start's Town Hall.

## 5. Safety valves (so one dragon can't decide a match)

`rampageTicks` caps a rampage at 3 minutes; the building bonus is low; it sleeps again and the noise is spent, so it can be woken again but only by a new minute of digging. Test: the awake dragon against an undefended Town Hall (does one rampage kill it? if yes, the cap or the bonus shrinks until it does not unless the owner has no defenders at all) and against a base with towers and ten soldiers (the dragon must lose or retreat). These two are the balance gate for C.5.

## 6. Events and the fog

Four new `SimEvent`s, derived in `collectEvents` by comparing `before.cave` and `after.cave` (events stay output-only):

| Event                                           | Rule in `eventsFor`                                                                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `caveTremble` (noise crossed the tremble level) | everyone: world noise is public                                                                                                                  |
| `dragonWakes` { `target` }                      | everyone; `target` is redacted to null unless the viewer is allied with it (nobody learns whom the dragon hunts unless it is them or their team) |
| `dragonSleeps`                                  | everyone                                                                                                                                         |
| `dragonSlain` { `by` }                          | everyone, like `shrineTaken`                                                                                                                     |

The dragon unit itself follows the existing unit rules (seen only in sight; its task and route are hidden by `seenFromOutside`). `PlayerView.cave?` carries `{ noise, own, stir, dragon: mode }`: the world noise, the viewer's own noise and the countdown (derived from public noise), never another player's share and never the target.

## 7. Save version 5

- `SAVE_VERSION` 4 → 5, `MIGRATIONS[4]` is the version stamp only: `cave` is optional and old maps never get it, so v4 data is unchanged (the golden v4 save from C.0 must still load and hash equal).
- A **golden v5 save of The Deep** (dragon asleep, noise mid-way, one player's share) joins `fixtures/` for the next migration.
- A save of The Deep made before C.5 does not load into the new map (its content hash includes the map, which now has a lair): intended, and The Deep is not released.

## 8. Determinism and the gate for old maps

Integers only; timers are tick numbers; ties by seat order; no `Math.random`, no float accumulation (decay is integer `ceil`). The determinism test (same commands, deep-equal state) gets a Deep match, with the noise forced past the wake level so the whole cycle runs (wake, rampage, return, sleep). Old maps: every new rule starts with `if (!state.cave) return`, so the invariance hashes, the golden v4 save and `tournament:gate` must come out identical, as in C.3 and C.4. Cost on the cave map: one pass over the units per tick (miners) and a handful of integers.

## 9. Order of work

1. Data: `CAVE_RULES`, `cave.lair`, the dragon's breath attack; `UnitInstance.asleep`. 2. `CaveState` and the spawn in `createInitialState`. 3. Noise (`cave/noise.ts`) and its calibration test. 4. The dragon's state machine (`cave/dragon.ts`) and the `updateFighters` skip. 5. Events, `eventsFor` rules, `PlayerView.cave`. 6. Save v5, golden fixture. 7. Balance and route tests; `check`, `build`, the gate. A dev-only `debugNoise` command (like `debugSpawn`, refused outside dev builds and by the server) lets tests and the browser force the noise.

## 10. Decisions I need from you (defaults in bold)

1. Wake needs **three working mines and about a minute**; two mines each stay safe. (Alternative: wake on any mining: much harsher.)
2. A **15 s countdown** between the noise reaching the wake level and the dragon waking, shown in C.6 through `MissionAlert`. (Alternative: wake at once.)
3. Rampage capped at **3 minutes**, then it goes home even mid-fight.
4. If its target player is defeated or has no Town Hall: **retarget to the next loudest, else go home**.
5. The dragon **regenerates to full while asleep** (otherwise chipping it down between wake-ups is the cheap way to kill it; with regeneration it has to be killed in one rampage or one assault).
