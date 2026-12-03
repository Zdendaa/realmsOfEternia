import type { GameState } from '../state/gameState.js';

/** A 53-bit hash of `text` (cyrb53) in hex: finds damage and differences, hides nothing. */
export function hashText(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16);
}

/** Object keys in one fixed order, so equal data gives equal text. */
const ordered = (_key: string, value: unknown): unknown =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
    : value;

/** Equal for equal data, whatever order its records were filled in. */
export const hashData = (data: unknown) => hashText(JSON.stringify(data, ordered));

/** Two machines (or a game and its loaded save) are in step while these are equal. */
export const hashState = (state: GameState) => hashData(state);
