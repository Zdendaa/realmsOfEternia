# Phase 9 plan: research and upgrades

**Approved 2026-11-28** with every recommendation and all four answers as recommended: the siege, stone walls and tower types are locked behind research; one Library per player with a queue of 3; buildings that change their look come later (option A); the church is the Library.

The goal is Settlers-style research. A new **Library** building researches technologies. Technologies unlock buildings, units and tower upgrades, and give stat upgrades to units and buildings. Computer players have the same locks and research through the same commands. The phase also includes a short asset check for building-upgrade visuals, the Orc faction and dragons (Phase 9c).

The roadmap entry for Phase 9 also asks for "three upgrade levels with visual architectural changes". That needs models we don't have, so this plan leaves it out and treats it as a separate decision (decision 12 and the asset check below).

## What exists today, and what is missing

- **`requires?: string` is already declared** on `BuildingDefinition` (`game-data/buildings/types.ts`) and `UnitDefinition` (`game-data/units/types.ts`), but nothing reads it yet.
- **The content to lock already exists.** The Siege Workshop with rams and catapults, Stone Walls and Stone Gates, and the tower upgrade chain (Wooden → Stone → Crossbow / Magic / Fire, through `upgradesTo` and `combat/upgrades.ts`). Phase 9 needs no new units or models to have something worth unlocking.
- **A model for "paid now, finishes later" already exists.** Tower upgrades (`startUpgrade`, `progressUpgrades`, cancel with a full refund, cost lost if the tower falls) and training queues (`GameState.training`) already work this way. Research can follow the same rules.
- **Stats are mostly read through a few functions.** `maxHealthOf` and `unitAttack` (`sim/heroes/heroes.ts`) already add hero levels on top of the base numbers. Armor is read through `combatOf(target.type)` in `fighting.ts`, `siege.ts` and `towerImpacts.ts`. Speed is read in `units/movement.ts`. Building health is read through `buildingHealthOf` (5 callers), and tower attacks through `BUILDINGS[type].tower`. The client's `UnitPanel` reads `combatOf` directly.
- **AI:** `nextInBuildOrder` already skips buildings it can't pay for in any way (`lacksSource`), so a "locked" skip fits in the same place. The training manager and the tower upgrade manager (`ai/military.ts`) choose from personality data.
- **Unused models in the local Hexagon FREE download** (`assets-incoming/x/hex/…`): `building_church`, `building_tavern`, `building_blacksmith`, `building_watermill`, `fence_stone_*`, wall corners, and props (`bucket_arrows`, `target`, `ladder`, `crate_open`…). The Library can use one of them, so it needs no download.
- **Mana** is in the stock bar, but nothing produces or spends it.

## Milestones

| #   | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Status    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 9.1 | **Research in the sim:** `TECHNOLOGIES` data in game-data, `GameState.research` per player, `startResearch` / `cancelResearch` commands (parsed, validated, issuer attached), progress per tick, the Library building (data and a placeholder look), `startingResearch` in map/mission data. Unit tests (rules, cancel, Library lost, determinism)                                                                                                                                    | ✅ Done   |
| 9.2 | **Locks and the Library UI:** `requires` enforced for placement, training and tower upgrades. The existing content is locked behind the first technologies. The Library model (church) is packed and in use. Library panel (list grouped by branch: done / available / locked with reason / progress bar with Cancel). Locked entries in the build menu, training buttons and tower panel are greyed out with "Requires Engineering". A "Research complete" toast. **Browser review** | ✅ Done   |
| 9.3 | **Stat upgrades:** a modifier system (decision 6), hooked into health, damage, armor, range, cooldown, speed, building/tower health and tower attack, plus a few economy timings. About 12 tiered technologies. Panels show base and bonus ("Damage 12 +2"). Tests for every hook; tick time measured before and after                                                                                                                                                                | ✅ Done   |
| 9.4 | **AI research:** a research manager driven by a per-personality research order; the build order, training and tower upgrades respect locks and research what they need. A `research` switch in the AI.7 overrides. The AI inspector shows research. Headless tests: each personality reaches its key technologies by set times                                                                                                                                                        | ✅ Done   |
| 9.5 | **Balance and performance:** re-run the AI.6 tournaments (also the open Aggressive result), tune costs and times. Check that the prototype map's 8-minute wave can still be beaten, and measure tick time with 3 AIs. **Browser review**                                                                                                                                                                                                                                              | In review |

