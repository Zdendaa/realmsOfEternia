import type { BufferAttribute } from 'three';

/**
 * Writes into an instance attribute and uploads only what changed. Each write compares the
 * new values with the array, which always holds what the GPU last received (every change
 * is uploaded at the next `flush`), and widens one dirty span of items; `flush` uploads
 * that span alone, or nothing. A unit standing still or replaying the same looped clip
 * writes the same numbers every frame, so most frames upload a small part of the buffer.
 */
export interface DirtyAttribute {
  readonly attribute: BufferAttribute;
  /** Writes item `index` from `values` (starting at `offset`). */
  write(index: number, values: ArrayLike<number>, offset?: number): void;
  /** Uploads the changed span, if any, at the next render. */
  flush(): void;
}

export function dirtyAttribute(attribute: BufferAttribute): DirtyAttribute {
  const array = attribute.array as Float32Array;
  const size = attribute.itemSize;
  let first = Infinity;
  let last = -1;
  return {
    attribute,
    write(index, values, offset = 0) {
      const base = index * size;
      let changed = false;
      for (let k = 0; k < size; k++) {
        const old = array[base + k];
        array[base + k] = values[offset + k] as number;
        // Compared after storing, so both sides are rounded to 32 bits alike.
        if (array[base + k] !== old) changed = true;
      }
      if (!changed) return;
      if (index < first) first = index;
      if (index > last) last = index;
    },
    flush() {
      if (last < first) return;
      // A span still waiting for a render stays listed: three.js clears the list when it
      // uploads. Dropping it here would leave the card stale for good, because the array
      // already holds the values and writing them again marks nothing.
      attribute.addUpdateRange(first * size, (last - first + 1) * size);
      attribute.needsUpdate = true;
      first = Infinity;
      last = -1;
    },
  };
}

/**
 * Uploads the first `count` items of an attribute whose instances all change each frame
 * (smoke puffs, health bars), and nothing when there are none.
 */
export function uploadFirst(attribute: BufferAttribute, count: number): void {
  if (count <= 0) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}
