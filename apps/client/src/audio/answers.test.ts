import { FACTION_VOICES, SOUNDS } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { voiceFaction, voiceFor } from './answers';

describe('voiceFaction', () => {
  it('is the seat’s faction, and the Humans when the match has none', () => {
    expect(voiceFaction({}, 'p1')).toBe('human');
    expect(voiceFaction({ factions: { p1: 'orc' } }, 'p1')).toBe('orc');
    expect(voiceFaction({ factions: { p1: 'orc' } }, 'p2')).toBe('human');
  });

  it('gives every faction voice lines of its own, never another faction’s', () => {
    const lines = Object.values(FACTION_VOICES).flatMap((v) => [
      ...SOUNDS[v.greeting].files,
      ...SOUNDS[v.order].files,
    ]);
    expect(new Set(lines).size).toBe(lines.length);
    expect(SOUNDS[FACTION_VOICES.orc.order].files.length).toBeGreaterThan(0);
    expect(SOUNDS[FACTION_VOICES.orc.greeting].files.length).toBeGreaterThan(0);
  });

  it('lets the Wyvern answer with its screech, whatever its faction says', () => {
    const unit = (id: number, type: string) => ({ id, type, ownerId: 'p1' });
    const state = {
      factions: { p1: 'orc' as const },
      units: [unit(1, 'grunt'), unit(2, 'wyvern')],
    } as unknown as Parameters<typeof voiceFor>[0];
    expect(voiceFor(state, 'p1', [2], 'greeting')).toBe('wyvernScreech');
    expect(voiceFor(state, 'p1', [2], 'order')).toBe('wyvernScreech');
    expect(voiceFor(state, 'p1', [1, 2], 'order')).toBe('orcUnitOrder');
  });
});
