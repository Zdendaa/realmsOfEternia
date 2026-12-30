import { ABILITIES, abilityOf, type AbilityId } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { abilityFacts } from './abilityFacts';

describe('ability tooltips', () => {
  it.each(Object.keys(ABILITIES) as AbilityId[])('%s shows every number the game uses', (id) => {
    const definition = abilityOf(id);
    const text = abilityFacts(definition)
      .map((f) => `${f.label}: ${f.text}`)
      .join('\n');
    expect(text).toContain(`Cooldown: ${definition.cooldown} s`);
    expect(text).toContain(`Cast time: ${definition.castTime} s`);
    expect(text).toContain(`radius ${definition.radius}`);
    if (definition.range) expect(text).toContain(`range ${definition.range}`);
    for (const effect of definition.effects) {
      if ('amount' in effect) expect(text).toContain(String(effect.amount));
      if ('seconds' in effect) expect(text).toContain(`${effect.seconds} s`);
    }
  });

  it('says who is reached', () => {
    const who = (id: AbilityId) =>
      abilityFacts(abilityOf(id)).find((f) => f.label === 'Affects')?.text;
    expect(who('rally')).toBe('your and allied units');
    expect(who('fireball')).toBe('enemy units');
    expect(who('stomp')).toBe('enemy units (not fliers)');
    expect(abilityFacts(abilityOf('lastStand'))).toContainEqual({
      label: 'Damage taken',
      text: '-75% for 12 s',
    });
  });
});
