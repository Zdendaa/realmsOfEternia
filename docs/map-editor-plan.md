# Map editor: plan

Status: proposal (2026-12-30). No code yet. Recommendation: **option B**, built so that C can follow without changing the format.

## 1. How maps are defined now

- A map is a `MapDefinition` ([shared/map/types.ts](../packages/shared/src/map/types.ts)): plain data with `size`, `seed`, terrain noise settings, `startSlots`, `water` (lakes and an optional parametric `sea`), `deposits`, `camps`, `cave`, `landmarks`, `groves`, scatter rules (`decorations`) and `mission` (skeleton waves).
- **No terrain is stored.** Heights, water, trees and rocks are generated from the data ([terrain.ts](../packages/shared/src/map/terrain.ts), [createWorld.ts](../packages/sim/src/world/createWorld.ts)).
- Four Corners, Shrine Isles and The Deep are TypeScript constants (320 × 320) that share helpers in `cornerStarts.ts`. `SKIRMISH_MAPS` pairs each with a village layout.
- Network matches and saves name a map **by id only**. The lobby, the client and save loading all look it up in the built-in list.

So the data is nearly serializable already. What is missing: a way to shape terrain by hand, strict parsing of untrusted data, validation, and replacing "look up by id" with "look up by id, or use this map".

### Things in the code that block free-form maps

1. **The village road assumes a corner start.** `SKIRMISH_SETTLEMENT` has a road to local (97, 97). On a start placed elsewhere it runs the wrong way or off the map, and roads clear trees, so this affects gameplay. Custom maps need a settlement without that road (or one generated toward the center).
2. **The computer player knows two geographies:** open land (marches via the corners of an inner square, [route.ts](../packages/sim/src/ai/route.ts)) and the built-in sea with a central hub ([zones.ts](../packages/sim/src/nav/zones.ts)). Hand-made chokepoints or water barriers are neither, and it may march badly there.
3. **Fairness checks exist only for Shrine Isles** ([landRoutes.ts](../packages/sim/src/world/landRoutes.ts)), though its flood-fill tools are reusable.
4. **Scattered forests use one random sequence**, so a small edit (a new lake) reshuffles trees across the whole map.
5. **The server's message limit is 32 KiB** ([server.ts](../apps/server/src/server.ts)).

## 2. Map file format

A JSON file, `*.roemap.json`:

```jsonc
{
  "format": "realms-of-eternia-map",
  "version": 1,
  "name": "Twin Rivers",
  "author": "",
  "map": {
    "size": 320,
    "seed": 1234,
    "terrain": { "base": "flat" }, // or "hills" (the current noise)
    "heightEdits": "<base64>", // 81×81 signed offsets, one per 4 units
    "water": { "lakes": [/* x, z, radius, depth, irregularity */] },
    "startSlots": [/* x, z, quarterTurns */],
    "deposits": [/* kind, x, z, radius */],
    "groves": [/* tree or rock patches: x, z, radius, count */],
    "camps": [/* x, z, units, ring? */],
    "landmarks": [/* the Shrine */],
    "cave": null, // today's CaveDefinition
    "forestDensity": "normal", // none | sparse | normal | dense
    "raids": true,
  },
}
```

Decisions:

- **Terrain is a coarse grid of height offsets, not a list of brush strokes.** It has a fixed size (about 9 KB as base64, less if run-length encoded), is cheap to sample, and undo is easy. Sampling is bilinear, with plain arithmetic only, so it is deterministic. Offsets are applied before the start and deposit plateaus, so villages stay flat.
- **The file holds intent, not engine internals.** Heroes, village layout, decoration rules, wave script and border mountains come from the game. The loader turns the file into a normal `MapDefinition` + settlement, so the simulation and renderer barely change.
- **The id is the content hash** (`custom:<hash>`), so two different maps can never share an id.
- **The version is explicit, with migrations**, as saves have. Unknown unit or building ids are rejected, not skipped as camps do today.
- **Water in v1 is lakes only.** A river is a chain of lakes. A painted sea needs AI work (blocker 2); `sea` stays a field of the built-in maps.
- **Cave areas** reuse today's cave as one placeable object (position, radius, 1–3 entrances, optional dragon lair), at most one per map. Painted cave shapes would mean new terrain, rendering and AI code.
- **Size is fixed at 320** in v1.

## 3. Validation

Three layers. Errors block play; warnings are shown and can be ignored.

**Format (always, on any untrusted input).** A hand-written parser in `sim`, like `parseCommand`: known fields only, finite numbers, coordinates in range, caps on every list and count, file at most 256 KiB, name cleaned like nicknames. Without the caps a hostile file could freeze the other player's browser.

**Playable and reachable (errors).** Run on the generated world:

- 2–4 starts, far enough apart that plateaus don't overlap (at least 84 units with today's settlement), and inside the map.
- No water, cave or cliff inside a village area.
- Deposits and camps on walkable, dry ground; a mine fits on every deposit.
- Every start reaches every other start and every deposit on foot, with trees and rocks in place (`findRegions`).
- Each start has wood, stone, iron and gold within the computer player's gathering reach.

**Fairness (warnings).** Per start, compare by **walking** distance: nearest iron and gold, trees and rock within reach, strength of the camps guarding its ore, distance to the middle and to the nearest enemy, width of the narrowest way out. Warn when starts differ by more than about 15%, and show a table. The thresholds are a first guess to tune against the built-in maps, which must pass.

