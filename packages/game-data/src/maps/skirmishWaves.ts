import type { TriggerDefinition } from '@roe/shared';

/**
 * The skeleton waves of the skirmish maps: from `firstSeconds` on, every `everySeconds`, a
 * wave marches on **every** player's Town Hall alike (`perStart`: nobody is singled out, an
 * empty start gets none), `count` of them, each a little stronger than the last. They give
 * the middle of a match something to answer (a player who sits behind walls meets them too),
 * pay the camps' bounty and hero experience, and the computer players defend against them
 * like against any monsters. Numbers: tuned with the tournaments (docs/neutral-waves-plan.md).
 */
export const SKIRMISH_WAVE_RULES = {
  firstSeconds: 12 * 60,
  everySeconds: 3 * 60,
  count: 10,
  /** How far from each Town Hall, toward the middle of the map, a wave appears. */
  distance: 40,
  /**
   * What a wave is made of: `base` of each kind in the first, `growth` more with every
   * wave after it (rounded down): 8 skeletons at 12 minutes, 18 at 39. Twice this growth
   * handed Orcs most matches (docs/neutral-waves-plan.md).
   */
  units: [
    { unit: 'skeletonMinion', base: 6, growth: 0.5 },
    { unit: 'skeletonWarrior', base: 1, growth: 0.5 },
    { unit: 'skeletonArcher', base: 1, growth: 0.25 },
  ],
} as const;

/** The units of wave `n` (0 is the first). */
export const skirmishWaveUnits = (n: number) =>
  SKIRMISH_WAVE_RULES.units.map(({ unit, base, growth }) => ({
    unit,
    count: base + Math.floor(n * growth),
  }));

export const SKIRMISH_WAVES: readonly TriggerDefinition[] = Array.from(
  { length: SKIRMISH_WAVE_RULES.count },
  (_, n) => ({
    id: `wave${n + 1}`,
    when: {
      type: 'time' as const,
      at: SKIRMISH_WAVE_RULES.firstSeconds + n * SKIRMISH_WAVE_RULES.everySeconds,
    },
    actions: [
      {
        type: 'wave' as const,
        perStart: { distance: SKIRMISH_WAVE_RULES.distance },
        units: skirmishWaveUnits(n),
      },
    ],
    announce: {
      countdown: 'Skeletons march on every village in',
      fired: 'Skeletons are marching on your village!',
    },
  }),
);
