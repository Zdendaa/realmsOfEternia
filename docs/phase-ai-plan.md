# Phase AI plan: computer opponents

**Approved 2026-11-28** with every recommendation, including the four open questions (teams in state with shared ally vision, the new 320×320 map, no resource cheats, waves and `clearMonsters` moved onto the mission system in AI.7). This is Phase 8 of the roadmap; building upgrades and technologies moved to Phase 9. Cavalry (6b.7) is deferred until a free horse model is available.

The goal is a computer player that builds an economy and a base, trains soldiers, uses its heroes and attacks in waves, with difficulty levels. Several AI players can play in one match, each with its own team, color, difficulty and personality, and alliances are configurable. The AI runs inside the deterministic simulation (`@roe/sim`), so the client (single player) and the server (multiplayer) run exactly the same AI code and get the same result. The last milestone adds hooks for missions: a scripted start state, objectives, triggers and per-AI behavior overrides.

## What exists today, and what is missing

- **One start position.** The map has one hand-authored settlement in the center. Only start slot 0 has heroes (`startingHeroes[].player`). An opponent needs its own start position and settlement.
- **No teams.** `areEnemies(a, b)` means "both have an owner and the owners differ". There is no alliance, and victory is per player.
- **Fair information is already available.** `viewOf` (6c.3) builds a fog-filtered `PlayerView`. An AI can read exactly what a human in its seat would see.
- **The command pipeline is already in place.** `parseCommand` / `validateCommand` / `applyCommand` with an issuer. An AI can play through the same commands as a human.
- **Colors** are assigned on the client by order of appearance (`ownerColor`), with 4 colors. They aren't tied to a seat.

## Milestones

| #    | Scope                                                                                                                                                                                                                                                                                                                           | Status    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| AI.1 | **Match setup for N players:** `MatchSetup` (seats: human/AI, team, color, difficulty, personality), start slots on a new 2–4 player skirmish map, a settlement per slot, teams in the sim (`areEnemies` from a team table), shared team vision, team victory, seat colors. Dev setup through URL/dev panel. **Browser review** | ✅ Done   |
| AI.2 | **AI framework:** `sim/ai/`, AI memory in `GameState`, staggered think schedule, the AI's commands going through `validateCommand`/`applyCommand`, knowledge from its `PlayerView`, a building-spot finder, a determinism test, a dev AI inspector. First behavior: recruit serfs, gather                                       | ✅ Done   |
| AI.3 | **Economy and base:** build orders from personality data, serf allocation across wood/stone/food, housing ahead of population, the farm → mill → bakery chain, mines, rebuilding and repairing. Headless tests: economy targets at 5 and 10 minutes                                                                             | ✅ Done   |
| AI.4 | **Military:** training toward a target composition, base defense (pull back, gather near the threat), attack waves (gather → march → fight → retreat or regroup), scouting, clearing camps for the mines, siege against walls, towers for defensive personalities                                                               | ✅ Done   |
| AI.5 | **Heroes:** heroes join the army or defense, rule-based ability use (area spells on clusters, buffs before engaging), retreat when low, reviving fallen heroes                                                                                                                                                                  | ✅ Done   |
| AI.6 | **Difficulty, personalities, balance:** Easy/Normal/Hard, three personalities, headless AI-vs-AI tournaments, performance with 3 AIs, a skirmish setup screen (opponents, teams, colors, difficulty). **Browser review**                                                                                                        | ✅ Done   |
| AI.7 | **Missions, scaled down** (2026-11-28): a minimal mission, trigger and objective system carrying the existing wave and `clearMonsters`, plus per-AI behavior overrides. No sample mission, campaign or editor; the rest of decision 15 is deferred with the campaign to the end of the roadmap                                  | In review |

AI.1 is a prerequisite and has no AI in it yet. It is kept separate because it changes core rules (hostility, victory, vision) that everything else builds on, and it is also what Phase 10 (multiplayer) needs.

## Key decisions (recommendation for each)

### 1. Where the AI runs: inside `stepGame`, issuing ordinary commands ✅ recommended

The AI is a phase at the start of `stepGame`. It reads the state at the start of the tick and returns `IssuedCommand[]` with `issuer = aiPlayerId`. These commands are validated and applied like a human's, after the human commands, ordered by seat.

