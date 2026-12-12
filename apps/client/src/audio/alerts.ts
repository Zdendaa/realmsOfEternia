import { UNITS, type SoundId, type UnitKind } from '@roe/game-data';
import type { PlayerId, Vec2 } from '@roe/shared';
import { areEnemies, type SimEvent, type Teams } from '@roe/sim';

/**
 * What the player must not miss, and how it is kept from nagging. Pure: the time and
 * what is on screen come from outside.
 */
export const ALERT_RULES = {
  /** An attack alert covers a square this wide (world units)... */
  areaSize: 40,
  /** ...which stays quiet this long afterwards. */
  areaCooldownMs: 20_000,
  /** The least time between an attack or housing alert and any alert before it. */
  gapMs: 6000,
  housingCooldownMs: 60_000,
} as const;

export interface AlertMemory {
  /** When each area was last alerted, or watched under attack. */
  areas: Map<string, number>;
  lastAlertAt: number;
  /** Whether the housing was full at the last look; null before the first. */
  housingFull: boolean | null;
  housingAlertAt: number;
}

export const createAlertMemory = (): AlertMemory => ({
  areas: new Map(),
  lastAlertAt: -Infinity,
  housingFull: null,
  housingAlertAt: -Infinity,
});

const areaOf = ({ x, z }: Vec2) =>
  `${Math.floor(x / ALERT_RULES.areaSize)},${Math.floor(z / ALERT_RULES.areaSize)}`;

export interface AlertScene {
  player: PlayerId;
  teams: Teams;
  /** The kind of one of the player's units, for telling villagers from soldiers. */
  kindOf: (unitId: number) => UnitKind | undefined;
  onScreen: (at: Vec2) => boolean;
  /** The game is decided for the player: nothing is urgent any more. */
  over: boolean;
}

/** Villagers don't fight: an attack on them is an attack on the settlement. */
const isVillager = (kind: UnitKind | undefined) =>
  kind !== undefined && !('attack' in UNITS[kind].combat);

type Hit = Extract<SimEvent, { kind: 'hit' }>;

/**
 * "Under attack": an enemy hits something of the player's off screen. At most one
 * alert; the settlement comes before the army. Attacks being watched are noted as
 * known, so looking away doesn't raise the alarm at once.
 */
function attackAlert(
  events: readonly SimEvent[],
  scene: AlertScene,
  now: number,
  memory: AlertMemory,
): SoundId | null {
  const fresh = (area: string) =>
    now - (memory.areas.get(area) ?? -Infinity) >= ALERT_RULES.areaCooldownMs;
  const unseen: { hit: Hit; area: string; settlement: boolean }[] = [];
  const watched = new Set<string>();
  for (const event of events) {
    if (event.kind !== 'hit' || event.targetOwner !== scene.player) continue;
    if (!areEnemies(scene.teams, scene.player, event.attackerOwner)) continue;
    const area = areaOf(event);
    if (scene.onScreen(event)) watched.add(area);
    else if (fresh(area)) {
      const settlement = event.target === 'building' || isVillager(scene.kindOf(event.targetId));
      unseen.push({ hit: event, area, settlement });
    }
  }
  for (const area of watched) memory.areas.set(area, now);
  if (now - memory.lastAlertAt < ALERT_RULES.gapMs) return null;
  const pick =
    unseen.find((u) => u.settlement && !watched.has(u.area)) ??
    unseen.find((u) => !watched.has(u.area));
  if (!pick) return null;
  memory.areas.set(pick.area, now);
  memory.lastAlertAt = now;
  return pick.settlement ? 'alertSettlement' : 'alertArmy';
}

/** The alerts one tick's events (already through the fog) raise, most urgent first. */
export function alertsFor(
  events: readonly SimEvent[],
  scene: AlertScene,
  now: number,
  memory: AlertMemory,
): SoundId[] {
  const alerts: SoundId[] = [];
  // Said whenever they happen: each happens once.
  for (const event of events) {
    if (event.kind === 'decided' && event.ownerId === scene.player) {
      alerts.push(event.result === 'won' ? 'stingerVictory' : 'stingerDefeat');
    } else if (event.kind === 'wave' || event.kind === 'dragonWakes') alerts.push('alertWave');
    else if (event.kind === 'heroFell' && event.ownerId === scene.player) {
      alerts.push('alertHeroFell');
    }
  }
  if (alerts.length > 0) memory.lastAlertAt = now;
  if (!scene.over) {
    const attack = attackAlert(events, scene, now, memory);
    if (attack) alerts.push(attack);
  }
  return alerts;
}

/** An alert when the housing fills up (not while it stays full, nor at the start). */
export function housingAlert(
  population: { used: number; capacity: number },
  now: number,
  memory: AlertMemory,
): SoundId | null {
  const full = population.capacity > 0 && population.used >= population.capacity;
  const filled = full && memory.housingFull === false;
  memory.housingFull = full;
  if (!filled || now - memory.housingAlertAt < ALERT_RULES.housingCooldownMs) return null;
  if (now - memory.lastAlertAt < ALERT_RULES.gapMs) return null;
  memory.housingAlertAt = now;
  memory.lastAlertAt = now;
  return 'alertHousing';
}

/** Whether `at` lies within the screen's ground area (a convex quad, corners in order). */
export function insideView(corners: readonly Vec2[], at: Vec2): boolean {
  let sign = 0;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i] as Vec2;
    const b = corners[(i + 1) % corners.length] as Vec2;
    const cross = (b.x - a.x) * (at.z - a.z) - (b.z - a.z) * (at.x - a.x);
    if (cross === 0) continue;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return corners.length > 2;
}
