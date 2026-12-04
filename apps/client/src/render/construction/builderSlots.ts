import { BUILDINGS } from '@roe/game-data';
import type { GameState } from '@roe/sim';
import type { EntityId } from '@roe/shared';

/**
 * A construction site's work slot as its dot shows it: nobody there, a builder on the way
 * or fetching material, or a builder at work.
 */
export type SlotLook = 'free' | 'taken' | 'working';

/**
 * Every construction site's work slots, in slot order (`maxBuilders` of them). A builder
 * counts as working only while the simulation says so (at its slot with material left).
 */
export function builderSlots(
  state: Pick<GameState, 'buildings' | 'units'>,
): Map<EntityId, SlotLook[]> {
  const slots = new Map<EntityId, SlotLook[]>();
  for (const b of state.buildings) {
    if (b.status === 'construction') {
      slots.set(
        b.id,
        Array.from({ length: BUILDINGS[b.type].maxBuilders }, () => 'free'),
      );
    }
  }
  for (const unit of state.units) {
    const { task } = unit;
    if (task.kind !== 'build' && task.kind !== 'deliver') continue;
    const site = slots.get(task.siteId);
    if (!site || task.slot >= site.length) continue;
    const working = task.kind === 'build' && unit.activity === 'working';
    if (working || site[task.slot] === 'free') site[task.slot] = working ? 'working' : 'taken';
  }
  return slots;
}

let cachedFor: unknown = null;
let cached = new Map<EntityId, SlotLook[]>();

/** `builderSlots` of `state`, worked out once per state (every site reads it each frame). */
export function builderSlotsOf(state: GameState): Map<EntityId, SlotLook[]> {
  if (state !== cachedFor) {
    cached = builderSlots(state);
    cachedFor = state;
  }
  return cached;
}
