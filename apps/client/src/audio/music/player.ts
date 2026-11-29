import type { MusicDefinition, SoundFileId } from '@roe/game-data';
import { createShuffle } from './shuffle';

/** One stream of music: an audio element with a fader. */
export interface Deck {
  /** Readies a track from its start, silent. */
  load: (file: SoundFileId, loop: boolean) => void;
  /** Plays, or carries on from where it was paused. */
  play: () => void;
  pause: () => void;
  /** Moves the fader to `level` (0–1) over so many seconds. */
  fade: (level: number, seconds: number) => void;
  /** Seconds left of the track; null while its length isn't known. */
  remaining: () => number | null;
  /** The track played to its end, or couldn't be loaded. */
  finished: () => boolean;
}

export interface MusicState {
  /** The calm track that is playing or waiting out a battle; null in a gap. */
  calm: SoundFileId | null;
  /** The battle track, while the battle music is on. */
  battle: SoundFileId | null;
}

/**
 * Which music plays when: calm tracks shuffled with silent gaps between them, and a
 * crossfade to a battle track and back. Time only passes through `update`, so a paused
 * game or a hidden tab holds gaps and fades still.
 */
export function createMusicPlayer(
  music: MusicDefinition,
  calmDeck: Deck,
  battleDeck: Deck,
  random: () => number = Math.random,
) {
  const nextCalm = createShuffle(music.calm.length, random);
  const nextBattle = createShuffle(music.battle.length, random);
  const { crossfadeInSeconds, crossfadeOutSeconds } = music.fight;
  let calm: SoundFileId | null = null;
  let battle: SoundFileId | null = null;
  let gap = music.startDelaySeconds;
  let fadingOut = false;
  /** Seconds until a deck that has been faded away is paused. */
  let calmPauseIn: number | null = null;
  let battlePauseIn: number | null = null;
  /** The battle track still fading out, if any. */
  let leaving: SoundFileId | null = null;
  let paused = false;

  const countDown = (left: number | null, dt: number, deck: Deck) => {
    if (left === null) return null;
    if (left > dt) return left - dt;
    deck.pause();
    return null;
  };

  const updateCalm = (dt: number) => {
    if (calm === null) {
      gap -= dt;
      if (gap > 0) return;
      calm = music.calm[nextCalm()] as SoundFileId;
      fadingOut = false;
      calmDeck.load(calm, false);
      calmDeck.play();
      calmDeck.fade(1, music.fadeInSeconds);
    } else if (calmDeck.finished()) {
      calm = null;
      const { min, max } = music.gapSeconds;
      gap = min + (max - min) * random();
    } else {
      const left = calmDeck.remaining();
      if (!fadingOut && left !== null && left <= music.fadeOutSeconds) {
        fadingOut = true;
        calmDeck.fade(0, left);
      }
    }
  };

  return {
    update(dt: number) {
      if (paused) return;
      calmPauseIn = countDown(calmPauseIn, dt, calmDeck);
      battlePauseIn = countDown(battlePauseIn, dt, battleDeck);
      if (battle === null) updateCalm(dt);
    },

    /** Turns the battle music on or off. Without a battle track nothing happens. */
    setBattle(on: boolean) {
      if (on === (battle !== null) || music.battle.length === 0) return;
      if (on) {
        // A battle track still fading out comes back where it is, not from its start.
        if (battlePauseIn !== null && leaving !== null) battle = leaving;
        else {
          battle = music.battle[nextBattle()] as SoundFileId;
          battleDeck.load(battle, true);
          if (!paused) battleDeck.play();
        }
        battlePauseIn = null;
        battleDeck.fade(1, crossfadeInSeconds);
        if (calm !== null) {
          calmDeck.fade(0, crossfadeInSeconds);
          calmPauseIn = crossfadeInSeconds;
        }
      } else {
        leaving = battle;
        battle = null;
        battleDeck.fade(0, crossfadeOutSeconds);
        battlePauseIn = crossfadeOutSeconds;
        calmPauseIn = null;
        // The calm track carries on where the fight interrupted it.
        if (calm !== null) {
          fadingOut = false;
          if (!paused) calmDeck.play();
          calmDeck.fade(1, crossfadeOutSeconds);
        }
      }
    },

    setPaused(value: boolean) {
      if (value === paused) return;
      paused = value;
      // The decks that should be sounding: the current ones and those still fading out.
      const calmSounds = calm !== null && (battle === null || calmPauseIn !== null);
      const battleSounds = battle !== null || battlePauseIn !== null;
      if (calmSounds) calmDeck[value ? 'pause' : 'play']();
      if (battleSounds) battleDeck[value ? 'pause' : 'play']();
    },

    state: (): MusicState => ({ calm, battle }),
  };
}