- _Why:_ the same rules for humans and AI (it can't place an invalid building or spend money it doesn't have), determinism for free, and the same behavior on the client and the server. It also gives command logs and replays for free.
- _Rejected:_ an AI that edits state directly (cheating by construction, two rule paths), or an AI only on the server (single player runs on the client, so it would need a second implementation).

### 2. AI state: plain data in `GameState.ai`, keyed by player ✅ recommended

Squads, the build plan, the attack state, known enemy positions and the next think tick are stored as plain JSON, changed only by the AI phase. There are no hidden objects, closures or caches that change decisions. Caches that are only speed-ups (for example a candidate building-spot list) may live in `SimContext`, like the nav grid. It must not matter whether they are cold or warm. `viewOf` leaves `ai` out of every player's view (the server never sends it).

- _Why:_ a saved or replayed match continues the same way, and the server can restart from state.

### 3. Randomness: a seeded RNG per AI, derived from match seed + seat + tick ✅ recommended

The AI uses no `Math.random` and no iteration over unordered collections. Ties are broken by entity id. Personalities get variety (build-order variants, attack timing jitter) from this RNG, so two Normal AIs don't play identically, but the same seed always replays the same.

### 4. Think rate: staggered, about once per second per AI ✅ recommended

Each AI thinks every N ticks (Easy 30, Normal 10, Hard 5 at 10 Hz), with seats offset so that two AIs never think on the same tick. Heavy tasks (finding a building spot, choosing an attack target) are spread over several thinks. Budget: on average under 0.5 ms per tick with 3 AIs, measured in AI.2 and AI.6.

### 5. Information: fair by default ✅ recommended

The AI decides only from its own `PlayerView` (fog, last-seen buildings) plus its memory. To find enemies it has to scout. Difficulty changes speed and quality, not knowledge. A possible "Brutal" level that cheats with a resource bonus (never a map hack) is left for later and would be labeled as cheating in the setup screen.

- _Why:_ it feels fair, and fog of war and towers keep their meaning against the AI. It also checks the anti-cheat view from the other side.

### 6. AI structure: managers with a strategic layer, driven by data ✅ recommended

- **Strategy** (every few seconds): picks the posture from the situation (_build up / defend / attack / recover_) and sets targets for the managers.
- **Managers** (each think): _economy_ (serfs, gatherers, the build queue), _base_ (where to build), _military_ (what to train), _army_ (squads: defense, attack wave, scouts), _heroes_. Each manager emits a few commands, capped per think by difficulty (an "APM" limit).
- **Personality** in game-data (`AI_PERSONALITIES`, `as const satisfies`): build order, target army composition, aggression (wave size and timing), defense (towers and walls), expansion to mines.
- _Rejected:_ behavior trees or full utility AI. They take more work to build, are harder to read and debug, and an RTS opponent of this size doesn't need them. Utility scores are used only locally (for example to choose an attack target).

### 7. Base placement: search around the Town Hall with the real placement rules ✅ recommended

A deterministic ring or spiral search around the Town Hall. Each building kind has spacing rules (keep paths free, farms on open ground, production near resources, towers on the edge toward enemies), and every spot is checked with the existing placement validation. Mines go on known deposits. Missions can override this with fixed spots (AI.7).

