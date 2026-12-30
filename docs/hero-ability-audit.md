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

## Decided afterwards (2026-12-30)

- **Shockwave keeps hitting fliers;** its description now says so. Stomp stays ground-only.
- **Descriptions say "your and allied units"** where they said "own units".
- **War Cry** no longer says "much harder". No numbers changed.
- **Slows follow the boosts' rule,** Magic Towers included: the stronger slow holds, and between
  equals the longer one.

## Balance after the fixes

Human–Orc wins, Normal, both sides the same personality, both maps, seeds 1–24 (96 matches a cell):

| Pairing    | Before, no raids | After, no raids | Before, with raids | After, with raids |
| ---------- | ---------------- | --------------- | ------------------ | ----------------- |
| Balanced   | 48–45            | 49–45           | 43–47              | 44–48             |
| Aggressive | 46–48            | 44–51           | 43–49              | 48–46             |
| Defensive  | 17–45            | 18–40           | 8–31               | 10–34             |

**No shift.** No cell moves by more than 5 wins, which is within chance. Defensive stays
Orc-favoured, as before the fixes.
