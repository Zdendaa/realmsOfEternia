# Stalemate pressure: options (A built 2026-12-13, the rest proposals)

Step 3 of the playtest audit follow-up ([playtest-audit.md](playtest-audit.md)). You asked for options before any change; this lists them with what was measured, what each would change in the gate, and a recommendation.

## What the evidence says (corrects one claim in the audit)

- **Defensive computer players cause most of the stalls.** Human–Orc defensive, Normal, 6 seeds from both corners: 2 of 12 decided in 45 minutes. The cause is a rule, not a bug: the Defensive personality has `recall: always`, and the code states that the endgame (from minute 25, `AI_RULES.endgameMinutes`) "holds armies out, but a player that always comes home still does" (`mustRecall` in `packages/sim/src/ai/army.ts`). Its army walks out, is called home by the first threat, and never reaches a Town Hall.
- **Four-player free-for-all is slower, not stuck.** The audit said 0 of 6 matches were decided; that is true within 45 minutes, but in 5 of the 6 matches two players were already out by minute 28–37 (one by 28), and the last two then did not finish in time. So the problem is the length of three eliminations plus a final duel that can stall, not that nothing happens.
- **The Deep** decides 7 of 12 (Human–Orc balanced). I have not found the cause; it needs its own look and is not covered below.

## One measured experiment

Throwaway change, reverted: in `mustRecall`, let the endgame override `recall: always` too (delete `&& personality.recall.when !== 'always'`). Same sets as the audit, Normal, 6 seeds (the crowd sets 3):

| Set                    | Before                      | With the change                   |
| ---------------------- | --------------------------- | --------------------------------- |
| Human–Orc defensive    | 2/12 decided, median 43 min | **8/12 decided**, median 39.1 min |
| 2 v 2 (crowd), Normal  | 0/3 decided                 | **2/3** (median 42.9)             |
| 2 v 2, Hard            | 2/3                         | **3/3**                           |
| 4 free-for-all, Normal | 0/3                         | 0/3                               |
| 4 free-for-all, Hard   | 0/3                         | 1/3                               |

So one rule fixes most turtle stalls and part of the 2 v 2 problem, and leaves the free-for-all mostly as it was.

## Options

|       | Option                                                                                                                                                                                                                   | Who it affects                         | Effort                    | Risk and what it changes                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A** | The endgame also overrides `recall: always` (the experiment above).                                                                                                                                                      | Computer players only                  | S, one line plus its test | Defensive keeps its identity until minute 25 and then commits. **The tournament gate changes intentionally**: the two `pair:hard:defensive:balanced` entries (skirmish, Shrine Isles); the two `normal:balanced:aggressive` entries must stay identical (no defensive player in them), and I would check that. Invariance hashes with a Defensive seat (Four Corners and Shrine Isles use `['hard','defensive']`) would be re-recorded. |
| **B** | An earlier or escalating endgame: minute 25 becomes 20, or storm strength falls the longer it lasts.                                                                                                                     | Computer players only                  | S                         | Shortens every AI match, including Balanced ones that already end at ~30 min; changes the gate widely. I would not do this before A shows what is left.                                                                                                                                                                                                                                                                                 |
| **C** | A finish-off rule for free-for-all: once a player is clearly weakest or nearly dead, armies prefer to finish it (target selection in `ai/targets.ts`).                                                                   | Computer players in 3–4 player matches | M                         | Needs the crowd sets for before/after; no effect on 1 v 1.                                                                                                                                                                                                                                                                                                                                                                              |
| **D** | **Neutral waves in every skirmish.** The mission system already has a scripted skeleton wave (the prototype map's, at 8 minutes). Add recurring, growing waves from the camps to the skirmish maps from about minute 12. | **People and computer players**        | M                         | The only option that puts pressure on a _person_ who turtles, and gives the middle of the match events and decisions. A new gameplay element, so it needs your approval; it also changes every skirmish match and the whole gate.                                                                                                                                                                                                       |
| **E** | **A soft win on the Shrine.** Hold the Shrine of Eternia for N minutes and win, or its gold and hero experience ramp up the longer it is held.                                                                           | People and computer players            | M–L                       | Gives the map centre a reason to be fought over and ends stalls by design. Big gameplay decision (a new victory condition), and the AI would need to value it.                                                                                                                                                                                                                                                                          |

## Recommendation

1. **Do A now.** Cheapest, measured, computer players only, and the gate change is small and explainable.
2. **Then choose between D and E** for people: D if you want the middle of the match to be about surviving and answering events, E if you want it to be about the map. My preference is **D**, because the machinery exists (mission triggers) and it also pulls an AI turtle out of its wall. Both need your decision before I build anything.
3. **Re-measure free-for-all after A** and only then decide on C.

Nothing here has been implemented. Say which of A–E to build, and I will do it as a separate step with a before/after tournament and the gate change reported.