9.1 has no visible change and is kept separate because it adds a new kind of state and two commands that everything else builds on. 9.2 locks content that works today, so it comes with its UI in the same step and the game never has locks you can't see the reason for.

## Key decisions (recommendation for each)

### 1. Research is per player; the Library is only where it happens ✅ recommended

A finished technology belongs to the player (`GameState.research[player].done`), not to the building. Losing the Library stops new research until it is rebuilt, but everything already learned stays (as in The Settlers). This matches how players think about a tech tree, and it keeps the stat lookup independent of which buildings are standing.

### 2. One Library per player, one research at a time, a queue of 3 ✅ recommended

Research runs one after another in the Library, with up to 3 queued (like training, which queues 5). Every item is paid when it is queued, and cancelling refunds it in full. If the Library falls, the item in progress and the queue are lost, the same rule as a tower that falls during an upgrade.

Why not several Libraries for parallel research: it rewards whoever has the most stone instead of whoever chooses well, and it makes the AI and the UI more complicated. It needs a new `maxPerPlayer` on buildings (units already have one), which the placement check enforces ("You already have a Library").

### 3. Data: a `TECHNOLOGIES` table in game-data ✅ recommended

```ts
{
  id: 'engineering',
  name: 'Engineering',
  description: 'Siege engines: unlocks the Siege Workshop and battering rams.',
  branch: 'military',          // panel grouping: military | defense | economy
  cost: { wood: 10, iron: 2, gold: 3 },
  researchTime: 50,            // seconds
  requires: ['masonry'],       // other technologies (all needed); absent = none
  effects: [],                 // stat modifiers (decision 6); unlocks are not listed here
}
```

An unlock is written on the unlocked thing, with the `requires` field that already exists: `siegeWorkshop.requires = 'engineering'`, `catapult.requires = 'ballistics'`, `crossbowTower.requires = 'mechanics'`. One source of truth, so a building can't be "unlocked" from two places that disagree. The Library panel lists "Unlocks: …" by searching that field in reverse. `requires` stays a single id on buildings and units, and technologies chain through their own `requires` list. Everything uses `as const satisfies`, and a game-data test checks that every id points to something that exists and that the tree has no loops.

### 4. State and commands ✅ recommended

`GameState.research: Record<PlayerId, { done: readonly TechId[]; queue: readonly { tech; readyAt; startedAt }[] }>`. It changes only when research is queued, cancelled or finished, so it adds nothing to the per-tick copy cost. Commands `startResearch { buildingId, tech }` and `cancelResearch { buildingId, index }` follow the `trainUnit` / `cancelTraining` pattern, and `parseCommand` validates untrusted input. It is plain serializable data, ready for the Phase 10 server.

`startingResearch` on the map or mission (by seat) lets a scenario begin with technologies already done. Tests use the same option to unlock everything for the existing combat and AI tests, so they don't all need rewriting.

### 5. Lock existing content behind the first technologies ✅ recommended (gameplay decision: please confirm)

Otherwise the first tree only has stat upgrades, and Settlers-style unlocking (the point of the phase) has nothing to unlock. The proposed tree. Numbers are first guesses for 9.5 to tune:

| Technology     | Needs       | Unlocks / does                               | Cost (first guess)      | Time |
| -------------- | ----------- | -------------------------------------------- | ----------------------- | ---- |
| Masonry        | –           | Stone Wall, Stone Gate, Wooden → Stone tower | stone 8, gold 2         | 40 s |
| Engineering    | –           | Siege Workshop, battering ram                | wood 10, iron 2, gold 3 | 50 s |
| Ballistics     | Engineering | Catapult                                     | wood 8, iron 4, gold 4  | 50 s |
| Mechanics      | Masonry     | Crossbow Tower                               | wood 6, iron 4, gold 3  | 45 s |
| Arcane Studies | Masonry     | Magic Tower                                  | stone 6, gold 8         | 45 s |
| Alchemy        | Masonry     | Fire Tower                                   | wood 6, iron 3, gold 4  | 45 s |

Not locked: the economy buildings, barracks, archery range, swordsmen, spearmen, archers, palisades and the wooden tower. The early game and the 8-minute skeleton wave stay as they are today. Gold and iron costs make the Library a mid-game choice: you need a mine (and its camp cleared) first.

### 6. Stat upgrades: per-player modifiers resolved through a few functions ✅ recommended

An effect is `{ stat, amount, op: 'add' | 'mul', target }`. `target` selects unit kinds, an armor class (`infantry`, `ranged`, `siege`) or a building group (`tower`, `wall`, `building`). Supported stats: `health`, `damage`, `armor`, `range`, `cooldown`, `speed`, `buildingHealth`, `towerDamage`, `towerRange`, plus economy timings (`harvestSeconds`, `growSeconds`, `trainTime`). Additions are applied before multiplications, in a fixed order, so the result is deterministic.

How it is wired:

- A pure function `statsFor(research, owner, kind)` (and `buildingStatsFor`) in `@roe/sim` returns the effective numbers. It is memoized by the research record's identity: state is immutable, so the table is rebuilt only when a technology finishes, and hot combat loops do a lookup instead of recomputing.
- `maxHealthOf` and `unitAttack` get the bonus on top of the hero levels. The `combatOf(target.type)` armor reads, movement speed, `buildingHealthOf` and the tower attack read in `towers.ts` move to the resolver. The client's `UnitPanel` and tower panel use the same exported function, so the UI can't disagree with the sim.
- Monsters have no research, so skeletons and camps are unaffected.
- **Health upgrades affect units already alive:** full health and current health both rise by the bonus, the same rule as a hero levelling up today. Buildings store damage taken, not health left, so a higher maximum raises their current health automatically.

Proposed upgrades (tiers need the previous tier). Every one changes a number on an existing model, so no new assets are needed:

| Upgrade            | Tiers | Effect per tier                             |
| ------------------ | ----- | ------------------------------------------- |
| Forged Blades      | I–III | swordsman and spearman damage +1            |
| Chain Mail         | I–III | infantry armor +1                           |
| Fletching          | I–II  | archer damage +1; II also +1 range          |
| Drill              | I     | training time −15%                          |
| Reinforced Masonry | I–II  | buildings +15% health, walls and gates +25% |
| Tower Garrison     | I–II  | tower damage +15%                           |
| Sharp Axes         | I     | chopping (serfs and woodcutters) −20% time  |
| Crop Rotation      | I     | field growing −20% time                     |

Tiers II and III need Masonry or Engineering first, so the military tree and the stat tree are linked and you can't skip straight to the strongest bonuses.

### 7. Locked things are shown greyed out, not hidden ✅ recommended

The construction menu, training buttons and tower upgrade buttons show locked entries disabled, with "Requires Engineering" (and the cost of the missing technology on hover). That is how a player finds the tree. Hiding them would make a Siege Workshop that existed yesterday disappear without explanation. The sim rejects a locked command with a new issue, `locked`, so a modified client gets the same answer.

### 8. The AI researches from a per-personality research order ✅ recommended

