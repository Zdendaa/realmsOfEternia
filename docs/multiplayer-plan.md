# Multiplayer completion and public lobby (plan)

_2026-12-29. Follows [phase-10-plan.md](phase-10-plan.md) (M.0–M.5). Approved: the four decisions in §6 as recommended. **MP.1–MP.4 are built** (§1 describes the state before them). In MP.3, voters come back already marked ready, until the host changes something. In MP.4, the pause limit applies to public games only, the address limit counts rooms open at once, and a kick also bans the address for that room (never the host’s own). MP.2 measured: 27–29 s to catch up with about 31 game minutes (two people, two easy computer players, headless Chrome on this Mac); the snapshot path was not built._

## 1. What exists (from reading the code; nothing was run)

| Area                | Today                                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Relay               | `MatchRoom` + `createRelay`: lobby → loading → running → over. It orders commands into ticks and compares state hashes every 5 s. It never simulates and never learns who won. |
| Lobby               | Private room, 5-letter code or `?join=` link. Host sets map, raids, seats, AI and teams; each person sets faction, color and ready. No player names.                           |
| Short drop          | **Works.** Seat held 120 s, everyone waits, the SDK reconnects, the client asks for missed ticks (`since`). Covered by `lockstep.test.ts`.                                     |
| Reload / closed tab | **Can't rejoin.** The reconnection token is not stored and the server can't resend the match setup. After 120 s the match ends with no winner.                                 |
| Match end           | Each player gets Victory/Defeat with time, soldiers trained, kills and buildings lost (`OutcomeOverlay`). No names, no other players' numbers, no rematch.                     |
| Leaving             | Any person leaving for good ends the match for everyone (`end('left')`).                                                                                                       |
| Players             | The protocol allows four people; only two were ever tested. Several texts say "your friend".                                                                                   |

### About the raw `gameOver` text

It looks **already fixed** (M.0, commit `b9cf2fb`): every player panel falls back to `ISSUE_TEXT`, which is typed to cover every code, and the placement texts include it. The only place still printing raw codes is the dev spawn panel (dev builds only). If you saw it recently, tell me where.

`viewOf` still lacks the result, but lockstep doesn't use `viewOf`: every client has the full state, including `outcome` and `stats` of all players. Adding it belongs to a view-only server (§5), not to this work.

### Gaps found on the way

1. **A defeated player who leaves ends the match for the others** (two people and a computer player, or 3–4 players). The server doesn't know they are out. Found by reading `onLeave`; not reproduced.
2. **Orders given while "Reconnecting…" are sent later.** The SDK queues messages during a drop and `dispatch` doesn't check `connected`.
3. **A client that never finishes loading** leaves the room in `loading` with no timeout.
4. **Waiting has no limit** for a slow client (`behind`) or a pause. Fine with a friend, not with strangers.

## 2. Milestones

Order: MP.1 → MP.2 → MP.3 → MP.4. Rematch is in MP.3 because it needs MP.2's rejoin. Each ends with `check`, `build`, a browser check, a commit and a push.

Sizes are relative: **S** a few files, **M** one new mechanism with tests, **L** several of them.

| #    | What                        | Size | `packages/` | `apps/server/` | Render redeploy | `NET_PROTOCOL` |
| ---- | --------------------------- | ---- | ----------- | -------------- | --------------- | -------------- |
| MP.1 | Result screen, surrender    | M    | yes         | yes            | yes             | bump           |
| MP.2 | Rejoin after reload         | M    | yes         | yes            | yes             | bump           |
| MP.3 | Rematch                     | S–M  | yes         | yes            | yes             | bump           |
| MP.4 | Public lobby and its safety | L    | yes         | yes            | yes             | bump           |

### MP.1 Match end

**Result screen** (client only): when every player has an outcome, show the winning side and one row per player: name, faction, team, result, time, soldiers trained, enemies killed, buildings lost, traded worth. A player defeated earlier sees "Defeat" at once, can watch, and gets the full table at the end. All of it is already in `GameState`.

