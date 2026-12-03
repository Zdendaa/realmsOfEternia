import {
  BUILDINGS,
  CONSTRUCTION_RULES,
  RESOURCE_IDS,
  type ResourceCost,
  type ResourceId,
} from '@roe/game-data';
import type { EntityId } from '@roe/shared';
import type { BuildingInstance, ConstructionProgress } from '../state/gameState.js';
import type { UnitInstance } from '../state/units.js';

/** Units of each resource a site needs delivered: its whole cost. */
export const requiredMaterials = (site: Pick<BuildingInstance, 'type'>): ResourceCost =>
  BUILDINGS[site.type].cost;

const total = (amounts: Readonly<Partial<Record<ResourceId, number>>>) =>
  RESOURCE_IDS.reduce((sum, id) => sum + (amounts[id] ?? 0), 0);

/**
 * Work the site may have done so far: the delivered share of its materials times the
 * work required (integers, rounded down). Sites without a cost aren't limited.
 */
export function allowedWork(
  site: Pick<BuildingInstance, 'type'>,
  progress: ConstructionProgress,
): number {
  const needed = total(requiredMaterials(site));
  if (needed === 0) return progress.workRequired;
  const delivered = Math.min(needed, total(progress.delivered));
  return Math.floor((progress.workRequired * delivered) / needed);
}

/** True while builders have delivered material left to work with. */
export const canWork = (site: Pick<BuildingInstance, 'type'>, progress: ConstructionProgress) =>
  progress.workDone < allowedWork(site, progress);

/** Units of material on their way to each site, by resource. */
export type InTransit = Map<EntityId, Partial<Record<ResourceId, number>>>;

/** Counts every unit being fetched (builders with a `deliver` task). */
export function materialsInTransit(units: readonly UnitInstance[]): InTransit {
  const transit: InTransit = new Map();
  for (const u of units)
    if (u.task.kind === 'deliver')
      addTransit(transit, u.task.siteId, u.task.resource, u.task.amount);
  return transit;
}

export function addTransit(
  transit: InTransit,
  siteId: EntityId,
  resource: ResourceId,
  amount: number,
): void {
  const site = transit.get(siteId) ?? {};
  site[resource] = (site[resource] ?? 0) + amount;
  transit.set(siteId, site);
}

/**
 * The next load to fetch for the site: the first resource (display order) it still needs
 * that nobody is fetching yet, as much of it as one trip carries; null when everything
 * is delivered or on its way.
 */
export function missingMaterial(
  site: BuildingInstance,
  progress: ConstructionProgress,
  transit: InTransit,
): { resource: ResourceId; amount: number } | null {
  const required = requiredMaterials(site);
  const coming = transit.get(site.id) ?? {};
  for (const resource of RESOURCE_IDS) {
    const short =
      (required[resource] ?? 0) - (progress.delivered[resource] ?? 0) - (coming[resource] ?? 0);
    if (short > 0) return { resource, amount: Math.min(short, CONSTRUCTION_RULES.carryPerTrip) };
  }
  return null;
}

/** Units of `resource` the site still lacks (delivered ones counted, none on the way). */
export const lackedMaterial = (
  site: BuildingInstance,
  progress: ConstructionProgress,
  resource: ResourceId,
) => Math.max(0, (requiredMaterials(site)[resource] ?? 0) - (progress.delivered[resource] ?? 0));
