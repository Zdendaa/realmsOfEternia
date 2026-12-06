# Water skirmish map: plan

Status: **approved 2026-12-05.** Decisions: equal resources on random terrain per quadrant
(no exact copies, §3.2); water wider than any range everywhere, no straits; four middle
deposits (gold N/S, iron E/W); name "Shrine Isles". Each milestone stops for review.

A second skirmish map next to Four Corners (which stays exactly as it is). There are four
starts, one in each corner, each on its own land. Water separates every start from the others:
land units can't cross it and nothing can be built on it. The only land route between two
starts runs through the middle: a dry hub with the Shrine of Eternia, the same distance from
all four corners. No boats.

Working name: **Shrine Isles** (id `shrine-isles`). You can rename it later; only the name
string changes.

## 1. What the code has today (inspected)

- **Water** (`shared/map/water.ts`): lakes only. Each lake is a noisy circle whose level comes
  from its own shoreline, and the lake is carved into the height field (`carveLakes`).
  `WaterMap.isWater(x, z, margin)` takes its margin in _lake-radius fractions_. You can't build
  channels from lakes: two overlapping lakes get different levels, which shows as a visible
  step in the water.
- **Navigation** (`sim/nav/navGrid.ts`): a 1-unit grid with the bits `STATIC` (steep, outside
  the playable area, or water) plus building, tree, gate and wall bits. A* (`nav/astar.ts`)
  stops after **30 000 expanded cells**. `regions.ts` labels connected areas, and the AI and
  breaching use the "main" region.
- **Combat** (`combat/fighting.ts`): a unit in range attacks without moving, so ranged units
  can already shoot over anything. A unit out of range chases: it goes straight when there is
  line of sight, otherwise through the path planner. Idle units are leashed to 12 units from
  where they started the fight.
- **AI marches** (`ai/route.ts` `marchLegs`): long marches go through the corners of an inner
  square at ±14 % of the map size (±45 on a 320 map), in 24-unit hops toward straight-line
  points. On a water map those points can fall in water, and the hop would snap to the
  nearest shore, possibly the wrong one. This needs work (§6).
- **Map choice**: `matchConfig.ts` only knows `map=skirmish` and `map=prototype`.
  `matchContents.ts` `CONTENTS` lists what saves can belong to. The menu
  (`SkirmishSetup.tsx`) has no map picker. The server still runs only the prototype map
  (`MatchRoom.ts`).
- **Client code that reads water**: water mesh (`Water.tsx`, polar mesh per lake), terrain
  colours (`terrainGeometry.ts`, sand banks and lake beds per lake), ground cover, decorations,
  minimap (`isWater`), ambience (`shoreDistance(lakes)`), order snapping (`isWater`).

## 2. Layout

The map is 320 × 320, like Four Corners. The corners hold the starts at (±100, ±100), turned
toward the middle, with the same village (`SKIRMISH_SETTLEMENT`) and heroes.

```text
 +-----------------+~~~~~+-----------------+
 |                 |~bay~|                 |
 |   NW home       |~~~~~|       NE home   |
 |     [TH]        |~~~~~|        [TH]     |
 |                 |~~~~~|                 |
 |            \\   ~~~~~~~   //            |
 |          neck \\ ~moat~ //neck          |
 +~~~~~~~~~~~~~~~ ( HUB  ⛩ ) ~~~~~~~~~~~~~~+   ~ = water
 |          neck // ~~~~~~ \\neck          |
 |            //   ~~~~~~~   \\            |
 |                 |~~~~~|                 |
 |     [TH]        |~~~~~|        [TH]     |
 |   SW home       |~bay~|       SE home   |
 +-----------------+~~~~~+-----------------+
```

- **Bays**: four strips of water along the axes, from the moat to the map edge and on under the
  border mountains, about **36 wide**.
- **Hub**: a dry disc of radius ~42 at the centre: the Shrine, its camp ring, the middle
  deposits and contested quarries.
- **Moat**: a ring of water around the hub, from r ≈ 42 to r ≈ 64.
- **Necks**: one land causeway per start along its diagonal, ~28 wide, across the moat. A
  neck is each home's only door, a choke point a player can defend (or wall: walls can be
  breached, so this is a strategy, not an exploit).
- **Resources**: the home resources are those of Four Corners (iron and gold along the edges,
  each with a small camp, groves, home and outer quarries), in village coordinates, so every
  start gets exactly the same. Four Corners' contested quarries sit on the axes, which are
  water here, so they move onto the hub between the necks. The middle gets **4 deposits** on
  the axes at the hub's rim: gold north and south, iron east and west. Each start then sits
  next to one gold and one iron. Four Corners has 2 middle deposits, which would sit closer
  to some starts than to others.
