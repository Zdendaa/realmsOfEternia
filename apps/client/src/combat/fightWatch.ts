import { COMBAT_PRESENTATION } from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import { subscribeSimEvents } from '../state/simEvents';
import { createFightSites, type FightSite } from './fightSites';
import { ownCombatHits } from './ownCombat';

let sites = createFightSites(COMBAT_PRESENTATION);

/** Follows where `player` is fighting, from what it is told of. Returns how to stop. */
export function startFightWatch(player: PlayerId): () => void {
  sites = createFightSites(COMBAT_PRESENTATION);
  return subscribeSimEvents((events, _tick, state) =>
    sites.note(ownCombatHits(events, player, state.teams), performance.now()),
  );
}

/** The fights to mark now; read by the 3D markers and the minimap as they draw. */
export const activeFights = (): FightSite[] => sites.active(performance.now());
