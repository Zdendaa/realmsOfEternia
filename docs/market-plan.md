# Market: plan

**Approved 2026-12-03** as written: underground ore (when it exists) is not tradable, no gifts between allies, and computer players trade only when stuck on ore.

The goal: the Market lets its owner swap one resource for another. Prices get worse the more a player trades and slowly recover, a round trip always loses, and buying ore can fill a gap but never replaces a mine.

## Changes to the first proposal

1. **No gold in the Market's cost** (8 wood, 8 stone instead of 6 wood, 6 stone, 2 gold): a player without gold must be able to build what helps them get some.
2. **Prices per player, one Market per player.** Prices per Market would let three Markets trade three times as cheaply, and rebuilding a destroyed one would reset its prices.
3. **A direct swap, no hidden currency.** The player picks what to get and how much; the game says what it costs.
4. **One price curve per resource for buying and selling.** Separate buy and sell prices leak value (sell wood, its price drops, buy it back cheap). On one curve, buying and then selling the same amount ends where it began, less the fee.
5. **Trades are instant.** A delay would need a queue with cancel and refund rules and an answer for a Market that falls mid-trade, for little gameplay: the price change already limits trading.
6. **Tradable:** wood, stone, food, iron and gold. Not grain or flour (that would skip the mill and bakery), not mana (nothing makes it yet), not future underground ore.

## Numbers

| Setting                        | Value                                                  |
| ------------------------------ | ------------------------------------------------------ |
| Worth (base value)             | wood 1, stone 1, food 1, iron 3, gold 4                |
| Fee                            | 15 % of what is given                                  |
| Price change per unit traded   | 0.5 % × worth: wood 0.5 %, iron 1.5 %, gold 2 %        |
| Price limits                   | 50 % to 250 % of the base price                        |
| Recovery toward the base price | wood, stone and food 20 units a minute; iron 4; gold 3 |
| Most received in one trade     | 30 wood, stone or food; 10 iron or gold                |

Examples from normal prices, computed with the exact rule:

- 10 gold costs 61 wood (40 at the base price); 10 more right after cost 115 wood.
- 10 iron costs 43 stone; 30 wood costs 43 stone; 5 gold costs 27 food.
- Round trip: 61 wood buys 10 gold, which buy back only 45 wood.
- Ore stays scarce: 3 gold a minute costs about 5 wood each and the price stays near normal; 30 gold a minute climbs to about 21 wood each. A gold mine makes roughly 6 gold a minute (estimate from 8 s per ore).

**The rule.** Each player has a whole-number pressure per resource: buying a unit raises it by 1, selling lowers it by 1 (within the limits). The price of one unit at pressure P is `worth × (1000 + 5 × worth × P)` thousandths. Buying N units pays for each at the pressure before it; selling pays for each at the pressure after it, so both walk the same steps. The fee is taken from what is given. Recovery is worked out from the tick of the last trade (a step toward 0 per `60 / recovery` seconds), so the state changes only when the player trades. Whole numbers only. Prices drift back to normal from both sides, so a price an earlier trade of the player's own made favourable gets worse while waiting (corrected in M.1: the approved plan said waiting never made a price worse). A trade therefore carries `maxPay`, the price the player was shown, and is refused with `priceChanged` when it would cost more.

## Milestones

### M.1 Rules and data (simulation)

- game-data `economy/market.ts`: `MARKET_RULES` (worth per resource, absent = not tradable; fee, impact, limits, recovery, caps). The Market: 8 wood and 8 stone, at most one per player, Economy group, `trades: true`. It stays hidden from the build menu until M.2.
- `GameState.market[player] = { pressure, at }`. A save without it loads as "no trades yet".
- `quoteTrade` (pure): the exact price; the command and the panel both use it.
- Command `trade { buildingId, give, get, amount, maxPay }`, parsed with `parseCommand`. Refused with `notOwner`, `underConstruction`, `notMarket`, `notTradable`, `sameResource`, `tradeTooLarge` (0, above the cap or not whole), `priceChanged` (above `maxPay`), `notEnoughResources`, `gameOver`.
- `viewOf`: only the player's own market state.
- A destroyed Market: no trading; the prices keep recovering. Statistics: worth traded per player.
- Tests: the exact examples, no profit from any sequence of trades, recovery, every refusal, `viewOf`, determinism, saves.

