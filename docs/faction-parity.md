# Faction parity: Humans and Orcs

_2026-12-29. Plan only: nothing here is built._

**Recommendation:** keep the difference as identity. Do not give Orcs a bakery, a stone wall or a
copy of the Human tower tree. The one real gap is that Orcs have **no defence or late-game
investment at all**; close it with two Library technologies (data only), after the balance pass.

## Correction first

Orcs **do** have walls and towers. The palisade, palisade gate and Wooden Tower are shared with the
Humans, and computer Orcs use them (about 10 towers and 23 wall segments per defensive match). What
they lack is the second tier and the special towers.

## What each faction has

|                | Humans                                                                | Orcs                                                                     |
| -------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Buildings      | 25                                                                    | 16                                                                       |
| Food           | Field → Mill → Bakery (2 food per grain)                              | Boar Pen → food directly                                                 |
| Walls          | Palisade (400 hp), Stone Wall (1400 hp), both with gates              | Palisade, gate                                                           |
| Towers         | Wooden (600 hp), Stone (1200), Crossbow, Magic (slows), Fire (splash) | Wooden                                                                   |
| Library        | 21 technologies: military, defence, economy                           | 10: 8 own (military, plus Boar Breeding for economy) and 2 siege unlocks |
| Air            | none                                                                  | Wyvern                                                                   |
| Worker cost    | Serf 2 food                                                           | Peon 1 food                                                              |
| Basic soldiers | All three need iron or gold                                           | Grunt and Axethrower need no ore                                         |
| Siege          | Ram, Catapult                                                         | the same                                                                 |

## Food

A Boar Pen and a Field have the same size. A Field takes 60 s to grow and its grain becomes twice
as much food through Mill and Bakery; a pen takes 50 s (37.5 s with Boar Breeding) and gives food
1:1. Per farm, Humans get about 1.7 times as much food, for two extra buildings and two extra
workers. Food also feeds the miners (1 food per ore).

Food in computer matches (Normal, Four Corners, seeds 1–3, every 2.5 minutes for 20 minutes): Orcs
stay at about **6–15 food** in balanced and aggressive matches and never reach 0; Humans usually hold
20–60. So Orc food is tight, and it caps the size of the horde.

The "food 0 from minute 5" finding comes from the [playtest audit](playtest-audit.md): a scripted
player who never built another Boar Pen. It is an onboarding problem (the low-food banner and the
first-minutes guide were added for it), not a missing food chain.

**Verdict: intentional identity, keep.** A cheap, short chain with a low ceiling is what makes Orcs
play differently. Possible small help for a person: a third Boar Pen for Orc seats at the start. The
start village is shared and part of every saved world, so it is not a small change (M); raising the
Orc starting food bonus (now 15) is (S), and only delays the wall by a couple of minutes.

## How Orcs compensate

- **Stronger foot soldiers.** In fights with no AI, heroes or research on flat ground, the Orc mix
  beat the Human mix in every personality's shares, by equal count and by roughly equal cost,
  keeping 27–65% of its health. The Brute alone (260 hp, 18 damage) beats equal numbers of
  Swordsmen or Spearmen easily.
- **A population cap counts heads**, so a stronger unit is worth more than its price once an army
  is full.
- **Cheaper workers, no ore for the basic army, one training building.**
- **Wyvern**, which Humans have no equivalent of.

In tournaments an aggressive computer Orc peaks at about half the soldiers of the Human (14 against 27) and still wins more often than not.

## Is anything a handicap?

| Gap                             | Handicap?                                                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| No bakery chain                 | No: identity. Orc strength per soldier pays for the smaller horde                             |
| No stone wall                   | Mildly, late game: a palisade is 400 hp against 1400, and catapults or rams remove it quickly |
| No tower upgrades               | Mildly, late game, and only for a person who turtles: nothing to spend a surplus on           |
| Thin Library, no defence branch | Yes, as content: a defensive Orc player has no progression                                    |
| No third hero                   | No: Humans have two as well                                                                   |

## Options

Effort: S up to a day, M a few days, L a week or more. Every Orc-only data change leaves the
Human-only tournament gate identical.

| #   | Change                                                                                                    | Effort                                                  | Balance impact                                                                |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | **Bone Palisade** (tech): walls and gates +60% health for Orcs. Uses the existing `buildingHealth` effect | S                                                       | Low. Stays under the Stone Wall (640 hp against 1400). Defensive matches only |
| 2   | **War Totems** (tech): towers +20% damage. Uses the existing `towerDamage` effect                         | S                                                       | Low–medium. Orc towers 9.6 damage, still under the Stone Tower's 12           |
| 3   | **Axe Tower**: an upgrade of the Wooden Tower (short range, high damage)                                  | M (building, model look, icon, AI role `tower2`, tests) | Medium. Needs tuning by tournament                                            |
| 4   | **Spiked Wall**: a second wall tier that hurts attackers                                                  | L (new combat rule, model, AI)                          | Medium–high                                                                   |
| 5   | An Orc food chain (slaughterhouse)                                                                        | M–L                                                     | High, and it removes the faction's difference. Not recommended                |

**Do 1 and 2 together** (with icons from the existing sets, a place in `aiResearch.defensive`, and a
tournament run before and after). Consider 3 only if playtests show Orc players turtling and finding
nothing to build. Do them **after** the unit balance, because both make the currently stronger faction
stronger in defensive play.

## Questions for you

1. Is "Orcs attack, Humans fortify" the identity you want? If yes, 1 and 2 are enough.
2. Should an Orc person get more starting help with food, or are the warning and guide enough?
