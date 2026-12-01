# Village ground audit: paths, yards and ground patches

_2026-11-30. Plan only: no code or assets in the game were changed. Follows
[visual-terrain-audit.md](visual-terrain-audit.md) (V.2)._

**Short answer:** the village ground looks like mud for two reasons that add up. **The colour**
is dull and mid-dark, and **the yard edges are technically broken** (smeared, streaked blobs).
On top of that, nothing is composed: there is no real square, no material change near the
buildings and no detail. A new colour alone will not fix it. Recommended: draw all village
ground from one crisp mask, with light warm gravel, a stone square with doorsteps, and a few
KayKit props. **The main plan needs no downloads.**

## 1. How this was checked

- Own dev server, prototype map, headless Chrome with `--use-angle=metal`, 1440×900, shadows
  on, fog lifted and HUD hidden except in shot 01. Shots 05 and 08 are close to or beyond the
  player's closest zoom, to show details.
- Walls: the dev command `debugFort` placed a walled base east of the village.
- Not checked: the skirmish map (same renderer, same village layout with other roads),
  low-end GPUs, and anything in motion (all judgements are from still images).

| #   | Shot                                                    | What it shows                          |
| --- | ------------------------------------------------------- | -------------------------------------- |
| 01  | ![](village-ground-audit/01-default-hud.jpg)            | Default view as a player sees it       |
| 02  | ![](village-ground-audit/02-default.jpg)                | Same area without HUD or fog           |
| 03  | ![](village-ground-audit/03-top.jpg)                    | Near top-down: the shapes              |
| 04  | ![](village-ground-audit/04-square.jpg)                 | The square, close                      |
| 05  | ![](village-ground-audit/05-house-yard.jpg)             | A house yard, close                    |
| 06  | ![](village-ground-audit/06-market-well.jpg)            | Market and east house                  |
| 07  | ![](village-ground-audit/07-farms-mill.jpg)             | Farms and mill                         |
| 08  | ![](village-ground-audit/08-path-edge.jpg)              | Path edge, very close                  |
| 09  | ![](village-ground-audit/09-medium.jpg)                 | Medium zoom                            |
| 10  | ![](village-ground-audit/10-zoomed-out.jpg)             | Zoomed out                             |
| 11  | ![](village-ground-audit/11-walls.jpg)                  | Walled base                            |
| 12  | ![](village-ground-audit/12-walls-close.jpg)            | Walls, close                           |
| 13  | ![](village-ground-audit/13-fort-top.jpg)               | Fort from above, as it is now          |
| 14  | ![](village-ground-audit/14-fort-top-without-yards.jpg) | Same, worn patches switched off (§2.2) |

## 2. What looks wrong

In order of how much it hurts.

### 2.1 Yard edges are smeared and streaked (a bug-like defect)

Shots 03, 05, 06. Yards have neither a soft edge nor a hard one. They show diagonal "brush
strokes", saw teeth and dark fringes that follow the terrain triangles.

**Cause:** wear is baked into terrain **vertex colours** on a **1-unit grid**
(`world/wear.ts`). V.2 narrowed the threshold (0.55–0.68) and kept ragged noise with a
1.6-unit wavelength. The grid is too coarse for both: a narrow edge sampled every 1 unit
turns into interpolated triangles. Changing colours or constants can't fix this; a finer
shape needs a finer carrier than the terrain mesh. This is my miss from V.2.

### 2.2 Stray brown patches that mean nothing

Shots 02, 10, 11, 13, 14. There are brown smears in open grass, inside the fort and along its
east wall. Shot 14 has the worn patches switched off and **the streaks remain**: they come
from the slope rule (`flatness` 0.865–0.875 → `DIRT`, `terrainGeometry.ts`), including
slopes created by flattening ground under buildings and walls. Players can't tell them from
paths or yards, so they weaken both. (The patches around the towers in shot 13 are yards and
do disappear.)

### 2.3 The colour reads as mud

