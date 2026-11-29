# Phase plan: sound

_Written 2026-11-29. A plan only: no code, no downloads. Approved 2026-11-29 with the decisions at the end._

The game is completely silent today: the client has no audio code ([current-game-audit.md](current-game-audit.md), 1.2). This phase adds sound effects, alerts, acknowledgements, ambience and music. The game should sound like a calm, living Settlers village that turns sharp when a fight starts.

## What exists to build on (checked in the code)

- **No event stream.** `stepGame` returns only `{ state, results, ai }` ([stepGame.ts:36](../packages/sim/src/tick/stepGame.ts#L36)). The client notices one-off moments by comparing states. The research toast, for example, watches the length of the researched list ([ResearchToast.tsx](../apps/client/src/ui/research/ResearchToast.tsx)).
- **The tick runs from the render loop:** `SimulationDriver` calls `advance()` from `useFrame`, several times per frame at dev speeds 4× and 16×. It drops ticks after a long pause ([SimulationDriver.tsx](../apps/client/src/render/simulation/SimulationDriver.tsx)). Rendering draws between the previous and the current tick (`simClock.alpha`), so **what you see lags the simulation by up to one tick (100 ms)**.
- **Where the player looks:** `cameraFocus` is a plain module value with the ground point under the camera, written every frame ([cameraFocus.ts](../apps/client/src/render/camera/cameraFocus.ts)).
- **Settings aren't saved:** `settingsStore` is a plain Zustand store with no persistence ([settingsStore.ts](../apps/client/src/state/settingsStore.ts)). The settings panel is in [Hud.tsx](../apps/client/src/ui/Hud.tsx).
- **Fog-filtered views** (`viewOf`, [vision/view.ts](../packages/sim/src/vision/view.ts)) are what the multiplayer server will send. Sound must obey the same rules: you must not hear a battle you can't see.
- **The client has no `test` script.** `vitest` is already a root dev dependency, so client tests need a script and a config, but no new package.

---

## Key decisions (recommendations)

### D1. Audio library: plain Web Audio, no Howler

| Option                                       | For                                                                                                                                                            | Against                                                                                                                                                                                                           |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Plain Web Audio API** (recommended)        | No dependency. Precise scheduling (needed for D4). Gain buses, stereo panning and filters built in. Everything we need is about 400–600 lines of our own code. | We write the loading, unlock and voice handling ourselves.                                                                                                                                                        |
| Howler.js                                    | Mature; handles unlocking, sprites, HTML5 streaming and old browsers.                                                                                          | **A new dependency** (CLAUDE.md: avoid unless agreed). It doesn't give us the hard parts anyway: priorities, voice limits per category, merging, RTS-style distance. Its spatial plugin is camera-position based. |
| three.js `AudioListener` / `PositionalAudio` | Already installed                                                                                                                                              | Sounds become objects in the scene graph, which ties them to rendering (against the requirements). Distance is measured from the camera's position, not the ground point an RTS player watches.                   |

The "hard parts" in our case are deciding _which_ sounds to play, not playing them. That logic is ours either way, so Howler would add a dependency without removing much work.

### D2. Where sounds come from: a semantic event stream from the simulation

| Option                                                                                     | For                                                                                                                                                                                                                                                                                                              | Against                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. The sim reports events** (`StepResult.events`), fog-filtered per player (recommended) | Exact meaning (who hit whom, with what weapon, where; "a building fell" vs "a building was removed"). Emitted where the rule happens, so it can't drift from gameplay. The server can send exactly the same filtered list next to each view in Phase 10. Also useful for minimap pings, combat text and replays. | Touches about 15 rule sites in the sim. Needs a visibility filter and a leak test like `viewOf` has.                                                                                           |
| B. The client compares consecutive states or views                                         | No sim change; works on views automatically                                                                                                                                                                                                                                                                      | Guesswork: a health drop doesn't say if it was a sword or fire; a missing unit could be dead or out of sight. Every system reinvents its own comparison. It doesn't scale to a second faction. |

**How A works:**

- `SimContext` gets a per-tick event buffer (it is already the one mutable part). `stepGame` clears it at the start and returns it as `StepResult.events`. Events are **output only**: never part of `GameState`, never read by rules, so determinism and state size are untouched.
- An event is plain data with a `kind`, a position and the ids involved, for example `{ kind: 'hit', x, z, targetId, targetOwner, attackerOwner, weapon: 'blade' | 'arrow' | 'bolt' | 'rock' | 'fire' | 'magic' }`. Weapon and material come from game-data (an `attack.sound` field on units, `material` on buildings), never from unit names.
- `eventsFor(world, vision, events)` in `vision/` keeps what the viewer may know: everything about their own and allied things, others' events only on visible cells. A test like the existing view leak test checks a moving battle tick by tick.
- In single player `gameStore.advance()` filters with the local player's vision and hands the result to the audio module. In Phase 10 the server does the same per client and sends `{ view, events }`. The audio module can't tell the difference.

**What isn't an event:** sounds that repeat on a rhythm while someone works (chopping, mining, hammering). Sending 200 serfs' axe strokes over the network would waste bandwidth. Instead the client **derives them once per tick from the state or view** it already has. A unit whose `activity` is `chopping` makes a stroke on ticks where `(tick + unitId) % strokeTicks == 0` (`strokeTicks` per activity in game-data). That is deterministic, ticks with the simulation (not with frames), and works the same on a view in multiplayer.

### D3. Mixing in RTS style: the listener is the ground point the player looks at

- **Distance** is measured on the ground from `cameraFocus` to the event, and the audible radius grows with zoom (zoomed out you hear a wider area, each sound quieter). Gain falls off smoothly (an inverse curve) to silence at the edge. Events outside the radius are **dropped before a voice is created**.
- **Stereo pan** comes from the event's position along the camera's right direction (`StereoPannerNode`, limited to ±0.7 so nothing is hard left or right). No HRTF or 3D panner: it sounds odd from a top-down view and costs more.
- **Exceptions:** UI, alerts, acknowledgements and music are not positional.

### D4. Sync with what you see

Visuals lag the simulation by up to one tick (see above), and the melee animations are timed to land on the tick of the blow. So **world events are scheduled one tick (100 ms) later** with `AudioContext` timing. The sword clang then meets the sword on screen. UI sounds and acknowledgements play at once.

### D5. Acknowledgements: non-verbal first

Voice lines ("Yes, my lord") are the most memorable kind of RTS sound, but good CC0 voices in a medieval tone are rare, and they need a voice per faction and translations. Recommended: **non-verbal acknowledgements** for now (a serf's "hm" or a tool clink, armour rattle and a sword drawn for soldiers, a bow creak for archers, a short horn or a unique sound per hero). Voice lines can be recorded or commissioned later in the same slots.

### D6. File format

The masters (WAV or OGG, as downloaded) stay in the gitignored `assets-incoming/audio/`. What ships goes to `apps/client/public/assets/audio/<category>/`.

- **Recommended: OGG Vorbis** for effects and ambience (small, loops without gaps, what Kenney ships). Chrome, Firefox, Edge and Electron (Steam) decode it. **Safari is the open question**, to be tested in S.0. If it fails there, convert to M4A/AAC with `ffmpeg` (a system tool, not a project dependency; whether it is installed is checked in S.0).
- **Music** streams through an `<audio>` element hooked into the music gain bus (`MediaElementAudioSourceNode`), so a 3-minute track never has to be decoded into memory.
- **Size budget:** effects ≤ 3 MB in total, loaded at match start. Music ≤ 10 MB, streamed and never preloaded. The production build is about 15 MB today.

---

## The audio system

### Buses and volume

```text
master ─┬─ music
        ├─ ambient
        ├─ effects ─┬─ combat
        │           ├─ work
        │           └─ world   (buildings, training, impacts)
        ├─ voice     (acknowledgements)
        ├─ alerts
        └─ ui
```

One `GainNode` per bus, plus a gentle compressor on master so a big battle doesn't clip. The **settings panel** has sliders for Master, Music, Effects (combat, work and world together), Ambient, Voice and Alerts, and UI. There is a mute toggle, and **M** mutes or unmutes. "Mute when the tab is hidden" is on by default. The client already pauses the game in a hidden tab, and the audio context is suspended as well.

### Persistent settings

An `audioSettings` store (separate from the game state, as the architecture rules require). It is saved to `localStorage` under a versioned key (`roe.audio.v1`) with Zustand's built-in `persist` middleware (part of Zustand, no new package). Reads and writes are wrapped so a blocked storage (private mode) falls back to defaults. The other client settings (shadows, edge scroll) can move into the same mechanism later; that's not part of this phase.

### Autoplay and starting up

Browsers keep an `AudioContext` suspended until the user clicks or presses a key on the page.

- The context is created when the module loads (suspended) and resumed on the **first `pointerdown` or `keydown`** anywhere (one listener, removed after it succeeds). A match page loaded from the setup screen starts silent until the first click, which is natural in an RTS.
- While it is still locked, a small muted-speaker icon by the settings says "Click to enable sound".
- Decoding starts right away (decoding works while suspended), so the first click already has the effects ready.
- Errors never break the game: a file that fails to load or decode is logged once in dev builds and that sound stays silent.

### Choosing what to play: priority and anti-spam

Every sound definition in data has a `category`, `priority` (0–100), `cooldownMs`, `maxInstances` and a merge rule. Each tick's candidates go through these steps, in order:

1. **Audibility:** outside the hearing radius → dropped. Gain below about −40 dB → dropped.
2. **Merge:** identical sounds in the same tick and the same 6 × 6-unit area become one play, a little louder (+2 dB per doubling, up to a cap). Ten arrows landing together are one volley sound, not ten.
3. **Cooldown:** the same sound id at the same place within its cooldown is skipped (for example an arrow impact 60 ms; "under attack" 20 s per area).
4. **Category limits:** at most N voices per category at once (starting values: combat 10, work 6, world 6, voice 1, alerts 2, UI 4, ambient 3 loops, music 1). The global cap is 32 voices.
5. **Priority and stealing:** when a limit is full, a new sound replaces the playing voice with the lowest priority × current gain if it ranks above it; otherwise it is dropped. Alerts and UI never lose to effects.
6. **Battle bed:** when the effects for one area exceed what the limits let through, a looped "battle din" ambience fades in, scaled by how many combat events per second are within hearing range. Large fights then sound large while single hits stay countable.

**Fast-forward:** at dev speeds above 1×, or when one frame runs more than 2 ticks, only the newest tick's events are considered, and at 16× only alerts and UI play. Events older than 150 ms of real time are dropped, so nothing plays late after a stall.

This logic is plain functions (candidates in → voices out) in `apps/client/src/audio/mix/`, with no Web Audio inside, so it can be **unit-tested without a browser**.

### Variations

Repeated sounds (chops, hits, footsteps of a big group, clicks) have **3–6 variant files**. A random variant is picked but never the same twice in a row, with a small random pitch shift (±4%) and gain shift (±1.5 dB). This randomness is cosmetic and lives only in the client, so it may use `Math.random` (the rule against `Math.random` applies to `shared` and `sim`).

### The manifest: one place for files, sources and licenses

`packages/game-data/src/audio/` holds two tables, next to the other asset configs (`MEDIEVAL_PACK`, `CHARACTER_PACK`):

```ts
// What files exist and where they came from (one entry per file)
SOUND_FILES = {
  'combat/sword_hit_1.ogg': {
    source: 'Kenney – Impact Sounds',
    url: 'https://kenney.nl/assets/impact-sounds',
    author: 'Kenney',
    license: 'CC0-1.0',
    original: 'impactMetal_heavy_000.ogg', // name in the download
    edits: 'trimmed, -3 dB',
  },
  ...
} as const satisfies Record<string, SoundFile>;

// What the game plays (one entry per sound id)
SOUNDS = {
  swordHit: {
    category: 'combat', files: ['combat/sword_hit_1.ogg', ...],
    volume: 0.8, priority: 50, cooldownMs: 40, maxInstances: 6, positional: true,
  },
  ...
} as const satisfies Record<string, SoundDefinition>;
```

The mapping from sim events to sounds (event kind + weapon or material → sound id) is a third small table. A second faction or a new unit then adds data, not code.

**A manifest check** runs in `check`: every file in `public/assets/audio/` is listed, every listed file exists, every `license` is in an allow list (`CC0-1.0` for everything; `CC-BY-3.0` and `CC-BY-4.0` for music only, and those entries must carry an author and a credit line), and every sound points to existing files. The credits screen lists every CC-BY file from it (author, title, license, link), as CC-BY requires.

### Where the code goes

| Package     | What                                                                                                                                                                                                                                |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `game-data` | `audio/`: `SOUND_FILES`, `SOUNDS`, event-to-sound table, `strokeTicks` per work activity; `attack.sound` and building `material` fields                                                                                             |
| `sim`       | `SimEvent` types, the per-tick buffer in `SimContext`, emission at rule sites, `StepResult.events`, `eventsFor` in `vision/` with a leak test. **No sound ids, no audio**                                                           |
| `client`    | `audio/engine.ts` (context, unlock, buses, loading, voices), `audio/mix/` (pure selection logic, tested), `audio/events.ts` (event → sound, derived work strokes), `state/audioSettings.ts`, the settings sliders, `audio/music.ts` |
| `server`    | Nothing in this phase. In Phase 10 it sends `eventsFor(...)` with each view                                                                                                                                                         |

---

## Sound categories and their triggers

| Category             | Sounds                                                                                                                                                                                                                                    | Trigger                                                                                                                                                                                                                                         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UI**               | Click, hover (very quiet, rate-limited), open and close panel, place building, invalid action, not enough resources, queue unit, cancel                                                                                                   | UI handlers and local command results (`dispatch` returns the check)                                                                                                                                                                            |
| **Combat**           | Sword on armour or flesh, spear thrust, bow release, arrow impact (flesh, wood, stone), crossbow bolt, catapult release and rock impact, fire burst and burning, magic orb, slow, unit deaths (human, skeleton bones), hero ability casts | Sim events: `strike`, `shot`, `impact`, `death`, `cast`                                                                                                                                                                                         |
| **World**            | Construction started (thud), construction complete (chime), building collapse, wall segment falls, gate opens and closes, tower upgrade complete, unit trained, research complete, hero level up, hero falls, hero revived                | Sim events: `siteStarted`, `built`, `destroyed`, `upgraded`, `trained`, `researched`, `levelUp`, `heroFell`, `heroRevived`. Gates opening is client-side cosmetics already (door swing): that one is driven by the door state, sampled per tick |
| **Work**             | Axe chop, tree falls, pickaxe on stone, hammering on a site, sickle, mill grinding (loop while working), saw at the lumbermill, baking (oven fire)                                                                                        | Derived once per tick from activities (D2); tree falling and node exhausted are sim events                                                                                                                                                      |
| **Acknowledgements** | On selection and on an accepted order, by unit class (serf, soldier, archer, siege, each hero)                                                                                                                                            | Local input after `dispatch` validates (instant feedback, also in multiplayer); one at a time, 300 ms cooldown                                                                                                                                  |
| **Alerts**           | "Your settlement is under attack" (buildings), "Your soldiers are under attack" (units away from the camera), hero fell, wave incoming horn, housing full, victory and defeat stingers                                                    | Sim events filtered to own things, plus mission announcements; per-area and global cooldowns; suppressed when the attack is on screen                                                                                                           |
| **Ambient**          | Meadow (wind, birds), forest (leaves, distant birds) near trees, water near lakes, village murmur near own buildings, battle din (see above), night later                                                                                 | Continuous loops; their mix is updated 4 times a second from what is around `cameraFocus` (a low-rate timer, not the render loop)                                                                                                               |
| **Music**            | 3–5 calm building tracks, 1–2 tension tracks, victory and defeat stingers                                                                                                                                                                 | A playlist with crossfades; the tension track fades in when own forces fight for more than a few seconds and fades out 20 s after the last fight                                                                                                |

**Alert rules** (where players notice spam first): an attack alert needs an enemy hit on an own building or unit **outside the screen**. Each 40 × 40 area has its own 20 s cooldown, and there is a global gap of at least 6 s between alerts. A minimap ping (a later feature) can use the same event.

---

## Milestones

Each one can be tested on its own and ends with a browser check. **I can't hear the result.** My checks use an `AnalyserNode` on master (it shows signal when something should play) and engine counters (voices started and dropped per category). Whether it _sounds_ right is your review.

| Step    | Content                                                                                                                                                                                                                                                                                                                                      | Test                                                                                                                                                                                                             |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **S.0** | You download the P1 assets (checklist below) into `assets-incoming/audio/`. I list what arrived, check every license page, pick the files, check Safari decoding of OGG and whether `ffmpeg` is installed, and fix format and loudness targets. No code                                                                                      | A short report: chosen files, licenses, format decision                                                                                                                                                          |
| **S.1** | **Audio core and UI sounds:** engine (context, unlock on first input, buses, loading, one-shots, variations), the selection logic with limits and cooldowns, the `audioSettings` store with persistence, volume sliders, mute and **M**, the manifest with its check, UI sounds (click, place, invalid, not enough resources, train, cancel) | Unit tests for selection, variation and cooldown logic, and the manifest check. Browser: the context unlocks on the first click, settings survive a reload, the analyser shows signal on a click. **You listen** |
| **S.2** | **Sim event stream (no sound yet):** `SimEvent` types, buffer in `SimContext`, emission at the rule sites, `StepResult.events`, `eventsFor` with a fog leak test and a determinism test; a dev-only event log in the AI inspector                                                                                                            | Sim tests: events match what happened (one `death` per death, and so on), identical across runs, no hidden event reaches another player                                                                          |
| **S.3** | **World and combat sounds:** distance and pan from `cameraFocus`, the one-tick delay, merging, battle din; combat, building and training sounds; research and level-up chimes                                                                                                                                                                | Unit tests for falloff, pan and merging. Browser: a dev-spawned 50 v 50 fight stays under the voice limits (counters), nothing plays off-screen beyond the radius, the frame time is unchanged. **You listen**   |
| **S.4** | **Work sounds:** strokes derived per tick (chop, pick, hammer, sickle), loops for mill and saw, tree falling                                                                                                                                                                                                                                 | 300 serfs working (dev): the work category stays capped, other sounds still get through. **You listen** for whether a busy village sounds alive or annoying                                                      |
| **S.5** | **Acknowledgements and alerts:** non-verbal acknowledgements per unit class; under-attack, hero-fell, wave horn, housing full; victory and defeat stingers                                                                                                                                                                                   | Unit tests for alert cooldowns and suppression on screen. Browser: an attack outside the view alerts once per area, not every hit                                                                                |
| **S.6** | **Ambience and music:** the beds and their mix by location, the playlist with crossfades, the tension switch, pausing in a hidden tab                                                                                                                                                                                                        | Browser: the music streams (no preloading in the network log), the tension track follows a dev fight. **You listen**                                                                                             |
| **S.7** | **Mix pass and docs:** loudness levels between categories, priority tuning after your listening notes, performance measured (audio CPU in a 120 v 120 battle), architecture and status docs                                                                                                                                                  | Measurements before and after; `check` and `build`                                                                                                                                                               |

S.1 and S.2 don't depend on each other and could be done in either order. S.3–S.6 each need S.1 and S.2.

---

## Prioritized asset checklist

**Licensing rules for every download:** take only files whose page says **CC0** (Creative Commons Zero / public domain). On freesound every sound has **its own license**. Use the license filter "Creative Commons 0" and check each sound's page; CC-BY and especially CC-BY-NC must not slip in. Put each download in its own folder in `assets-incoming/audio/<source>/`, and keep the page URL (a text file next to it is enough); the URL goes into the manifest.

**Sources:**

- **Kenney** (kenney.nl, all CC0): _Interface Sounds_, _UI Audio_, _RPG Audio_, _Impact Sounds_, _Music Jingles_. I know these packs exist and are CC0; their exact contents have to be checked after download.
- **OpenGameArt** (opengameart.org) with the license filter **CC0**: collections such as "100 CC0 SFX" and "75 CC0 breaking / falling / hit sfx" (by rubberduck), plus searches below. Music: search the CC0 filter for "medieval", "fantasy", "village", "ambient".
- **freesound.org**, filter "Creative Commons 0" (needs a free account to download), for specific sounds the packs lack.

**Variants:** "×4" means four different takes of the same action.

### P1: needed for S.1–S.3 (a game that answers you and fights audibly)

| Sound id              | What                                                 | Variants | Where to look                                                        |
| --------------------- | ---------------------------------------------------- | -------- | -------------------------------------------------------------------- |
| `uiClick`             | Button click (soft, wooden or paper, not digital)    | ×3       | Kenney Interface Sounds / UI Audio                                   |
| `uiOpen`, `uiClose`   | Panel open and close                                 | ×1 each  | Kenney Interface Sounds                                              |
| `uiError`             | Invalid action, not enough resources                 | ×2       | Kenney Interface Sounds                                              |
| `placeBuilding`       | Placing a site: a wooden thud or a stake hammered in | ×3       | Kenney RPG Audio / Impact Sounds                                     |
| `queueUnit`, `cancel` | Train and cancel                                     | ×1 each  | Kenney Interface Sounds                                              |
| `swordHit`            | Sword on metal or shield                             | ×5       | Kenney Impact Sounds (metal), freesound "sword clash"                |
| `bladeFlesh`          | Sword or spear on an unarmoured body                 | ×4       | freesound "sword hit flesh", OGA CC0 hit packs                       |
| `bowRelease`          | Bow twang                                            | ×4       | freesound "bow release" / "arrow shot"                               |
| `arrowImpact`         | Arrow into body, wood, stone                         | ×3 each  | freesound "arrow impact", Kenney Impact Sounds (wood)                |
| `deathHuman`          | A short grunt or fall (no gore)                      | ×4       | freesound "male grunt death", OGA CC0 voice packs                    |
| `deathSkeleton`       | Bones clattering apart                               | ×3       | freesound "bones rattle" / "skeleton collapse"                       |
| `buildingComplete`    | A short positive chime or village bell               | ×1       | Kenney Music Jingles                                                 |
| `buildingCollapse`    | Timber and stone collapsing                          | ×2       | OGA "75 CC0 breaking / falling / hit", freesound "building collapse" |
| `unitTrained`         | Short horn or drum                                   | ×1       | Kenney Music Jingles, freesound "medieval horn short"                |
| `researchComplete`    | Page turn plus chime                                 | ×1       | Kenney RPG Audio (book) + Music Jingles                              |

### P2: needed for S.4–S.5 (a living village and good alerts)

| Sound id                        | What                                                         | Variants | Where to look                                                  |
| ------------------------------- | ------------------------------------------------------------ | -------- | -------------------------------------------------------------- |
| `axeChop`                       | Axe into wood                                                | ×5       | Kenney RPG Audio (chop), freesound "axe chop wood"             |
| `treeFall`                      | A tree creaks and falls                                      | ×2       | freesound "tree falling"                                       |
| `pickStone`                     | Pickaxe on rock                                              | ×5       | freesound "pickaxe stone"                                      |
| `hammerBuild`                   | Hammer on wood                                               | ×5       | Kenney Impact Sounds (wood), freesound "hammer nail wood"      |
| `sickle`                        | Cutting grain                                                | ×3       | freesound "scythe swish" / "cutting grass"                     |
| `millLoop`, `sawLoop`           | Mill grinding, saw (loops, 3–6 s, seamless)                  | ×1 each  | freesound "windmill creak loop", "hand saw loop"               |
| `ackSerf`                       | A short "hm" or tool clink                                   | ×4       | freesound CC0 "male hmm" / OGA CC0 voice grunts                |
| `ackSoldier`                    | Armour rattle, sword drawn                                   | ×4       | Kenney RPG Audio (metal, draw knife), freesound "armor rattle" |
| `ackArcher`                     | Bow creak, quiver rustle                                     | ×3       | freesound "bow draw creak"                                     |
| `ackSiege`                      | Wooden wheels creak                                          | ×2       | freesound "wooden cart creak"                                  |
| `ackHero` (each hero)           | A distinct short sound per hero (horn, magical shimmer, ...) | ×2 each  | Kenney Music Jingles, freesound "magic shimmer"                |
| `alertUnderAttack`              | A war horn or alarm bell (must cut through)                  | ×1       | freesound "war horn", "alarm bell medieval"                    |
| `alertHeroFell`                 | A low, sad horn or bell                                      | ×1       | freesound "funeral bell", Kenney Music Jingles                 |
| `waveHorn`                      | A deep, distant horn                                         | ×1       | freesound "distant war horn"                                   |
| `victory`, `defeat`             | Stingers (3–6 s)                                             | ×1 each  | Kenney Music Jingles                                           |
| `catapultRelease`, `rockImpact` | Wooden thump and a heavy impact                              | ×2 each  | freesound "catapult", OGA CC0 hit packs                        |
| `fireBurst`, `burningLoop`      | Whoosh and a short crackle loop                              | ×2 / ×1  | freesound "fire whoosh", "fire crackle loop"                   |
| `magicOrb`, `slow`              | Magic tower shot, slow effect                                | ×2 each  | freesound "magic spell" (check each is CC0)                    |
| `crossbowShot`                  | Crossbow thunk                                               | ×3       | freesound "crossbow shot"                                      |
| `abilityCast` (per ability)     | Rally horn, shockwave thump, fireball whoosh, frost, heal    | ×1 each  | freesound / OGA, matched to each of the 9 abilities            |

### P3: needed for S.6 (atmosphere)

| Sound id       | What                                                            | Where to look                                                                    |
| -------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `ambMeadow`    | Wind and birds, 60–120 s loop                                   | freesound "meadow ambience birds" (CC0)                                          |
| `ambForest`    | Leaves, distant birds                                           | freesound "forest ambience"                                                      |
| `ambWater`     | Calm lake shore                                                 | freesound "lake shore ambience"                                                  |
| `ambVillage`   | Distant village murmur, a dog, a bell                           | freesound "medieval village ambience"                                            |
| `battleDin`    | Distant battle crowd loop                                       | freesound "battle ambience loop"                                                 |
| Music: calm    | 3–5 medieval or fantasy tracks (lute, flute, strings), loopable | OpenGameArt, CC0 first, **CC-BY allowed for music** (credited from the manifest) |
| Music: tension | 1–2 tracks with drums                                           | OpenGameArt CC0                                                                  |

---

## Risks

| Risk                                                         | Mitigation                                                                                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Annoying repetition in a busy village                        | Variants, pitch shifts, the work category cap, quiet work sounds by default; your listening review in S.4     |
| Hearing through the fog (a cheat in multiplayer)             | `eventsFor` and its leak test; derived work strokes only from units in the view                               |
| Events missing in some rule path (silent kills, for example) | Sim tests compare events with state changes (every death has a `death` event, every finished site a `built`)  |
| Mixed sources sound inconsistent                             | Loudness targets set in S.0; a mix pass in S.7; prefer few sources                                            |
| CC0 music too thin                                           | CC-BY is allowed for music (decided), credited from the manifest                                              |
| Safari can't decode OGG                                      | Tested in S.0; convert to M4A if needed                                                                       |
| I can't judge sound quality                                  | Counters and analyser for "it plays and respects the limits"; quality is your review at S.1, S.3, S.4 and S.6 |

## Decisions (2026-11-29)

1. **Web Audio without a library** (no Howler).
2. **Sim events:** `StepResult.events` with a fog filter (`eventsFor`) and a leak test.
3. **Non-verbal acknowledgements** now; voice lines later in the same slots.
4. **OGG**, with a Safari decoding check in S.0 (M4A only if Safari fails).
5. **Client tests:** `apps/client` gets a `test` script and a vitest config (vitest is already a root dev dependency), so the mixing logic and the manifest check run in `check`.
6. **Music may be CC-BY** (3.0 or 4.0) besides CC0, credited in the manifest and on a credits screen. **Voice lines too** (decided 2026-11-29). Everything else stays CC0 (but see 7).
7. **Sonniss GDC bundle license** is allowed besides these (decided 2026-11-29): only the excerpts the game plays are committed, the bundle stays outside the repository, and `public/assets/audio/licenses/sonniss-gdc.txt` carries the note.

**Progress:** S.0 closed 2026-11-29 (the owner's Safari test passed: OGG decodes, files ship unchanged). S.1 reviewed 2026-11-29 (no notes). S.2 reviewed 2026-11-29. S.3 reviewed 2026-11-29. S.4 reviewed 2026-11-29. S.5 built, in review.

## As built

### S.1: audio core and interface sounds

As planned, with these details:

- Only one-shot, non-positional sounds so far. Distance, pan, merging and the one-tick delay come with S.3.
- Command sounds come from one place, `gameStore.dispatch` (`audio/commandCues.ts`), which only the local player's commands go through. Clicks, hover and folding panels come from window listeners (`audio/uiSounds.ts`); a control whose handler asks for its own sound gets no click on top.
- `uiNoResources` is a sound of its own, apart from `uiError`.
- Each manifest file has a `gainDb`; the manifest test lives in `apps/client/test/`.
- The credits screen waits for the first CC-BY file (S.6).

### S.2: the event stream

Two changes from D2, both so that no event can be forgotten:

- **No buffer in `SimContext`, no emission at each rule site.** `events/collect.ts` builds the list at the end of the tick. Hits come from a log in `Hits`, whose `add` now **requires** the damage source (a new source of damage doesn't compile without one). Everything else is told from what the tick changed (deaths, buildings, graves, levels, nodes, mission, outcome) or from lists the tick already had (shots, casts, trained, researched). This also catches what no rule "does" directly, such as the worker lost in a falling building.
- **Data:** attacks have a `weapon` (not a sound id: the simulation knows no sounds), units and buildings a `material`. A projectile carries its `ammo`.

`eventsFor(state, vision, events)` filters for one player. A hit is judged by its **target** only, so one's own splash shot can't tell what it struck in the fog. `trained`, `researched` and `decided` go to their owner only, `wave` to everyone.

Tests (`events/events.test.ts`): every loss of health and building damage has a hit, one death event per death, equal events and state on two runs, and a separate check of every filtered event against the views on every tick of a battle. Each of three deliberately introduced leaks made a test fail. In a 60 v 60 fight the tick took about 0.22 ms with and without collection (no measurable difference).

### S.3: combat and world sounds

As planned (D3, D4, steps 1–5 of choosing, fast-forward), with these points:

- **No battle din** (step 6): there is no recording for it yet. It moves to S.6.
- **No gate sounds:** the doors' movement exists only in the renderer.
- Hearing radius `20 + 0.9 × camera distance`, full strength in its inner quarter, then a squared fall to silence; from camera distance 35 outward each sound also softens (not below 0.55). Pan up to ±0.7.
- News of one's own (finished, upgraded, trained, researched, hero level, fall, return) isn't positional. One's own new site is left to the placing click.
- Which event sounds how is data (game-data `audio/events.ts`); the choice is pure code (`audio/eventCues.ts`, `mix/spatial.ts`, `mix/plan.ts`, `mix/pace.ts`), tested.
- All ticks of one frame are judged together (a microtask): more than two, or a dev speed above 1×, keeps only the newest; 16× plays no world sounds.
- Sounds in the world vary in pitch and loudness even with a single recording.

Browser check (headless Chrome): a fight 150 units away delivered 25 events and played nothing; in a 25 + 25 a side fight combat never passed 10 voices (507 wanted, 302 started, 204 refused by limits, 92 voices replaced) with no clipping (peak 0.44); the sound's "right" is the screen's right; 16× played nothing; frames averaged 16.8 ms with sound on and muted (the 60 fps cap). Not judged by ear.

### S.4: work sounds

One change from D2: strokes don't follow an arbitrary rhythm `(tick + unitId) % strokeTicks` but **the animation**. Villager work clips loop on the render clock from an offset per unit, which at normal speed stays exactly in step with the ticks, and one tick is 3 clip frames. So each tick, `audio/workStrokes.ts` reports the strikes whose frame falls inside it (whole-number arithmetic: none twice, none skipped), with the delay into the tick. Loop lengths and strike frames are data (game-data `audio/work.ts`), measured from the tool's path in each clip: hammering 7 and 47 of 80, chopping 12 of 40, picking 8 and 64 of 112, reaping 4, 24, 43 and 61 of 76; sowing has none. The renderer and the sound share `render/units/unitWork.ts` (what work a unit does, whether it is inside, its animation offset). Strokes are still derived once per tick, never from frames, and only from units the player may know of; the event bus now reports every tick with its state. **Mill and saw loops are skipped** until `ffmpeg` is installed.

Browser check (headless Chrome): the animation clock was 0.0000 s from the tick clock in all samples; serfs and farmers produced picking, reaping, chopping and falling trees; own builders hammered 318 unit-ticks (about 24 strikes expected) and 27 hammer strikes played, villagers hammering elsewhere included; with 305 serfs (about 20–30 chopping at any moment, the rest walking) work never passed 6 voices, and in a fight among them combat reached its 10 and played normally; frames averaged 16.8 ms with sound on and muted (the 60 fps cap).

### S.5: unit answers and alerts

As planned (D5, the alert rules), with these points:

- A sound can be a **pattern**: several strikes of one file at set times and pitches (`SoundDefinition.pattern`), one voice. That makes the stand-ins: no Freesound files were present.
- Two attack alerts instead of one: settlement (buildings and villagers, three strikes) and army (two). The settlement comes first.
- An area watched under attack is noted too, so looking away doesn't ring at once. Attack and housing alerts wait 6 s after any alert; waves, a fallen hero and the outcome are always said.
- **Pacing fix:** fast-forward and catching up thin only the world's sounds; alerts look at every tick (S.3's rule would have lost a wave or the outcome at 4× and 16×).
- Answers come from the player's own input once an order is accepted (`audio/answers.ts`), and from the selection gaining a unit. The fallen hero's sound moved from the world to the alerts.
- Which kind answers is data (game-data `audio/acknowledgements.ts`); the rules are pure and tested (`audio/acknowledge.ts`, `audio/alerts.ts`).

Browser check (headless Chrome): selecting serfs and heroes and real orders (right click, X) were answered; right clicks on a house sent no order and no answer; a fight on screen raised no alert, the same fight out of view 2 army alerts in 14 s; filling the housing, a lost village (defeat, with the fight watched, no attack alert) and a wave at 16× each played their alert; no console errors. 128 sound files, 2.34 of the 3 MB.

## Changes after the playtest (2026-11-29)

**The rule from now on: one good, natural sound per action rather than many random ones. When no good file exists, say so and name what to download; no stand-in that sounds wrong.** This replaces the requirement for several variations of frequent actions: every sound is now one file (a test enforces it), varied only slightly in pitch and loudness in the world.

- **Units:** one select sound and one order sound for all (`unitSelect`, `unitOrder`); the per-kind answers are gone.
- **Combat:** one sound per weapon, whatever it strikes. The ping-pong came from the metal impacts: the arrow-on-armor files had about 40% of their energy in one tone at 2.4–3 kHz, and three of the four sword-on-armor files over 80% above 4 kHz. The new hit files are low and don't ring (energy-weighted brightness about 100–400 Hz). New `gapMs`: a least time between two plays of a sound anywhere; at most 2 of each hit; the combat limit went from 10 to 5.
- **Work:** one chop (an axe chop), one pick (a low mining impact), one hammer on wood.
- **Silent instead of wrong:** reaping (was weapon swishes), the catapult's release and the crossbow (were wooden knocks; the crossbow now uses the bow).
- 42 files, 1.04 MiB (were 128, 2.34 MiB).

Browser check (headless Chrome): selecting serfs and both heroes and ordering them played `unitSelect` and `unitOrder`; the 25 + 25 a side fight started 120 sounds in 15 s (8 a second, about 20 before), combat never above 5 at once; village work played the chop, the pick and the hammer; no console errors.

**Picked by ear (2026-11-29)** from a listening page with four alternatives per slot: sword and axe hit `knifeSlice`, spear hit `handleSmallLeather` (Kenney RPG Audio), arrow shot `swish_2` (Battle Sound Effects; it replaces the bow recording), arrow impact unchanged. **Sound work is paused after the playtest notes until the owner has real sword, bow and death recordings.**
Then, from the same playtest: queueing and cancelling at a building now play the quiet select blip instead of arcade-like confirm sounds (four medieval alternatives for queue and three for cancel are on the listening page), and selecting a building plays the select sound too, except one selected ahead of time (the gate a wall segment turns into, which has the placing sound). 40 files.

**Catapult, picked by ear (2026-11-29):** the shot is `swish_3` (Battle Sound Effects; before, silent), the rock landing `bfh1_hit_02` (75 breaking / falling / hit; before, a punch thud; the Sapper Charge uses it too). The move-order sound then became a footstep (`footstep00`, Kenney RPG Audio, all unit orders); the queue and cancel blips stay. 41 files. Open: deaths aren't heard in play. **Sound work is paused**; S.6 (ambience and music) and S.7 (mix) haven't started.

**Sonniss picks, by ear (2026-11-29).** The GDC 2026 bundle gave a sword hit, a spear hit, an arrow hit (from a cartoon library), a human death cry (one voice, a woman’s), a blade slide for hero abilities, church bells for the settlement alarm (they replace the three-strike pattern) and a forest ambience; the catapult’s rock landing changed to `bfh1_rock_breaking_02`. The bundle has no bow release, bones, pickaxe, tree fall, battle ambience or fanfare. A grunt was picked too, but nothing plays one. 42 files, 2.6 of the 3 MB. Cutting was done with a script and `afconvert`; these are the first edited files (each `edits` field says how).

**The first ambience bed** starts S.6: `startLoop` (engine) plays a sound with a `loop` region until stopped, starting once its file has loaded, outside the voice limits. The 28 s forest loop is crossfaded (2 s, equal power) and stored with 1 s of itself wrapped around each side, with the loop points inside the file: the period stays exact whatever padding the AAC decoder leaves at the edges.

### S.6, music part

Built as planned for playback (streamed through `<audio>` into the music bus, pausing in a hidden tab), with these points:

- Three calm tracks by RandomMind from OpenGameArt, **CC0** (confirmed by the owner, 2026-11-29), so no track needs CC-BY credit yet; the credits screen exists anyway and will show a CC-BY track’s credit line. The MP3s were 17.6 MB, over the 10 MB budget: converted to 128 kbit/s AAC with `afconvert`, 8.2 MB.
- Instead of crossfading from track to track: fade out, 5–12 s of silence, fade in (the owner’s wish). Shuffle: each track once per round, never twice in a row.
- No tension track yet. The hook (fight meter and crossfade) is built and tested but off while `MUSIC.battle` is empty. A battle track needs a manifest entry (under `music/`) and its path in `MUSIC.battle`.
- No victory or defeat stingers (the S.5 stand-ins remain). Ambience by location is left out (the owner’s wish); the one forest loop stays.

Browser check (headless Chrome, autoplay not forced): no track was requested before the first click; then one streamed at a time. Four jumps to a track’s end each faded to silence, waited about 8–11 s (set to 5–12) and started another track, none twice in a row. With the other sliders at 0, the output peak was 0.03 with Music at 50, 0.15 at 100 and 0 at 0 (different moments of a track). A hidden tab held the position and playing resumed there. A 20 + 20 fight left the calm track playing and loaded nothing for battle. With the real decks and a calm track standing in for a battle track, the crossfade reached half and half midway, paused the calm track and returned to it. No console errors. Not judged by ear; Safari not tested.

**Battle track and ambience by place (2026-11-29).** The battle hook is on with RandomMind’s “Battle” (CC0, confirmed by the owner), cut at 71 s to drop 8 s of silence so that it loops. Burn damage no longer counts toward a big fight (it ticks for each burning unit). The 40-hit threshold stays: swordsman fights at six spots peaked at 22 hits in 6 s (3 against 3), 33–35 (5 against 5) and 63 or more (8 against 8). A first measurement at a single spot gave about half and would have led to a wrong threshold.

The ambience beds of the plan are now three layers by place (meadow bed, forest, lake water; the village layer waits for a recording). Meadow and water are new Sonniss excerpts (Just Sound Effects, “Highlands of Norway”), looped like the forest. The village candidate (distant church bells) was rejected: bells sound through most of it, and bells are the attack alarm. Ambience loops now have their own 2 MB budget (1.4 MB used), apart from the 3 MB for effects (1.9 MB); music is at 8.9 of 10 MB.

Browser check (headless Chrome, autoplay not forced), moving the real camera: village, bed only; the densest wood, forest at full; a lake shore, water full and forest half; mid-lake, water only; zoomed out at the shore, water 0.55; back at the village, bed only, with the gains gliding there. Felling the middle of the wood cut its tree weight from 71 to 30. Both new loops showed no step or level jump at the seam. A 5 against 5 with both heroes by (35 hits in 6 s) kept the calm music; a 16 against 16 started the battle track after 7 s (half and half about 1 s into the crossfade), and the calm track returned 20.5 s after the last hit where it had paused (the enemies were removed by the script to end the fight). No console errors. Not judged by ear; Safari not tested.

**More sensitive battle music, and fight markers (2026-11-29, the owner’s playtest).** The 40-hit rule was too slow. Now 3 hits within 4 s at two or more moments start it, and 12 s without a hit end it (crossfades 1.5 s in, 4 s out). The same rule marks fights on the map and the minimap.

Browser check (headless Chrome, autoplay not forced), timed from the first hit: 1 against 1, marker and crossfade at 1.46 s, battle track at full at 2.9 s; two 6 against 6 fights at once, marker at 0.63 s, crossfade at 0.84 s, full at 2.25 s. The calm track started back 12.2 s after the last hit. The two fights had one marker each, in view and off screen; a click on the far one on the minimap moved the camera onto it. Screenshots checked at the default view, north-facing, zoomed out with a low tilt and close up. Frames stayed at the 60 fps cap with a 12 against 12 fight marked. No console errors. Not judged by ear.

**Minimap-only markers and order voices (2026-11-29, the owner’s playtest).** The 3D fight markers are gone; the minimap’s stay. The order footstep is gone too: move and attack orders play a random voice line (no immediate repeat, one every 3 s at most, no jitter). Our sources hold one fitting line, “It Shall Be Done” (Sonniss, Cartoon Bloopers); the other voices are police radio, a shooter announcer, anime yells and creatures. The owner chose to ship that one for now. The voice category now allows two at once, so a selection click isn’t refused while a line plays.

Browser check (headless Chrome, real mouse and keys): 11 of 11 spaced move orders spoke once each, with two temporary stand-in lines added in the page only (no immediate repeat); 8 quick right clicks (4 accepted orders) spoke once; attack-move with F spoke; stop and a gather order were silent; an empty list was silent; the footstep file was never requested. With two fights on, the 3D view showed no markers, the minimap showed both, a click jumped to the far one, and battle music played. No console errors. Not judged by ear.

**Unit voices (2026-11-29, picked by the owner).** 35 phrases of kurt’s “voice test” (CC BY 3.0) replace the single cartoon line: 10 order answers, 12 selection lines and 13 work-finished lines that nothing plays yet. The phrases were cut at silences, levelled to about −20 dB RMS and encoded as AAC. Selecting units now speaks instead of clicking; buildings keep the click. Effects are at 2.6 of 3 MB.

Events that could play `workDone`: `built` (a building, wall segment or gate finished; walls would need leaving out), `upgraded` (a tower) and `researched`; all three already play a jingle, which the voice would join or replace. `trained` is a new unit rather than finished work. Gathering has no “done”: `nodeDepleted` says no owner, and serfs go on to the next tree or rock. Finished repairs and a serf running out of work have no event; they would need new ones from the simulation.

Browser check (headless Chrome, real mouse): a box over 19 units said one greeting; three quick reselections in about 3 s said one; selecting and ordering at once played both, the order replacing the greeting; reselecting right after an order stayed quiet; a building click played the blip. In 16 spaced selections and 16 orders every one spoke, from its own list, never the same line twice in a row. All 78 effect files loaded, no removed file was requested, and the credits showed the voice entry. No console errors. Not judged by ear.
