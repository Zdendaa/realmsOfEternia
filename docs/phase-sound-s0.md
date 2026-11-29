# Sound S.0: asset inventory

_2026-11-29. Follows [phase-sound-plan.md](phase-sound-plan.md). No game code changed, and nothing was copied into the app._

## What arrived

Five Kenney packs, unpacked into one folder each under `assets-incoming/audio/kenney/` (gitignored). Each folder has the pack's `License.txt` and a `SOURCE.txt` with `https://kenney.nl/assets/<folder name>`. The ZIPs are kept.

| Pack             | OGG files | What is in it                                                                               |
| ---------------- | --------- | ------------------------------------------------------------------------------------------- |
| impact-sounds    | 130       | Impacts in sets of 5: wood, plank, metal, plate, punch, soft, mining, bell, footsteps       |
| interface-sounds | 100       | UI: click, open, close, error, confirmation, back, select, toggle and more                  |
| ui-audio         | 52        | Clicks, rollovers, switches, 1 preview                                                      |
| rpg-audio        | 52        | 1 chop, creaks, knife draws and slices, books, cloth, leather, doors, coins, 1 preview      |
| music-jingles    | 86        | 85 jingles of 0.3–1.8 s (8-bit, hit, pizzicato, sax, steel), 1 preview. **No music tracks** |

**License:** all five `License.txt` files say CC0 1.0. I relied on those files and didn't check the web pages.

## Checks

- **Decoding:** all 420 files decode with Web Audio in headless Chrome.
- **Safari:** open when this was written (result below). This Mac has Safari 26.6.2. macOS's `afinfo` reads the Vorbis data, and [caniuse](https://caniuse.com/vorbis) lists full Vorbis support from Safari 18.4, but I found nothing that confirms Web Audio decoding, and I didn't run Safari. **Your step:** open `assets-incoming/audio/audition.html` in Safari. The box at the top should say "decodeAudioData OGG: OK".
- **Safari result (2026-11-29, run by the owner):** passed.
- **Tools:** `ffmpeg` isn't installed. Installing it (approved) failed: Homebrew stops until the Xcode license is accepted.
- **I haven't heard any of these sounds.** The matches below come from file names, lengths and measured levels.

## Format and loudness

- **Format:** ship the Kenney OGG files unchanged (to be confirmed by the Safari test). No conversion is needed for them.
- **Size:** the 129 effect candidates are about 1.2 MB and the 34 jingle candidates about 0.4 MB. We'll ship fewer, well within the 3 MB budget.
- **Loudness differs a lot:** average (RMS) levels run from about −10 to −45 dB; the knife draws are among the quietest. We won't edit the files. Each manifest entry gets a `gainDb`, aiming at −20 dB RMS with peaks no higher than −1 dBFS. Quiet files whose peaks limit the boost are then tuned by ear.
- **Peaks above 0 dB:** some files go up to about +3 dB after decoding. Their gain brings them down.
- **Channels:** mono and stereo are mixed. The engine handles both.

## Inventory against the checklist

✅ candidates with enough variants · 🟡 stand-in or too few variants, may be good enough after listening · ❌ nothing usable

### P1 (S.1–S.3)

