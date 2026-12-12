# Phase 9b and C.8/C.9: playable Orcs, then a dragon of your own

_Written 2026-12-12. A plan only: no code has changed. Nothing here is decided until the owner approves it. It follows the cave work of [phase-9c-plan.md](phase-9c-plan.md) (C.0–C.7 done) and replaces that plan's rough 9b, C.8 and C.9 rows._

Goal: a second playable faction, **Orcs**, in the Warcraft 3 sense (a different way to play, not a recolour), for humans and computer players, on every map; and afterwards a **dragon you own**, hatched from the wild dragon's egg.

## 1. What the audit found

The computer players are less hard-wired than feared, but the coupling is in three layers:

| Layer                                                    | What is tied to the human faction                                                                                                                                                                                                                                                                                                                                 | Size                                        |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Literal ids in AI code (`packages/sim/src/ai`, non-test) | `'townHall'` ×5, `'serf'` ×5, `'house'`, `'storehouse'`, `'archer'`, `'catapult'` once each                                                                                                                                                                                                                                                                       | Small: a handful of sites                   |
| Types in game-data                                       | `SoldierKind` = swordsman, spearman, archer and `SiegeKind` = ram, catapult key the personalities' `army` and `siege` shares; `AI_UNIT_STRENGTH` is a `Record<UnitKind, number>`; build orders are `BuildingId[]` per difficulty and personality; `towerUpgrade`, `wall`, `research` are human ids                                                                | Medium: data, but typed to the human roster |
| Everything that assumes one roster                       | `createWorld` builds every start from one `SettlementLayout` of human buildings; start slots name heroes (`commander`, `archmage`); `BUILDINGS` and the construction menu list every building (`buildable`); the Library lists all 33 technologies; icons, tooltips, unit voices and hero abilities are per id; 32 client files import `UnitKind` or `BuildingId` | Large, mostly client and setup              |

So 9b is mostly **moving the human choices out of types and code into a faction record**, with the human faction reproducing today's values bit for bit.

## 2. The central decision: factions as data, with roles

A `FactionDefinition` in game-data (`FACTIONS.human`, `FACTIONS.orc`) holds everything that differs. Building and unit **ids stay global and unique** (the catalog stays one flat `satisfies` record: orc buildings are `orcWarHall`, `orcBurrow`, …, orc units `orcGrunt`, …); a faction lists the ids it may use and maps **roles** to them, and the AI and the setup code speak roles:

- Building roles: `hall`, `housing`, `storage`, `meleeTraining`, `rangedTraining`, `siegeTraining`, `library`, `forge/farm/mill` as the faction needs them, `tower1..3`, `wall`, `gate`, `shrine` (neutral, shared).
- Unit roles: `worker`, `frontline`, `pike` (anti-cavalry slot, kept for the shares), `ranged`, `siegeRam`, `siegeRanged`, `heroA`, `heroB`, `heroC`.
- Per faction: the start `SettlementLayout` written in roles (resolved to ids per seat), the build orders per personality, army shares by role, `AI_UNIT_STRENGTH` entries, the technology list, the hero abilities, the colours and the names.

Why roles and not "the AI reads `BUILDINGS`": the AI needs to know that the orc Great Hall is _the Town Hall_, the Grunt _the front line_. Roles are the small vocabulary it already uses implicitly. **Recommended: yes.** The alternative, a second copy of every AI manager for orcs, is what 9b exists to avoid.

**Human identity is the safety rule.** For `human`, role → id is today's value, shares and strengths are today's numbers, the layout resolves to today's buildings in today's order. The invariance gate (pinned world fingerprints, state hashes after N ticks of AI matches on every map, golden v4 and v5 saves, `tournament:gate` identical) must pass after every 9b step.

## 3. What makes Orcs play differently (proposal, numbers to tune)

A mass-army faction against the Humans' fortified, researched one:

- **Economy:** the Peon (worker) is cheap and carries a little less; no mill or bakery chain: food comes from a **Boar Pen** (a `process`-less farm: slow, steady, no field to sow), so the early army is cheaper and the economy is more fragile. Housing is the **Burrow** (smaller, cheaper than a house).
- **Army:** the **Grunt** (melee, cost food + wood, no iron: the first soldiers come fast), the **Axethrower** (ranged, hurls a rock or axe: the Orc Thrower of C.1), the **Brute** (heavy, needs iron, slow). Trained at one **Warcamp** (all three) instead of two buildings, in shorter times. Cavalry stays deferred (no horse model).
- **Fortifications:** palisade and towers only, no stone wall or magic towers; towers are weaker. Orcs win by attacking, not by holding.
- **Heroes:** the **Warchief** (a big skull-masked orc, melee: a war cry that speeds and strengthens nearby units, a charge, a bloodlust) and the **Shaman** (Quaternius _Tribal_ model: lightning, a heal, a hex that slows). Abilities reuse the existing effect kinds (damage and speed boosts, area damage, heal, slow); new kinds are a last resort.
- **Research:** the same Library mechanism, its own list: unit upgrades for Grunts and Brutes, thicker hides, a cheaper first tower, no stone armour line.
- **Siege:** the Ram (recoloured) and a Catapult-like **Bone Thrower**; kept as a reskin first.

