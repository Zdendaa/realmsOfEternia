# Phase 10 plan: play with a friend

**Approved 2026-12-27:** lockstep; all major browsers (M.1 in full); `@colyseus/sdk` in the client; free Render for the server, the client stays on https://realms-of-eternia.vercel.app/; a player who leaves for good ends the match with no winner (replaced 2026-12-29: they surrender and the match goes on, [multiplayer-plan.md](multiplayer-plan.md)); two people plus computer players first. Build M.0–M.5, then stop for a playtest.

Goal: two people play one match over the internet, any factions, on Four Corners, Shrine Isles or The Deep, with computer players filling seats. Hobby scale: no accounts, no matchmaking.

## 1. Architecture: lockstep through a relay server (recommended)

**This changes a written decision.** [game-design.md](game-design.md) §4.10 and `CLAUDE.md` say server-authoritative, with the server never sending hidden enemies. I recommend leaving that for now.

In lockstep every browser runs the whole simulation. The server only collects commands, stamps them with a tick and sends the same list to everyone.

Measured (two computer players, minutes 1–30, on this Mac):

|                                     | Size or time                  |
| ----------------------------------- | ----------------------------- |
| Full game state                     | 74–102 KB (7–13 KB gzipped)   |
| One player's fogged view (`viewOf`) | 13–38 KB (2.4–5.7 KB gzipped) |
| One tick                            | 0.9–1.9 ms                    |
| Hashing the state                   | 1.4–4.7 ms                    |

|                    | Lockstep + relay                        | Authoritative server                                                                 |
| ------------------ | --------------------------------------- | ------------------------------------------------------------------------------------ |
| Traffic per player | under 1 KB/s                            | about 25–60 KB/s if whole views are sent at 10 Hz; less only with delta encoding     |
| Client changes     | the store takes ticks from the network  | the client reads `GameState` everywhere: a view or schema layer, interpolation, more |
| Server             | tiny, fits a free host                  | runs every match's simulation                                                        |
| Computer players   | work as they are                        | work as they are (on the server)                                                     |
| Cheating           | a modified client can see the whole map | fog is enforced                                                                      |
| Main risk          | **desync** between the two machines     | amount of work, bandwidth                                                            |

Against a friend, a map hack is an acceptable risk. The authoritative design stays possible later: commands, `parseCommand`, `viewOf` and `eventsFor` are unaffected, and the server could start running the same simulation as a referee.

**Used from `apps/server`:** the Colyseus server, `MatchRoom` (lobby, `parseCommand`, issuer taken from the session), `MatchState` (lobby list), `roomMap.ts` (maps by id). Removed from the room: its own `stepGame` and vision.

## 2. Join flow

1. Main menu → **Play with a friend** → **Host** or **Join**.
2. Host gets a 5-letter room code and a link (`?join=ABCDE`). The code is the Colyseus room id.
3. Lobby: the host picks the map, the number of seats, teams, computer players (difficulty, personality) and a random seed. Each person picks their own faction and colour, then **Ready**. The host presses **Start**.
4. The server sends `start { setup, you: <player id> }`. Both browsers build the same match with `createMatch` and load the assets. Ticks begin when both report loaded, with the same world fingerprint.

The setup is checked with `matchSetupIssue` on the server and on both clients. The lobby sends no AI `overrides` (they are only partly validated).

## 3. Commands, ticks and failures

