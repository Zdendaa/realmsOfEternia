import type { CommandCheck } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { ARMY_SIZE, commandCue } from './commandCues';

describe('commandCue', () => {
  it('names accepted building commands and stays quiet for unit orders', () => {
    const ok: CommandCheck = { ok: true, issues: [] };
    expect(commandCue({ type: 'trainUnit', buildingId: 1, unit: 'archer' }, ok)).toBe('queueUnit');
    expect(commandCue({ type: 'cancelUpgrade', buildingId: 1 }, ok)).toBe('cancel');
    expect(commandCue({ type: 'moveUnits', unitIds: [1], x: 0, z: 0 }, ok)).toBeNull();
  });

  it("sounds the war horn for an army's attack-move, not for a few units", () => {
    const ok: CommandCheck = { ok: true, issues: [] };
    const march = (n: number) =>
      ({
        type: 'attackMove',
        unitIds: Array.from({ length: n }, (_, i) => i + 1),
        x: 0,
        z: 0,
      }) as const;
    expect(commandCue(march(ARMY_SIZE), ok)).toBe('warHorn');
    expect(commandCue(march(ARMY_SIZE - 1), ok)).toBeNull();
    expect(commandCue(march(ARMY_SIZE), { ok: false, issues: ['gameOver'] })).toBe('uiError');
  });

  it('tells a lack of resources from any other refusal', () => {
    const command = { type: 'recruitSerf', buildingId: 1 } as const;
    expect(commandCue(command, { ok: false, issues: ['notEnoughResources'] })).toBe(
      'uiNoResources',
    );
    expect(commandCue(command, { ok: false, issues: ['gameOver'] })).toBe('uiError');
  });
});
