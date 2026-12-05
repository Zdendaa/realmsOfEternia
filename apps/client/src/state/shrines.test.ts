import type { BuildingInstance, Shrines } from '@roe/sim';
import { describe, expect, it } from 'vitest';
const LOCAL = 'me';
const label = (p: string | null) => p ?? 'No one';
import { shrineHoldersKey, shrineNews, withShrineHolders } from './shrines';

const shrine: BuildingInstance = {
  id: 7,
  type: 'shrine',
  x: 0,
  z: 0,
  rotation: 0,
  ownerId: null,
  status: 'complete',
};
const held = (owner: string | null): Shrines => ({
  7: { owner, claimant: null, progress: 0, takenAt: null },
});

describe('shrines on screen', () => {
  it('draws a held shrine in its holder’s colors and leaves the rest alone', () => {
    const buildings = [shrine];
    expect(withShrineHolders(buildings, held(null))).toBe(buildings);
    expect(withShrineHolders(buildings, held('ai-1'))[0]?.ownerId).toBe('ai-1');
    expect(shrine.ownerId).toBeNull();
  });

  it('changes its key only when a holder changes', () => {
    const progress = { 7: { owner: 'ai-1', claimant: null, progress: 50, takenAt: 3 } };
    expect(shrineHoldersKey(held('ai-1'))).toBe(shrineHoldersKey(progress));
    expect(shrineHoldersKey(held(null))).not.toBe(shrineHoldersKey(held('ai-1')));
  });

  it('tells the news from the local player’s side', () => {
    expect(shrineNews(null, LOCAL, LOCAL, label)).toBe('You took the Shrine of Eternia!');
    expect(shrineNews(LOCAL, null, LOCAL, label)).toBe('You lost the Shrine of Eternia');
    expect(shrineNews(LOCAL, 'nobody-seated', LOCAL, label)).toBe(
      'nobody-seated took the Shrine of Eternia from you',
    );
    expect(shrineNews(null, 'nobody-seated', LOCAL, label)).toBe(
      'nobody-seated took the Shrine of Eternia',
    );
  });
});