- `personality.research: TechId[]`, most important first: Defensive takes Masonry → Mechanics/Arcane → Reinforced Masonry; Aggressive takes Forged Blades → Engineering → Drill; Balanced mixes them. A new `ai/research.ts` manager proposes `startResearch` when the budget and `sparing` allow, like the tower upgrade manager.
- Locks are part of the decision, not a cheat: `nextInBuildOrder` skips a locked building and pushes its technology to the front of the research order. Training skips locked kinds (the siege mix waits for Ballistics). The tower upgrade path asks for its technology. The Library itself goes into each build order, after the first mine.
- Difficulty uses the existing knobs (budget, build pause). There is no free research on Hard; the no-resource-cheats rule from AI.6 stays.
- The AI.7 overrides get a `research` behavior switch, and `startingResearch` per seat lets a mission hand an AI a head start.

### 9. Library model: the Hexagon pack's church, at pack scale ✅ recommended

It is already in the local download (`building_church_yellow.gltf`). It is packed with `scripts/gltf-to-glb.mjs` and copied in like the other Hexagon models, and it gets the owner's roof color through the atlas cell. If it reads too much like a church, the alternative is the tavern with a few props (`crate_open`, `ladder`) arranged as a scholar's yard using the existing `parts` system. I'll compare both in the 9.2 browser review.

### 10. Costs use existing resources; mana stays unused ✅ recommended

Research costs wood, stone, iron and gold. Mana has no producer, and giving it one (a shrine, a mage tower) is a design question for the faction work, not something to squeeze into this phase.

### 11. Testing ✅ recommended

Sim unit tests for: locks (placement, training, tower upgrade, all with the `locked` issue); queue, cancel and refund; the Library lost mid-research; `maxPerPlayer`; every modifier hook (health, damage, armor, range, speed, building and tower stats, economy timings); determinism (same seed, same research timings). A game-data test checks the tree (ids, no loops, every unlocked thing reachable). AI headless tests check each personality's key technologies by set times. Tournaments are re-run in 9.5. Tick time is measured before and after 9.3, since the resolver sits in the combat hot path.

### 12. Building levels with new looks: not in this phase ✅ recommended (please confirm)

Visible level 2/3 buildings need models that match the KayKit style (see the asset check). Options:

- **A. Leave them out of Phase 9** (recommended) and add them as their own step once the art question is settled. The research and stat systems don't depend on them.
- **B. A cheap interim in Phase 9:** levels shown with props we already have (banners, stone fence ring, crates) through `parts`. It works, but it is the kind of temporary look that tends to become permanent.
- **C. Buy the Hexagon EXTRA tier now** and do real levels as 9.6 (see below).

## Asset check (for building upgrades, Orcs and dragons)

All three sources below are CC0. I checked the descriptions online on 2026-11-28 but haven't opened the downloads, so the contents have to be confirmed when the files are in `assets-incoming/`.

| Need                    | Best candidate                                                                                                                                                                  | Fit                                                                                                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Library                 | **Hexagon FREE (already downloaded):** church, tavern, blacksmith                                                                                                               | Same style and atlas as all our buildings. Nothing to download.                                                                                                                                                                                           |
| Building upgrade levels | **KayKit Medieval Hexagon Pack, EXTRA tier** (itch.io, paid: $9.99 or more, still CC0): "150+ extra assets", new buildings, vehicles, units, **horses**, 3 alternative textures | Same artist, style and atlas: the only option that wouldn't clash. The horses would also unblock the deferred cavalry (6b.7). The exact building list isn't on the public page, so check the purchase page's file list before buying.                     |
| (alternatives)          | Quaternius Medieval Village MegaKit (free Standard tier, 300+ modular pieces); Kenney Fantasy Town Kit                                                                          | Free, but a different look (Quaternius is more detailed, Kenney flatter and smaller-scale) next to Hexagon buildings. Fine for experiments, not my recommendation for the main buildings.                                                                 |
| Orc units               | **Quaternius Ultimate Monsters** (free, glTF, 50 animated monsters; the bundle lists "Orc" and "Orc Enemy")                                                                     | Low-poly flat color, close enough to KayKit. Its own rig and animations, not KayKit Rig_Medium, so it needs a second character pipeline, which is a 9b/9c task. Only two orc models, so the different orc unit types need size, tint and weapon variants. |
| Orc buildings           | No CC0 orc architecture pack found                                                                                                                                              | An open question for 9c: Hexagon buildings retinted with spiky/bone props, Quaternius MegaKit pieces, or a paid pack. To be decided in the 9c plan.                                                                                                       |
| Dragons                 | **Quaternius Ultimate Monsters**: "Dragon" and "Dragon Evolved"                                                                                                                 | Two growth stages fit "late-game unit or special unlock". Still to confirm: a flying animation (flying units are new for the sim and the camera).                                                                                                         |

