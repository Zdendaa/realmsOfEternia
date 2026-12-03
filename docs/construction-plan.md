# Faster construction: builders carry more, more builders per site

Asked for 2026-12-03; approved the same day: carry 3 per trip, auto-assign unstaffed sites at any distance, slower gains per extra builder, no per-site builder limit.

## What already worked

- Several serfs build one site, up to the building's `maxBuilders` (well, field and walls 2, house 3, most buildings 4, Town Hall 6), linearly.
- Idle serfs take the nearest own site with a free work slot on their own, but only within 30 units (`SERF_RULES.autoAssignRadius`). Gatherers and workers are never taken.
- Builders share the delivery: none fetches a unit someone is already fetching (`missingMaterial` with an in-transit tally), and surplus doesn't count.
- Work never gets ahead of the delivered share of the materials (`allowedWork`).
- The selected site's panel shows "Builders: n / max".

## Measurements (before)

Skirmish map, one building placed at a growing distance from the Town Hall, 6 serfs, ample resources; game seconds from placing to finished.

| Building (builders) | Near the hall (~26) | Halfway (~65) | Map middle (~150) |
| ------------------- | ------------------- | ------------- | ----------------- |
| House (3)           | 49 s                | 99 s          | 227 s             |
| Barracks (4)        | 89 s                | 233 s         | 530 s             |
| Barracks (1)        | 428 s               | 1067 s        | not within 2000 s |

- **Walking is the bottleneck.** A builder carries one unit per trip, so builders spent 80–95 % of their time walking and 2–20 % building. Barracks in the middle: 36 % walking to storage, 50 % walking back, 2 % building, 11 % waiting for material; the first work only after 74 s.
- **Without selected serfs, no site beyond 30 units is ever built.**

Changes tried one at a time in a scratch copy (barracks near / halfway / middle):

| Change                                                         | Barracks           |
| -------------------------------------------------------------- | ------------------ |
| Before                                                         | 89 / 233 / 530 s   |
| Slower gains per builder only                                  | 93 / 234 / 530 s   |
| 5 builders, slower gains                                       | 73 / 188 / 394 s   |
| Carry 2 per trip                                               | 46 / 114 / 235 s   |
| Carry 3 per trip                                               | 33 / 100 / 226 s   |
| Carry 3, +1 builder, slower gains, auto-assign at any distance | **27 / 49 / 91 s** |

The same for a house: 24 / 39 / 82 s instead of 49 / 99 / 227 s.

## Numbers (game-data)

- **Carry per trip:** up to 3 units of the resource the site lacks, never more than is still missing. Gatherers keep 1 (building material is already paid for; this changes no income).
- **Builders per site:** `maxBuilders` + 1 for everything but walls and gates: house 4, most buildings 5, Town Hall 7.
- **Slower gains:** 1–5 builders build at 1×, 1.8×, 2.5×, 3.1×, 3.6× the speed of one (before: linear).
- **Auto-assign:** a site without any builder draws the nearest idle serf from anywhere; topping up a manned site keeps the 30-unit radius.
- **Computer players:** `buildersPerSite` + 1 (Easy 4, Normal 4, Hard 5).

## Milestones

1. **B.1 Carry up to 3 per trip.** Done 2026-12-03 (measured below). A `deliver` task carries `amount`; the in-transit tally counts units; handing in counts only what the site still lacks; cancelling a site refunds all carried for it. Saves from before load with `amount: 1`.
2. **B.2 +1 builder, slower gains, auto-assign unstaffed sites at any distance.** Work counts in tenths, so the speed table stays integer (`workRequired` × 10; older saves are converted on load).
3. **B.3 Computer players +1 builder per site.** Personality and difficulty tournaments before and after. If Normal Aggressive – Defensive keeps stalling (prototype: 4–18 became 5–9, 10 of 24 undecided), tune in data and report.
4. **B.4 Builder dots on each site:** one per work slot under the progress bar, filled while a builder works there; drawn in the scene, no React re-renders.

## Tournament (prototype)

Personality set, 24 matches per pairing; wins, the rest unfinished at 45 minutes; no command refused, tick time unchanged.

| Pairing                        | Before | Carry 2 | Carry 3 |
| ------------------------------ | ------ | ------- | ------- |
| Normal: Balanced – Aggressive  | 20–3   | 19–5    | 20–3    |
| Normal: Balanced – Defensive   | 5–8    | 1–10    | 5–11    |
| Normal: Aggressive – Defensive | 4–18   | 6–11    | 5–9     |
| Hard: Balanced – Aggressive    | 10–14  | 12–12   | 13–11   |
| Hard: Balanced – Defensive     | 7–15   | 2–19    | 4–17    |
| Hard: Aggressive – Defensive   | 3–15   | 4–16    | 2–21    |

Computer players train 15–30 % more soldiers, have larger armies at 20 minutes and attack 2–4 minutes earlier.

## B.1 measured (after)

Same test as above, carry 3, nothing else changed:

| Building (builders) | Near the hall | Halfway       | Map middle     |
| ------------------- | ------------- | ------------- | -------------- |
| House (3)           | 24 s (was 49) | 41 s (was 99) | 83 s (was 227) |
| Barracks (4)        | 33 s (was 89) | 100 s (233)   | 226 s (530)    |
| Barracks (1)        | 176 s (428)   | 390 s (1067)  | 763 s (–)      |

Barracks halfway and in the middle: its 4 builders now wait 35–44 % of the time for the material in the others' hands (14 units over 5 loads): more builders (B.2) pays off there.
