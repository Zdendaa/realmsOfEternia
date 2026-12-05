# Playtest polish: plan

Status: **approved 2026-12-05; P.1–P.7 done and reviewed 2026-12-05 (no further AI tuning for now).** Decisions: silhouette always on for own/allied units; shrine bonuses as proposed; tinted church model for now; old saves may stop loading after P.3 and P.6.

Six items from playtesting, built as separate milestones in this order (cheap and safe first, the
centre last). Each milestone: `check` + `build`, a muted headless-Chrome check for visual
changes (servers and browsers closed afterwards), commit, push, then stop for review.

## P.1 Hero card jumps the camera

`ui/heroes/HeroStrip.tsx`: a click now only selects; the camera moves on double click.
Change: a click selects **and** calls `cameraRig.lookAt` on the hero (a fallen hero: its
grave, as now). Double click stays as an alias. Tooltip updated. UI only, no sim change.

## P.2 Flowers on the ground

Flowers are placed at `groundLevel.at(x, z) − 0.02` at their centre only
(`GroundCover.tsx` `packChunk`). Likely causes: the cluster is wider than the sink, so on
slopes its downhill side floats; or the height lookup interpolates differently from the
terrain mesh's triangles. First I measure (flower base vs. a raycast onto the terrain mesh
in the browser), then fix the cause: sample the height the same way the mesh is triangulated
and sink by slope × cluster radius (the same trick for grass). Cosmetic, client only.

**Done:** measured, the height was right (lookup and terrain mesh use the same function; on these hills they differ by ~0.003). The mesh had no stems: blossoms hung 0.31–0.45 above the ground and only nearby grass hid that. Each blossom now has a stem (two crossed blades) and the cluster two leaves, rooted 0.04 below the ground, coloured grass green and lit like grass blades (`aStem` attribute in the flower material).

## P.3 Rocks never inside trees

Cause found: in `shared/map/decorations.ts` each scatter rule has its own spacing grid, so the
120 scattered rocks only avoid each other, not the 8000 forest/border trees placed before
them (groves already avoid everything). Fix: one shared occupancy grid across all rules, with
a clearance based on both objects' size (rock radius × scale + trunk radius). Deterministic
as before, but the world changes: **older Four Corners and prototype saves stop loading**
(same as the last stone change). Test: no rock within clearance of any tree on every map.

**Done:** a body grid shared by all rules and groves keeps trees and rocks apart by their two
radii (pine 1.68 × scale, rock 1.10 × scale; leafy crowns are wider but start above any rock).
Forests are unchanged (same random sequence); rocks that touched a tree moved. Before: 29 of 60
rocks on the prototype map and 55 of 288 on Four Corners touched a tree, now none; rock counts
are the same. Stone: Four Corners 2931 → 2935 in total, per start within 70 of the Town Hall
387–463 (was 395–433); the prototype map 640 → 590, and only 21 near its Town Hall (was 61:
it has no quarry, its rocks are scattered at random). `SAVE_VERSION` 1 → 2.

The new layout exposed an AI bug: a computer player marked a guarded deposit clear when it saw
only the deposit's middle at the edge of its sight, built a mine there, and the camp destroyed
it (three times in one test match). It now needs the whole camp ground (8 points 5 from the
deposit) in sight before calling a deposit clear; seeing enemies there still marks it held.
Two tests were adjusted: the storehouse test measures where a serf stood when it delivered
(not after it set off again in the same tick), and at minute 5 a computer player that already
opened with its iron mine needs 2 soldiers instead of 5 (it catches up by minute 7; the
ten-minute check is unchanged).

## P.4 Shadows that touch their objects

Likely "peter-panning": `shadow-normalBias 0.03` plus `bias −0.0004` push the shadow away from
the contact line, worst at the largest shadow extent (110 → texel ~0.054); plus props whose base
doesn't reach a sloped ground. Plan: close-up screenshots of rocks and buildings (before),
then scale `normalBias` with the current texel size instead of a fixed value, lower `bias`,
check the acne doesn't come back, and sink rocks/props slightly by slope where their base
floats. Screenshots after at near, mid and far zoom. Client only.

