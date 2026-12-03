import type { SeatSetup } from '@roe/sim';
import type * as Pause from './pause';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const human = { controller: { kind: 'human' } } as SeatSetup;
const ai = { controller: { kind: 'ai' } } as SeatSetup;

describe('pausing', () => {
  let pause: Pick<typeof Pause, 'canPause' | 'isPaused' | 'subscribePaused'>;
  beforeAll(async () => {
    vi.stubGlobal('window', { location: { search: '' } });
    pause = await import('./pause');
  });

  it('stops only matches with a single human', () => {
    expect(pause.canPause({ seed: 1, seats: [human] })).toBe(true);
    expect(pause.canPause({ seed: 1, seats: [human, ai, ai] })).toBe(true);
    expect(pause.canPause({ seed: 1, seats: [human, ai, human] })).toBe(false);
  });

  it('follows the menu and reports only changes', async () => {
    const { useMenuStore } = await import('./menuStore');
    const heard: boolean[] = [];
    const stop = pause.subscribePaused((paused) => heard.push(paused));
    useMenuStore.getState().show('main');
    expect(pause.isPaused()).toBe(true);
    useMenuStore.getState().show('settings');
    useMenuStore.getState().back();
    useMenuStore.getState().back();
    expect(pause.isPaused()).toBe(false);
    stop();
    expect(heard).toEqual([true, false]);
  });
});
