import {
  BUILDING_PROPS,
  BUILDINGS,
  HEXAGON_PACK,
  PROPS,
  type BuildingDefinition,
  type BuildingId,
  type PropSlot,
} from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { buildingProps, propSlotsOf } from './buildingProps';
import { PAVING_LOOK } from './villagePaving';

/** The ground a slot covers, in the building's local space. */
function covered(slot: PropSlot) {
  const { bounds } = PROPS[slot.prop];
  const scale = slot.scale ?? HEXAGON_PACK.worldScale;
  const turn = ((slot.turn ?? 0) * Math.PI) / 180;
  const corners = [bounds.minX, bounds.maxX].flatMap((x) =>
    [bounds.minZ, bounds.maxZ].map((z) => ({
      x: slot.x + (x * Math.cos(turn) + z * Math.sin(turn)) * scale,
      z: slot.z + (-x * Math.sin(turn) + z * Math.cos(turn)) * scale,
    })),
  );
  const xs = corners.map((c) => c.x);
  const zs = corners.map((c) => c.z);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  };
}

const allSets = Object.entries(BUILDING_PROPS).flatMap(([id, entry]) => {
  const building: BuildingDefinition = BUILDINGS[id as BuildingId];
  const named = [
    ['default', entry.sets] as const,
    ...Object.entries(entry.byModel ?? {}).map(([file, sets]) => [file, sets] as const),
  ];
  return named.flatMap(([model, sets]) =>
    sets.map((set, i) => ({ name: `${id} ${model} #${i}`, id, model, building, set })),
  );
});

describe.each(allSets)('props: $name', ({ building, model, set }) => {
  it('stay inside the footprint, where units never walk', () => {
    const { w, d } = building.footprint;
    for (const slot of set) {
      const box = covered(slot);
      expect(box.minX, slot.prop).toBeGreaterThanOrEqual(-w / 2);
      expect(box.maxX, slot.prop).toBeLessThanOrEqual(w / 2);
      expect(box.minZ, slot.prop).toBeGreaterThanOrEqual(-d / 2);
      expect(box.maxZ, slot.prop).toBeLessThanOrEqual(d / 2);
    }
  });

  it('leave the way to the door clear', () => {
    const offCentre: Record<string, { side: number }> = PAVING_LOOK.doorstep.byModel;
    const door = offCentre[model]?.side ?? 0;
    for (const slot of set) {
      const box = covered(slot);
      const inFront = box.maxZ > building.footprint.d / 2 - 0.9;
      const inWay = box.maxX > door - 0.5 && box.minX < door + 0.5;
      expect(inFront && inWay, slot.prop).toBe(false);
    }
  });

  it('do not overlap unless stacked', () => {
    const ground = set.filter((slot) => !slot.y).map(covered);
    ground.forEach((a, i) => {
      for (const b of ground.slice(i + 1)) {
        const overlaps = a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
        expect(overlaps).toBe(false);
      }
    });
  });
});

describe('building props', () => {
  const house = (id: number, modelPath: string = BUILDINGS.house.modelVariants[id % 2] ?? '') => ({
    definition: BUILDINGS.house,
    footprint: BUILDINGS.house.footprint,
    id,
    x: 10,
    z: 20,
    y: 3,
    rotation: Math.PI / 2,
    modelPath,
  });

  it('exist as files', () => {
    const files = Object.keys(
      import.meta.glob('../../public/assets/models/hexagon/props/*.glb', { query: '?url' }),
    );
    for (const { modelPath } of Object.values(PROPS)) {
      expect(files, modelPath).toContain(`../../public/${modelPath}`);
    }
  });

  it('vary between houses of the same model', () => {
    const sets = [1, 3, 5].map((id) => JSON.stringify(propSlotsOf(house(id))));
    expect(new Set(sets).size).toBe(3);
  });

  it('turn and move with their building', () => {
    const slot = propSlotsOf(house(2))[0];
    const placed = buildingProps(house(2))[0];
    if (!slot || !placed) throw new Error('a house has props');
    // Turned a quarter, local +Z points along world +X and local +X along world -Z.
    expect(placed.x).toBeCloseTo(10 + slot.z);
    expect(placed.z).toBeCloseTo(20 - slot.x);
    expect(placed.y).toBe(3);
  });

  it('are absent where none are listed', () => {
    const field = { ...house(1), definition: BUILDINGS.field };
    expect(buildingProps(field)).toEqual([]);
  });
});
