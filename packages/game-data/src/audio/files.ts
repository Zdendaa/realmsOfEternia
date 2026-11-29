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

/** An excerpt of a file from the Sonniss #GameAudioGDC Bundle 2026 (Part 9). */
const sonniss = (
  author: string,
  library: string,
  slug: string,
  original: string,
  edits: string,
  gainDb: number,
): SoundFile => ({
  source: `Sonniss GDC 2026 – ${library}`,
  url: `https://sonniss.com/sound-effects/${slug}/`,
  author,
  license: 'Sonniss-GDC',
  original,
  edits,
  gainDb,
});

/**
 * A music track by RandomMind from OpenGameArt. The owner confirmed on 2026-11-29 that
 * every one of them is CC0.
 */
const randomMind = (
  title: string,
  slug: string,
  original: string,
  gainDb: number,
  edits = 'converted from MP3 to 128 kbit/s AAC',
): SoundFile => ({
  source: 'OpenGameArt',
  url: `https://opengameart.org/content/${slug}`,
  author: 'RandomMind',
  title,
  license: 'CC0-1.0',
  original,
  edits,
  gainDb,
});

/**
 * A CC0 sound from freesound.org (check the license on the sound's own page: each has
 * its own). `slugAndId` is the end of the page's address, like `someone/sounds/12345`.
 * Start with a `gainDb` of 0 and adjust by ear.
 */
export const freesound = (
  slugAndId: string,
  author: string,
  original: string,
  gainDb = 0,
): SoundFile => ({
  source: 'freesound.org',
  url: `https://freesound.org/people/${slugAndId}/`,
  author,
  license: 'CC0-1.0',
  original,
  edits: 'none',
  gainDb,
});