- **Flow:** `dispatch` validates locally (instant sounds and refusals, as today) and sends the command. Every 100 ms the server broadcasts `tick N: [commands with issuer]`, also when empty. A client advances tick N only after receiving it. The server is the only clock.
- **Latency:** an order takes effect after one round trip plus up to 100 ms, typically about 0.15–0.25 s within Europe. No prediction or rollback. The client keeps one or two ticks buffered against jitter, and runs extra ticks when it has fallen behind.
- **Desync detection:** every 50 ticks (5 s) each client sends `hashState`. On a mismatch the server pauses the match and both clients offer the state for download, so the cause can be found. First version ends the match there; resync from the host's state comes in M.6.
- **Pause:** either player can pause and either can resume. The server stops sending ticks.
- **Disconnect:** the server holds the seat (`allowReconnection` in `onDrop`), pauses the match and shows a countdown (2 minutes). After that the remaining player can keep waiting or end the match.
- **Reconnect:** after a short drop the client gets the missed ticks from the server's log. After a page reload it gets a snapshot from the other player in the save format (about 10 KB gzipped, including its fog memory), then the ticks since. A reconnection token is kept in `sessionStorage`.
- **Server restart:** the room is lost and so is the match. Accepted for the first version.

Protocol message types live in a new pure module, `packages/sim/src/net/`, shared by client and server.

## 4. Known blockers

| Blocker                        | What I found                                                                                                                                                                                                                                                       | Fix                                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Maths differs between browsers | `sim` and `shared` call `Math.hypot`, `sin`, `cos`, `atan2`, which JavaScript does not require to be bit-exact. `save.ts` already rounds for this reason. Chrome, Edge and Node share one engine; Firefox and Safari may differ. World generation is affected too. | Own deterministic versions (`sqrt`-based `hypot`, fixed `sin`/`cos`/`atan2`) and a lint rule. Gate and hashes are re-recorded once. |
| Fog affects rules              | `applyCommand` refuses attacks on unseen targets using `ctx.visions`, and the client builds vision only for the local player. Two machines would judge a command differently: a certain desync.                                                                    | Every client keeps vision for **every** human seat.                                                                                 |
| One fixed local player         | `LOCAL_PLAYER = 'local'` is a constant used in about 40 files.                                                                                                                                                                                                     | It comes from the match config (`p1`, `p2`), set before `Game` is imported. The rest of the code stays.                             |
| Hidden tab stops the game      | Ticks run from the render loop, and `MAX_CATCH_UP` drops time. A player who switches tabs would freeze or fall behind.                                                                                                                                             | In a network match a timer in a Web Worker drives the ticks and nothing is dropped.                                                 |
| Raw `gameOver` on the HUD      | The recruit panel's message map in `SelectionPanel.tsx` has no `gameOver`, so the code itself is shown.                                                                                                                                                            | Add it, and type the maps so a missing code fails the typecheck.                                                                    |
| Single-player habits           | Autosave, resume after refresh, "Play again", loading a save, dev panel and game speed, dev commands (`dev: import.meta.env.DEV`).                                                                                                                                 | All off in a network match; `dev` forced to false.                                                                                  |
| Versions                       | The service worker keeps builds, so a friend can run an older one.                                                                                                                                                                                                 | The join handshake compares a build id, `SAVE_VERSION` and the map's content hash; on a mismatch: "reload the page".                |
| A player who quits             | Their village stays; the match ends only when its Town Hall falls.                                                                                                                                                                                                 | "End match" after the grace time (see decision 5).                                                                                  |
| `viewOf` lacks the result      | No `outcome`, `stats` or `factions`.                                                                                                                                                                                                                               | **Not a blocker for lockstep** (clients hold the full state). Needed only if we go authoritative.                                   |
| Snapshot exactness             | A reconnecting client rebuilds caches (nav grid, flattening, vision). `save.test.ts` covers loading, not two machines continuing side by side.                                                                                                                     | A test: run, snapshot, continue both, compare hashes for thousands of ticks.                                                        |

## 5. Hosting

**Recommended: a free Render web service for the relay.** According to Render's [free tier docs](https://render.com/docs/free), a free service sleeps after 15 minutes without traffic and takes about a minute to wake. [Since February 2026](https://render.com/changelog/free-web-services-now-remain-active-while-receiving-websocket-messages) WebSocket messages keep it awake, so a running match does not put it to sleep. Render may restart free services at any time. If that bites, a paid always-on instance is the fallback.

