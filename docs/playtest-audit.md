# Playtest audit (2026-12-13)

Audit only, no gameplay or code changes. Three parts: **(1)** can everything be reached through the UI, **(2)** is it fun and sticky, **(3)** what to change first.

## What this is based on, and how far to trust it

| Evidence                  | What it is                                                                                                                                                                                                                                                                                             | Limits                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static reachability check | A throwaway vitest walked `FACTIONS`, `BUILDINGS`, `UNITS`, `TECHNOLOGIES`, `HEROES` and listed who trains/unlocks what                                                                                                                                                                                | Data only; the throwaway test was deleted                                                                                                                |
| UI path check             | In the real client (headless Chrome, muted) the faction's buildings were put into the store as finished, selected one by one, and the tiles in the DOM were read (names, `is-locked`, `is-disabled`)                                                                                                   | Buildings were inserted into the store, not built through placement; no screenshots, so **nothing visual was judged**                                    |
| Tournaments               | `node scripts/tournament.mjs …` (in `packages/sim`), Normal AI vs AI, 6 seeds from both corners = 12 matches per set, 45 min limit. Sets: Human–Orc balanced / aggressive / defensive, Human mirror, Orc mirror (Four Corners); Human–Orc balanced on Shrine Isles and The Deep; `difficulty`; `crowd` | AI vs AI, never a person. Small samples (8–18 matches per number)                                                                                        |
| Timeline sampling         | A throwaway vitest played 40 more matches (5 pairings × 4 seeds × both corners, Normal, Four Corners) and sampled both sides once a game minute: soldiers by kind, strength, stock, hero levels, kills                                                                                                 | Same limits. "Kills" include skeleton-camp kills, so minutes 0–10 are mostly camps                                                                       |
| Scripted play-through     | A bot in the page played the local seat through the real command path (`dispatch` → `validateCommand` → `advance`, not mouse clicks): Human and Orc, Normal AI opponent, seed 3                                                                                                                        | One seed per faction. The bot is naive (details below). **Its two defeats say nothing about balance**; only the structural blockers it hit are used here |

I did not play it by hand and cannot measure "fun". Part 2 is a reading of the evidence, not a verdict.

---

## 1. Playability

### 1.1 Every unit, hero and building: where it comes from

**Humans** (10 units, 25 buildings, 21 technologies)

| Unit                | Source                                                                                | Gate                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Serf                | Town Hall, "Recruit serf" button                                                      | housing, 2 food                                                                            |
| Worker              | Arrives with its production building (field, mill, bakery, lumbermill, quarry, mines) | the building                                                                               |
| Swordsman, Spearman | Barracks                                                                              | none                                                                                       |
| Archer              | Archery Range                                                                         | none                                                                                       |
| Battering Ram       | Siege Workshop                                                                        | Engineering                                                                                |
| Catapult            | Siege Workshop                                                                        | Ballistics (needs Engineering)                                                             |
| Commander, Archmage | **Given by the map at the start; no building trains them**                            | —                                                                                          |
| **Pathfinder**      | **No source at all**: no map hands it out, nothing trains it                          | **unreachable** (its three abilities, Eagle Eye, Volley, Sapper Charge, can never be used) |

**Orcs** (10 units, 16 buildings, 8 own technologies plus the 2 shared siege unlocks)

| Unit                     | Source                                                | Gate                                                         |
| ------------------------ | ----------------------------------------------------- | ------------------------------------------------------------ |
| Peon / Peon worker       | Great Hall "Recruit peon" / arrives with its building | housing, 1 food                                              |
| Grunt, Axethrower, Brute | Warcamp                                               | none                                                         |
| Wyvern                   | Wyvern Roost                                          | Wyvern Taming (needs Clubs II ← Clubs I); Roost limited to 1 |
| Ram, Catapult            | Siege Workshop                                        | Engineering / Ballistics                                     |
| Warchief, Shaman         | Given by the map at the start                         | —                                                            |

Everything else checks out: every other unit and every building has a source; the construction menu (a serf or peon selected) lists every building of the faction, with locked tiles for what a technology still unlocks; every technology's prerequisites are in the same faction's Library, so there is **no dead-end technology**. Every hero ability is reachable by level (1, 3, 5) except the Pathfinder's.

