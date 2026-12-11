import { FOREST_PACK, type ForestModel } from '@roe/game-data';
import type { Decoration, MapDefinition } from '@roe/shared';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color,
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
  type BatchedMesh,
  type BufferGeometry,
} from 'three';
import { createTreeLooks, type TreeLook } from '../../world/treeLooks';
import type { GroundLevel } from './groundLevel';
import { preloadForestModels, useForestModels } from './forestModels';

/** Sink trees a little so trunks sit well on slopes (the models' roots reach below 0). */
const GROUND_SINK = 0.1;

/** Every tree model in one list: conifers first, then leafy trees. */
const MODELS: readonly ForestModel[] = [...FOREST_PACK.trees.conifer, ...FOREST_PACK.trees.leafy];
preloadForestModels(MODELS);

/** Position of a tree look in `MODELS`. */
const modelIndex = (look: TreeLook) =>
  look.kind === 'conifer' ? look.variant : FOREST_PACK.trees.conifer.length + look.variant;

interface TreesProps {
  map: MapDefinition;
  items: readonly Decoration[];
  /** Ground height lookup; trees are re-seated when it changes (flattening near new buildings). */
  groundLevel: GroundLevel;
  /** Harvested amounts by tree id; trees at 0 are felled and not drawn. */
  resourceNodes: Readonly<Record<number, number>>;
}

interface Placed {
  tree: Decoration;
  model: number;
  shade: number;
}

/** What has been written into one batch: per tree its instance, height and whether it stands. */
interface BatchState {
  instances: Int32Array;
  seatedY: Float64Array;
  standing: Uint8Array;
  ground: GroundLevel | null;
  nodes: Readonly<Record<number, number>> | null;
}

const batches = new WeakMap<BatchedMesh, BatchState>();
/** A number per tree list, so a new list gets a new mesh. */
const generations = new WeakMap<readonly Placed[], number>();
let lastGeneration = 0;

const matrix = new Matrix4();
const position = new Vector3();
const quaternion = new Quaternion();
const euler = new Euler();
const scale = new Vector3();
const color = new Color();

function writeMatrix(mesh: BatchedMesh, instance: number, placed: Placed, y: number) {
  const { tree } = placed;
  position.set(tree.x, y, tree.z);
  quaternion.setFromEuler(euler.set(0, tree.rotation, 0));
  scale.setScalar((MODELS[placed.model] as ForestModel).scale * tree.scale);
  mesh.setMatrixAt(instance, matrix.compose(position, quaternion, scale));
}

/** Adds every model and one instance per tree, colored by its shade (once per mesh). */
function build(mesh: BatchedMesh, geometries: readonly BufferGeometry[], trees: readonly Placed[]) {
  const ids = geometries.map((g) => mesh.addGeometry(g));
  const state: BatchState = {
    instances: new Int32Array(trees.length),
    seatedY: new Float64Array(trees.length).fill(NaN),
    standing: new Uint8Array(trees.length).fill(1),
    ground: null,
    nodes: null,
  };
  trees.forEach((placed, i) => {
    const instance = mesh.addInstance(ids[placed.model] as number);
    state.instances[i] = instance;
    mesh.setColorAt(instance, color.setScalar(placed.shade));
  });
  batches.set(mesh, state);
  return state;
}

/**
 * Forest trees: KayKit Forest pack pines and leafy trees (see `createTreeLooks`), all in
 * one `BatchedMesh` sharing one material, so the whole forest is one draw call per pass
 * (main and shadow) instead of one per model per chunk. Each tree is culled on its own
 * against the camera and the shadow camera. Placing a building re-seats only the trees
 * whose ground height changed; felling hides just the felled tree.
 */
export function Trees({ map, items, groundLevel, resourceNodes }: TreesProps) {
  const assets = useForestModels(MODELS);
  const ref = useRef<BatchedMesh>(null);

  const trees = useMemo(() => {
    const lookOf = createTreeLooks(map);
    return items.map((tree): Placed => {
      const look = lookOf(tree);
      return { tree, model: modelIndex(look), shade: look.shade };
    });
  }, [map, items]);

  const generation = useMemo(() => {
    const next = generations.get(trees) ?? ++lastGeneration;
    generations.set(trees, next);
    return next;
  }, [trees]);

  const capacity = useMemo(() => {
    let vertices = 0;
    let indices = 0;
    for (const g of assets.geometries) {
      vertices += g.getAttribute('position').count;
      indices += g.index?.count ?? 0;
    }
    return { vertices, indices };
  }, [assets]);

  // Layout effect: the instances must be there before the first frame draws.
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const state = batches.get(mesh) ?? build(mesh, assets.geometries, trees);
    if (state.ground !== groundLevel) {
      trees.forEach((placed, i) => {
        const { tree } = placed;
        const y = groundLevel.at(tree.x, tree.z, tree.y) - GROUND_SINK;
        if (y === state.seatedY[i]) return;
        state.seatedY[i] = y;
        writeMatrix(mesh, state.instances[i] as number, placed, y);
      });
      state.ground = groundLevel;
    }
    if (state.nodes !== resourceNodes) {
      trees.forEach(({ tree }, i) => {
        const standing = resourceNodes[tree.id] !== 0 ? 1 : 0;
        if (standing === state.standing[i]) return;
        state.standing[i] = standing;
        mesh.setVisibleAt(state.instances[i] as number, standing === 1);
      });
      state.nodes = resourceNodes;
    }
  }, [assets, trees, groundLevel, resourceNodes]);

  if (trees.length === 0) return null;
  return (
    <batchedMesh
      // A new mesh when the models or the trees change (R3F disposes the old one).
      key={`${assets.material.uuid}:${generation}`}
      ref={ref}
      args={[trees.length, capacity.vertices, capacity.indices, assets.material]}
      castShadow
      receiveShadow
      // Culled per tree instead (perObjectFrustumCulled); the forest spans the map.
      frustumCulled={false}
      // Opaque and depth-tested: draw order doesn't change the picture, and sorting
      // thousands of trees each pass costs more than it saves.
      sortObjects={false}
    />
  );
}
