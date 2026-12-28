# Option D: recurring neutral waves in skirmish maps (plan, nothing built)

Follow-up to [stalemate-proposal.md](stalemate-proposal.md). Goal: give the middle of every skirmish match events and decisions, and pressure a _person_ who turtles (option A only fixed computer players).

## What exists today (read from the code)

- A **mission** is part of a map (`map.mission.triggers`). A trigger fires once at a time (`when: { type: 'time', at }`) and runs actions; the only action is `wave`: monsters appear around a point and **attack-move to the Player Town Hall nearest to that point** (`sim/src/combat/waves.ts`, `sendWave`). `announce` text feeds `MissionAlert` (a 60 s countdown, then a banner).
- Only the **prototype** (single-player) map has one: a skeleton wave at 8 minutes. The three skirmish maps have camps but no triggers.
- Monsters are one more player (`MONSTER_PLAYER`), hostile to everyone, with bounties and hero experience on kill. The skeleton units (`skeletonMinion`, `skeletonWarrior`, `skeletonArcher`) and their strengths exist.
- Not yet verified, to check first (D.0): that the **computer players** treat monsters near their base as a threat to defend against and that nothing in `ai/` assumes only players attack.

## Design

1. **Every present player is attacked equally.** A static trigger cannot know which start slots are occupied, so the wave action gets an optional `slot`: it spawns at a point a fixed distance from that slot's Town Hall (outward, away from the map centre) and goes for that hall, and is **skipped when nobody holds the slot**. One trigger per slot per wave. Nothing targets the leader or the weakest: no kingmaking, no rubber-banding.
2. **Schedule.** First wave at minute 12 (after the early camp fights and before the first player attack at ~16), then every 3 minutes, ten waves. Strength grows by a fixed schedule (for example 6 minions at 12 min, then adding warriors and archers, up to ~24 units and a few warriors by minute 36); the same for everyone. Numbers are tuned in D.2 from the tournaments, not guessed here.
3. **Reward.** Kills pay the same bounty and hero experience as camp guards, so waves also level heroes.
4. **Warning.** The existing banner and countdown, with the text "A skeleton wave approaches your village" (it is the same for every player, which is true).
5. **Scope.** Four Corners and Shrine Isles. **The Deep is left out for now:** it has its own cave and dragon pacing and I found no cause yet for its 7 of 12 decided; mixing in waves would hide that.
6. **No setup toggle in the first version.** A "monster waves: on/off" switch changes the match setup and so the save format (a version bump and migration). I suggest adding it only if you want it after playing.

## Steps

| Step | What                                                                                                                                | Done when                                |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| D.0  | Read the AI's threat handling; one throwaway headless match with a wave at a computer player's base, to see it defend and not break | I can say what the AI does; no code kept |
| D.1  | `slot` on the wave action, skipped when unoccupied; unit tests (spawn point, target, skip, determinism, save/load round trip)       | tests pass; maps unchanged               |
| D.2  | Wave data for the two maps, tuned with tournaments                                                                                  | before/after below, numbers agreed       |
| D.3  | Alert text and countdown for these waves (client), a browser check of the banner                                                    | seen in the browser                      |
| D.4  | Docs (architecture, status), gate re-recorded for the changed entries                                                               | committed and pushed                     |

Each step is committed and pushed separately.

## How it will be measured

Same sets as the audit (Normal, 6 seeds, both corners), before and after: Human–Orc balanced / aggressive / defensive, both mirrors, the four-player and 2 v 2 sets, the difficulty set, Shrine Isles. Reported: decided matches, match length, **kills per phase (minutes 10–20 had 1 in defensive matches)**, army size at 10/20 minutes, who wins by personality, and **how many players are eliminated by monsters rather than by players** (that must be near zero). I expect to see: no 10–20-minute lull, armies smaller around each wave, Defensive/tower players favoured slightly. If Aggressive armies are worn down too much, the first waves get weaker.