**Leaving and surrender** (recommended, decision 1):

- A `surrender` command in the simulation: the player's outcome becomes `lost`; `decideOutcomes` then finds the winner. Their village stays, idle. A team loses when all its members are out.
- When a person leaves for good (menu, or the 120 s run out), **the server queues `surrender` for them** in the next tick and the match goes on. No simulation on the server, and every client applies it in the same tick.
- The relay stops waiting for and comparing hashes of a player who is gone. A match with no people left is closed.
- A "Surrender" button in the menu, with a confirmation.

Changes: `sim` (command, `parseCommand`, outcome, tests; AI and single player unaffected), `net/relay.ts` (remove a player), `MatchRoom.onLeave`, client UI. No save-format change expected. Also here: refuse orders while disconnected (gap 2).

**Tests:** unit tests for surrender in FFA and teams; headless test where one of three leaves and the other two stay identical; browser check of the screen.

### MP.2 Reconnect after a reload or closed tab

**Recommended: replay the command log.** The server already keeps every tick that had commands, from tick 1. The reloaded page builds the same match from the setup and runs all ticks as fast as it can. It is the same code on the same machine, so it is exact, and it needs nothing from the other player.

| Option                       | For                                      | Against                                                                                          |
| ---------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Replay the log (recommended) | exact, small, the server stays a relay   | catch-up grows with match length                                                                 |
| Snapshot from another player | fast at any length (about 10 KB gzipped) | needs another player; continuing from a loaded save next to a running game has never been tested |

Catch-up estimate from the Phase 10 measurement (0.9–1.9 ms a tick, two computer players, this Mac): a 30-minute match is about 16–34 s, an hour twice that or more. I'd measure this first; if it is too slow, add the snapshot as a second path.

Work:

- Client: keep `reconnectionToken` in `sessionStorage` (renew after every reconnect); on load, offer "Rejoin match" before the menu or a single-player resume. Replay in slices with a progress bar, without sounds, events or orders.
- Protocol: the server resends `start` (setup, map, seat) and answers with **one** message holding the whole log, not one message per tick.
- Server: store the setup; hold everyone while the player catches up. Today `relay.progress` keeps the highest tick a player ever reported, so a rejoiner would not count as behind: reset it on rejoin.
- Desync check during replay: keep the agreed hash of each checkpoint and compare the rejoiner's against it.
- Refuse the rejoin if the build differs (a new deploy between drop and reload).

Not restored: camera, selection, control groups. Dropped from the old M.6: resync after a desync (a desync is a bug to fix; replay would likely repeat it).

**Tests:** headless client that throws its state away mid-match and replays: hashes stay equal; browser reload in a match; wrong build; expired seat.

### MP.3 Rematch

"Rematch" on the result screen is a vote. When every person still there has voted, **the same room goes back to the lobby** with the same map, seats and teams and a new seed; the host can change them and presses Start.

