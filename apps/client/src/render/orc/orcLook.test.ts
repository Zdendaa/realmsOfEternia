import { ORC_TINT } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { isOrcOwner, lookTint } from './orcLook';

describe('the orc look', () => {
  const factions = { a: 'orc', b: 'human' };

  it('applies to the buildings of an Orc player, even those it shares with the Humans', () => {
    expect(isOrcOwner(factions, 'a')).toBe(true);
    expect(isOrcOwner(factions, 'b')).toBe(false);
    expect(lookTint(factions, 'a')).toBe(ORC_TINT);
    expect(lookTint(factions, 'b')).toBeUndefined();
  });

  it('leaves neutral buildings, unknown players and all-Human matches alone', () => {
    expect(lookTint(factions, null)).toBeUndefined();
    expect(lookTint(factions, 'someone')).toBeUndefined();
    expect(lookTint(undefined, 'a')).toBeUndefined();
  });
});
