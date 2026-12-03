import { SKIRMISH_MAP, SKIRMISH_SETTLEMENT, type BuildingId } from '@roe/game-data';
import { createWorld, type BuildingInstance, type Ruin } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { decorateWorld } from './decorateWorld';
import { groundOfState, stampBuilding } from './placedGround';
import { copyGroundMask, groundDistanceAt } from './villageGround';

const world = decorateWorld(createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT), SKIRMISH_SETTLEMENT);
const firstId = world.buildings.length + 1;

const building = (index: number, type: BuildingId, x: number, z: number): BuildingInstance => ({
  id: firstId + index,
  type,
  x,
  z,
  rotation: 0,
  ownerId: 'local',
  status: 'complete',
});

/** Near each other, so that their yards melt together and the order matters. */
const barracks = building(0, 'barracks', 0, 0);
const house = building(1, 'house', 8, 0);
const mill = building(2, 'mill', 0, 9);
const field = building(3, 'field', -30, 0);
const palisade = building(4, 'palisade', 30, 0);
const placed = [barracks, house, mill, field, palisade];

/** The ground of a match played without leaving it: each building stamped when placed. */
function playedGround() {
  const mask = copyGroundMask(world.ground);
  for (const b of placed) stampBuilding(mask, b);
  return mask;
}

const ruinOf = ({ id, type, x, z, rotation, ownerId }: BuildingInstance): Ruin => ({
  id,
  type,
  x,
  z,
  rotation,
  ownerId,
  destroyedAt: 0,
});

describe('the ground of a loaded match', () => {
  it('has the yards and doorsteps of the buildings placed before', () => {
    const played = playedGround();
    const loaded = groundOfState(world.ground, world, { buildings: placed, ruins: [] });
    expect(loaded.data).toEqual(played.data);
    expect(loaded.paving).toEqual(played.paving);
    expect(groundDistanceAt(world.ground, 0, 0)).toBeLessThan(0);
    expect(groundDistanceAt(loaded, 0, 0)).toBeGreaterThan(0);
    expect(loaded.paving).not.toEqual(world.ground.paving);
  });

  it('keeps the yards of ruins', () => {
    const loaded = groundOfState(world.ground, world, {
      buildings: [house, field, palisade],
      ruins: [ruinOf(mill), ruinOf(barracks)],
    });
    expect(loaded.data).toEqual(playedGround().data);
  });

  it('has no gravel under fields and walls', () => {
    const loaded = groundOfState(world.ground, world, { buildings: [field, palisade], ruins: [] });
    expect(loaded.data).toEqual(world.ground.data);
    expect(loaded.paving).toEqual(world.ground.paving);
  });

  it('leaves the starting villages as they are, standing or destroyed', () => {
    const starting = { ...building(0, 'house', 0, 0), id: 1 };
    const standing = groundOfState(world.ground, world, { buildings: [starting], ruins: [] });
    const fallen = groundOfState(world.ground, world, { buildings: [], ruins: [ruinOf(starting)] });
    expect(standing.data).toEqual(world.ground.data);
    expect(fallen.data).toEqual(world.ground.data);
  });
});