| Sound id              |     | Candidates                                                                              | Note                                      |
| --------------------- | --- | --------------------------------------------------------------------------------------- | ----------------------------------------- |
| `uiClick`             | ✅  | interface `click_*`, ui-audio `click*` (10)                                             |                                           |
| `uiOpen`, `uiClose`   | ✅  | interface `open_*`, `close_*` (4 each)                                                  |                                           |
| `uiError`             | ✅  | interface `error_*` (8)                                                                 | May sound too electronic for the setting  |
| `placeBuilding`       | ✅  | `impactPlank_medium_*`, `bookPlace*` (8)                                                |                                           |
| `queueUnit`, `cancel` | ✅  | interface `confirmation_*`, `back_*` (4 each)                                           | Same concern as `uiError`                 |
| `swordHit`            | 🟡  | `impactMetal_medium/heavy`, `impactPlate_light` (15)                                    | Metal impacts, not recorded sword clashes |
| `bladeFlesh`          | 🟡  | `knifeSlice*`, `impactPunch_medium_*` (7)                                               |                                           |
| `bowRelease`          | ❌  | –                                                                                       |                                           |
| `arrowImpact`         | 🟡  | body `impactSoft_medium`, wood `impactWood_light`, stone `impactGeneric_light` (5 each) | Generic impacts                           |
| `deathHuman`          | ❌  | –                                                                                       | No voices in any pack                     |
| `deathSkeleton`       | ❌  | –                                                                                       | No bone sounds                            |
| `buildingComplete`    | ✅  | `impactBell_heavy_*`, pizzicato jingles                                                 | A bell is likely the better fit           |
| `buildingCollapse`    | 🟡  | `impactWood_heavy_*` layered                                                            | Short hits (0.3 s), not a collapse        |
| `unitTrained`         | 🟡  | hit jingles                                                                             | No horn                                   |
| `researchComplete`    | ✅  | `bookFlip*`, `bookOpen` plus a pizzicato jingle                                         |                                           |

### P2 (S.4–S.5)

| Sound id                   |     | Candidates                                    | Note                                                        |
| -------------------------- | --- | --------------------------------------------- | ----------------------------------------------------------- |
| `axeChop`                  | 🟡  | `chop.ogg` (**1 take**), `impactWood_heavy_*` | Wants 4 more chops, or the one chop with pitch changes      |
| `treeFall`                 | ❌  | `creak*` covers only the creak                | No fall or crash                                            |
| `pickStone`                | ✅  | `impactMining_*` (5)                          | The mining sound                                            |
| `hammerBuild`              | ✅  | `impactWood_light/medium_*` (10)              | The building sound                                          |
| `sickle`                   | 🟡  | `knifeSlice*` (2)                             |                                                             |
| `millLoop`, `sawLoop`      | ❌  | –                                             | No loops in any pack                                        |
| `ackSerf`                  | 🟡  | `handleSmallLeather*`, `impactMetal_light_*`  | Tool clinks, no "hm"                                        |
| `ackSoldier`               | ✅  | `drawKnife*`, `metalClick`, `clothBelt*` (6)  | Quiet; needs gain                                           |
| `ackArcher`, `ackSiege`    | 🟡  | `creak*`, `cloth*`                            | They'd share sounds                                         |
| `ackHero`                  | 🟡  | hit jingles                                   | Not clearly distinct per hero until heard                   |
| `alertUnderAttack`         | ❌  | –                                             | **No horn or alarm.** A repeated bell is only a placeholder |
| `alertHeroFell`            | 🟡  | `impactBell_heavy_*`                          |                                                             |
| `waveHorn`                 | ❌  | –                                             |                                                             |
| `victory`, `defeat`        | 🟡  | pizzicato and hit jingles                     | At most 1.8 s; the plan wants 3–6 s                         |
| `rockImpact`               | 🟡  | `impactPunch_heavy_*`, `impactMining_*`       |                                                             |
| `catapultRelease`          | 🟡  | `impactPlank_medium_*`                        | A thump without the swing                                   |
| `crossbowShot`             | ❌  | –                                             |                                                             |
| `fireBurst`, `burningLoop` | ❌  | –                                             |                                                             |
| `magicOrb`, `slow`         | ❌  | –                                             | The interface "glass" sounds could be tried                 |
| `abilityCast` (9)          | ❌  | –                                             |                                                             |

### P3 (S.6)

❌ **All missing:** meadow, forest, water and village ambience, battle din, calm music and tension music.

## What this means for the milestones

- **S.1 can start now:** every UI sound it needs has candidates.
- **S.2** needs no sounds.
- **S.3** can start with stand-ins, but needs group A below to be complete.
- **S.4** has mining and hammering; it needs group B.
- **S.5** needs group C. **S.6** needs group D entirely.

## Still to download