Measured in HSL (the code's colours, before lighting; atlas values are texture swatches):

| Colour                           | Hex                 | Saturation  | Lightness   |
| -------------------------------- | ------------------- | ----------- | ----------- |
| Our paths                        | `#927250`–`#a3845d` | 29–28 %     | 44–50 %     |
| Our yards and square             | `#987a57`           | 27 %        | 47 %        |
| Our slope dirt                   | `#8f7148`           | 33 %        | 42 %        |
| **KayKit road sand** (atlas 3,2) | `#e5c293`–`#cf9a67` | **52–61 %** | **61–74 %** |
| KayKit stone (atlas 2,0)         | `#a5b3b8`–`#5e666a` | 6–12 %      | 39–68 %     |
| KayKit timber (atlas 6,0)        | `#af6d50`–`#81412f` | 37–47 %     | 35–50 %     |

Our ground has about half the saturation of KayKit's road and is 11–30 points darker. It also
sits at the same lightness as the timber trim, so the lower parts of buildings merge into the
ground. Shadows on it turn dark brown, which strengthens the wet-earth look.

KayKit's own scene ([sample render](village-ground-audit/kaykit-hexagon-sample.jpg)) does the
opposite: a **pale, clean peach road**, clearly lighter than the grass and the wood, with a
crisp raised grass lip along each side.

### 2.4 Two ground systems that don't match

Shots 04, 06, 07. Paths are a separate transparent ribbon mesh; yards are terrain colour.
They differ slightly in tone and shading, so you see **lighter rectangles and bands** lying
across the yards and the square. Paths also end in a **square cut** (clearest at the mill,
07), and junctions are just ribbons crossing.

### 2.5 No composition

- **There is no square** (04, 09). The village heart is a crossing of equal ribbons with
  leftover grass triangles between them.
- **Everything is one width.** The road to the map edge, the main street and a lane to one
  door are all 2.2 units. The ±0.22 edge wobble is invisible at play zoom.
- **One material everywhere.** Square, road, doorstep, mill yard and slope are all the same
  brown.
- **Doors aren't connected.** Stone stairs and doorways end on plain dirt or beside a path.
- **Yards ignore the building.** They are noisy circles under square, hard-edged models.

### 2.6 No detail at the scale of the models

Compare any building with the ground under it. KayKit pieces are built from **discrete chunky
parts**: stones, beams, planks, each with a flat colour, a bevel and its own light edge. Our
ground is a smooth fill with ±4–6 % shader noise that you can't see. A house has about five
levels of detail and the ground under it has none. That is the core of "not designed
together".

### 2.7 Smaller points

- **Grass tufts** read as dark, almost black spikes up close (05, 12), and they stop in a bare
  ring around paths and yards.
- **Rock props** between houses look like boulders nobody cleared (02, 05). The village has
  no signs that people live there, apart from what is built into the market, mill and
  lumbermill models.
- **What already works:** the **fields** (07). They have a clear outline, a fence and
  repeated chunky parts, and they look designed. **Walls** (11, 12) are fine standing on
  grass and need no ground treatment; only the stray patches (2.2) hurt there.

## 3. Mockups

These are real renders: a throwaway script painted a ground texture over the live scene and
added pack models, using the game's lighting and camera. Nothing was saved to the game.

- **A, shape only:** nearly the current sand (`#a88458`), one crisp union of paths, yards and
  a shaped square, with a thin darker rim.
- **B, materials:** light gravel (`#c4a578`) for lanes and yards, stone cobbles on the
  square, main street and doorsteps.
- **C, dressing:** B plus loose border stones around the square and Hexagon pack props.

| View   | Now                                            | A                                            |
| ------ | ---------------------------------------------- | -------------------------------------------- |
| Medium | ![](village-ground-audit/mock-now-default.jpg) | ![](village-ground-audit/mock-A-default.jpg) |
| Square | ![](village-ground-audit/04-square.jpg)        | ![](village-ground-audit/mock-A-square.jpg)  |
| House  | ![](village-ground-audit/05-house-yard.jpg)    | ![](village-ground-audit/mock-A-house.jpg)   |

| View   | B                                            | C                                            |
| ------ | -------------------------------------------- | -------------------------------------------- |
| Medium | ![](village-ground-audit/mock-B-default.jpg) | ![](village-ground-audit/mock-C-default.jpg) |
| Square | ![](village-ground-audit/mock-B-square.jpg)  | ![](village-ground-audit/mock-C-square.jpg)  |
| House  | ![](village-ground-audit/mock-B-house.jpg)   | ![](village-ground-audit/mock-C-house.jpg)   |

C fully zoomed out: ![](village-ground-audit/mock-C-zoomed-out.jpg)

### My verdict on the mockups

- **A** removes the defects and already looks intentional, but it is still a brown, flat
  village. Shape is necessary, not sufficient.
- **B is the big step.** The grey stone ties the ground to the foundations, stairs, chimneys,
  well and walls. The village gets a centre, and it still reads zoomed out.
- **C** gains the most close up. At play zoom the barrels and crates are small, but the houses
  look lived in.
- **What I would not ship as mocked:**
  - The cobbles are too even (a honeycomb, "fish scales" on the long street) and a bit
    bright. They need two or three stone sizes, some larger slabs and less contrast.
  - The stone street ends abruptly. It should break up into scattered stones in the gravel.
  - The rounded-rectangle yards look like **board-game bases** under buildings that stand
    alone. Yards should be smaller and a little irregular, and merge with a path where
    there is one.
  - The loose **border stones** read as rubble, not as a kerb.

**Mockup limits:** only the authored village (a 96×96 area; the old road shows beyond it in
the zoomed-out shot), a hand-drawn square, hand-placed props with no overlap checks, grass
tufts not re-cleared around the new shapes, no handling of newly placed buildings, no
performance measurement and no motion test (cobbles could shimmer while the camera moves).

## 4. Options

### The KayKit road tiles

The Hexagon pack's `hex_road_A`–`M` can't be used directly. They are 1-unit-thick **hexagon
blocks** with fixed connections on a hex grid; our paths are free curves on a heightmap.
Their pieces also contain only grass and plain sand, no cobbles. Use them as the **style
reference**: pale sand, crisp edge, grass lip. `building_dirt` is a brown slab, not useful
either. Neither the Hexagon FREE pack nor our paths offer a ready-made paving decal.

### About taking colours from roofs and walls

- **From the walls: yes.** The stone swatch is the right paving colour, and plaster/beige
  tones lead to a good light gravel.
- **From the roofs: no.** Blue is the **owner's team colour** (the renderer recolours that
  atlas cell per player). Blue-tinted ground would change meaning per player and compete
  with ownership.
