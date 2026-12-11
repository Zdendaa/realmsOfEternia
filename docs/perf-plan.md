# Frame-rate plan: measurements, bisect and ranked fixes

_2026-12-07. Phase 1–3 of the performance task (measure, bisect, audit). Nothing in the
game's behaviour changed; the fixes below wait for review._

_2026-12-11: fixes 1, 2, 4 and 7 are done (F.1–F.4, results in [status.md](status.md));
the pixel-ratio cap and the shadow map were left out (they change the look)._

## Summary

- **On this Mac (M1 Pro, headless Chrome on the GPU, uncapped, pixel ratio 2, 1440 × 900
  CSS px), today's code is the fastest it has been since Phase 6c.** The bisect over the
  phase-end commits finds three steps that made frames dearer (fog of war in 6c: +1.8 ms;
  the KayKit forest in V.1–V.4: +0.4 to +1.2 ms; the village ground in G.1–G.3: +0.5 ms) and
  one that made them cheaper by more than all three (S1+S2, antialiasing once: −3.0 ms).
  Since S1+S2 (1 Dec) the frame time is flat within noise on both maps.
- The frame is **CPU-bound on the main thread in this setup**, not by React or the
  simulation but by WebGL submission. At 10 minutes on Four Corners, zoomed out over the
  middle: 7.5 ms per frame, of which ~6.4 ms is JavaScript in the render loop, and inside it
  **4.1 ms is `bufferSubData`**: every unit mesh re-uploads its whole 1024-unit buffers
  (2–3 MB per frame) even when it draws 0–16 units. The rest is ~420 draw calls per frame,
  of which **~250 are trees** (one per tree model per 60-unit chunk, in the main pass and
  again in the shadow pass).
- **The p95 frame is about twice the mean** (5 → 9.5 ms). It isn't the simulation (only
  1 frame in 20 runs a tick, +1.5 ms): the frame times are bimodal from GPU back-pressure.
  On a 120 Hz screen (8.3 ms budget) those frames are missed; on 60 Hz they are not.
- **Simulation spikes are real but rarer than the tournament suggests:** in one process the
  worst ticks are 27 ms (Four Corners) and 37 ms (Shrine Isles) up to minute 30, always
  **A\* path searches**, often two in a row. The tournament's 100–235 ms worst ticks come
  from eight matches sharing the CPU.
- **A likely cause of the drop in a real browser: any pixel ratio between 1 and 2.** The
  fog pass turns its 4× multisampling off only at pixel ratio ≥ 2. Browser zoom other than
  100 % on a Retina screen (90 % zoom = 1.8), Windows display scaling of 125–175 % or a
  scaled external monitor all land in between. At pixel ratio 1.75 the frame is **+1.2 to
  +1.3 ms slower than at 2** despite 23 % fewer pixels (5 min, Four Corners: 5.76 → 6.99 ms
  at the start view, 7.19 → 8.52 ms zoomed out, p95 16.8 ms), and the cost grows with the
  window. Fix 7.
