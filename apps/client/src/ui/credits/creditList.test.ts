import { describe, expect, it } from 'vitest';
import { CREDIT_SECTIONS } from './creditList';

describe('credits', () => {
  it('credits the voice recording once, with all CC BY asks for', () => {
    const voices = CREDIT_SECTIONS.find((s) => s.title === 'Voices')?.works;
    expect(voices).toHaveLength(1);
    expect(voices?.[0]).toMatchObject({
      title: 'voice test',
      author: 'kurt',
      source: 'https://opengameart.org/content/voice-test',
      license: { name: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/' },
    });
    expect(voices?.[0]?.credit).toContain('edited');
    expect(voices?.[0]?.changes).toContain('cut into phrases');
  });
});
