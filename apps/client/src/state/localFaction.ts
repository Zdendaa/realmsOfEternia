import { DEFAULT_FACTION, type FactionId } from '@roe/game-data';
import { LOCAL_PLAYER, useGameStore } from './gameStore';

/** The faction the local player plays (the Humans unless the match says otherwise). */
export function useLocalFaction(): FactionId {
  return useGameStore(
    (s) => (s.state.factions?.[LOCAL_PLAYER] as FactionId | undefined) ?? DEFAULT_FACTION,
  );
}