**What you would download (only when we start the phase that uses it):**

1. **Now / for Phase 9:** nothing. The Library uses the church from the Hexagon FREE zip that is already in `assets-incoming/`.
2. **For 9c (Orcs and dragons):** Quaternius _Ultimate Monsters_, glTF version, from quaternius.com/packs/ultimatemonsters.html. Put the zip in `assets-incoming/` (not `~/Downloads`, which macOS blocks for me).
3. **Optional, only if you choose option C in decision 12:** KayKit _Medieval Hexagon Pack_ EXTRA tier from kaylousberg.itch.io/kaykit-medieval-hexagon. It is paid, and you would buy it yourself.

## As built

### 9.1: research in the simulation

As planned. Research lives in `GameState.research` (per player: `done`, `queue`, `readyAt`), with `startResearch` / `cancelResearch`. A technology can be queued when what it needs is researched **or queued ahead of it**; cancelling one also cancels (and refunds) the later ones that need it. Buildings got `maxPerPlayer` (the Library: 1, sites included; issue `limitReached`) and `researches`. Start slots can carry `research`, and `createInitialState` / `createMatch` take `research` for every player (used by tests). 12 sim tests.

### 9.2: locks and the Library UI

- `requires` on the Siege Workshop, ram (Engineering), catapult (Ballistics), Stone Wall, Stone Gate, Stone Tower (Masonry), Crossbow (Mechanics), Magic (Arcane Studies) and Fire Tower (Alchemy). The rules refuse locked placements, wall lines, gates, training and tower upgrades with `locked`.
- **Computer players respect the locks** (build order, training, tower upgrades, walls skip what is locked), but don't research yet: that is still 9.4. Their own research is in the AI's knowledge (`AiKnowledge.research`, from a `research` field in the fog-filtered `PlayerView`, own player only).
- Client: `ui/research/` (`LibraryPanel`, `LockNote`, `ResearchToast`, `useResearched`). Locked entries are greyed out with what they need; the placement ghost says "Requires Masonry".
- **A bug found on the way:** a unit's `movement.bestDistance` was `Infinity`, which JSON turns into `null`, so a state loaded from JSON (a save, or later the network) moved some units differently. It is now `null` until the first step of a route. The AI restart test found it once the war in it changed.
- Tests: 5 more for the locks, 1 for the AI without research.

### 9.3: stat upgrades

As planned in decision 6, with these details:

- **15 technologies** (the 8 upgrades of the table, tier by tier), each with a `series` for the Library to show as one row. Tier II of the military series needs Engineering, tier II of the defense series needs Masonry; tier III needs only tier II (which already needed Engineering). Chain Mail includes the Commander (infantry).
- The stat names are `chopTime` and `growTime` for the economy. `health`, `cooldown`, `speed` and `towerRange` are hooked and tested with effects added by the test, though no technology uses them yet.
- **Timings fixed at the start:** the training queue records `startedAt` and a field `sownAt`, so finishing Drill or Crop Rotation midway doesn't make progress jump backwards.
- Building health upgrades also make repairs cheaper per point (a repair is priced by the share of full health). Breaching still compares walls by their plain health.
- **A rounding bug found by a test:** 3 s of chopping × 0.8 came to 24.000000000000004 ticks, so a serf needed 25. Work time now rounds to whole ticks, as training and growing do.
- Tests that use research only to unlock content now use `UNLOCKS` (test fixtures), so upgrades don't change their balance. 21 new tests cover the data, the lookups and every hook.

