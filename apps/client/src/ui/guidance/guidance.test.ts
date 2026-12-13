import { describe, expect, it } from 'vitest';
import { FOOD_LOW, FOOD_OK, foodWarning } from './lowFood';
import { guideSteps } from './guideSteps';
import { nextIdle } from './idleList';

describe('nextIdle', () => {
  it('starts with the first and goes round', () => {
    expect(nextIdle([4, 7, 9], null)).toBe(4);
    expect(nextIdle([4, 7, 9], 4)).toBe(7);
    expect(nextIdle([4, 7, 9], 9)).toBe(4);
  });
  it('starts over when the selected one is not idle, and is null with nobody idle', () => {
    expect(nextIdle([4, 7], 99)).toBe(4);
    expect(nextIdle([], null)).toBeNull();
  });
});

describe('foodWarning', () => {
  it('shows at the low mark and stays until food is comfortably back', () => {
    expect(foodWarning(FOOD_LOW + 1, false)).toBe(false);
    expect(foodWarning(FOOD_LOW, false)).toBe(true);
    expect(foodWarning(FOOD_OK - 1, true)).toBe(true);
    expect(foodWarning(FOOD_OK, true)).toBe(false);
  });
});

describe('guideSteps', () => {
  it('speaks of the faction’s own buildings', () => {
    const text = (faction: 'human' | 'orc') =>
      guideSteps(faction)
        .map((s) => s.text)
        .join(' ');
    expect(text('human')).toContain('Bakery');
    expect(text('human')).toContain('Barracks');
    expect(text('orc')).toContain('Boar Pen');
    expect(text('orc')).toContain('Warcamp');
    expect(text('orc')).not.toContain('Bakery');
  });
  it('has five steps, none done in an empty state', () => {
    const empty = { buildings: [], units: [], stats: {} } as never;
    expect(guideSteps('human')).toHaveLength(5);
    expect(guideSteps('orc').some((s) => s.done(empty, 'p'))).toBe(false);
  });
});
