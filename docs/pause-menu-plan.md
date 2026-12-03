# Pause menu, saves, main menu and offline play: plan

**Approved 2026-12-03** with all three recommendations: no orders while paused, a service worker, and the multiplayer connection message and auto-reconnect wait for Phase 10.

The goal: Esc opens a menu that really pauses a single-player game, games can be saved and loaded, the first screen is a proper main menu, and a single-player game keeps working without a connection.

## What was found

### Offline

Tested on 2026-12-03 in muted headless Chrome, with a two-player skirmish.

| What happens                                     | Result today                                                                                                                                 |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Connection lost after loading (production build) | **The game keeps running.** In 20 s without a server it made no requests and logged no errors                                                |
| "Main menu" without a connection                 | **The browser's error page**, and the game is gone. "Play again" also loads the page again, so it should fail the same way (not tested)      |
| A building model fails to load                   | **The whole page goes blank** (tested with `building_home_A.glb`). Nothing catches the error. Character models do have a fallback            |
| Sound effects fail to load                       | The game runs, but those sounds stay silent until the page is reloaded (no retry in the code)                                                |
| Music                                            | Each track is downloaded when it is first played. The battle track and two calm tracks weren't loaded yet, so offline they would stay silent |
| The **dev server** goes away and comes back      | **Vite reloads the page and the match starts again from zero.** Reproduced                                                                   |
| Fonts, CDN or other outside addresses            | None: every request went to the game's own server                                                                                            |
| Colyseus / websocket                             | **The client has no multiplayer connection.** Only the server half exists, so there is nothing to reconnect                                  |
| Service worker                                   | None                                                                                                                                         |

If you lose matches while playing through `npx pnpm@10 dev`, the Vite reload is the likeliest cause. Losing Wi-Fi doesn't cut off `localhost`, but a restarted server does, and sleep or opening the game through a network address may.

### Saving

Measured with four Hard computer players, saved at 5, 15 and 25 minutes of game time:

- **The state survives saving exactly.** After each save and load, the next 3,000 ticks were identical to the uninterrupted game.
- **Saves are small:** 113–142 kB of JSON, written in under 1 ms. `localStorage` is enough.
- **The player's fog memory is lost** unless it is saved too. At 25 minutes, explored ground fell from 4,752 to 2,222 cells and remembered buildings from 6 to 2. This memory is in `SimContext`, not in `GameState`.

### Pause and Esc

- All ticks go through `SimulationDriver`, so there is one place to stop them. Smoke, mill sails, gates and water run on their own clocks and have to stop too.
- Two separate handlers listen for Esc. From the code, one press can close the build tool and also clear the selection. A third action on the same key needs one shared order.

## Milestones

Each one ends with `check`, `build`, a muted browser check with cleanup, updated docs, a commit and a push.

### P.1 Pause and the in-game menu

- **One Esc order:** close the open menu page → cancel aiming or attack-move → leave the build tool → drop the demolish question → clear the selection → open the menu. Each press does one thing.
- **Menu:** Resume, Settings, Controls, and Quit to main menu with a confirmation. Save and Load join in P.2. A Menu button in the HUD opens it too.
- **True pause:** no ticks run, and units and effects freeze. Camera, selection and panels still work. World sounds and ambience fade out, and the music gets quieter.
- **Multiplayer:** the game pauses only when the match has one human player. With more, the same menu opens and the game goes on.
- **Settings** move from the HUD panel into the menu and are remembered between visits (today only the sound settings are).
- **Tests:** the Esc order, the pause rule, and no ticks while paused.

### P.2 Save and load

- **In `@roe/sim`:** `saveGame`, `loadGame` and `hashState`. A save holds a version, the match setup, the full state, commands waiting for the next tick, the player's fog memory and a checksum.
- **In the client:** 8 manual saves and 3 rotating autosaves in `localStorage`, plus download and import as a file. If storage is full or blocked, the player is told and can still download the save.
- **Autosave** every 3 minutes of play, until the match is decided.
- **Refreshing the page resumes the game.** This also makes the Vite reload harmless.
- **Old saves:** a save from an incompatible version is refused with a clear message. There are no conversions before release. A test fails if the state's shape changes without a new version.
- **Tests:** save → load → same hash after N ticks, with computer players and fog; damaged, foreign and outdated files are refused.

### P.3 Main menu

- **Continue** (the newest save), **New game** (the current skirmish setup, or the skeleton map), **Load**, **Settings**, **Controls** and **Credits**.
- Existing match links (`?map=…`) keep working.

### P.4 Offline

- **Loading screen:** models, sounds and all music (9 MB) load before the first tick. If something fails, the screen says so and offers Retry.
- **No blank page:** an error in the 3D view shows a message with Retry and Main menu.
- **Service worker** for the production build (decision 2), so Main menu, Load and Play again work offline.
- **Browser check:** load the game, stop the server, then play, save, quit to the menu and load again.

## Decisions

1. **Can the player give orders while paused?** Recommended: **no**, only look around. Orders take effect on the next tick, so a building placed during a pause wouldn't appear or be paid for until the game resumes. Allowing orders would make it a tactical pause and need previews for waiting orders.
2. **Add a service worker?** Recommended: **yes**, written by us without a new dependency. It keeps the game's files (about 30 MB) in the browser. Without it, a running game survives offline, but Main menu, Load and Play again don't. It needs HTTPS or `localhost`, and it stays off in the dev server.
3. **Leave the multiplayer connection message and auto-reconnect for Phase 10?** Recommended: **yes**. The client can't join a multiplayer match yet, so they couldn't be used or properly tested now. Single-player will never show a connection message.