**Tick time** (`research/statsPerf.test.ts`, Apple M1 Pro, three runs each, before and after the change):

| Workload                               | Before (mean) | After (mean) |
| -------------------------------------- | ------------- | ------------ |
| 150 v 150 with towers, no research     | 0.35–0.36 ms  | 0.33–0.34 ms |
| 150 v 150 with towers, everything done | (no effects)  | 0.33–0.34 ms |
| 12 minutes with three computer players | 1.28–1.31 ms  | 1.22–1.23 ms |
| 120 v 120 with six heroes (heroPerf)   | 0.24–0.26 ms  | 0.23–0.24 ms |

p99 stayed about 1.6–1.7 ms in the big battle. The differences are within run-to-run noise. Without research the battle and the three-player match end in **exactly the same state** as before the change (same fingerprint).

### 9.4: AI research

As planned in decision 8 (`ai/research.ts`), with these decisions made on the way:

- **The Library waits for a gold mine.** Listing it after the mine in the build order wasn't enough: a mine is skipped while its deposit is guarded, so the Library went up around minute 5 and spent the starting gold, which pays for the archers who clear that camp.
- **Saving up:** without it, training spends iron and gold as they arrive and research would never happen. While the AI saves for a technology, training leaves its price in the stock and serfs gather toward it. It first wants its opening army (5 soldiers) and doesn't research while attacked. The difficulty's build pause also separates two researches.
- **Defensive's tower target is the Crossbow Tower** (it was the Stone Tower, which would leave the planned Mechanics research unused). Upgrades go one step at a time along the way; it begins one tower.
- **A starvation found in the browser check:** tower upgrades waited for research savings like training does, and since the AI is always saving for something, Defensive never built its Crossbow Tower. Upgrades now ignore research savings (a test covers it and fails with the old rule).
- Overrides got the `research` switch; `SeatSetup.research` gives a seat a head start (unknown ids are refused). The personality comparison no longer starts with everything researched; it moved to seed 11, because on seed 5 Defensive is now beaten at about minute 17, too early to compare what each builds.
- Tests: 18 in `ai/research.test.ts`, one of them a Hard match with the three personalities (Balanced: Engineering by minute 22, Ballistics by 25; Aggressive: Chain Mail by 23, Drill by 25; Defensive: Masonry by 22, Mechanics by 24; every technology ordered and paid, no refused command).

**Measured** (headless, 3 seeds, three computer players each; taken before the tower upgrade fix): on Normal and Hard the Library stands at minute 13–18 and 7–10 technologies are done by minute 30 (fewer for those who lost); army sizes at minute 20 are about as before. On Easy, one player in nine built a Library within 30 minutes. The three-player benchmark match takes 1.32 ms a tick (1.22 before; it is a different match now, so only roughly comparable). The battle benchmarks are unchanged.

### 9.5: balance

**What changed**

