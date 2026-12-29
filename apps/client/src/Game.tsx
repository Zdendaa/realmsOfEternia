// First: see there.
import './assets/modelFiles';
import { useEffect } from 'react';
import { startFightWatch } from './combat/fightWatch';
import { GameCanvas } from './render/GameCanvas';
import { startAutosave } from './state/autosave';
import { useGameStore } from './state/gameStore';
import { useCompact } from './state/layout';
import { LOCAL_PLAYER, NETWORKED } from './state/matchConfig';
import { useWakeLock } from './state/wakeLock';
import { useAudio } from './ui/audio/useAudio';
import { AimHint } from './ui/AimHint';
import { ConstructionMenu } from './ui/ConstructionMenu';
import { AiInspector } from './ui/dev/AiInspector';
import { DevSpawnPanel } from './ui/dev/DevSpawnPanel';
import { FirstMatchGuide } from './ui/guidance/FirstMatchGuide';
import { FoodWarning } from './ui/guidance/FoodWarning';
import { HeroStrip } from './ui/heroes/HeroStrip';
import { ContextLost } from './ui/ContextLost';
import { Hud } from './ui/Hud';
import { TouchControls } from './ui/TouchControls';
import { Minimap } from './ui/minimap/Minimap';
import { ResourceBar } from './ui/ResourceBar';
import { SelectionBox } from './ui/SelectionBox';
import { SelectionPanel } from './ui/SelectionPanel';
import { WorkerHint } from './ui/WorkerHint';
import { OutcomeOverlay } from './ui/OutcomeOverlay';
import { CaveOmen } from './ui/cave/CaveOmen';
import { MissionAlert } from './ui/MissionAlert';
import { ShrineAlert } from './ui/shrine/ShrineAlert';
import { GameMenu } from './ui/menu/GameMenu';
import { ResearchToast } from './ui/research/ResearchToast';
import { CommitCounter, PerfHud } from './dev/PerfHud';
import { NetEnded } from './ui/net/NetEnded';
import { NetStatus } from './ui/net/NetStatus';
import { ReplayProgress } from './ui/net/ReplayProgress';

/** The running game: the 3D view and the interface around it. */
export default function Game() {
  const compact = useCompact();
  useAudio();
  // A finger-driven device dims its screen while the player only watches.
  const decided = useGameStore((s) => s.state.outcome[LOCAL_PLAYER] !== undefined);
  useWakeLock(compact && !decided);
  useEffect(() => startFightWatch(LOCAL_PLAYER), []);
  // A network match can't be loaded later, so it isn't saved.
  useEffect(() => (NETWORKED ? undefined : startAutosave()), []);
  const game = (
    <div className={compact ? 'app is-compact' : 'app'}>
      <GameCanvas />
      <Hud />
      <ResourceBar />
      <Minimap />
      <HeroStrip />
      <ConstructionMenu />
      <SelectionPanel />
      <SelectionBox />
      <TouchControls />
      <AimHint />
      <WorkerHint />
      <FirstMatchGuide />
      <FoodWarning />
      <MissionAlert />
      <ShrineAlert />
      <CaveOmen />
      <ResearchToast />
      <OutcomeOverlay />
      <GameMenu />
      <ContextLost />
      {NETWORKED && <NetStatus />}
      {NETWORKED && <NetEnded />}
      {NETWORKED && <ReplayProgress />}
      {import.meta.env.DEV && !NETWORKED && <DevSpawnPanel />}
      {import.meta.env.DEV && !NETWORKED && <AiInspector />}
      {import.meta.env.DEV && <PerfHud />}
    </div>
  );
  // Development: the F9 overlay counts React commits.
  return import.meta.env.DEV ? <CommitCounter id="interface">{game}</CommitCounter> : game;
}