- **Not Vercel for the server:** its [WebSocket support](https://vercel.com/docs/functions/websockets) closes connections at the function's maximum duration, and a reconnect may reach another instance. The client stays on Vercel.
- **For a first test without any host:** run the server on your Mac behind a tunnel (for example Cloudflare's quick tunnel). I have not checked its current terms.

| Where           | Setting           | Value                                                                          |
| --------------- | ----------------- | ------------------------------------------------------------------------------ |
| Client (Vercel) | `VITE_SERVER_URL` | `wss://<service>.onrender.com`; unset hides "Play with a friend"               |
| Client (local)  | default           | `ws://localhost:2567`                                                          |
| Server          | `PORT`            | set by the host                                                                |
| Server          | `ALLOWED_ORIGINS` | the Vercel address and `http://localhost:5173`                                 |
| Server          | build / start     | `npx pnpm@10 --filter @roe/server... build` / `node apps/server/dist/index.js` |

The server gets a `/health` route. The client calls it first and shows "Waking the server…".

**New dependency:** `@colyseus/sdk` in the client (same 0.18 line as the server), loaded only for network play.

## 6. Milestones

Each ends with `check`, `build`, a commit and a push. Single player must play identically throughout (gate and hashes unchanged, except M.1).

| M        | What                                                                                            | Verified by                                                                                    | Size |
| -------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---- |
| M.0      | No networking: local player id from the config, vision for all human seats, the `gameOver` text | gate identical; browser check playing as the second seat                                       | S–M  |
| M.1      | Deterministic maths                                                                             | unit tests; the same match hashed in Node, Chrome and Firefox; gate re-recorded once           | M    |
| M.2      | Protocol, relay room, a headless client                                                         | a test with two clients, random delays and hundreds of commands: equal hashes for 20,000 ticks | M    |
| M.3      | Lobby, room code and link, the game store on network ticks, worker clock                        | two browsers on this Mac against a local server play a match to the end; one tab hidden        | L    |
| M.4      | Pause, desync report, version check, end of match, single-player features off                   | forced desync and old build in a test and in the browser                                       | M    |
| M.5      | Deploy to Render, Vercel env, short how-to                                                      | a match between two machines through the internet                                              | S    |
| **Stop** | **You play with your friend.**                                                                  | Notes on lag, desyncs, confusion                                                               |      |
| M.6      | Reconnect (short drop and page reload), resync after a desync                                   | drop and reload during a browser match; hashes stay equal                                      | M    |

## Risks and tests

- **Desync** is the main one. Covered by M.1, M.2, the 5-second hash and the state download. Every new simulation feature must stay deterministic; the lint rule enforces the maths part.
- **Slow machine:** both must keep up with 10 ticks a second. A tick is 1–2 ms here, rendering is the larger cost. The server pauses when a client is more than 5 s behind.
- **Free host:** wake-up time and restarts. Tested in M.5, including a 45-minute idle-player match.
- **Vercel deploys from `main`** (if it is set up that way): multiplayer stays hidden until `VITE_SERVER_URL` is set.
- **Balance with two people** is unknown; the tournaments only play computer players.

## Open decisions

1. **Lockstep instead of authoritative** (recommended), accepting that a modified client could see the whole map? If yes, I update `game-design.md` and `CLAUDE.md`.
2. **Which browsers** do you and your friend use? I recommend doing M.1 either way. Skipping it limits play to Chrome and Edge.
3. **`@colyseus/sdk`** as a new client dependency (recommended)?
4. **Render free** (recommended), a paid always-on host, or your Mac with a tunnel?
5. **A player leaves for good:** only "end match" with no winner (recommended for now), or a surrender command in the simulation that gives the win?
6. **Scope:** two people plus computer players first (recommended). The protocol allows four, but I would only test two.
7. **How is the Vercel client deployed** (automatically from `main`?) and what is its address?
