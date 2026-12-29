import { type Decoration, type EntityId, type Vec2 } from '@roe/shared';
import {
  areEnemies,
  isAlive,
  isWalkable,
  remainingAmount,
  takesOrders,
  type BuildingInstance,
  type SimWorld,
} from '@roe/sim';
import { Raycaster, Vector2, Vector3, type Camera, type Ray } from 'three';
import {
  createPickShapes,
  MAX_PICK_HEIGHT,
  MAX_PICK_RADIUS,
  type PickShape,
} from '../world/resourceShapes';
import { knownBuildings } from '../render/fog/knowledge';
import { pickBuilding } from '../render/picking/pickBuilding';
import { graveAt, unitAt } from '../render/picking/screenPick';
import { pickGround } from '../render/placement/groundPick';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { snapOrderPoint } from './orderSnap';
import { pickResource } from './resourcePick';

/** Ground under the pointer. */
export interface GroundTarget {
  x: number;
  y: number;
  z: number;
  /** Units can walk here (nav grid: no water, steep slope, building, tree or rock). */
  walkable: boolean;
  /**
   * Where units sent here end up: this point when walkable, else the nearest walkable
   * spot (outside the playable area: the nearest one to its edge); null only when
   * nothing walkable is anywhere near.
   */
  reachable: Vec2 | null;
  /**
   * The tree or rock under the pointer: the first one the ray hits, anywhere on its
   * drawn model, not only at its foot (depleted ones are gone).
   */
  resource: Decoration | null;
  /** The resource can be harvested: inside the playable area, with something left. */
  harvestable: boolean;
}

/**
 * Everything under one screen point, in layers. Selection, unit commands and the hover
 * cursor all read this, each with its own priority, so they always agree.
 */
export interface PointerTarget {
  /** An own unit drawn under the pointer (screen-space pick). */
  unitId: EntityId | null;
  /** A living enemy unit drawn under the pointer (when no own unit is). */
  enemyId: EntityId | null;
  /** An own fallen hero's grave under the pointer. */
  graveId: EntityId | null;
  /** The building whose box the ray hits first. */
  building: BuildingInstance | null;
  /** Where the ray hits the terrain; null if it misses (sky, beyond the map). */
  ground: GroundTarget | null;
}

const raycaster = new Raycaster();
const ndc = new Vector2();
const hit = new Vector3();

/** The local player's units that take orders (workers don't, so they can't be selected). */
export const ownUnitIds = (): EntityId[] =>
  useGameStore
    .getState()
    .state.units.filter((u) => u.ownerId === LOCAL_PLAYER && isAlive(u) && takesOrders(u))
    .map((u) => u.id);

/** Living units of the local player's enemies (what attacks can target). */
export function enemyUnitIds(): EntityId[] {
  const { units, teams } = useGameStore.getState().state;
  return units
    .filter((u) => isAlive(u) && areEnemies(teams, LOCAL_PLAYER, u.ownerId))
    .map((u) => u.id);
}

/** Where units ordered to (x, z) end up (see `snapOrderPoint`), for the local player. */
export function orderPoint(x: number, z: number): Vec2 | null {
  const { ctx, world } = useGameStore.getState();
  return snapOrderPoint(world.map, ctx.nav, LOCAL_PLAYER, x, z);
}

/** Pick shapes of one world's trees and rocks, made when first needed. */
const shapes = new WeakMap<
  SimWorld,
  { make: (d: Decoration) => PickShape; made: Map<number, PickShape> }
>();
function shapeOf(world: SimWorld, d: Decoration): PickShape {
  let entry = shapes.get(world);
  if (!entry) {
    entry = { make: createPickShapes(world.map), made: new Map() };
    shapes.set(world, entry);
  }
  let shape = entry.made.get(d.id);
  if (!shape) {
    shape = entry.make(d);
    entry.made.set(d.id, shape);
  }
  return shape;
}

/**
 * The tree or rock the ray hits first, on its drawn model: trunk, crown or boulder. Only
 * nodes near the part of the ray that is low enough to touch one are tested.
 */
function resourceUnder(ray: Ray, ground: Vector3): Decoration | null {
  const { world, state, heights } = useGameStore.getState();
  // Back along the ray from the ground hit up to the tallest model's top (plus slack for
  // slopes): trees, and only trees, can be hit anywhere along that stretch.
  const rise = MAX_PICK_HEIGHT + 3;
  const along = Math.min(60, rise / Math.max(-ray.direction.y, 0.05));
  const x0 = ground.x - ray.direction.x * along;
  const z0 = ground.z - ray.direction.z * along;
  const candidates = world.obstacleIndex.query({
    minX: Math.min(x0, ground.x) - MAX_PICK_RADIUS,
    maxX: Math.max(x0, ground.x) + MAX_PICK_RADIUS,
    minZ: Math.min(z0, ground.z) - MAX_PICK_RADIUS,
    maxZ: Math.max(z0, ground.z) + MAX_PICK_RADIUS,
  });
  return pickResource(
    ray,
    candidates,
    (d) => shapeOf(world, d),
    (x, z) => heights.getHeightAt(x, z),
    (d) => state.resourceNodes[d.id] === 0, // depleted: gone from the world
  );
}

/** Picks every layer under client point (x, y) on `element` with one ray. */
export function pickPointerTarget(
  element: HTMLElement,
  camera: Camera,
  x: number,
  y: number,
  /** Widens the screen-space pick of units and graves (fingers are blunter). */
  reach = 1,
): PointerTarget {
  const { state, heights, ctx, world } = useGameStore.getState();
  const rect = element.getBoundingClientRect();
  ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const ray = raycaster.ray;

  const unitId = unitAt(ownUnitIds(), camera, rect, x, y, reach);
  const enemyId = unitId === null ? unitAt(enemyUnitIds(), camera, rect, x, y, reach) : null;
  const graves = state.graves
    .filter((g) => g.ownerId === LOCAL_PLAYER)
    .map((g) => ({ id: g.id, x: g.x, y: heights.getHeightAt(g.x, g.z), z: g.z }));
  const graveId = graves.length > 0 ? graveAt(graves, camera, rect, x, y, reach) : null;
  const building = pickBuilding(ray, knownBuildings(state), heights);
  let ground: GroundTarget | null = null;
  if (pickGround(ray, heights, hit)) {
    const walkable = isWalkable(ctx.nav, hit.x, hit.z, LOCAL_PLAYER);
    const resource = resourceUnder(ray, hit);
    ground = {
      x: hit.x,
      y: hit.y,
      z: hit.z,
      walkable,
      reachable: orderPoint(hit.x, hit.z),
      resource,
      harvestable:
        resource !== null && remainingAmount(world, state.resourceNodes, resource.id) > 0,
    };
  }
  return { unitId, enemyId, graveId, building, ground };
}
