import {
  LICENSE_INFO,
  MUSIC,
  SOUND_FILES,
  type MusicDefinition,
  type SoundFile,
} from '@roe/game-data';

const music: MusicDefinition = MUSIC;

/** The music as the credits show it, from the manifest: what CC BY asks to be told. */
export const MUSIC_CREDITS = [...music.calm, ...music.battle].map((path) => {
  const file: SoundFile = SOUND_FILES[path];
  return {
    title: file.title ?? file.original,
    author: file.author,
    source: file.url,
    license: LICENSE_INFO[file.license],
    changes: file.edits === 'none' ? null : file.edits,
    /** The wording the author asks for (every CC BY track has one). */
    credit: file.credit ?? null,
  };
});
