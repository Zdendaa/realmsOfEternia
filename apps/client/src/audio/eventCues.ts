import {
  BUILT_SOUNDS,
  CAST_SOUNDS,
  DEATH_BY_UNIT,
  COLLAPSE_SOUNDS,
  DEATH_SOUNDS,
  DEPLETED_SOUNDS,
  HIT_SOUNDS,
  IMPACT_SOUNDS,
  SHOT_SOUNDS,
  type SoundId,
} from '@roe/game-data';
import type { PlayerId, Vec2 } from '@roe/shared';
import type { SimEvent } from '@roe/sim';

/** A sound an event asks for. `at`: where in the world; null: heard wherever one looks. */
export interface EventCue {
  sound: SoundId;
  at: Vec2 | null;
}

const at = (sound: SoundId | null | undefined, { x, z }: Vec2): EventCue | null =>
  sound ? { sound, at: { x, z } } : null;

const notice = (sound: SoundId): EventCue => ({ sound, at: null });

/**
 * What an event sounds like to `player`, who receives it (already through the fog).
 * Things done in the world sound where they happen; news of one's own (finished,
 * trained, researched, a hero's fortunes) sounds wherever the camera is, and others'
 * news doesn't sound at all. A fallen hero, waves and the outcome are alerts
 * (`alerts.ts`).
 */
export function cueForEvent(event: SimEvent, player: PlayerId): EventCue | null {
  switch (event.kind) {
    case 'shot':
      return at(SHOT_SOUNDS[event.weapon], event);
    case 'impact':
      return at(IMPACT_SOUNDS[event.weapon], event);
    case 'hit':
      return at(HIT_SOUNDS[event.source], event);
    case 'death':
      return at(
        event.unitType in DEATH_BY_UNIT
          ? DEATH_BY_UNIT[event.unitType]
          : DEATH_SOUNDS[event.material],
        event,
      );
    case 'destroyed':
      return at(COLLAPSE_SOUNDS[event.material], event);
    case 'cast':
      return at(CAST_SOUNDS[event.ability], event);
    case 'siteStarted':
      // One's own site is heard at once, as the answer to the click that placed it.
      return event.ownerId === player ? null : at('siteStarted', event);
    case 'built':
      if (event.ownerId !== player) return null;
      return notice(BUILT_SOUNDS[event.buildingType] ?? 'buildingComplete');
    case 'upgraded':
      return event.ownerId === player ? notice('buildingComplete') : null;
    case 'trained':
      return event.ownerId === player ? notice('unitTrained') : null;
    case 'researched':
      return event.ownerId === player ? notice('researchComplete') : null;
    case 'levelUp':
      return event.ownerId === player ? notice('heroLevelUp') : null;
    case 'heroRevived':
      return event.ownerId === player ? notice('heroRevived') : null;
    case 'nodeDepleted':
      return at(DEPLETED_SOUNDS[event.node], event);
    // Shown as a banner (`ShrineAlert`); no fitting sound yet.
    case 'shrineTaken':
      return null;
    // Alerts of their own (`alerts.ts`).
    case 'heroFell':
    case 'wave':
    case 'decided':
      return null;
    // The dragon roars where it wakes (the wave alert, a horn, is `alerts.ts`) and its death is news
    // for everyone. The tremble (no rumble picked yet) and its going back to sleep are silent.
    case 'dragonWakes':
      return at('dragonRoar', event);
    case 'dragonSlain':
      return notice('dragonDeath');
    case 'caveTremble':
    case 'dragonSleeps':
      return null;
  }
}
