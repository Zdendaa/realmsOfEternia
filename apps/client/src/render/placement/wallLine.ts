import { isWall, type BuildingId } from '@roe/game-data';
import type { Vec2 } from '@roe/shared';
import {
  budgetWall,
  EMPTY_STOCK,
  findCutOff,
  planWall,
  snapWallLine,
  validateCommand,
  type CutOff,
  type PlaceWallCommand,
} from '@roe/sim';
import { Raycaster, Vector2, Vector3, type Camera } from 'three';
import { selectedBuilders } from '../../input/buildingOrders';
import { LOCAL_PLAYER, useGameStore } from '../../state/gameStore';
import { usePlacementStore } from '../../state/placementStore';
import { segmentEnds } from '../walls/wallLayout';
import { pickGround } from './groundPick';

/** A drag starting this close to the end of an own wall starts on that end. */
const SNAP_TO_END = 1.6;

const raycaster = new Raycaster();
const ndc = new Vector2();
const hit = new Vector3();

/** The ground point under a window position, or null. */
export function groundAt(element: HTMLElement, camera: Camera, x: number, y: number): Vec2 | null {
  const rect = element.getBoundingClientRect();
  ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const point = pickGround(raycaster.ray, useGameStore.getState().heights, hit);
  return point ? { x: point.x, z: point.z } : null;
}

/** Where a drag starting at `point` begins: an own wall's end nearby, else the grid. */
export function snapStart(point: Vec2): Vec2 {
  let best: Vec2 | null = null;
  let bestDistance = SNAP_TO_END;
  for (const wall of useGameStore.getState().state.buildings) {
    if (wall.ownerId !== LOCAL_PLAYER || !isWall(wall.type)) continue;
    for (const end of segmentEnds(wall)) {
      const distance = Math.hypot(end.x - point.x, end.z - point.z);
      if (distance < bestDistance) {
        best = end;
        bestDistance = distance;
      }
    }
  }
  return best ?? { x: Math.round(point.x) + 0, z: Math.round(point.z) + 0 };
}

const NOTHING_CUT: CutOff = { units: 0, sites: 0 };

/** The command a release at `point` would send, with its preview. */
export function previewLine(building: BuildingId, anchor: Vec2, point: Vec2) {
  const { ctx, state, world, heights } = useGameStore.getState();
  const line = snapWallLine(anchor, point);
  const command: PlaceWallCommand = { type: 'placeWall', building, ...line };
  const stock = state.stocks[LOCAL_PLAYER] ?? EMPTY_STOCK;
  const planned = planWall(world, state, building, line.from, line.to, heights);
  const plan = budgetWall(building, planned, stock);
  const fresh = plan.segments.filter((s) => s.status === 'ok');
  const blocked = plan.segments.filter((s) => s.status === 'blocked');
  const check = validateCommand(ctx, state, LOCAL_PLAYER, command);
  return {
    command,
    segments: plan.segments,
    preview: {
      count: fresh.length,
      unaffordable: plan.segments.filter((s) => s.status === 'unaffordable').length,
      blocked: blocked.length,
      blockedIssue: blocked[0]?.issues[0] ?? null,
      check,
      cutOff: fresh.length ? findCutOff(ctx, state, LOCAL_PLAYER, building, fresh) : NOTHING_CUT,
    },
  };
}

/** Builds the line from `anchor` to `point`, warning when it shuts something in. */
export function commitWall(building: BuildingId, anchor: Vec2, point: Vec2): boolean {
  // Planned again now, against the state as it is.
  const line = previewLine(building, anchor, point);
  const command = { ...line.command, ...selectedBuilders() };
  if (!useGameStore.getState().dispatch(command).ok) return false;
  const { units, sites } = line.preview.cutOff;
  if (units > 0 || sites > 0) usePlacementStore.getState().setWallWarning(line.preview.cutOff);
  return true;
}
