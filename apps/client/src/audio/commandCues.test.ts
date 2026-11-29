import type { CommandCheck } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { commandCue } from './commandCues';

describe('commandCue', () => {
  it('names accepted building commands and stays quiet for unit orders', () => {
    const ok: CommandCheck = { ok: true, issues: [] };
    expect(commandCue({ type: 'trainUnit', buildingId: 1, unit: 'archer' }, ok)).toBe('queueUnit');
    expect(commandCue({ type: 'cancelUpgrade', buildingId: 1 }, ok)).toBe('cancel');
    expect(commandCue({ type: 'moveUnits', unitIds: [1], x: 0, z: 0 }, ok)).toBeNull();
  });

  it('tells a lack of resources from any other refusal', () => {
    const command = { type: 'recruitSerf', buildingId: 1 } as const;
    expect(commandCue(command, { ok: false, issues: ['notEnoughResources'] })).toBe(
      'uiNoResources',
    );
    expect(commandCue(command, { ok: false, issues: ['gameOver'] })).toBe('uiError');
  });
});
