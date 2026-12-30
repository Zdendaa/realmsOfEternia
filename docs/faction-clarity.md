# Do new players understand the Human and Orc differences?

_2026-12-30. A review; options 1–4 were built afterwards (all in the client), 5 and 6 were not. The
table below describes the game before that. Companion to [faction-parity.md](faction-parity.md)._

**Verdict: the differences are fine as faction identity, but the game communicates them badly.**
Fix the communication (about one day of work). No Orc bakery, stone wall or stone tower is needed
for clarity.

## What was checked

The current build in a headless browser, desktop layout, as Orcs against a computer Human on Four
Corners, plus the code behind each text. Not checked: the phone layout, a multiplayer lobby and a
real first-time player. "What a new player understands" below is my judgement, not a test.

| Place             | What an Orc player sees                                                                                        | Verdict          |
| ----------------- | -------------------------------------------------------------------------------------------------------------- | ---------------- |
| Skirmish setup    | A "People" list with Humans / Orcs and no description. Hints explain the AI personalities only                 | **Missing**      |
| Build menu        | Only Orc buildings. No empty or locked slots for Human ones                                                    | Good             |
| Tower tooltip     | Wooden Tower says **"Upgrades to: Stone Tower"**, which Orcs can never build                                   | **Wrong**        |
| Library tooltips  | From the code, not seen on screen: Engineering's "Leads to" also lists Human technologies                      | **Wrong**        |
| Boar Pen tooltip  | "food without a mill or a bakery", "Produces: Food"                                                            | Good             |
| Boar Pen itself   | Looks like a Human field: the same plots and menu icon, and no boars                                           | **Confusing**    |
| First-match guide | "build a third Boar Pen" is right and specific. Step 1 says "serfs" (Orcs have peons)                          | Mostly good      |
| Low-food banner   | "Boar Pens are your only food: build another one." Appears at 5 food or less                                   | Good, incomplete |
| Other texts       | "serfs" and "houses" in the idle button, repair panel, population tooltip, construction hint and controls list | Wrong words      |

The first two wrong rows share a cause: `buildingFacts` and `techFacts` in
`packages/game-data/src/tooltips/facts.ts` don't know the player's faction. The upgrade panel
already filters its tiles by faction, but the tooltip text does not.

## Can an Orc player feed the army?

- **The "food hits 0 at about minute 5" figure is not what normally happens.** It comes from a
  scripted player that never built another Boar Pen ([playtest audit](playtest-audit.md)). Computer
  Orcs hold about 6–15 food in balanced and aggressive matches. How many pens a person needs has
  not been measured.
- The guide and the banner both say to build pens. That is enough to act on.
- Two other remedies are never mentioned: **buying food at the Market** (Orcs start with one) and
  the **Boar Breeding** technology.
- The banner says "your only food", which the Market makes not quite true.

## Why Orcs lack things

Nowhere does the game say it. A player who has played Humans, or who faces a Human with stone
walls, has no way to tell "Orcs are meant to be like this" from "I haven't unlocked it yet".

## How other games do it

From my general knowledge of these games, not checked for this review.

- **Warcraft III:** you pick a race up front; each race's menu shows only its own things; every core
  need (supply, defence, upgrades) has an answer in the race's own shape, with its own look and
  name; the campaign teaches each race.
- **The Settlers (III, IV):** peoples share most of the economy, so the few differences stand out
  visually and are learned building by building.

Lessons: don't show what a faction can't have (we mostly do this already), give a different chain a
clearly different look (the Boar Pen fails this), and say what the faction is about before the
match (we don't, and we have no campaign to do it for us).

## Options

Effort: S up to half a day, M one to three days. Estimates for the work, not measured.

| #   | Change                                                                                             | Effort | Touches                    |
| --- | -------------------------------------------------------------------------------------------------- | ------ | -------------------------- |
| 1   | Tooltips take the faction, so no Human upgrades or technologies are promised to Orcs; add a test   | S      | `packages/`, client        |
| 2   | Two or three lines about each faction under the "People" list, in skirmish and multiplayer setup   | S      | client                     |
| 3   | Faction words (peon, Burrow) in the guide, hints and tooltips                                      | S      | client                     |
| 4   | Food advice names the Market and Boar Breeding                                                     | S      | client                     |
| 5   | Make the Boar Pen look like a pen: fence, boars or troughs instead of crops, and its own menu icon | M      | client, asset config, art  |
| 6   | Orc equivalents of bakery, stone wall, stone tower                                                 | L      | everything, plus balancing |

Draft texts for option 2:

> **Humans:** Builders and defenders. Food goes Field → Mill → Bakery: more to set up, more food per
> farm. Stone walls and several kinds of tower. Every soldier needs iron or gold.

> **Orcs:** A horde that attacks. Boar Pens give food directly, so build several. Cheap peons, tough
> fighters, Grunts and Axethrowers without ore, and Wyverns. Palisades and wooden towers only.

## Recommendation

1. **Do 1–4 together** (about a day). Start with 1: it is a plain bug.
2. **Then 5**, which needs a look at which CC0 pieces can make a pen. Ask before adding an asset
   pack.
3. **Not 6.** It costs the most and removes the difference between the factions. The two optional
   Orc technologies in [faction-parity.md](faction-parity.md) are about late-game depth, not
   clarity, and can be decided separately.

Option 1 changes `packages/`, so pushing it redeploys the server.

**How to tell it worked:** have someone who hasn't played open setup, pick Orcs and answer after
five minutes: "What can't you build, and how do you get more food?"