The game store is created once per page, so each client reloads and comes back with its token (MP.2's mechanism, extended to the lobby). Rebuilding the store without a reload would touch much of the client for no gain.

The server accepts the vote only after clients have reported a decided match (all reports equal), so a rematch can't cut a running one short. Someone who doesn't answer within 60 s frees their seat.

**Tests:** headless test of two matches in one room; browser check that nothing of the first match leaks into the second.

### MP.4 Public lobby

**Listing** (recommended: polling a plain HTTP route):

- The host picks **Private** (default, as today) or **Public**.
- The room calls `setPrivate` and `setMetadata` on every lobby change; the metadata comes from a pure `lobbySummary(lobby)` in `sim/net`.
- `GET /games` on the server returns public rooms still in the lobby (`matchMaker.query`). The client asks every few seconds while the list is open.
- A row shows: host name, map, factions, seats taken and open, teams, AI and difficulty, raids, and whether the build matches (if not, joining is disabled with "Update the game"). Click → `joinById`.
- Alternative: Colyseus's `LobbyRoom` pushes changes live, at the cost of a second connection and more states to handle. Not worth it at this scale.

**Needed because strangers can join** (same milestone, not later):

- Nicknames without accounts: trimmed, at most 16 characters, no control characters; kept in settings. Replace "your friend" everywhere.
- Host can kick in the lobby.
- Timeouts: idle lobby closes (15 min), loading (90 s), a `behind` player (60 s), then treated as having left.
- A pause budget per player (for example 3, each at most 2 minutes).
- Limits on room creation per address and on the total number of rooms.
- Real testing with 3 and 4 people (headless clients and four browser windows).

**Tests:** summary and name parsing; list, join, kick and timeouts against a real server in vitest; browser check.

## 3. Risks

| Risk                                                                                              | What to do                                                                                                        |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Map hack with strangers.** Every client holds the whole state.                                  | Accept for a casual public lobby; no ranked on this basis (decision 2). `game-design.md` §4.10 foresaw a referee. |
| Replay too slow on a weak machine or a long match                                                 | Measure in MP.2; snapshot path as fallback.                                                                       |
| A push to `packages/` or `apps/server/` redeploys Render and **ends running matches and lobbies** | Don't push while people play. Later: stop new rooms and drain before a deploy.                                    |
| Client and server deploy separately; during a protocol bump old pages are refused                 | Existing "Update the game" path; push when both can finish.                                                       |
| Free Render sleeps (about a minute to wake) and may restart                                       | Show "Waking the server…" on the list too; a paid instance once strangers use it.                                 |
| 3–4 people: more waiting, more desync chances, untested                                           | MP.4 tests; the 5 s hash check stays. With three or more, a lone differing client could be removed, later.        |
| Offensive nicknames, lobby spam                                                                   | Limits and kick. No chat in this scope.                                                                           |
| Surrender is a new way to change the outcome                                                      | It goes through the tick like any command; a client can only surrender itself.                                    |

## 4. Out of scope

Chat, spectators, joining a running match as someone new, keeping matches across a server restart, a computer player taking over a leaver's village.

## 5. Later: "Find game" and ranked (not now)

**Find game (1v1, 2v2), no accounts needed:**

- A queue room: players pick mode (and faction); when enough are waiting, the server creates a `MatchRoom` with a preset lobby (map pool, teams, no host controls) and hands each a seat.
- A ready check, a fallback when the queue stays empty (offer AI or the public list), and a wait-time display. With few players, one queue per mode is already thin; add filters only if it isn't.

**Ranked, in this order:**

1. **Accounts and storage:** sign-in (email or OAuth, later Steam), PostgreSQL for players, matches and ratings. A hosted auth and database service would save the most work; a privacy notice and account deletion are needed.
2. **Result verification:** the server stores setup + command log, then replays it headlessly and takes the result from its own run. Determinism makes this cheap to build. It needs the server to run the **same sim build** as the clients (today it only checks that the clients match each other) and CPU outside the relay's process (the free host is too weak).
3. **Rating** (Elo or Glicko), leaver penalties, seasons.
4. **Cheating:** replay verification stops faked results, not map hacks or bots. Real protection needs an authoritative server that sends each client only `viewOf` and `eventsFor`. That is a large change (client reads a view, delta encoding, about 25–60 KB/s per player unoptimized) and is where `viewOf` would need the result.

Cheap to do now so ranked stays possible: keep the full command log and setup (MP.2), and have clients report the result (MP.3).

## 6. Decisions for you

1. **A player who leaves loses** through `surrender`, and the match goes on (recommended), instead of today's "match ends, no winner"? This replaces Phase 10 decision 5.
2. **Public lobby with a possible map hack** acceptable for casual play (recommended)? The alternative is the authoritative server first, much more work.
3. **Rematch in the same room** with a page reload (recommended)?
4. **Order:** MP.1 → MP.4 as above (recommended). If the public lobby is more urgent, MP.4 can follow MP.1, leaving reload and rematch for later.
