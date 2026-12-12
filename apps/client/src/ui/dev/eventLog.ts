import type { SimEvent, SimEventKind } from '@roe/sim';
import { subscribeSimEvents } from '../../state/simEvents';

/** Development only: what the local player was told of, counted and the latest listed. */
const LATEST = 12;

const counts = new Map<SimEventKind, number>();
const latest: { tick: number; event: SimEvent }[] = [];

// The module is imported in every build; only dev builds listen.
if (import.meta.env.DEV) {
  subscribeSimEvents((events, tick) => {
    for (const event of events) {
      counts.set(event.kind, (counts.get(event.kind) ?? 0) + 1);
      latest.push({ tick, event });
    }
    if (latest.length > LATEST) latest.splice(0, latest.length - LATEST);
  });
}

export const eventLog = () => ({
  counts: [...counts].sort(([a], [b]) => a.localeCompare(b)),
  latest: [...latest].reverse(),
});

/** One event in a few words. */
export function describeEvent(event: SimEvent): string {
  switch (event.kind) {
    case 'hit':
      return `${event.source} on ${event.targetOwner ?? 'neutral'} ${event.target} ${event.targetId} (${event.material})`;
    case 'shot':
    case 'impact':
      return `${event.weapon} of ${event.attackerOwner ?? 'neutral'}`;
    case 'death':
      return `${event.unitType} of ${event.ownerId ?? 'neutral'}`;
    case 'cast':
      return `${event.ability} by ${event.ownerId}`;
    case 'siteStarted':
    case 'built':
    case 'upgraded':
    case 'destroyed':
      return `${event.buildingType} of ${event.ownerId ?? 'neutral'}`;
    case 'trained':
      return event.unitType;
    case 'researched':
      return event.tech;
    case 'levelUp':
      return `${event.hero} to ${event.level}`;
    case 'heroFell':
    case 'heroRevived':
      return `${event.hero} of ${event.ownerId}`;
    case 'nodeDepleted':
      return event.node;
    case 'shrineTaken':
      return `${event.ownerId ?? 'no one'} (was ${event.previous ?? 'no one'})`;
    case 'wave':
      return event.triggerId;
    case 'decided':
      return event.result;
    case 'caveTremble':
      return 'the ground trembles';
    case 'dragonWakes':
      return `the dragon wakes, hunting ${event.target ?? 'someone'}`;
    case 'dragonSleeps':
      return 'the dragon sleeps again';
    case 'dragonSlain':
      return `the dragon is slain by ${event.by ?? 'no one'}`;
  }
}
