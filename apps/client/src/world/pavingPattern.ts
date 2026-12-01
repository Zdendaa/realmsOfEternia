import { createRng, randomRange } from '@roe/shared';

/**
 * The cobble pattern of the village paving: a square tile that repeats without seams,
 * packed with stones of three sizes. Generated in code, so it needs no image asset.
 */
export const PAVING_PATTERN = {
  /** Side of the repeating tile in world units. */
  tile: 8,
  /** Texels per side of the tile. */
  texels: 256,
  /** Packing grid cells per side; every stone covers whole cells. */
  cells: 20,
  /** Stone sizes in cells (either way round), with the chance each is tried first. */
  sizes: [
    { w: 3, d: 2, chance: 0.12 },
    { w: 2, d: 2, chance: 0.2 },
    { w: 2, d: 1, chance: 0.4 },
    { w: 1, d: 1, chance: 1 },
  ],
  /** Width of the joint between two stones, in world units. */
  joint: 0.07,
  /** Rounding of a stone's corners. */
  corner: 0.13,
  /** How far a stone's sides may move inward on their own, so no two look alike. */
  irregular: 0.035,
} as const;

/** One stone, as the rectangle of grid cells it fills (may wrap around the tile). */
export interface PavingStone {
  col: number;
  row: number;
  w: number;
  d: number;
  /** 0..1: picks its tone, and how early it drops out where paving fades. */
  tone: number;
  /** Inward offset of each side: -x, +x, -z, +z. */
  inset: readonly [number, number, number, number];
}

/** Fills the grid, row by row, with the first random size that still fits. */
export function packPavingStones(seed: number): PavingStone[] {
  const { cells, sizes, irregular } = PAVING_PATTERN;
  const rng = createRng(seed);
  const taken = new Array<boolean>(cells * cells).fill(false);
  const index = (col: number, row: number) => (row % cells) * cells + (col % cells);
  const fits = (col: number, row: number, w: number, d: number) => {
    for (let dz = 0; dz < d; dz++) {
      for (let dx = 0; dx < w; dx++) if (taken[index(col + dx, row + dz)]) return false;
    }
    return true;
  };

  const stones: PavingStone[] = [];
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      if (taken[index(col, row)]) continue;
      let w = 1;
      let d = 1;
      for (const size of sizes) {
        if (rng() >= size.chance) continue;
        const turned = rng() < 0.4;
        const tryW = turned ? size.d : size.w;
        const tryD = turned ? size.w : size.d;
        if (!fits(col, row, tryW, tryD)) continue;
        w = tryW;
        d = tryD;
        break;
      }
      for (let dz = 0; dz < d; dz++) {
        for (let dx = 0; dx < w; dx++) taken[index(col + dx, row + dz)] = true;
      }
      const side = () => randomRange(rng, 0, irregular);
      stones.push({ col, row, w, d, tone: rng(), inset: [side(), side(), side(), side()] });
    }
  }
  return stones;
}

/**
 * Four values per texel: the signed distance to its stone's edge (negative in the joint),
 * the stone's tone, and the offset from the texel to the stone's center (x, z). All
 * distances are in world units. The offset lets the shader find the stone's center, so a
 * whole stone is either there or not.
 */
export function buildPavingPattern(seed: number): Float32Array {
  const { tile, texels, cells, joint, corner } = PAVING_PATTERN;
  const cell = tile / cells;
  const texel = tile / texels;
  const data = new Float32Array(texels * texels * 4);

  for (const stone of packPavingStones(seed)) {
    const [left, right, top, bottom] = stone.inset;
    const minX = stone.col * cell + joint / 2 + left;
    const maxX = (stone.col + stone.w) * cell - joint / 2 - right;
    const minZ = stone.row * cell + joint / 2 + top;
    const maxZ = (stone.row + stone.d) * cell - joint / 2 - bottom;
    const centerX = (minX + maxX) / 2;
    const centerZ = (minZ + maxZ) / 2;
    const halfW = (maxX - minX) / 2;
    const halfD = (maxZ - minZ) / 2;
    const radius = Math.min(corner, halfW, halfD);

    // Every texel whose center lies in the stone's cells belongs to it.
    const first = (cellIndex: number) => Math.ceil((cellIndex * cell) / texel - 0.5);
    for (let iz = first(stone.row); iz < first(stone.row + stone.d); iz++) {
      const z = (iz + 0.5) * texel;
      for (let ix = first(stone.col); ix < first(stone.col + stone.w); ix++) {
        const x = (ix + 0.5) * texel;
        const qx = Math.abs(x - centerX) - halfW + radius;
        const qz = Math.abs(z - centerZ) - halfD + radius;
        const outside = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
        const at = ((iz % texels) * texels + (ix % texels)) * 4;
        data[at] = radius - outside - Math.min(Math.max(qx, qz), 0);
        data[at + 1] = stone.tone;
        data[at + 2] = centerX - x;
        data[at + 3] = centerZ - z;
      }
    }
  }
  return data;
}