/**
 * The manifest: every audio file the game ships (paths under `SOUND_ROOT`), where it
 * came from and under which license. A test fails when a shipped file is missing here.
 * Only the Sonniss files are edited (cut from long recordings, see `edits`). Levels are
 * never changed in a file: `gainDb` evens out their loudness (aiming at −20 dB RMS with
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
  'combat/magic_shot_1.ogg': openGameArt('rpg80', 'spell_01.ogg', -1.2),
  'combat/fire_1.ogg': openGameArt('rpg80', 'spell_fire_06.ogg', 10.4),
  'combat/ram_2.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactWood_heavy_001.ogg', -0.3),
  'combat/death_bones_1.ogg': openGameArt('wm', 'wood_falling_02.ogg', -0.7),
  'combat/wreck_1.ogg': openGameArt('wm', 'wood_breaking_01.ogg', -1.2),
  'combat/spell_cast_1.wav': openGameArt('rpg', 'magic1.wav', -4.4),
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
  'alerts/bell_mid_1.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactBell_heavy_003.ogg', 0),
  'alerts/housing_1.ogg': kenney('music-jingles', 'Music Jingles', 'jingles_PIZZI16.ogg', -2.7),
  'alerts/fanfare_1.ogg': kenney('music-jingles', 'Music Jingles', 'jingles_PIZZI01.ogg', -4.9),
  'voice/select.ogg': kenney('interface-sounds', 'Interface Sounds', 'drop_002.ogg', -0.2),
  'voice/ack_it_shall_be_done.wav': sonniss(
    'Cinematic Sound Design',
    'Cartoon Bloopers',
    'cartoon-bloopers',
    'Character Elf It Shall Be Done.wav',
    'converted to 48 kHz 16-bit WAV',
    3.9,
  ),
  'work/mine.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactMining_000.ogg', 0.1),
  'combat/shot_arrow.wav': openGameArt('battle', 'swish_2.wav', -0.8),
  'combat/shot_catapult.wav': openGameArt('battle', 'swish_3.wav', -1),
  'combat/rock_landing.ogg': openGameArt('bfh', 'bfh1_rock_breaking_02.ogg', 0.9),
  'combat/hit_blade.wav': sonniss(
    '344 Audio',
    'Historical Weapons Vol. 2',
    'historical-weapons-vol-2',
    'WEAPSwrd_Sword Slide Cuts, Metallic, Impact CM4 2_344 Audio_Medieval Weapons Vol 2.wav',
    '10.80–11.45 s, faded, 48 kHz 16-bit',
    3.4,
  ),
  'combat/hit_spear.wav': sonniss(
    '344 Audio',
    'Historical Weapons Vol. 2',
    'historical-weapons-vol-2',
    'WEAPBlnt_Spear And Stick Impact, Wooden MKH 2_344 Audio_Medieval Weapons Vol 2.wav',
    '4.34–4.80 s, faded, 48 kHz 16-bit',
    3.1,
  ),
  'combat/hit_arrow.wav': sonniss(
    'Cinematic Sound Design',
    'Cartoon Bloopers',
    'cartoon-bloopers',
    'Arrow Hit Rattle.wav',
    '0–1.00 s, faded, 48 kHz 16-bit',
    2.3,
  ),
  'combat/death_human.wav': sonniss(
    'Epic Stock Media',
    'AAA Game Character British Female Detective',
    'aaa-game-character-british-female-detective',
    'VOXReac_British Detective Pain Vocal Female Dying High Grunt Breath_ESM_AAAGCBFD.wav',
    '0–1.55 s, faded, 48 kHz 16-bit',
    -3,
  ),
  'combat/hero_cast.wav': sonniss(
    '344 Audio',
    'Historical Weapons Vol. 2',
    'historical-weapons-vol-2',
    'WEAPSwrd_Sword Slide Cuts, Metallic, Impact CM4 2_344 Audio_Medieval Weapons Vol 2.wav',
    '2.24–2.82 s, faded, 48 kHz 16-bit',
    7.3,
  ),
  'alerts/alarm_bell.m4a': sonniss(
    'Ivo Vicic',
    'Church Bells',
    'church-bells',
    '04 Church Bells, Near Distance, In Church Tower-3 Different Bell 02.wav',
    '1.55–9.55 s, faded, 128 kbit/s AAC',
    4.8,
  ),
  'ambient/forest_loop.m4a': sonniss(
    '344 Audio',
    'East Coast America Vol. 1',
    'east-coast-america-vol-1',
    'AMBSubn_Ambience, Forest Crickets, Birds, Connecticut 02_344 Audio_East Coast America.wav',
    '20.50–50.50 s made into a 28 s loop (2 s equal-power crossfade), 1 s wrapped on each side, 128 kbit/s AAC',
    22.7,
  ),
  'music/kings_feast.m4a': randomMind(
    'King’s Feast',
    'medieval-kings-feast',
    'Kings_Feast.mp3',
    -3.9,
  ),
  'music/bards_tale.m4a': randomMind(
    'The Bard’s Tale',
    'medieval-the-bards-tale',
    'The_Bards_Tale.mp3',
    0.7,
  ),
  'music/harvest_season.m4a': randomMind(
    'Harvest Season',
    'medieval-harvest-season',
    'harvestseason.mp3',
    -6.5,
  ),
  'music/battle.m4a': randomMind(
    'Battle',
    'medieval-battle',
    'battle.mp3',
    -4.3,
    'converted from MP3 to 128 kbit/s AAC, the silence after 71 s cut off so that it loops',
  ),
  'ambient/meadow_loop.m4a': sonniss(
    'Just Sound Effects',
    'Highlands of Norway',
    'highlands-of-norway',
    'AMBSwmp_Meadow Pipits calling many Insects humming Wind blowing through Grass_JSE_HoN_Stereo.wav',
    '8–38 s made into a 28 s loop (2 s equal-power crossfade), 1 s wrapped on each side, 128 kbit/s AAC',
    26.5,
  ),
  'ambient/water_loop.m4a': sonniss(
    'Just Sound Effects',
    'Highlands of Norway',
    'highlands-of-norway',
    'WATRLap_Small Waves sloshing onto Rock Slabs at huge Glacial Lake _JSE_HoN_Quad.wav',
    '55.5–85.5 s, first two of four channels, made into a 28 s loop (2 s equal-power crossfade), 1 s wrapped on each side, 128 kbit/s AAC',
    10,
  ),
} as const satisfies Record<string, SoundFile>;

export type SoundFileId = keyof typeof SOUND_FILES;