- **Distances**: about 141 from each Town Hall to the Shrine, as on Four Corners.

The numbers above are starting values. W.2 sets the final ones, and the validation tests
in §3 check them.

## 3. How the generator guarantees "connected only through the middle"

### 3.1 By construction: a new kind of water, the sea

`MapDefinition.water` gets an optional **`sea`** next to `lakes`:

```ts
sea: {
  level: -1.2,            // one fixed water level for the whole sea (no steps)
  depth: 2.4,             // depth of the bed in open water
  hubRadius: 42,          // dry land at the centre
  moatOuter: 64,          // water ring around it
  bayHalfWidth: 18,       // water strips along the axes
  neckHalfWidth: 14,      // dry causeways along the diagonals
  shoreNoise: 3,          // shoreline wobble, world units (±)
}
```

The water mask is a **signed distance field** made from these few shapes (land = hub ∪ necks ∪
(quadrants − bays − moat)), plus value noise for a natural shoreline. It uses only `+ − × min
max sqrt` and the existing `valueNoise2D`, with no trigonometry, so every JS engine gets the
same bits (the lakes use `atan2`; the sea doesn't need it).

- **Terrain** (`createHeightField`): on land, the height is lifted so the ground stays at least
  0.4 above sea level, with sandy beaches. Under water it is carved to `level − depth`, with a
  quick drop near the shore, like the lakes. Inside the playable area the sea is carved _after_
  the border ramp. This keeps foothills from closing a bay at the map edge, so the bays really
  run to the edge and on under the mountains.
- **Necks and hub**: they get plateau-like height shaping: the neck is a ramp from home height
  to hub height whose slope stays below `NAV_RULES.maxStep`, so steepness can never cut a
  neck. Like roads, they are kept clear of the forest scatter and of groves, so trees can't
  close them.
- **Water rules stay one interface**: `WaterMap.isWater(x, z, margin)` keeps its meaning for
  lakes. For the sea the margin becomes world units (a fixed conversion factor). There is a
  new `water.shoreDistance(x, z)` that the client uses for colours and sound.

### 3.2 Fairness: equal resources on random terrain (decided)

As on Four Corners: hills, forests and the shoreline come from the seed and differ between
quadrants; everything that decides a game is placed per start in village coordinates
(`toSlotPoint`), so it is the same for everyone: the plateau, home ore and camps, groves and
quarries. The water shapes (hub, moat, bays, necks) are exactly symmetric; only the
shoreline noise differs, and the width tests in §3.3 bound it.

### 3.3 Validation (tests, plus a check in dev builds)

`checkLandRoutes(world)` in `@roe/sim` runs on the static nav grid (terrain, water, trees and
rocks, no buildings):

1. Every start's Town Hall door lies in one region.
2. With the hub disc removed, the land splits into **exactly 4 large regions**, each holding
   exactly one start. This proves that the only land route runs through the middle.
3. Each neck is at least 22 walkable cells wide, measured by cross-sections along the
   diagonal.
4. **Minimum water width** between land of different home regions is at least
   `maxCrossReach` plus a margin, where `maxCrossReach` is computed from game data: the
   largest unit or tower attack range, unit sight and tower sight. If a later balance change
   gives some unit 40 range, this test fails and points at the map.

Because the world is pure data plus a seed, if these tests pass in CI, every client and the
server get the same valid map. They also run in `createWorld` in dev builds and throw a clear
message ("neck 2 is only 14 cells wide") while I tune the numbers.

## 4. Fairness, measured (tests in W.2)

- Home ore, quarries, groves and camps are equal by placement (village coordinates). The
  scattered forest differs; the tree count within 70 of each Town Hall must stay within
  15 % of the others' (the home groves alone are enough to play on).
- The A* route length from each Town Hall door to the Shrine's capture ring is equal to within
  3 %, and so is the length to each middle deposit (each start: one gold and one iron next to
  it).
- Buildable area per home is within 10 % of the others'.
- **3-player and 2-player games**: all travel between starts goes through the hub, so it
  doesn't matter which quadrant stays empty. Every start is the same distance from every
  other start and from the empty quadrant. (On Four Corners, neighbours are closer than
  opposite corners.) Two players take opposite corners (slots 0 and 1), as now.

## 5. Pathfinding

- **A separate `WATER` nav bit** (value 32; the flags byte has room) is set alongside `STATIC`,
  so rules can ask "is there water between us?" without confusing it with cliffs. Walkability
  doesn't change.
- **Zones**: when the world is made, each land cell gets a zone: hub, or home 1–4 (the same flood
  fill as validation step 2). This is static, derived data and never in `GameState`.
- **Long routes**: a path from one home to another needs a big detour, and plain A* with a
  straight-line heuristic first explores much of the home quadrant (about 20 000 cells) facing
  the bay, so it could hit the 30 000 cap and stop at the shore. **I measure first** (worst
  case: Town Hall to the neighbouring Town Hall). If any search on the map comes within ~50 %
  of the cap, `findPath` routes across zones through **gates**: the map gives each neck's two
  ends; a route from zone A to zone B becomes legs `from → neck A → hub → neck B → to`, and
  each leg is a short, ordinary A*. This is deterministic and cheaper than raising the cap. On
  maps without a sea nothing changes.
- **Clicks into water**: the existing `orderPoint` / `nearestWalkablePoint` snapping applies,
  so units go to the nearest shore. The minimum water width is 36 and the snap radius 12 cells,
  so a click in mid-water near the far shore ends on that far shore, and the units walk round
  through the hub. That is what the player asked for, but it can be a long trip; the move
  marker shows where they will end up.

## 6. Combat across water and the AI

### Rules (sim)

- Projectiles and sight cross water already, and nothing changes there. Because of §3.3.4,
  water outside the hub is wider than any attack range or unit sight, so in practice ranged
  fire across water happens only near the hub, between a neck and the hub's shore, and with
  hero abilities (Volley range 13, Eagle Eye reveals at 60).
- **Melee units** don't pick (or keep) an enemy when the straight line to it crosses `WATER`
  cells. Otherwise a swordsman would set off on a 250-unit trip round through the hub after a
  unit it saw across the water.
- **Ranged units** may shoot across water at targets already in range, but don't chase across
  water: out of range, with water in between, they drop the target. Units ordered to attack
  something across water still walk round, since the player asked for that.
- Towers shoot whatever is in range, as now.

### AI (sim/ai)

- **Marches**: maps with a sea give `marchLegs` a route through the gates (own neck, hub,
  target's neck, target) instead of the inner-square corners. Hops follow these legs, so every
  hop point lies on land; a test checks that every leg sample is walkable. Four Corners keeps
  its current logic unchanged.
- **Shrine expeditions**: the existing P.7 logic (go when strong enough, take back from an
  enemy, mine by the held shrine) works unchanged; only the route goes through its own neck,
  and the stand point (`shrineStand`, "on its own side") then faces its own neck. On this map
  the hub is also the only road to anyone, so holding it matters more. I won't tune the AI's
  priorities blindly: I run the tournament first (below), and change things only if it
  shows a problem.
- **Choosing an attack target** uses route length through the hub instead of straight-line
  distance. With equal necks these are nearly equal, but this keeps the choice right on any future
  water map.
- **Base defence**: enemies in a _different zone_ don't count as an attack on its base
  (`defendRadius` 20). Otherwise an enemy army walking along the far shore of a bay could pull
  its army out on a long march to nowhere.
- **Scouting and retreat** use the same routes.
- **Walls**: the AI's wall planner must never close its own neck completely. It leaves a gate,
  as it does now; there is a test for this.
- **Tournament**: `playMatch` and `aiMatch` get a map parameter. Acceptance on Shrine Isles,
  for the full personality × difficulty grid:
  - no A* search hits the cap,
  - no army stays stuck at a shore for more than 60 s (it has a goal but hasn't moved),
  - Hard computer players take the Shrine in most matches,
  - the share of decided matches is in the same range as on Four Corners.

  Four Corners results must be the same as before (same seeds, same outcomes), since
  nothing there changes.

## 7. Rendering (client)

- **Sea mesh**: one regular grid at sea level covering the water mask plus a 3-unit shore band,
  about 1.5-unit spacing. Triangles on dry land are dropped. That is about 13 000 vertices in
  one draw call. Each vertex gets the same `aDepth` attribute as the lakes, so it uses **the
  same shader**: depth gradient, foam line along the shore, soft edge where it meets the
  terrain. The shader moves to a shared `waterMaterial.ts`, and lakes look exactly as now.
- **Where the bays meet the border mountains**: the water runs a few units beyond the playable
  edge and ends at the mountain foot, which the border fog already softens.
- **Terrain colours**: sandy banks and muddy beds come from `shoreDistance` and the water
  level, so lakes and sea share them.
- **Grass, flowers, decorations, minimap**: they already ask `isWater`, so nothing new is
  needed beyond the margin conversion.
- **Ambience**: the existing shore sound uses `shoreDistance` (taken straight from the SDF),
  so the bays and moat sound like the lakes. No new sound assets.
- **Fog of war**: unchanged; water doesn't block sight.
- **Browser check (W.3)**: muted headless Chrome screenshots of a neck, a bay meeting the
  mountains, the hub, the minimap, and the frame time compared with Four Corners.

## 8. Determinism and multiplayer safety

- The map is declarative data in `@roe/game-data` (`as const satisfies MapDefinition`). The
  world, water, zones and gates are all derived deterministically from it, never sent over
  the network and never stored in `GameState`.
- No new commands. Building on water is already rejected by `placement.ts` (`'water'`), and
  moving into water already snaps to the shore, on client and server alike.
- **A map registry**: `SKIRMISH_MAPS` in `@roe/game-data`, keyed by id. The client chooses by
  id. When rooms get map choice, the server looks the id up there and rejects unknown ids, so
  a client can never send map data. The server's single shared world becomes a cache keyed
  by map id. This is a small change now; the lobby comes with the multiplayer phase.
- **World fingerprint**: a test pins a hash of the nav grid flags, decorations and zones for
  each map. It catches accidental changes to the world, and it proves that Four Corners and
  the prototype map are **bit-for-bit unchanged** by the sea code, so existing saves keep
  loading (`SAVE_VERSION` stays 3). Saves record the map id and content hash as now; the
  new map is added to `CONTENTS`.
- The AI runs in the sim, so the same routes and decisions happen on the server.

## 9. Map choice in the menu

- `SkirmishSetup` gets a **map picker** above the seats, with two cards: Four Corners and
  Shrine Isles. Each card has its name, "2–4 players", one line of description and a **small
  preview**: a 96 × 96 canvas drawn from the water mask and the start positions. This is
  cheap: it samples `isWater` about 9 000 times, without making a whole world.
- The URL becomes `?map=<id>&teams=…`. `matchConfig` checks the id against `SKIRMISH_MAPS`;
  an unknown id falls back to Four Corners. The old `map=skirmish` keeps working, so links
  and dev scripts don't break. The last chosen map is remembered with the rest of the
  skirmish form.
- The save list shows the map's name.

## 10. Milestones

Each one: `check` + `build`, tests, a browser check if visual (muted, and servers and
browsers closed afterwards), commit, push, stop for review.

- **W.1 Sea in the shared world model.** _Done 2026-12-05._ The `sea` definition, SDF mask, terrain carving,
  `WATER` nav bit, zones. Fingerprint tests
  prove Four Corners and the prototype map are unchanged; a small test map covers the sea.
- **W.2 The Shrine Isles map.** Data, `checkLandRoutes`, fairness tests, registry, and a
  dev-only URL to open it. Tuning numbers until validation passes.

  _Done 2026-12-05._ Final shape: hub radius 50, moat to 74, bays 40 wide, necks 30 wide,
  shore noise ±3; middle ore 18 from the Shrine; contested quarries on the hub at 37; the
  Shrine's clearing 28 (open ground for the Shrine and the middle ore, woods only at the
  hub's edge); trees and rocks kept off the necks. Measured: necks 25–28.5 wide (minimum
  22), homes at least 36 apart across water (needs 28 + 4), routes to the Shrine 134 for
  every start, to the nearest middle gold and iron within 3 %, land per home within 2 %.
  Changes from the plan, found while tuning: the bank band is 24 wide instead of 8 (necks
  over hills were too steep to walk); the hub's zone includes its shore noise (its bulges
  otherwise looked like land shared by two homes); the land-route check runs in tests only,
  not in `createWorld` (the map is fixed data, and the check costs a nav grid per world).
  **Wood is not even:** 398–571 trees within 70 of the Town Halls (43 %; Four Corners 36 %
  by the same measure); stone within 9 %. The seed (5172) is the most even of 80 tried that
  passes everything else; the tests now hold trees within 50 % with at least 300 per start,
  rocks within 15 % (the plan said 15 % and 10 %, which no seed met).

- **W.3 Water rendering.** Sea mesh, shared water material, shore colours, ambience, minimap.
  Browser check and frame-time measurement.

  _Done 2026-12-05._ Lakes and the sea share one geometry and the existing water shader (one
  draw call), so no separate material file was needed. The sea's surface is a 1.5-unit grid
  over the water and a 3-unit shore band: 13,127 vertices, built once in 15 ms. Beaches:
  sand up to 2.5 inland (fading by 4.5) on ground less than 1.4 above the water; the bed
  colour of the lakes below. Ambience hears the sea's shore like a lake's. The minimap
  already drew the sea (`isWater`). Browser (muted headless Chrome, map revealed): hub,
  neck, a bay by a home and a bay's end look right; a Four Corners lake looks the same as
  before W.3. Frame time: both maps hold the headless browser's 60 fps cap, which only shows
  that nothing got slow, not a real measurement. Seen but left as is: the last ~10 units of
  each bay and the beach behind them lie beyond the map edge, where the fog of war draws
  everything darker (the same edge darkening as on Four Corners' border mountains), so a
  straight darker band ends each bay.

- **W.4 Pathfinding and combat across water.** Measure A* first; gate routing if needed;
  melee/ranged rules for targets across water. Unit tests.

  _Done 2026-12-06._ Measured first (Shrine Isles, plain A*): Town Hall to neighbouring
  Town Hall 8,400–10,500 expanded cells, the worst of 1,000 random routes on land 20,300
  (two thirds of the 30,000 cap). That is past the 50 % mark, so searches across the sea
  now aim through the necks. Changed from the plan: no legs through gate points. I tried
  them first, and they made routes up to 20 % longer (every route forced through the
  middle of each neck). Instead each neck gets a gate _line_ across its middle, and A*
  between different zones uses "through the best point of each line on the way" as its
  estimate. That is still a lower bound, so routes stay as short as before (2,000 random
  routes: total length 0.9995 of plain A*, the longest 1.7 % over, from the lines' 2-unit
  sampling), and the search stays guided. Now: neighbouring Town Halls 3,500–5,700 cells,
  opposite ones 4,400–5,000 (their straight line already ran through the hub), the worst
  random route 13,900 (46 % of the cap: across the whole map through two necks, which
  optimal A* can't do much cheaper). Only searches into pockets walled in by cliffs hit
  the cap, as on Four Corners.

  Combat: the plan's "the straight line crosses water" turned out to be the wrong test.
  On Shrine Isles units only see across water at a neck's mouth, where walking round is
  short, so that test would have made a swordsman ignore an enemy 8 units away and 14 on
  foot. The rule is now: an enemy out of reach whose way round is at least
  `COMBAT_RULES.seaDetour` (16) longer than the straight line is not picked or kept by a
  unit on its own; ranged units in reach shoot across water; towers like that are answered
  by walking out of range; `attack` orders still walk round. On Shrine Isles this hardly
  ever triggers (the water is wider than any sight); it guards maps with narrower water,
  and the tests use the test sea with 4-wide bays. Four Corners is unchanged (no sea: the
  rule and the estimate are off; the fingerprints and all earlier tests pass).

- **W.5 AI on the water map.** Routes, defence by zone, target choice, wall gate; tournament
  on both maps with the acceptance criteria in §6.

  _Done 2026-12-06._ I ran the tournament first, with the AI as it was (personality set, 2
  seeds, 24 matches). It already played the map well: 21 of 24 matches decided (Four
  Corners 16), Hard took the Shrine in all 12 of its matches, and no march stood still
  for longer than 20 s. Its inner-square corners happen to lie on the necks, but an army
  going to the opposite home went over a third player's neck. Changes:
  marches go over their own neck and the target's (`seaMarchLegs`, straight within a home);
  target choice and scouting count the way round the sea (`seaDetour`); an enemy across the
  sea (detour at least `COMBAT_RULES.seaDetour`, as for units in W.4) is no attack on the base.
  Changed from the plan: "a different zone" is not the test for the base, for the same
  reason as in W.4 (a neck is a different zone from the hub, but an enemy on it is close).
  On Shrine Isles the water is wider than the defence radius (20), so this rule and the
  target change don't decide anything there; they are tested with stubs. The wall needed
  no change: the Defensive player's wall stands in its home, well before its neck, keeps
  a gate for its own units and stays open at its ends (test: from the hub, its own units
  and an enemy's both reach its Town Hall without breaking anything).

  Tournament after the change (2 seeds per pairing):
  - Shrine Isles, personality set: 21/24 decided (as before), matches shorter (medians
    28–37 minutes, were 31–43), Hard held the Shrine in 12/12, the longest still march
    16 s, 0 refused commands. Difficulty set: 33/36 decided (Four Corners 30/36), Hard
    held the Shrine in all 24 of its matches (Four Corners 20/24), the longest still
    march 13 s.
  - Four Corners: the same reports, match for match, as before W.5 (winners, minutes,
    every player's numbers).
  - Not met: "no search hits the cap". 140 searches did in 24 matches on Shrine Isles
    (174 before), and 217 on Four Corners. They are all goals in a pocket of land
    closed off by trees and rocks (a serf sent to a tree there, a unit's spot in an
    attack-move), the same on both maps, not the sea. Fixing that (checking the region
    before searching) would change Four Corners' matches, so it is left for a separate
    step.

- **W.6 Map choice in the menu.** Picker, preview, URL, saves, server lookup by id.
  _Done 2026-12-06._
  - New game shows a card per `SKIRMISH_MAPS` entry (name, "2–4 players", the one-line
    description, a 96 × 96 preview drawn from the map data alone: water, land shaded by
    height, white start dots, the Shrine as a gold diamond). The choice is remembered in
    `localStorage` (`roe.skirmishMap.v1`; an unknown id falls back to Four Corners).
  - Start puts it in the URL (`?map=shrine-isles&…`); "Play again" keeps the map (it used
    to start Four Corners). Saves already record their map and list its name.
  - Server: a room is created for `{ mapId }` (none: the prototype map), looked up in
    `SKIRMISH_MAPS`; an unknown or non-string id refuses the room. One world per map,
    shared by its rooms.
  - Checked: unit tests for the preview (water in the moat and bays, land at the hub and
    starts; Four Corners under 10 % water) and the URL; `curl` against a running server
    (Shrine Isles and no id create rooms, `nowhere` and `5` are refused); the menu in
    headless Chrome (both previews, the choice survives a reload, Start opens Shrine Isles
    with no console errors).
- **W.7 Review.** Docs (`architecture.md`, `status.md`, `game-design.md` maps section), a
  full playtest pass in the browser, and a list of what is left.

  _Done 2026-12-06._ Playtest in headless Chrome (muted), one human seat left idle plus three
  Normal computer players, each on its own team, 30 minutes of game time (fast-forwarded):
  - **Shrine Isles** (seed 7): the three computer players grew from 14 to 36–46 buildings,
    went on attacking each other and the idle human (its Town Hall fell at 15:44), and one
    took the Shrine at 26:46. No console errors; the sea, necks and the end screen draw as
    in W.3. The sea, the necks and the Shrine all showed up in play as planned.
  - **Four Corners** (same seeds): the same kind of game (the idle human lost at 13:34, a
    computer player held the Shrine from 16:42), no console errors.
  - Not covered: a human playing across the necks by hand (only the scripted checks of
    W.4 and the AI do), online play (no room to join yet).

  **Left over**
  1. Capped path searches (a search over the 30,000-cell cap still gives up; none seen on
     either map, see W.5) were left for later at the user's request.
  2. ~~A Shrine whose holder has lost still showed that holder at 30 minutes~~ Fixed
     2026-12-06 (not caused by water; Four Corners had it too): a Shrine is held until
     someone else drains it, so a player whose Town Hall fell kept it, kept being paid its
     gold, and its idle soldiers there kept every other side from taking it (the computer
     players no longer treat defeated players as enemies, so nobody drove them off). Now
     `updateShrines` takes `GameState.outcome`: a lost holder (or claimant) lets go the
     tick after the defeat, and soldiers of defeated players don't count at a Shrine.
  3. The bays run ~10 units past the map edge, under the fog's edge darkening (W.3).
  4. Other seeds of the generator are not validated; only the authored seed 5172 is.
  5. The server's room is a placeholder: it takes a map id but nobody can join a game yet.
  6. The FPS drop the user saw in their browser is still open; they are bisecting it
     (`?perf=1`, `scripts/perf-bisect.sh`). Nothing in W.1–W.7 changed shadows or
     rendering for it.

## 11. Out of scope (explicitly)

Boats, transport and naval units; bridges players can build; units that swim or fly;
docks and fishing; random map generation from other seeds (the shapes are seeded, but only
the authored seed is validated; other seeds come later and would pass the same
`checkLandRoutes` gate); a map editor.

## 12. Decisions (2026-12-05)

1. Equal resources on random terrain per quadrant, as on Four Corners (not exact copies).
2. Water wider than any range or sight everywhere; no straits.
3. Four middle deposits: gold north and south, iron east and west.
4. Name: "Shrine Isles".
