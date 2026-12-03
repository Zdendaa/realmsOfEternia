import { expect, it } from 'vitest';
import { resumeFrom } from './resume';

it('resumes only a refresh of the address the match was left at', () => {
  const note = JSON.stringify({ search: '?map=skirmish', save: 'auto-2' });
  expect(resumeFrom(note, '?map=skirmish', true)).toBe('auto-2');
  expect(resumeFrom(note, '?map=skirmish', false)).toBeNull();
  expect(resumeFrom(note, '?map=prototype', true)).toBeNull();
  expect(resumeFrom('nonsense', '?map=skirmish', true)).toBeNull();
  expect(resumeFrom(null, '', true)).toBeNull();
});