- **Otherwise the drop you see in your browser is not reproduced here** (same result as
  the audit of 5 Dec). See [What I need from you](#what-i-need-from-you).

## Tools (new, and how to use them)

- **F9 overlay** (dev builds only, stripped from production): FPS, frame mean / p95 / max,
  render time and passes, draw calls and triangles per frame (summed over the fog pass's
  several renders), geometries / textures / programs, scene objects / meshes / instanced
  meshes and instances / skinned meshes / shadow lights, sim ticks per second with mean and
  max time, React commits per second and their time, JS heap. GPU time stays on the
  separate `?perf=1` counter (it must hook the WebGL context before the game makes it).
- **`?bench=1`**: hands your seat to a Normal Balanced computer player, so all four seats
  play; the view and fog stay yours. Also exposes the store and the renderer to the
  benchmark (dev and production; nothing is exposed without the parameter).
- **`node scripts/perf-bench.mjs --url <server>`** (no new dependencies: Chrome over CDP,
  muted, uncapped, pixel ratio 2, a fresh browser per map). Fixed seed 1, both maps, game
  minutes 0 / 2 / 5 / 10 (fast-forwarded), three camera poses (the start view; zoomed out
  over home; zoomed out over the middle), 1 s warm-up and 4 s of frames each. Writes JSON:
  frame mean / p50 / p95 / p99 / max and a histogram, JS time per frame, render time, draw
  calls, triangles, tick times, scene and GPU-memory counts, heap. Options:
  - `--profile`: a CPU profile and a trace per pose, split into simulation, React, Zustand,
    frame callbacks, render, interface, audio, GC, style / layout / paint, with the top
    functions (dev server only: it sorts code by source file).
  - `--calls`: every draw call for a second, by pass (main or shadow) and by what it draws.
  - `--uploads`: buffer attributes re-uploaded each frame.
  - `--off shadows|forest|shadow-forest|units`: takes one thing out at runtime to see its
    cost.
  - `--ff-profile`: times and profiles every simulation tick of the fast-forwards.
  - `--profile-ticks 11923,14993`: replays to those exact ticks (the sim is deterministic,
    real-time ticks are held) and profiles them alone.
  - `--passive`: no `bench` parameter (older commits), seat 0 is an idle human.
- Older commits: each is checked out in a worktree with its own dev server, measured with
  `--passive` and today's script (the script finds the store and the R3F root itself).

Caveats: headless Chrome on the same Mac as the code, not your browser. Runs heat the
machine (a map measured right after a 30-minute run read ~3 ms slower), so every series
measures HEAD first and last (drift here: < 2 %) and cools down 30 s between commits. The
WebGL timer query on ANGLE/Metal reads above the frame interval, so GPU time is used only
to compare runs; pixel ratio 1 against 2 is the cleaner test of fill cost.

## Baseline (production build, `?bench=1`, both maps)

Frame times in ms. Draw calls: `renderer.info` (and, from `--calls`, main + shadow pass
calls counted at `renderBufferDirect`).

| Map          | Min | Pose       | Frame | p95  | Max  | JS   | Calls           | Triangles | Tick mean / max | Units |
| ------------ | --- | ---------- | ----- | ---- | ---- | ---- | --------------- | --------- | --------------- | ----- |
| Four Corners | 0   | home       | 5.04  | 9.5  | 13.6 | 4.72 | 225 (142 + 127) | 2.86 M    | 1.19 / 1.8      | 192   |
| Four Corners | 0   | center-far | 6.59  | 11.9 | 14.0 | 6.36 | 323 (195 + 173) | 4.46 M    | 1.23 / 1.7      | 196   |
| Four Corners | 5   | home       | 5.71  | 10.1 | 11.9 | 5.45 | 265 (150 + 151) | 3.22 M    | 1.46 / 2.0      | 201   |
| Four Corners | 5   | center-far | 7.61  | 13.2 | 42.4 | 7.14 | 370 (214 + 185) | 4.93 M    | 1.88 / 3.2      | 199   |
| Four Corners | 10  | home       | 6.41  | 11.1 | 13.6 | 6.05 | 315 (158 + 180) | 3.52 M    | 1.74 / 2.5      | 207   |
| Four Corners | 10  | home-far   | 6.98  | 12.3 | 13.3 | 6.60 | 413 (234 + 201) | 4.49 M    | 1.84 / 3.8      | 207   |
| Four Corners | 10  | center-far | 7.52  | 13.5 | 15.3 | 7.21 | 383 (221 + 192) | 4.95 M    | 2.00 / 3.8      | 210   |
| Shrine Isles | 0   | home       | 4.93  | 9.4  | 10.4 | 4.61 | 219 (147 + 116) | 2.64 M    | 1.25 / 1.9      | 192   |
| Shrine Isles | 0   | center-far | 5.93  | 10.0 | 14.3 | 5.67 | 324 (192 + 176) | 3.64 M    | 1.35 / 2.1      | 196   |
| Shrine Isles | 5   | home       | 5.59  | 10.1 | 24.4 | 5.24 | 292 (163 + 164) | 3.02 M    | 1.71 / 5.5      | 206   |
| Shrine Isles | 5   | center-far | 6.28  | 11.4 | 22.4 | 5.90 | 344 (202 + 180) | 3.89 M    | 1.77 / 3.4      | 204   |
| Shrine Isles | 10  | home       | 6.01  | 10.1 | 18.9 | 5.68 | 286 (188 + 144) | 3.27 M    | 2.03 / 4.5      | 201   |
| Shrine Isles | 10  | center-far | 6.88  | 12.3 | 14.8 | 6.54 | 374 (214 + 191) | 4.25 M    | 1.69 / 2.3      | 202   |

The dev build reads the same within ~0.2 ms (the cost is not in React's dev mode); its
worst frames are higher (24–84 ms against 11–53 ms). Later in the match (dev, Four
Corners, center-far): 8.3 ms at 20 min, 8.1 ms at 30 min. No leak: heap 350–470 MB,
programs 39–44 and scene objects ~600 stay level to minute 30; geometries grow slowly
(128 → 155) as new building types and ruins appear.

## Where the frame goes

Four Corners, 5 min, zoomed out over the middle (dev build, CPU profile, per frame of
~7.0 ms):

| Part                                          | ms per frame |
| --------------------------------------------- | ------------ |
| (a) simulation (10 ticks a second, averaged)  | 0.12         |
| (b) React render and commit (dev mode)        | 0.3          |
| (c) Zustand updates and selectors             | < 0.01       |
| (d+e) frame callbacks and `renderer.render`   | 5.9          |
| …of which `bufferSubData` (buffer uploads)    | **4.1**      |
| …of which other WebGL calls and three.js      | ~1.8         |
| (f) interface JS (minimap, panels)            | 0.03         |
| (f) style, layout, paint (trace)              | ~0.1         |
| (g) garbage collection                        | 0.02–0.1     |
| browser native (compositing, GPU process IPC) | 1.0–1.2      |

What each part of the scene costs (production, minute 0, start view / middle zoomed out;
taken out at runtime with `--off`):

| Taken out                                  | Frame Δ                             | Draw calls     | Triangles |
| ------------------------------------------ | ----------------------------------- | -------------- | --------- |
| shadows                                    | −1.37 / −1.41 ms                    | 226 → 110      | −1.5 M    |
| forest (trees and boulders)                | −0.67 / −1.98 ms                    | 226 → 120 / 92 | −1.9 M    |
| forest casts no shadow                     | −0.46 / −0.75 ms                    | → 149 / 180    | −1.3 M    |
| units (194 units, 26 draw calls)           | **−1.11 / −1.22 ms**, p95 9.4 → 5.1 | −26            | −0.5 M    |
| pixel ratio 2 → 1 (5 min, 4× fewer pixels) | −0.83 / −0.91 ms                    |                |           |

Draw calls by what they draw (10 min, middle zoomed out, 421 per frame: 225 main + 196
shadow): forest trees ~110 + ~140 (12–52 trees per call), ground cover 21 (≈940 tufts per
call), units and their attached props a few each, about 10 calls for empty instanced
meshes.

## Bisect (Phase 2)

Dev server per commit, `--passive` (seat 0 idle), minutes 0 / 5 / 10, mean of the three.
Prototype map (one player and the skeleton camps) for Phase 6 → 9, where Four Corners
doesn't exist yet; Four Corners from AI.7; Shrine Isles from W.2.

| Commit                                    | Map          | Start view      | Zoomed out       | Calls   | Triangles   |
| ----------------------------------------- | ------------ | --------------- | ---------------- | ------- | ----------- |
| 3400d64 Phase 6 complete                  | prototype    | 4.70 (p95 8.3)  | 5.18 (9.3)       | 168–213 | 0.96–1.09 M |
| ff06b7e **6c.4 (fog of war)**             | prototype    | **6.49** (12.3) | **6.96** (13.3)  | 160–205 | 0.83–0.96 M |
| 1961efd Phase 7 complete                  | prototype    | 6.55 (12.4)     | 6.96 (13.2)      | 160–205 | 0.83–0.96 M |
| 2bb09a2 6b.6 (heroes, siege)              | prototype    | 6.78 (12.4)     | 7.21 (13.2)      | 170–215 | 0.86–0.99 M |
| 58d8ea7 AI.7                              | prototype    | 6.83 (12.9)     | 7.23 (13.1)      | 170–215 | 0.88–1.01 M |
| e4e1bcc 9.5                               | prototype    | 6.81 (12.5)     | 7.26 (13.4)      | 170–215 | 0.88–1.01 M |
| 0cb2721 today                             | prototype    | 4.85 (9.1)      | 5.86 (11.0)      | 256–319 | 2.60–3.97 M |
| 58d8ea7 AI.7                              | Four Corners | 6.88 (12.7)     | 7.29 (13.8)      | 151–203 | 1.01–1.22 M |
| e4e1bcc 9.5                               | Four Corners | 6.84 (12.7)     | 7.32 (13.5)      | 151–203 | 1.01–1.22 M |
| b1634ba S.6 (sound done)                  | Four Corners | 6.86 (12.6)     | 7.32 (13.5)      | 151–203 | 1.01–1.22 M |
| afba6cd **V.4 (KayKit forest, facets)**   | Four Corners | **7.24** (13.7) | **8.53** (15.7)  | 200–327 | 2.65–4.28 M |
| 2e63d19 **G.3 (village ground)**          | Four Corners | **7.72** (14.2) | **9.01** (16.1)  | 204–317 | 2.58–4.21 M |
| 6561f27 **S1+S2 (antialiasing once)**     | Four Corners | **4.69** (8.7)  | **6.11** (11.4)  | 204–317 | 2.58–4.21 M |
| ae16ca5 fire and smoke                    | Four Corners | 4.71 (8.7)      | 6.01 (11.2)      | 204–317 | 2.58–4.21 M |
| 5281130 menus, saves, offline             | Four Corners | 4.87 (9.2)      | 6.05 (11.3)      | 204–317 | 2.58–4.21 M |
| 847b3c4 icon menus                        | Four Corners | 4.67 (8.6)      | 5.97 (11.0)      | 204–317 | 2.58–4.21 M |
| ced04df more stone                        | Four Corners | 4.71 (8.7)      | 6.22 (11.5)      | 206–316 | 2.61–4.20 M |
| 8dcec5f polish done (shrine, silhouettes) | Four Corners | 4.83 (9.0)      | 6.26 (11.7)      | 210–317 | 2.67–4.19 M |
| 3b8416e W.3 (sea)                         | Four Corners | 4.82 (9.0)      | 6.33 (11.6)      | 210–317 | 2.67–4.19 M |
| 0cb2721 today                             | Four Corners | 4.76–4.84 (9.0) | 6.09–6.17 (11.4) | 210–317 | 2.67–4.19 M |
| 4283e5d W.2                               | Shrine Isles | 4.65 (8.6)      | 5.18 (9.8)       | 203–316 | 2.43–3.35 M |
| 3b8416e W.3 (sea)                         | Shrine Isles | 4.66 (8.3)      | 5.36 (10.0)      | 204–317 | 2.46–3.37 M |
| 40ec8b4 W.5                               | Shrine Isles | 4.68 (8.6)      | 5.42 (10.1)      | 204–317 | 2.46–3.37 M |
| 0cb2721 today                             | Shrine Isles | 4.68–4.70 (8.6) | 5.38–5.41 (10.0) | 204–317 | 2.46–3.37 M |

Top offenders, in this setup:

1. **6c.2 fog of war rendering: +1.8 ms.** The fog pass draws the scene into its own
   multisampled target and then to the screen. S2 removed that MSAA at pixel ratio 2 only:
   **at any pixel ratio below 2 the cost is still there**, and between 1 and 2 (browser
   zoom, display scaling) it is paid at near-Retina resolution: +1.2 to +1.3 ms at 1.75
   against 2.
2. **V.1–V.4 KayKit forest and faceted terrain: +0.4 ms (start view) to +1.2 ms (zoomed
   out)**; triangles 1.0 → 2.65–4.3 M, draw calls +50 to +120.
3. **G.1–G.3 village ground: +0.5 ms.**

Phases 7, 6b, AI and 9 (Library, research) cost ≤ 0.25 ms each; nothing after 1 Dec moves
the frame by more than the noise (~0.2 ms).

## The usual suspects, with evidence

Rendering

- **Instancing:** units (baked GPU skinning, one instanced mesh per character kind), trees,
  rocks, grass, props, rings, health bars, projectiles are all instanced; no per-unit
  clones of materials or glTF scenes. **But every dynamic instanced mesh marks its whole
  buffers for upload every frame** (`villagerInstances.ts`, `soldierInstances.ts`,
  `attachedProps.ts`; the smoke puffs of `StatusEffects` and `BuildingFires` upload at
  count 0): 90–175 attributes, 2–3 MB per frame. A prototype that uploads only the used
  range measured **−0.5 to −1.4 ms (10–18 %) at every time point** (reverted; fix 1).
- **Draw calls:** ~420 per frame zoomed out; about 60 % are trees (fix 2). ~10 calls go to
  empty instanced meshes.
- **Skinned units:** no `AnimationMixer` per unit: animation is baked into a bone texture
  and sampled on the GPU, so off-screen units cost only their share of the instance upload.
  LOD for units is not worth it now (units off = 26 draw calls, 0.5 M triangles; the cost
  was the uploads).
- **Shadows:** one sun, a 4096² map that follows the camera and is redrawn every frame:
  1.4 ms. Trees are the biggest casters (0.5–0.75 ms). Map size 2048 saves 0.3–0.4 ms
  (audit of 5 Dec). Static shadow caching doesn't fit a camera-following shadow frustum
  without a bigger redesign; not proposed.
- **Frustum culling:** static instances cull per 60-unit chunk; units, rings, projectiles,
  graves and stumps draw with culling off (cheap: GPU-skinned and few calls).
- **Post-processing, overdraw:** the fog pass (one full-screen pass) is the only
  post-process; fire and smoke cost ~0.2 ms (audit of 2 Dec).
- **Pixel ratio** capped at 2 already; 2 → 1 saves ~0.85 ms here. Antialiasing: the canvas
  has none; the fog pass multisamples at pixel ratio 1 (see offender 1).
- **Textures and models:** GLB, shared atlas materials; GPU memory stable (73–85
  textures). KTX2 / meshopt would shorten loading, not frames; not proposed.
- **Terrain and fog of war:** the terrain is built once; the fog texture is a small
  `DataTexture` updated when vision changes (0.02 ms per frame in the profile).

React and state

- React commits: 0.1–0.7 ms per frame in the dev build (the start view's whole HUD), not
  per entity: units, rings, bars and projectiles are imperative instanced renderers driven
  by `useFrame`, interpolation runs on refs. Zustand selectors: under 0.01 ms per frame
  (narrow selectors). Interface and minimap JS: 0.03 ms; style, layout and paint: ~0.1 ms.

Simulation and AI

- Mean tick 1.2–2.4 ms (10 a second: 0.1–0.25 ms per frame on average).
- Spikes: worst 27 ms (Four Corners) / 37 ms (Shrine Isles) up to minute 30, 0–9 ticks over
  16 ms per 10 game minutes, none over 50 ms. Replayed and profiled alone, every one is
  **A\* searches** (`astar.ts` `expand`, `search`, `octile`, `push`: 30–55 ms of each
  slow tick pair), on Shrine Isles with the neck-gate estimate (`zones.ts`), once with a
  building-spot search. They often come in pairs on consecutive ticks.
- Average hot spots: `findBuildingTarget` scans every building for every fighter looking for
  a target, and `distanceToFootprint` → `toFootprintLocal` allocates and computes cos/sin
  per call (0.16 ms per tick together). Vision updates, separation and target grids are
  already spatially indexed.
- A Web Worker for the sim would move 0.1–0.25 ms per frame and the spikes off the main
  thread; the spikes alone are better fixed where they come from (fix 4).

Memory and GC

- GC: 0.02–0.1 ms per frame; no per-frame `new Vector3/Matrix4` in hot `useFrame` paths
  (lookup maps are rebuilt once per tick). Heap level over 30 minutes; no leak found.

## Fixes, ranked by gain per effort

| #   | Fix                                                                                                                                                                                                                                                           | Expected gain (measured where noted)                                                                   | Effort    | Risk                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------- | --------------------------------------------------- |
| 1   | **Upload only the used part of dynamic instance buffers**, skip empty meshes (units, their hats/tools/loads, smoke puffs). No visual change.                                                                                                                  | **−0.5 to −1.4 ms per frame, 10–18 % (prototype measured)**; most of the 2× p95 at the start view      | S         | Low                                                 |
| 2   | **Trees: fewer draw calls.** First try larger chunks (one constant, measure); then one `BatchedMesh` per chunk holding every tree model (1 call per chunk per pass instead of up to 9). No visual change.                                                     | −0.4 to −1.0 ms zoomed out (forest without its draw calls, est. from `--off`); 250 → ~60 calls         | S, then M | Medium (shadow depth with batches, felling repacks) |
| 3   | **Graphics quality: Low / Medium / High** in the settings: shadows (off / 2048 / 4096), pixel ratio (1 / up to 1.5 / up to 2), grass and flowers (off / sparse / full), fog-pass MSAA at pixel ratio 1 (off / on / on), fire and smoke. Default High = today. | Low vs High measured here: shadows −1.4, pixel ratio −0.85, grass −0.2 to −0.5, so about −2.5 to −3 ms | M         | Low                                                 |
| 4   | **Sim spikes: spread path searches over ticks** with a deterministic per-tick budget (expanded cells, not time), and reuse paths for units of one squad going to one goal.                                                                                    | Worst ticks 27–37 → < 10 ms (est.)                                                                     | M         | **Changes AI timing: tournament results move**      |
| 5   | **Sim hot spots without behaviour change:** buildings in a spatial grid for `findBuildingTarget`; `distanceToFootprint` without allocation and with the building's cos/sin computed once.                                                                     | −0.15 to −0.3 ms per tick; the tournament must stay identical (checked before commit)                  | S         | Low                                                 |
| 6   | **`pnpm perf` guard:** runs the benchmark (production build, both maps, 0 / 5 min, two poses) and fails when draw calls (+10 %) or frame mean / p95 (+20 %, noise is ~10 %) exceed thresholds stored in `perf-thresholds.json`.                               | Catches regressions like the uploads early                                                             | S         | Low (thresholds per machine: they are this Mac's)   |
| 7   | **Fog pass MSAA by drawing-buffer size, not by `pixelRatio >= 2`**: no multisampling above ~1.5 × CSS resolution (zoomed Retina, 125–175 % scaling), 4× only at pixel ratio ~1. Part of fix 3's quality switch.                                               | **−1.2 to −1.3 ms at pixel ratio 1.75 (measured)**, more in a bigger window; nothing at exactly 1 or 2 | S         | Low (edges at 1.5–1.9 get as rough as at 2)         |

Order: 7 and 1 first (small, measured, no visual change at pixel ratio 2), 5, 6 (the guard
right after, so it starts from good numbers), 2, 3, then 4 after your decision. Each step: fix → benchmark before/after → commit with
the numbers → push; a fix that doesn't measurably help is reverted.

## Decisions for you

1. **Path-search budget (fix 4)** changes when computer players' units get their paths,
   so the tournament results will differ (not identical). Alternatives: move the whole
   simulation into a Web Worker (keeps results identical, but a large change to the client
   architecture and to the Phase 10 multiplayer plan), or leave the spikes (27–37 ms, a few
   per 10 minutes). **My recommendation: the budget (fix 4)**, with the tournament before
   and after documented.
2. **Trees (fix 2):** `BatchedMesh` keeps the look. Distance level of detail or impostors
   for the border forest would save more triangles but change how far trees look. **My
   recommendation: `BatchedMesh` only.**
3. **Quality presets (fix 3):** should Low drop shadows entirely, or keep a 1024² map? Is
   the default High (today) right, or should the game pick Medium on first start when the
   frame rate is low?

## What I need from you

My measurements can't show your drop. In the bisect, today's code is faster than every
commit from 6c to G.3 on this Mac. To find what differs, tell me:

- the browser and its version, the screen (built-in Retina or external, and its refresh
  rate: 60 or 120 Hz), and whether the window is full screen;
- **the browser zoom (Cmd + 0 resets it) and the display scaling**: `devicePixelRatio` in
  the browser console shows the pixel ratio the game sees (2 or 1 is fine, anything in
  between is the slow case above);
- whether you play the dev server (`npx pnpm@10 dev`) or a build;
- when the drop shows (from the start, or after a while; which map, how many players, the
  camera zoomed in or out);
- your settings (shadows, all health bars, the stats panel) and whether the AI inspector or
  dev panels are open.

Or run the benchmark against your own window size: `node scripts/perf-bench.mjs --url
http://localhost:5173 --size <w>x<h> --dpr <1|2>`, or open `?perf=1` and press F9 in a
dev build, and send me the numbers.