Sources: [freesound.org](https://freesound.org) with the license filter **Creative Commons 0**, and [OpenGameArt](https://opengameart.org) with **CC0** (music may also be CC-BY 3.0 or 4.0). Check the license on each sound's own page. The quoted words are search terms.

**A: combat (for S.3)**

1. Bow release, 4 takes: "bow release", "arrow shot".
2. Human death grunts, 4: "male death grunt".
3. Skeleton collapse, 3: "bones rattle", "bones break".
4. Building collapse, 2: "building collapse", "wood crash debris".
5. Optional, if the metal impacts sound wrong: sword clashes, 5: "sword clash".

**B: work (for S.4)**

6. Axe chops, 4 more: "axe chop wood".
7. Tree fall, 2: "tree falling".
8. Mill and saw loops, 1 each: "windmill creak loop", "hand saw loop".

**C: alerts and effects (for S.5; the effects also complete S.3)**

9. **Under attack:** "war horn", "alarm bell". The most important single sound.
10. Wave horn: "distant war horn" (a different one from 9).
11. Victory and defeat, 3–6 s: "victory fanfare medieval", "defeat horn".
12. Crossbow 3, catapult 2: "crossbow shot", "catapult".
13. Fire whoosh 2 and crackle loop 1, magic 2 and slow 2: "fire whoosh", "fire crackle loop", "magic spell", "ice magic".
14. Abilities, up to 9. These can come later; they can start by reusing 9–13.

**D: atmosphere (for S.6)**

15. Loops: "meadow birds ambience", "forest ambience", "lake shore", "medieval village ambience", "battle ambience".
16. Music: 3–5 calm and 1–2 tension tracks. On OpenGameArt, search "medieval", "fantasy", "village" and "battle".

**How to hand them over:** put them in `assets-incoming/audio/<source>/`, with a `SOURCE.txt` listing, for every file: file name, page URL, author and license. For freesound this is per file.

**File types:** OGG is best, and WAV, MP3 or FLAC are fine to download. Without `ffmpeg` I can't convert or trim them. Chrome plays WAV and MP3, so short sounds aren't blocked, but long WAV loops would be too large to ship. Before S.4 I'd install it (`brew install ffmpeg`, a system tool and not a project dependency), if you agree.

## Listening page

`assets-incoming/audio/audition.html` is a local page outside the project with a play button for every candidate, grouped by sound id. Open it in a browser and note which sounds you like or reject, for example "uiError: only 003" or "swordHit: none". Without notes, I'll choose by name and level, and you can change the picks at the S.1 and S.3 listening reviews.

## S.0 status

**Closed 2026-11-29.** The owner's Safari test passed (OGG decodes), so the files ship unchanged. Listening notes may still come; until then picks are by name and volume. The final file choice is recorded in the manifest as each milestone ships its sounds.

## Added 2026-11-29: OpenGameArt packs

Five ZIPs in `assets-incoming/audio/opengameart/`, unpacked one folder each with a `SOURCE.txt`. All 355 files decode in Chrome.

| Pack                                | Author       | Files   |
| ----------------------------------- | ------------ | ------- |
| 100 CC0 metal and wood SFX          | rubberduck   | 100 OGG |
| 80 CC0 RPG SFX                      | rubberduck   | 80 OGG  |
| 75 CC0 breaking / falling / hit sfx | rubberduck   | 75 OGG  |
| RPG Sound Pack                      | artisticdude | 96 WAV  |
| Battle Sound Effects                | artisticdude | 4 WAV   |

**Licenses:** the ZIPs hold no license files, and OpenGameArt refused the automated page requests (HTTP 403). **The owner checked all five pages on 2026-11-29: CC0.** Nothing had to be dropped. The page address of the "75 CC0 breaking…" pack was worked out from its title and isn't confirmed. The author names of the two rubberduck-less packs come from web search results; the three others carry "rubberduck" in their file tags. WAV picks ship as they are (short files).

**Group A:** the **bow** (one take) and **building collapses** (wood and stone) are covered. **Human death** and **skeleton bones** are still missing: no file is a human voice or bones by name (the voices are creatures).
