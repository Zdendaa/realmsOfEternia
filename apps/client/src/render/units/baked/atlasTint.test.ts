import { MONSTER_PACK } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { atlasTint } from './atlasTint';

describe('the atlas tint of the Quaternius orcs', () => {
  it('marks the team cells of a 32 × 32 palette (far more than 64 cells), by row and column', () => {
    const tint = atlasTint(MONSTER_PACK.monsters.orcGrunt, null);
    expect(tint.grid).toEqual([32, 32]);
    expect(tint.roles).toHaveLength(1024);
    // The mohawk [8, 12] and the belt [4, 12].
    expect(tint.roles[12 * 32 + 8]).toBe(1);
    expect(tint.roles[12 * 32 + 4]).toBe(1);
    expect(tint.roles.filter((r) => r !== 0)).toHaveLength(2);
    // Unreadable atlas: a middling gain, never zero or infinite.
    expect(tint.gains[12 * 32 + 8]).toBeGreaterThan(0);
  });

  it('gives the Skull orc its own mohawk cell and the dragon none', () => {
    const skull = atlasTint(MONSTER_PACK.monsters.orcBrute, null);
    expect(skull.roles[12 * 32 + 5]).toBe(1);
    expect(skull.roles[12 * 32 + 8]).toBe(0);
    expect(atlasTint(MONSTER_PACK.monsters.dragon, null).roles.every((r) => r === 0)).toBe(true);
  });
});
