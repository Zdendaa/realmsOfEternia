import { COMBAT_PRESENTATION, MUSIC, type MusicDefinition } from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import { ownCombatHits } from '../../combat/ownCombat';
import { useAudioSettings } from '../../state/audioSettings';
import { subscribeSimEvents } from '../../state/simEvents';
import { audioStatus } from '../engine';
import { createFightMeter } from './fight';
import { createMusicPlayer } from './player';
import { createWebDeck } from './webDeck';

const UPDATE_MS = 250;

type WebDeck = NonNullable<ReturnType<typeof createWebDeck>>;
let decks: { calm: WebDeck; battle: WebDeck } | null = null;
let current: ReturnType<typeof createMusicPlayer> | null = null;

function webDecks() {
  if (decks) return decks;
  const calm = createWebDeck();
  const battle = createWebDeck();
  if (calm && battle) decks = { calm, battle };
  return decks;
}

/** Plays the music of a running match for `player`. Returns how to stop. */
export function startMusic(player: PlayerId): () => void {
  const output = webDecks();
  if (!output) return () => {};
  const music: MusicDefinition = MUSIC;
  const playing = createMusicPlayer(music, output.calm, output.battle);
  current = playing;

  // Fights are only watched once there is a battle track to play for them.
  const meter =
    music.battle.length > 0 ? createFightMeter(COMBAT_PRESENTATION.start, music.fight) : null;
  const unwatch = meter
    ? subscribeSimEvents((events, _tick, state) =>
        meter.note(ownCombatHits(events, player, state.teams).length, performance.now()),
      )
    : null;

  let last = performance.now();
  const update = () => {
    const now = performance.now();
    // Capped, so a stalled page doesn't skip through a gap or a crossfade.
    const dt = Math.min((now - last) / 1000, 1);
    last = now;
    const silenced = document.hidden && useAudioSettings.getState().muteWhenHidden;
    playing.setPaused(silenced || audioStatus() !== 'running');
    if (meter) playing.setBattle(meter.isFighting(now));
    playing.update(dt);
  };
  const timer = window.setInterval(update, UPDATE_MS);
  // At once: a hidden tab may hold the next timer back.
  document.addEventListener('visibilitychange', update);

  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', update);
    unwatch?.();
    playing.setPaused(true);
    if (current === playing) current = null;
  };
}

/** For the browser checks: what the music is doing. */
export const musicDebug = () => ({
  ...current?.state(),
  decks: decks && { calm: decks.calm.debug(), battle: decks.battle.debug() },
});
