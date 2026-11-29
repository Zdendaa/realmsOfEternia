# Current game audit

_Written 2026-11-29 at commit `e4e1bcc` ("9.5: balance research and computer players"). A read-only audit: no code, configuration, assets or other documents were changed for it._

## How this was checked

Every claim below is marked with how far it was verified:

| Mark | Meaning                                                                                                                                |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------- |
| ✅   | **Verified:** covered by passing sim tests **and** seen working in this audit's browser run, or read directly in the code.             |
| 🧪   | **Tested in the sim only:** passing unit tests or tournaments, but not seen or played by a person in this audit.                       |
| 📄   | **Documented, not re-verified here:** described in [status.md](status.md) or a phase plan, plausible from the code, but not run by me. |
| ⚠️   | **Partial or placeholder.**                                                                                                            |
| ❌   | **Missing:** planned in [game-design.md](game-design.md), or expected from the genre, with nothing in the code.                        |

What I actually ran:

1. **`npx pnpm@10 check`** (typecheck, lint, format, tests): **passed.** `@roe/sim` has 54 test files: 53 passed, 1 skipped (the opt-in AI tournament). That is **564 tests passed, 1 skipped**. The client and the server have **no tests**.
2. **A headless Chrome run** (Metal GPU) against the dev server on port 5173, which was already running from this repo: a 1-vs-1 skirmish on Four Corners (`/?map=skirmish&teams=1,2`). I took a screenshot at the start, then fast-forwarded to 5, 10 and 15 game minutes through the store's `advance()`. The human seat did nothing; the computer played. **No console errors.** The results are in section 1.4.
3. **Not done:** I did not play a match by hand, did not run `build`, did not run AI tournaments, and did not start the Colyseus server. Anything that depends on those is marked 📄.

---

## 1. Current gameplay

### 1.1 What a player can do today

- ✅ **Start a match** from a skirmish setup screen ([SkirmishSetup.tsx](../apps/client/src/ui/menu/SkirmishSetup.tsx)): solo against the skeletons on the prototype map, or Four Corners with up to 3 computer players, teams, colors, difficulty and personality.
- ✅ **Build:** 25 building types in [buildings/definitions.ts](../packages/game-data/src/buildings/definitions.ts), counting 2 walls, 2 gates and 5 tower types (4 of them reached only by upgrading). The construction menu shows 20 entries, with locked ones greyed out ("Needs Engineering", seen in the screenshot).
- ✅ **Run an economy:** recruit serfs, gather wood and stone, and let workers run fields → mill → bakery, lumbermill, quarry, gold and iron mines.
- ✅ **Train an army:** swordsmen, spearmen, archers, rams and catapults; command it with move, attack, attack-move and stop; use two heroes with abilities.
- 🧪 **Fortify:** draw palisades and stone walls, make gates, build towers and upgrade them along 4 paths.
- 🧪 **Research** 21 technologies at a Library: 6 unlocks and 15 stat upgrades.
- 🧪 **Win or lose:** destroy every enemy Town Hall (skirmish), or clear the camps and beat the wave (solo). End screen with stats.
- The full list of the 24 commands is in [commands/types.ts](../packages/sim/src/commands/types.ts). 5 of them are dev-only.

### 1.2 Fully playable vs partial

