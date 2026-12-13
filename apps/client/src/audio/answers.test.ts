import { FACTION_VOICES, SOUNDS } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { voiceFaction } from './answers';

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
});
