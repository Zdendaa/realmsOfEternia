import { modelPathOf, PROPS, type PropDefinition, type SettlementLayout } from '@roe/game-data';
import {
  createRng,
  distanceToFootprint,
  randomRange,
  toSlotPoint,
  type HeightField,
  type MapDefinition,
} from '@roe/shared';
import type { PlacedBuilding, SimWorld } from '@roe/sim';
import { createGroundCover, type GroundCover } from './groundCover';
import {
  createGroundMask,
  groundDistanceAt,
  mainStreetWidth,
  GROUND_LOOK,
  pathShape,
  polygonShape,
  shapeDistance,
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

/** Seed offset for prop scattering, independent of other generators. */
const PROP_SEED_OFFSET = 0x9a0f;

export interface PlacedProp {
  definition: PropDefinition;
  x: number;
  y: number;
  z: number;
  rotation: number;
  /** Final uniform scale (definition scale × variation). */
  scale: number;
}

/**
 * The simulation world plus purely cosmetic layers. Cosmetic layers never affect
 * gameplay, so they live only in the client and are never validated by the server.
 */
export interface ClientWorld extends SimWorld {
  props: PlacedProp[];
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

/**
 * Scatters small props behind and beside buildings (never in front of entrances),
 * keeping them off streets, other footprints and each other.
 */
function scatterProps(
  map: MapDefinition,
  layout: SettlementLayout,
  buildings: readonly PlacedBuilding[],
  streets: readonly GroundShape[],
  heights: HeightField,
): PlacedProp[] {
  const rng = createRng(map.seed + PROP_SEED_OFFSET);
  const props: PlacedProp[] = [];
  const { around, models, perBuilding } = layout.props;

  for (const building of buildings) {
    if (!around.includes(building.definition.id as (typeof around)[number])) continue;
    const count = perBuilding.min + Math.floor(rng() * (perBuilding.max - perBuilding.min + 1));

    for (let attempt = 0, placed = 0; placed < count && attempt < count * 12; attempt++) {
      // Angle relative to the entrance direction: skip the front ±60°.
      const relative = randomRange(rng, Math.PI / 3, (Math.PI * 5) / 3);
      const angle = building.rotation + relative;
      const reach = Math.max(building.footprint.w, building.footprint.d) / 2;
      const distance = reach + randomRange(rng, 0.6, 2.2);
      const x = building.x + Math.sin(angle) * distance;
      const z = building.z + Math.cos(angle) * distance;
      const model = models[Math.floor(rng() * models.length)];
      const rotation = randomRange(rng, 0, Math.PI * 2);
      const variation = randomRange(rng, 0.8, 1.2);
      if (!model) continue;

      const blocked =
        buildings.some((b) => distanceToFootprint(b, x, z, 0.4) === 0) ||
        streets.some((street) => shapeDistance(street, x, z) > -0.6) ||
        props.some((p) => Math.hypot(p.x - x, p.z - z) < 1.6);
      if (blocked) continue;

      const definition = PROPS[model];
      props.push({
        definition,
        x,
        y: heights.getHeightAt(x, z),
        z,
        rotation,
        scale: definition.scale * variation,
      });
      placed++;
    }
  }
  return props;
}

/** Adds the cosmetic layers (props, village ground, grass and flowers) to a simulation world. */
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
    props: scatterProps(map, settlement, buildings, streets, heights),
    ground,
    groundCover,
  };
}
