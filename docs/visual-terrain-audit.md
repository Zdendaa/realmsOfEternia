# Visual audit: terrain and nature vs KayKit buildings and units

_2026-11-29. Plan only: nothing here is implemented._

**Question:** should the terrain, trees and surroundings change to match the KayKit low-poly style of the buildings and units, or stay as they are?

**Short answer:** no full rework. Make **targeted changes**: replace the placeholder trees and rocks with KayKit models, retune the ground colors and make the ground transitions crisper, and give the mountains a faceted look. The heightmap terrain, the lighting, the water and the grass carpet stay. About 80 % of the mismatch comes from two things that were always meant as placeholders: **the cone trees** and **the soft, airbrushed ground transitions**.

## 1. How the screenshots were taken

- Dev server (`npx pnpm@10 dev`), prototype map (`?map=prototype`), headless Chrome with `--use-angle=metal`, 1440×900, driven through CDP (see the browser-check notes). Shadows were on.
- The fog of war was lifted with the dev setting `revealMap` (except in shot 01), and the HUD was hidden (except in shot 01).
- Camera: the player's camera range is 15–120 units away and 27°–78° above the horizon. All shots stay inside it except 14 and 15, which are closer, to show details.
- Not covered: the skirmish map (same renderer and palette, so nothing new expected), night or other lighting setups (there are none), and low-end GPUs.

| #   | Shot                                                 | What it shows                                      |
| --- | ---------------------------------------------------- | -------------------------------------------------- |
| 01  | ![](visual-terrain-audit/01-village-default-hud.jpg) | Village at the default zoom, as a player sees it   |
| 02  | ![](visual-terrain-audit/02-village-default.jpg)     | The same view without HUD or fog                   |
| 03  | ![](visual-terrain-audit/03-village-zoomed-out.jpg)  | Fully zoomed out (120): village, lake, forests     |
| 04  | ![](visual-terrain-audit/04-village-close.jpg)       | Village close up (18)                              |
| 05  | ![](visual-terrain-audit/05-village-close-b.jpg)     | Village close up: windmill, paths, yards           |
| 16  | ![](visual-terrain-audit/16-fields-mill-close.jpg)   | House, fields, garden trees, pack rocks            |
| 06  | ![](visual-terrain-audit/06-forest-default.jpg)      | Forest at the default zoom                         |
| 07  | ![](visual-terrain-audit/07-forest-close.jpg)        | Forest close up                                    |
| 08  | ![](visual-terrain-audit/08-forest-edge-close.jpg)   | Forest close up, other area                        |
| 15  | ![](visual-terrain-audit/15-extra-close-trees.jpg)   | Trees closer than the player's camera allows       |
| 09  | ![](visual-terrain-audit/09-lake-default.jpg)        | Lake at the default zoom                           |
| 10  | ![](visual-terrain-audit/10-lake-shore-close.jpg)    | Lake shore close up                                |
| 11  | ![](visual-terrain-audit/11-hills-border.jpg)        | Hills and the border mountains, looking north      |
| 12  | ![](visual-terrain-audit/12-hills-inland.jpg)        | Hills inside the map, border mountains behind them |
| 13  | ![](visual-terrain-audit/13-deposit-camp.jpg)        | Gold deposit with its skeleton camp                |
| 14  | ![](visual-terrain-audit/14-extra-close-house.jpg)   | Ground at a building's foot, closer than allowed   |

## 2. What is there now