This is a starting point for you to push on. The rule from the plan stands: _what an Orc is must differ in play, not only in colour_, so each point above is also a test (the Orc opening is faster, its economy is poorer, its fortifications weaker).

## 4. Look and assets

- **Buildings:** the Hexagon pack buildings with `BuildingDefinition.tint` (it multiplies the model's colours and keeps the team colour) and different props: a dark red-brown or green tint, scattered bones and spikes from the Forest pack's rocks and code-built shapes. No orc building model exists (CC0). **Risk: it may read as "Humans in a dark colour".** That is why C.8a is a visual spike first (section 7).
- **Units** (Quaternius, CC0, already in C.1): Grunt, Axethrower, Brute (done as neutral monsters); the **Peon** from _Blob/Orc_ (2.3 k triangles, the small orc); the Warchief from _Orc_Skull_ scaled up; the Shaman from _Big/Tribal_. Their 7 k triangles each are heavier than KayKit's: a 60-unit orc army in view costs about 1 ms (measured in C.4, +0.9 ms for 53 orcs), so the unit cap or the model must be watched.
- **Team colour on the Quaternius atlas:** it is a 32 × 32 palette, and the tint shader supports only 64 cells (C.1 found this). Plan: replace the uniform array with a **role texture** (one byte per palette cell) so any swatch can be marked team colour, then mark the cloth and straps of each orc model. This is C.8a's other half.
- **Voices and sounds:** orc acknowledge/select voices, a war horn, a Warcamp and Burrow sound set. None is wired until you supply them (rule: no stand-ins); the list comes with the C.8 request.

## 5. How the code changes

- **Setup and save (save version 6):** `SeatSetup.faction` (default `'human'`); `matchSetupIssue` checks it; the server's rooms carry it. Migration 5 → 6 fills `'human'` on every seat of an old save (data change, so it needs its own golden-save test, with the v5 Deep save and the v4 Four Corners save both loading through the whole chain and hashing as before).
- **World:** `createWorld(map, settlement, slots, factions)` resolves each slot's layout by its faction. All-human worlds must fingerprint exactly as now. The start slot's heroes become `heroA`/`heroB` roles resolved by faction (the map data keeps naming `commander`/`archmage` for human defaults until migrated).
- **Rules that look at the catalog:** requirement checks, `unlocksOf`, `maxPerPlayerOf`, `trainsOf` stay per id (unchanged); what changes is who may _build_ or _train_ what: a command from a seat is checked against its faction's roster (`notYourFaction` issue), in `checkPlacement`, `trainUnit` and `startResearch`.
- **AI:** every manager takes its ids from `factionOf(player)` roles; `think` receives the faction in `AiKnowledge`; personalities become `army: Record<UnitRole, number>`, with the human values unchanged; `AI_UNIT_STRENGTH` moves into the faction record (still checked against `UnitKind` by a test so none is forgotten).
- **Client:** the construction menu, training panel, Library, hero strip and unit panel read the _local seat's faction_; icons are rendered for every orc building and unit (`npx pnpm@10 icons`), tooltips come from the same data; the setup screen gets a faction picker and the URL `?factions=human,orc`; the AI inspector and the dev spawn panel list every unit.

## 6. Guarantees

Same as the cave work, plus two: (1) **Human is identity** (section 2), re-proved after every step; (2) a test lists the faction partition: every unit and building belongs to exactly one faction or is neutral (monsters, shrine, walls shared or per faction), so a forgotten id fails a test, not a match. New gates for Orcs: golden save v6; a human-versus-orc and an orc mirror tournament on all three skirmish maps, whose results are recorded as the Orc baseline _after_ C.9 (before that there is nothing to hold it to), with the human-only gate staying identical.

## 7. Milestones, in safe order

| Step     | Content                                                                                                                                                             | Size | Risk                                                                            | Review stop                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **9b.0** | `FactionDefinition`, roles and the `human` record that reproduces today's values; partition test. No behaviour change.                                              | S    | Low                                                                             |                                                                               |
| **9b.1** | The AI's literal ids and the building roles go through the faction (human identity). Gate.                                                                          | M    | Medium: the AI is the most fragile code (see "Fragile AI tests" in the status). |                                                                               |
| **9b.2** | Personalities, strengths, research and hero casting by role. Gate.                                                                                                  | M    | Medium                                                                          | **Yes**: the human game must be unchanged; you see only the gate              |
| **9b.3** | `SeatSetup.faction`, save v6 with migration, `createWorld` per faction, the roster check on commands. Still only human.                                             | M    | Medium: save and world fingerprint                                              |                                                                               |
| **C.8a** | **Look spike:** the role texture for team colour on Quaternius models, orc buildings by tint and props on one sample village, rendered in the browser; no gameplay. | M    | **Look risk**                                                                   | **Yes**: do they read as Orcs? If not, decide before any more data is written |
| **C.8b** | The Orc roster as data: buildings, units, heroes and abilities, research, economy, the Orc start layout; tests per point of section 3.                              | L    | Medium-high: setup, tooltips and sounds all assumed one faction                 |                                                                               |
| **C.8c** | The Orc client: menu, panels, icons, tooltips, faction picker, `?factions=`, dev tools. Playable by hand against a human.                                           | L    | Medium                                                                          | **Yes**: play it                                                              |
| **C.9**  | Orc AI: build orders, shares, personalities; tournaments human–orc and orc–orc on all three maps; tuning in data. Human-only gate identical.                        | M–L  | Medium: balance; matches getting longer (13 of 24 already reach the limit)      | **Yes**: results and the decision on the dragon                               |

## 8. A dragon of your own (after C.9) — superseded by [air-units-plan.md](air-units-plan.md) (2026-12-13: a trained flying unit per faction, no egg, the wild dragon stays wild)

The wild dragon already ends in `slain` and pays a bounty. The owned dragon builds on that, mostly with mechanisms that exist:

- **Source:** killing the wild dragon pays, besides gold and iron, a **Dragon Egg** (a new `ResourceId` paid by the existing `payBounties`; shown on the resource bar only while a player has one). The egg is the hoard.
- **Hatching:** a faction building, the **Aerie** (Humans) or **Dragon Roost** (Orcs; both on the same rule), trains it through the existing training queue: cost 1 egg plus gold and iron, a long train time (3–4 minutes), `maxPerPlayer: 1` for the unit and 1 for the egg held. The dragon appears as an owned, controllable `dragon` unit (a second definition, `drake`, with the player's tint, smaller than the wild one or the same model at 0.75 scale, health below the wild dragon's).
- **Fighting:** the same fire breath (splash, burning) that the wild one has, already built, with a longer cooldown; housing cost 8; it heals only at its building. It walks; flight is the study's U.5 (a `canHit` rule so ground melee cannot reach a flyer, and a movement layer) and stays a separate, later step.
- **Balance and fairness (the real work):** whoever slays the wild dragon gets the egg, so the winner of the cave snowballs. Levers, in order of preference: (1) the egg goes to the **killer's team** only on the killing blow, and the wild dragon **does not return** (as now), so the cave is a one-time prize; (2) the owned dragon is strong but fragile and slow to build, so a base can still beat it; (3) a second, smaller egg after a long delay on maps that want it (data). A test fixes the numbers by duel, like the hero balance.
- **Computer players:** they do not dig, so they never get an egg and never own a dragon at first; teaching them to kill the wild dragon is a later AI step (the study's U.6). The dragon the _player_ owns is a normal unit to them: `AI_UNIT_STRENGTH` already has the value.
- **Save:** a new resource and a new unit definition are data (no state shape change beyond the stock), but a save version bump (7) is the conservative choice; decided when it is built.
- **Steps (each with the gate):** D.1 the egg as a bounty and resource; D.2 the Aerie/Roost and `drake` unit with tests; D.3 client (egg on the resource bar, hatch progress, a smaller dragon with tint); D.4 balance duels and a hatched-dragon tournament check. Sizes S, M, M, S. Not before the Orcs are playable.

### Sounds the Orcs need (none is wired: no stand-ins)

Selection and order voices (a few short grunts for the Peon, Grunt, Axethrower, Brute, and a deeper one each for the Warchief and the Shaman); a war horn when a war band marches out or an attack starts; the three Warchief spells (a roar for War Cry, a ground slam for Stomp, a rage howl for Bloodlust) and the three Shaman spells (a crack of lightning, a dark whisper for Hex, a soft chime for Spirit Heal); an axe throw for the Axethrower (also wanted for the wild orc thrower); building sounds for the Warcamp (drums), the Burrow and the Boar Pen (boar grunts); a Great Hall under construction and finished. The cave's list (a dragon roar, breath and death, a tremor rumble, a cave ambience loop, an orc grunt) comes on top of it, and one orc grunt can serve both.

## 9. Decisions I need from you (my recommendation first)

1. **Roles** as the faction vocabulary (section 2): yes.
2. **Orc identity** (section 3): the mass-army faction with the Boar Pen, one Warcamp, palisade-only defence, Warchief and Shaman. Change anything that is not what you want an Orc to be.
3. **Heroes per faction** (two at the start, a third later) and Shaman from the _Tribal_ model: yes.
4. **Look spike first** (C.8a), with a real stop: yes. If tinted Hexagon buildings do not read as Orcs, the fallback is code-built props (spikes, skull poles, hides) on the same models, or asking you for another pack.
5. **Orc sounds:** list and ask when C.8 starts, wire nothing as a stand-in.
6. **Siege for Orcs** as a reskin of Ram and Catapult at first.
7. **Save version 6** carrying the faction, and 7 only if the dragon needs it.
8. **Where to stop:** after 9b.2 (nothing visible changes, the gate is the proof), after C.8a (the look), after C.8c (play it), after C.9 (the balance and the go-ahead for the dragon).
