import {
  PROTOTYPE_MAP,
  PROTOTYPE_SETTLEMENT,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
} from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { hashText } from '../save/hash.js';
import { worldFingerprint } from '../test/fingerprint.js';
import { createWorld } from './createWorld.js';

// Pinned before the sea existed (W.1): water maps must leave the older maps untouched.
describe('world fingerprints', () => {
  it('the prototype map comes out as it did', () => {
    expect(worldFingerprint(createWorld(PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT))).toBe(
      '1becbb743b0012',
    );
  });

  it('Four Corners has the same data as before, bar its skeleton waves (saves check it)', () => {
    // The waves (D.2) are the only change: without them it is the map saves were made on.
    expect(hashText(JSON.stringify({ ...SKIRMISH_MAP, mission: undefined }))).toBe('60649518d9394');
    expect(hashText(JSON.stringify(SKIRMISH_MAP))).toBe('1ad2065f00e03d');
  });

  it('Four Corners comes out as it did', () => {
    expect(worldFingerprint(createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT))).toBe('1131e8627e5dee');
  });
});
