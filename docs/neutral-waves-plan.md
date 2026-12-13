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
