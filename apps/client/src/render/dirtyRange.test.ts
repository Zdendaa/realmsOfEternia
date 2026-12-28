import { InstancedBufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { dirtyAttribute, uploadFirst } from './dirtyRange';

const make = () => new InstancedBufferAttribute(new Float32Array(10 * 2), 2);

describe('dirtyAttribute', () => {
  it('uploads nothing when the same values are written again', () => {
    const attribute = make();
    const dirty = dirtyAttribute(attribute);
    dirty.write(3, [0, 0]);
    dirty.flush();
    expect(attribute.version).toBe(0);
    expect(attribute.updateRanges).toEqual([]);
  });

  it('uploads one span from the first to the last changed item', () => {
    const attribute = make();
    const dirty = dirtyAttribute(attribute);
    dirty.write(2, [1, 2]);
    dirty.write(4, [0, 0]);
    dirty.write(6, [5, 0.1]);
    dirty.flush();
    expect(attribute.version).toBe(1);
    expect(attribute.updateRanges).toEqual([{ start: 4, count: 10 }]);
    expect(Array.from(attribute.array.slice(12, 14))).toEqual([5, Math.fround(0.1)]);
    // 0.1 is stored rounded to 32 bits: writing it again is no change.
    dirty.write(6, [5, 0.1]);
    dirty.flush();
    expect(attribute.version).toBe(1);
  });

  it('keeps a span that no render has uploaded yet', () => {
    const attribute = make();
    const dirty = dirtyAttribute(attribute);
    dirty.write(0, [1, 1]);
    dirty.flush();
    dirty.write(3, [2, 2]);
    dirty.flush();
    expect(attribute.updateRanges).toEqual([
      { start: 0, count: 2 },
      { start: 6, count: 2 },
    ]);
  });

  it('reads values from an offset', () => {
    const attribute = make();
    const dirty = dirtyAttribute(attribute);
    dirty.write(0, [9, 9, 7, 8], 2);
    expect(Array.from(attribute.array.slice(0, 2))).toEqual([7, 8]);
  });
});

describe('uploadFirst', () => {
  it('uploads the used items only, and nothing for none', () => {
    const attribute = make();
    uploadFirst(attribute, 0);
    expect(attribute.version).toBe(0);
    uploadFirst(attribute, 3);
    expect(attribute.updateRanges).toEqual([{ start: 0, count: 6 }]);
    expect(attribute.version).toBe(1);
  });
});
