# Feasibility study: "Dig deeper, wake what sleeps"

_Written 2026-11-29. A plan only: no code has changed. Nothing here is decided until the owner approves it._

**What this study assumes about the concept.** The brief it was meant to follow (`design/underground-feasibility-prompt.md`) isn't in the repository, so this study works from the title and the ten items in the request. It assumes the concept is:

- Below the map is an **underground** that players reach by digging (mines, shafts).
- **Digging deeper** pays more (richer or rarer ore) but **disturbs what sleeps** down there.
- **Orcs** live in, or come out of, the deep.
- A **dragon** sleeps at the bottom and wakes when the players dig too greedily.

If the brief says something different, the analysis still holds for each part. The recommendation may shift.

**The yardstick.** The owner's favourite game is _The Settlers: Heritage of Kings_ (Settlers 5). The game should feel like Settlers 5 first, with Warcraft 3 elements second. The owner hasn't played Warcraft 3, so every reference to it is explained where it comes up.

---

## Part A: what makes these games fun, and does this concept help?

### A.1 Why Settlers 5 holds you

1. **The living economy is the show.** You place a building, and from then on you _watch_: serfs carry wood, a miner walks home with ore, smoke rises from the bakery. The fun is seeing your own decisions turn into visible life. Settlers players will look at a working settlement for minutes without clicking. Anything that hides the economy takes away the main pleasure.
2. **Chains create small, constant decisions.** Not "what is the best build" but "the bakery is starving, is it the mill or the fields?" Each bottleneck you find and fix is a small reward, and fixing one shows you the next. That is the "one more minute" hook of the genre: there is always one thing about to get better.
3. **Few but precious soldiers.** Settlers 5 armies are small. Every soldier costs real economy (iron, gold, a building cycle), so losing a squad hurts and keeping it alive matters. Heroes are the most precious of all. Their abilities (a scout's hawk, an engineer's bombs, a trapper's traps) let a skilled player beat a bigger army.
4. **Research and upgrades make your own settlement grow.** Progress is visible and you own it: better tools, stronger walls, upgraded soldiers.
5. **The map is a set of promises.** Settlers 5 maps hide resource spots, camps of bandits, and places that only open later (in winter frozen water becomes a path). Exploring pays off with concrete economic opportunity, not only with information.
6. **A calm pace with sharp spikes.** Long building phases are broken by a few tense moments: a raid, an attack wave, a hero in danger. The calm is what gives the spikes their weight.

### A.2 What Warcraft 3 adds (brief explanations)

- **Creeps:** neutral monster camps guarding valuable spots (a gold mine, an item). Our skeleton camps on the ore deposits already are creeps.
- **Creeping:** taking those camps early with your hero and a few units, for experience, gold and items. It's a constant risk and reward decision: "can my hero take that camp now, or do I lose my army?"
- **Creeps sleep at night:** in Warcraft 3 most camps fall asleep at night and don't notice you walking past. That is a small but memorable rule: the world has moods you can use.
- **Upkeep:** past a certain army size, your gold income drops (by 30%, then 60%). It keeps armies small and makes every unit a choice, much like Settlers 5 does through its economy.
- **Heroes that level and carry items:** a hero grows during the match and becomes the core of the army. We have levels and abilities, but no items.
- **Boss-like neutrals:** some high-level camps (dragons among them) are so strong that taking them is a mid-game milestone, and they guard the best rewards.

### A.3 What makes a strategy game addictive in general (and where we stand)

| Hook                                     | What it means                                                                 | Where Realms of Eternia is today                                                                                                             |
| ---------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Core loop                                | Gather → build → produce → spend on growth or army → repeat, faster each time | Solid: gathering, chains, mines, training and research all exist                                                                             |
| Meaningful decisions                     | Choices with a cost: this or that, now or later, safe or greedy               | Good in the opening (which camp first, Library or soldiers); thin later on. Deposits are infinite, so mines stop being a decision once built |
| Progression                              | You see yourself get stronger                                                 | Research and hero levels; building levels with new looks are still missing                                                                   |
| Risk and reward controlled by the player | The player sets how much to risk, and greed is tempting                       | Camps are a one-time risk. After the camps there is no greed dial                                                                            |
| Pacing                                   | Calm build-up, spikes, a climax, an end                                       | The 8-minute wave is the only scripted spike; matches drag (13 of 24 four-player AI matches reach the 45-minute limit)                       |
| Feedback                                 | Every action answers with sound, motion and numbers                           | Visual feedback is strong; there is no sound yet                                                                                             |

The honest diagnosis: **the mid game has no tension curve.** After the camps fall there is no new reason to look at the map, no new risk to weigh, and nothing pushes the match toward an end. That is exactly the gap this concept could fill, if it is built the right way.

### A.4 Judgment: does the concept strengthen the loop or distract from it?

**The idea at its heart is strong. A literal underground layer would hurt the game.**

What is strong:

- **"Dig deeper" is a greed dial.** It turns mines from build-once buildings back into a decision you keep making: deepen now for more ore, or wait. That is the risk-reward hook the mid game lacks, and it is the kind of decision Settlers 5 players enjoy, because it is about the economy.
- **"Wake what sleeps" gives the match a story and a climax.** Rising tremors and then a dragon is a tension curve: calm, then omens, then a spike everyone feels. It also gives long matches a natural accelerator.
- **In multiplayer it is a shared danger.** If what one player digs wakes something that threatens everyone, players push their luck against each other. Each player has a reason to stay greedy and a reason to fear the others' greed. That is real strategic depth for free.
- **It gives the unused pieces a job.** Mana is in the stock but nothing produces it. Deposits have an `amount` that nothing reads. A "deep" resource and finite levels use both.

What would hurt:

- **A second map splits attention.** An RTS player can watch one place at a time. A full underground (its own terrain, paths, camera view) asks the player to run two settlements. Settlers 5 never does this, and it would make the game feel more like _Dungeon Keeper_ than Settlers.
- **It hides the living economy.** Carriers and miners walking underground are carriers nobody sees. The biggest Settlers pleasure would move to the place the camera isn't.
- **It is by far the most expensive option** (see B.1): almost every system assumes one flat world.
- **Orcs as cave dwellers mixes two things up.** The Orcs are planned as a full playable faction (9c). If they are also the monsters that climb out of the deep, the player can't tell whether an orc is a rival or a hazard.

### A.5 Suggested changes (they differ from the concept on purpose)

1. **Make the depth part of the mine, not a place.** A mine has depth levels (I–III, later more). Deepening is a build step with a cost and a time, like a tower upgrade, and the mine visibly grows (headframe, spoil heap, lanterns). Each level holds a finite amount of ore. When the top runs out, you choose: deepen, or find another deposit. The miners, carriers and food stay on the surface, in view. This keeps 90% of the fantasy and costs a fraction.
2. **Add a "Rumble" measure: the world's tension curve.** Every level dug (and every ore taken from deep levels) adds Rumble. It slowly settles over time. It shows as omens everyone can see and hear: dust from the mountains, the ground shaking, birds fleeing, a roar from the lair. Thresholds trigger events. This is the "wake what sleeps" part and the greed dial, in one number.
3. **What wakes comes up through cave mouths on the surface.** Cave entrances in the mountains (map features) send out "deep" raiders at Rumble thresholds, toward whoever dug most. This reuses the existing wave system. The danger stays on the one map the player is watching.
4. **The dragon sleeps in a visible lair** on the map, like a giant creep camp. Players can look at it, scout it and fear it. At the highest threshold it wakes, rampages (against the loudest digger first), and goes back to sleep, or it is slain. Killing it is a huge army-and-hero milestone that pays a hoard and something unique (see 7).
5. **Mana comes from the deep.** Level III of a mine (or a deep vein) yields mana crystals, which feed hero magic and the magic branch of research. That gives digging a reason beyond more of the same, and gives mana its first source.
6. **Keep the Orcs on the surface as a faction, and give them an affinity for the deep.** Humans fear the deep; Orcs dig loudly and gladly (deeper levels sooner, more Rumble, or less), which gives the two factions different strategies around the same system. The creatures from the deep are something else (to begin with, the skeletons we already have; later goblins, cave trolls or "the restless dead").
7. **Make dragons a reward, not a shop item.** The design says dragons are "late-game units or special unlocks". A slain dragon could leave an egg (or the lair's hoard could pay for one). Hatched at a special building, it becomes the top-tier unit. That ties the event and the unit together: the dragon you fear is the dragon you can earn.
8. **Something Settlers-first to pair with it:** finite deposits plus depth make mines a long-term plan, which fits the planned (but unscheduled) worker needs from Settlers 5 well. Deep miners eat more, so food becomes the real limit on greed. That is a chain decision, the kind Settlers players love.

Optional, much later: a **"delve"** where a hero and a few soldiers go into one cave mouth and come out with loot (a small Warcraft-style dungeon). It is fun, but it is a second game mode. It is in the plan below only as a possible later milestone, and B.1 shows the cheap way to build it if wanted.

---

## Part B: technical analysis

The facts below come from the code and [architecture.md](architecture.md). The simulation is about 13,500 lines in `@roe/sim`. Units are `{x, z}` with no layer. About 50 of the non-test sim files read 2D positions or heights, and 19 use the nav grid.

### B.1 Layer model

Three ways to model "underground", from most to least expensive:

| Model                                                        | What it means                                                                                                                                                                                                                  | Cost                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. A real second layer** (`layer: 0 \| 1` on everything)   | Units, buildings, projectiles, ruins and graves get a layer. Each layer has its own height field, nav grid, vision grid, spatial hash and decorations. Shafts link the layers.                                                 | **Very high.** Every distance check, target search, separation, arrow, splash, aura, tower scan, breach search, region cache and AI knowledge lookup has to filter by layer. `viewOf` and the anti-cheat test need it too. Missing one filter means a hidden bug (an arrow hitting through the ground). It touches most of the 50 files and every client layer. Roughly the size of Phases 6 and 7 together, with no gameplay of its own. |
| **2. Underground "pockets" on the same plane**, with portals | Cave areas are extra land outside the playable square (for example beyond the mountain ring). Cave mouths on the map are portals: a unit that reaches one jumps to its partner. Nothing gets a layer; caves are just far away. | **Medium.** Everything 2D keeps working (nav, vision, combat, views). New: portal pairs in map data, the A* search has to handle a jump (or route in two parts: to the mouth, then inside), units teleport (the client must snap rather than glide), the AI's routes, a camera jump, the minimap. The nav and vision grids grow by the pocket area (memory and build time grow with it; measure first).                                   |
| **3. Abstract depth** (recommended)                          | Depth is a number on a mine, not a place. Rumble is a number per player and per world. What lives below appears through cave mouths on the normal map.                                                                         | **Low.** New state records, a few commands, rules in the tick, and data. Nothing in nav, vision, separation or rendering of the world changes.                                                                                                                                                                                                                                                                                            |

**Recommendation: model 3 now.** Model 2 is the way to build the optional delve later, if it is wanted. Don't build model 1: it costs the most and, as Part A argues, it is also the least fun.

State for model 3 (plain, serializable, changed only in `stepGame` and `applyCommand`, like everything else):

- `GameState.depths[mineId] = { level, minedAtLevel, deepening: { to, readyAt } | null }`. Same pattern as tower upgrades (`GameState.upgrades`).
- `GameState.rumble = { world: number, byPlayer: Record<PlayerId, number> }`, as integers (fixed point, like damage) so it stays deterministic.
- `GameState.lairs[id] = { state: 'asleep' | 'stirring' | 'awake' | 'returning' | 'slain', since, dragonId | null }`.

### B.2 Client

For model 3 the client work is moderate and all in places that already exist:

- **Mine panel:** depth level, ore left on this level, a "Deepen" button with cost and progress (copy `UpgradePanel`). Locked levels show their technology, like tower upgrades.
- **Mine look by level:** extra props on the mine (headframe, spoil heap, lanterns) from the Hexagon pack, like `TowerToppers` and `UpgradeScaffolds`. No GLBs edited.
- **Rumble feedback (important for the fun):** a small omen meter in the HUD (world level only, see B.7), camera shake on thresholds (a per-frame ref in the camera rig, no React state), dust puffs from the mountains and cave mouths (reuse `SmokePuffs`), and later sound. The `MissionAlert` already shows countdowns and announcements; tremors can use it.
- **Cave mouths:** a static model in the mountain edge (rocks from the packs and a dark opening). Units come out of them.
- **Lair and dragon:** a lair (rocks, bones, gold piles from the Hexagon props) and the dragon model with its idle, sleep, walk, fly, attack and death clips. The dragon uses a **second character pipeline**: the Quaternius rig isn't KayKit Rig_Medium, so baked-animation instancing needs a second set of clips. That is the same pipeline the Orcs need (already noted in [phase-9-plan.md](phase-9-plan.md)), so it is built once for both.
- **Flying (only in U.5):** the dragon is drawn at a height above the ground with a blob shadow on it. Its health bar and picking use that height. Selection boxes and the move cursor need to treat it as raised. The fog pass already works on ground cells and needs no change.
- **Minimap:** lair and cave mouth icons; the awake dragon as a large red dot while visible.

Under model 2 (delve, later) the client would also need a cave look for the pockets (dark ground, walls of rock instances, torch light, no grass), a "go to cave" camera jump, and an inset on the minimap.

### B.3 Economy

- **Depth levels as data:** `MINE_DEPTHS` in game-data, per ore kind: per level the ore amount, ore per trip (or seconds per ore), food per ore, cost and build time to deepen, required technology, and Rumble added (on deepening and per unit mined).
- **Finite deposits:** the existing `MapDefinition.deposits.amount` becomes the top level's amount. A level that runs out stops the miner ("Level exhausted: deepen or abandon"). This needs balancing: today the AI and the whole economy assume infinite ore, so it can be switched on per map, and the first version may keep a generous top level.
- **Mana:** the stock already has `mana` (starting 0, nothing produces it). Level III, or a separate deep vein, yields mana instead of (or besides) ore. It needs something to spend it on to matter: hero abilities using mana, or magic research. If neither is in place, mana should wait and level III should just be richer ore.
- **Food as the limit on greed:** deeper levels cost more food per ore, so a deep mine pulls on farms, the mill and the bakery. That makes the existing chain the real brake, Settlers-style.
- **Carriers stay visible:** miners keep walking to storage on the surface. Nothing in the economy goes out of view.
- **Research:** "Deep Shafts" (level II) and "Mine Supports" (level III, or less Rumble per level) in the Economy branch. They use the existing `requires` and `effects`. A Rumble-reducing technology ("Quiet Picks") gives a defensive way to keep digging.

### B.4 Orcs

Keep **two separate things**:

1. **Orcs, the playable faction (Phase 9c).** Their own buildings, units, heroes and look, played by humans and the AI. This needs Phase 9b first (faction data instead of human ids in the AI) and the second character pipeline. Their "deep affinity" is faction data: an extra depth level, faster deepening, or a different Rumble factor. It's cheap once depth exists, and it gives the factions a different relationship with the same system.
2. **What comes out of the deep (neutral).** These are `MONSTER_PLAYER` units like the skeleton camps and waves. The first version uses the skeletons we already have (a "restless dead" theme suits "what sleeps"). Later, cave creatures from Quaternius _Ultimate Monsters_ (goblins, trolls, spiders, whatever the pack confirms) with their own looks. Using the two orc models of that pack for neutrals as well would blur the line between faction and hazard, so I recommend not doing it.

Assets: the asset check in Phase 9 found only two orc models in Quaternius _Ultimate Monsters_ (so orc unit types need size, tint and weapon variants), and no CC0 orc buildings. Neither problem is made worse by this concept; both belong to the 9c plan.

### B.5 Dragon

Model the dragon as a **boss camp with a state machine**. Most of it already exists:

- **Asleep:** one guard at its lair (`MapDefinition.camps` style, with a large leash). Asleep it doesn't react to units walking past, which is new: an `asleep` flag that skips target scanning (like Warcraft 3's sleeping creeps). Attacking it wakes it.
- **Stirring:** a world-Rumble threshold. Omens and a countdown in `MissionAlert`. Players get time to prepare (towers, archers, pulling soldiers home).
- **Awake:** it attack-moves toward the target player's settlement. The target is the player with the most Rumble; ties go to the lowest id, so it stays deterministic. The existing `sendWave`-style attack-move handles the route. Its breath is a splash attack (`applySplashImpacts`) that sets units on fire (`burning`, which already exists). Against buildings it uses fire too.
- **Returning:** after a time, or below some share of its health, it goes back to its lair and heals, and the world Rumble drops (the anger is spent). This gives a recurring threat instead of one fight that decides the match.
- **Slain:** pays a hoard (a large bounty with the existing `payBounties`, to the player who struck the last blow, or shared by damage dealt; to decide) and leaves the egg or unlock (A.5, 7). Heroes gain experience as usual.

Rumble → event fits the **mission system** well: a new condition kind (`rumble >= n`) and new actions (`caveRaid` from a mouth, `wakeLair`), with the same "a new kind is a new member of its type and a case in the sim" rule. Maps choose their own thresholds as data.

**Flying is the expensive part, so it comes last (U.5).** A flying unit:

- moves in straight lines, ignoring the nav grid, walls and separation with ground units (simpler than walking);
- can only be hit by ranged attacks, towers and abilities. This needs a rule in `findTarget`, `towerTarget`, melee reach and the AI's strength estimates (`canHit(attacker, target)`), and archers, crossbow towers and ballistas then become the counter;
- needs the client changes in B.2.

The first dragon (U.4) should **walk**. It is already a full boss fight on the ground, and flying can be added once the event has proven fun.

Balance risk: Settlers-style small armies (5–15 soldiers) and a boss that must threaten a whole settlement. The numbers have to be tested in tournaments and by hand, and the "returning" state is the safety valve against a dragon ending a match on its own.

### B.6 AI

Computer players have to use and respect the system, with the same rules and the same commands as the player (as for research in 9.4):

- **Deepening** is a proposal in the economy manager, like tower upgrades: when a level runs low (or the personality is greedy), and only when the budget allows. A personality gets `greed` (target depth and the Rumble it accepts). Aggressive digs deep, Defensive stays shallow and builds anti-raid towers.
- **Knowledge:** `AiKnowledge` gets the world-Rumble level (public), its own Rumble, its mines' depth and amounts, and the lair's state when it has seen it. It doesn't get other players' Rumble (see B.7).
- **Threat response:** "stirring" and "awake" are like an announced wave. Recall the army (`AiRecallRule` already covers base attacks), keep ranged units home, don't attack a dragon it can't beat (`ai/strength.ts`). Later: hunt a returning, hurt dragon when strong enough, which is a creeping-style decision the AI already makes for camps.
- **Flying (U.5):** `strength.ts` must count only units that can hit air, and army composition needs a minimum of ranged units while a dragon is awake.
- **Tournaments** (`scripts/tournament.mjs`) measure whether depth and Rumble shorten matches and whether greed pays. Both need checking: the system could end up a dominant strategy or a trap.
- Phase 9b should come first, so these managers are written faction-neutral from the start.

### B.7 Separation (what goes where)

| Package     | What it gets                                                                                                                                                                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `shared`    | Map types: `MapDefinition.caveMouths` (position, facing), `MapDefinition.lairs` (position, dragon kind, thresholds), new mission condition and action kinds. Nothing else.                                                                                                     |
| `game-data` | `MINE_DEPTHS`, `RUMBLE_RULES` (per-action amounts, decay, thresholds), the dragon's `UnitDefinition` (flags such as `flying` and `sleeps` on the definition, never checked by name), deep creatures, new technologies, faction depth factors. Map data with mouths and a lair. |
| `sim`       | `depths/` (deepen command, finite levels, miner loop change), `rumble/` (accumulate, decay, thresholds into mission conditions), `lairs/` (dragon states), `canHit` and flying movement (U.5), AI managers. All deterministic, all in `stepGame` order, all tested.            |
| `client`    | Mine panel and looks, omen meter, camera shake, dust, cave mouth and lair models, dragon pipeline and flying draw, minimap icons. Cosmetic only; it never decides anything.                                                                                                    |
| `server`    | Nothing new beyond the commands (`deepenMine`, `cancelDeepen`) going through `parseCommand`.                                                                                                                                                                                   |

**Fog and anti-cheat:** `viewOf` sends the world Rumble (it is public: everyone feels the ground shake) and the viewer's own Rumble, but **not** other players' Rumble or mine depths. Knowing exactly who is digging is information you earn by scouting (you can see a deep mine's headframe when you have sight of it). The awake dragon follows the normal unit rules (visible only in sight). The view test gets cases for both.

**Off by default per map:** a map without `lairs` or `caveMouths` and without depth data plays exactly as today. Existing tests, the prototype map and AI balance stay unchanged until a map opts in.

### B.8 Risks

| Risk                                                                         | How likely / how bad | Mitigation                                                                                                                                                 |
| ---------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope creep toward a real underground                                        | Medium / very high   | Decide model 3 now in writing. The delve is a separate, later milestone (model 2), never model 1.                                                          |
| Flying touches combat everywhere                                             | High / high          | The first dragon walks (U.4). Flying is its own milestone (U.5) with one `canHit` rule and tests for each targeting path.                                  |
| The dragon is too strong or too weak for small armies                        | High / medium        | The "returning" state, thresholds and numbers are data; tournaments and hand tests before review.                                                          |
| Finite deposits break the economy and the AI                                 | Medium / high        | Switch on per map; generous top level first; the AI deepens or moves on before switching it on in tournaments.                                             |
| Griefing in multiplayer (digging on purpose to aim the dragon at the leader) | Medium / medium      | The target is the loudest digger, not the leader, so the griefer pays. Watch it in playtests: some of this is good tension ("kingmaking"), too much isn't. |
| Assets: Quaternius rig, dragon flight clip, cave props unconfirmed           | Medium / medium      | U.0 is an asset check on the real files. A walking dragon still works without a flight clip.                                                               |
| Long matches get longer (one more system)                                    | Low / medium         | Rumble rises over time on its own when mines are deep; the dragon is an accelerator. Measure the 45-minute rate before and after.                          |
| Mana with nothing to spend it on                                             | Medium / low         | Level III yields richer ore until mana has uses.                                                                                                           |
| Determinism                                                                  | Low / high           | Integer Rumble, ticks as timestamps, ties by id, the existing determinism test extended to a match with a lair.                                            |
| Performance                                                                  | Low / low            | A few records and one boss; no new grids. Measure tick time with the benchmark anyway.                                                                     |

### B.9 Smallest playable version and milestones

**Smallest playable version (U.1–U.4):** mines with three finite depth levels, Rumble with omens, cave raids at thresholds, and a sleeping dragon in a lair that wakes, walks, burns, returns, or is slain for a hoard. Humans only, the skeletons as deep raiders, one map opted in. It can be played and judged for fun before anything expensive is built.

| Step    | Content                                                                                                                                                                                                                                              | Size |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| **U.0** | Asset check on the real files: Quaternius _Ultimate Monsters_ (dragon clips, a flight clip, cave creatures), cave and lair props in the Hexagon pack. Decide the open questions in B.10. No code.                                                    | S    |
| **U.1** | Mine depth in the sim and the UI: `deepenMine` / `cancelDeepen`, finite levels per map, miner output and food per level, mine panel, level props on the mine, two technologies. Tests. **Browser review.** Useful on its own, even without the rest. | M    |
| **U.2** | Rumble: accumulate, decay, thresholds as mission conditions, public world level in views, omen meter, shake and dust, alerts. View tests for hidden Rumble. **Browser review.**                                                                      | S–M  |
| **U.3** | Cave mouths and deep raids: map data, the `caveRaid` action (reusing waves), targeted at the loudest digger. **Browser review.**                                                                                                                     | S    |
| **U.4** | The dragon, on foot: second character pipeline (shared with the Orcs), the lair, sleeping guard rule, the state machine, fire breath, hoard and the egg as a reward placeholder. Balance by hand. **Browser review.**                                | L    |
| **U.5** | Flying: straight movement, `canHit`, targeting, towers, AI strength, the raised draw with a shadow, picking. **Browser review.**                                                                                                                     | M–L  |
| **U.6** | AI: deepening by personality `greed`, Rumble awareness, threat response, hunting a hurt dragon. Tournaments.                                                                                                                                         | M    |
| **U.7** | Balance: tournaments on the opted-in map (match length, win rates by greed), tuning in data. Docs.                                                                                                                                                   | S–M  |
| (later) | Delve (model 2): pockets beyond the mountain ring, portals, a camera jump, a hero expedition with loot. Only if the core proves fun, and after multiplayer.                                                                                          | L    |

Sizes are relative to past milestones: S is about a tower-upgrade-sized step, M about the research-in-the-sim step (9.1), L about a full Phase 6b part such as heroes.

### B.10 Recommendation, and merging with 9c

**Recommendation:** build the concept as **abstract depth + Rumble + cave raids + a lair dragon** (model 3), and don't build a real underground layer. It fixes the mid-game gap from A.3 (a greed dial, a tension curve, a match accelerator) while keeping the living economy on screen, which is what makes the game feel like Settlers 5. The Warcraft 3 flavour (creeps, sleeping camps, a boss guarding a hoard) comes on top without taking over.

**How it fits with 9b and 9c.** The concept needs the same two foundations as 9c: faction-neutral AI (9b) and the second character pipeline (for the dragon and the Orcs). So it shouldn't be a separate phase next to 9c; it should be part of it:

1. **9b (unchanged):** faction data in the AI. The depth and Rumble managers are then written faction-neutral from the start.
2. **9c-A, "The Deep":** U.0–U.3. Human-only, no new characters: depth, Rumble, cave raids with skeletons. It can be played and reviewed before any new art comes in.
3. **9c-B, "What sleeps":** U.4–U.5. The second character pipeline (built here and reused by the Orcs), then the lair dragon, on foot first and then flying. Flying units are also what the dragon _unit_ needs later, so this is no detour.
4. **9c-C, "Orcs":** the playable faction with its own buildings, units and heroes, and its deep affinity as faction data. The AI plays it (U.6 is done here for both factions).
5. **9c-D, "Dragons as units":** the egg or unlock from a slain dragon becomes the top-tier unit, on the flying rules from 9c-B. U.7 balance covers both factions.
6. **Phase 10, multiplayer:** unchanged. The views already hide what must be hidden (B.7).

**Decisions the owner should make before 9c-A starts:**

1. Abstract depth (model 3) instead of a real underground layer: yes or no? (Recommended: yes.)
2. Finite deposits on opted-in maps: yes, or only richer deeper levels with infinite ore? (Recommended: finite, generous top level.)
3. Who the dragon targets: the loudest digger (recommended), the whole map, or the nearest settlement?
4. What the deep raiders are, at first and later: skeletons, then cave creatures (recommended), or neutral orc clans?
5. Mana from level III now, or richer ore until mana has a use? (Recommended: richer ore first, mana once heroes or magic research spend it.)
6. Is the delve (model 2) on the wish list at all, or out of scope for now? (Recommended: out of scope until after Phase 10.)
