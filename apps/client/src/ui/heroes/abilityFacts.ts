import type { AbilityDefinition, AbilityEffect, BoostStat, Fact } from '@roe/game-data';

/**
 * What an ability does, in numbers, read from the definition the simulation runs, so the
 * tooltip can't drift from the game.
 */

const percent = (share: number) => `${Math.round(share * 100)}%`;

const BOOSTS: Readonly<Record<BoostStat, (factor: number) => Fact>> = {
  damage: (factor) => ({ label: 'Damage dealt', text: `+${percent(factor - 1)}` }),
  speed: (factor) => ({ label: 'Walking speed', text: `+${percent(factor - 1)}` }),
  damageTaken: (factor) => ({ label: 'Damage taken', text: `-${percent(1 - factor)}` }),
};

function effectFact(effect: AbilityEffect): Fact {
  switch (effect.kind) {
    case 'damage':
      return { label: 'Damage', text: `${effect.amount} to each enemy, ignoring armor` };
    case 'heal':
      return { label: 'Heals', text: `${effect.amount} health each` };
    case 'boost': {
      const { label, text } = BOOSTS[effect.stat](effect.factor);
      return { label, text: `${text} for ${effect.seconds} s` };
    }
    case 'slow':
      return {
        label: 'Slows',
        text: `enemies to ${percent(effect.factor)} speed for ${effect.seconds} s`,
      };
    case 'stun':
      return { label: 'Stuns', text: `enemies can't move or strike for ${effect.seconds} s` };
    case 'reveal':
      return { label: 'Reveals', text: `the area for ${effect.seconds} s` };
  }
}

/** Who the effects reach: allies for the helpful ones, enemy units for the rest. */
function affects({ effects, target, groundOnly }: AbilityDefinition): string {
  if (target === 'building') return 'one enemy building or wall';
  const kinds = effects.map((e) => e.kind);
  const friends = kinds.some((kind) => kind === 'heal' || kind === 'boost');
  const foes = kinds.some((kind) => kind === 'damage' || kind === 'slow' || kind === 'stun');
  const air = groundOnly ? ' (not fliers)' : '';
  return [friends && 'your and allied units', foes && `enemy units${air}`]
    .filter(Boolean)
    .join(', ');
}

function reach({ target, range, radius }: AbilityDefinition): string {
  if (target === 'self') return `around the hero, radius ${radius}`;
  if (target === 'building') return `aimed, range ${range}`;
  return `aimed, range ${range}, area radius ${radius}`;
}

export function abilityFacts(definition: AbilityDefinition): Fact[] {
  const who = affects(definition);
  return [
    { label: 'Area', text: reach(definition) },
    ...(who ? [{ label: 'Affects', text: who }] : []),
    ...definition.effects.map(effectFact),
    { label: 'Cast time', text: `${definition.castTime} s` },
    // Abilities cost no mana: the cooldown is their only price.
    { label: 'Mana cost', text: 'none' },
    { label: 'Cooldown', text: `${definition.cooldown} s` },
  ];
}
