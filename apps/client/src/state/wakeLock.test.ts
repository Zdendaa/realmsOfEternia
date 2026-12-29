import { describe, expect, it, vi } from 'vitest';
import { keepScreenAwake } from './wakeLock';

function setup() {
  const listeners = new Map<string, () => void>();
  const page = {
    visibilityState: 'visible',
    addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
  };
  const locks: { released: boolean; release: () => Promise<void> }[] = [];
  const request = vi.fn(() => {
    const lock = {
      released: false,
      release: () => {
        lock.released = true;
        return Promise.resolve();
      },
    };
    locks.push(lock);
    return Promise.resolve(lock);
  });
  const fire = (type: string) => listeners.get(type)?.();
  return { page: page as unknown as Document, state: page, listeners, locks, request, fire };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('keepScreenAwake', () => {
  it('holds one lock and releases it when stopped', async () => {
    const { page, listeners, locks, request, fire } = setup();
    const stop = keepScreenAwake({ wakeLock: { request } }, page);
    await settle();
    fire('pointerup');
    expect(request).toHaveBeenCalledTimes(1);
    stop();
    expect(locks[0]?.released).toBe(true);
    expect(listeners.size).toBe(0);
  });

  it('asks again after the browser drops the lock, once the page is visible', async () => {
    const { page, state, locks, request, fire } = setup();
    keepScreenAwake({ wakeLock: { request } }, page);
    await settle();
    await locks[0]?.release();
    state.visibilityState = 'hidden';
    fire('visibilitychange');
    expect(request).toHaveBeenCalledTimes(1);
    state.visibilityState = 'visible';
    fire('visibilitychange');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('releases a lock that arrives after it was stopped', async () => {
    const { page, locks, request } = setup();
    keepScreenAwake({ wakeLock: { request } }, page)();
    await settle();
    expect(locks[0]?.released).toBe(true);
  });

  it('tries again on the next tap after a refusal', async () => {
    const { page, request, fire } = setup();
    request.mockImplementationOnce(() => Promise.reject(new Error('NotAllowedError')));
    keepScreenAwake({ wakeLock: { request } }, page);
    await settle();
    fire('pointerup');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('does nothing without the API', () => {
    const { page } = setup();
    expect(() => keepScreenAwake({}, page)()).not.toThrow();
  });
});
