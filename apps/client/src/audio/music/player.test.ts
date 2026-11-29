import { MUSIC, type MusicDefinition, type SoundFileId } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { createMusicPlayer, type Deck } from './player';
import { createShuffle } from './shuffle';

/** A seeded stand-in for Math.random. */
const sequence =
  (seed = 1) =>
  () =>
    (seed = (seed * 48271) % 2147483647) / 2147483647;

function fakeDeck() {
  const calls: string[] = [];
  const deck: Deck & { calls: string[]; left: number | null; done: boolean; sounding: boolean } = {
    calls,
    left: null as number | null,
    done: false,
    sounding: false,
    load: (file: SoundFileId, loop: boolean) => {
      deck.done = false;
      deck.left = 100;
      calls.push(`load ${file}${loop ? ' loop' : ''}`);
    },
    play: () => void ((deck.sounding = true), calls.push('play')),
    pause: () => void ((deck.sounding = false), calls.push('pause')),
    fade: (level: number, seconds: number) => void calls.push(`fade ${level} ${seconds}`),
    remaining: () => deck.left,
    finished: () => deck.done,
  };
  return deck;
}

const music: MusicDefinition = MUSIC;
const withoutBattle: MusicDefinition = { ...music, battle: [] };

function setup(definition = music) {
  const calm = fakeDeck();
  const battle = fakeDeck();
  const player = createMusicPlayer(definition, calm, battle, sequence());
  const pass = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.25) player.update(0.25);
  };
  return { calm, battle, player, pass };
}

describe('shuffle', () => {
  it('plays every track once a round and never one twice in a row', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const next = createShuffle(3, sequence(seed));
      const order = Array.from({ length: 60 }, next);
      for (let i = 1; i < order.length; i++) expect(order[i]).not.toBe(order[i - 1]);
      for (let i = 0; i < order.length; i += 3) {
        expect(order.slice(i, i + 3).sort()).toEqual([0, 1, 2]);
      }
    }
  });

  it('repeats a single track, having nothing else', () => {
    const next = createShuffle(1, sequence());
    expect([next(), next()]).toEqual([0, 0]);
  });
});

describe('music player', () => {
  it('starts after a short silence, fading in', () => {
    const { calm, player, pass } = setup();
    pass(music.startDelaySeconds - 0.25);
    expect(calm.calls).toEqual([]);
    pass(0.5);
    expect(player.state().calm).not.toBeNull();
    expect(calm.calls.slice(1)).toEqual(['play', `fade 1 ${music.fadeInSeconds}`]);
  });

  it('fades out once near the end, then waits out a gap before another track', () => {
    const { calm, player, pass } = setup();
    pass(3);
    const first = player.state().calm;
    calm.left = 4;
    pass(1);
    expect(calm.calls.filter((c) => c.startsWith('fade 0'))).toEqual(['fade 0 4']);
    calm.done = true;
    pass(music.gapSeconds.min - 0.25);
    expect(player.state().calm).toBeNull();
    pass(music.gapSeconds.max - music.gapSeconds.min + 0.75);
    expect(player.state().calm).not.toBeNull();
    expect(player.state().calm).not.toBe(first);
  });

  it('holds still while paused', () => {
    const { calm, player, pass } = setup();
    player.setPaused(true);
    pass(60);
    expect(calm.calls).toEqual([]);
    player.setPaused(false);
    pass(3);
    player.setPaused(true);
    expect(calm.sounding).toBe(false);
    player.setPaused(false);
    expect(calm.sounding).toBe(true);
  });

  it('stays calm in a fight when there is no battle track', () => {
    const { calm, battle, player, pass } = setup(withoutBattle);
    pass(3);
    const before = calm.calls.length;
    player.setBattle(true);
    pass(10);
    expect(player.state().battle).toBeNull();
    expect(battle.calls).toEqual([]);
    expect(calm.calls).toHaveLength(before);
  });

  it('crossfades to a looped battle track and back to where the calm one was', () => {
    const { calm, battle, player, pass } = setup();
    const { crossfadeInSeconds, crossfadeOutSeconds } = music.fight;
    pass(3);
    const track = player.state().calm;
    player.setBattle(true);
    expect(battle.calls).toEqual([
      'load music/battle.m4a loop',
      'play',
      `fade 1 ${crossfadeInSeconds}`,
    ]);
    expect(calm.calls.at(-1)).toBe(`fade 0 ${crossfadeInSeconds}`);
    pass(crossfadeInSeconds + 0.25);
    expect(calm.sounding).toBe(false);
    player.setBattle(false);
    expect(calm.sounding).toBe(true);
    expect(calm.calls.at(-1)).toBe(`fade 1 ${crossfadeOutSeconds}`);
    pass(crossfadeOutSeconds + 0.25);
    expect(battle.sounding).toBe(false);
    expect(player.state()).toEqual({ calm: track, battle: null });
    expect(calm.calls.filter((c) => c.startsWith('load'))).toHaveLength(1);
  });

  it('keeps the battle music sounding when a fight flares up mid-crossfade', () => {
    const { battle, calm, player, pass } = setup();
    pass(3);
    player.setBattle(true);
    pass(3);
    player.setBattle(false);
    pass(1);
    player.setBattle(true);
    // Still fading out: it comes back where it is.
    expect(battle.calls.filter((c) => c.startsWith('load'))).toHaveLength(1);
    pass(10);
    expect(battle.sounding).toBe(true);
    expect(calm.sounding).toBe(false);
  });
});