- **Timber red-brown** belongs to wooden things (props, fences). The ground should stay
  clearly lighter than it.

Starting palette (on-screen values still need tuning under the tone mapping):

| Use                       | Colour                                        |
| ------------------------- | --------------------------------------------- |
| Gravel lanes and yards    | `#c4a578`, rim `#8a7452`                      |
| Paving stones (3–4 tones) | `#989d9b`, `#a7aaa4`, `#b6b6ac`, tuned darker |
| Mortar and paving rim     | `#797970` / `#6d7069`                         |

### Ranking

Effort: S = under a day-sized session, M = one milestone. Performance is **estimated**, not
measured.

| Rank | Option                                                                                      | Impact                  | Effort      | Performance (estimate)                                                               | Verdict                                  |
| ---- | ------------------------------------------------------------------------------------------- | ----------------------- | ----------- | ------------------------------------------------------------------------------------ | ---------------------------------------- |
| 1    | **One crisp ground mask** for paths and yards, shaped edges, rim, two widths, a real square | Very high               | M           | One draw call fewer; a few MB of texture; a few shader lines                         | **Do**                                   |
| 2    | **Palette:** light warm gravel (with 1, as constants)                                       | High                    | S           | None                                                                                 | **Do, with 1**                           |
| 3    | **Stone square, main street and doorsteps**                                                 | High                    | S–M after 1 | Extra fragment work on ground pixels only                                            | **Do**                                   |
| 4    | **Remove stray slope dirt** (drop it, or only on large natural hills)                       | Medium-high             | S           | None                                                                                 | **Do**                                   |
| 5    | **Pack props** by building type, instead of village rocks                                   | High close up, low far  | S–M         | ~40–60 props × 90–400 triangles ≈ 10–20k, plus shadows; one instanced draw per model | **Do**                                   |
| 6    | Grass tufts: lighter, and following the new edges                                           | Medium                  | S           | None                                                                                 | Do, with 1                               |
| 7    | Raised 3D kerb stones around the square                                                     | Low-medium              | S–M         | One instanced draw                                                                   | Skip for now; a painted rim does the job |
| 8    | Lanterns (extra download)                                                                   | Low by day              | S           | Small                                                                                | Later, optional                          |
| –    | Decorative fences or low walls                                                              | Risky                   | –           | –                                                                                    | **Avoid**, see below                     |
| –    | Photo textures or realistic cobble decals                                                   | Clashes with flat style | –           | –                                                                                    | Avoid                                    |
| –    | KayKit hex road tiles                                                                       | Don't fit free paths    | –           | –                                                                                    | Not usable                               |

**Fences:** `fence_wood_straight` **is the game's Palisade wall** (`buildings/definitions.ts`).
As decoration it would look like a defence that units walk through. I tried it in a first
version of mockup C and removed it. `fence_stone_straight` is unused, but a low grey wall
risks the same confusion with Stone Wall. The fields already have fences in their models.

### How option 1 would work

A **ground mask texture** for the playable area, drawn by the client and read by the terrain
shader. Instead of final colours, it stores the **distance to the edge** of gravel and
paving (one channel each). The shader thresholds that distance, which gives sharp, smooth
edges at any zoom, plus the rim from the same value. Cobbles come from a small tiling pattern
generated in code (or a procedural one in the shader).

- At 4 texels per unit: 960² on the prototype map (240 units), 1280² on skirmish (320),
  about 5–9 MB with mipmaps. Whether 4 texels is enough for the corners must be tested.
- A new building redraws and uploads only its own rectangle, like today's terrain region
  updates.
- It replaces both the path ribbon mesh and the wear vertex colours, which removes 2.1 and
  2.4 by construction. Grass tufts should sample the same shapes.
- Alternatives I don't recommend: a finer terrain mesh (far more vertices, still soft) and
  polygon meshes for the ground (needs polygon union code or a new dependency, and
  z-fighting care).

**Rule to keep:** the simulation reads the authored `paths` and `pathWidth` for tree clearance
and building placement. The new look must not change them. Visual widths, the square's shape
and yards stay **client-only**. A wider visual street can be drawn under a spot where
building is allowed; a yard simply covers it.