| Part                | Implementation                                                                                                                                                                                                                                                               | Source                                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Terrain mesh        | One indexed `PlaneGeometry`: a 1-unit grid in the playable area, 2 units in the border ring, then rows that widen out to ±700. **Smooth normals** (`computeVertexNormals`). Updated region by region when buildings flatten the ground.                                      | [terrainGeometry.ts](../apps/client/src/render/scene/terrainGeometry.ts)                                                     |
| Terrain color       | **Vertex colors only, no textures.** Two greens mixed by noise, dry grass higher up, dirt on slopes, rock on steep or high ground, worn patches (yards, squares), sand and lake beds by the lakes. All blends are wide `smoothstep`s, so the transitions are soft gradients. | same file                                                                                                                    |
| Terrain material    | `MeshStandardMaterial`, roughness 1, plus world-space noise in the shader (±4 % broad, ±10 % fine, the fine part fading with distance).                                                                                                                                      | [terrainMaterial.ts](../apps/client/src/render/scene/terrainMaterial.ts)                                                     |
| Paths               | Merged ribbon meshes with vertex alpha: a 0.7-unit soft edge with noise wobble, two dirt colors.                                                                                                                                                                             | [pathGeometry.ts](../apps/client/src/render/scene/pathGeometry.ts)                                                           |
| Forest trees        | **Placeholders built in code:** a 6-sided cylinder trunk and a 7-sided cone crown, flat-shaded, colors `#1f4d27`–`#3c7633`. 5,700 on the prototype map (1,500 forest, 4,200 border), instanced in 60-unit chunks.                                                            | [Trees.tsx](../apps/client/src/render/scene/Trees.tsx)                                                                       |
| Garden trees, rocks | Builder Pack `detail_treeA/B/C` and `detail_rocks` placed as props around houses (round crowns: a different style from the forest).                                                                                                                                          | [props/definitions.ts](../packages/game-data/src/props/definitions.ts)                                                       |
| Resource rocks      | **Placeholder:** `DodecahedronGeometry(0.8)` squashed, flat grey `#8a8a84`.                                                                                                                                                                                                  | [Rocks.tsx](../apps/client/src/render/scene/Rocks.tsx)                                                                       |
| Grass and flowers   | Built in code: low-poly blade clumps and flowers, instanced, swaying in the wind, shrinking away at 100–140 units.                                                                                                                                                           | [GroundCover.tsx](../apps/client/src/render/scene/GroundCover.tsx)                                                           |
| Water               | Custom shader: depth gradient `#4f9c95` to `#1d4f63`, a breathing foam line along the shore, edges fading out. No reflections, no shadows.                                                                                                                                   | [Water.tsx](../apps/client/src/render/scene/Water.tsx)                                                                       |
| Lighting            | Hemisphere light 1.15, warm sun 2.5 at about 48°, a 4096 PCF shadow map that follows the camera, shadow intensity 0.72.                                                                                                                                                      | [Lighting.tsx](../apps/client/src/render/scene/Lighting.tsx), [atmosphere.ts](../apps/client/src/render/scene/atmosphere.ts) |
| Sky, distance fog   | Gradient dome; linear fog 90–340 in the horizon color `#cfdde6`.                                                                                                                                                                                                             | [Sky.tsx](../apps/client/src/render/scene/Sky.tsx)                                                                           |
| Post-processing     | No bloom or color grading. ACES tone mapping at exposure 1.05. The fog-of-war pass is the only full-screen pass.                                                                                                                                                             | [GameCanvas.tsx](../apps/client/src/render/GameCanvas.tsx), [FogPass.tsx](../apps/client/src/render/fog/FogPass.tsx)         |

## 3. Verdict

### What already matches the KayKit style (keep)

- **Lighting and shadows.** Crisp, warm sun and readable shade: the buildings and units look right under it (01, 04, 05). Nothing to change.
- **Buildings sit on the ground.** Flattening, stone plinths and dirt yards seat them well. **No building floats** in any shot (04, 05, 14, 16).
- **Grass carpet and flowers.** The low-poly blades read as stylized and fit the units' scale (04, 05, 16). The density is good.
- **Water.** The flat depth gradient with a thin foam line is stylized enough (09). It only needs better surroundings (see below).
- **Overall saturation.** Saturated colors suit the chunky KayKit colors. The issue is the hue and the transitions, not the saturation.

