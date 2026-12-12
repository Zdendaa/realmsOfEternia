# Air units: a Wyvern for the Orcs (the Humans keep only counters)

Status: **A.1 to A.5 done** (2026-12-13); A.6 (a last balance look) remains. Scope as you set it: **only the Orcs get a flier** (the Wyvern), a normal expensive trained unit, no egg, and the wild cave dragon stays wild. **The Humans get no air unit for now** (no Sky Dragon, no Aerie, no technology); they keep the counters they have: Archers, towers, and the heroes that can shoot. This replaces section 8 of [phase-9b-plan.md](phase-9b-plan.md). Earlier version of this plan: the Humans had a Sky Dragon as well; skipped on request.

## 1. What it is, in one paragraph

A late-game raider that ignores terrain and walls and is countered by ranged units and towers. It is not a siege engine (weak against buildings) and not a tank (modest health), so it punishes armies without archers, undefended workers and farms, and ranged units that stand away from their escort. The sim stays 2D: **flying is a movement and targeting rule, not a third dimension.** Height is cosmetic and lives in the client (`render/units/flight.ts`).

## 2. The Wyvern (first numbers; duels and tournaments tune them)

|                                                              | Orc **Wyvern** (`wyvern`)                                                                                                                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Role                                                         | Fast dive-bomber that hunts ranged units and workers                                                                                                         |
| Health / armor                                               | 420 / 2, armor class `air` (tuned from 320 in A.5)                                                                                                           |
| Speed (Archer 2.3)                                           | 4.0                                                                                                                                                          |
| Attack                                                       | Dive: melee, reach 0.8, damage 40 (34 before A.5), cooldown 1.8; bonus ×1.5 against `ranged` and `villager`, ×0.5 against buildings; it hits the ground only |
| Cost                                                         | wood 6, iron 8, gold 10 (no food: the Orcs' food is thin, and the first version with food 5 was never trained in a match); train time 60 s; at most 4        |
| Measured duels (flat map, one wyvern against idle defenders) | 4 Archers lose, 5 Archers win (2 left), 8 Archers win (7 left); 4 Axethrowers lose, 5 win (2 left), 6 win (3 left); Grunts cannot hurt it at all             |

## 3. Requirements

- **The Wyvern Roost** (`orcRoost`, a tall perch with skull poles, banners and a bone rack): wood 18, iron 6, gold 6, build time 90 s, one per player, trains only the Wyvern. It requires the technology below.
- **Wyvern Taming** (`wyvernTaming`, an Orc Library technology): wood 8, iron 6, gold 6, 60 s, behind Sharpened Clubs II (War Drums was dropped as a prerequisite in A.5: its food cost held the AI back), so it is a late unit.
- Housing: one place, like any unit. Lever, not now: a `housing` weight on `UnitDefinition`.

## 4. Flying rules in the sim (done in A.1 and A.2)

- **Data:** `UnitDefinition.flying`, armor class `air`, `AttackDefinition.air` (default: ranged attacks can hit air, melee cannot), `AbilityDefinition.groundOnly`. All optional, so every other unit and every old save is unchanged.
- **Movement:** a flier moves in a straight line (one waypoint, clamped to the map) with no path search, over walls, water and buildings; it passes through ground units; it stops at a cave's floor and throats (it may fly over the mountain); the sea-detour rule does not apply to it.
- **Who can hit it:** units whose attack can hit air (Archers, Axethrowers, the Archmage's bolt, the Pathfinder's crossbow, the Shaman's Lightning); arrow, crossbow and magic towers (the Fire Tower's burst and the Catapult's rock are ground-only, as is Stomp). Not Swordsmen, Spearmen, Grunts, Brutes, Rams, Catapults, walls. The attack command is refused (`cannotAttack`) when none of the units can hit the target.
- **Counters as data:** Archer ×1.5 and Axethrower ×1.3 against `air`, the Magic Tower ×1.5.
- Determinism and saves: no new state, only a new unit id; old saves load unchanged.

## 5. Counters, in one table

| Counter               | How                                                                                          |
| --------------------- | -------------------------------------------------------------------------------------------- |
| Archers / Axethrowers | `air` bonus ×1.5 / ×1.3                                                                      |
| Towers                | arrow and bolt towers shoot it; the Magic Tower ×1.5; the Orcs' only tower is the wooden one |
| Heroes                | Archmage, Pathfinder, Shaman can hit it; Commander and Warchief cannot                       |
| What does not work    | Swordsmen, Spearmen, Grunts, Brutes, rams, catapults, walls, Stomp                           |

## 6. Look (A.4; screenshots in [a4/](a4/))

Model options from the packs we have: the younger Quaternius **Dragon** (the cave's wild dragon is the Evolved model; same rig, clips Flying_Idle, Fast_Flying, Headbutt, Death) against the **Demon** (a horned bat-imp, but with a single clip, Flying_Idle). **Chosen: the Dragon**, smaller than the wild one (scale 0.62), in four dark skins (ash brown, slate, red-brown, grey) with the owner's color on one cell: it has a full set of clips (walk, dive, death) and reads as a wyvern. The Demon rendering is kept for comparison (`a4/alt-demon-row.png`); it would need its attack and death animations faked. Fly height with a slow bob and a shadow on the ground (the existing shadows), selection ring and picking on the ground point, health bar above it, a death that drops it to the ground. The Roost is the Hexagon tower in the orc tint with orc props. Sounds (wing beat loop, screech, dive) are on the missing-sounds list in phase-9b-plan.md, not wired to stand-ins; the sound plan is [sounds-orcs-air-plan.md](sounds-orcs-air-plan.md).

## 7. Balance levers (all data)

1. Cost, train time and cap (first knobs).
2. Health and armor; the `air` bonus of each ranged attack and tower (the main counter dial).
3. Dive damage and the bonuses against ranged units and workers.
4. Speed (raid reach) and sight.
5. The technology's and the Roost's cost and time.
6. Sea maps: a speed cap over water, or the flier avoiding open water (a rule, not data) if Shrine Isles proves broken.
7. Housing weight, only if needed.

## 8. How the computer players use it (A.5, done)

- **Orc AI, by role:** the personalities name the `airTraining` role in their build order (the Humans have none, so it drops out of theirs) and keep `air` fliers: aggressive 1, balanced 2, defensive 2. The AI researches Wyvern Taming (it is in every Orc research list and a locked build-order building pulls its technology forward), builds the Roost where its order says: right after the Library for the aggressive one, after the second tower for the balanced one, last for the defensive one. In tournaments the Roost stood at minute 15 (balanced), 15 (aggressive: the Library, iron and gold come late) and 24 to 31 (defensive); fliers peaked at 1 to 1.7 per match.
- **Pace:** fliers are part of the army but are ordered to the foot soldiers' center plus five units toward the goal, so they escort and do not race ahead (tested: with the escort a Wyvern stays within 15 units of the infantry over 25 s; without it, 49).
- **Human AI answers air (Normal and Hard, not Easy):** while it sees an enemy flier or remembers an enemy building that trains them, it makes sure it has at least two towers and one archery range first in its build order (`AI_RULES.airTowers`, `airRanges`), and doubles the ranged unit's training share where a building trains several kinds (the Orcs' Warcamp). It keeps no new state (a flier out of sight is forgotten; a Roost is remembered), so the human-only gate is untouched.
- **Never orders the impossible:** focus fire picks only foes some unit can hit and sends only those that can (A.4).

## 8b. Tournament results (A.5)

Human (Normal, balanced) against an Orc (Normal) of each personality, 12 matches per map (6 seeds, both corners), wins of the decided matches Human–Orc: balanced 8–4 (Four Corners), 5–6 (Shrine Isles), 6–1 (The Deep, 7 of 12 decided); aggressive 10–2, 8–3, 9–3; defensive 4–3 (7 of 12 decided), 2–10, 1–2 (3 of 12 decided). Zero refused commands. Without fliers (measured on Four Corners, and on Shrine Isles in an earlier run where the Roost came too late to matter): balanced 5–6, aggressive 9–2, defensive 4–4; balanced 6–6, aggressive 9–3. The differences are inside what 12 matches can show; the fliers did not change the balance noticeably. Tuning done in data: Wyvern cost without food and 420 hp, 40 damage; Wyvern Taming behind Clubs II only; `air` 1 for the aggressive personality (3 starved its ground army: 12–0 against it on Four Corners); `airRanges` 1 (2 pushed the balanced Orc to 10–2). The Deep's baseline without fliers was not measured.

## 9. Steps

| Step    | Content                                                                                       | State                                        |
| ------- | --------------------------------------------------------------------------------------------- | -------------------------------------------- |
| A.1     | Data only: `flying`, `air` class, `AttackDefinition.air`, ground-only splash and abilities    | done                                         |
| A.2     | Sim: straight flight, separation, targeting filters, towers, cave                             | done                                         |
| ~~A.3~~ | ~~Human Sky Dragon, Aerie, technology~~                                                       | **skipped (Humans get no air unit for now)** |
| A.4     | Orc Wyvern, Roost, technology, look spike, tests for the catapult, Stomp and the AI           | done, **review stop**                        |
| A.5     | AI: roles, shares, escort pace, anti-air response; tournaments Human vs Orc on all three maps | done                                         |
| A.6     | Balance by duels and tournaments; docs; the sound list updated                                | later                                        |

The human-only gate stays identical throughout (the Wyvern exists only for Orc players).

## 10. Decisions taken (from your answers)

1. Fliers cannot enter the cave. 2. All ranged attacks can hit air, melee cannot. 3. A new building per flier (the Roost). 4. A Dragon-rig model after a look spike (the Demon was compared and rejected: one animation). 5. One housing place per flier. 6. Fliers may cross water on Shrine Isles; judged in the tournament.
