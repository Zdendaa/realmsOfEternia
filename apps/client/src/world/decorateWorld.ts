import { modelPathOf, type SettlementLayout } from '@roe/game-data';
import { toSlotPoint } from '@roe/shared';
import type { SimWorld } from '@roe/sim';
import { createGroundCover, type GroundCover } from './groundCover';
import {
  createGroundMask,
  groundDistanceAt,
  mainStreetWidth,
  GROUND_LOOK,
  pathShape,
  polygonShape,
  stampShape,
  yardShape,
  type GroundMask,
  type GroundShape,
} from './villageGround';
import {
  doorstepPaving,
  squarePaving,
  stampPaving,
  streetPaving,
  type PavingShape,
} from './villagePaving';

/**
 * The simulation world plus purely cosmetic layers. Cosmetic layers never affect
 * gameplay, so they live only in the client and are never validated by the server.
 */
export interface ClientWorld extends SimWorld {
  /** Gravel of the starting villages: paths, squares and yards. */
  ground: GroundMask;
  groundCover: GroundCover;
}

/** The streets of every start (its square and paths, as drawn) and their paving. */
function villageStreets(world: SimWorld, settlement: SettlementLayout) {
  const { mainPaths, square } = settlement.ground;
  const streets: GroundShape[] = [];
  const paved: PavingShape[] = [];
  world.slots.forEach((slot, slotIndex) => {
    const corners = square.map((corner) => toSlotPoint(slot, corner));
    const center = {
      x: corners.reduce((sum, c) => sum + c.x, 0) / corners.length,
      z: corners.reduce((sum, c) => sum + c.z, 0) / corners.length,
    };
    // `world.paths` lists each start's paths in the layout's order, start after start.
    const first = slotIndex * settlement.paths.length;
    const paths = world.paths.slice(first, first + settlement.paths.length);
    paths.forEach((path, i) => {
      const main = mainPaths.includes(i);
      streets.push(pathShape(path, main ? mainStreetWidth(center) : () => GROUND_LOOK.width.lane));
      if (main) paved.push(streetPaving(path, center, world.map.seed));
    });
    streets.push(polygonShape(corners));
    paved.push(squarePaving(corners));
  });
  return { streets, paved };
}

/** Adds the cosmetic layers (village ground, grass and flowers) to a simulation world. */
export function decorateWorld(world: SimWorld, settlement: SettlementLayout): ClientWorld {
  const { map, heights, buildings, water } = world;
  const { streets, paved } = villageStreets(world, settlement);
  const yards = buildings.flatMap((b) => yardShape(b) ?? []);
  const ground = createGroundMask(map.size, map.seed);
  for (const shape of [...streets, ...yards]) stampShape(ground, shape);
  // Starting buildings are numbered in this order (`createState`), which picks their models.
  const doorsteps = buildings.flatMap(
    (b, i) => doorstepPaving({ ...b, modelPath: modelPathOf(b.definition, i + 1) }) ?? [],
  );
  for (const paving of [...paved, ...doorsteps]) stampPaving(ground, paving);
  const groundCover = createGroundCover({
    map,
    heights,
    water,
    footprints: buildings,
    gravelDistanceAt: (x, z) => groundDistanceAt(ground, x, z),
  });

  return {
    ...world,
    ground,
    groundCover,
  };
}
