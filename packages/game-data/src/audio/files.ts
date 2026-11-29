import type { SoundFile } from './types.js';

/** A file from a Kenney pack (CC0), shipped unchanged. */
const kenney = (slug: string, pack: string, original: string, gainDb: number): SoundFile => ({
  source: `Kenney – ${pack}`,
  url: `https://kenney.nl/assets/${slug}`,
  author: 'Kenney',
  license: 'CC0-1.0',
  original,
  edits: 'none',
  gainDb,
});

/**
 * A file from an OpenGameArt pack, shipped unchanged. The downloads hold no license
 * files and the site refuses automated requests, so the owner read each pack's license
 * on its page (2026-11-29): all CC0.
 */
const OPEN_GAME_ART = {
  wm: {
    title: '100 CC0 metal and wood SFX',
    slug: '100-cc0-metal-and-wood-sfx',
    author: 'rubberduck',
  },
  rpg80: {
    title: '80 CC0 RPG SFX',
    slug: '80-cc0-rpg-sfx',
    author: 'rubberduck',
  },
  rpg: {
    title: 'RPG Sound Pack',
    slug: 'rpg-sound-pack',
    author: 'artisticdude',
  },
  battle: {
    title: 'Battle Sound Effects',
    slug: 'battle-sound-effects',
    author: 'artisticdude',
  },
  bfh: {
    title: '75 CC0 breaking / falling / hit sfx',
    slug: '75-cc0-breaking-falling-hit-sfx',
    author: 'rubberduck',
  },
} as const;

const openGameArt = (
  id: keyof typeof OPEN_GAME_ART,
  original: string,
  gainDb: number,
): SoundFile => {
  const { title, slug, author } = OPEN_GAME_ART[id];
  return {
    source: `OpenGameArt – ${title}`,
    url: `https://opengameart.org/content/${slug}`,
    author,
    license: 'CC0-1.0',
    original,
    edits: 'none',
    gainDb,
  };
};

/**
 * The manifest: every audio file the game ships (paths under `SOUND_ROOT`), where it
 * came from and under which license. A test fails when a shipped file is missing here.
 * Files aren't edited: `gainDb` evens out their loudness (aiming at −20 dB RMS with
 * peaks no higher than −1 dBFS).
 */
export const SOUND_FILES = {
  'ui/click_1.ogg': kenney('ui-audio', 'UI Audio', 'click2.ogg', -3.2),
  'ui/hover_1.ogg': kenney('ui-audio', 'UI Audio', 'rollover2.ogg', 0.7),
  'ui/open_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'open_001.ogg', -4.5),
  'ui/close_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'close_001.ogg', -4.6),
  'ui/error_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'error_001.ogg', -1.8),
  'ui/no_resources_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'error_005.ogg', -1.3),
  'ui/place_1.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactPlank_medium_001.ogg', 0),
  'ui/queue_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'confirmation_001.ogg', -8.7),
  'ui/cancel_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'back_001.ogg', 0),
  'combat/magic_shot_1.ogg': openGameArt('rpg80', 'spell_01.ogg', -1.2),
  'combat/fire_1.ogg': openGameArt('rpg80', 'spell_fire_06.ogg', 10.4),
  'combat/rock_impact_1.ogg': kenney(
    'impact-sounds',
    'Impact Sounds',
    'impactPunch_heavy_000.ogg',
    -2,
  ),
  'combat/ram_2.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactWood_heavy_001.ogg', -0.3),
  'combat/death_body_1.ogg': kenney(
    'impact-sounds',
    'Impact Sounds',
    'impactSoft_heavy_000.ogg',
    -2.8,
  ),
  'combat/death_bones_1.ogg': openGameArt('wm', 'wood_falling_02.ogg', -0.7),
  'combat/wreck_1.ogg': openGameArt('wm', 'wood_breaking_01.ogg', -1.2),
  'combat/spell_cast_1.wav': openGameArt('rpg', 'magic1.wav', -4.4),
  'combat/hero_cast_1.wav': openGameArt('rpg', 'sword-unsheathe.wav', -2.4),
  'world/collapse_wood_3.ogg': openGameArt('bfh', 'bfh1_falling_04.ogg', 1.1),
  'world/collapse_stone_1.ogg': openGameArt('bfh', 'bfh1_rock_breaking_01.ogg', 2.2),
  'world/site_1.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactPlank_medium_000.ogg', 0.2),
  'world/built_1.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactBell_heavy_000.ogg', 0.1),
  'world/hero_fell_1.ogg': kenney(
    'impact-sounds',
    'Impact Sounds',
    'impactBell_heavy_001.ogg',
    0.2,
  ),
  'world/trained_1.ogg': kenney('music-jingles', 'Music Jingles', 'jingles_HIT00.ogg', -4.2),
  'world/researched_1.ogg': kenney('music-jingles', 'Music Jingles', 'jingles_PIZZI10.ogg', -4.6),
  'world/level_up_1.ogg': kenney('music-jingles', 'Music Jingles', 'jingles_PIZZI07.ogg', -2.7),
  'world/hero_back_1.ogg': kenney('music-jingles', 'Music Jingles', 'jingles_PIZZI03.ogg', -5.8),
  'work/chop_1.ogg': kenney('rpg-audio', 'RPG Audio', 'chop.ogg', -1.5),
  'work/hammer_1.ogg': openGameArt('wm', 'wood_hammer_01.ogg', -2),
  'work/tree_fall_1.ogg': openGameArt('bfh', 'bfh1_wood_falling_01.ogg', 1.8),
  'work/rock_crumble_1.ogg': openGameArt('bfh', 'bfh1_rock_falling_03.ogg', 0.2),
  'alerts/bell_high_1.ogg': kenney(
    'impact-sounds',
    'Impact Sounds',
    'impactBell_heavy_002.ogg',
    -0.2,
  ),
  'alerts/bell_mid_1.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactBell_heavy_003.ogg', 0),
  'alerts/housing_1.ogg': kenney('music-jingles', 'Music Jingles', 'jingles_PIZZI16.ogg', -2.7),
  'alerts/fanfare_1.ogg': kenney('music-jingles', 'Music Jingles', 'jingles_PIZZI01.ogg', -4.9),
  'voice/select.ogg': kenney('interface-sounds', 'Interface Sounds', 'drop_002.ogg', -0.2),
  'voice/order.ogg': kenney('interface-sounds', 'Interface Sounds', 'drop_003.ogg', -0.4),
  'combat/hit_blade.ogg': kenney(
    'impact-sounds',
    'Impact Sounds',
    'impactPlate_medium_000.ogg',
    0.4,
  ),
  'combat/hit_spear.ogg': kenney(
    'impact-sounds',
    'Impact Sounds',
    'impactPunch_medium_000.ogg',
    -2.8,
  ),
  'combat/hit_arrow.ogg': kenney(
    'impact-sounds',
    'Impact Sounds',
    'impactSoft_medium_000.ogg',
    -5.8,
  ),
  'work/mine.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactMining_000.ogg', 0.1),
  'combat/bow_1.wav': openGameArt('battle', 'Bow.wav', -0.9),
} as const satisfies Record<string, SoundFile>;

export type SoundFileId = keyof typeof SOUND_FILES;