### What clashes (most to least visible)

1. **Forest trees: the biggest clash.** Single cones on sticks look like a programmer placeholder next to the chunky, rounded, multi-part KayKit models (07, 08, 15). Their shaded sides go almost **black** (10, 15), because a dark base color, flat shading and a 0.72 shadow intensity add up. In the village, the round garden trees (Builder Pack) stand next to the cones, so **two tree styles** are visible at once (03, 05, 16). From far away the border forests look like grey fur (11, 12).
2. **Soft, airbrushed ground transitions.** Paths, yards, dirt slopes and lake sand are wide, blurry gradients (03, 05, 12, 14). KayKit is the opposite: flat color areas with clean edges. Close up (14) the path looks like a brown smudge. From far away (12) the dirt patches look like stains rather than places.
3. **Rocks.** A grey dodecahedron (06, 07) next to the pack's rounded, two-tone rocks around the houses (16): again two styles.
4. **One green everywhere.** Meadows, forest floor and hilltops share one saturated, slightly bluish grass green. In a forest the ground looks exactly like the meadow (06, 08), so forests read as "cones on a lawn", not as woodland. The KayKit hex tiles use a lighter, yellower green.
5. **Smooth, shiny-looking mountains.** The border mountains and inland hills use smooth normals with grey-brown gradients (11, 12). This is the most "realistic" element in the scene, and the one most at odds with faceted low-poly models.
6. **Lake shore.** The sand ring is wide, even and soft, and has no plants (09, 10). There are no reeds, lilies or stones at the water's edge.
7. **Minor:**
   - There is a hard seam where the playable map ends and the border ring begins (11, with the fog lifted: the border counts as "explored", so it is dimmed).
   - The deposit camps stand on bare grass with no camp props (13).
   - From fully zoomed out (03), the distance fog makes the top of the screen milky.
   - Fields are the Builder Pack's blocky crop boxes (16). This is already a known limitation.

## 4. Recommendation: targeted changes, not a rework

The terrain system itself (a heightmap with vertex colors, region updates, chunked instancing) is the right base for a free-form RTS. Do **not** switch to hex tiles: the gameplay grid is free-form, and the Hexagon pack's hills, mountains and tree clusters are hex-tile pieces (about 2 units wide; a cluster has 860–1,100 triangles). Everything below is **client-only**. It doesn't touch `@roe/sim`, the nav grid, placement or picking: picking already uses tree and rock positions from the simulation ([pointerTarget.ts](../apps/client/src/input/pointerTarget.ts)), not the meshes.

