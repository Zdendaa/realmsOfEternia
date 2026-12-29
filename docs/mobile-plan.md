# Mobile and touch support (plan)

_2026-12-29. MB.4 is built (home screen, wake lock, audio session; portrait came with MB.3). MB.3 is built too (the compact HUD, see [status.md](status.md)). MB.1 and MB.2 are built (2026-12-29), MB.0 was skipped, nothing is tested on a real phone yet. Left out of them: info cards on long press (moved to MB.3), `viewport-fit` hints for installing, `audioSession.type` (the silent switch still mutes), a 30 fps cap. The audit below is from before. Client only; see [§8](#8-outside-appsclient) for what could reach further._

**Recommendation:** measure on a real phone first. Then make the game load and run well, then touch controls, then a phone HUD. Aim at **landscape** for playing; make menus work in both orientations and add a portrait game HUD last.

## 1. Audit

Read from the code. The marked (✓) points were also checked in headless Chrome on this Mac emulating an 844×390 touch screen. **No real phone, iOS Safari or Simulator was used.**

### Input

| Area      | Mouse and keys today                                  | On touch today                                                                                                                    |
| --------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Pan       | WASD, arrows, screen edge (`RtsCameraControls`)       | ✓ **Impossible**, except by dragging on the minimap                                                                               |
| Zoom      | Wheel                                                 | ✓ Pinch works (`MapControls` default), but the first finger also starts a box selection (no handler looks at `pointerId`)         |
| Rotate    | Middle drag, Alt + drag                               | None                                                                                                                              |
| Select    | Left click                                            | ✓ Tap works                                                                                                                       |
| Box       | Left drag                                             | ✓ One-finger drag box-selects, so it takes the gesture panning needs                                                              |
| Command   | Right click (`commandIntent`)                         | **Impossible**: nothing sends button 2; ✓ a long press counts as a click                                                          |
| Cancel    | Esc, right click                                      | No way to leave placement, aiming or attack-move; no `pointercancel` handler, so an interrupted gesture can leave a box on screen |
| Placement | Ghost follows the pointer, click places, R rotates    | No hover to preview with, no rotate, no cancel                                                                                    |
| Walls     | Press, drag, release                                  | Drag may work; no way out of the tool                                                                                             |
| Abilities | Button or Q/E/R, then aim with the pointer            | Aim ring can't be previewed or cancelled                                                                                          |
| Minimap   | Left drag moves the camera, right click sends units   | Camera works; sending units doesn't                                                                                               |
| Hotkeys   | F, X, `.`, Delete, R, Q/E/R, M, Alt, Esc              | F, X, `.`, Delete, abilities and Menu already have buttons. **R, Esc/cancel and Shift** don't                                     |
| Hover     | Tooltips (`Tip`), about 15 `title=` texts, cursor art | Building costs, requirements and ability descriptions are unreachable                                                             |

Help texts name the mouse and keys (`Controls`, `ConstructionMenu`, `AimHint`, `WallHint`, `UnitPanel`, `SelectionPanel`, `RepairPanel`, the first-minutes guide).

### Screen

✓ At 844×390 and 390×844 the HUD is unusable: the resource bar covers the title and menu button, the first-minutes guide covers the minimap and half the view, the construction menu takes the bottom third and runs off screen in portrait. (The dev panels in those captures aren't in production.) The only breakpoints are 1100 px, 640 px (setup screens) and 780 px height (Library). Fixed sizes: minimap 200 px, side panels 220 px. Tiles are 50 px (fine); text buttons are about 30 px high and Kick about 24 px (too small; aim for 44 px).

## 2. Touch scheme

The scheme is chosen **per gesture** from `event.pointerType`, so mouse behaviour doesn't change and a touch laptop gets both. The layout is chosen from the screen size, not from the input.

| Gesture                              | Does                                                             |
| ------------------------------------ | ---------------------------------------------------------------- |
| One-finger drag                      | Pan (the ground stays under the finger)                          |
| Tap own unit or building             | Select                                                           |
| Double-tap own unit                  | Select all of that kind on screen (new)                          |
| Tap ground, enemy, tree, rock, grave | Command the selected units (same `commandIntent` as right click) |
| Tap own site or damaged building     | With serfs selected: build or repair; otherwise select           |
| Long press (~350 ms), then drag      | Box select; a ring shows that it is armed                        |
| **Box** button, then drag            | The same, for those who don't find the long press                |
| Two fingers: pinch, twist            | Zoom, rotate                                                     |
| **✕** button                         | Cancel the mode, else clear the selection (`pressEscape`)        |

- **Action bar** (with a selection): Attack-move, Stop, Add/remove (replaces Shift), Box, ✕. Idle serfs keeps its button.
- **Placement:** choosing a building puts the ghost at the screen centre. Drag the ghost to move it, drag elsewhere to pan. Buttons: ✓ Place, Rotate, ✕, "keep placing". Nothing is built by an accidental tap.
- **Walls:** while the tool is on, one finger draws and two fingers pan; ✓ / ✕ confirm or drop the line.
- **Aiming:** press and drag to move the ring, lift to cast; lifting on ✕ cancels.
- **Minimap:** tap or drag moves the camera; with units selected, long press sends them.
- **Info instead of hover:** long press on a tile or ability opens its card. Costs of the building being placed stay visible.

**Implementation:** one gesture recognizer as a pure function (tap, double tap, long press, drag, pinch, twist, cancel), unit-tested like `cameraRotate`, feeding the existing actions (`clickSelect`, `commandSelected`, `boxSelect`, `cameraRig`). `MapControls` touch handling is switched off: its two-finger mode doesn't rotate by twisting. The three separate `pointerdown` listeners (selection, placement, walls) need one owner per gesture.

## 3. HUD for small screens

Landscape phone:

```
[≡] [wood stone iron gold food mana  pop  idle]      [heroes]
                                                     (icons)

[ ✕  Box  Attack  Stop ]                          [selection
[minimap 110px]                  [ Build ▲ ]        sheet]
```

- Resource bar: smaller, goods (grain, flour) folded behind a tap.
- Construction menu: behind a **Build** button, a scrolling tabbed sheet.
- Selection panel: a collapsible sheet; hero strip: portraits only.
- Minimap ~110 px, tap to enlarge. Guide, alerts and toasts: one at a time, collapsible.
- Portrait (last): resources on top in two rows, minimap top left, one bottom sheet for selection and building.
- Menus and lobby: already scroll; need one column, larger controls and inputs of at least 16 px (iOS zooms on smaller ones).

## 4. Performance

No phone numbers exist. What is known from this Mac (M1 Pro, [perf-plan.md](perf-plan.md)): 4.9–7.6 ms a frame, mostly JavaScript; 220–410 draw calls; 2.6–5 M triangles; 1.2–2 ms per simulation tick; heap 350–470 MB (desktop Chrome). A phone is likely several times slower; **memory is the bigger worry**, as iOS closes heavy tabs without warning.

Today there is **no quality setting**, only separate switches (Shadows, Fire and smoke). On a phone the game runs at pixel ratio 2 (✓ 1688×780 buffer) with 4096² shadows.

Add `Quality: Low / High`, **Low by default** on a coarse pointer with a small screen:

| Setting        | Low                      | Note                                                                                                                            |
| -------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Pixel ratio    | 1.25 (try 1–1.5)         | **Also force 0 MSAA samples:** `FogPass` turns on 4× below pixel ratio 1.5, which would undo the saving                         |
| Shadows        | off                      | On the Mac: −1.4 ms, about half the draw calls. If the look suffers, try 1024²                                                  |
| Grass, flowers | off                      | The dev profiler switches exist; make them settings                                                                             |
| Fire and smoke | off                      | Setting exists                                                                                                                  |
| Fog of war     | keep                     | It is game information. Its cost is the half-float full-screen target; a cheaper target format only if measurements point there |
| Frame rate     | optional 30 fps cap      | For heat and battery; check that ticks and input stay smooth                                                                    |
| Sounds, models | decode less, drop unused | Only if memory is the problem                                                                                                   |

Also handle `webglcontextlost` (nothing does today): explain and offer a reload; single player resumes from the autosave.

## 5. iOS Safari

| Issue            | Today                                                                                                        | Plan                                                                                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fullscreen       | Nothing                                                                                                      | iPhone Safari has no element fullscreen (iPad has): add a web app manifest, PNG icons and Apple meta tags for **Add to Home Screen**, with a hint in the menu                      |
| Address bar      | `height: 100%`, default viewport                                                                             | `100dvh`, `viewport-fit=cover` with `env(safe-area-inset-*)`, `overscroll-behavior: none`                                                                                          |
| Browser gestures | `touch-action: none` on canvas and minimap only                                                              | Also on the HUD; no text selection or callout on long press; no double-tap zoom                                                                                                    |
| Audio unlock     | `resume()` on `pointerdown` / `keydown`                                                                      | For touch, iOS counts the **end** of a tap as the user's action: add `pointerup`/`touchend`, and listen again after an interruption (call, app switch). Music elements need it too |
| Silent switch    | Not handled                                                                                                  | It can mute Web Audio; test, and set `navigator.audioSession.type` where it exists                                                                                                 |
| Ogg sounds       | 31 `.ogg` files (interface and others)                                                                       | Older iOS can't decode Ogg Vorbis: they would be silent. Test first ([§8](#8-outside-appsclient))                                                                                  |
| Screen dimming   | Nothing                                                                                                      | Wake Lock during a match, where supported                                                                                                                                          |
| Storage          | Service worker caches the game                                                                               | Safari may evict it after days unused (less so when installed)                                                                                                                     |
| First load       | The whole game before the match: `public/assets` is 34 MB (19 MB models, 14 MB audio, mostly streamed music) | Show the size; prefetch while in the lobby                                                                                                                                         |

## 6. Milestones

Sizes: **S** a few files, **M** one new mechanism with tests, **L** several of them. Each ends with `check`, `build`, emulated-touch checks, **your test on a real phone**, commit and push. Desktop behaviour must stay the same.

| #    | What                                                                                                         | Size | Done when                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------ | ---- | ---------------------------------------------------------- |
| MB.0 | **Measure:** open the deployed game on your phone with `?perf=1`; note load time, frame rate, sound, crashes | S    | We know whether Low quality is enough                      |
| MB.1 | Runs well: Low quality, viewport and gesture CSS, audio unlock, context loss                                 | M    | A match loads with sound and a usable frame rate           |
| MB.2 | Touch controls (§2): recognizer, camera, select, command, box, action bar, placement, walls, aiming          | L    | A skirmish can be played without mouse or keyboard         |
| MB.3 | Landscape phone and tablet HUD, menus, info cards, touch help texts                                          | L    | Nothing overlaps at 667×375 and up; targets at least 44 px |
| MB.4 | Install to home screen, wake lock, portrait HUD                                                              | M    | Plays in both orientations                                 |
| MB.5 | Multiplayer on phones (below)                                                                                | S–M  | A phone and a computer finish a match                      |

MB.0 needs no code, though without touch controls only the start view can be judged. If a mid-range phone can't hold about 30 fps or closes the tab even on Low, stop and rethink the scope (tablets only, smaller maps, fewer players) before MB.2.

## 7. Risks

| Risk                                                                                                                                             | What to do                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Memory: iOS closes the tab                                                                                                                       | Measure in MB.0; Low quality; the autosave and rejoin already soften it                                 |
| **A backgrounded or locked phone in multiplayer.** iOS suspends the page; after 60 s behind, the player is removed and counts as defeated (MP.4) | Test which happens (dropped: seat held 120 s; still connected: 60 s). Warn the player; rejoin on return |
| Rejoining replays the whole match: about half a minute for 31 game minutes on the Mac, likely much longer on a phone                             | Measure; a snapshot path was planned as a fallback ([multiplayer-plan.md](multiplayer-plan.md))         |
| A slow phone holds everyone back (lockstep)                                                                                                      | Show who is behind (done); consider a warning when joining from a phone                                 |
| First load over mobile data takes over 90 s: the match is ended for everyone                                                                     | Prefetch in the lobby (MB.5, client)                                                                    |
| Taps are imprecise among small units                                                                                                             | Larger pick radius for touch, double-tap, box button                                                    |
| Real RTS play on a 6-inch screen may stay awkward                                                                                                | Try MB.2 on a device early; tablets may be the realistic target                                         |
| Testing: emulation misses iOS behaviour; the iOS Simulator can't run until the Xcode licence is accepted (`sudo xcodebuild -license`)            | A real device with Safari's remote inspector (`vite --host` on the same network)                        |

## 8. Outside `apps/client`

Everything above is planned in `apps/client`. Touch actions use the existing commands, so the simulation and protocol don't change. Two things **could** reach further, and either would redeploy Render:

- **Ogg sounds:** the file names are listed in `packages/game-data/src/audio/`. Converting them to m4a changes that list. Only if the device test shows they are silent.
- **Multiplayer limits:** if phones can't make the 90 s loading or 60 s catch-up limits even with prefetching, they are constants in `packages/sim/src/net/messages.ts`, applied by `apps/server`.

Neither `apps/server/` nor `packages/sim` needs changes otherwise.