Numbers alone can't prove a map fair. The strongest tool is **symmetry mode** in the editor (2-way or 4-way): every edit is mirrored. With the `flat` base the terrain is then exactly symmetric.

## 4. In-client editor

A menu entry opening its own page (`?editor`), using the game's renderer and camera without running the simulation.

| Tool          | Does                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------- |
| Terrain brush | raise, lower, smooth, flatten; radius and strength                                                      |
| Water         | place, move and resize lakes                                                                            |
| Nature        | paint tree and rock patches; forest density                                                             |
| Resources     | place iron and gold                                                                                     |
| Starts        | place and turn up to 4                                                                                  |
| Camps         | pick a preset (small, medium, large), place, adjust units                                               |
| Landmarks     | Shrine, cave with entrances                                                                             |
| Common        | select, move, delete, undo/redo, symmetry, walkability overlay, validation panel with "jump to problem" |

- Editor state is its own Zustand store, separate from `gameStore`.
- While dragging, only the touched terrain chunks update; trees, water and validation rebuild when the stroke ends. World generation time must be **measured first**: it decides how live the editor can feel.
- The walkability overlay matters, because a slope that is slightly too steep becomes an invisible wall.
- The draft autosaves in the browser.
- **Test play:** save the draft, open a normal skirmish on it (`?custom=<key>`), with a "Back to editor" button. A page load fits the current design, where the match is fixed when the page starts.

## 5. Import and export

- Export: download the JSON. Import: file picker or drag and drop, then parse, validate, and add to "My maps" (IndexedDB).
- Built-in maps can be opened as a template. That needs their wave scripts and `sea` to survive the round trip, and their scattered forests to stay as they are.
- Custom maps appear in the map picker with the generated preview.
- **Saves** of a custom match must embed the map; otherwise deleting or editing it breaks the save. This also covers resume after a page refresh. `SAVE_VERSION` goes up, with a migration.

## 6. Multiplayer

Lockstep stays as it is. Only the map's origin changes.

1. The host picks a custom map. The client sends the whole file to the room in a new message. The server raises its payload limit or the client compresses and chunks; chunking to stay under 32 KiB is preferred.
2. The server parses it (format layer only, no world generation), computes the hash, keeps it in the room's memory and forwards it to everyone who joins.
3. Each client parses, validates and recomputes the hash. A mismatch or an invalid map refuses the start with a message. The guest gets a preview and may keep a copy.
4. The lobby state carries `mapHash`, the start count and the name. Changing the map clears everyone's "ready".
5. On start, every client builds the world itself. The **existing fingerprint** (world + first state) catches any difference before tick 1, and the **existing state hashes** catch later drift.
6. Rejoin and rematch get the map from the room.

Also needed: `NET_PROTOCOL` up; the lobby functions take a map resolver instead of calling `skirmishMapById`; the public game list shows the cleaned name marked as custom; a custom map is added to `npx pnpm@10 determinism`, including the Safari engine, since the height grid is a new terrain path.

## 7. Computer players

They already read deposits, start slots, camps and the cave from the map, so simple open maps should work with no AI change. Risks are chokepoints, long walls of water or cliffs, and unusual distances.

- Validation gets an **AI check**: warn when a start is cut off from the others except through a narrow passage.
- Add an automated test: computer against computer on a few hand-made maps, checking that both expand and attack. `playMatch` in the tournament code is the base for it.
- If they stall, extend the neck/gate logic from sea maps to any chokepoint. That is separate work and **not** in the estimates below.

## 8. Scope options

Effort is in milestones (each verified and committed) and a rough count of new or changed lines with tests. These are judgments from reading the code, not measurements.

| Option                         | Contents                                                                                                                                           | Milestones | Lines (rough)             |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------- |
| **A. Import/export only**      | format, parser, validation, hash, file import/export, "My maps", test play, saves, multiplayer transfer, AI test. Maps are edited by hand as JSON. | 4          | 2,500                     |
| **B. Simple editor**           | A plus the editor of section 4 with symmetry and the fairness table                                                                                | 8          | 6,500                     |
| **C. Plus sharing via server** | B plus publish, browse and download                                                                                                                | 11–12      | 9,000+, and running costs |

C additionally needs a database (PostgreSQL is only planned), accounts or ownership tokens, upload limits, moderation of names and content, backups and privacy wording. Most of that is operations, not game code, and it continues after release. If sharing is wanted on Steam, Steam Workshop would likely replace it.

### Recommendation: B

- A alone is of little use: nobody will write coordinates by hand, and an unseen map can't be balanced.
- A is still the right first half, so B starts with it and there is a usable checkpoint.
- Friends can share a file, and multiplayer sends it automatically, which covers 2–4 players without C.

### Milestones for B

1. Format, parser, hash, height grid in terrain generation, settlement without the fixed road. Determinism run.
2. Validation and fairness report; the built-in maps pass it.
3. Import/export, "My maps", map picker, test play, saves.
4. Multiplayer transfer, lobby and rejoin; AI matches on custom maps.
5. Editor shell: rendering, camera, undo, draft autosave, place starts and resources.
6. Terrain brush, lakes, walkability overlay (measure rebuild time first).
7. Nature, camps, Shrine, cave.
8. Symmetry, validation panel, polish, browser checks on desktop and touch.

## 9. Open questions

1. Is a fixed 320 size enough for v1? (Recommended: yes.)
2. Must the editor work on touch devices? (Recommended: no, desktop only; playing custom maps works everywhere.)
3. Flat base only, or also the noise hills? (Recommended: both, flat by default.)