**Done:** the cause was the depth bias. `shadow-bias −0.0004` is in depth units, and over the
light's 480-unit depth range that is ~0.19 world units along the sun ray: nothing that close
to a surface cast a shadow on it, which left a sunlit rim around every rock and at wall bases.
Now −0.00005 (~0.024) and a normal bias of one texel (it follows the zoom, was a fixed 0.03).
Compared in screenshots at near, mid and far zoom: the rims are gone, no shadow acne on walls,
roofs or slopes. Sinking props was not needed.

## P.5 Own and allied units visible through trees

Options: fading trees near units (needs per-instance transparency on 8000 instanced trees,
sorting problems, a uniform list of positions) or an **x-ray silhouette** (recommended: far
cheaper). Each unit mesh is already one instanced mesh per kind with a per-instance team
colour (`aTeam`). I add a second draw of the same instanced geometry with a flat material:
same baked-animation vertex shader, team colour, `depthFunc: Greater`, no depth write, so it
shows only where something is in front of the unit. A per-instance flag (1 for own/allied,
0 for enemies and neutrals) discards the rest; enemies in fog aren't in the buffer anyway.
A stencil bit written by the normal pass stops a unit's own arms/torso from silhouetting
each other. Cost: one extra draw call per unit kind, no per-frame React work (the flag is
written where `aTeam` already is). Gear/props stay without silhouette.

Decision for you: show the silhouette **always** for own/allied units (like many RTS games,
simplest; it also shows behind hills and buildings), or **only while the unit is fighting**
(the flag from combat state, a few lines more). I recommend always.