**Done 2026-12-03.** The sound of a trade is the button's click: the library has no coin sound yet.

### M.2 Market panel

Give and Get rows of resource tiles with the price against normal, an amount picker (steps of 1 for ore, 5 otherwise, and Max), a live "Pay 61 wood → get 10 gold" line and a Trade button; tooltips with base value, current price and time to recover. The Market returns to the build menu with "Trades: Wood, Stone, Food, Iron, Gold". Browser check.

**Done 2026-12-03.** The amount uses −, + and Max (no text field: some game hotkeys don't yet ignore typing). An amount above the cap, left over when the Get resource changes, turns Trade off with the reason. Found on the way: both starting villages (prototype and skirmish) include a Market for every player, so everyone can trade from the start (open question in status.md).

### M.3 Computer players

They trade only when a building or technology they want needs iron or gold and they have no mine for it (`lacksSource`), and build a Market only then. They pay with wood or stone above 3 × their reserve, or food above what training and miners need, buy exactly what is missing, and only while its price is at most 130 %. A `trading` switch in `AI_BEHAVIORS`. Tournaments report trades; the Phase 9.5 sets are run before and after, plus pairings with trading off for one side. Accepted if win rates stay within the usual variation and no command is refused; otherwise the numbers (all data) are tuned.

**Done 2026-12-03.** "Stuck" means: nothing else in the build order (or, with research idle, the research order) can go ahead, and what remains needs iron or gold with no mine, none being built and no free deposit seen. Research already under way isn't stuck (found in testing: the AI otherwise bought the ore a second time after paying for the queued technology). The Library still waits for a gold mine as before.

**Tournament** (personality set, 24 matches per pairing, the old starting village with its Market, M.2 code against M.3; wins, the rest unfinished at 45 minutes; no command refused):

| Pairing                        | Without trading | With trading |
| ------------------------------ | --------------- | ------------ |
| Normal: Balanced – Aggressive  | 20–3            | 20–3         |
| Normal: Balanced – Defensive   | 5–6             | 5–8          |
| Normal: Aggressive – Defensive | 4–18            | 4–18         |
| Hard: Balanced – Aggressive    | 10–14           | 10–14        |
| Hard: Balanced – Defensive     | 7–14            | 7–15         |
| Hard: Aggressive – Defensive   | 3–15            | 3–15         |

21 of 288 seats traded (mostly Defensive on Normal, about 10 worth a seat on average). Accepted: within the usual variation.

### The starting village keeps its Market (decided 2026-12-03)

Approved first: the Market leaves the starting village and must be built, its plot by the north road kept free. Measured on the personality set (24 matches per pairing, wins) before committing, with the Market in the village and without:

| Pairing                        | M.2, with | M.2, without | M.3, with | M.3, without, plot reserved |
| ------------------------------ | --------- | ------------ | --------- | --------------------------- |
| Normal: Balanced – Aggressive  | 20–3      | 20–4         | 20–3      | 20–4                        |
| Normal: Balanced – Defensive   | 5–6       | 3–17         | 5–8       | 2–13                        |
| Normal: Aggressive – Defensive | 4–18      | 3–13         | 4–18      | 10–13                       |
| Hard: Balanced – Aggressive    | 10–14     | 12–12        | 10–14     | 9–15                        |
| Hard: Balanced – Defensive     | 7–14      | 2–15         | 7–15      | 5–13                        |
| Hard: Aggressive – Defensive   | 3–15      | 4–18         | 3–15      | 3–19                        |

Without the Market, computer players build on the free plot next to the Town Hall (an archery range 14 units away instead of 25 in one traced match) and their openings change. Keeping them off the plot (players could still build there) didn't restore the balance either: two Normal pairings stayed far off. So, as agreed for that case, every village keeps its Market and trading is open from the start. Five single-seed AI tests had also crossed their limits without it.