### Props (option 5)

The Hexagon FREE pack, already in `assets-incoming/`, has `barrel`, `crate_*`, `sack`,
`pallet`, `bucket_*`, `wheelbarrow`, `resource_lumber`, `resource_stone`, `weaponrack`,
`target`, `tent`, `ladder` and flags. The comment in `props/definitions.ts` saying the
building packs have no standalone clutter is **wrong** and should be corrected.

Place them by building type, in fixed slots beside the walls, not at random: houses
(barrels, buckets, sacks), market (crates, sacks, pallet), mill and bakery (sacks),
lumbermill (lumber), quarry (stone), barracks and archery range (weapon rack, target). They
stay cosmetic and don't block units, so they must stay close to the walls, or units will
visibly walk through them. They also need to follow construction, destruction and fog like
their building. Today's props are scattered only for the starting layout.

## 5. What to download

**Nothing for options 1–6.** Props need only to be copied from the pack on disk and packed
with `scripts/gltf-to-glb.mjs`; paving is generated in code.

Optional, later, for lanterns:
[KayKit Halloween Bits](https://kaylousberg.itch.io/halloween-bits) (CC0, free tier). Its
[GitHub repository](https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0) lists
`lantern_standing`, `lantern_hanging`, `post_lantern` and `post` among the glTF files (checked
by file name only; I have not seen the models, and did not compare the repository with the
itch.io free download). It is a Halloween pack, so check the look next to our buildings
first.

## 6. Suggested milestones

1. **G.1 Ground mask:** options 1, 2, 4 and 6. Same layout, crisp gravel, a real square, no
   stray patches. Verify: before/after shots, placing and destroying buildings, both maps,
   frame time and texture memory measured.
2. **G.2 Paving:** option 3 with the fixes from the verdict. Verify also with a moving camera.
3. **G.3 Props:** option 5.

Review after each one. G.1 alone should remove the mud and broken-edge look; G.2 is what
makes the ground belong to the buildings.

## 7. Decisions for you

1. **How far should paving go?** _Recommended:_ stone only on the square, a short stretch of
   main street and doorsteps; gravel elsewhere. Alternative: paved yards under every
   building, which I expect to look heavy and make lone buildings look like game pieces (not
   mocked up).
2. **Player-built buildings get no path:** paths exist only in the authored layout, so a new
   house gets a yard (and would get a doorstep) but stays unconnected. _Recommended:_ accept
   this for G.1–G.3. Automatic or player-built roads are a separate gameplay decision
   (placement, trees, maybe walking speed).
3. **Should paving mean something?** _Recommended:_ no, keep it cosmetic. For example,
   upgrading the village's look with progress would be a later feature.

## 8. G.1 result: clean ground

_Built 2026-11-30, waiting for review. The decisions in §7 were taken as recommended._

**What changed:** paths, a polygon village square and the yards are one distance mask drawn by
the terrain shader (light gravel `#c4a578`, rim `#8a7452`, small pebbles). Main streets are 3
units wide and narrow to 2.2 outside the village; lanes are 1.7. Yards are smaller rounded
shapes with a slightly irregular edge. Slope dirt and steep rock are now drawn only beyond the
playable area. Grass tufts are lit like the ground and grow up to the gravel. Construction
sites with a yard no longer draw their brown plate. The simulation is unchanged: it still uses
its own `paths` and `pathWidth`.

| View                           | Before                                            | After                                            |
| ------------------------------ | ------------------------------------------------- | ------------------------------------------------ |
| Village                        | ![](village-ground-audit/g1/before-p-default.jpg) | ![](village-ground-audit/g1/after-p-default.jpg) |
| Square                         | ![](village-ground-audit/g1/before-p-square.jpg)  | ![](village-ground-audit/g1/after-p-square.jpg)  |
| House, close                   | ![](village-ground-audit/g1/before-p-house.jpg)   | ![](village-ground-audit/g1/after-p-house.jpg)   |
| Farms and mill                 | ![](village-ground-audit/g1/before-p-mill.jpg)    | ![](village-ground-audit/g1/after-p-mill.jpg)    |
| From above                     | ![](village-ground-audit/g1/before-p-top.jpg)     | ![](village-ground-audit/g1/after-p-top.jpg)     |
| Zoomed out                     | ![](village-ground-audit/g1/before-p-zoomed.jpg)  | ![](village-ground-audit/g1/after-p-zoomed.jpg)  |
| Newly placed buildings         | ![](village-ground-audit/g1/before-p-placed.jpg)  | ![](village-ground-audit/g1/after-p-placed.jpg)  |
| Walled base                    | ![](village-ground-audit/g1/before-p-fort.jpg)    | ![](village-ground-audit/g1/after-p-fort.jpg)    |
| Skirmish: village              | ![](village-ground-audit/g1/before-s-default.jpg) | ![](village-ground-audit/g1/after-s-default.jpg) |
| Skirmish: from above           | ![](village-ground-audit/g1/before-s-top.jpg)     | ![](village-ground-audit/g1/after-s-top.jpg)     |
| Skirmish: road to the middle   | ![](village-ground-audit/g1/before-s-road.jpg)    | ![](village-ground-audit/g1/after-s-road.jpg)    |
| Skirmish: zoomed out           | ![](village-ground-audit/g1/before-s-zoomed.jpg)  | ![](village-ground-audit/g1/after-s-zoomed.jpg)  |
| Skirmish: turned enemy village | ![](village-ground-audit/g1/before-s-enemy.jpg)   | ![](village-ground-audit/g1/after-s-enemy.jpg)   |

With fog and HUD, as a player sees it: ![](village-ground-audit/g1/after-p-hud.jpg)

(In the walled-base shots, the gaps in the south wall come from the test itself: the buildings
placed in the previous shot are in the way, before and after alike.)

### Measurements

Headless Chrome with the GPU (`--use-angle=metal`, frame limit off), 1440×900, Vite dev build,
old and new commit in alternation, two rounds, each value the middle of three 4-second runs.

Average frame time in ms (round 1 / round 2):

| View                  | Before      | After       |
| --------------------- | ----------- | ----------- |
| Prototype, default    | 5.35 / 5.57 | 5.43 / 4.05 |
| Prototype, close      | 4.87 / 4.93 | 4.91 / 3.57 |
| Prototype, zoomed out | 5.28 / 6.68 | 6.67 / 4.88 |
| Skirmish, default     | 6.92 / 5.28 | 6.85 / 5.06 |
| Skirmish, zoomed out  | 6.44 / 5.53 | 7.48 / 5.68 |

**No measurable difference in frame time:** one build varies by up to about 1.7 ms between
rounds, and old and new overlap. This machine is fast; a weak GPU was not tested.

| CPU and memory                                         | Before        | After                                  |
| ------------------------------------------------------ | ------------- | -------------------------------------- |
| `decorateWorld` at load, prototype                     | 189–194 ms    | 165 ms                                 |
| `decorateWorld` at load, skirmish                      | 635–651 ms    | 492–511 ms                             |
| Draw calls / triangles, prototype default view         | 221 / 2.264 M | 219 / 2.261 M                          |
| Ground mask on the GPU                                 | –             | 0.9 MB / 1.6 MB (prototype / skirmish) |
| Stamping one yard                                      | –             | 0.3–0.4 ms                             |
| Re-uploading the mask (forced, timed with `gl.finish`) | –             | about 0.1 ms                           |

The client also keeps two copies of the mask in memory (the world's and the terrain's).

### What I think of it, and what is left

- The mud and broken-edge look is gone, and the stray streaks with it.
- The square is now a clear open space, but it is **plain gravel that merges with the yards**.
  Paving (G.2) is what will give it a shape of its own.
- Hills inside the map lost their brown slope patches; they read through the faceted lighting
  and the drier hilltop grass.
- **Grey rocks and garden trees around the houses** stand out more on the clean ground, and
  they moved, because they are now kept off the new streets. Some crowd a house. G.3 replaces
  them.
- The soft brown ground under neutral camps is a separate feature and was not changed.
- Not checked: motion (pebble or edge shimmer while the camera moves), a weak GPU, and a
  destroyed building's yard in the browser.

### A bug found on the way

The first version re-uploaded only the changed rows of the mask. New buildings then got no
yard, with no error: three.js r187 supports partial texture uploads for four-channel textures
only. It now uploads the whole mask. G.2 should keep that in mind when it adds a paving
channel.

## 9. G.2 result: paving

_Built 2026-12-01 after G.1 was approved. Waiting for review._

**What changed:** the village square, a short stretch of each main street and the doorsteps are
paved with grey cobbles in three sizes with some larger slabs. Tones are darker and closer
together than in mockup B, and a few stones are warmer to tie them to the gravel.

- **Whole stones.** A stone is drawn whole or not at all, so edges are made of stones.
- **The streets break up.** Paving is solid up to about 7.5 units from the middle of the square
  and gone by 17. In between, stones drop out one by one and get a little smaller.
- **Doorsteps** are loose-laid stones without a mortar bed, at the Town Hall, houses, mill,
  bakery, lumbermill, barracks and library. The well, market, storehouse, mines, archery range,
  siege workshop, towers, quarry, fields and walls get none. The house with side stairs
  (`building_home_B`) has its stones at the foot of the stairs, placed from the model's
  measured geometry. Newly built buildings get theirs too.
- Everything is cosmetic and client-only. The simulation is unchanged, and nothing was
  downloaded: the stone pattern is generated in code.

| View                           | G.1                                                | G.2                                               |
| ------------------------------ | -------------------------------------------------- | ------------------------------------------------- |
| Village                        | ![](village-ground-audit/g2/before-p-default.jpg)  | ![](village-ground-audit/g2/after-p-default.jpg)  |
| Square                         | ![](village-ground-audit/g2/before-p-square.jpg)   | ![](village-ground-audit/g2/after-p-square.jpg)   |
| Square and Town Hall, close    | ![](village-ground-audit/g2/before-p-hall.jpg)     | ![](village-ground-audit/g2/after-p-hall.jpg)     |
| North street breaking up       | ![](village-ground-audit/g2/before-p-street.jpg)   | ![](village-ground-audit/g2/after-p-street.jpg)   |
| House door                     | ![](village-ground-audit/g2/before-p-door.jpg)     | ![](village-ground-audit/g2/after-p-door.jpg)     |
| House with side stairs         | ![](village-ground-audit/g2/before-p-stairsNW.jpg) | ![](village-ground-audit/g2/after-p-stairsNW.jpg) |
| House, close                   | ![](village-ground-audit/g2/before-p-house.jpg)    | ![](village-ground-audit/g2/after-p-house.jpg)    |
| Newly built buildings          | ![](village-ground-audit/g2/before-p-built.jpg)    | ![](village-ground-audit/g2/after-p-built.jpg)    |
| From above                     | ![](village-ground-audit/g2/before-p-top.jpg)      | ![](village-ground-audit/g2/after-p-top.jpg)      |
| Zoomed out                     | ![](village-ground-audit/g2/before-p-zoomed.jpg)   | ![](village-ground-audit/g2/after-p-zoomed.jpg)   |
| Skirmish: village              | ![](village-ground-audit/g2/before-s-default.jpg)  | ![](village-ground-audit/g2/after-s-default.jpg)  |
| Skirmish: square               | ![](village-ground-audit/g2/before-s-square.jpg)   | ![](village-ground-audit/g2/after-s-square.jpg)   |
| Skirmish: from above           | ![](village-ground-audit/g2/before-s-top.jpg)      | ![](village-ground-audit/g2/after-s-top.jpg)      |
| Skirmish: road to the middle   | ![](village-ground-audit/g2/before-s-road.jpg)     | ![](village-ground-audit/g2/after-s-road.jpg)     |
| Skirmish: zoomed out           | ![](village-ground-audit/g2/before-s-zoomed.jpg)   | ![](village-ground-audit/g2/after-s-zoomed.jpg)   |
| Skirmish: turned enemy village | ![](village-ground-audit/g2/before-s-enemy.jpg)    | ![](village-ground-audit/g2/after-s-enemy.jpg)    |

### Moving camera

A script panned the camera in 24 steps of about a quarter pixel with the simulation frozen,
and measured flicker as the mean second difference of brightness over time (0–255 scale).
It compared the same paved pixels with paving on and off (G.1 gravel) along the same path.
"Jumps" is the share of samples above 24.

| Camera distance (the game allows 15–120) | Paved pixels: G.2 (mean / jumps) | Same pixels: G.1 (mean / jumps) | Rest of the frame (mean / jumps) |
| ---------------------------------------- | -------------------------------- | ------------------------------- | -------------------------------- |
| 18                                       | 0.59 / 0.43 %                    | 0.34 / 0.40 %                   | 0.61 / 0.55 %                    |
| 42 (default)                             | 1.18 / 0.72 %                    | 0.87 / 0.78 %                   | 0.89 / 0.67 %                    |
| 70                                       | 1.98 / 1.33 %                    | 1.64 / 1.40 %                   | 1.06 / 0.73 %                    |
| 110                                      | 2.05 / 1.73 %                    | 1.98 / 1.86 %                   | 1.06 / 0.73 %                    |

Mean flicker is 0.07–0.34 above plain gravel, and large jumps are about as frequent as on
gravel. **The numbers show no shimmer from the paving beyond what the gravel and its rim
already have.** Nobody has watched it move on a real screen. Starting the distance fade
earlier made no measurable difference, so it was left as it is.

### Measurements

Headless Chrome with the GPU, frame limit off, 1440×900, Vite dev build, G.1 and G.2 in
alternation, two rounds, each value the middle of three 4-second runs.

Average frame time in ms (round 1 / round 2):

| View                  | G.1         | G.2         |
| --------------------- | ----------- | ----------- |
| Prototype, default    | 4.17 / 4.39 | 4.41 / 4.39 |
| Prototype, close      | 3.61 / 3.73 | 4.10 / 3.85 |
| Prototype, zoomed out | 4.95 / 5.30 | 5.48 / 5.24 |
| Skirmish, default     | 5.08 / 5.44 | 5.28 / 5.39 |
| Skirmish, zoomed out  | 5.81 / 5.90 | 6.01 / 5.92 |

G.2 is at most about 0.5 ms slower. In round 2 the two differ by 0.12 ms or less, and one
build varies by up to 0.35 ms between rounds. A weak GPU was not tested.

| CPU and memory                      | G.1                                 | G.2                                 |
| ----------------------------------- | ----------------------------------- | ----------------------------------- |
| `decorateWorld` at load, prototype  | 163–166 ms                          | 185–195 ms                          |
| `decorateWorld` at load, skirmish   | 504–505 ms                          | 623–626 ms                          |
| Village textures on the GPU         | 0.9 / 1.6 MB (prototype / skirmish) | 1.8 / 3.2 MB, plus a 0.5 MB pattern |
| Stamping one yard / one doorstep    | 0.3–0.4 ms / –                      | 0.4 ms / 0.3–0.4 ms                 |
| Generating the stone pattern (once) | –                                   | 1.3–1.6 ms                          |

**A regression found by this comparison and fixed:** the first G.2 commit raised
`decorateWorld` to about 2.1 s (prototype) and 3.2–3.3 s (skirmish), because it measured each
texel against every segment of its road. It now takes one segment at a time. The paving masks
are byte-identical to the slow version's on both maps, so the screenshots still apply.

### What I think of it, and what is left

- The square is now a clear centre, and the grey ties it to the foundations, stairs and walls.
- **Zoomed far out** the pattern fades to its average, so the square is a calm grey-beige
  area without visible stones.
- **Doorsteps** are a handful of stones, and their layout depends on where the building lands
  on the pattern: some look like a laid step, some more like stepping stones.
- A **narrow strip of gravel** remains right in front of the Town Hall gate.
- The paving's joint outline is subtle. Very close up, loose stones look flat: they have a
  darker border, but no height.
- The rocks and garden trees around the houses are still there. G.3 replaces them.

## 10. G.3 result: props by building type

_Built 2026-12-01 after G.2 was approved. Waiting for review._

**What changed:** the randomly scattered rocks and garden trees around the houses are gone.
Buildings now have KayKit Hexagon props in fixed places, by type:

| Building         | Props                                                                       |
| ---------------- | --------------------------------------------------------------------------- |
| House (`home_A`) | One of three sets at the front corners: barrel, bucket, crates, sacks       |
| House (`home_B`) | One of three sets left of the stairs: barrels, bucket, crate, sacks         |
| Market           | A pallet with a crate, a long crate, two sacks                              |
| Mill / bakery    | A small pile of sacks (plus one sack at the mill, a barrel at the bakery)   |
| Lumbermill       | Two lumber stacks (front and back)                                          |
| Quarry           | Two stone stacks                                                            |
| Barracks         | An arrow bucket, a small crate, a barrel                                    |
| Archery range    | Two targets, an arrow bucket, a crate                                       |
| Everything else  | None (Town Hall, well, storehouse, mines, towers, walls, fields and others) |

- **Inside the footprint.** Every prop lies inside its building's footprint, where units never
  walk, so no unit walks through one and neighbours' props can't collide. Tests check this for
  every set, and also that the way to the door stays clear and props don't overlap.
- **Placed by measurement.** Slots come from a top-down map of each model's geometry, so the two
  house models have separate sets. Neighbouring houses differ by the building's id.
- **Follow their building.** Props are drawn from the same list as the buildings, so there is no
  separate state: none on construction sites, they appear with the finished building, disappear
  with a destroyed one, and are hidden or remembered by the fog as the building is. Buildings
  that players place get them too (before, only the starting village had props).
- **No fence or border stones.** One change from §4: the pack's `weaponrack` is an **empty**
  frame (the rack with swords is part of the barracks model). In a row it looked like benches or
  bits of fence, so the barracks and archery range don't use it. The storehouse still does, as
  before.
- Three models were added from the pack already on disk (`bucket_water`, `bucket_arrows`,
  `target`, about 80 KB together). Cosmetic only: the only simulation files touched are test
  fixtures, which no longer set the removed `SettlementLayout.props`.

| View                           | G.2                                                  | G.3                                                 |
| ------------------------------ | ---------------------------------------------------- | --------------------------------------------------- |
| Village                        | ![](village-ground-audit/g3/before-p-default.jpg)    | ![](village-ground-audit/g3/after-p-default.jpg)    |
| Square                         | ![](village-ground-audit/g3/before-p-square.jpg)     | ![](village-ground-audit/g3/after-p-square.jpg)     |
| From above                     | ![](village-ground-audit/g3/before-p-top.jpg)        | ![](village-ground-audit/g3/after-p-top.jpg)        |
| Zoomed out                     | ![](village-ground-audit/g3/before-p-zoomed.jpg)     | ![](village-ground-audit/g3/after-p-zoomed.jpg)     |
| Farms and mill                 | ![](village-ground-audit/g3/before-p-mill.jpg)       | ![](village-ground-audit/g3/after-p-mill.jpg)       |
| House `home_A`, close          | ![](village-ground-audit/g3/before-c-house4.jpg)     | ![](village-ground-audit/g3/after-c-house4.jpg)     |
| House `home_B`, close          | ![](village-ground-audit/g3/before-c-house1.jpg)     | ![](village-ground-audit/g3/after-c-house1.jpg)     |
| Market                         | ![](village-ground-audit/g3/before-c-market.jpg)     | ![](village-ground-audit/g3/after-c-market.jpg)     |
| Mill                           | ![](village-ground-audit/g3/before-c-mill.jpg)       | ![](village-ground-audit/g3/after-c-mill.jpg)       |
| Lumbermill                     | ![](village-ground-audit/g3/before-c-lumbermill.jpg) | ![](village-ground-audit/g3/after-c-lumbermill.jpg) |
| Bakery (new)                   | ![](village-ground-audit/g3/before-c-bakery.jpg)     | ![](village-ground-audit/g3/after-c-bakery.jpg)     |
| Quarry (new)                   | ![](village-ground-audit/g3/before-c-quarry.jpg)     | ![](village-ground-audit/g3/after-c-quarry.jpg)     |
| Barracks (new)                 | ![](village-ground-audit/g3/before-c-barracks.jpg)   | ![](village-ground-audit/g3/after-c-barracks.jpg)   |
| Archery range (new)            | ![](village-ground-audit/g3/before-c-range.jpg)      | ![](village-ground-audit/g3/after-c-range.jpg)      |
| Construction sites             | ![](village-ground-audit/g3/before-c-sites.jpg)      | ![](village-ground-audit/g3/after-c-sites.jpg)      |
| The same, finished             | ![](village-ground-audit/g3/before-c-built.jpg)      | ![](village-ground-audit/g3/after-c-built.jpg)      |
| Skirmish: village              | ![](village-ground-audit/g3/before-s-default.jpg)    | ![](village-ground-audit/g3/after-s-default.jpg)    |
| Skirmish: square               | ![](village-ground-audit/g3/before-s-square.jpg)     | ![](village-ground-audit/g3/after-s-square.jpg)     |
| Skirmish: from above           | ![](village-ground-audit/g3/before-s-top.jpg)        | ![](village-ground-audit/g3/after-s-top.jpg)        |
| Skirmish: zoomed out           | ![](village-ground-audit/g3/before-s-zoomed.jpg)     | ![](village-ground-audit/g3/after-s-zoomed.jpg)     |
| Skirmish: turned enemy village | ![](village-ground-audit/g3/before-s-enemy.jpg)      | ![](village-ground-audit/g3/after-s-enemy.jpg)      |

### Checked in the running game

- **Destroyed:** removing a house from the game state (the shortcut used instead of a fight)
  left the rubble and no props; the number of drawn buckets went from 2 to 1.
- **Fog:** with the fog on, the unexplored skirmish enemy village shows nothing; revealed, it
  has its props. The remembered "ghost" of a once-seen building was not checked on screen; it
  uses the same list.
- **Construction:** sites show no props; the finished buildings do.

### Measurements

Same method as §9, G.2 and G.3 in alternation, two rounds. Average frame time in ms (round 1 /
round 2):

| View                  | G.2         | G.3         |
| --------------------- | ----------- | ----------- |
| Prototype, default    | 4.07 / 4.12 | 4.21 / 4.22 |
| Prototype, close      | 3.68 / 3.65 | 3.72 / 3.65 |
| Prototype, zoomed out | 4.92 / 4.94 | 4.90 / 4.90 |
| Skirmish, default     | 5.12 / 5.13 | 5.10 / 5.12 |
| Skirmish, zoomed out  | 5.62 / 5.62 | 5.66 / 5.63 |

The default prototype view is 0.1–0.15 ms slower; the other views differ by 0.04 ms or less.

| Rendering and load                   | G.2        | G.3        |
| ------------------------------------ | ---------- | ---------- |
| Draw calls, default view (both maps) | 219 / 184  | 225 / 190  |
| Triangles, default view (prototype)  | 2.261 M    | 2.257 M    |
| Triangles, default view (skirmish)   | 3.791 M    | 3.779 M    |
| `decorateWorld` at load, prototype   | 170–177 ms | 171–177 ms |
| `decorateWorld` at load, skirmish    | 588–592 ms | 589–591 ms |

The 6 extra draw calls are the additional prop models (one instanced draw per model part).
Triangles fall slightly: the removed trees were heavier than the new props.

### What I think of it, and what is left

- Close up the houses look lived in, and nothing crowds a door or pokes into a path any more.
- **At play zoom the props are small.** They read as detail, not as shapes, as the audit
  expected.
- **The village has less greenery.** With the garden trees gone, the lawn between the buildings
  is plain. If that feels bare, a few trees could return in chosen places away from the
  buildings; that would be a separate step.
- **A lying sack** looks like a pale cushion when seen alone; they are stacked in pairs or piles
  except the single ones at the market and mill.
- The **market and mill** models already carried crates and sacks, so their new props add
  little.
- The two sets of lumber at the lumbermill sit next to the model's own logs, and the one behind
  it is mostly out of sight from the default camera.
- Weapons that stand in a rack would suit the barracks, but need another source than this
  pack's props.