- **AI research no longer saves up** (decided 2026-11-28; it changes 9.4). With everything else equal, a Balanced player's own research lost it matches against Defensive. Compared over 48 matches each (Balanced wins–losses against Defensive on Hard, only Balanced researching): 9.4's rule 11–34; research only with an army of 75% of the limit 25–21, but Hard players then began around minute 31 or never; the same capped at 20 soldiers 12–31 (the gain came from researching late, not from the army); **never saving up 20–24**, with research still starting on time; saving up only with a strong army 17–25. The rule that holds a tower upgrade back for research savings went with it.
- **Tower Garrison** +15% → +10% per tier; **Reinforced Masonry** buildings +15% → +10%, walls and gates +25% → +15%. They were the part of Defensive's research that mattered (crossbow towers made no difference).
- **Easy** builds on 2 sites with 3 builders, like Normal (was 1 and 2). A serf carries one unit a trip, so a distant mine took Easy 4–5 minutes while everything else waited. Over 18 players in 30 minutes: gold mine 11 → 17, Library 2 → 15. It keeps its slow thinking, its pause between buildings, its small army and its late attacks.
- **Economy upgrades,** measured over 15 minutes: Sharp Axes added about 2% wood and Crop Rotation 10% grain. Sharp Axes: chop time −20% → −50% (about +5%), cost 6 wood 2 iron → 4 wood 1 iron, 35 → 30 s. Crop Rotation: growing time −20% → −30% (about +14%).
- **Unchanged:** gold prices and research times. Halving the gold on upgrades made no measurable difference. 24-match comparisons proved too noisy to tune on; decisions above used 48.
- Tournament tool: single pairings (`pair:…`) and per-side overrides. The personality test asks Defensive for 2 more towers than Balanced (was 3), and the 9.4 milestone tests now only check each personality's first steps (Defensive's are unchanged).

**Final tournaments** (the AI.6 sets and seeds; wins, the rest unfinished at 45 minutes; no command refused). "Before" is the 9.4 code, measured first:

| Pairing (24 matches)           | AI.6  | Before | After |
| ------------------------------ | ----- | ------ | ----- |
| Hard – Easy                    | 24–0  | 23–0   | 21–1  |
| Hard – Normal                  | 15–6  | 16–4   | 18–3  |
| Normal – Easy                  | 18–0  | 20–0   | 17–0  |
| Normal: Balanced – Aggressive  | 21–3  | 18–5   | 20–3  |
| Normal: Balanced – Defensive   | 10–10 | 9–8    | 5–6   |
| Normal: Aggressive – Defensive | 3–19  | 3–18   | 4–18  |
| Hard: Balanced – Aggressive    | 8–16  | 8–16   | 10–14 |
| Hard: Balanced – Defensive     | 11–11 | 0–21   | 7–14  |
| Hard: Aggressive – Defensive   | 4–19  | 4–17   | 3–15  |

| Matches with a winner         | AI.6     | Before   | After    |
| ----------------------------- | -------- | -------- | -------- |
| Mirrors, Easy / Normal / Hard | 15/16/24 | 14/18/19 | 16/15/22 |
| Four players (24)             | 7        | 12       | 13       |

Aggressive loses to Defensive with research switched off for both too (3–20), so that is not research's doing. What remains is listed in [status.md](status.md#open-balance-items).

**Skeleton wave:** unchanged. With the heroes, 3 swordsmen and 4 archers beat it in 9 of 9 fights (the heroes alone 1 of 9). A computer player in the player's place on the prototype map, with only its real economy, won all 24 Normal and Hard runs, the same results as before. Easy: 7 won, 3 lost, 2 unfinished (before: 8, 2, 2); the losses are Easy Defensive.

**Tick time** (Apple M1 Pro): 150 v 150 with towers 0.32–0.34 ms (0.33–0.34 in 9.3); 12 minutes with three computer players 1.22–1.24 ms. In the tournaments the mean was about 1 ms in duels and 2.2 ms with four players; the slowest single tick was 217 ms in one two-player match and 67 ms in the four-player set (8 matches ran at once, so these maxima aren't comparable with single-run measurements).

## Out of scope

Building levels with new looks (decision 12); new unit types; mana production; Orc and dragon content (9c); the AI hardcoding audit (9b, though 9.4 adds no new human-only assumptions); research sharing between allies.

## Questions for approval

1. Lock the existing siege, stone walls and tower specializations behind research (decision 5)? Recommended: yes.
2. One Library per player with a queue of 3 (decision 2)? Recommended: yes.
3. Building levels with new looks: A (later), B (interim props) or C (buy Hexagon EXTRA)? Recommended: A, and then C when we get there.
4. The church as the Library (decision 9)? Recommended: yes, compared against the tavern in the 9.2 review.
