import { SOUND_FILES, SOUND_LICENSES, SOUND_ROOT, SOUNDS, type SoundFile } from '@roe/game-data';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL(`../public/${SOUND_ROOT}`, import.meta.url));
const AUDIO = /\.(ogg|mp3|m4a|aac|wav|flac|opus|webm)$/i;
const shipped = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) =>
  AUDIO.test(f),
);
const files = Object.entries(SOUND_FILES) as [string, SoundFile][];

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
    const music = new Set<string>(
      Object.values(SOUNDS)
        .filter((s) => (s.category as string) === 'music')
        .flatMap((s) => [...s.files]),
    );
    for (const [path, file] of files) {
      if (file.license === 'CC0-1.0') continue;
      expect(music.has(path), `${path}: CC-BY outside music`).toBe(true);
      expect(file.credit, path).toBeTruthy();
    }
  });

  it('uses every file, and ships real OGG files', () => {
    const used = new Set<string>(Object.values(SOUNDS).flatMap((s) => [...s.files]));
    for (const [path] of files) {
      expect(used.has(path), `${path} is played by no sound`).toBe(true);
      if (path.endsWith('.ogg')) {
        expect(readFileSync(join(root, path)).subarray(0, 4).toString(), path).toBe('OggS');
      }
    }
  });

  it('has one file for each sound', () => {
    for (const [id, sound] of Object.entries(SOUNDS)) expect(sound.files, id).toHaveLength(1);
  });

  it('keeps the effects within 3 MB', () => {
    const bytes = shipped
      .filter((f) => !f.startsWith('music/'))
      .reduce((sum, f) => sum + statSync(join(root, f)).size, 0);
    expect(bytes).toBeLessThanOrEqual(3 * 1024 * 1024);
  });
});
