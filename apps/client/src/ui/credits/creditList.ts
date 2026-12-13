import {
  LICENSE_INFO,
  MUSIC,
  SOUND_FILES,
  SOUNDS,
  type MusicDefinition,
  type SoundDefinition,
  type SoundFile,
  type SoundFileId,
} from '@roe/game-data';

const music: MusicDefinition = MUSIC;

/** One work as the credits show it, from the manifest: what CC BY asks to be told. */
function creditOf(path: SoundFileId) {
  const file: SoundFile = SOUND_FILES[path];
  return {
    title: file.title ?? file.original,
    author: file.author,
    source: file.url,
    license: LICENSE_INFO[file.license],
    changes: file.edits === 'none' ? null : file.edits,
    /** The wording the author asks for (every CC BY work has one). */
    credit: file.credit ?? null,
  };
}

export type Credit = ReturnType<typeof creditOf>;

/** Many files cut from one work are credited once. */
const perWork = (credits: Credit[]) => [...new Map(credits.map((c) => [c.source, c])).values()];

const voicePaths = Object.values(SOUNDS as Record<string, SoundDefinition<SoundFileId>>)
  .filter((sound) => sound.category === 'voice')
  .flatMap((sound) => [...sound.files])
  // CC0 voices (the Orcs') ask for nothing.
  .filter((path) => SOUND_FILES[path].license !== 'CC0-1.0');

export const CREDIT_SECTIONS: readonly { title: string; works: readonly Credit[] }[] = [
  { title: 'Music', works: [...music.calm, ...music.battle].map(creditOf) },
  { title: 'Voices', works: perWork(voicePaths.map(creditOf)) },
];