| Area                                     | State                                                                                                                                                                                                                                                           |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Economy, construction, food chain, mines | ✅ Works end to end (AI built all of it in the run)                                                                                                                                                                                                             |
| Combat, counters, camps, bounty, wave    | ✅ / 🧪 (the AI cleared a camp in the run; the wave was not reached on Four Corners, which has none)                                                                                                                                                            |
| Heroes, levels, abilities, graves        | 🧪 Sim-tested and balance-simulated; ability visuals ⚠️ placeholder rings                                                                                                                                                                                       |
| Walls, gates, breaching, towers          | 🧪 Extensive tests and benchmarks                                                                                                                                                                                                                               |
| Research and upgrades                    | 🧪 Done through 9.4; 9.5 **waiting for review** ([status.md](status.md))                                                                                                                                                                                        |
| Fog of war, minimap                      | ✅ (black fog visible in the screenshots)                                                                                                                                                                                                                       |
| AI opponents                             | ✅ Builds, trains, clears camps, researches (run); attacks 📄                                                                                                                                                                                                   |
| Market, well                             | ⚠️ **Decorative.** They can be built and cost resources but have no function: nothing in `@roe/sim` reads them ([definitions.ts:134](../packages/game-data/src/buildings/definitions.ts#L134), [:326](../packages/game-data/src/buildings/definitions.ts#L326)) |
| Mana                                     | ⚠️ In the resource bar, starts at 0, **nothing produces or spends it** ([startingResources.ts:11](../packages/game-data/src/economy/startingResources.ts#L11))                                                                                                  |
| Cavalry                                  | ❌ Deferred (no horse model)                                                                                                                                                                                                                                    |
| Multiplayer                              | ❌ The client never connects to the server (see 5.2)                                                                                                                                                                                                            |
| Sound, music                             | ❌ No audio code in the client                                                                                                                                                                                                                                  |
| Save/load                                | ❌ No persistence of any kind                                                                                                                                                                                                                                   |
| Building upgrade levels (except towers)  | ❌ Planned in game-design 4.2; only towers upgrade                                                                                                                                                                                                              |
| Blacksmith, sawmill, stables             | ❌ In the design's building list, not built. The bakery uses the blacksmith model                                                                                                                                                                               |

### 1.3 What a typical match looks like

**Solo (prototype map)** 📄: one village, two skeleton camps on the gold and iron deposits, a 19-skeleton wave at 8:00 down the north road. You win by clearing both camps and beating the wave. It is effectively a scripted survival scenario.

**Skirmish (Four Corners)** ✅ / 📄: 2–4 villages in the corners. Each has its own iron and gold deposit guarded by a skeleton camp, groves, a quarry and lakes between the corners. In the middle, a gold and an iron deposit share one big camp (24 skeletons): the only contested objective. There are no scripted events (the map has no mission). You win by destroying every enemy Town Hall. Matches are long: in the AI tournaments only 7 of 24 four-player matches had a winner at 45 minutes ([status.md](status.md), "Known limitations").

### 1.4 What the browser run showed (1 v 1, the human idle)

| Minute | Computer player (Normal, default personality)                                                                                      | Idle human                                             |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 0      | Starting village + 13 serfs (it recruits at once)                                                                                  | Starting village, 5 serfs, 2 heroes, population 9 / 34 |
| 5      | Quarry, storehouse, barracks, archery range, wooden tower, 4 archers                                                               | Wood 30 → 37, food unchanged; flour 18 and growing     |
| 10     | Both mines, 2nd mill and lumbermill, 12 soldiers trained, **one camp cleared** (22 kills, the camps went from 112 to 90 skeletons) | Wood 43, flour 39                                      |
| 15     | Library built, 24 soldiers (16 archers, 5 swordsmen, 3 spearmen), 12 houses, no research finished yet                              | Wood 50, flour 60; nothing attacked the human          |

Observations:

- The simulation is cheap: about **0.45 ms per tick** on average including the AI (600 ticks in 250–335 ms), against a budget of 100 ms per tick.
- **The starting village has no bakery** for the human (the AI builds one first). Flour piles up uselessly (60 by minute 15) until the player builds one. A new player isn't told.
- The title in the top left still says **"Rendering prototype"**: a leftover label from Phase 1.
- The AI's progress matches [status.md](status.md) (Library around minute 13–18).

---

## 2. Economy and settlement

### 2.1 Resources

| Resource     | Source                                                | Used for                                                      | Notes                                             |
| ------------ | ----------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------- |
| Wood         | Serfs and the lumbermill's worker fell trees (finite) | Almost everything                                             | ✅                                                |
| Stone        | Serfs and the quarry's worker on rocks (finite)       | Buildings, walls, towers                                      | ✅                                                |
| Food         | Field → grain → mill → flour → bakery → food          | Serfs (2), soldiers, miners (1 per ore)                       | ✅ The only real production chain                 |
| Gold         | Gold mine (infinite), bounties for monster kills      | Swordsmen, archers, catapults, Library, research, magic tower | ✅ No other income (no taxes or trade)            |
| Iron         | Iron mine (infinite)                                  | Soldiers, siege, tower upgrades, **directly**                 | ✅ No smithing step: ore goes straight into units |
| Mana         | **Nothing**                                           | **Nothing**                                                   | ⚠️                                                |
| Grain, flour | Intermediate goods                                    | The food chain                                                | ✅                                                |

- **Deposits are infinite.** `DepositDefinition.amount` is set in the maps (600 / 400 on Four Corners) but nothing in the sim reads it.
- One stock per player. Storage buildings (Town Hall, storehouse) only shorten walking; goods count in the shared stock at once.

### 2.2 Transport and logistics

- ✅ Everything visible is carried by someone: serfs carry what they gather, workers carry their output to the nearest storage, builders carry construction materials **one unit per trip** ([construction/delivery.ts](../packages/sim/src/construction/delivery.ts)).
- ⚠️ **No separate carriers.** Builders are the only carriers of building material; serfs beyond a site's builder limit don't help. There are no roads with speed bonuses.
- That is close to Settlers 5, which also has no road carriers (from memory: its workers fetch and deliver goods themselves). The cost is that far sites are slow: a mine 45 units away takes minutes to build ([status.md](status.md)).

### 2.3 Buildings, construction and upgrades

- ✅ Placement rules shared by client and server ([rules/](../packages/sim/src/rules)): grid, rotation, slope, water, paths, trees and rocks, deposits, `maxPerPlayer`, research locks.
- ✅ Construction sites with delivery, linear build work and visible stages. Repair by serfs with a cost.
- ⚠️ **Upgrades exist only for towers** (wooden → stone → crossbow, magic or fire). Game-design 4.2 wants three levels with new looks for every important building; that's still ❌, and the art question is open (decision 12 in [phase-9-plan.md](phase-9-plan.md)).
- ❌ No way to demolish a building, no rally point for trained units, no paths to new buildings.

### 2.4 Villagers

- ✅ **Serfs** (controllable): gather, build, repair; idle serfs take sites within 30 units by themselves.
- ✅ **Workers** (automatic, one per production building, need housing): they work in a loop, wear profession clothes and hold tools.
- ⚠️ No needs (food, sleep), no mood, no motivation. This is listed in game-design as "possible later" and is unscheduled.
- ⚠️ Villagers never flee or fight back.

### 2.5 Economic progression and bottlenecks

The progression: wood/stone → houses and food → clear a camp → mines → gold and iron → soldiers, Library → research. After the mines are running (around minute 10 for the AI), **there are no new economic decisions**: nothing runs out, nothing new opens up, and gold and iron flow forever from one mine each.

Bottlenecks today:

1. **Walking.** Single-unit trips dominate (that's why Sharp Axes can't be balanced: chopping is a small part of a trip).
2. **Gold.** One mine plus bounties pays for everything gold-based. That decides the pace of research and the army.
3. **The camps.** You need an army before you have iron, so archers (wood and gold) come first.
4. **Food** for serfs and soldiers. Only fields and the bakery make it.

---

## 3. Combat and units

### 3.1 Unit types ([units/definitions.ts](../packages/game-data/src/units/definitions.ts))

| Unit                             | Role                                      | Key numbers (base)                                                |
| -------------------------------- | ----------------------------------------- | ----------------------------------------------------------------- |
| Serf, worker                     | Economy                                   | Can't fight                                                       |
| Swordsman                        | Anti-infantry, armored                    | 120 hp, armor 3, 12 dmg, ×1.5 vs infantry; food 3, iron 2, gold 1 |
| Spearman                         | Anti-building (×3), anti-cavalry (unused) | 90 hp, armor 1, 9 dmg; food 2, iron 1, wood 2                     |
| Archer                           | Ranged (9), weak vs armor and buildings   | 60 hp, 8 dmg; food 2, wood 3, gold 1                              |
| Battering ram                    | Buildings only (×4), arrow-proof          | 500 hp, armor 6; needs Engineering                                |
| Catapult                         | Long range (15), splash, min range 5      | 200 hp; needs Ballistics                                          |
| Commander, Archmage, Pathfinder  | Heroes (see 3.2)                          | The Pathfinder is in no map                                       |
| Skeleton minion, warrior, archer | Neutral monsters with bounty              | Not controllable                                                  |

There are 3 soldier types plus 2 siege engines, all human. ❌ No cavalry, no magic units, no second faction.

### 3.2 Heroes, abilities, experience, items

- 🧪 Heroes come **only from the map** (Commander and Archmage at every start); there is no recruiting or choosing ([heroes/definitions.ts](../packages/game-data/src/heroes/definitions.ts)).
- 🧪 Levels 1–5 from kills (own kills in full, half of the side's kills within 10 units), +health and +damage per level. Three abilities each, unlocking at levels 1, 3 and 5 (9 abilities in [heroes/abilities.ts](../packages/game-data/src/heroes/abilities.ts), data-driven effects: damage, heal, boost, slow, stun, reveal).
- 🧪 Out of combat heroes regenerate. A fallen hero leaves a grave; any own unit nearby revives it in 30 s **for free** ([definitions.ts:62-70](../packages/game-data/src/heroes/definitions.ts#L62-L70)).
- ❌ **No items or equipment** (game-design 4.8 lists them). No mana cost on abilities (only cooldowns).
- ⚠️ Ability visuals are placeholder rings. A human's heroes don't cast on their own (the AI's do).

### 3.3 Combat mechanics

- 🧪 Deterministic, integer combat in [combat/](../packages/sim/src/combat): `damage = max(1, round(damage × bonus[armor class] − armor))`. Hits in a tick are summed and applied together, so order doesn't matter.
- 🧪 Targeting: auto-engage within sight, prefer attackers then the nearest, ties by id; a 12-unit leash; attack-move; arrows as homing projectiles; splash for catapults and fire towers; burning and slow effects.
- 🧪 Units provoked by towers answer them; breaching picks the weakest wall segment only when no way around exists.
- ⚠️ No formations, stances, kiting or player-chosen tower targets. Units on a plain move never fight (by design).
- Performance 📄: 100 vs 100 about 0.3 ms per tick; 120 vs 120 with breaching, worst tick 9 ms.

### 3.4 Neutral camps, enemies and rewards

- ✅ Skeleton camps guard every ore deposit; mines can't be built until they're cleared. The AI cleared one in the run.
- ✅ A gold bounty per kill (warrior 2, others 1) goes to whoever landed the last blow.
- 📄 One scripted wave in the solo map (mission system: one condition kind `time`, one action `wave`, one objective `clearMonsters`).
- ⚠️ Camps never respawn, drop no loot beyond the bounty, and there is only one monster type (skeletons) with three variants.

---

## 4. World and map

### 4.1 Terrain and generation

- ✅ Deterministic from a seed: value-noise hills, lakes with derived water levels, flattened plateaus at starts and deposits, noise-clustered forests, scattered rocks, a mountain border ring. The heightmap is never sent over the network ([architecture.md](architecture.md), `@roe/shared`).
- ⚠️ **Two maps only:** `prototype` (240 playable, hand-made settlement, solo) and `skirmish` / Four Corners (320, 4 starts). Layouts are hand-written in code; there is no generator or editor.
- ✅ Deposits: 2 on the prototype map, 10 on Four Corners (one gold and one iron per start, plus a central pair). They are infinite (2.1).

### 4.2 Roads, navigation and pathfinding

- ✅ A 1-unit walkability grid with layer flags (terrain, trees and rocks, buildings, gates by owner) and an 8-way A* with deterministic tie-breaks, string-pulled routes, a 30,000-cell cap and at most 24 searches per tick ([nav/](../packages/sim/src/nav)). Measured 📄 about 1–1.5 ms per path.
- ✅ Separation by a spatial hash instead of unit-to-unit avoidance.
- ⚠️ Roads are cosmetic (no speed bonus); paths in the starting village are map data. Flow fields or hierarchical A* are noted as "later, when armies arrive".

### 4.3 Fog of war and exploration

- ✅ A per-player 2 × 2-cell vision grid with incremental stamps (unexplored, explored, visible), last-seen ghosts of buildings, and allies sharing vision ([vision/vision.ts](../packages/sim/src/vision/vision.ts)).
- 🧪 `viewOf` builds what one player may know, and a test checks every tick of a battle that no hidden enemy leaks ([vision/view.ts](../packages/sim/src/vision/view.ts)). It is ready for the server, but nothing sends it yet.
- ⚠️ **There's little to explore for.** The map holds camps, deposits (one contested pair in the middle of Four Corners), groves and enemies. Nothing else rewards scouting: no treasure, ruins, neutral buildings or events.

### 4.4 Walls, gates, towers, defenses

- 🧪 Drawn walls (8 directions, partial lines by budget), a warning when a line would cut off your own units, gates that open only for their owner, destructible segments, breaching, repair.
- 🧪 Towers: wooden → stone → crossbow, magic or fire, each with its own effect (ignores armor, slows, area burn). Locked behind research where it says so.
- ⚠️ The three special towers share one model with a tint; the palisade is a primitive log; ranged units shoot over walls; gates can't be closed by hand.
- This is one of the most complete systems in the game (Phase 7 plus 6b siege).

---

## 5. AI and multiplayer

### 5.1 Computer players

- ✅ / 🧪 A full rule-based AI in [packages/sim/src/ai/](../packages/sim/src/ai) (about 30 files): managers for economy, base, military, army, heroes, research and walls propose commands that go through the same `applyCommand` as a human's. Its knowledge is fog-fair (`AiKnowledge`, only what its side sees). Randomness only comes from a seeded `aiRng`.
- 🧪 3 difficulties × 3 personalities as data ([match/ai.ts](../packages/game-data/src/match/ai.ts)), per-seat overrides, headless tournaments ([scripts/tournament.mjs](../scripts/tournament.mjs)).
- ✅ In the run it expanded, built mines, cleared a camp and got a Library by minute 15.
- ⚠️ Known limits ([status.md](status.md)): Aggressive mostly loses to Defensive; many matches don't end within 45 minutes; fights are simple (one expedition, no kiting); routes are tuned to Four Corners; it never rebuilds a Town Hall; heroes are rule-based. **How it feels against a person has never been measured.**
- ⚠️ Faction-specific (human) ids are hard-coded in the managers; that is what Phase 9b is for.

### 5.2 Multiplayer

| Part                                                       | State                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Commands instead of state, issuer attached by the receiver | ✅ In place everywhere (`parseCommand`, `applyCommand`)                                                                                                                                                                                                                                                                                 |
| Deterministic, plain-data simulation                       | 🧪 Determinism tests in 17 test files (same inputs → deep-equal state)                                                                                                                                                                                                                                                                  |
| Fog-filtered player views (anti-cheat)                     | 🧪 `viewOf` exists and is tested; **never sent**                                                                                                                                                                                                                                                                                        |
| Server room                                                | ⚠️ [MatchRoom.ts](../apps/server/src/rooms/MatchRoom.ts) runs `stepGame` at 10 Hz and validates commands, **but** it uses the old prototype setup (`createInitialState(world)`, a neutral settlement nobody owns), not `createMatch` with seats and AI. It syncs only the map id and the player names, and replies with command results |
| Client connection                                          | ❌ The client runs the match locally ([gameStore.ts](../apps/client/src/state/gameStore.ts)); there is no Colyseus client code                                                                                                                                                                                                          |
| State sync, prediction, reconnection, lobby                | ❌                                                                                                                                                                                                                                                                                                                                      |

**Multiplayer-ready already:** the rules, commands, determinism, views and fog. **Not ready:** the transport, how views are sent (see 6.4), match setup on the server, AI seats on the server, timing (the client's tick runs from the render loop and pauses in a hidden tab, [SimulationDriver.tsx:35](../apps/client/src/render/simulation/SimulationDriver.tsx#L35)), and some views (an enemy's research isn't in your view, so its upgraded health bars can't be drawn right).

---

## 6. Technical architecture

### 6.1 Responsibilities

The package rules in [CLAUDE.md](../CLAUDE.md) and [architecture.md](architecture.md) hold in the code I read:

- `shared` (math, noise, height field, map types) ← `game-data` (declarative content) ← `sim` (all rules, about 13,500 lines without tests) ← `client` (about 15,200 lines) / `server` (about 110 lines of room code).
- The game state is plain, immutable data changed only by `applyCommand` and `stepGame`; derived caches (nav grid, flattened heights, visions) live in a mutable `SimContext` that is never sent.
- The client keeps simulation state (`gameStore`) apart from UI state (placement, selection, settings, command mode).

### 6.2 Tick and determinism

- A fixed 10 Hz tick with a fixed order: arrows → serfs → workers → fighters → damage and deaths → planning → walking → separation → construction → hiring → training → research → missions → outcomes ([architecture.md](architecture.md), "Tick").
- Integer health, damage and stocks; timers as tick numbers; ids decide ties; no `Math.random` (seeded RNG only).
- 🧪 Verified by tests on the same machine. **Not verified:** that two different JS engines or CPUs produce identical results (floats are used for positions and routes). That only matters if multiplayer ever runs lockstep instead of server-authoritative sync (see 6.4).

### 6.3 Reusable systems for future features

| System                                                                      | Reusable for                                              |
| --------------------------------------------------------------------------- | --------------------------------------------------------- |
| Mission triggers (`time` → `wave`), [mission/](../packages/sim/src/mission) | Events, scripted threats, campaign, The Deep's thresholds |
| Monster camps with leash, home and bounty                                   | Any neutral guard, bosses (a dragon as a camp)            |
| Waves (`sendWave`)                                                          | Raids from anywhere                                       |
| Upgrades in place (towers)                                                  | Building levels, mine depth                               |
| `requires` and `effects` (research)                                         | Any unlock, faction bonuses                               |
| Production loop kinds (`harvest`, `farm`, `process`)                        | New chains (smithy, sawmill), a mana source               |
| Data-driven abilities                                                       | New heroes, items, faction spells                         |
| Second animation set / character pipeline                                   | ❌ Doesn't exist yet; needed for Orcs, dragons, cavalry   |

### 6.4 Technical debt and risks

1. **Multiplayer gets riskier with every system added before it.** The planned model ("state patches via Colyseus schema", [architecture.md](architecture.md)) doesn't fit a plain, immutable `GameState`: mirroring it into schema classes would duplicate every type. The realistic options (sending `viewOf` snapshots or deltas per player, or lockstep commands with periodic checks) haven't been decided or measured. Bandwidth for 4 players with 200+ units is unknown.
2. **The server is behind the client.** Different setup path, no AI seats, neutral settlement; nothing has exercised it since the early phases.
3. **[applyCommand.ts](../packages/sim/src/commands/applyCommand.ts) is 1,034 lines**, one validation-and-execution switch for 24 commands. It's still readable, but it's the place where a second faction's commands will pile up.
4. **No client tests and no CI.** There is no `.github/` folder: `check` only runs when someone runs it. Rendering is verified by hand-run screenshots.
5. **Human faction hard-coded** in the AI managers, build orders and strength values (the reason for 9b).
6. **Docs drift.** [status.md](status.md) contains outdated lines, for example "Iron has no use yet" (swordsmen cost iron), "There is no repair yet" (repair exists) and "Phase 6 will want it as the blacksmith". [game-design.md](game-design.md) still lists Phase 8 as "In progress" and Phase 9 as "Planned", while status.md says 9.1–9.4 are done. The status file is about 300 lines of dense prose, which makes it hard to see what matters.
7. **Rendering scale limits** (📄): building instances aren't culled by chunk; the shadow frustum is capped. Fine today, a risk for large late-game towns.
8. **Balance rests on simulated fights and AI tournaments.** Several numbers (wave difficulty, research prices, siege) are explicitly "not balanced by playing".

---

## 7. Roadmap review

| Phase        | Planned scope                                             | Actual state                                                                                              |
| ------------ | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 1–5, 5b      | Foundation, settlement, placement, villagers, economy     | ✅ Done                                                                                                   |
| 6, 6c, 7, 6b | Military, fog, fortifications, siege and heroes           | ✅ Done; cavalry (6b.7) deferred                                                                          |
| MM           | Minimap                                                   | ✅ Done                                                                                                   |
| 8 (AI)       | Computer players                                          | AI.1–AI.6 done; **AI.7 (missions) in review**                                                             |
| 9            | Research and upgrades                                     | 9.1–9.4 done; **9.5 in review**. **Building levels with new looks: not started** (waiting on decision 12) |
| 9b           | AI ready for more factions                                | Not started                                                                                               |
| 9c           | Orcs and dragons                                          | Not started; [underground-feasibility.md](underground-feasibility.md) proposes merging The Deep into it   |
| 10           | Multiplayer                                               | Only the server skeleton (see 5.2)                                                                        |
| 11           | Polish and release (sound, save/load, tutorial, menus...) | Not started                                                                                               |
| 12           | Campaign                                                  | Deferred to the end                                                                                       |

**Promised in game-design but not on any milestone:** the blacksmith (iron → weapons), sawmill, stables, the market's trade, mana and magic, items, hero recruiting, territory or expansion rules, worker needs, upkeep or any brake on army size, day/night, monster variety.

**Unfinished foundations other work depends on:**

- The **second character pipeline** (a non-KayKit rig): needed by Orcs, dragons, cavalry and any new monster.
- **Faction data** (9b): needed by any second faction.
- **The multiplayer transport and view sync** (10): every new system adds more state to sync and more AI to seat on the server.
- **Finite deposits**: needed by any later economy decision (expanding, digging deeper, trading).

---

## 8. Game identity

### 8.1 The Settlers 5 experience: **partly there (about 55%)**

| Element                       | Today                                                                                                                                                                |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A living, visible economy     | ✅ Strong. Serfs and workers walk, carry loads, wear profession clothes, sails turn and smoke rises                                                                  |
| Serfs vs workers              | ✅ As in Settlers 5                                                                                                                                                  |
| Production chains             | ⚠️ One real chain (food). Iron and gold go raw into units; no smithy, no sawmill, no tool or weapon goods                                                            |
| Logistics as gameplay         | ⚠️ Storehouses shorten trips, but there are no roads with a speed bonus and no carriers. Deposits never run out, so the economy has no long-term planning            |
| Settlers with needs and mood  | ❌ No food, sleep, motivation or taxes. In Settlers 5 these are what make the economy feel alive and a source of gold. Here gold comes only from a mine and bounties |
| Settlement growth you can see | ⚠️ More buildings yes; buildings don't level up or change their look (only towers)                                                                                   |
| A small, precious army        | ⚠️ Soldiers are expensive, but nothing limits army size except housing, and the AI fields 24 soldiers by minute 15                                                   |

### 8.2 The Warcraft 3 experience: **partly there (about 50%)**

(Warcraft 3 terms are explained in [underground-feasibility.md](underground-feasibility.md), A.2.)

| Element                                       | Today                                                                                  |
| --------------------------------------------- | -------------------------------------------------------------------------------------- |
| Heroes that level and have abilities          | ✅ / 🧪 Levels 1–5, 3 abilities each, graves and free revival                          |
| Creeps guarding expansions, creeping for gold | ✅ Skeleton camps on every deposit, bounties, experience                               |
| Items and loot                                | ❌                                                                                     |
| Choosing heroes                               | ❌ Fixed two heroes per start                                                          |
| Tactical combat (counters, spells, focus)     | 🧪 Counters and abilities exist; no formations or stances; ability visuals placeholder |
| Upkeep keeping armies small                   | ❌                                                                                     |
| Factions that play differently                | ❌ Humans only                                                                         |

### 8.3 Its own identity (exploration, the deep, orcs, dragons): **not there yet (about 10%)**

- Exploration: the fog works, but there's little to find (4.3).
- Underground, orcs, dragons: only on paper ([underground-feasibility.md](underground-feasibility.md), game-design phase 9c).
- What _is_ distinctive today: **freely drawn walls with breaching and tower upgrade paths**, together with a Settlers-style visible economy. That combination is rare and is the closest thing the game has to its own identity right now.

---

## 9. Conclusions

### 9.1 An honest assessment

The **foundations are unusually solid** for a project this young: about 110 commits since 2026-11-23, a clean package split, a deterministic and tested simulation (564 tests), a fair-knowledge AI that really plays, fog-filtered views, and good performance headroom (about 0.45 ms per tick against a 100 ms budget).

**As a game it is a strong technical prototype, not yet a fun game you could hand to someone.** The parts that exist are broad (economy, combat, walls, siege, heroes, research, AI), but most were balanced in simulation rather than played, and there is no sound. After the opening, the mid game offers few new decisions: deposits never run out, gold and iron flow from one mine each, there's nothing to find, and skirmish matches drag. Nobody has played a full match against the AI and recorded how it feels. That is the single biggest unknown.

### 9.2 Strongest existing systems

1. **The visible economy and villagers:** the most Settlers-like and most polished part.
2. **Fortifications:** drawn walls, gates, breaching, tower upgrade paths, siege. Deep and well tested.
3. **The simulation core:** determinism, commands, fog-filtered views. It will carry multiplayer.
4. **The computer players:** fair, data-driven personalities, tournaments to measure them.
5. **Camps and heroes:** a real early-game risk-and-reward decision.

### 9.3 Biggest gaps and weaknesses

1. **Never played by a person end to end:** balance, pacing and feel are guesses.
2. **A thin mid and late economy:** infinite deposits, a single chain, no gold income besides mining, mana unused, market and well decorative.
3. **No feedback layer:** no sound, placeholder spell effects, no attack alerts or minimap pings.
4. **Multiplayer not wired,** with an undecided sync model and a server that is behind the client.
5. **One faction and one monster type:** no identity beyond "humans with good walls" yet.

### 9.4 The five most valuable next priorities, ranked

1. **A human playtest pass and a "first 20 minutes" fix list.** Play several full 1-v-1 matches against Normal AI by hand, write down where it's boring, confusing or unfair (the missing bakery, flour piling up, end-of-game HUD, "Rendering prototype" title, a human's heroes not casting), and fix the small ones. It is cheap, and it tells you what the other priorities should actually be. Also close the open reviews (AI.7, 9.5) and correct the docs drift (6.4, point 6).
2. **A Settlers-5 economy core: give every resource a job and make the economy a decision.** Finite deposits (the `amount` field already exists), a smithy so that iron becomes weapons, a gold income beyond mining (taxes or the market), and possibly worker food needs. This strengthens the heart of the owner's favourite game, and it is the foundation The Deep builds on.
3. **A multiplayer foundation spike before a second faction.** Decide and measure how views are sent (snapshots or deltas of `viewOf`), connect the client to the server, and move the server onto `createMatch` with seats and AI. It doesn't have to be the whole of Phase 10, but enough that new systems are built with sync in mind instead of fitted in later.
4. **The feedback layer:** sound effects and music, real ability effects, "you are under attack" alerts and minimap pings, rally points. Cheap compared to new systems, and it multiplies how fun the existing ones feel.
5. **Phase 9b and the second character pipeline,** then the Orcs. The pipeline unlocks Orcs, dragons, cavalry and new monsters all at once; 9b keeps the AI from being rewritten for each faction.

### 9.5 When and how to introduce The Deep

**Not yet as its own feature, but its first step belongs in priority 2.** The feasibility study's milestone U.1 (mines with finite levels you can deepen) _is_ the economy work of priority 2: finite deposits and a reason to keep investing in mines. Build it there, as a pure economy feature with no monsters, and see in playtests whether "deepen or move on" is a decision players enjoy.

Then, in this order:

1. **After the playtest pass (1) and the economy core (2):** add Rumble and cave raids (U.2–U.3) only if the playtests confirm the mid game lacks tension. They reuse the mission triggers and waves and need no new art.
2. **After 9b and the second character pipeline (5):** the dragon (U.4, on foot first, U.5 flying), as part of 9c next to the Orcs, as the feasibility study proposes.
3. **Not before the multiplayer spike (3)** for anything beyond U.1, so that Rumble, which other players may only partly see, is designed with views and sync from the start.

As recommended in [underground-feasibility.md](underground-feasibility.md): no real underground layer; keep everything on the one map the player is watching.
