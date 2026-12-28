import { describe, expect, it } from 'vitest';
import type { RenderedUnit } from '../renderedUnits';
import { gearJobOf } from './gearJob';

const unit = (over: Partial<RenderedUnit>) =>
  ({ activity: 'idle', work: 'build', profession: null, carrying: null, ...over }) as RenderedUnit;

describe('gearJobOf', () => {
  it('follows the work of a working unit', () => {
    expect(gearJobOf(unit({ activity: 'working', work: 'chop' }))).toBe('chop');
    expect(gearJobOf(unit({ activity: 'working', work: 'mine' }))).toBe('mine');
    expect(gearJobOf(unit({ activity: 'working', work: 'build' }))).toBe('build');
    expect(gearJobOf(unit({ activity: 'working', work: 'sow' }))).toBe('sack');
    expect(gearJobOf(unit({ activity: 'working', work: 'reap' }))).toBe('sack');
  });
  it('gives a peon the sack for its goods, else the hammer', () => {
    expect(gearJobOf(unit({ activity: 'walking', carrying: 'wood' }))).toBe('sack');
    expect(gearJobOf(unit({ activity: 'idle' }))).toBe('build');
  });
  it('never gives a worker the hammer', () => {
    const worker = (over: Partial<RenderedUnit>) =>
      gearJobOf(unit({ type: 'peonWorker', ...over }));
    expect(worker({ activity: 'walking', profession: 'woodcutter' })).toBe('chop');
    expect(worker({ activity: 'working', work: 'sow', profession: 'woodcutter' })).toBe('chop');
    expect(worker({ activity: 'idle', profession: 'miner' })).toBe('mine');
    expect(worker({ activity: 'idle', profession: 'miller' })).toBe('sack');
    expect(worker({ activity: 'walking', profession: 'miner', carrying: 'gold' })).toBe('sack');
    expect(worker({ activity: 'idle' })).toBe('sack');
    expect(
      worker({ activity: 'working', work: 'mine', profession: 'stonecutter', carrying: 'stone' }),
    ).toBe('mine');
  });
});