### 1.2 Dead ends and defects found

1. **Pathfinder: no way to get one.** A hero type, three abilities, an icon, a sound set and no way into a match. (Orcs have no third hero either, `heroC: null`.)
2. **Heroes can only come from the map.** There is no building, no hire, no choice. Losing one is recoverable (free revive at the grave with an own unit near it, 30 s), so this is not a blocker, but it means a faction's hero roster is not a decision the player ever makes.
3. **Orc Wooden Tower shows an "Upgrade → Stone Tower" tile that can never unlock.** Verified in the DOM: the tile is `[LOCKED]`. Stone Tower needs Masonry; Orcs cannot research Masonry (not in their Library). A permanent dead-end tile on a defensive building.
4. **Recruit check uses the Human serf's price for every faction.** `checkRecruit` tests `UNITS.serf.cost` (2 food) while `recruitSerf` charges the real unit (Peon: 1 food). An Orc with exactly 1 food is refused although the Peon costs 1. Small, but the button says "not enough" when there is enough.
5. **Hidden prerequisite.** Forged Blades II, Chain Mail II and Fletching II all require Engineering (the siege technology). A player who never wants siege cannot get tier II weapons; nothing in the name suggests it.
6. **Orc Library is thin:** 8 own technologies plus the two shared siege unlocks (Human: 21). Orcs have no economy or defence branch.

### 1.3 Play-through: blockers, confusing UI, idle states, dead time

What the bot saw. Facts that come from the game rather than from the bot's clumsiness are marked **(game)**.

**Opening, both factions**

- **(game)** The start village is pre-built, and the 5 serfs/peons start **idle** (task `idle`). Nothing says "send them to chop". There is no tutorial, objective text or first-minute hint in a skirmish (searched the client: only a Controls page lists keys).
- **(game)** I found **no idle-worker indicator, count or hotkey** in the HUD (the only "idle serfs" logic is inside the repair panel). With 14+ serfs this is the classic RTS papercut.
- **(game, Humans)** The village has a mill and two fields but **no bakery**, so flour piles up and food does not grow: in one run flour reached 39 by minute 10 while food sat at 2. Recruiting 9 serfs at 2 food each also drains the starting 20 food by minute 1. Nothing warns the player.

**Humans: the iron/gold wall**

- **(game)** Every Human soldier costs iron or gold (Swordsman 3f 2i 1g, Spearman 2f 1i 2w, Archer 2f 3w 1g). A match starts with **5 gold and 0 iron**. Both ores sit under skeleton camps ~53 units from the Town Hall (gold: 13 skeletons, iron: 9). A player who builds Barracks and Range as in any RTS trains **5 archers and then stops**.
- Run 1 (no camp attempt until 7 soldiers, which never came): both military buildings idle for **983 of ~1,140 seconds**, with wood 355 and food 128 piling up. Defeated at 19.1 min.
- Run 2 (attack the camps with 4 archers + 2 level-1 heroes at 2.9 min): the iron mine was placed at 5.4 min, so the iron camp fell, but **both heroes were dead by minute 5** (the bot did not revive them), the gold camp was never cleared, and stone starved (a quarry placed with no rocks nearby, a bot siting flaw). Defeated at 18.4 min.
- So the way out exists, but it is **an unmarked, costly detour** for a new player, and the failure mode is a silent stall. The Market is not a way round it: gold has a 10-per-trade cap and recovers 3 per minute.

**Orcs: the food wall**

- **(game)** Grunts (3f 2w) and Axethrowers (2f 2w) need no ore, so the Orc army starts at minute 1 and the bot had 3 soldiers by minute 3. But food is the only brake: with the 2 starting Boar Pens the stock was down to 2 at minute 3 and **0 from minute 5 to the end** (Warcamp idle 544 s), while 33 gold and 200+ wood sat unspent. A person would build more pens; the point is that nothing tells them.
- Both heroes were dead by minute 3 (camp fight) and revived late.

