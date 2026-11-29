import { useGLTF } from '@react-three/drei';
import { FOREST_PACK, type ForestModel } from '@roe/game-data';
import { useEffect, useMemo } from 'react';
import { Mesh, MeshStandardMaterial, type BufferGeometry } from 'three';
import { publicUrl } from './settlement/modelAssets';

/** Starts loading Forest pack models before their component mounts. */
export function preloadForestModels(models: readonly ForestModel[]): void {
  useGLTF.preload(
    models.map((m) => publicUrl(m.modelPath)),
    false,
  );
}

/**
 * The single mesh's geometry of each Forest pack model (in the given order), and one
 * material they all share: every model in the pack uses the same atlas texture, so one
 * material draws them all. Suspends while loading.
 */
export function useForestModels(models: readonly ForestModel[]) {
  const loaded = useGLTF(
    models.map((m) => publicUrl(m.modelPath)),
    false,
  );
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
      if (!geometry) throw new Error('Forest model has no mesh');
      geometries.push(geometry);
    }
    if (!source) throw new Error('Forest models have no standard material');
    const material = (source as MeshStandardMaterial).clone();
    material.roughness = FOREST_PACK.roughness;
    return { geometries, material };
  }, [loaded]);
  useEffect(() => () => assets.material.dispose(), [assets]);
  return assets;
}
