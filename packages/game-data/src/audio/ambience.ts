import type { SoundId } from './sounds.js';

/**
 * Nature ambience by place (S.6): looping layers mixed from what is on the ground the
 * camera looks at. A layer's loudness at its fullest is its sound's `volume`; the rules
 * say how much of it is heard.
 */
export const AMBIENCE = {
  /** The loop of each layer. `null`: no recording yet, so the layer stays silent. */
  layers: {
    /** Wind in grass, insects and birds: a quiet bed, everywhere. */
    meadow: 'ambMeadow',
    forest: 'ambForest',
    water: 'ambWater',
    /** Near the player's own buildings. */
    village: null,
    /** Wing beats of the fliers near the focus (the Orcs' Wyverns). */
    wings: 'ambWings',
    /** A drone over the cave's floor. */
    cave: 'ambCave',
  },
  /** Trees and buildings count within this far of the focus, less the farther they are. */
  radius: 22,
  /**
   * Weighted trees around the focus: the forest layer starts above the first number
   * (scattered trees) and is full at the second (deep in a wood).
   */
  trees: { from: 6, full: 45 },
  /** Distance from the focus to a lake's or the sea's shore: full up to the first, gone at the second. */
  shore: { full: 3, silent: 28 },
  /** Weighted fliers (own, allied or in sight) for the wings layer: it starts above the first and is full at the second (a few Wyverns, not one loop each). */
  fliers: { from: 0.2, full: 2.5 },
  /** `caveGloom` at the focus (0 daylight, 1 deep cave): the drone starts above the first and is full at the second. */
  gloom: { from: 0.45, full: 0.95 },
  /** Weighted own buildings for the village layer at its fullest. */
  buildings: { from: 1, full: 6 },
  /**
   * Zoomed out, the local layers soften (the bed doesn't): unchanged up to the first
   * camera distance, down to `farLevel` at the second.
   */
  zoom: { near: 45, far: 120, farLevel: 0.55 },
  /** How long a layer takes to follow the camera (it gets most of the way there). */
  crossfadeSeconds: 2.5,
  updateMs: 250,
} as const satisfies AmbienceDefinition;

export type AmbienceLayer = 'meadow' | 'forest' | 'water' | 'village' | 'wings' | 'cave';

export interface AmbienceDefinition {
  layers: Record<AmbienceLayer, SoundId | null>;
  radius: number;
  trees: { from: number; full: number };
  shore: { full: number; silent: number };
  buildings: { from: number; full: number };
  fliers: { from: number; full: number };
  gloom: { from: number; full: number };
  zoom: { near: number; far: number; farLevel: number };
  crossfadeSeconds: number;
  updateMs: number;
}
