# More stone on Four Corners: plan

Status: **approved 2026-12-04, built, waiting for review.**

## What is there now

Stone only comes from rocks (`RESOURCE_NODES.rock`: 7 × scale, clamped 6–12, so 6–10 for the
sizes placed). Four Corners has:

- one **home quarry** per start (`HOME_GROVES`: 10 rocks, radius 7, local (31, −22)), about 75–85 stone;
- 120 **scattered rocks** spread at random over the whole map.

Measured (seed 1, four Normal/Balanced AIs, throwaway headless script):

| Town Hall | rocks / stone within 45 (home) | within 70 (AI's reach, `farGatherRadius`) |
| --------- | ------------------------------ | ----------------------------------------- |
| slot 0    | 11 / 84                        | 19 / 148                                  |
| slot 1    | 11 / 81                        | 21 / 160                                  |
| slot 2    | 11 / 83                        | 23 / 176                                  |
| slot 3    | 10 / 73                        | 21 / 156                                  |

The whole map holds 160 rocks, 1271 stone; most of the rest is scattered rocks out of the AI's reach.

How fast it goes (stone mined so far / home stone left, typical player):

| minute    | 5     | 10    | 15    | 20    | 25      | 30      |
| --------- | ----- | ----- | ----- | ----- | ------- | ------- |
| mined     | 25–30 | 53–67 | 73–88 | 83–97 | 102–108 | 109–126 |
| home left | ~50   | ~20   | 0–7   | 0–2   | 0       | 0       |

The home quarry is gone by **minute 15–20**; after that the income drops from ~6 to ~2 stone a
minute (stray rocks farther out). The spread within 70 (148–176) is luck of the scattered rocks.

**How the AI uses stone:** serfs gather rocks within 45 of the Town Hall, then within 70.
It builds a quarry at the richest safe patch within 70 (≥3 rocks within 24 of the spot) and
builds another elsewhere when one runs dry. It keeps clear of uncleared deposits (18) and
places that it saw enemies. It never looks beyond 70, so the map middle is invisible to it.

## Proposal

All in `packages/game-data/src/maps/skirmish.ts` as more `groves`, appended after the existing
ones (see "Safety"). No new generator code: groves already avoid buildings, paths, roads,
deposits (+6), water and other trees and rocks, and are seeded.

1. **Two outer quarries per start**, in village coordinates (rotated per slot like everything
   else, so all starts get the same): (42, 30) and (30, 42), radius 7, 10 rocks each. That is
   ~56 from the Town Hall, so inside the AI's 70 and outside its 45 home ground: a second stage
   once the home quarry is done. Both stay ≥18 from the iron and gold deposits (the AI's guarded
   radius), beyond the Defensive wall line (36) and tower area (≤38). About +160 stone per player.
2. **Four contested quarries** between neighbouring starts, toward the middle:
   `turnPoint({ x: 0, z: -38 }, 0..3)`, radius 7, 12 rocks each. ~122 from the two nearest
   Town Halls and equal for every player (four-fold symmetric, so also for two players on
   opposite corners). Clear of the middle deposits (0, ±15), the camp at (0, 0) and the lakes at
   (0, ±64). About +400 stone to fight over. The AI won't go there (beyond its 70), which is fine
   for now; humans get a reason to expand.
3. **Optional, recommended: bigger rocks.** `rock` amount 7 → 9 per scale, clamp 6–12 → 7–15
   (+~25% for every rock, all maps). Fewer trips back to an empty quarry without more clutter.
   Say no and I leave the amounts alone.

Expected: per player within reach ~160 → ~370 (with 3.), home quarry alone ~80 → ~100.

## Fairness and safety

- **Same for everyone:** positions come from `toSlotPoint`/`turnPoint`. A grove can lose a rock
  where a forest tree or stray rock already stands; a new test checks that every new grove is
  placed in full (or within one rock) on Four Corners, and that stone within 70 of each Town Hall
  differs by at most ~10% between slots. If a spot falls short I move it a few units.
- **Nothing on top of other things:** the existing `isBlocked` + spacing rules; the test also
  checks no new rock is within a deposit's clearance, on water or in a village.
- **Multiplayer:** the map is static data, the world is built the same way on server and every
  client (seeded RNG). No state or command changes.
- **Saves:** decoration ids are indices. The new groves are appended after all existing
  decorations and draw from the RNG only after them, so every existing tree and rock keeps its
  id and position; an old save just gains the new (untouched) rocks.
- **AI:** no AI code changes. It will find the outer quarries by itself, so its economy changes:
  I run the personality tournament before and after and report both.

## Steps

1. Groves (+ rock amounts if approved), tests for placement and fairness, re-measure with the
   same script, tournament before/after.
2. Browser check (muted): the new quarries on the map and a quarry working one; clean up.
3. Update architecture/status docs, `check` + `build`, commit, push.

## Questions

- Rock size increase (3.): yes (recommended) or no?
- Should the AI also go for the contested quarries later (needs a "far gathering" rule)? I'd
  leave it for a separate step.

## Decisions (2026-12-04)

Approved with bigger rocks (+25%). The contested quarries are for human players for now;
teaching the AI to use them is a separate, later step.

## What was built

Changed from the plan while building:

- **Groves are clearings now** (`scatterDecorations`): forest and scattered trees and rocks keep
  out of every grove (radius + its spacing). Before, the new spots lay in forest and got as few
  as 1 of 12 rocks. Home groves are inside the tree-free village area, so they are unaffected.
- **Outer quarries moved** to (44, 28) and (28, 44), radius 6: the road to the middle runs
  along the diagonal and clipped (42, 30) in every slot. The nearest rock is still ≥18 from the
  iron and gold.
- **Saves:** wrong in the plan. A save stores a hash of the map data, so **any** change to Four
  Corners already makes older Four Corners saves refuse to load ("made for another version").
  That is the existing behaviour for a changed map; prototype-map saves are unaffected (their
  untouched rocks just hold more stone).

Rocks: 9 × scale, clamped 7–15 (+25–30%).

`packages/sim/src/match/stone.test.ts` checks: every quarry placed in full; quarry stone within 70
of every Town Hall within 10% (it is 288–312); at least 350 stone in all within 70 of each; no rock
on a deposit (radius + 5), in water or in a village.

### Measured after (same script, seed 1, four Normal/Balanced AIs)

Whole map: 288 rocks, 2931 stone (was 160 / 1271); 1661 of it in quarries.

| Town Hall | within 45 (home) | within 70 | of which quarries |
| --------- | ---------------- | --------- | ----------------- |
| slot 0    | 11 / 114         | 44 / 433  | 293               |
| slot 1    | 11 / 107         | 42 / 435  | 312               |
| slot 2    | 10 / 99          | 39 / 385  | 295               |
| slot 3    | 10 / 91          | 40 / 397  | 288               |

The rest within 70 (90–140) is stray scattered rocks: luck, as before (it was 148–176 in all).

| minute         | 5     | 10    | 15    | 20     | 25      | 30      |
| -------------- | ----- | ----- | ----- | ------ | ------- | ------- |
| mined          | 21–36 | 47–64 | 70–91 | 90–112 | 106–136 | 114–151 |
| left within 70 | ~380  | ~355  | ~330  | ~310   | ~295    | 268–284 |

The home quarry lasts to minute 20–25 (was 15–20); at minute 30 every player still has ~270
stone within reach (was 37–63).

### Personality tournament (Four Corners, duels, 45-minute limit)

Seeds 1–6, each played from both sides (12 matches a pairing). Wins of the first named – the
second, with undecided matches left out:

| pairing                        | before | after |
| ------------------------------ | ------ | ----- |
| Normal Balanced vs Aggressive  | 11–1   | 8–4   |
| Normal Balanced vs Defensive   | 1–4    | 1–3   |
| Normal Aggressive vs Defensive | 4–6    | 2–6   |
| Hard Balanced vs Aggressive    | 9–3    | 10–2  |
| Hard Balanced vs Defensive     | 1–9    | 2–9   |
| Hard Aggressive vs Defensive   | 1–9    | 1–9   |
| decided                        | 59/72  | 57/72 |

No refused commands either way. The AI uses the outer quarries by itself (no AI code changed).
Its balance moves within the usual variation, except Normal Balanced vs Aggressive, which closed
from 11–1 to 8–4. Computer players stopped trading: they no longer run short of stone (Normal
Balanced's trade worth 7 → 0 in seeds 1–2).
