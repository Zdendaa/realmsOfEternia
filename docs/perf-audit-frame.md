# Frame-time audit after the polish steps and W.1–W.3

_2026-12-05._ Asked because the frame rate dropped a lot in a real browser, while the
headless checks (capped at 60 fps) showed nothing.

## Method

- Headless Chrome on the same Mac, with the GPU (`--use-angle=metal`), no frame cap
  (`--disable-gpu-vsync --disable-frame-rate-limit`), muted, at device pixel ratio 2
  (`--force-device-scale-factor=2`, 2880 × 1626, like a Retina screen) unless noted.
- Dev server (`pnpm dev`) for every measurement, so the numbers compare among themselves.
- Scene: 4 players (3 computer players), the simulation fast-forwarded by 6000 ticks
  (10 minutes) or 15000 (25 minutes), the camera at full zoom-out over a start's edge with
  forest, units and buildings in view, fog of war as in play.
- Per configuration: 4 s of frames (400–1100). Frame = mean time between
  `requestAnimationFrame` calls; CPU render = JavaScript time inside `renderer.render`;
  GPU = `EXT_disjoint_timer_query_webgl2` around each frame's render; draw calls and
  triangles from `renderer.info`.
- Features switched off one at a time at runtime through the three.js scene (x-ray
  silhouettes, water, shrine markers, flowers, grass), the shadow map halved, shadows off.
  Costs that can't be switched at runtime (P.5's depth-stencil target and canvas stencil)
  are covered by measuring older commits in a separate worktree.
- Noise: the same configuration measured at the start and end of a run differs by up to
  10 %; only differences beyond that mean anything.

## Results

Four Corners, simulation paused, pixel ratio 2 (milliseconds per frame):

| Off                         | Frame | CPU render | GPU  | Calls | Triangles |
| --------------------------- | ----- | ---------- | ---- | ----- | --------- |
| nothing (baseline)          | 8.62  | 8.76       | 7.35 | 328   | 4.30 M    |
| x-ray silhouettes (P.5)     | 8.49  | 8.63       | 7.32 | 323   | 4.20 M    |
| water (lakes)               | 8.56  | 8.69       | 7.34 | 327   | 4.26 M    |
| shrine markers (P.6)        | 8.49  | 8.64       | 7.28 | 330   | 4.32 M    |
| flowers (P.2)               | 8.41  | 8.55       | 7.31 | 313   | 4.28 M    |
| grass                       | 8.12  | 8.21       | 7.04 | 302   | 4.07 M    |
| shadow map 4096 → 2048      | 8.21  | 8.33       | 6.99 | 327   | 4.28 M    |
| shadows off                 | 6.46  | 6.49       | 5.21 | 168   | 2.07 M    |
| nothing (again, at the end) | 9.48  | 9.52       | 7.88 | 327   | 4.28 M    |

Shrine Isles, the same way: baseline 5.40 ms (GPU 4.56); water off −0.19 ms (GPU −0.25),
x-ray −0.09, shrine 0, flowers 0, grass −0.17, shadow map 2048 −0.29, shadows off −1.43.
Over a bay with water on most of the screen: baseline 5.16, water off 5.01 (GPU 4.26 →
4.10), shadows off 3.82.

Before the polish steps (`ced04df`) against now (`3b8416e`), Four Corners, pixel ratio 2:

| Scene                      | Before: frame / GPU   | Now: frame / GPU      |
| -------------------------- | --------------------- | --------------------- |
| 10 min, simulation paused  | 8.54–8.73 / 7.04–7.35 | 8.62–9.48 / 7.35–7.88 |
| 10 min, simulation running | 5.52–5.90 / 4.67–4.99 | 5.62–5.78 / 4.81–5.35 |
| 25 min, simulation running | 4.59–4.61 / 3.61–3.62 | 4.54–4.61 / 3.59–3.60 |

Simulation tick at 25 minutes (300 ticks): before 1.15 ms mean, 2.2 p95, 6.3 max (169
units, 121 buildings); now 1.49 mean, 3.5 p95, 8.5 max (193 units, 128 buildings).

## Findings

- No step since the polish plan (P.2 flowers, P.4 shadow bias, P.5 silhouettes and their
  stencil buffers, P.6 shrine, W.3 water) costs more than about 0.3 ms per frame in these
  scenes, and the frame time before and after the polish steps is the same within noise.
- The biggest render costs are older: shadows (1.4–2.2 ms, a second pass over every
  caster), then grass (0.2–0.5 ms). Halving the shadow map saves 0.3–0.4 ms.
- The simulation tick got about 0.35 ms dearer on average and 2 ms at its worst (more
  units, and the computer players' shrine logic); at 10 ticks a second that is a few percent
  of a core, felt as an occasional longer frame.
- The drop seen in the real browser is therefore not reproduced here. Differences left
  between this setup and the real browser: the window size, the display's refresh rate
  (a 120 Hz screen shows any frame over 8.3 ms as a dropped frame), the browser profile's
  saved settings (shadows, all health bars, stats panel), open dev panels (the AI
  inspector), extensions and DevTools, and the stage of the game being played.
