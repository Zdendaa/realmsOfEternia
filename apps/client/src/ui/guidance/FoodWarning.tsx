import { useState } from 'react';
import { LOCAL_PLAYER, useGameStore } from '../../state/gameStore';
import { useLocalFaction } from '../../state/localFaction';
import { FOOD_ADVICE, foodWarning } from './lowFood';

/** A banner while the local player's food is low (it stays until food is back above the low mark). */
export function FoodWarning() {
  const faction = useLocalFaction();
  const food = useGameStore((s) => s.state.stocks[LOCAL_PLAYER]?.food ?? 0);
  const [showing, setShowing] = useState(false);
  // The latch is adjusted while rendering (React's "state from a changed value" pattern).
  const now = foodWarning(food, showing);
  if (now !== showing) setShowing(now);
  if (!now) return null;
  return (
    <div className="hud-panel food-warning" role="alert">
      {FOOD_ADVICE[faction]}
    </div>
  );
}