**Done (always on, as decided):** as planned, plus two details found while building it: the
silhouette is pulled 0.6 toward the camera along the view ray (a unit's own arms, grass and the
ground at its feet don't trigger it), and the fog pass's scene target got a depth-stencil
texture for the stencil. Player colour at 75% opacity. Checked in the browser: own soldiers and
archers inside a forest show through the crowns, the skeletons fighting them don't, partly hidden
units are outlined only where hidden, units in the open look as before. In that scene: 9 extra
draw calls (561 instanced meshes in the scene). Siege engines have no silhouette yet.

## P.6 The centre worth fighting for (sim)

Today the centre (0, 0) already holds gold 800 at (0, −15), iron 900 at (0, 15) and a camp of
24 skeletons, and four contested quarries lie around it. What it lacks is a lasting reason to
hold it. Proposal (all symmetric, equal distance from all four corners, seeded, in `@roe/sim`):

- **Shrine of Eternia**, a neutral landmark at (0, 0) after its camp is cleared (data in
  `game-data`, the map gets a `landmarks` entry; model: the church from the hexagon pack, tinted;
  a better model later if you want one).
- **Capture:** a side's units within radius 8 and no enemy units there fill a capture bar
  (~20 s); an enemy present freezes it, an enemy alone drains it and then captures. Same
  "contested" rule as hero revival. Owner and progress live in `GameState`, so server, clients,
  saves and replays agree. Not destructible.
- **Bonus to the owner (proposal, adjustable numbers):** +1 gold every 5 s; owned heroes
  within 20 gain experience over time; own units within 20 heal 1 HP/s. Shown in the HUD and
  minimap (owner colour); alerts "the Shrine was taken".
- **Neutral guard:** the existing centre camp stays (it is the gate to the shrine). No respawn
  for now.

Tests: capture/contest/drain rules, bonus ticks, determinism, save/load, 2- and 4-player
fairness (equal distance). Older saves stop loading if the map definition changes.

Decision for you: are these three bonuses right, or do you want another (e.g. research
discount, extra vision)?

**Done:** as proposed, with these differences found while building it:

- The middle camp stays one camp of 24 at (0, 0), its guards standing on a square ring 5.5
  around the shrine (inside the capture radius, so it must be cleared first). Four camps on the
  diagonals were tried first and dropped: they stood on the corner-to-corner routes.
- The landmark clears the ground around it (radius 12) **after** the trees are scattered.
  Leaving it out of the scatter instead changed the random sequence and with it every forest on
  the map; a test match series showed Hard Balanced overrun in 11 of 12 seeds instead of 5.
- Bonuses go to the holder only (not its allies); heal and experience come in 5-second steps
  (5 health, 5 experience). Owner shown by the shrine's roof, the ring, the minimap and a banner
  for everyone; no sound yet (none fitting).
- `SAVE_VERSION` 2 → 3.

Personality tournament (Four Corners, duels, seeds 1–6 from both sides, 45-minute limit), wins of
the first named – the second, undecided left out:

| pairing                        | before | after |
| ------------------------------ | ------ | ----- |
| Normal Balanced vs Aggressive  | 10–2   | 9–3   |
| Normal Balanced vs Defensive   | 1–6    | 0–6   |
| Normal Aggressive vs Defensive | 3–4    | 3–4   |
| Hard Balanced vs Aggressive    | 7–5    | 7–5   |
| Hard Balanced vs Defensive     | 0–11   | 0–9   |
| Hard Aggressive vs Defensive   | 2–8    | 1–9   |
| decided                        | 59/72  | 56/72 |

No refused commands either way; no AI code changed. The before run was repeated in a separate
checkout of the previous commit with the same result.

## P.7 Computer players go for the centre (separate step)

Today the AI never looks beyond 70 from its Town Hall, so it ignores the centre. Plan:

- A **centre objective** in `ai/targets.ts`/`military.ts`: once its army beats the centre camp
  by the usual `campMargin` (per difficulty), it clears the camp, then marches to capture the
  shrine, and returns to retake it when an enemy holds it and its army is strong enough
  (the existing strength estimate). Aggressive personalities go earlier, Defensive later.
- **Economy:** after the centre camp is cleared and while it holds the shrine, it may build
  mines on the centre deposits and gather the contested quarries (reach beyond 70 only for
  these spots).
- Tests: in headless matches every personality reaches the centre within a time limit on
  several seeds; the personality tournament is re-run and reported against today's results.

**How (2026-12-05, after reading the AI):** the army already runs one expedition at a time
(gather, march in hops, fight, retreat when outmatched). A third kind joins camps and raids:

- **`shrine` mission** (`army.ts`, chosen in `targets.ts`): for a shrine its side doesn't
  hold, from its first-attack time on (difficulty × personality, so Aggressive goes earliest),
  once its army is worth what it remembers seeing there (monsters and enemies, `shrineGuards`;
  never seen: `AI_RULES.unknownShrine`, about the centre camp) × its `campMargin`, plus
  `campCaution` for every time it was beaten off there. It marches straight to a spot inside the
  capture ring on its side, fights what is there, stays until the shrine is its side's, then
  comes home. It retakes a shrine an enemy holds the same way. Order of choice: a camp at home
  first (as now), then the shrine, then a raid on a player.
- **Mines in the middle:** a deposit within `shrineMineRadius` of a shrine its side holds counts as
  its surroundings for mines (seen unguarded as before); the mine is sited by the deposit.
- New memory (`shrineGuards`, `army.shrineFailed`) and a behavior switch `shrines` → save
  version 4. Tests: the choice and its order; in headless matches computer players take the
  shrine; tournament before/after.

**Done** as planned, plus: a mine by a shrine its side holds goes ahead of the rest of its build
order (the build orders ask for one mine of each ore, which home already has); a player kept at
home (`attacks` off) doesn't go for a shrine either. Measured in 27-minute matches of three Hard
computer players: Aggressive sets out at minute 14–21 and takes the Shrine at 17–22 on five of
seeds 1–6, building the middle's gold mine on four; Balanced and Defensive set out later (20–27).
One test limit moved: Hard Aggressive researches Engineering at a median 23.3 minutes (limit 22 → 24) while its Forged Blades came earlier (19.1, was 21.3–21.65).

Personality tournament (same set as P.6; before = P.6's after):

| pairing                        | before | after |
| ------------------------------ | ------ | ----- |
| Normal Balanced vs Aggressive  | 9–3    | 9–3   |
| Normal Balanced vs Defensive   | 0–6    | 0–5   |
| Normal Aggressive vs Defensive | 3–4    | 5–3   |
| Hard Balanced vs Aggressive    | 7–5    | 9–3   |
| Hard Balanced vs Defensive     | 0–9    | 1–5   |
| Hard Aggressive vs Defensive   | 1–9    | 3–5   |
| decided                        | 56/72  | 51/72 |

No refused commands. Defensive, the strongest so far, wins less, and fewer matches end within
the 45 minutes: armies spend time at the shrine. Tuning, if wanted, later (for example: shrine
expeditions only between raids, or a higher `unknownShrine`).

## Out of scope

Wall/choke map changes (none), new models or sounds (asked for separately if needed), camp
respawns.
