import {
  AMBIENCE,
  isFlying,
  isWall,
  type AmbienceDefinition,
  type AmbienceLayer,
} from '@roe/game-data';
import { caveGloom, type PlayerId } from '@roe/shared';
import { areAllies, createPointGrid, isDepleted, isVisible } from '@roe/sim';
import { cameraEar } from '../../render/camera/cameraFocus';
import { useGameStore } from '../../state/gameStore';
import { startLoop, type Loop } from '../engine';
import { ambienceMix, shoreDistance, weightAround, type AmbienceScene } from './mix';

const TREE_CELL = 8;

let last: { scene: AmbienceScene; levels: Record<AmbienceLayer, number> } | null = null;

/**
 * Plays the nature around the ground the camera looks at, for `player`: every layer's
 * loop runs all the time, and a timer (never the render loop) moves their levels.
 * Returns how to stop.
 */
export function startAmbience(player: PlayerId): () => void {
  const rules: AmbienceDefinition = AMBIENCE;
  const loops: [AmbienceLayer, Loop][] = [];
  for (const [layer, sound] of Object.entries(rules.layers)) {
    if (sound) loops.push([layer as AmbienceLayer, startLoop(sound, 0)]);
  }
  const { world } = useGameStore.getState();
  const trees = createPointGrid(
    world.decorations.filter((d) => d.kind === 'tree'),
    TREE_CELL,
  );

  const update = () => {
    const { state, ctx } = useGameStore.getState();
    const vision = ctx.visions.get(player);
    const { x, z, distance } = cameraEar;
    const { radius } = rules;
    const near = trees.query({
      minX: x - radius,
      maxX: x + radius,
      minZ: z - radius,
      maxZ: z + radius,
    });
    const scene: AmbienceScene = {
      trees: weightAround(
        near.filter((tree) => !isDepleted(state, tree.id)),
        cameraEar,
        radius,
      ),
      shore: shoreDistance(world.water, cameraEar),
      // Only one's own, so the sound can't give away what the fog hides.
      buildings: weightAround(
        state.buildings.filter((b) => b.ownerId === player && !isWall(b.type)),
        cameraEar,
        radius,
      ),
      // Fliers of the player's side or in sight (never what the fog hides).
      fliers: weightAround(
        state.units.filter(
          (u) =>
            u.diedAt === null &&
            isFlying(u.type) &&
            (areAllies(state.teams, player, u.ownerId) ||
              (vision !== undefined && isVisible(vision, u.x, u.z))),
        ),
        cameraEar,
        radius,
      ),
      gloom: world.cave ? caveGloom(world.cave, x, z) : 0,
      distance,
    };
    const levels = ambienceMix(scene, rules);
    for (const [layer, loop] of loops) loop.setLevel(levels[layer], rules.crossfadeSeconds);
    last = { scene, levels };
  };

  update();
  const timer = window.setInterval(update, rules.updateMs);
  return () => {
    window.clearInterval(timer);
    for (const [, loop] of loops) loop.stop();
  };
}

/** For the browser checks: what was last found around the focus, and the levels. */
export const ambienceDebug = () => last;
