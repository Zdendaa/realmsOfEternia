import {
  LICENSE_INFO,
  MUSIC,
  ORDER_VOICE_LINES,
  type MusicDefinition,
  SOUND_FILES,
  SOUND_LICENSES,
  SOUND_ROOT,
  SOUNDS,
  type SoundDefinition,
  type SoundFile,
} from '@roe/game-data';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL(`../public/${SOUND_ROOT}`, import.meta.url));
const AUDIO = /\.(ogg|mp3|m4a|aac|wav|flac|opus|webm)$/i;
const shipped = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) =>
  AUDIO.test(f),
);
const files = Object.entries(SOUND_FILES) as [string, SoundFile][];
const music: MusicDefinition = MUSIC;
const musicFiles = new Set<string>([...music.calm, ...music.battle]);
const bytesOf = (paths: string[]) =>
  paths.reduce((sum, f) => sum + statSync(join(root, f)).size, 0);

describe('audio manifest', () => {
  it('lists exactly the audio files that ship', () => {
    expect(shipped.sort()).toEqual(files.map(([path]) => path).sort());
  });

  it('gives every file a source, an author and an allowed license', () => {
    for (const [path, file] of files) {
      expect(SOUND_LICENSES, path).toContain(file.license);
      expect(file.url, path).toMatch(/^https:\/\//);
      expect(file.author && file.source && file.original && file.edits, path).toBeTruthy();
      expect(Number.isFinite(file.gainDb), path).toBe(true);
    }
  });

  it('allows CC-BY for music only, with a credit line', () => {
    for (const [path, file] of files) {
      if (!file.license.startsWith('CC-BY')) continue;
      expect(musicFiles.has(path), `${path}: CC-BY outside music`).toBe(true);
      expect(file.credit && file.title, path).toBeTruthy();
    }
  });

  it('uses every file, and ships real OGG files', () => {
    const effects = Object.values(SOUNDS).flatMap((s) => [...s.files]);
    const used = new Set<string>([...effects, ...musicFiles]);
    for (const [path] of files) {
      expect(used.has(path), `${path} is played by no sound`).toBe(true);
      if (path.endsWith('.ogg')) {
        expect(readFileSync(join(root, path)).subarray(0, 4).toString(), path).toBe('OggS');
      }
    }
  });

  it('takes Sonniss files from sonniss.com, notes their edits and ships the license note', () => {
    for (const [path, file] of files) {
      if (file.license !== 'Sonniss-GDC') continue;
      expect(file.url, path).toMatch(/^https:\/\/sonniss\.com\//);
      expect(file.edits, path).not.toBe('none');
    }
    expect(existsSync(join(root, 'licenses/sonniss-gdc.txt'))).toBe(true);
  });

  it('loops only ambience and music, over a real stretch of the file', () => {
    for (const [id, sound] of Object.entries(SOUNDS) as [string, SoundDefinition][]) {
      if (!sound.loop) continue;
      expect(['ambient', 'music'], id).toContain(sound.category);
      expect(sound.loop.start, id).toBeGreaterThanOrEqual(0);
      expect(sound.loop.end, id).toBeGreaterThan(sound.loop.start);
    }
  });

  it('streams music: titled tracks under music/, never among the preloaded sounds', () => {
    const effects = new Set<string>(Object.values(SOUNDS).flatMap((s) => [...s.files]));
    for (const [path, file] of files) {
      expect(path.startsWith('music/'), path).toBe(musicFiles.has(path));
      if (!musicFiles.has(path)) continue;
      expect(effects.has(path), `${path} would be loaded with the effects`).toBe(false);
      expect(file.title, path).toBeTruthy();
      expect(LICENSE_INFO[file.license].url, path).toMatch(/^https:\/\//);
    }
  });

  it('keeps the music within 10 MB', () => {
    expect(bytesOf(shipped.filter((f) => f.startsWith('music/')))).toBeLessThanOrEqual(
      10 * 1024 * 1024,
    );
  });

  it('has one file for each sound, except the list of voice lines', () => {
    for (const [id, sound] of Object.entries(SOUNDS)) {
      if (id !== 'unitOrder') expect(sound.files, id).toHaveLength(1);
    }
  });

  it('keeps the voice lines under voice/, none listed twice', () => {
    expect(SOUNDS.unitOrder.files).toBe(ORDER_VOICE_LINES);
    expect(new Set(ORDER_VOICE_LINES).size).toBe(ORDER_VOICE_LINES.length);
    for (const path of ORDER_VOICE_LINES) expect(path).toMatch(/^voice\//);
  });

  it('keeps the effects within 3 MB and the ambience loops within 2 MB', () => {
    const under = (folder: string) => shipped.filter((f) => f.startsWith(`${folder}/`));
    const effects = shipped.filter((f) => !/^(music|ambient)\//.test(f));
    expect(bytesOf(effects)).toBeLessThanOrEqual(3 * 1024 * 1024);
    expect(bytesOf(under('ambient'))).toBeLessThanOrEqual(2 * 1024 * 1024);
  });
});
