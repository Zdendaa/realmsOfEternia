import { FOREST_PACK } from '@roe/game-data';
import type { Decoration } from '@roe/shared';
import { initialAmount } from '@roe/sim';
import { useMemo } from 'react';
import type { BufferGeometry } from 'three';
import { preloadForestModels, useForestModels } from './forestModels';
import type { GroundLevel } from './groundLevel';
import { packMatrices } from './instanceData';
import { StaticInstances } from './StaticInstances';

interface RocksProps {
  items: readonly Decoration[];
  /** Ground height lookup; rocks are re-seated when it changes. */
  groundLevel: GroundLevel;
  /** Quarried amounts by rock id: rocks shrink as they are mined and vanish at 0. */
  resourceNodes: Readonly<Record<number, number>>;
}

/** Size of a partly quarried rock: from full size down to this fraction before it vanishes. */
const MIN_ROCK_SIZE = 0.45;
/** The boulders' origin is at ground level with their lower part below it; a little extra sink. */
const GROUND_SINK = 0.05;

const MODELS = FOREST_PACK.rocks;
preloadForestModels(MODELS);

/** Boulder model of a rock, by id (cosmetic, stable). */
const modelOf = (rock: Decoration) => (Math.imul(rock.id, 0x9e3779b1) >>> 16) % MODELS.length;

/**
 * Quarryable rocks: KayKit Forest pack boulders, one instanced mesh per model (about a
 * hundred rocks, so a quarried rock simply repacks them all).
 */
export function Rocks({ items, groundLevel, resourceNodes }: RocksProps) {
  const assets = useForestModels(MODELS);

  const parts = useMemo(() => {
    const standing = items.filter((r) => resourceNodes[r.id] !== 0);
    return MODELS.map((model, index) => ({
      index,
      matrices: packMatrices(
        standing.filter((r) => modelOf(r) === index),
        (r) => {
          const left = resourceNodes[r.id];
          const size =
            left === undefined
              ? 1
              : MIN_ROCK_SIZE + (1 - MIN_ROCK_SIZE) * (left / initialAmount(r));
          return {
            position: [r.x, groundLevel.at(r.x, r.z, r.y) - GROUND_SINK, r.z],
            rotation: [0, r.rotation, 0],
            scale: model.scale * r.scale * size,
          };
        },
      ),
    })).filter((part) => part.matrices.length > 0);
  }, [items, groundLevel, resourceNodes]);

  return (
    <>
      {parts.map((part) => (
        <StaticInstances
          key={part.index}
          geometry={assets.geometries[part.index] as BufferGeometry}
          material={assets.material}
          matrices={part.matrices}
        />
      ))}
    </>
  );
}
