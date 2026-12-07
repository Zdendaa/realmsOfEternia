import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { InstancedMesh, Light, Mesh, SkinnedMesh, type Object3D } from 'three';
import { perfStats, type SceneCounts } from './perfStats';

/** How often the scene graph is counted (a walk over every object). */
const COUNT_EVERY_MS = 500;

function countScene(root: Object3D): SceneCounts {
  const counts: SceneCounts = {
    objects: 0,
    meshes: 0,
    instancedMeshes: 0,
    instances: 0,
    skinned: 0,
    shadowLights: 0,
  };
  root.traverseVisible((object) => {
    counts.objects++;
    if (object instanceof InstancedMesh) {
      counts.instancedMeshes++;
      counts.instances += object.count;
    } else if (object instanceof SkinnedMesh) counts.skinned++;
    else if (object instanceof Mesh) counts.meshes++;
    else if (object instanceof Light && object.castShadow) counts.shadowLights++;
  });
  return counts;
}

/**
 * Development: feeds the F9 overlay from inside the canvas. Mount it first, so its frame
 * callback marks the start of each frame. It times every `renderer.render` call and sums
 * their draw calls (the renderer resets its counters on each call, and the fog pass renders
 * several times per frame).
 */
export function PerfProbe() {
  const gl = useThree((s) => s.gl);
  const last = useRef(0);
  const counted = useRef(0);

  useEffect(() => {
    const render = gl.render;
    gl.render = function timedRender(this: typeof gl, ...args: Parameters<typeof render>) {
      const started = performance.now();
      render.apply(this, args);
      const info = this.info.render;
      perfStats.addRender(info.calls, info.triangles, performance.now() - started);
    };
    return () => {
      gl.render = render;
    };
  }, [gl]);

  useFrame(({ scene }) => {
    const now = performance.now();
    perfStats.frameStart(last.current ? now - last.current : 0);
    last.current = now;
    if (now - counted.current < COUNT_EVERY_MS) return;
    counted.current = now;
    perfStats.setScene(countScene(scene));
    perfStats.setMemory({
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
      programs: gl.info.programs?.length ?? 0,
    });
  });

  return null;
}
