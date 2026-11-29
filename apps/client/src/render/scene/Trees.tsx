import { useGLTF } from '@react-three/drei';
import { FOREST_PACK, type ForestModel } from '@roe/game-data';
import type { Decoration, MapDefinition } from '@roe/shared';
import { useEffect, useMemo } from 'react';
import { Mesh, MeshStandardMaterial, type BufferGeometry } from 'three';
import { createTreeLooks, type TreeLook } from '../../world/treeLooks';
import { boundsOverlap, GENERATED_GROUND, type GroundLevel } from './groundLevel';
import { groupIntoChunks, packColors, packMatrices } from './instanceData';
import { publicUrl } from './settlement/modelAssets';
import { StaticInstances } from './StaticInstances';

/** Sink trees a little so trunks sit well on slopes (the models' roots reach below 0). */
const GROUND_SINK = 0.1;
/** World-space size of one culling chunk. */
const CHUNK_SIZE = 60;

/** Every tree model in one list: conifers first, then leafy trees. */
const MODELS: readonly ForestModel[] = [...FOREST_PACK.trees.conifer, ...FOREST_PACK.trees.leafy];
const URLS = MODELS.map((m) => publicUrl(m.modelPath));
useGLTF.preload(URLS, false);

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

/** One chunk's instances, split by model. */
function packChunk(key: string, items: readonly Placed[], ground: GroundLevel) {
  const xs = items.map((p) => p.tree.x);
  const zs = items.map((p) => p.tree.z);
  const byModel = MODELS.map((model, index) => {
    const placed = items.filter((p) => p.model === index);
    return {
      model: index,
      matrices: packMatrices(placed, ({ tree }) => ({
        position: [tree.x, ground.at(tree.x, tree.z, tree.y) - GROUND_SINK, tree.z],
        rotation: [0, tree.rotation, 0],
        scale: model.scale * tree.scale,
      })),
      colors: packColors(placed, (p, c) => c.setScalar(p.shade)),
    };
  }).filter((part) => part.matrices.length > 0);
  return {
    key,
    items,
    bounds: {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    },
    byModel,
  };
}

type TreeChunk = ReturnType<typeof packChunk>;

/**
 * Last packed result per base chunk. Felling only ever removes trees, so a chunk whose
 * standing-tree count and ground are unchanged can reuse its buffers; only the chunk
 * that lost a tree is repacked. (Module-level cache keyed by the chunk object, which
 * lives as long as the world.)
 */
const packedChunks = new WeakMap<
  TreeChunk,
  { ground: GroundLevel; standing: number; chunk: TreeChunk }
>();

/** The single mesh's geometry of each tree model, and one material they all share. */
function useTreeAssets() {
  const loaded = useGLTF(URLS, false);
  const assets = useMemo(() => {
    const geometries: BufferGeometry[] = [];
    let source: MeshStandardMaterial | null = null;
    for (const gltf of loaded) {
      let geometry: BufferGeometry | null = null;
      gltf.scene.traverse((o) => {
        if (geometry || !(o instanceof Mesh)) return;
        geometry = o.geometry as BufferGeometry;
        if (!source && o.material instanceof MeshStandardMaterial) source = o.material;
      });
      if (!geometry) throw new Error('Tree model has no mesh');
      geometries.push(geometry);
    }
    if (!source) throw new Error('Tree models have no standard material');
    // All models use the same atlas: one material (and texture) for every variant.
    const material = (source as MeshStandardMaterial).clone();
    material.roughness = FOREST_PACK.roughness;
    return { geometries, material };
  }, [loaded]);
  useEffect(() => () => assets.material.dispose(), [assets]);
  return assets;
}

/**
 * Forest trees: KayKit Forest pack pines and leafy trees (see `createTreeLooks`). Trees
 * are split into world-space chunks; each chunk draws one instanced mesh per model it
 * contains, all sharing one material. After a placement only chunks touching the changed
 * terrain are re-seated, and felling repacks only the felled tree's chunk.
 */
export function Trees({ map, items, groundLevel, resourceNodes }: TreesProps) {
  const assets = useTreeAssets();

  const base = useMemo(() => {
    const lookOf = createTreeLooks(map);
    const placed = items.map((tree): Placed & { x: number; z: number } => {
      const look = lookOf(tree);
      return { tree, model: modelIndex(look), shade: look.shade, x: tree.x, z: tree.z };
    });
    return groupIntoChunks(placed, CHUNK_SIZE).map((chunk) =>
      packChunk(chunk.key, chunk.items, GENERATED_GROUND),
    );
  }, [map, items]);

  // Chunks re-seated on flattened ground or missing felled trees get new buffers; the
  // rest keep the base ones.
  const chunks = useMemo(
    () =>
      base.map((chunk) => {
        const standing = chunk.items.filter((p) => resourceNodes[p.tree.id] !== 0);
        const reseat = groundLevel.changed.some((area) => boundsOverlap(area, chunk.bounds));
        if (standing.length === chunk.items.length && !reseat) return chunk;
        const ground = reseat ? groundLevel : GENERATED_GROUND;
        const cached = packedChunks.get(chunk);
        if (cached?.ground === ground && cached.standing === standing.length) return cached.chunk;
        const packed = { ...packChunk(chunk.key, standing, ground), bounds: chunk.bounds };
        packedChunks.set(chunk, { ground, standing: standing.length, chunk: packed });
        return packed;
      }),
    [base, groundLevel, resourceNodes],
  );

  return (
    <>
      {chunks.map((chunk) => (
        <group key={chunk.key}>
          {chunk.byModel.map((part) => (
            <StaticInstances
              key={part.model}
              geometry={assets.geometries[part.model] as BufferGeometry}
              material={assets.material}
              matrices={part.matrices}
              colors={part.colors}
            />
          ))}
        </group>
      ))}
    </>
  );
}