| #   | Change                                                                                                                                                                                                                                               | Visual impact | Effort | Performance cost                                                                                                                                                                             | Risk to sim |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| A   | **KayKit forest trees** (several conifer and leafy variants, instanced per variant in the existing chunks; the cheapest variant in the border ring). Brighter crowns, so shadows don't go black. Stumps to match.                                    | High          | M      | Today a tree has about 50 triangles. A KayKit tree is likely 50–400 (Hexagon `tree_single_A`: 50). With 5,700 trees, cap the border ring at ~100 triangles and measure FPS before and after. | None        |
| B   | **Ground palette and crisp transitions**: a yellower, lighter grass; a darker, olive forest floor under the forests; narrower and sharper smoothsteps for paths, yards, dirt and sand; a harder path edge (0.7 → ~0.25) and less wobble.             | High          | S–M    | None: colors are baked into vertices once                                                                                                                                                    | None        |
| C   | **KayKit rocks** for the resource rocks (the Forest pack's rocks, or Hexagon `rock_single_A–E` at 18 triangles each, or the Builder `detail_rocks` already shipped). Keep the shrink-while-quarried scaling.                                         | Medium        | S      | Negligible (about 100 rocks)                                                                                                                                                                 | None        |
| D   | **Faceted terrain look**: flat normals in the shader (from `dFdx`/`dFdy`), first for the border ring and steep rock, then tried on the whole map. The mesh stays indexed, so region updates keep working.                                            | Medium–high   | S–M    | Negligible (a fragment-shader normal)                                                                                                                                                        | None        |
| E   | **Shore and forest-edge detail**: Hexagon `waterlily_A/B` and `waterplant_A–C` (already in `assets-incoming/`), small rocks along the shore; Forest-pack bushes at forest edges and in clearings. Cosmetic layers like the grass (they never block). | Medium        | M      | Small: a few thousand instances, chunked and faded with distance like the grass                                                                                                              | None        |
| F   | **Atmosphere touch-up**: a slightly warmer, less milky distance fog, ACES exposure checked after B, and the hard border seam softened in the fog-of-war look (`fogLook.ts`).                                                                         | Low–medium    | S      | None                                                                                                                                                                                         | None        |
| G   | Camp props on the deposits (tent, campfire, bones): Hexagon or Adventurers props.                                                                                                                                                                    | Low           | S      | Negligible                                                                                                                                                                                   | None        |

Rejected:

- **Outline or toon post-processing:** it needs a new pass or dependency, costs GPU time, and KayKit doesn't use outlines.
- **Terrain textures or splat maps:** they would move away from the flat-color style, not toward it.
- **Replacing the grass carpet with Forest-pack grass models:** today's tufts are cheaper and already fit.

## 5. Assets

### Already on disk (no download needed)

- `assets-incoming/KayKit_Medieval_Hexagon_Pack_1.0_FREE.zip` (unpacked in `assets-incoming/x/hex/`), `Assets/gltf/decoration/nature/`:
  - `tree_single_A/B` (+ `_cut`, 50 triangles: usable as forest trees or stumps)
  - `rock_single_A–E`
  - `waterlily_A/B`, `waterplant_A–C`
  - hex `hills_*`, `mountain_*`, `trees_*` clusters (not suited, see above)
  - `cloud_big/small`
- Builder Pack `detail_treeA/B/C` and `detail_rocks(_small)`, already shipped.

### Recommended download

**KayKit Forest Nature Pack, the FREE tier** (<https://kaylousberg.itch.io/kaykit-forest>, CC0, 6.1 MB):

- Per the store page: 100+ models of trees, rocks, bushes and grass, in FBX, glTF and OBJ.
- One shared 1024² gradient atlas, the same approach as the other KayKit packs, so the colors will match.
- This gives real forest variety (conifers plus leafy trees), bushes and rocks in one consistent style. The Hexagon single trees alone are too few (two shapes) for 5,700 trees.

Please download it (the FREE tier is enough) and move the zip into `assets-incoming/`; macOS blocks reading `~/Downloads`. Only the models we use get packed to GLB (`scripts/gltf-to-glb.mjs`) and copied to `apps/client/public/assets/models/`.

Optional, not needed now:

- **Forest pack "Extra"** (paid): 8 color variants per model (e.g. autumn tints) and more trees. Worth it only if seasonal or biome maps come later.
- **Halloween Bits:** its free tier may include bare or autumn trees, but the store page doesn't confirm it. It would suit undead areas later.

Not verified:

- Triangle counts of the Forest-pack models. Measure them on import (step V.1 below).
- Whether its glTFs have one mesh or several per model. Several meshes would mean merging them per variant for instancing.

## 6. Proposed polish milestones (by impact and effort)

Each step ends as usual: `check` + `build` + before/after screenshots of the same views as above (the script can be reused), and an FPS comparison at full zoom-out over the forests.

| Step    | Scope                                                                                                                                                                                                                                         | Effort | Needs                                 |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------- |
| **V.1** | **Forest trees from KayKit** (A): pick 4–6 variants, add a tree config to game-data (model, scale, tint, triangle budget), instance per variant in the existing chunks, matching stumps, brighter shaded sides. Measure FPS before and after. | M      | Forest Nature Pack download           |
| **V.2** | **Ground palette and crisp transitions** (B): new grass, forest-floor, dirt and sand colors; sharper blends; hard-edged paths and yards. Tune against the KayKit buildings in the same shots.                                                 | S–M    | —                                     |
| **V.3** | **Rocks from KayKit** (C) and garden props unified with the forest set, so there is one tree and rock style everywhere.                                                                                                                       | S      | Forest pack (or the Hexagon rocks)    |
| **V.4** | **Faceted terrain** (D): flat normals in the shader; decide by screenshots whether only the mountains and steep ground get them, or the whole map.                                                                                            | S–M    | —                                     |
| **V.5** | **Shore and forest-edge detail** (E): lilies, water plants, shore stones, bushes; a cosmetic layer with culling and distance fade.                                                                                                            | M      | Hexagon (on disk), Forest-pack bushes |
| **V.6** | **Atmosphere and small items** (F, G): fog color and distance, exposure, the border seam, camp props.                                                                                                                                         | S      | —                                     |

V.1 and V.2 alone remove most of the mismatch. After them, take a new set of screenshots and decide whether V.4–V.6 are still worth doing.

### Decisions for the owner

1. **Go ahead with the polish phase** (V.1–V.3 at least), or keep it for later and continue the roadmap?
2. **Tree mix:** conifers only (today's look, done better), or mixed conifer and leafy forests (more variety, and the village's round garden trees would then belong)? Recommendation: mixed, with conifers on the border mountains.
3. **Faceted terrain (V.4):** try it on the whole map, or only on the mountains? Recommendation: decide from a screenshot comparison in V.4.

## 7. Progress

### V.1: KayKit forest trees (done 2026-11-29)

Six Forest Nature Pack models (`FOREST_PACK` in game-data): pines `Tree_4_A/B` (404 and 522 triangles) on the whole border ring and taking over the higher ground, leafy `Tree_1_A/B` and `Tree_2_A/B` (336–636 triangles) in the lowland forests. The choice per tree is cosmetic and seeded (`apps/client/src/world/treeLooks.ts`); stumps were made bigger to match the thicker trunks. The flat-topped `Tree_3` (acacia) was left out as the wrong biome.

| Before                                              | After                                                  |
| --------------------------------------------------- | ------------------------------------------------------ |
| ![](visual-terrain-audit/02-village-default.jpg)    | ![](visual-terrain-audit/v1-02-village-default.jpg)    |
| ![](visual-terrain-audit/03-village-zoomed-out.jpg) | ![](visual-terrain-audit/v1-03-village-zoomed-out.jpg) |
| ![](visual-terrain-audit/06-forest-default.jpg)     | ![](visual-terrain-audit/v1-06-forest-default.jpg)     |
| ![](visual-terrain-audit/07-forest-close.jpg)       | ![](visual-terrain-audit/v1-07-forest-close.jpg)       |
| ![](visual-terrain-audit/11-hills-border.jpg)       | ![](visual-terrain-audit/v1-11-hills-border.jpg)       |

Measured on the prototype map at 1440×900, in headless Chrome on an Apple GPU (Metal) with no frame cap, 4 s per view. Triangles and draw calls are per frame and include the shadow and fog passes.

| View (camera distance)   | Before: median ms / FPS / triangles / calls | After V.1                |
| ------------------------ | ------------------------------------------- | ------------------------ |
| Village (55)             | 3.6 / 278 / 1.28 M / 175                    | 4.1 / 241 / 2.82 M / 253 |
| Village zoomed out (120) | 3.9 / 257 / 1.42 M / 221                    | 5.7 / 213 / 4.26 M / 316 |
| Forest (55)              | 3.5 / 290 / 1.22 M / 157                    | 4.4 / 254 / 2.84 M / 223 |
| Border zoomed out (120)  | 3.6 / 272 / 1.29 M / 179                    | 4.1 / 219 / 3.87 M / 250 |
| Forest zoomed out (120)  | 3.6 / 259 / 1.34 M / 199                    | 4.6 / 204 / 4.24 M / 283 |

About 3× the triangles and +0.5–1.8 ms per frame on this GPU. If weaker GPUs struggle, the next step would be a distance level of detail for the border forest (e.g. no shadows, or the lightest pine, far from the camera).

### V.2: ground colors and sharp edges (done 2026-11-29)

The palette now comes from the KayKit atlases, sampled from the textures (Medieval Hexagon grass `#a8cc61`→`#558e33`, road `#e8c79a`→`#cd9863`, stone `#a8a29d`→`#6d605c`). It sits a step darker than the Forest pack foliage, so crowns stand out from the ground. The changes:

- **Grass:** two lighter, yellower greens in broad patches (`#5a9236`, `#76a842`).
- **Forest floor:** a darker olive (`#4c7a2f`), following the map's forest mask (exported from `@roe/shared` as `forestMask`), so woods read as woods.
- **Dirt:** warm dirt (`#8f7148` on slopes, `#987a57` for yards and squares, `#927250`–`#a3845d` for paths) instead of the dark brown, and a light sand (`#d6bd8a`).
- **Narrow blends:** the dirt, rock, dry-grass, sand and wear transitions are now a few units wide, or less, instead of 5–15. Paths have a 0.22-unit soft edge (was 0.7), and the worn ground has a ragged but clear edge.
- **Matching details:** the grass tufts were retuned to the new greens, and the shader's fine ground noise was lowered from ±10 % to ±6 %.

Building the terrain still takes about 132 ms for 116,000 vertices (134 ms before), measured in Node.

| Before (V.1)                                           | After V.2                                              |
| ------------------------------------------------------ | ------------------------------------------------------ |
| ![](visual-terrain-audit/v1-02-village-default.jpg)    | ![](visual-terrain-audit/v2-02-village-default.jpg)    |
| ![](visual-terrain-audit/v1-03-village-zoomed-out.jpg) | ![](visual-terrain-audit/v2-03-village-zoomed-out.jpg) |
| ![](visual-terrain-audit/04-village-close.jpg)         | ![](visual-terrain-audit/v2-04-village-close.jpg)      |
| ![](visual-terrain-audit/v1-06-forest-default.jpg)     | ![](visual-terrain-audit/v2-06-forest-default.jpg)     |
| ![](visual-terrain-audit/10-lake-shore-close.jpg)      | ![](visual-terrain-audit/v2-10-lake-shore-close.jpg)   |
| ![](visual-terrain-audit/12-hills-inland.jpg)          | ![](visual-terrain-audit/v2-12-hills-inland.jpg)       |

Left over for V.4: hills still have smooth shading, which faceting addresses.

### V.3: KayKit rocks (done 2026-11-29)

The quarryable rocks are now four Forest pack boulders: `Rock_3_A/E` (84 triangles) and `Rock_3_G/J` (168), picked by rock id. They are scaled to about 2 units wide at scale 1, like their blocking radius, and still shrink as they are quarried. Their lower half sits below the ground, so they seat well on slopes.

The props by the houses are now Forest pack models too: garden trees `Tree_1_A`, `Tree_2_A` and `Tree_1_B` at about 3 units tall, and boulders. The five Builder Pack detail models are no longer used, so they were removed. Prop models get the same matte roughness as the forest (0.9). The ore deposits keep their code-built veined boulders, which match the carried ore loads.

Measured after V.3 (same setup as V.1): 2.82–4.26 M triangles and 200–243 FPS, the same as after V.1 within noise.

| Before                                             | After V.3                                             |
| -------------------------------------------------- | ----------------------------------------------------- |
| ![](visual-terrain-audit/v2-04-village-close.jpg)  | ![](visual-terrain-audit/v3-04-village-close.jpg)     |
| ![](visual-terrain-audit/16-fields-mill-close.jpg) | ![](visual-terrain-audit/v3-16-fields-mill-close.jpg) |
| ![](visual-terrain-audit/07-forest-close.jpg)      | ![](visual-terrain-audit/v3-rock-open-close.jpg)      |

### V.4: faceted terrain look (built 2026-11-30, mode waiting for the owner's decision)

**What it does:** the terrain is lit with the normal of a coarse facet instead of the smooth per-vertex normal. The terrain is cut into a 6-unit lattice of triangles (`FACET_SIZE`). Each vertex gets the normal of the facet it lies in (`aFacetNormal`, computed from the heights at the facet's corners). The shader blends the lighting normal toward it (`terrainMaterial.ts`). The mesh, the vertex colors, the gameplay heights and the minimap are unchanged. When a building flattens the ground, the facets around it are recomputed with the rest of the region update.

**First try, discarded:** flat shading per mesh triangle (`dFdx`/`dFdy`, like three's `flatShading`). It made no visible difference, because mesh triangles are only 1 unit wide (2 in the border ring). That is why the facets now use a coarser lattice.

**Three modes, one constant** (`TERRAIN_FACETS` in `render/scene/atmosphere.ts`; facet strengths are uniforms, so switching needs no other change):

- `off`: smooth shading, as before.
- `mountains`: facets only beyond the playable area's edge (the border ring) and on steep slopes inside it.
- `all`: facets everywhere. Flat ground (the village plateau, fields, flattened building pads) looks the same in every mode, because a flat facet is lit like flat ground.

**Committed default: `all`** (my recommendation; the decision is the owner's):

- In `mountains` mode the effect is almost invisible: pines cover the border slopes, and the fog of war dims the border ring.
- `all` gives the rolling hills a soft low-poly look, and it doesn't touch the village or the fields.
- In every mode the effect stays subtle at the default camera distance, because the hills are gentle (neighbouring facets differ by only a few degrees).
- Possible follow-ups if you want it stronger: bigger facets (`FACET_SIZE` 8–10), or exaggerating the facet slopes in the shader.

**Cost:** one extra vertex attribute (116,000 × 3 floats, about 1.4 MB of GPU memory). Frame time is unchanged: 201–245 FPS and 2.82–4.26 M triangles, the same as after V.3. A house placed on a hillside (-44, 20) shows no odd shading on its flattened pad.

Hills, magnified (camera (70, 40), distance 70):

| Off                                             | Mountains                                             | All (default)                                   |
| ----------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------- |
| ![](visual-terrain-audit/v4-off-crop-hills.jpg) | ![](visual-terrain-audit/v4-mountains-crop-hills.jpg) | ![](visual-terrain-audit/v4-all-crop-hills.jpg) |

Border mountains, magnified (camera (0, -95), distance 80):

| Off                                                | Mountains                                                | All (default)                                      |
| -------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------- |
| ![](visual-terrain-audit/v4-off-crop-mountain.jpg) | ![](visual-terrain-audit/v4-mountains-crop-mountain.jpg) | ![](visual-terrain-audit/v4-all-crop-mountain.jpg) |

Full views:

| Off                                                        | Mountains                                                        | All (default)                                              |
| ---------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------- |
| ![](visual-terrain-audit/v4-off-12-hills-inland.jpg)       | ![](visual-terrain-audit/v4-mountains-12-hills-inland.jpg)       | ![](visual-terrain-audit/v4-all-12-hills-inland.jpg)       |
| ![](visual-terrain-audit/v4-off-03-village-zoomed-out.jpg) | ![](visual-terrain-audit/v4-mountains-03-village-zoomed-out.jpg) | ![](visual-terrain-audit/v4-all-03-village-zoomed-out.jpg) |
| ![](visual-terrain-audit/v4-off-slope-house.jpg)           | (as off: the slope isn't steep enough)                           | ![](visual-terrain-audit/v4-all-slope-house.jpg)           |
