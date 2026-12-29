import { Stats } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { startSlotsOf } from '@roe/shared';
import { Suspense, useMemo } from 'react';
import { ACESFilmicToneMapping } from 'three';
import { useGameStore } from '../state/gameStore';
import { LOCAL_PLAYER, MATCH, seatOf } from '../state/matchConfig';
import { useProfilerStore } from '../state/profilerStore';
import { useSettingsStore } from '../state/settingsStore';
import { useContextLost } from '../state/contextLost';
import { decorateWorld } from '../world/decorateWorld';
import { RtsCameraControls } from './camera/RtsCameraControls';
import { HealthBars } from './combat/HealthBars';
import { FogPass } from './fog/FogPass';
import { CaveCrystals } from './cave/CaveCrystals';
import { OrcProps } from './orc/OrcProps';
import { CaveDust } from './cave/CaveDust';
import { CaveShake } from './cave/CaveShake';
import { Projectiles } from './combat/Projectiles';
import { RockShots } from './combat/RockShots';
import { AbilityAimPreview } from './combat/AbilityAimPreview';
import { AbilityBursts } from './combat/AbilityBursts';
import { CommandMarkers } from './commands/CommandMarkers';
import { PlacementPreview } from './placement/PlacementPreview';
import { ATMOSPHERE } from './scene/atmosphere';
import { World } from './scene/World';
import { SelectionMarkers } from './selection/SelectionMarkers';
import { HeroRings } from './selection/HeroRings';
import { SelectionRings } from './selection/SelectionRings';
import { SimulationDriver } from './simulation/SimulationDriver';
import { StatusEffects } from './towers/StatusEffects';
import { SiegeUnits } from './units/siege/SiegeUnits';
import { UnitFrameDriver } from './units/UnitFrameDriver';
import { Graves } from './units/Graves';
import { Units } from './units/Units';
import { StuckCheck } from '../debug/StuckCheck';
import { exposeForBench } from '../dev/benchHandle';
import { CommitCounter } from '../dev/PerfHud';
import { PerfProbe } from '../dev/PerfProbe';

/** The local player's start slot: the camera begins over its settlement. */
const HOME = startSlotsOf(MATCH.map)[seatOf(LOCAL_PLAYER)?.slot ?? 0] ?? { x: 0, z: 0 };
/** Default view: about 50° pitch, 55 units from the settlement. */
const CAMERA_START: [number, number, number] = [HOME.x + 25, 42, HOME.z + 25];

const LOW_PIXEL_RATIO = 1.25;
const FULL_BLEED = {
  position: 'absolute',
  top: 'calc(-1 * env(safe-area-inset-top))',
  right: 'calc(-1 * env(safe-area-inset-right))',
  bottom: 'calc(-1 * env(safe-area-inset-bottom))',
  left: 'calc(-1 * env(safe-area-inset-left))',
  width: 'auto',
  height: 'auto',
} as const;

/** Root of the 3D viewport. Owns the renderer, camera and scene graph. */
export function GameCanvas() {
  const showStats = useSettingsStore((s) => s.showStats);
  const watchSeat = useSettingsStore((s) => s.watchSeat);
  // Dev profiling can draw at 1 pixel per CSS pixel on high-DPI screens.
  const highDpi = useProfilerStore((s) => s.highDpi);
  const lowQuality = useSettingsStore((s) => s.lowQuality);
  const simWorld = useGameStore((s) => s.world);
  const heights = useGameStore((s) => s.heights);
  const buildings = useGameStore((s) => s.state.buildings);
  // Changes only when a unit of wood or stone is taken.
  const resourceNodes = useGameStore((s) => s.state.resourceNodes);
  const ruins = useGameStore((s) => s.state.ruins);
  const world = useMemo(() => decorateWorld(simWorld, MATCH.settlement), [simWorld]);

  const contents = (
    <>
      {/* The driver must come first: its frame callback advances the tick before others read it. */}
      <SimulationDriver />
      {/* Then the per-frame unit data that unit renderers, rings and picking read. */}
      <UnitFrameDriver />
      <World
        world={world}
        heights={heights}
        buildings={buildings}
        resourceNodes={resourceNodes}
        ruins={ruins}
      />
      <CaveCrystals />
      <OrcProps />
      <CaveDust />
      <Units />
      <Suspense fallback={null}>
        <SiegeUnits />
      </Suspense>
      <Suspense fallback={null}>
        <Projectiles />
        <RockShots />
      </Suspense>
      <Graves />
      <HeroRings />
      <AbilityBursts />
      <AbilityAimPreview />
      <SelectionRings />
      <HealthBars />
      <StatusEffects />
      <SelectionMarkers />
      <CommandMarkers />
      <PlacementPreview />
      <RtsCameraControls bounds={world.map.size / 2} start={HOME} heights={heights} />
      {/* Rebuilt when the dev inspector switches whose fog is drawn. */}
      <StuckCheck />
      <CaveShake />
      <FogPass key={watchSeat ?? 'local'} />
      {showStats && <Stats className="fps-stats" />}
    </>
  );

  return (
    <Canvas
      className="game-canvas"
      shadows="percentage"
      // The fog pass antialiases the scene in its own multisampled target and only draws a
      // full-screen image here, so a multisampled canvas would be paid for nothing.
      // Stencil: own units' x-ray silhouettes (when the scene is drawn without the fog pass).
      gl={{ antialias: false, stencil: true }}
      // Low quality draws fewer pixels: the biggest saving on a phone.
      dpr={lowQuality ? [1, LOW_PIXEL_RATIO] : highDpi ? [1, 2] : 1}
      // With `viewport-fit=cover` the view goes under the notch; the HUD stays clear of it.
      style={FULL_BLEED}
      camera={{ position: CAMERA_START, fov: 45, near: 0.5, far: 1500 }}
      onCreated={({ gl, get }) => {
        exposeForBench('three', get);
        gl.domElement.addEventListener('webglcontextlost', () =>
          useContextLost.setState({ lost: true }),
        );
        gl.toneMapping = ACESFilmicToneMapping;
        gl.toneMappingExposure = ATMOSPHERE.toneMappingExposure;
        // Construction sites reveal their model with per-material clipping planes.
        gl.localClippingEnabled = true;
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {import.meta.env.DEV ? (
        // Development: the F9 overlay. The probe first, so it marks where each frame starts.
        <CommitCounter id="scene">
          <PerfProbe />
          {contents}
        </CommitCounter>
      ) : (
        contents
      )}
    </Canvas>
  );
}
