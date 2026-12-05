/** One model variant of the Forest pack, as the client draws it. */
export interface ForestModel {
  /** Model file, relative to the client's public root. */
  modelPath: string;
  /**
   * Pack units → world units for a decoration of scale 1 (decorations vary 0.5–0.9, so a
   * typical tree is drawn at about 0.7 × this).
   */
  scale: number;
  /** Triangles of the model, for the frame budget (checked when the model was added). */
  triangles: number;
  /**
   * Size of the model in pack units (measured from its mesh when it was added; a test
   * compares them with the file): height above its origin and half its widest extent.
   * Mouse picking turns them into a shape around the drawn tree or rock.
   */
  bounds: { height: number; halfWidth: number };
}

export const forestModelPath = (file: string) => `assets/models/forest/${file}.glb`;

/**
 * KayKit Forest Nature Pack 1.0 FREE (CC0, Kay Lousberg). Only the models in use are copied
 * in (packed to GLB, color variant 1) and live in apps/client/public/assets/models/forest/.
 * Every model shares one 1024² gradient texture, so the client draws all of them with one
 * material. Cosmetic only: the simulation's trees and rocks don't know their model.
 */
export const FOREST_PACK = {
  /** Name of the shared atlas material in every model. */
  atlasMaterial: 'forest',
  /** The pack ships roughness 0.6; foliage and stone look better matte under our sun. */
  roughness: 0.9,
  trees: {
    /**
     * Pines: the whole border ring and the higher ground inside the map. About 8.7 units
     * tall at scale 1 (the old cone trees were 4.4).
     */
    conifer: [
      {
        modelPath: forestModelPath('Tree_4_A'),
        scale: 1.65,
        triangles: 404,
        bounds: { height: 4.93, halfWidth: 1 },
      },
      {
        modelPath: forestModelPath('Tree_4_B'),
        scale: 1.3,
        triangles: 522,
        bounds: { height: 6.57, halfWidth: 1.29 },
      },
    ],
    /** Leafy trees: round and boxy crowns, mixed with pines in the lowland forests. */
    leafy: [
      {
        modelPath: forestModelPath('Tree_1_A'),
        scale: 1.45,
        triangles: 530,
        bounds: { height: 3.9, halfWidth: 1.63 },
      },
      {
        modelPath: forestModelPath('Tree_1_B'),
        scale: 1.25,
        triangles: 636,
        bounds: { height: 4.59, halfWidth: 2 },
      },
      {
        modelPath: forestModelPath('Tree_2_A'),
        scale: 1.3,
        triangles: 336,
        bounds: { height: 4.3, halfWidth: 1.3 },
      },
      {
        modelPath: forestModelPath('Tree_2_B'),
        scale: 1.05,
        triangles: 492,
        bounds: { height: 5.7, halfWidth: 1.85 },
      },
    ],
  },
  /**
   * Quarryable rocks: rounded boulders whose lower half sits below ground (so they seat
   * well on slopes). Scaled so a rock of scale 1 is about 2 units wide, like its blocking
   * radius (`PLACEMENT_RULES.rockRadius` 0.9).
   */
  rocks: [
    {
      modelPath: forestModelPath('Rock_3_A'),
      scale: 2.3,
      triangles: 84,
      bounds: { height: 0.39, halfWidth: 0.48 },
    },
    {
      modelPath: forestModelPath('Rock_3_E'),
      scale: 1.8,
      triangles: 84,
      bounds: { height: 0.7, halfWidth: 0.59 },
    },
    {
      modelPath: forestModelPath('Rock_3_G'),
      scale: 1.15,
      triangles: 168,
      bounds: { height: 1.13, halfWidth: 0.93 },
    },
    {
      modelPath: forestModelPath('Rock_3_J'),
      scale: 1.1,
      triangles: 168,
      bounds: { height: 0.98, halfWidth: 0.99 },
    },
  ],
} as const satisfies {
  atlasMaterial: string;
  roughness: number;
  trees: Record<'conifer' | 'leafy', readonly ForestModel[]>;
  rocks: readonly ForestModel[];
};

export type TreeKind = keyof typeof FOREST_PACK.trees;

/** The widest drawn half-width, in world units, of a scale-1 decoration made of `models`. */
const widest = (models: readonly ForestModel[]) =>
  Math.max(...models.map((m) => m.bounds.halfWidth * m.scale));

/**
 * How wide trees and rocks are drawn near the ground (radius at scale 1): the world
 * generator keeps a rock at least both radii from every tree, so no rock stands inside a
 * trunk or a pine. Trees count with the pines' width: their lowest branches are their widest
 * and reach the ground, while leafy crowns are wider but start above any rock.
 */
export const DECORATION_BODIES = {
  tree: widest(FOREST_PACK.trees.conifer),
  rock: widest(FOREST_PACK.rocks),
} as const;
