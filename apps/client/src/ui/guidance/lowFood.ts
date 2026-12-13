import type { FactionId } from '@roe/game-data';

/** Food at or below this raises the warning; it goes once food is back at `FOOD_OK`. */
export const FOOD_LOW = 5;
export const FOOD_OK = 10;

/** Whether the warning shows, given the food now and whether it was showing (so it doesn't flicker). */
export const foodWarning = (food: number, showing: boolean): boolean =>
  food <= FOOD_LOW || (showing && food < FOOD_OK);

/** What to do about it, in the faction's own terms. */
export const FOOD_ADVICE: Readonly<Record<FactionId, string>> = {
  human:
    'Low on food. Fields give grain, the Mill makes flour, the Bakery makes food: build a Bakery or more Fields.',
  orc: 'Low on food. Boar Pens are your only food: build another one.',
};
