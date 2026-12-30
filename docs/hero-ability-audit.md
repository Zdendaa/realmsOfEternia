# Hero ability audit

_2026-12-30. All 12 abilities of the Commander, Archmage, Warchief and Shaman._

**Every ability works:** each effect it declares (damage, heal, boost, slow, stun) reaches the
units in its area and no others, cooldowns and range hold, and the same orders give the same game.

## How it was checked

- Tests per ability in `packages/sim/src/heroes/abilities.test.ts` (effects, area, cooldown,
  walking into range, repeatability) and `ai/heroes.test.ts` (the computer finds a use for each).
- Six computer matches (Human vs Orc, two maps, three personalities): all 12 were used, 332 casts
  ordered and 330 took effect. The other two were Stomps of a hero who died while casting.
- The cross-engine determinism check: Node, Chrome, Firefox and Safari's engine identical.

## Mana

**No ability costs mana.** The only price is the cooldown; the `mana` resource is not spent on
them. The tooltips say "Mana cost: none".

## Fixed

| Bug                                                                                      | Fix                                                       |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| A weaker boost replaced a stronger one still running: War Cry after Bloodlust cut damage | The stronger one holds; between equals, the longer one    |
| The same for damage taken: an ally's Spirit Heal (-30%) replaced Last Stand (-75%)       | As above                                                  |
| The computer spent Stomp on fliers, which it cannot hit                                  | It counts only enemies on the ground for ground abilities |

A consequence of the first fix: a weaker boost cast during a stronger one is not kept for later,
even if it would have lasted longer.

## For you to decide (nothing changed)

1. **Shockwave hits fliers, Stomp does not**, though both strike the ground. Make Shockwave
   ground-only (a Human nerf against Wyverns), or keep it and reword its description.
2. **"Own units" also means allies.** Rally, War Cry, Last Stand, the heals and Bloodlust reach
   allied units. The tooltips' "Affects" line says so; the descriptions still say "own".
3. **War Cry says "hit much harder"** but is weaker than Rally, which says "hit harder" (+40%
   and +50% damage).
4. **Slows have a milder form of the boost problem:** a weaker but longer slow replaces a stronger
   one that would end sooner. It involves Magic Towers too, so it was left alone.

Balance after the fixes was not measured with tournaments. The gate (Human against Human) is
identical; the fixes can change Orc matches and team games.
