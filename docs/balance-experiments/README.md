# Balance experiments, Human vs Orc

_All variants ran on 2026-12-30 (42 cells, none failed). Nothing in `packages/` was changed._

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

## Results (Human–Orc wins, both maps, without raids)

The first run's partial figures ([diag3-partial-results.txt](diag3-partial-results.txt))
repeated exactly.

| Run                | Seeds | Balanced | Aggressive | Defensive |
| ------------------ | ----- | -------- | ---------- | --------- |
| Baseline           | 1–12  | 23–23    | 20–26      | 11–19     |
| Baseline           | 13–24 | 25–22    | 26–22      | 6–26      |
| Brute health 220   | 1–12  | 24–21    | 15–30      | 7–20      |
| Spearman damage 11 | 1–12  | 21–25    | 23–25      | 5–19      |
| Weaker Orc spells  | 1–12  | 29–17    | 23–25      | 8–18      |

| One side changed                     | Pairing    | Human–Orc |
| ------------------------------------ | ---------- | --------- |
| Orc without heroes                   | aggressive | 40–8      |
| Human without heroes                 | aggressive | 7–39      |
| Orc without research                 | aggressive | 24–23     |
| Human without research               | aggressive | 25–23     |
| Human fewer spearmen                 | aggressive | 18–28     |
| Human without tower upgrades         | defensive  | 5–21      |
| Human researches army upgrades first | defensive  | 7–19      |
| Orcs keep 1 Wyvern                   | defensive  | 7–16      |
| Orcs keep no Wyvern                  | defensive  | 4–16      |

## Reading them

- A 48-match result moves by about ±7 wins by chance, so none of the three unit or spell
  tweaks has a measurable effect on Aggressive or Defensive.
- **Aggressive is not clearly an Orc edge without raids:** 46–48 over seeds 1–24.
- **Defensive is:** 17–45 over seeds 1–24, and no variant removes it.
- Hypothesis, not yet tested: in Defensive both armies stop at 26 soldiers, and at equal
  numbers the Orc foot army wins (see the arena below). In Aggressive the Human AI fields a
  much larger army (peak 28–40 against 16–17), which would offset it.

## Orc foot soldiers at 90% health (2026-12-30)

Grunt 120 → 108, Brute 260 → 234, Axethrower 65 → 59. Seeds 1–24, both maps, up to 96 matches
per cell (Human–Orc wins).

| Pairing    | Now, no raids | 90%, no raids | Now, with raids | 90%, with raids |
| ---------- | ------------- | ------------- | --------------- | --------------- |
| Balanced   | 48–45         | 35–54         | 43–47           | 44–47           |
| Aggressive | 46–48         | 51–43         | 43–49           | 45–49           |
| Defensive  | 17–45         | 13–41         | 8–31            | 16–25           |

- **No measurable effect:** Humans win 205 of 470 decided matches now and 204 of 463 with the
  change (both about 44%). Single cells move both ways, which is chance. The hypothesis above is
  not supported at this size of change. The change was not applied.
- With raids and seeds 1–24, Aggressive is 43–49, much closer than the 17–29 of seeds 1–12.
- Only Defensive stays clearly Orc-favoured, without raids and with them.
