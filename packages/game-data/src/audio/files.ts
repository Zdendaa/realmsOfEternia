import type { SoundFile } from './types.js';

/** A file from a Kenney pack (CC0), shipped unchanged. */
const kenney = (
  slug: string,
  pack: string,
  original: string,
  gainDb: number,
  edits = 'none',
): SoundFile => ({
  source: `Kenney – ${pack}`,
  url: `https://kenney.nl/assets/${slug}`,
  author: 'Kenney',
  license: 'CC0-1.0',
  original,
  edits,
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
  creatures2: {
    title: '80 CC0 creture SFX #2',
    slug: '80-cc0-creture-sfx-2',
    author: 'rubberduck',
  },
  orcVoice: { title: 'orc voice', slug: 'orc-voice', author: 'Tim Rockk' },
  warHorns: { title: 'War Horns', slug: 'war-horns', author: 'Eldritch Grim' },
  electricity: { title: 'Electricity Game Sound Pack', slug: 'node/150369', author: 'faxcorp' },
  wings: { title: 'Large Wings Flap', slug: 'large-wings-flap', author: 'AntumDeluge' },
  cavern: { title: 'Dark Cavern Ambient', slug: 'dark-cavern-ambient', author: 'Paul Wortmann' },
  drums: { title: 'Horde War Drums loop', slug: 'horde-war-drums-loop', author: 'William Hector' },
  monsters: {
    title: 'Monster Sound Effects Pack',
    slug: 'monster-sound-effects-pack',
    author: 'Ogrebane',
  },
  ghostBreath: { title: 'Ghost breath', slug: 'content/ghost-breath', author: 'qubodup' },
} as const;

const openGameArt = (
  id: keyof typeof OPEN_GAME_ART,
  original: string,
  gainDb: number,
  edits = 'none',
): SoundFile => {
  const { title, slug, author } = OPEN_GAME_ART[id];
  return {
    source: `OpenGameArt – ${title}`,
    url: `https://opengameart.org/${slug.includes('/') ? slug : `content/${slug}`}`,
    author,
    license: 'CC0-1.0',
    original,
    edits,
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
 * A phrase cut from kurt's “voice test” recording on OpenGameArt, CC BY 3.0. The owner
 * checked the license and author on the page (2026-11-29).
 */
const kurtVoice = (phrase: string, gainDb: number): SoundFile => ({
  source: 'OpenGameArt',
  url: 'https://opengameart.org/content/voice-test',
  author: 'kurt',
  title: 'voice test',
  license: 'CC-BY-3.0',
  credit: '“voice test” by kurt, CC BY 3.0, edited',
  original: `VOICEtest2.ogg, phrase ${phrase}`,
  edits: 'cut into phrases, level normalized, resampled to 48 kHz and converted to AAC',
  gainDb,
});

/**
 * The manifest: every audio file the game ships (paths under `SOUND_ROOT`), where it
 * came from and under which license. A test fails when a shipped file is missing here.
 * Some files are edited (see `edits`: cuts, conversions; the voice phrases were also
 * levelled). Otherwise `gainDb` evens out their loudness (aiming at −20 dB RMS with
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
  'ui/select.ogg': kenney('interface-sounds', 'Interface Sounds', 'drop_002.ogg', -0.2),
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
  'voice/kurt_v09.m4a': kurtVoice('V09', 0),
  'voice/kurt_v10.m4a': kurtVoice('V10', 0.3),
  'voice/kurt_v11.m4a': kurtVoice('V11', 0.1),
  'voice/kurt_v12.m4a': kurtVoice('V12', 0),
  'voice/kurt_v13.m4a': kurtVoice('V13', 0.2),
  'voice/kurt_v14.m4a': kurtVoice('V14', 0.7),
  'voice/kurt_v15.m4a': kurtVoice('V15', 0),
  'voice/kurt_v16.m4a': kurtVoice('V16', 0),
  'voice/kurt_v17.m4a': kurtVoice('V17', 0),
  'voice/kurt_v35.m4a': kurtVoice('V35', 0),
  'voice/kurt_v01.m4a': kurtVoice('V01', 0),
  'voice/kurt_v02.m4a': kurtVoice('V02', 0),
  'voice/kurt_v03.m4a': kurtVoice('V03', 0),
  'voice/kurt_v04.m4a': kurtVoice('V04', 0),
  'voice/kurt_v07.m4a': kurtVoice('V07', 0),
  'voice/kurt_v18.m4a': kurtVoice('V18', 0),
  'voice/kurt_v19.m4a': kurtVoice('V19', 0),
  'voice/kurt_v20.m4a': kurtVoice('V20', 0),
  'voice/kurt_v21.m4a': kurtVoice('V21', 0),
  'voice/kurt_v22.m4a': kurtVoice('V22', 0),
  'voice/kurt_v24.m4a': kurtVoice('V24', 0),
  'voice/kurt_v25.m4a': kurtVoice('V25', 0),
  'voice/kurt_v26.m4a': kurtVoice('V26', 0),
  'voice/kurt_v27.m4a': kurtVoice('V27', 0),
  'voice/kurt_v28.m4a': kurtVoice('V28', 0),
  'voice/kurt_v29.m4a': kurtVoice('V29', 0),
  'voice/kurt_v30.m4a': kurtVoice('V30', 0),
  'voice/kurt_v31.m4a': kurtVoice('V31', 0),
  'voice/kurt_v32.m4a': kurtVoice('V32', 0),
  'voice/kurt_v33.m4a': kurtVoice('V33', 0),
  'voice/kurt_v34.m4a': kurtVoice('V34', 0),
  'voice/kurt_v38.m4a': kurtVoice('V38', 0),
  'voice/kurt_v39.m4a': kurtVoice('V39', 0),
  'voice/kurt_v40.m4a': kurtVoice('V40', 0),
  'voice/kurt_v41.m4a': kurtVoice('V41', 0),
  // The Orcs (docs/sounds-orcs-air-plan.md, S2.1): picked by ear from the audition page.
  'voice/orc_growl.m4a': openGameArt(
    'orcVoice',
    'ORC GROWL.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'voice/orc_grunt_a.m4a': openGameArt(
    'creatures2',
    'grunt_07.ogg',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'voice/orc_brute.m4a': openGameArt(
    'creatures2',
    'monster_12.ogg',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'voice/orc_say_is_that_all.m4a': openGameArt(
    'orcVoice',
    'IS THAT ALL YOU HAVE.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'voice/orc_say_expected_better.m4a': openGameArt(
    'orcVoice',
    'I EXPECTED BETTER.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'voice/orc_say_battle_begun.m4a': openGameArt(
    'orcVoice',
    'BATTLE HAS JUST BEGUN.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'voice/orc_grunt_b.m4a': openGameArt(
    'orcVoice',
    'ORC GRUNT 2.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'voice/orc_fight.m4a': openGameArt(
    'orcVoice',
    'ORC FIGHT.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'voice/orc_say_keep_charging.m4a': openGameArt(
    'orcVoice',
    'KEEP CHARGING.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'voice/orc_say_die_human_scum.m4a': openGameArt(
    'orcVoice',
    'DIE HUMAN SCUM.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'voice/orc_say_leave_no_human.m4a': openGameArt(
    'orcVoice',
    'LEAVE NO HUMAN ALIVE.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'voice/orc_say_leave_no_survivors.m4a': openGameArt(
    'orcVoice',
    'LEAVE NO SURVIVORS.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'alerts/war_horn_1.m4a': openGameArt(
    'warHorns',
    'war_horns.wav',
    0,
    'first horn call (0.15–2.45 s) of the 49 s recording, mono, slow fade in, 250 ms fade out, peak −1 dBFS, 96 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  // The Orcs' spells and the axe throw (S2.2).
  'combat/war_cry.m4a': openGameArt(
    'creatures2',
    'roar_04.ogg',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'combat/bloodlust.m4a': openGameArt(
    'creatures2',
    'roar_06.ogg',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'combat/stomp.m4a': kenney(
    'impact-sounds',
    'Impact Sounds',
    'impactSoft_heavy_003.ogg',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'combat/lightning.m4a': openGameArt(
    'electricity',
    'teleport_1.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'combat/hex.m4a': openGameArt(
    'ghostBreath',
    'ghostbreath.flac',
    0,
    '0.2–3.0 s of the recording, mono, 150 ms fade in, 400 ms fade out, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'combat/spirit_heal.m4a': kenney(
    'interface-sounds',
    'Interface Sounds',
    'glass_004.ogg',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'combat/axe_throw.m4a': openGameArt(
    'rpg',
    'battle/swing.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  // The Wyvern's wings, the cave and the dragon (S2.3).
  'ambient/wyvern_wings_loop.m4a': openGameArt(
    'wings',
    'wings_flap_large.ogg',
    0,
    'the first two flaps (0–2.03 s) made into a 2 s loop (0.03 s crossfade), 1 s wrapped on each side, mono, levelled to −20 dB RMS, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'ambient/cave_loop.m4a': openGameArt(
    'cavern',
    'dark_cavern_ambient_001.ogg',
    0,
    '94–118 s made into a 21 s loop (3 s equal-power crossfade), 1 s wrapped on each side, mono, levelled to −20 dB RMS, 56 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'combat/dragon_roar.m4a': openGameArt(
    'rpg80',
    'creature_roar_01.ogg',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'combat/dragon_death.m4a': openGameArt(
    'rpg80',
    'creature_die_01.ogg',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  // The Orcs' buildings (S2.4).
  'world/warcamp_drums.m4a': openGameArt(
    'drums',
    'horde_war_drums_by_william_hector.wav',
    0,
    'first 3.5 s of the loop, mono, 500 ms fade out, levelled to −20 dB RMS, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'world/boar_burrow.m4a': openGameArt(
    'creatures2',
    'misc_10.ogg',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'world/boar_pen.m4a': openGameArt(
    'monsters',
    'monster-10.wav',
    0,
    'mono, cut at both ends, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  // Orc death cries (the orc voice pack's DIE and ORC DIES).
  'combat/death_orc.m4a': openGameArt(
    'orcVoice',
    'DIE.wav',
    0,
    '0.15–0.95 s, mono, 120 ms fade out, levelled to −22 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'combat/death_orc_big.m4a': openGameArt(
    'orcVoice',
    'ORC DIES.wav',
    0,
    'first cry (0.05–0.6 s), mono, 120 ms fade out, levelled to −22 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  // The Wyvern's screech and death cry (picked from the packs in hand, unheard).
  'voice/wyvern_screech.m4a': openGameArt(
    'rpg80',
    'creature_misc_08.ogg',
    0,
    'trimmed, mono, levelled to −20 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
  'combat/death_wyvern.m4a': openGameArt(
    'creatures2',
    'die_04.ogg',
    0,
    'trimmed, mono, levelled to −22 dB RMS with a soft limiter, 64 kbit/s AAC (scripts/prepare-audio.mjs)',
  ),
} as const satisfies Record<string, SoundFile>;

export type SoundFileId = keyof typeof SOUND_FILES;