**Gate:** `tournament-gate` and the invariance hashes will change **on purpose** for Four Corners and Shrine Isles (the first wave is at minute 12, inside the 20-minute checkpoints). The Deep and the prototype map stay identical, and I will check that. Before-state: gate recorded in 03f5742.

## Risks

- A wave arriving while an army is away: the army is recalled by the existing rules; the village needs a guard or towers. That is the intent, but Aggressive may suffer most. Measured, then tuned.
- Computer players that cannot handle monsters well would make the numbers look worse than the human experience. D.0 checks this first.
- More units in the field late: about 24 monsters per player per wave on top of armies; I will check the tick time with the perf bench before merging.

## Decisions I need from you

1. **Equal waves on every player** (recommended), or something else (the leader, the weakest)?
2. **12 minutes, every 3, ten waves** as the starting point, to be tuned?
3. **Four Corners and Shrine Isles only**, leaving The Deep for later?
4. **No on/off toggle** in the first version?

Say "go" (or what to change) and I start with D.0.

## D.0 result (2026-12-13)

Decisions confirmed by you: equal waves on every player; first at 12 minutes, every 3, ten waves, tuned in D.2; Four Corners and Shrine Isles only; no setup toggle.

What the code and a throwaway headless match show:

- **The AI already defends against monsters.** `baseThreats` (`ai/army.ts`) counts any enemy unit near one of its buildings, monsters included; only monsters standing at a deposit (camp guards) are ignored. `knowledge.enemyUnits` lists monsters in sight, and `isEnemy` is true for them.
- **Throwaway match** (Four Corners, two Normal computer players, one wave of 6 skeleton warriors, 6 minions and 4 archers spawned 35 units from a Town Hall at minute 10; balanced, aggressive and defensive, each with and without the wave): **no refused command in any run**, and the army engaged the wave. Effect of a 16-unit wave on a 10–19 soldier army at minute 10–12: Balanced no visible loss (a building fewer at minute 15), Defensive 2 soldiers fewer at minute 12, Aggressive 6 soldiers fewer at minute 13 (it also loses soldiers without the wave from the other player's attack). So 16 units is a _mild_ first wave, a sensible starting point for minute 12; the later, larger waves carry the pressure.
- **Not seen as a problem:** AI buildings were not destroyed by the wave, the wave did not stall (monsters attack-move to the Town Hall), and the AI did not mistake it for a camp.
- No code was kept from D.0.

## D.1 and D.2 results (2026-12-13)

**D.1 (4d2d60f):** the `wave` action takes `perStart: { distance }` instead of a point: one wave at every player Town Hall still standing, `distance` toward the middle of the map, turned aside until the ground is walkable, each going for its own hall. An empty slot or a fallen hall gets none. Unit tests: count and targets per player, spawn on walkable ground on both maps, skip, determinism, mission validation.

**D.2:** `maps/skirmishWaves.ts`: ten waves, first at 12:00, every 3:00, 40 units from each hall; wave n (from 0) has 6+n minions, 1+n warriors and 1+floor(n/2) archers (8 units at 12 min, 30 at 39 min). Four Corners and Shrine Isles use it; The Deep and the prototype map do not (The Deep's results are identical to before, checked). **Saves:** a save checks the map's data, so Four Corners and Shrine Isles saves made before this are refused (version), like after any map edit; the golden version-4 save still loads (the test uses Four Corners without its mission, which is exactly the old data).

Measured, Normal, 6 seeds from both corners (timeline sample: 8 matches per pairing). Before = after option A. Weaker waves (growth 0.6 per wave) were also run (D2b) and were not better, so the first numbers stay.

| Set                                             | Before                 | With waves                              |
| ----------------------------------------------- | ---------------------- | --------------------------------------- |
| Human–Orc balanced, decided / median min / wins | 12/12, 30.1, Human 8–4 | 12/12, 31.6, **Orc 8–4**                |
| Human–Orc aggressive                            | 12/12, 13.8, Orc 9–3   | 12/12, 13.6, Orc 10–2                   |
| Human–Orc defensive                             | 8/12, 39.1, Human 6–2  | 8/12, 34.3, Orc 5–3                     |
| Human mirror                                    | 12/12, 29.9            | 12/12, 33.0                             |
| Orc mirror                                      | 12/12, 29.2            | 11/12, 30.7                             |
| Shrine Isles Human–Orc balanced                 | 11/12, 33.1, 6–5       | 11/12, 31.5, 6–5                        |
| The Deep                                        | 7/12                   | 7/12, identical                         |
| 4 free-for-all Normal / Hard                    | 0/3, 1/3               | **2/3**, 1/3                            |
| 2 v 2 Normal / Hard                             | 2/3, 3/3               | 2/3, 2/3                                |
| Difficulty: hard-vs-normal / normal-vs-easy     | 15/18, 17/18           | 15/18, 17/18 (medians +0.5 to +4.6 min) |

Pacing (timeline sample, kills include the monsters): kills in minutes 10–20 per match 66 / 82 / 59 → 98 / 109 / 102 (Human–Orc, Human mirror, Orc mirror); in defensive matches **1 → 63**; silent minutes in 10–20: 10.8 → 7.8 (defensive), 5.6 → 4.5 (balanced). Soldiers per player at minute 30: 19 → 13 (Human–Orc), 25 → 11 (aggressive): the waves wear armies down. Players eliminated with monsters but no enemy player near their hall: **3 of 80** (before: 0); the rest with players near.

Honest reading:

- The waves do what they were meant to for the middle of the match: much more fighting from minute 12, no silent defensive lull, the free-for-all finishes more often.
- They do **not** shorten computer-player matches (medians +1 to +3 minutes) and do not fix the defensive stalemate between computer players (option A did that); the benefit is for a _person_ who turtles, which the tournaments cannot show.
- **Balance moved:** balanced Human–Orc went from Human 8–4 to Orc 8–4 (aggressive Orc 9–3 → 10–2). Cheap Orc masses cope with waves better. Small samples (12 matches), but both runs of the waves (D2a, D2b) say the same, so it is not noise alone. Not tuned away here: it belongs with the later balance pass.
- Waves wear armies down late (soldiers at minute 30 down a third or more). If that proves too harsh in play, lower the growth after the first playtest.

## Tuning before the first playtest (2026-12-27)

**Change (data only, `maps/skirmishWaves.ts`):** the waves grow half as fast. Wave n (from 0) has 6+floor(n/2) minions, 1+floor(n/2) warriors and 1+floor(n/4) crossbowmen: 8 skeletons at minute 12 and 18 at minute 39 (was 8 to 30). First wave, interval and count are unchanged. No unit or faction value changed.

**Method:** Human against Orc, both Normal with the same personality, 12 seeds from both corners (24 matches per cell), 45-minute limit, `--jobs 8`. The control plays the same maps without the waves (`WAVES=off`). Wins are Human–Orc among decided matches. The match report now says who killed what, and who was attacking a Town Hall in the minute before it fell.

| Map, pairing             | Before: decided, H–O, median min | After              | No waves          |
| ------------------------ | -------------------------------- | ------------------ | ----------------- |
| Four Corners, balanced   | 23/24, 6–17, 30.9                | 23/24, 11–12, 29.7 | 24/24, 16–8, 29.9 |
| Shrine Isles, balanced   | 21/24, 7–14, 31.5                | 23/24, 13–10, 30.8 | 22/24, 7–15, 34.6 |
| Four Corners, aggressive | 24/24, 5–19, 13.4                | 24/24, 8–16, 13.4  | 24/24, 6–18, 13.3 |
| Shrine Isles, aggressive | 23/24, 13–10, 28.8               | 22/24, 9–13, 28.1  | 22/24, 14–8, 28.3 |
| Four Corners, defensive  | 15/24, 5–10, 33.5                | 14/24, 4–10, 33.1  | 15/24, 9–6, 34.1  |
| Shrine Isles, defensive  | 11/24, 3–8, 32.9                 | 5/24, 0–5, 41.2    | 15/24, 2–13, 42.2 |
| **Balanced, both maps**  | **13–31**                        | **24–22**          | **23–23**         |
| Aggressive, both maps    | 18–29                            | 17–29              | 20–26             |
| Defensive, both maps     | 8–18                             | 4–15               | 11–19             |

Balanced on fresh seeds 13–24 (after): 11–13 and 8–12, so **43–49 over 96 matches**.

| Waves                                                    | Before    | After    |
| -------------------------------------------------------- | --------- | -------- |
| Town Halls fallen to skeletons alone, duels              | 6 of 117  | 1 of 111 |
| The same, four-player and 2 v 2 (`crowd`, 6 seeds)       | 15 of 102 | 0 of 97  |
| Units a player loses to waves per match, balanced        | 33–48     | 14–22    |
| Units a player loses to the other player, balanced       | 28–47     | 34–47    |
| Skeletons the computer players kill                      | 89–99%    | 93–100%  |
| Four-player and 2 v 2 matches decided (both maps, of 48) | 21        | 17       |

**What this shows:**

- The Orc lead in balanced play came from the big waves: without waves it is exactly even. (The 8–4 measured in D.2 was 12 matches and understated it.) Variants tried on the balanced pairing: half growth 24–22 (kept); a smaller first wave with slow growth 23–20, but only about 12 units lost per player, close to trivial; full growth that stops after the fifth wave 14–31.
- The computer players cope: they kill nearly every skeleton and give no refused orders.
- **Aggressive and defensive play still favour the Orcs** with or without waves. That is a unit and AI matter, left for after the playtest.
- **Shrine Isles, defensive against defensive, decides less often** (seeds 1–12: 11 → 5 of 24; seeds 13–24: 9 → 8). Mostly noise, possibly a small real effect: smaller waves wear the walled-in armies down less.
- Four-player and 2 v 2 decided counts moved within what 48 matches can show (Four Corners 11 → 11, Shrine Isles 10 → 6).
- Not measured again: the kills per phase and the silent minutes of D.2. With smaller waves the middle of a match has less fighting than those numbers.
- Saves of Four Corners and Shrine Isles made before this are refused (the map data changed).

Re-recorded: the tournament gate, the minute-20 invariance hashes of the two maps and the Four Corners data fingerprint. `ai/shrine.test.ts` moved to seeds 1, 8, 9: the holder mines beside the Shrine on 4 of seeds 1–12 (6 before, 6 without waves), and the old three seeds miss all four.

## Optional game mode (2026-12-28)

Reverses decision 4 above: the waves are a setup choice, **off by default**.

- **Setup:** `MatchSetup.neutralRaids`. "Neutral raids" checkbox in the skirmish setup and in the friend lobby (the host's choice), `?waves=on` in the address. Maps without raids show it greyed out. The choice is not remembered between visits.
- **What counts as a raid:** a trigger with a `perStart` wave. The map data is unchanged; `createMatch` drops these triggers when the mode is off. The prototype map's wave always runs.
- **Saves:** version 7. A version 6 save of Four Corners or Shrine Isles made with the current waves loads with raids on. Saves from before the waves or from before the tuning are refused, as they already were.
- **Tournaments:** off unless `WAVES=on`. The gate is re-recorded without waves (12, 9, 12 and 9 of 12 decided). The invariance test keeps the minute-20 hashes with raids on (unchanged from before this change) and records new ones with raids off. The determinism probe runs with raids on.
- **The measurements above were all made with waves on.** The balance with them off was last measured as the "No waves" column of the tuning table, on older code.
