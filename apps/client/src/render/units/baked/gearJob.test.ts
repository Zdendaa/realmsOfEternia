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
  it('shows the sack while carrying goods and the building`s job while walking', () => {
    expect(gearJobOf(unit({ activity: 'walking', carrying: 'wood' }))).toBe('sack');
    expect(gearJobOf(unit({ activity: 'walking', profession: 'woodcutter' }))).toBe('chop');
    expect(gearJobOf(unit({ activity: 'walking', profession: 'miner' }))).toBe('mine');
    expect(gearJobOf(unit({ activity: 'idle', profession: 'miller' }))).toBe('sack');
    expect(gearJobOf(unit({ activity: 'idle' }))).toBe('build');
  });
});
