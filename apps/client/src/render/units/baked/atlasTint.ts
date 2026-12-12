import type { AtlasCell } from '@roe/game-data';
import type { Texture } from 'three';
import { measureCellLuma, type AtlasTint } from './bakedSkinMaterial';

/** Brightness gain where the atlas can't be measured (about right for mid-tone swatches). */
const FALLBACK_GAIN = 2.2;

/**
 * Atlas cell roles of a character (1 = team color, 2 = profession color) and per-cell
 * gains measured from its texture.
 */
export function atlasTint(
  character: {
    tint: {
      grid: readonly [number, number];
      team: readonly AtlasCell[];
      profession?: readonly AtlasCell[];
    };
  },
  map: Texture | null,
): AtlasTint {
  const [columns, rows] = character.tint.grid;
  const roles = new Array<number>(columns * rows).fill(0);
  for (const [c, r] of character.tint.team) roles[r * columns + c] = 1;
  for (const [c, r] of character.tint.profession ?? []) roles[r * columns + c] = 2;
  const luma = measureCellLuma(map?.image as CanvasImageSource | undefined, character.tint.grid);
  const gains = roles.map((_, i) => {
    const l = luma?.[i] ?? 0;
    return l > 0.01 ? 1 / l : FALLBACK_GAIN;
  });
  return { grid: character.tint.grid, roles, gains };
}
