import { CAVE_RULES, depositOf } from '@roe/game-data';
import { caveZoneAt } from '@roe/shared';
import { useGameStore } from '../../state/gameStore';
import { shownAt } from '../fog/knowledge';
import { SmokePuffs, type SmokeEmitter, type SmokeStyle } from '../scene/SmokePuffs';

/** Grey-brown dust shaken loose: slow, wide and short-lived. */
const DUST: SmokeStyle = {
  color: '#8c7f6a',
  opacity: 0.5,
  maxPuffs: 96,
  emitEvery: 0.5,
  lifetime: 2.2,
  rise: 1.2,
  drift: 0.5,
  startSize: 0.3,
  endSize: 0.9,
};

/** Dust over the lair while the dragon stirs: bigger puffs. */
const LAIR_ID = -1;

/**
 * Dust shaken from the cave's ceiling: over every cave mine in sight while the ground
 * trembles (the noise is over the tremble level), and over the dragon's lair while the
 * countdown runs. Cosmetic: it never reads anything the player could not see, and
 * changes nothing in the simulation.
 */
export function CaveDust() {
  const emitters = (): readonly SmokeEmitter[] => {
    const { state, world, ctx } = useGameStore.getState();
    const cave = state.cave;
    const shape = world.cave;
    if (!cave || !shape || cave.dragon.mode === 'slain') return NONE;
    const stirring = cave.dragon.mode === 'asleep' && cave.dragon.stir > 0;
    if (cave.noise < CAVE_RULES.tremble && !stirring) return NONE;
    const found: SmokeEmitter[] = [];
    for (const b of state.buildings) {
      if (b.status !== 'complete' || depositOf(b.type) === undefined) continue;
      if (caveZoneAt(shape, b.x, b.z) !== 'floor' || !shownAt(b.ownerId, b.x, b.z)) continue;
      found.push({ id: b.id, x: b.x, y: ctx.heights.getHeightAt(b.x, b.z) + 3.5, z: b.z });
    }
    const lair = shape.lair;
    if (stirring && lair && shownAt(null, lair.x, lair.z)) {
      found.push({
        id: LAIR_ID,
        x: lair.x,
        y: ctx.heights.getHeightAt(lair.x, lair.z) + 4,
        z: lair.z,
        scale: 1.6,
      });
    }
    return found;
  };
  return <SmokePuffs emitters={emitters} style={DUST} />;
}

const NONE: readonly SmokeEmitter[] = [];
