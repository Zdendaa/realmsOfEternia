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
- **Slower gains:** 1–5 builders build at 1×, 1.8×, 2.5×, 3.1×, 3.6× the speed of one (before: linear); 6 and 7 (the Town Hall only) 4.0× and 4.3×.
- **Auto-assign:** a site without any builder draws the nearest idle serf from anywhere; topping up a manned site keeps the 30-unit radius.
- **Computer players:** `buildersPerSite` + 1 (Easy 4, Normal 4, Hard 5). **Dropped in B.3** (owner’s decision 2026-12-04): they keep 3 / 3 / 4, see [B.3](#b3-computer-players-measured).

## Milestones

1. **B.1 Carry up to 3 per trip.** Done 2026-12-03 (measured below). A `deliver` task carries `amount`; the in-transit tally counts units; handing in counts only what the site still lacks; cancelling a site refunds all carried for it. Saves from before load with `amount: 1`.
2. **B.2 +1 builder, slower gains, auto-assign unstaffed sites at any distance.** Done 2026-12-04 (measured below). Work counts in tenths, so the speed table stays integer (`workRequired` × 10; older saves are converted on load). Builders beyond the table (7) add nothing more.
3. **B.3 Computer players.** Done 2026-12-04, changed from the plan: the extra AI builder was tried and dropped (it took gatherers away; measured below). Instead the three AI tests B.2 skipped are back, made robust over several seeds.
4. **B.4 Builder dots on each site:** one per work slot under the progress bar, filled while a builder works there; drawn in the scene, no React re-renders. Done 2026-12-04: three looks (free: dark; a builder on the way or fetching material: a gold ring; working: solid gold), on own and allied sites only (enemy sites would show builders the fog hides). Wall segments have no progress bar and get no dots.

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

## B.2 measured (after)

A new script for B.1 and B.2 alike (the one from the prototype wasn't kept): Skirmish map, a human seat only, skeletons removed (a site in the map middle fell to a camp), 999 of every resource, one building placed toward the map middle at the nearest free spot to 26, 65 and 140 units from the Town Hall (found: about 30, 50 and 140), the builders sent at placement. Game seconds from placing to finished, B.1 → B.2:

| Building (builders)             | ~30 from the hall | ~50           | ~140          |
| ------------------------------- | ----------------- | ------------- | ------------- |
| House, all it takes (3 → 4)     | 24.3 → 23.9       | 76.5 → 36.8   | 82.9 → 82.5   |
| Barracks, all it takes (4 → 5)  | 41.9 → 29.0       | 68.6 → 37.7   | 201.8 → 82.0  |
| Barracks, 1 serf                | 195.8 (same)      | 268.9 (same)  | 666.7 (same)  |
| Barracks, 6 idle serfs not sent | 40.3 → 29.6       | never → 270.7 | never → 668.6 |

- A house with only 3 serfs is a little slower than before (2.5× instead of 3×): 26.8 / 78.5 / 85.6 s.
- A far site nobody is sent to now gets built, by one serf (the nearest idle one); the others only join from within 30 units. Sending serfs stays much faster.

**Computer players between B.2 and B.3:** they still send 3 (Normal) or 4 (Hard) builders, who now build at 2.5× or 3.1× instead of 3× or 4×. The personalities' match (Normal, three corners, 20 minutes) on seeds 11 and 1–5, towers balanced / aggressive / defensive and army at minute 10:

| Seed | B.1 towers | B.2 towers | B.2 + AI builder +1 (B.3 trial) | B.1 army | B.2 army | B.3 trial army |
| ---- | ---------- | ---------- | ------------------------------- | -------- | -------- | -------------- |
| 11   | 4/0/8      | 6/0/7      | 3/0/7                           | 10/14/12 | 11/12/12 | 11/11/10       |
| 1    | 5/0/7      | 3/0/8      | 3/0/7                           | 12/16/12 | 11/17/12 | 10/15/10       |
| 2    | 3/0/8      | 5/0/8      | 3/0/8                           | 9/17/12  | 12/17/13 | 8/14/11        |
| 3    | 3/0/7      | 5/0/5      | 5/0/7                           | 9/14/12  | 11/12/10 | 11/16/11       |
| 4    | 5/0/8      | 6/0/7      | 7/0/7                           | 12/16/12 | 12/16/11 | 13/15/12       |
| 5    | 6/0/8      | 3/0/8      | 5/0/8                           | 15/15/10 | 12/10/10 | 12/14/9        |

On B.1 every seed meets the tests' rules (Defensive at least 2 towers more than Balanced; Aggressive's army the biggest); on B.2 the towers fail on 3 of 6 seeds and the army on 2; with the trial of B.3's change only seed 4's towers fail. So B.2 skips `differ in towers`, `has the Aggressive one raise the biggest early army` (both seed 11) and `has Aggressive start on better soldiers early` (median 21.1 minutes against 21) instead of loosening them; B.3 re-enabled them, made robust (below).

## B.3 computer players (measured)

**Tried:** `buildersPerSite` Easy 3 → 4, Normal 3 → 4, Hard 4 → 5. The computer player takes builders from idle serfs first, then from the nearest gatherers, and keeps up to `maxSites` sites going (Normal 2, Hard 3). So one builder more per site meant up to 2 or 3 serfs fewer gathering at any time.

Personality tournament, 12 seeds × both sides = 24 matches per pairing, 45-minute limit (wins, the rest undecided):

| Pairing                        | B.2 (3 / 3 / 4) | Trial (4 / 4 / 5)  |
| ------------------------------ | --------------- | ------------------ |
| Normal: Balanced – Aggressive  | 21–3            | 20–4               |
| Normal: Balanced – Defensive   | 1–10            | 4–8                |
| Normal: Aggressive – Defensive | 8–10            | 3–8 (13 undecided) |
| Hard: Balanced – Aggressive    | 18–6            | 12–12              |
| Hard: Balanced – Defensive     | 3–19            | 3–20               |
| Hard: Aggressive – Defensive   | 1–21            | 2–21               |

144 matches each: 121 and 117 decided, no command refused, mean tick 1.12 ms in both. The trial's slowest tick (6.3 s, in four matches at once) was the Mac sleeping: replayed alone, the slowest tick was 24 ms. Averages per seat (towers, walls, armies) moved little.

The tests showed what the averages hid. Played on several seeds (see below), the trial:

- Defensive's wall within 20 minutes (Normal): on 1 of seeds 11, 1, 2 (B.2: on most). On seed 11 it never had more than 12 wood, so it never afforded the wall.
- Balanced's engineering (Hard, median over the seeds where it still stands): 25.1 minutes (B.2: under 20). On seeds 2–4 Aggressive overran Balanced in the three-way match (B.2: seed 2 only). With Hard alone left at 4 this passed, but the wall did not.
- Aggressive's engineering: 22.2 minutes (B.2: 21.65).

**Decided:** computer players keep 3 / 3 / 4 builders per site. They already gain from carrying 3 per trip. More builders could come back once the AI chooses builders without stripping its gatherers.

**The AI tests made robust** (the open item on fragile single-seed tests):

- `personalities.test.ts` plays seeds 11, 1 and 2. What a personality never does (Aggressive builds no towers, only Defensive walls, no command refused, no own serf walled in) is checked on every seed; what it does more or less of (towers, the wall with its gate, the biggest early army) on most of them.
- `personalityResearch.test.ts` plays seeds 1–6. Each timing is the median over the matches where the personality still stands at the minute checked, from at least 3 matches.
- Aggressive's forgedBlades1 and engineering limits 21 → 22 minutes: they are 21.3 and 21.65 since B.2 (each extra builder adds less).