**Both runs lost to the Normal AI at ~18 min** (Human 19.1 and 18.4, Orc 18.1). I would not read balance into that (see the bot's limits), but note that a competent-looking build order that stalls on resources is punished by the first real attack at 10–18 min.

**Bot limits (so you can discount it):** it did not revive heroes, did not add food buildings or walls, sited the quarry without checking rocks, never used the Market, and used a fixed build order. Real play is better than this. It also ran through `dispatch`, so it did not exercise mouse placement, selection boxes, hotkeys or the camera.

**Not tested at all:** real mouse/keyboard play, placement preview, the minimap, save/load mid-match, the 4-player UI, and anything visual or audible.

---

## 2. Fun and stickiness

### 2.1 What the numbers say

All Normal difficulty, Four Corners unless stated. "Decided" = someone won within 45 minutes.

| Set (12 matches each)                | Decided  | Match length (median, range)            | Winners            |
| ------------------------------------ | -------- | --------------------------------------- | ------------------ |
| Human vs Orc, balanced               | 12/12    | 30.1 min (p10 27.6, p90 31.8, max 41.9) | Human 8, Orc 4     |
| Human vs Orc, aggressive             | 12/12    | **13.8 min** (12.5–22.1, max 30.1)      | Human 3, **Orc 9** |
| Human vs Orc, **defensive**          | **2/12** | 43 min (the other 10 hit the limit)     | Orc 2              |
| Human mirror, balanced               | 12/12    | 29.9 min                                | —                  |
| Orc mirror, balanced                 | 12/12    | 29.2 min                                | —                  |
| Human vs Orc, balanced, Shrine Isles | 11/12    | 33.1 min                                | Human 5, Orc 6     |
| Human vs Orc, balanced, The Deep     | **7/12** | 29.6 min                                | Human 6, Orc 1     |

Difficulty is well ordered (`difficulty` set, 18 matches per pairing): Hard beats Easy 17/17 decided, median 21.9 min; Normal beats Easy 14/14 decided; Hard vs Normal is 8–4 with 6 undecided.

**Four players.** `crowd`: 4-player free-for-all, **0 of 3 decided at Normal, 0 of 3 at Hard**; 2 v 2: 0/3 at Normal, 2/3 at Hard (median 41 min). The advertised 2–4-player game does not finish between computer players.

**Pacing** (timeline sample, 8 matches per pairing, Normal balanced, soldiers per player, heroes excluded):

| Minute       | 5   | 10  | 15  | 20  | 30  |
| ------------ | --- | --- | --- | --- | --- |
| Human vs Orc | 5   | 11  | 22  | 19  | 20  |
| Human mirror | 5   | 11  | 25  | 17  | 19  |
| Orc mirror   | 6   | 12  | 20  | 18  | 13  |

- **First player-versus-player attack is at minute ~16.7 (balanced), 9.8 (aggressive), 30.8 (defensive).** Before that the contact is with skeleton camps (≈44 kills a match in minutes 0–10) and the build-up. Against a defensive opponent, **minutes 10–20 had 1 kill in total**, then 202 in 20+.
- Armies are modest: peak ~29 soldiers (max 39–49), not the mass battles the RTS-scale rules aim at.
- Heroes reach level 3–5 by minute 20 (balanced); against a defensive opponent they sit at level 2.
- **Comebacks are common.** The strength lead changes 3.9 to 6.1 times per match; the leader at minute 20 goes on to win only 4/7 (Human–Orc), 5/8, 6/8 (mirrors). That keeps matches open (good) but could also mean a lead is not rewarded enough (unproven; n is small). The early leader at minute 12 won 1 of 8 Human–Orc matches, which I read as noise plus the Human/Orc strength curves differing, not a rule.
- **Army variety is narrow.** At minute 20 the average army in the Human mirror is 9.7 archers, 3.6 swordsmen, 3.1 spearmen; in the Orc mirror 8.1 axethrowers, 5.0 grunts, 3.7 brutes. **Siege is almost absent (0.1 to 0.8 rams per player) and wyverns are rare (0.4 to 0.8) even though the Roost stands at minute ~15.** The AI uses far less than the content offers; the game's depth is not being shown by its only measured players.
- **Corner bias.** In both mirrors the winner came from corner slot 0 only **2 of 12 (Human) and 3 of 12 (Orc)** times, although every seed is played from both corners (timeline sample: 2/8, 2/8). Human–Orc balanced: 4/12; aggressive: 7/12. Either the corner or the seat order gives an advantage. Cause unknown; it matters for fair 2–4-player play.
- Personalities swing the factions: aggressive favours Orcs 9–3, balanced favours Humans 8–4.

### 2.2 What is engaging

- **A varied core loop with real systems underneath:** a Settlers-style chain (field → mill → bakery, boars, ore under camps), fortifications, heroes with three abilities each and a free revive, a Market, technologies, the Shrine in the middle, caves.
- **Two factions that feel different on paper:** Humans are ore-gated and fragile early, Orcs are food-gated and can mass from minute 1; Orcs add fliers and a cheap mass army.
- **Matches stay open:** many lead changes, hero levelling that arrives by minute 15–20, matches that end in ~30 min at balanced pace.
- **Well-ordered difficulties** and **three maps** with different shapes.

### 2.3 What is boring, grindy or confusing

- **The first 15 minutes of a balanced match are mostly economy and waiting.** No contact with another player until ~16 min. In a person's hands that is a lot of idle time between decisions, and a new player has to find out what to do with no help.
- **A silent stall in the opening** (Human ore wall, Orc food wall): the failure looks like "nothing is happening", not like a problem the game points at.
- **Defensive play can stop the game.** 10 of 12 defensive Human–Orc matches ran to 45 min with no fighting between minutes 10 and 20; four-player matches never end; The Deep ends only 7 of 12 times. A person who turtles, or the AI that does, produces dead time, and nothing forces a decision.
- **Grind in the build-up:** every building and unit needs a serf-driven delivery loop; idle serfs are not surfaced; the chain to food has three buildings.
- **Little variety in what is fought with** (archers dominate; siege and air are rare in AI play), which reduces what "I'll try something else next time" can mean.
- **No reason to come back yet:** no campaign (Phase 12), no progression, no match history or replays, no objectives beyond "destroy the enemy", and the end screen shows four numbers (time, soldiers trained, enemies killed, buildings lost). No multiplayer yet (Phase 10).

### 2.4 What would make players want one more match

Not measurable here, but the evidence points at four levers: **(a)** a first five minutes that explains itself so the first match is not a stall; **(b)** a mid-game that forces decisions earlier (neutral objectives, pressure) so there is no 15-minute lull; **(c)** reasons to try a different army or faction (variety actually used, a hero choice); **(d)** an end screen and history that tell a story ("you lost the minute-14 fight; here is the timeline") and give something to beat.

---

## 3. Recommended changes, ranked

Impact = effect on a new player's first hours and on "one more match". Effort: S ≤ 1 day, M a few days, L a week or more.

| #   | Change                                                                                                                                                                                                                                                                                                                                                                           | Impact                         | Effort                       | Why                                                                                                                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Fix the opening resource walls.** Humans: starting iron/gold enough for a first squad of mixed soldiers, a smaller or weaker iron guard, and/or one soldier that needs neither (Spearman without iron). Orcs: a third Boar Pen at the start or cheaper Peon/food balance. Add the missing bakery to the Human start village or say so. Fix the recruit-cost check (1.2 no. 4). | High                           | **S** (data + one condition) | Every Human match starts with a hard stall and every Orc match with a starving Warcamp; both are invisible to the player. Re-run the tournament gate after.     |
| 2   | **Idle and warning UI plus a first-match guide.** An idle-worker count and hotkey, a "military building idle" and "food is 0 / housing full" warning, and a short non-blocking checklist for the first minutes (chop, bakery/boars, first soldier, clear the ore camp).                                                                                                          | High                           | **M**                        | Removes the silent stall as a failure mode and teaches the game without a campaign. All client-side; no sim change.                                             |
| 3   | **Pressure against stalemates.** Make the Shrine and neutral objectives pay earlier (data), make defensive AI attack by ~25 min, give 4-player AI a "go for the leader / weakest" rule, and consider a soft end condition (e.g. shrine-held countdown).                                                                                                                          | High                           | **M–L**                      | Defensive 2/12 decided, 4-player 0/6, The Deep 7/12 mean many matches never conclude, and minutes 10–20 can be empty. Measurable with the same tournament sets. |
| 4   | **Close the content dead ends.** Decide the Pathfinder (a hero building, a third start hero, or remove it), remove the Orc Stone Tower upgrade tile, surface the Engineering prerequisite on tier II technologies.                                                                                                                                                               | Medium                         | S                            | Items that look broken to a player; the Pathfinder question is a design decision for you.                                                                       |
| 5   | **Investigate the corner bias** (slot 0 wins 2/12 and 3/12 in mirrors).                                                                                                                                                                                                                                                                                                          | Medium (fairness, multiplayer) | S–M                          | Check terrain/route and AI seat order with a mirror from swapped corners and the AI inspector.                                                                  |
| 6   | **Make armies richer in play.** Teach the AI to use siege and fliers (and tune counters), and add one more unit role per faction or a third tier.                                                                                                                                                                                                                                | Medium–High                    | L                            | The AI is the only player measured, and it shows a narrow game; for people it is a content question.                                                            |
| 7   | **Give the end of a match more value.** Timeline graph of army and economy, key moments, history of past matches, simple replays or "beat your time" goals.                                                                                                                                                                                                                      | Medium (stickiness)            | M                            | Turns a loss into "one more try" and costs nothing in the sim (the timeline sampler exists as a throwaway).                                                     |
| 8   | **Balance by personality.** Orcs win aggressive 9–3, Humans win balanced 8–4, The Deep 6–1 for Humans.                                                                                                                                                                                                                                                                           | Low–Medium                     | S                            | Pure data tuning; do after 1, since 1 changes both curves.                                                                                                      |

### Recommended top three

1. **#1, the opening resource walls.** Cheapest change with the largest effect: today a new player's first ten minutes can end in a stall that looks like a bug. It also changes the balance numbers, so everything else should be measured after it.
2. **#2, idle and warning UI plus a first-match guide.** Even with #1 fixed, an RTS with no idle-serf finder and no first-minute guidance loses people before the interesting systems appear.
3. **#3, pressure against stalemates.** The strongest evidence in this audit: defensive Human–Orc matches (10 of 12), every 4-player match and 5 of 12 on The Deep never finish, and minutes 10–20 can hold no fighting at all. This is where "one more match" is won or lost for people who already know the opening.

#4 and #5 are small and can ride along with #1.

---

## Appendix: how to reproduce

```
cd packages/sim
node scripts/tournament.mjs faction:human:orc:normal:balanced:balanced --seeds 6 --limit 45 [--map shrine-isles|the-deep]
node scripts/tournament.mjs faction:human:orc:normal:aggressive:aggressive --seeds 6
node scripts/tournament.mjs faction:human:orc:normal:defensive:defensive --seeds 6
node scripts/tournament.mjs faction:human:human:normal:balanced:balanced --seeds 6   # and faction:orc:orc:…
node scripts/tournament.mjs crowd --seeds 3 ; node scripts/tournament.mjs difficulty --seeds 3
```

Each set took 30–90 s on 7 processes. The analysis scripts (win/slot/leader statistics), the timeline sampler, the DOM path check and the play-through bot were throwaway files in the session scratchpad and are **not** in the repo; say if you want them kept as `scripts/` tools.

Cleanup: the headless Chrome and the Vite server I started were killed; the dev server on port 5173 belongs to you and was left alone.

## Follow-up (2026-12-13)

- **Correction to 2.1:** the four-player free-for-all is slower, not stuck: in 5 of 6 matches two players were out by minute 28–37 and the last two did not finish within 45 minutes. See [stalemate-proposal.md](stalemate-proposal.md).
- **Done:** the opening fixes (f71e544), the idle-serf count, low-food banner and first-minutes guide (74053b6), and the removal of the Pathfinder (3b9b3ff). The village layout (bakery, third Boar Pen) was **not** changed: it is shared by all factions and maps and part of every saved world.
- **Same bot, same seed, before and after the opening fixes** (a person's seat now starts with the faction bonus; the bot's flaws are unchanged, so read it as a direction, not a result): Humans, military buildings idle 438 s → 151 s, 33 → 46 soldiers trained, defeat at 18.4 → 20.5 min; Orcs, 544 s → 270 s, 30 → 41 soldiers trained, defeat at 18.1 → 17.8 min. The Orc food still reaches 0 at minute 5 (the 15 food only delays it by about two minutes): a player has to build more Boar Pens, which the new warning and guide now say.
- **AI-versus-AI results are identical to the audit's** after each change (the Human bonus is only for a seat a person plays), including the tournament gate.
