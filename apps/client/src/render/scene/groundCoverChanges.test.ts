import { BUILDINGS, type BuildingDefinition, type BuildingId } from '@roe/game-data';
import { createRng, distanceToFootprint } from '@roe/shared';
import { toPlacedFootprint, type Ruin } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import type { GroundCoverItem } from '../../world/groundCover';
import { shapeDistance, yardShape, type YardBuilding } from '../../world/villageGround';
import { chunkChanges, coverBlockers, coverRuins, keptItems } from './groundCoverChanges';

const building = (type: BuildingId, x: number, z: number, quarterTurns = 0): YardBuilding => {
  const rotation = (quarterTurns * Math.PI) / 2;
  return {
    ...toPlacedFootprint({ type, x, z, rotation }),
    definition: BUILDINGS[type] as BuildingDefinition,
  };
};

const ruin = (id: number, type: BuildingId, x: number, z: number): Ruin => ({
  id,
  type,
  x,
  z,
  rotation: 0,
  ownerId: null,
  destroyedAt: 0,
});

const chunk = { minX: 0, maxX: 40, minZ: 0, maxZ: 40 };

/** A village of every yard kind spread over and around the chunk. */
const village = [
  building('house', 6, 6),
  building('house', 20, 30, 1),
  building('barracks', 34, 12, 2),
  building('field', 14, 18),
  building('mill', 46, 20, 3),
  building('storehouse', -6, 36),
  building('lumbermill', 60, 60),
  building('market', 28, -4, 1),
];

function items(count: number): GroundCoverItem[] {
  const rng = createRng(7);
  return Array.from({ length: count }, () => ({
    x: rng() * 40,
    y: 0,
    z: rng() * 40,
    rotation: 0,
    scale: 1,
    variant: 0,
  }));
}

describe('ground cover changes', () => {
  it('keeps exactly what testing every yard on the map keeps', () => {
    const all = items(20_000);
    const blockers = coverBlockers(village);
    const changes = chunkChanges(chunk, blockers, []);
    // The old rule: every touching footprint, and every yard anywhere.
    const touching = village.filter((b) => changes.touching.some((c) => c.building === b));
    const everyYard = village.flatMap((b) => yardShape(b) ?? []);
    const expected = all.filter(
      (t) =>
        !touching.some((f) => distanceToFootprint(f, t.x, t.z, 0.4) === 0) &&
        !everyYard.some((yard) => shapeDistance(yard, t.x, t.z) > -0.2),
    );
    const kept = keptItems(all, changes);
    expect(kept).toEqual(expected);
    // The test means something: cover was removed, and yards were left out.
    expect(kept.length).toBeLessThan(all.length);
    expect(changes.yards.length).toBeLessThan(everyYard.length);
  });

  it('changes the signature only for buildings and ruins that reach the chunk', () => {
    const base = chunkChanges(chunk, coverBlockers(village), []).signature;
    const far = chunkChanges(
      chunk,
      coverBlockers([...village, building('house', 120, 120)]),
      coverRuins([ruin(1, 'house', -90, 10)]),
    ).signature;
    expect(far).toBe(base);

    const near = coverBlockers([...village, building('house', 30, 30)]);
    expect(chunkChanges(chunk, near, []).signature).not.toBe(base);
    const ruined = coverRuins([ruin(2, 'house', 44, 44)]);
    expect(chunkChanges(chunk, coverBlockers(village), ruined).signature).not.toBe(base);
  });

  it('builds the same signature from new objects for the same buildings', () => {
    const again = village.map((b) => ({ ...b }));
    expect(chunkChanges(chunk, coverBlockers(again), []).signature).toBe(
      chunkChanges(chunk, coverBlockers(village), []).signature,
    );
  });

  it('leaves walls out of the ruins that level the ground', () => {
    expect(coverRuins([ruin(3, 'palisade', 10, 10)])).toEqual([]);
  });
});
