# Performance audit: short freezes in a 4-player skirmish

_2026-12-01. Reviewed; fixes 1–3 are implemented (see [Fixes 1–3: result](#fixes-13-result)).
The rest of the fix list is not._

## Summary

- **The freezes are the client re-packing grass.** When the non-wall buildings you know
  about change (yours, or another player’s that you have seen), one frame stops for
  **0.63–0.70 s in the production build** and **1.3–1.4 s in the dev build** (late game,
  178 buildings).
- **It gets worse as kingdoms grow:** about 0.19 s at 100 buildings and 0.7 s at 180.
- **Apart from these freezes the production build is smooth:** in 60 s, 3,607 frames had p99
  16.8 ms (the 60 Hz limit), with only one other frame over 34 ms.
- **The simulation is not the cause.** With about 225 units a tick averages 2 ms, p99 is
  5–6 ms, and repeatable worst ticks are 14–20 ms.
- **A trial of the first fix cut the freezes from about 0.65 s to 0.11–0.13 s.** With the
  second as well, the worst frames were 40–66 ms. Both are small client-only changes.

## How it was measured

Machine: Apple M1 Pro, 16 GB, Node 24.16.0. Other programs were running (load average about
4.5), so treat single worst values with caution.

**Simulation, no browser.** Four Hard computer players (balanced, defensive, aggressive,
balanced), seeds 1, 7 and 11, 45 game minutes. The kingdoms peak around minutes 25–30 with
about 241–255 units, 178–189 buildings and 12–22 walls. Per-system times come from timers
added to a copy of the built `@roe/sim` output (seed 1, minutes 17–32, 9,000 ticks, three
runs; seed 11 once).

**Browser.** Headless Chrome with the GPU (`--use-angle=metal`), 1440×900. A match state
from seed 1, minute 25 (241 units, 178 buildings, 20 % of the map explored) was loaded into
the running client: `?map=skirmish&teams=1,2,3,4&seed=1&difficulty=hard`
`&personality=defensive,aggressive,balanced`. The local seat stayed computer-controlled.
After 15 s of warm-up, 60 s were recorded with a Chrome trace, CPU samples, GC events and
WebGL call counters. Both the dev server and an unminified production build were measured.
The measuring scripts and trial builds were temporary and are not in the repository.

Every traced run also had one long task at the moment tracing started. It comes from the
measuring tool and is left out of the freeze counts and "worst" values below.

## Frame times

| 60 s recording, minute 25   | Dev build           | Production build      |
| --------------------------- | ------------------- | --------------------- |
| Average fps                 | 50.7                | 56.7                  |
| Frame time p50 / p95 / p99  | 16.7 / 33 / 50 ms   | 16.7 / 16.7 / 16.8 ms |
| Freezes                     | 5: 1.31–1.41 s      | 5: 0.63–0.70 s        |
| Other frames over 34 ms     | 31                  | 1                     |
| Sim tick mean / p99 / max   | 3.6 / 8.4 / 19.1 ms | 3.2 / 6.9 / 10.6 ms   |
| Memory (JS heap) at the end | 250 MB              | 228 MB                |

### Where the main thread spends its time (production, ms per frame)

React covers both the HTML interface and the React components that build the 3D scene.

| Part                                  | Mean     | p50  | p95  | p99   | Max     |
| ------------------------------------- | -------- | ---- | ---- | ----- | ------- |
| three.js rendering (CPU side)         | 1.69     | 1.63 | 2.19 | 2.62  | 17.4    |
| React (components and commit)         | 1.23     | 0    | 1.27 | 8.83  | **678** |
| Browser internals                     | 0.61     | 0.46 | 0.95 | 4.60  | 28.2    |
| Sim tick (in frames that run one)     | 0.53     | 0    | 3.07 | 5.12  | 10.6    |
| Per-frame scene updates (`useFrame`)  | 0.39     | 0.39 | 0.68 | 0.87  | 4.5     |
| Other (input, minimap canvas, timers) | 0.08     | 0    | 0.39 | 0.71  | 4.7     |
| Garbage collection                    | 0.07     | 0    | 0    | 1.17  | 15.7    |
| Store update, events and audio        | 0.01     | 0    | 0.13 | 0.17  | 1.6     |
| **All busy time**                     | **4.61** | 2.64 | 8.24 | 17.07 | **702** |

In the dev build React averages 4.87 ms (p99 42.7 ms, max 1,362 ms) and all busy time
averages 8.62 ms. Rendering (1.76 ms) and the sim tick (0.61 ms) are much the same.

### Drawing

| Per frame              | Normal fog (20 % explored) | Whole map revealed |
| ---------------------- | -------------------------- | ------------------ |
| Draw calls, p50 / max  | 298 / 313                  | 329 / 335          |
| Triangles, p50 / max   | 3.46 M / 4.0 M             | 6.74 M / 6.82 M    |
| Instance data uploaded | about 3.0 MB, 110 calls    | 3.7 MB, 125 calls  |
| Median frame time      | 16.7 ms                    | 16.7 ms            |

- Revealing the whole map did not lower the frame rate (56.2 fps, the same freezes).
- Pixel scale 2 (the game's maximum) did not either: 55.8 fps against 56.3 at scale 1
  (30 s runs), with a 16.7 ms median in both. The freezes were 683 and 650 ms.
- Those two runs had no trace and still froze for as long, so tracing does not explain the
  freeze length.
- GPU time was not measured directly, and the frame cap could not be turned off in headless
  Chrome. So this shows the GPU kept up at 60 fps on this machine, not how much was spare.

## Cause 1: grass re-pack on every building change

[GroundCover.tsx](../apps/client/src/render/scene/GroundCover.tsx), second `useMemo` in
`useChunks`. When the list of player-placed buildings changes:

1. Every grass or flower chunk near **any** such building is filtered again, not just the
   chunks near the building that changed.
2. Each tuft in those chunks (about 41,000 tufts and flowers in total) is tested against
   **every** player-placed yard on the map: the yard list is not narrowed to the chunk.
3. Every one of those chunks is packed and uploaded to the GPU again.

So the cost grows with (tufts near buildings) × (all yards). In the production profile about
0.46 s of each freeze is the yard distance calculation itself
([villageGround.ts](../apps/client/src/world/villageGround.ts), `yardShape`). In the dev
build about 92–95 % of each freeze is inside this `useChunks` step (about 1.1 s of 1.3 s in
`shapeDistance`). Garbage collection is only 5–13 ms of a freeze.

The trigger is in [World.tsx](../apps/client/src/render/scene/World.tsx): all buildings
that were not there at the start, minus walls, from every player the local player knows of.

> From the code, a building you have never seen is not in this list, so with fog on it should
> only trigger a freeze once you know about it. Your own and your allies' buildings always
> do. The recordings did not tag each freeze with the building that caused it.

### Freeze length by game stage (production, seed 1)

| Snapshot  | Buildings during the run | Freezes recorded | Length     |
| --------- | ------------------------ | ---------------- | ---------- |
| Minute 5  | 98–108                   | 8 in 75 s        | 183–212 ms |
| Minute 10 | 124–131                  | 6 in 75 s        | 325–349 ms |
| Minute 15 | 146–159                  | 7 in 75 s        | 446–488 ms |
| Minute 20 | 170–172                  | 1 in 75 s        | 595 ms     |
| Minute 25 | 178–185                  | 5 in 60 s        | 634–702 ms |

Building counts are for all players and include starting buildings and walls, which do not
add to the cost. The length rises steadily with the number of buildings, which matches freezes that appear
with a bigger kingdom.

## Cause 2: the rest of a building change (40–70 ms)

With the grass fixed in a trial build, a frame in which the ground changes still takes
40–66 ms. The samples in these frames are in:

- ground flattening (`getHeightAt`, `toFootprintLocal`, `distanceToFootprint`);
- rebuilding **all water** whenever any height changes
  ([Water.tsx](../apps/client/src/render/scene/Water.tsx));
- the terrain update, which loops over every terrain vertex
  ([terrainGeometry.ts](../apps/client/src/render/scene/terrainGeometry.ts),
  `updateTerrainRegion`), plus the noise it uses;
- the village ground mask, region search in the sim, and a 6–12 ms tick in the same frame.

No single one of these dominates, and they were not timed separately.

## Cause 3: extra React work on fog and tree changes

- **Fog:** `knownBuildings`
  ([knowledge.ts](../apps/client/src/render/fog/knowledge.ts)) returns a **new array**
  every time vision changes (319–323 times in about 615 ticks, so about five times a
  second), even when the same buildings are in it. `World` and everything under it then
  regroups buildings, recomputes instance matrices and team colors, and creates new GPU
  buffers. In a trial that kept the old array when nothing changed, React's mean fell from
  0.32 to 0.23 ms per frame (1.23 ms as shipped), and buffer creation at p99 fell from 38
  per frame to 0 (compared with the shipped build).
  - From the code only, not checked on screen: this may also reset the windmill sail angle
    and speed each time (`SpinningParts.tsx`).
- **Trees:** a felled or harvested resource (64–67 ticks per minute) re-renders from
  [GameCanvas.tsx](../apps/client/src/render/GameCanvas.tsx) down.
  [Stumps.tsx](../apps/client/src/render/scene/Stumps.tsx) then checks about 5,700 trees
  against all building footprints: 12–20 ms in the long dev frames.
- **Dev build only:** many of the other 50–65 ms dev frames also spend 20–29 ms in React's
  development code (`jsxDEV`). Production does not run it. The profiler may inflate it;
  that was not checked.

## Simulation

Per tick, about 225 units (seed 1, first instrumented run; the other two runs were close or
faster).

| Run           | Mean    | p99     | Worst    | Ticks over 16 ms |
| ------------- | ------- | ------- | -------- | ---------------- |
| Seed 1, run 1 | 2.01 ms | 6.26 ms | 70.1 ms* | 5                |
| Seed 1, run 2 | 1.96 ms | 5.79 ms | 20.2 ms  | 4                |
| Seed 1, run 3 | 1.86 ms | 5.02 ms | 17.7 ms  | 2                |
| Seed 11       | 1.85 ms | 5.77 ms | 18.9 ms  | not counted      |

\* All systems were slow on that one tick, with no garbage collection, and it did not happen
in the next two runs, so it was probably the operating system. Seed 11 had no tick over
33 ms. Overall p50 was about 1.6 ms and p95 about 3.9 ms.

| System (own time unless noted)       | ms per tick | Share | Notes                                      |
| ------------------------------------ | ----------- | ----- | ------------------------------------------ |
| Targeting: `findBuildingTarget`      | 0.47        | 23 %  | about 31 calls a tick; scans all buildings |
| Pathfinding support: region cache    | 0.24        | 12 %  | 38,099 calls; up to 7.3 ms                 |
| Unit separation                      | 0.24        | 12 %  |                                            |
| Vision (fog)                         | 0.20        | 10 %  | updates 4 views a tick                     |
| `viewOf`                             | 0.14        | 7 %   |                                            |
| A* path search                       | 0.07        | 3 %   | up to 16.5 ms in a burst                   |
| AI thinking, including what it calls | 0.63        |       | p99 3.1 ms, max 12.1 ms                    |
| of which base management             | 0.33        |       | max 11.6 ms                                |
| Fighters (combat), including calls   | 0.58        |       |                                            |

"Including calls" rows overlap with the others.

**AI decisions do not pile up.** Computer players never think on the same tick (by design,
`ai/schedule.ts`, and so it was in the measurements). Ticks with AI thinking average about
2.0–2.2 ms (p99 5.2–6.7 ms), against 1.2–1.4 ms for the rest.

**Repeatable spikes:**

| Spike                                                                                                                     | Cost     |
| ------------------------------------------------------------------------------------------------------------------------- | -------- |
| A* burst after a computer player orders a group to move (9–23 paths, 40–42 k nodes, the per-tick limit, some unreachable) | 14–18 ms |
| One search for an unreachable goal (30 k nodes)                                                                           | 6.5–7 ms |
| AI searching for a building spot                                                                                          | 5–9 ms   |
| Rebuilding reachable regions                                                                                              | 4–7 ms   |
| `findCutOff` (would this wall or building cut off an area)                                                                | 4.7–7 ms |

An 18 ms tick plus rendering can drop one frame, which is a small hitch and not a freeze.

## Ruled out

- **Garbage collection.** Browser, production: 150 minor (109 ms in total, longest 3.1 ms)
  and 5 major (22 ms in total, longest 5.3 ms) in the 60 s GC trace; one frame spent
  15.7 ms in GC. Dev: longest GC event 11.4 ms. Node, 15 game minutes: about 325 minor and
  15 major, none over about 2.7 ms.
- **Store updates, events and audio:** 0.01 ms per frame on average, 1.6 ms at most. Audio
  was muted, so sound playback itself was not measured.
- **Fog drawing.** No sign of it in the slow frames. The cost related to fog is cause 3
  (React) and the sim's vision update (0.2 ms per tick).
- **Instancing uploads and draw calls.** About 3 MB a frame is uploaded (likely whole
  buffers sized for 1,024 units; the update code was not checked). Rendering stays at
  1.7 ms mean and 2.6 ms at p99.

## Trial fixes

Temporary production builds with the change applied only in memory; same snapshot, 60 s
each. They show the size of the gain and are not the final code.

| Build                                 | fps  | Worst freezes | React mean / max |
| ------------------------------------- | ---- | ------------- | ---------------- |
| As committed                          | 56.7 | 634–702 ms    | 1.23 / 678 ms    |
| B: test only the yards near the chunk | 59.4 | 111–129 ms    | 0.43 / 115 ms    |
| C: B + reuse unchanged grass chunks   | 59.7 | 41–66 ms      | 0.32 / 50 ms     |
| D: C + keep the known-buildings array | 59.7 | 36–66 ms      | 0.23 / 52 ms     |

D does not shorten the worst frames compared with C; it removes frequent small work.

## Proposed fixes, ranked by impact and effort

None of 1–5 changes gameplay. "Measured" means a trial build; other gains are estimates.

| #   | Fix                                                                                                                                                  | Impact                                                                                    | Effort       | Risk                                                                                                                                    |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Test each grass chunk only against the yards near it                                                                                                 | **Measured:** about 650 → 120 ms                                                          | Tiny         | Very low: each yard's bounds have 2 units of padding and the test needs 0.2, so the grass should look the same (not compared on screen) |
| 2   | Rebuild only the grass chunks affected by the changed building; keep the rest                                                                        | **Measured (with 1):** → 41–66 ms                                                         | Small        | Low. The trial's cache key was a shortcut; the real one must cover everything a chunk depends on, including ground height               |
| 3   | Keep the `knownBuildings` array when its contents are the same                                                                                       | **Measured:** less React work and no buffer churn; worst frames unchanged                 | Tiny         | Very low                                                                                                                                |
| 4   | Cheaper building-change frame: rebuild water only if a lake is affected, update only nearby terrain vertices, give Stumps the same nearby-only check | **Estimate:** shortens the remaining 40–66 ms; size unknown until timed one by one        | Small–medium | Low                                                                                                                                     |
| 5   | If 4 is not enough: spread grass, terrain and water updates over several frames; narrow the `GameCanvas` and `World` subscriptions                   | **Estimate:** no single long frame                                                        | Medium       | Medium: brief visual lag, more moving parts                                                                                             |
| 6   | Spatial index for `findBuildingTarget`; smaller spot search per AI decision; update regions only where needed                                        | **Estimate:** up to about 20 % of average tick time from targeting; shorter 5–9 ms spikes | Medium       | Must give identical results; test determinism                                                                                           |
| 7   | Spread or lower the A* limit per tick                                                                                                                | **Estimate:** 14–18 ms bursts shrink                                                      | Small        | **Changes game behaviour** (units get paths later) and replays; your decision                                                           |
| 8   | Upload only the used part of unit instance buffers                                                                                                   | Small                                                                                     | Small        | Low; first confirm what is uploaded                                                                                                     |

**Recommendation:** do **1, 2 and 3** as one milestone: small, client-only changes that
removed the 0.65 s freezes in the trial. Then measure again and do **4** if hitches are
still noticeable. Leave the simulation (6–7) alone for now; revisit it for slower machines,
bigger armies or the server running several matches.

Also noticed, not investigated: three.js repeatedly works out shader settings during the
shadow pass (about 4 ms per second), and one frame of about 30 ms compiled a shader in
mid-game.

## Fixes 1–3: result

_2026-12-01, one client-only milestone. No gameplay, simulation or pathfinding code changed._

1. **Each grass chunk is tested only against the yards near it**
   ([groundCoverChanges.ts](../apps/client/src/render/scene/groundCoverChanges.ts), `keptItems`).
   Outside its bounds a yard is at least 2 units away, and a tuft is only removed within
   0.2, so this cannot change which tufts are kept.
2. **Only affected grass chunks are rebuilt.** Each chunk has a signature: the placed
   buildings whose flattening area reaches it, the yards that can reach it, and the ruins
   that level ground in it (ground heights come only from non-wall buildings and ruins).
   [GroundCover.tsx](../apps/client/src/render/scene/GroundCover.tsx) keeps the last
   packed buffers of each rebuilt chunk and re-packs a chunk only when its signature
   changes, so a new building normally rebuilds one or two chunks.
3. **The known-buildings list keeps its array when the same buildings are in it**
   ([knowledge.ts](../apps/client/src/render/fog/knowledge.ts)). `World` used that array
   changing as its cue to re-check which ruins are explored, so ruins now have their own
   small subscription (`useExploredRuins`) that changes only when the set of explored ruins
   does.

### Measurements

Same scenario as the audit: seed 1, Hard computer players
(`defensive,aggressive,balanced`), the local seat computer-controlled (Hard, balanced),
fast-forwarded to minute 25. It reproduced the audit's snapshot exactly: 241 units and 178
buildings. Then 15 s warm-up and 60 s recorded, 1440×900, headless Chrome with Metal. Frame
times come from `requestAnimationFrame` and the browser's long-task reports, without a
Chrome trace this time. The production build is the normal minified one. During the runs the
machine's load average was 6–8 from other programs. The building list changed 7 times in every
recording.

| 60 s at minute 25            | Production before  | Production after (2 runs) | Dev before                    | Dev after             |
| ---------------------------- | ------------------ | ------------------------- | ----------------------------- | --------------------- |
| Average fps                  | 57.0               | 59.9 / 60.0               | 51.6                          | 58.8                  |
| Frame time p50 / p95 / p99   | 16.7 / 16.8 / 16.8 | 16.7 / 16.8 / 16.8        | 16.7 / 16.8 / 33.4            | 16.7 / 16.8 / 33.3    |
| Freezes (frames over 100 ms) | 5: 600–617 ms      | **0 / 0**                 | 5: 1,200–1,267 ms             | **0**                 |
| Frames over 34 ms            | 5                  | **0 / 0**                 | 18                            | 6                     |
| Worst frames                 | 617, 617, 600 ms   | 33 ms (two refreshes)     | 1,267, 1,250, 1,217 ms        | 83, 83, 83, 67, 50 ms |
| Long tasks (over 50 ms)      | 5: 604–632 ms      | none                      | 14: 5 of 1.2 s, 9 of 50–54 ms | 7: 50–93 ms           |

- In production the freezes are gone, and no frame took longer than two screen refreshes.
  The remaining work of a building change (cause 2) no longer shows as a long frame in the
  minified build. The audit's trial builds were unminified and traced, so their 41–66 ms
  are not directly comparable.
- The dev build still has a few frames of 50–93 ms. Fix 4 is the next step if these are
  noticeable in play.

### The grass is unchanged

- **Exact check:** a hash of every grass and flower instance buffer (positions, rotations,
  sizes, colors) after fast-forwarding, which rebuilt the grass a few hundred times on the way:

  | Map                                                                 | Chunks | Instances | Before     | After      |
  | ------------------------------------------------------------------- | ------ | --------- | ---------- | ---------- |
  | Prototype, local seat computer-controlled, minute 15 (34 buildings) | 113    | 41,235    | `df11c283` | `df11c283` |
  | Skirmish, 4 players, minute 25 (178 buildings)                      | 188    | 67,667    | `2f124411` | `2f124411` |

- **Screenshots** (map revealed, simulation paused, same tick): prototype
  [before](perf-audit-4p/fix-prototype-before.jpg) / [after](perf-audit-4p/fix-prototype-after.jpg),
  skirmish [before](perf-audit-4p/fix-skirmish-before.jpg) / [after](perf-audit-4p/fix-skirmish-after.jpg).
  2.2–2.8 % of pixels differ in each pair. The [difference image](perf-audit-4p/fix-skirmish-diff.jpg)
  shows only units (their animation keeps running) and single grass tips (the wind sway
  keeps running).
- New unit tests: the narrowed yard test keeps exactly what testing every yard keeps
  (20,000 tufts around a village of every yard kind), and the signature changes for
  buildings and ruins that reach a chunk and not for others.

The measuring hook was temporary and is not in the repository: it exposed the stores and
the three.js root to the script and let the computer play the local seat (`?localai`).

## Limits of this audit

- One machine, headless Chrome, 60 fps cap, 1440×900. Slower hardware will be worse;
  by how much is unknown.
- One browser scenario (seed 1) loaded from a saved match state, not played by hand. No
  mouse input, camera movement, open selection panels or sound.
- The production build was not minified, so function names would show in the profile.
- Combat was only what happened in the computer matches. A very large single battle was not
  set up and tested.
- No multiplayer: the Colyseus server and network sync were not measured.
- If you play the dev build, expect roughly double the freeze length and more small
  hitches than in production.
