import type { IconId } from '@roe/game-data';
import { Suspense, useEffect } from 'react';
import { ATMOSPHERE } from '../render/scene/atmosphere';
import { BakedUnits } from '../render/units/baked/BakedUnits';
import { SiegeUnits } from '../render/units/siege/SiegeUnits';
import { IconSubject } from './IconSubject';

/** Tells when everything beside it in its Suspense has loaded. */
function Ready({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady]);
  return null;
}

/** The scene an icon is taken in; the light never changes. */
export function IconStage({ id, onReady }: { id: IconId | null; onReady: () => void }) {
  return (
    <>
      <hemisphereLight
        args={[
          ATMOSPHERE.hemisphereSky,
          ATMOSPHERE.hemisphereGround,
          ATMOSPHERE.hemisphereIntensity,
        ]}
      />
      <directionalLight
        color={ATMOSPHERE.sunColor}
        intensity={ATMOSPHERE.sunIntensity}
        position={[-20, 45, 35]}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-intensity={ATMOSPHERE.shadowIntensity}
      >
        <orthographicCamera attach="shadow-camera" args={[-16, 16, 16, -16, 1, 120]} />
      </directionalLight>
      <Suspense fallback={null}>
        <BakedUnits />
        <SiegeUnits />
      </Suspense>
      <Suspense key={id} fallback={null}>
        {id && <IconSubject id={id} />}
        <Ready onReady={onReady} />
      </Suspense>
    </>
  );
}
