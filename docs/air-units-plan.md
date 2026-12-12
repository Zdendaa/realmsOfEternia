# Air units: a Dragon for the Humans, a Wyvern for the Orcs

Status: **plan for review, nothing implemented.** Scope as you set it: one elite flying unit per faction, a normal (expensive) trained unit, no egg, and the wild cave dragon stays wild. This replaces section 8 of [phase-9b-plan.md](phase-9b-plan.md) (the egg and the owned wild dragon).

## 1. What it is, in one paragraph

A late-game raider that ignores terrain and walls and is countered by ranged units and towers. It is not a siege engine (weak against buildings) and not a tank (modest health), so it punishes archers-less armies, undefended workers and farms, and ranged units that stand away from their escort. The sim stays 2D: **flying is a movement and targeting rule, not a third dimension.** Height is cosmetic and lives in the client.

## 2. The units (first numbers, to be tuned by duel tests like the heroes')

|                    | Human **Sky Dragon** (`skyDragon`)                                                                                               | Orc **Wyvern** (`wyvern`)                                                                               |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Role               | Heavy: fire breath, splash, kills groups                                                                                         | Light: fast dive-bomber, hunts ranged units and workers                                                 |
| Health / armor     | 420 / 3                                                                                                                          | 320 / 2                                                                                                 |
| Speed (Archer 2.3) | 3.4                                                                                                                              | 4.0                                                                                                     |
| Attack             | Fire breath: ranged 7, damage 30, cooldown 2.2, splash 1.8, short burn (reuses the wild dragon's mechanism); hits ground and air | Dive: melee reach 0.8, damage 34, cooldown 1.8; hits ground only; bonus ×1.5 vs `ranged` and `villager` |
| Against buildings  | ×0.6 (a raider: it burns farms and mills, it does not take a keep)                                                               | ×0.5                                                                                                    |
| Cost               | food 6, iron 10, gold 12                                                                                                         | food 5, iron 8, gold 8                                                                                  |
| Train time / cap   | 75 s / 3 per player                                                                                                              | 60 s / 4 per player                                                                                     |
| Armor class        | new class `air`                                                                                                                  | `air`                                                                                                   |

For scale: about 8 Archers (food 16, wood 24, gold 8) beat a Sky Dragon, one Archer counts about 5.6 damage per second against it with the bonus below, and the dragon's splash kills a stack of Archers in two breaths if they are bunched. The Wyvern loses to 5 or 6 Axethrowers but runs down a lone Archer line.

## 3. Requirements

- **A building of its own** (recommended over adding it to the Siege Workshop): Humans **Aerie**, Orcs **Wyvern Roost**. Cost about wood 14, stone 10, iron 6, gold 8 (Orcs: no stone, wood 18, iron 6, gold 6), build time 90 s, one per player, trains only the air unit. Reason: the gate is visible to the enemy and to the AI ("they have an Aerie" means "expect air"), and the Siege Workshop already has two units and a tech.
- **One new Library technology per faction** (`dragonlore`, `wyverntaming`) behind each faction's current top military technology (Humans: Ballistics; Orcs: their equivalent, picked when implementing). The building says `requires` the tech, exactly as the Siege Workshop requires Engineering. This keeps it a late unit (about minute 12 to 15 on the tournament timings), checked by tournament.
- Housing: one place like any unit (today every non-hero unit takes one). Lever, not now: a `housing` weight on `UnitDefinition` (dragon = 3). It touches the population code and is only worth it if one unit per place proves too cheap.

## 4. Flying rules in the sim

Sim data (all new fields optional, so every existing unit and every old save is unchanged):

- `UnitDefinition.flying?: true` and `ArmorClass 'air'` (so bonuses against air are plain data: `bonus: { air: 1.5 }`).
- `AttackDefinition.air?: boolean`: whether it can hit fliers. **Default: ranged attacks can, melee cannot.** Explicit overrides: Catapult and Ram cannot (ground splash and siege), a melee hero cannot, the dragon's breath can.

Movement and pathing:

- A flier moves in a **straight line** to its goal: no A\*, no nav grid, no regions, no breaching, so walls, gates, water, trees, cliffs and buildings never stop it. Only the map border clamps it. This is also the cheapest movement in the sim.
- It separates only from other fliers (ground units and buildings do not push it, and it does not push them), and it never blocks the ground. It does not capture or hold ground.
- **Cave: fliers cannot enter** (the cave is a ground map under a mountain; the rule is "no flier inside the cave rectangle", one check). Open question 1.
- **Sea maps (Shrine Isles):** a flier ignores the `seaDetour` rule, so it crosses between islands. That is intended (it is the counterplay to turtled islands) and the main balance risk on that map; levers in section 7.

Who can hit it:

- **Units:** any enemy attack with `air` true. In practice: Archers, Axethrowers, the Archmage's bolt, the Pathfinder's crossbow, the Shaman's Lightning, the cave orc throwers. Not Swordsmen, Spearmen, Brutes, Grunts, rams, catapults.
- **Towers:** all arrow and bolt towers by default (`TowerDefinition.hitsAir`, default true); the Fire Tower's splash is ground-only (lever); the Magic Tower gets `bonus: { air: 1.5 }`. This makes towers the static counter and keeps raids on a defended base costly.
- **Spells:** single-target spells work; ground-area spells (the Warchief's Stomp) do not.
- Targeting uses the existing `accept` filter of `findTarget` and the tower target loop, so the change is a predicate in two places plus the attack-start check ("order to attack an unreachable air target is refused / ignored", as for buildings-only attacks today).

Determinism and saves: straight-line integer-step movement is as deterministic as walking; there is no new state, only new unit ids, so no save version bump is needed (the old saves load unchanged; a test pins that). Network: nothing new.

## 5. Counters, in one table

| Counter               | How                                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| Archers / Axethrowers | `air` bonus ×1.5 (Axethrower ×1.3, since the Orcs have no towers beyond the basics)                        |
| Towers                | arrow and bolt towers shoot it; Magic Tower ×1.5; each is a fixed cost the raider has to respect           |
| Heroes                | Archmage, Pathfinder, Shaman can hit it; Commander and Warchief cannot, so a melee-only army has no answer |
| Positioning           | it must come to range 7 (dragon) or 0.8 (wyvern): ranged units behind a front line still shoot it          |
| What does not work    | Swordsmen, Spearmen, Grunts, Brutes, rams, catapults, walls                                                |

## 6. Models from the packs we have

| Option                                                             | For              | Notes                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quaternius Ultimate Monsters, `Flying/Dragon` (the younger dragon) | Human Sky Dragon | Same rig and clips as the wild `Dragon_Evolved` (Flying_Idle, Fast_Flying, Headbutt, Punch, Death). Tinted pale gold, owner colour on wing and belly cells through the existing tint shader. Reads as "the same species, tamed", smaller than the wild one. **Recommended.** |
| `Flying/Demon`                                                     | Orc Wyvern       | A horned winged creature, different silhouette from the dragon; dark tint, bone gear.                                                                                                                                                                                        |
| `Flying/Dragon` or `Dragon_Evolved` darkened and smaller           | Orc Wyvern       | Cheaper (clips shared) but the wild dragon and both flyers would then look alike.                                                                                                                                                                                            |
| `Hywirl`, `Armabee`, `Ghost`, `Pigeon`                             | none             | Wrong tone (bee, ghost, bird).                                                                                                                                                                                                                                               |
| KayKit packs                                                       | none             | No flyers.                                                                                                                                                                                                                                                                   |

Cheap look spike first (as C.8a), then decide; recommendation is Dragon for the Humans and Demon for the Orcs, with a gear pass (saddle and armor plates for the Humans, bone spikes for the Orcs) in the existing code-built `orcGear` style. Client work either way: fly height with a bob and a ground shadow, a selection ring and picking at the ground point, a "flying" badge in the tooltip, icons (`npx pnpm@10 icons`), and sounds (a wing-beat loop, roar and breath: **added to the missing-sounds list, not wired to stand-ins**).

## 7. Balance levers (all data)

1. Cost, train time and cap per faction (first knobs).
2. Health and armor; the `air` bonus of each ranged attack and tower (the main counter dial).
3. Breath: damage, splash radius, burn; Wyvern bonus against ranged and workers.
4. Speed (raid reach) and sight.
5. Tech and building cost and the tech's research time (when it arrives).
6. Sea maps: a speed cap over water, or the flier avoiding open water (a rule, not data) if Shrine Isles proves broken.
7. Housing weight (section 3), only if needed.

Tests, as for the heroes: duel tests fix the first numbers (8 Archers beat a Sky Dragon, 5 or 6 Axethrowers beat a Wyvern, a Wyvern beats 4 Archers alone, a Swordsman cannot hurt either), then tournaments.

## 8. How the computer players use it

- A new unit role `air` (alongside `frontline`, `pike`, `ranged`, `siege*`) and a building role `airTraining`; each faction maps them to its unit and building, so no id appears in the AI.
- Personalities get a share for it: **aggressive** builds it first (raids workers), **balanced** adds one or two to its main army, **defensive** only a few late, to break a tower line.
- `AI_UNIT_STRENGTH` gets values (Sky Dragon about 40, Wyvern about 28), so attack waves count them.
- Army handling: the main risk is that a flier outruns the army and dies alone. First version: fliers are part of the army group and **move at the group's speed** (an existing cap on the slowest member), engaging on arrival. A later step could give raiders their own job.
- Defence: when a scouted or visible enemy has air (it owns the building or a flier is seen), the AI raises its ranged share and builds an arrow tower or two near the economy (new knowledge flag; small).

## 9. Steps (each ends with check, build and the gate)

| Step | Content                                                                                                                               | Size |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| A.1  | Data only: `flying`, `air` class, `AttackDefinition.air`, `hitsAir`; no unit uses it. Gate identical by construction.                 | S    |
| A.2  | Sim: straight-line movement, separation, targeting filters for units, towers and spells, cave exclusion; tests with a stand-in flier. | M    |
| A.3  | Human Sky Dragon, Aerie, technology, roster check; client: look spike, fly height, shadow, tooltip, icon. **Review stop.**            | M    |
| A.4  | Orc Wyvern, Wyvern Roost, technology, look. **Review stop.**                                                                          | M    |
| A.5  | AI: roles, shares, strength, group speed, anti-air response; tournaments Human vs Orc and mirror on all three maps.                   | M    |
| A.6  | Balance by duels and tournaments; docs; the sound list updated.                                                                       | S    |

The human-only gate must stay identical through A.1 to A.4 (the new units do not exist for the old AI until A.5 adds the roles, and the old maps' matches never build an Aerie); after A.5 it is re-baselined only if a Human personality changes, which I would avoid by giving the old personalities a zero share.

## 10. Questions for you

1. **Cave:** may fliers enter it? Recommended: no (one rectangle check).
2. **Default anti-air:** all ranged attacks can hit air, melee cannot (recommended), or an explicit list?
3. **Building:** a new Aerie and Roost (recommended) or train from the Siege Workshop and Warcamp?
4. **Models:** Dragon for Humans and Demon for Orcs after a look spike (recommended), or both on the Dragon rig?
5. **Housing:** one place per flier at first (recommended), or a weight of 3 from the start?
6. **Sea maps:** accept the flier crossing water as it is, and judge it in the tournament (recommended).