- _Rejected:_ hand-authored layouts per map (they don't work on generated or new maps).

### 8. Attack waves ✅ recommended

The army gathers at a rally point until its strength (the sum of unit values from game-data) reaches the wave target. The target grows with game time and depends on difficulty and personality. Then the army attack-moves toward the chosen target: the nearest or weakest known enemy building, with a team ally's target preferred in FFA/2v2. It retreats when its own strength falls below a set share of the enemy's strength in sight, then regroups. Defense always wins over attack when the base is hit.

### 9. Teams and alliances: a team per seat, stored in `GameState` ✅ recommended

`GameState.teams: Record<PlayerId, TeamId>`. `areEnemies` becomes "different teams" and reads a lookup precomputed in `SimContext`, so the hot path stays fast. Monsters are their own team, hostile to everyone, and neutral (`null`) stays neutral. It lives in state, not only in the setup, so a mission trigger can change alliances later. Allies share vision. Victory: the last team that still has a Town Hall wins, and the map objective still counts.

- _Rejected:_ a full pairwise diplomacy matrix (no one-sided alliances are needed now; missions can still put a player on another team).

### 10. Skirmish map: a new 2–4 player map, the prototype stays ✅ recommended

A new generated map, about 320×320, with 4 start plateaus in the corners facing the center. 2-player matches use opposite corners. Each slot gets the existing starting settlement, rotated (fair, a fast start, and the AI doesn't need a separate opening). Deposits and camps go between the slots, and the center is contested. The prototype map stays as the solo and test map. `startSlots` become part of `MapDefinition`, and `startingHeroes` move into each slot.

### 11. Difficulty levels ✅ recommended

|                  | Easy                          | Normal                    | Hard                                                |
| ---------------- | ----------------------------- | ------------------------- | --------------------------------------------------- |
| Think interval   | 3 s                           | 1 s                       | 0.5 s                                               |
| Commands / think | 2                             | 5                         | 10                                                  |
| Economy          | loose build order, idle serfs | full build order          | tight build order, no idle serfs                    |
| First wave       | ~14 min, small                | ~10 min                   | ~7 min, then steady pressure                        |
| Combat           | attack-move only              | retreats, defends         | focus fire, pulls back wounded, counter-composition |
| Heroes           | stay home, no abilities       | abilities by simple rules | abilities timed to fights, revives at once          |

All values are game-data, so they can be tuned without code.

### 12. Personalities: three to start ✅ recommended

_Balanced_ (the default), _Aggressive_ (early, smaller waves, few towers), _Defensive_ (towers and walls, late large waves with siege). They are data only, and new ones need no code.

### 13. Testing ✅ recommended

- **Unit tests** per manager on small, made-up states.
- **Determinism:** the same match with 3 AIs, run headless for 20 game minutes twice, gives identical state hashes. The AI-on vs AI-off command logs replay to the same state.
- **Headless scenario tests** (sim, fast-forwarded): Normal AI economy targets at 5 and 10 minutes, the first wave launched by its time, a Hard AI beats an Easy AI in at least N of M seeds, and every AI-vs-AI match ends by 45 minutes.
- **Browser review** for AI.1, AI.6 and AI.7. The AI inspector shows each AI's posture, build queue, squads and last decisions, and there is a dev toggle to watch from an AI's seat.

### 14. Multiplayer server ✅ recommended

`MatchRoom` takes a `MatchSetup` too. AI seats have ids like `ai-1` and no client, and the server runs them in `stepGame`. In this phase the server path is covered by tests, without a lobby. Lobbies and matchmaking stay in Phase 10.

### 15. Mission hooks (AI.7): declarative data, no scripts ✅ recommended

_Scaled down on 2026-11-28: only a part of this was built (see [As built](#ai7-missions-scaled-down)). The rest waits for the campaign, at the end of the roadmap._

`MissionDefinition` in game-data extends `MatchSetup`:

- **Start state per seat:** buildings, units, heroes, resources, explored areas (or no starting settlement at all).
- **Objectives** per team: `defeatAll`, `clearMonsters`, `destroyBuilding`, `killUnit`, `survive` (time), `reachArea`, `protect`, either primary or optional. The match is won when every primary objective is done and lost when a `protect` target falls or the Town Hall rule applies.
- **Triggers:** _when_ (`time`, `areaEntered`, `unitKilled`, `buildingDestroyed`, `objectiveDone`, `flag`) → _do_ (`spawnUnits`, `message`, `setTeam`, `setAiOverride`, `reveal`, `setFlag`, `win`/`lose`), with an optional `once`.
- **AI overrides per seat:** personality and difficulty, managers turned off (for example "doesn't attack until flag X"), a fixed attack target or route, an attack schedule, the area it may build in.
- **Mission state** in `GameState.mission`: triggers fired, flags, objective progress. Messages are short-lived events, like `casts`.
- The existing `waves` and `objective: 'clearMonsters'` are rebuilt as triggers and objectives. The prototype map is converted, and its current tests must pass unchanged.
- _Why data, not scripts:_ deterministic, safe to run on the server, easy to validate, and editable later by a mission editor. Rejected: JS callbacks per mission.

## Out of scope

The Brutal (cheating) difficulty, AI diplomacy (asking for help, changing alliances on its own), AI use of upgrades and technologies (comes with Phase 9, when it needs a manager), naval or cavalry play, lobbies and matchmaking (Phase 10), a mission editor and a campaign.

## Questions at approval (all answered yes, as recommended)

1. Teams in state with shared ally vision (decision 9). OK?
2. A new ~320×320 four-corner skirmish map, with the prototype kept for solo play (decision 10). OK, or should the AI first play on the prototype map with a second settlement added?
3. Fair AI with no resource cheats at any of the three levels (decisions 5 and 11). OK?
4. Moving the existing waves and `clearMonsters` onto the mission system in AI.7 (decision 15), instead of keeping two systems side by side. OK?

## As built

### AI.1: match setup for N players

- **Setup** (`MatchSetup` in sim `match/setup.ts`): a seed and seats (player, start slot, team, color, human or AI with difficulty and personality). `createMatch` builds the world with a settlement on every occupied slot and the first state; `matchSetupIssue` refuses setups the map can't play.
- **Start slots** are part of the map (`startSlots`: position, quarter turns, heroes); each has its own flat plateau. The prototype map has one, in the middle, so solo play is unchanged.
- **Teams** are in `GameState.teams`. Allies don't fight, share vision (and what they know), pass through each other's gates and are healed and boosted by each other's abilities. Stocks, orders, storage, bounties, revival and training stay per player.
- **Victory** is by side: a side loses when it had a Town Hall and has none left (its members play on while any ally's stands) and wins when it is the last side not defeated. The prototype map's `clearMonsters` objective works as before.
- **Four Corners** (`SKIRMISH_MAP`, 320×320): each corner has an iron and a gold deposit with small camps along the map edges; the middle has a second gold and iron deposit under a large camp. Four lakes, no waves.
- **Dev setup:** `?map=skirmish&teams=1,2,1,2&difficulty=hard,normal&personality=defensive&seed=7`, or the Match list in the dev panel. Only dev builds read the URL; the setup screen comes in AI.6.
- **Not yet:** `MatchRoom` still plays the prototype map without seats. Seating network clients belongs with the lobby (Phase 10); the shared `createMatch` it will call is covered by tests.

### AI.2: AI framework

- **As planned:** memory in `GameState.ai` (difficulty, personality, seed, seat order, the last 8 decisions), commands through `applyCommand` after the humans', seeded randomness, think intervals 3 s / 1 s / 0.5 s and 2 / 5 / 10 commands per decision.
- **Think schedule:** a pure function of tick and seat order, so no next think tick is stored. All intervals are multiples of 5 ticks, so no two AIs ever think on the same tick.
- **Knowledge (changed from decision 5):** only what is in sight now, plus home-ground trees and rocks (45 units around the Town Hall). The plan said the AI would read its `PlayerView`, but the view's last-seen buildings and explored ground come from a cache that a restarted match doesn't have. From AI.4 on, remembered enemy positions go into `AiState`.
- **First behavior:** recruit serfs up to the personality's number (14 / 12 / 14), send idle ones to wood and stone by its weights, to one of the 4 nearest reachable nodes at random.
- **Four Corners fix:** its 42-unit plateaus left the starts with only 0–1 rocks and 6–20 trees within 45 units. Every start now has the same two hand-placed groves and a quarry (`groves`, new in `MapDefinition`).
- **Inspector** (dev builds): each AI's stock, serfs and latest decisions; **Watch** draws the map through its fog.
- **Measured** (Node, three Hard AIs, 10 game minutes): a decision takes 0.07 ms at the median and 0.2 ms at the 99th percentile; the slowest in that run were 5–8 ms (the first one, which builds the AI's vision, and ones after a used-up tree changed the walkable areas). In a separate run, thinking averaged 0.067 ms per tick, within the 0.5 ms budget; a whole tick took 0.92 ms against 0.67 ms with the AIs off, which includes their three visions, their extra units and the measuring call itself. That run also had one 33.6 ms call that didn't show up again; its cause isn't confirmed.
- **Tests:** the same match twice gives the same state; a restart from a JSON copy of the state goes on identically; the command log replayed with the AIs off gives the same state.

### AI.3: economy and base

- **Build orders** are data (`AI_PERSONALITIES.buildOrder`): the n-th mention of a building means "have n of them", counting the starting village. So the same list builds the base and rebuilds what is destroyed, most important first. A lumbermill or quarry with nothing left to harvest doesn't count, so another is built.
- **Base manager** (`ai/base.ts`), in order: repair (a building down 10% or more, two serfs, no enemy near), man every site (idle serfs first, then gatherers), then one new building: a house as soon as fewer than 4 places are free, else the next of the list. It saves up for that one.
- **Difficulty** now also sets: the share of serfs recruited (75% on Easy), sites at once (1 / 2 / 3), builders per site (2 / 3 / 4) and the pause between buildings (45 s / 10 s / none).
- **Where things go** (`ai/siting.ts`): lumbermills and quarries by the richest patch (at least 12 trees or 3 rocks in reach), fields by the mill, mines on a clear deposit, the rest around the Town Hall.
- **Serfs:** the personality's wood : stone shares, bent toward what is short of its reserve plus the next building's cost; a few move over when one resource is plentiful and the other short. With a mine, recruiting keeps 8 food back. Food comes from farms only.
- **Memory:** where it saw enemies (forgotten when seen gone, or after 2 minutes) and what it saw of each deposit. Decision 5 holds: it learns this only from its own sight.
- **Search in steps** (as decision 4 asked): a decision looks at no more than 120 spots and saves where to go on. Before this, a search for a field took up to 147 ms; afterwards the slowest whole tick in 15-minute runs was 11–20 ms.
- **Changed from the plan:** mines can't happen in a normal match yet, because clearing camps and scouting are AI.4. The tests give the AI a lookout at each deposit. Build-order variation by random numbers wasn't added.
- **Four Corners fix (an AI.1 bug):** four home deposits lay on slopes: three could take no mine at all and one only 6 placements, for humans too. The map now levels the ground around every deposit (`levelDeposits`; the prototype map is unchanged). A test now checks that every deposit on both maps takes a mine.
- **Measured** (Node, three Hard AIs, 30 game minutes, before the deposit fix): thinking averaged 0.28 ms per tick (budget 0.5 ms; 0.07 ms in AI.2), median decision 0.18 ms, 99th percentile 2.9 ms, slowest 13 ms. A whole tick averaged 1.13 ms against 0.60 ms with the AIs off (which includes the measuring call). No command was refused.
- **Targets under test** (three Normal Balanced AIs, one per start): by 5 minutes a bakery, a quarry, 3 fields, 20 food and 13 serfs; by 10 minutes 4 fields, a mill, a storehouse, a lumbermill, 60 food and 30 each of wood and stone.

### AI.4: military

- **Army manager** (`ai/army.ts`): an attack on the base comes first (soldiers at home meet the nearest attacker; the expedition returns if they aren't enough). Otherwise one **expedition** at a time: gather at the rally point → march in 24-unit hops, waiting for the slower units → fight → retreat. It is a **camp** expedition when the army is strong enough for the guards of a deposit, or a **raid** on a player from the difficulty's time on (Easy about 14, Normal 10, Hard 7 minutes; give or take one), once the army reaches its personality's strength or can't grow.
- **Orders** go only to units that aren't fighting and aren't already headed there, because a new order breaks off a blow. This also resends anything the command cap cut off.
- **Targets** come from memory: enemy buildings it has seen (`AiState.sightings`), near ones first, shy of towers, drawn to Town Halls and to allies. A building is forgotten when seen gone; a defeated player's are all forgotten. With none known it sends a scout to start positions it hasn't seen; an army at its size limit goes looking itself.
- **Routes:** a straight line between two corners runs through other players' deposit camps, which killed every scout. Long scouting and raid routes go around an inner square (`ai/route.ts`).
- **Camps:** it takes an unseen camp to be worth 70, then goes by what it saw there last. It wants a margin over that (more after each defeat), or none when it has no way to get more soldiers.
- **Difficulty:** army size, queue length, attack timing and strength, camp margin; Normal and Hard retreat when outmatched; Hard also focuses one enemy at a time, sends the badly hurt home and trains counters. Easy only attack-moves.
- **Training** (`ai/military.ts`): toward the personality's shares among what it can pay for, leaving what the next building costs; siege engines once it knows an enemy base. All managers spend from one budget per decision.
- **Base changes:** barracks, archery range, siege workshop and towers (built toward the middle) are in the build orders; the Defensive kind upgrades towers to stone. A building needing ore it has no way to get is skipped instead of saved for. At most half the serfs build at once: on Hard up to 11 of 14 had been building, and wood ran out.
- **Changed from the plan:** heroes join the army already (abilities, retreat and revival stay in AI.5): the starting gold pays for 5 archers, too few for any camp. "Pull back" applies to soldiers on Hard, not to serfs. The AI.3 stockpile targets no longer hold, because soldiers spend the stock; the tests now ask for buildings, ore and soldiers trained.
- **Under test:** three Normal AIs clear camps and build mines by themselves, raid only after their time and give no refused command in 20 minutes; a Hard AI finds and beats an idle human within 35; an army breaks into a walled base with towers; a match restarted from a saved state in the middle of a war goes on identically.
- **Observed** (headless, not asserted): in 40-minute matches an idle human lost after 31 minutes (three Normal, seed 5) and 23 (three Hard, seed 11); no computer player was eliminated.
- **Measured** (Node, three Hard AIs, 30 minutes, up to 221 units, load average about 6): thinking 0.32 ms per tick on average (budget 0.5 ms), 99th percentile 3.1 ms, slowest 15 ms. Whole ticks: mean 1.6–1.7 ms, 99th percentile 11–14 ms, slowest 35–38 ms. In an earlier 35-minute profile the slowest ticks had almost no thinking in them, so the cost is in simulating the armies; it isn't isolated yet (for AI.6).

### AI.5: heroes

- **New game rule (decided at the start of AI.5):** heroes recover. 10 s after the last hit a hero regains 2% of its full health per second; soldiers don’t. It holds for every player (`HERO_RULES.regenDelaySeconds`, `regenPercent`). Without it the only healing was the Archmage’s level-5 Mass Heal, so a hero the AI pulled out would have been benched.
- **Hero manager** (`ai/heroes.ts`), ahead of the army: heroes it rests or sends to a grave aren’t the army’s to order. Retreats and revivals come before the army’s orders, abilities after them, so a march order can’t break off a cast.
- **Abilities** are chosen by what their effects do, never by name: damage, slow and stun want enough enemies caught (spots only within range now), boosts enough of its own fighting, healing as much missing health as it gives, a charge a tower or Town Hall, a reveal an enemy it knows nothing of. The strongest usable one goes first.
- **Falling back:** below 35% (Normal) or 45% (Hard) health a hero walks home and rests until 90%.
- **Revival:** one at a time: a serf to a grave within 40 of the Town Hall, three soldiers farther out, after 20 s (Normal), at once (Hard) or 90 s (Easy), and only where it knows of no enemy and by no unverified deposit. It gives up when outmatched or after 3 minutes and tries again 90 s later.
- **Changed from decision 11:** Easy heroes don’t stay home: they have marched with the army since AI.4, which needs them for its first camp. Easy still uses no abilities and never falls back. Hard waits for bigger catches (3 enemies, or all of a smaller fight; a boost wants 4 fighting).
- **Dev fast-forward:** the dev panel runs the game at 1×, 4× or 16× (ticks per frame are time-limited, so a slow machine runs less fast instead of freezing). Client only.
- **Under test:** what each difficulty casts in set-up fights, falling back and returning, each way of reviving (with its delay, refusal to walk into enemies, giving up and retrying), and 18 minutes of Easy, Normal and Hard together: Normal and Hard cast, Easy never, heroes rest, no command refused.
- **Observed** (headless, 35 minutes, not asserted): one computer player was eliminated in each of three matches (three Normal at 32 min, three Hard at 30, Easy/Normal/Hard at 18, where the Easy one fell). In AI.4’s 40-minute runs none was. This is a few seeds, not proof that difficulty orders strength.
- **Measured** (Node, three Hard AIs, 30 minutes, up to 214 units): thinking 0.34 ms per tick on average (budget 0.5 ms), 99th percentile 3.6 ms, slowest 15 ms; whole ticks 1.4 ms on average, 99th percentile 11 ms, slowest 25 ms.

### AI.6: difficulty, personalities, balance

**Tournament harness** (`sim/tournament/`, run from `packages/sim`): `node scripts/tournament.mjs <difficulty|personality|mirror|crowd> --seeds 4 --jobs 8 [--limit 45] [--json out.json]`. It plays headless matches on Four Corners across several processes; duels use opposite corners and swap sides per seed. It is not part of `check`.

**Making matches end**

- **Storm:** an attack that sees the enemy Town Hall nearby goes straight for it (Normal and Hard).
- **Endgame** (from 25 minutes): attacks no longer pause, grow or retreat; the soldier limit rises by 40% (at least 26); every difficulty builds at least at Normal’s pace; even Easy storms. Armies stay out unless the Town Hall is below half health, **except Defensive**, which still comes home.
- An army at an empty target goes on to the next start position it hasn’t seen. Before, the two sides could miss each other for the whole match.
- The first five soldiers are trained without saving for buildings (wood ran out), and the first camp attack moved from about minute 10 to about minute 5.

**Difficulty.** Hard now falls back with heroes at 35% health (was 45%), may attack from minute 8.5 and attacks with 1.35 times the strength. Its **soldier pull-back is removed**: soldiers don’t heal, and in 48-match comparisons Hard did better without it (27–9 against Normal, 22–13 with it). The final settings together scored 29–11 in that comparison. Normal heroes fall back at 30%.

**Personalities** are data (`AI_PERSONALITIES`): army size, attack timing and pause, scouting, towers, walls, upgrades, raid targets and the **recall rule** for a base attack while the army is out:

| Personality | Recall rule                                                                   | Style                                                               |
| ----------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Aggressive  | only when the Town Hall is below 60% health and under attack                  | 1.25× soldiers, attacks early and often, no towers or walls         |
| Balanced    | when the guard at home is weaker than 1.2× the attackers (not in the endgame) | in between                                                          |
| Defensive   | always, endgame included (a lone scout is too weak to count)                  | 0.6× soldiers, many towers, a palisade, first attack from minute 27 |

**Walls** (`ai/walls.ts`): a palisade front facing the middle with two short flanks, never a full ring, with a gate near the road; gaps are rebuilt.

**Results** (final build, 45-minute limit, no command refused).

| Difficulty (24 matches each) | Wins | Decided | Median length |
| ---------------------------- | ---- | ------- | ------------- |
| Hard against Easy            | 24–0 | 24      | 19.3 min      |
| Hard against Normal          | 15–6 | 21      | 25.1 min      |
| Normal against Easy          | 18–0 | 18      | 18.2 min      |

Personalities, averaged per seat over 12 seeds (48 seats per row):

| Difficulty, personality | Towers | Wall segments | First attack (min) | Army then | Attacks | Hit while out / recalled | Soldiers at 10 / 20 min | Peak |
| ----------------------- | ------ | ------------- | ------------------ | --------- | ------- | ------------------------ | ----------------------- | ---- |
| Normal Aggressive       | 0      | 0             | 9.8                | 15.2      | 4.3     | 1.4 / 0.8                | 14.9 / 21.3             | 34.7 |
| Normal Balanced         | 3.8    | 0             | 16.6               | 21.6      | 3.3     | 1.2 / 0.5                | 12.6 / 20.3             | 33.5 |
| Normal Defensive        | 10.6   | 28.4          | 29.5               | 24.3      | 2.0     | 2.7 / 2.0                | 9.5 / 11.6              | 24.5 |
| Hard Aggressive         | 0      | 0             | 15.7               | 20.1      | 3.5     | 1.2 / 0.5                | 8.9 / 28.2              | 38.7 |
| Hard Balanced           | 3.6    | 0             | 19.3               | 27.8      | 2.4     | 0.9 / 0.6                | 8.0 / 27.7              | 38.5 |
| Hard Defensive          | 9.1    | 25.7          | 31.5               | 31.5      | 1.9     | 2.4 / 1.9                | 5.9 / 17.9              | 33.9 |

| One against one (24 each, wins; the rest unfinished) | Normal | Hard  |
| ---------------------------------------------------- | ------ | ----- |
| Balanced – Aggressive                                | 21–3   | 8–16  |
| Balanced – Defensive                                 | 10–10  | 11–11 |
| Aggressive – Defensive                               | 3–19   | 4–19  |

| Matches with a winner                               | 45-minute limit | 75-minute limit |
| --------------------------------------------------- | --------------- | --------------- |
| Difficulty pairs (72)                               | 63              | not run         |
| Personality pairs (144)                             | 135             | not run         |
| Mirrors, Easy / Normal / Hard (24 each)             | 15 / 16 / 24    | 19 / 23 / 24    |
| Four players, free for all and two against two (24) | 7               | 23              |

- **Not every match finishes within 45 minutes**, which the plan asked for. Four-player matches are slow rather than stuck.
- **Recalling in the endgame has a cost.** With Defensive held out like the others, Normal mirrors decided 20 of 24 (16 now) and four-player matches 9 of 24 (7 now). But Defensive then recalled only 0.3 of about 1.7 times, against its rule.

**Performance**

- **Footprint tests** reject far-apart pairs early; they were most of the AI’s share of slow ticks (building-spot search in the 40 slowest: 303 → 90 ms). This corrects AI.4’s note: the AI was about 65% of those ticks’ time. The 5 very slowest were about 92% pathfinding.
- **Path budget** (`MOVEMENT_RULES.expansionsPerTick`, 40,000): a tick starts no more searches once its searches have expanded that many cells. It also applies to human players: a big group order can start a few tenths of a second later.
- Four Hard AIs, 24,000 ticks, about 280 units (Node; before the Defensive recall fix): slowest tick 38 → 23 ms, 99th percentile 8.2 → 6.9 ms; mean about 2 ms and 99.9th percentile 15.8 ms, unchanged.
- Final build, three Hard AIs, 30 minutes, two seeds, up to 238 units: thinking 0.38 ms per tick on average (budget 0.5 ms), 99th percentile 3.3 ms, slowest 15 ms; whole ticks 1.5–1.6 ms on average, 99th percentile 5.3 ms, slowest 36 ms.

**Skirmish setup screen:** shown when the URL names no match; Start opens the match as a URL, which now works in production builds too. It sets map, seed, and per seat team, color, difficulty and personality.

**Not done:** `MatchRoom` still seats no computer players; that moves to the lobby (Phase 10).

### AI.7: missions, scaled down

- **Mission data** (`MapDefinition.mission`, types in shared `map/mission.ts`): triggers (`id`, `when`, `actions`, optional `announce` texts) and objectives, with only the condition `time`, the action `wave` and the objective `clearMonsters`. The decision above had `MissionDefinition` in game-data extending `MatchSetup`; without a start state per seat there was nothing to extend, so it is part of the map and replaces `waves` and `objective`.
- **Sim** (`mission/mission.ts`): triggers fire once, in the mission's order; `GameState.mission.fired` replaces `wavesSent` and `lastWaveAt`. The Town Hall rules stay core match rules. The wave alert takes its texts from the trigger.
- **Per-AI overrides** (`AiOverrides`, on a computer player's seat in `MatchSetup`, kept in its `AiState`): any difficulty or personality value except the think interval (and the name), which covers the attack schedule, army size and build order; and behaviors switched off: `economy`, `building`, `walls`, `training`, `heroes`, `camps`, `attacks`, `scouting`. Defense can't be switched off. They override the endgame's faster building too; the other endgame rules (`AI_RULES`) still apply.
- **Not built** (deferred with the campaign): other conditions and actions (so nothing changes an override during a match), flags, other objective kinds, optional objectives, a start state per seat, messages beyond the trigger's two texts, a fixed attack target or route, a building area, a sample mission.
- **Behavior unchanged:** before the change, state hashes were recorded from three headless runs: the prototype map for 7,000 ticks (the wave, then the defeat at tick 6,210), the same map with the wave called twice for 3,000 ticks, and 30 minutes of Easy, Normal and Hard computer players (each another personality). All 16 recorded points are identical afterwards, leaving out the replaced state fields. The old wave and outcome tests expect the same things; only how they describe a wave and read what was sent changed. The temporary hashing test isn't committed.
- **New tests:** trigger order, firing once, calling waves early and mission validation; override validation, overrides in the endgame, no attacks or scouting, a capped army with its own build order, everything off, and going on identically from a saved state.
- **Browser** (headless Chrome, dev build): the countdown, the arrival banner and its end, the defeat at tick 6,210, "Send next wave now", the skeleton victory text (with a forced win) and a four-seat computer match; no console errors.
