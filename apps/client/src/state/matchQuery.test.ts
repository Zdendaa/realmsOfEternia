import { describe, expect, it } from 'vitest';
import { hasMatch } from './matchQuery';

describe('hasMatch', () => {
  it('knows every skirmish map, the prototype map and saves', () => {
    expect(hasMatch('?map=skirmish&teams=1,2')).toBe(true);
    expect(hasMatch('?map=shrine-isles&teams=1,2,3,4')).toBe(true);
    expect(hasMatch('?map=prototype')).toBe(true);
    expect(hasMatch('?load=3')).toBe(true);
  });

  it('shows the menu for anything else', () => {
    expect(hasMatch('')).toBe(false);
    expect(hasMatch('?map=nowhere')).toBe(false);
  });
});
