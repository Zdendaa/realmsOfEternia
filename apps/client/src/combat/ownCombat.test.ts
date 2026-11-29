import type { SimEvent, Teams } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { ownCombatHits } from './ownCombat';

const teams: Teams = { me: 1, ally: 1, foe: 2, other: 3 };
const hit = (attackerOwner: string, targetOwner: string, source = 'blade', target = 'unit') =>
  ({ kind: 'hit', attackerOwner, targetOwner, source, target }) as unknown as SimEvent;

describe('own combat', () => {
  it('is hits dealt to and taken from enemies, on units and buildings', () => {
    const events = [
      hit('me', 'foe'),
      hit('foe', 'me', 'ram', 'building'),
      hit('me', 'foe', 'arrow'),
    ];
    expect(ownCombatHits(events, 'me', teams)).toHaveLength(3);
  });

  it('leaves out others’ fights, allies and burning', () => {
    const events = [hit('foe', 'other'), hit('foe', 'ally'), hit('foe', 'me', 'burn')];
    expect(ownCombatHits(events, 'me', teams)).toEqual([]);
  });
});
