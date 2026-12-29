# Balance experiments, Human vs Orc

_Paused on 2026-12-29 at the owner's request. Nothing in `packages/` was changed._

**To rerun:** `sh docs/balance-experiments/diag3.sh <new empty directory outside the repo>`
(about 80 minutes on this Mac with 8 jobs; `JOBS=n` to change).

## Variants in `diag3.sh`

Every cell is Human vs Orc, Normal, both sides the same personality, Four Corners and Shrine
Isles, 24 matches each, no neutral raids.

| Name                             | Personality | What changes                                              |
| -------------------------------- | ----------- | --------------------------------------------------------- |
| `base13`                         | all three   | nothing; seeds 13–24                                      |
| `orc-noheroes`, `h-noheroes`     | aggressive  | one side's AI does not use abilities, fall back or revive |
| `orc-noresearch`, `h-noresearch` | aggressive  | one side does no research                                 |
| `h-fewspears`                    | aggressive  | Human army shares 5 swordsmen, 2 spearmen, 4 archers      |
| `h-notowerup`                    | defensive   | Human AI upgrades no tower                                |
| `h-armyfirst`                    | defensive   | Human AI researches army upgrades before masonry          |
| `air1`, `air0`                   | defensive   | computer Orcs keep 1 or 0 Wyverns (now 2)                 |
| `brute-hp220`                    | all three   | Brute health 260 → 220                                    |
| `spear-dmg11`                    | all three   | Spearman damage 9 → 11                                    |
| `orc-spells`                     | all three   | War Cry damage 1.4 → 1.25, Lightning 80 → 65              |

All variants except `base13` use seeds 1–12, so they compare with the baseline below.

## Baseline, seeds 1–12 (Human–Orc wins, both maps)

| Pairing    | Without raids | With raids |
| ---------- | ------------- | ---------- |
| Balanced   | 23–23         | 24–22      |
| Aggressive | 20–26         | 17–29      |
| Defensive  | 11–19         | 4–15       |

With raids it equals the figures in [neutral-waves-plan.md](../neutral-waves-plan.md).

## Valid results so far ([diag3-partial-results.txt](diag3-partial-results.txt))

| Run                                      | Human–Orc     |
| ---------------------------------------- | ------------- |
| Baseline seeds 13–24, balanced           | 25–22         |
| Baseline seeds 13–24, aggressive         | 26–22         |
| Baseline seeds 13–24, defensive          | 6–26          |
| Aggressive, Orc without heroes           | 40–8          |
| Aggressive, Human without heroes         | 7–39          |
| Aggressive, Orc / Human without research | 24–23 / 25–23 |
| Aggressive, Human fewer spearmen         | 18–28         |
| Defensive, Human without tower upgrades  | 5–21          |

- **Aggressive is not clearly an Orc edge:** over seeds 1–24 it is 46–48. The two maps lean
  opposite ways (Orcs on Four Corners, Humans on Shrine Isles).
- **Defensive is:** 17–45 over seeds 1–24.
- Heroes matter a great deal, for both sides alike.

## Unit fights without AI (`arena.test.ts.txt`)

Flat ground, no heroes or research. The Orc foot army beat the Human one in all three
personalities' army shares, by equal count and by roughly equal cost. To run it, copy the file
to `packages/sim/src/test/arena.test.ts` in the scratch copy and run vitest on it.

## Not yet done

Finish the variants, choose the smallest tweak, check it on seeds 13–24 and with raids, then
propose it. The Human-only tournament gate stays identical only for Orc-only changes.
