import { SHRINE_RULES, type ResourceAmounts } from '@roe/game-data';
import { SIMULATION_TICK_RATE, type EntityId, type PlayerId } from '@roe/shared';
import { gainExperience, maxHealthOf } from '../heroes/heroes.js';
import type { ResearchState } from '../research/research.js';
import type { BuildingInstance } from '../state/gameState.js';
import { isAlive, type UnitInstance } from '../state/units.js';
import { MONSTER_PLAYER, type Teams } from '../combat/hostility.js';

/** Who holds a shrine and how far the bar is. */
export interface ShrineState {
  /** The player who holds it; null while no one does. */
  readonly owner: PlayerId | null;
  /** While no one holds it: the player whose side is filling the bar (null: no one yet). */
  readonly claimant: PlayerId | null;
  /** The bar, in ticks: full (`CAPTURE_TICKS`) while held, draining when someone takes it. */
  readonly progress: number;
  /** The tick it was last taken; null: never. */
  readonly takenAt: number | null;
}

export type Shrines = Readonly<Record<EntityId, ShrineState>>;

/** How the game went for each decided player (`GameState.outcome`). */
type Outcomes = Readonly<Record<PlayerId, { readonly result: string }>>;

export const CAPTURE_TICKS = SHRINE_RULES.captureSeconds * SIMULATION_TICK_RATE;
const GOLD_TICKS = SHRINE_RULES.goldSeconds * SIMULATION_TICK_RATE;
const AURA_TICKS = SHRINE_RULES.auraSeconds * SIMULATION_TICK_RATE;

const UNHELD: ShrineState = { owner: null, claimant: null, progress: 0, takenAt: null };

/** Every shrine of the world's buildings, held by no one. */
export function initialShrines(buildings: readonly BuildingInstance[]): Shrines {
  return Object.fromEntries(
    buildings.filter((b) => b.type === 'shrine').map((b) => [b.id, UNHELD]),
  );
}

/** A player's side: its team, or itself without one. Monsters are a side of their own. */
const sideOf = (teams: Teams, player: PlayerId) =>
  teams[player] === undefined ? `player:${player}` : `team:${teams[player]}`;

/** What stands at a shrine: the sides there and, per side, its leading player. */
interface Presence {
  /** Sides other than the monsters, each with the player with the most units there. */
  sides: Map<string, { leader: PlayerId; count: number; first: EntityId }[]>;
  monsters: boolean;
}

function presenceAt(
  teams: Teams,
  shrine: BuildingInstance,
  units: readonly UnitInstance[],
  outcome: Outcomes,
) {
  const reach = SHRINE_RULES.captureRadius ** 2;
  const presence: Presence = { sides: new Map(), monsters: false };
  for (const unit of units) {
    // Fighting units only: soldiers, heroes, monsters (serfs and workers don't take it).
    if (unit.ownerId === null || unit.combat === null || !isAlive(unit)) continue;
    if ((unit.x - shrine.x) ** 2 + (unit.z - shrine.z) ** 2 > reach) continue;
    if (unit.ownerId === MONSTER_PLAYER) {
      presence.monsters = true;
      continue;
    }
    // A defeated player's leftovers neither hold a shrine nor keep others from it.
    if (outcome[unit.ownerId]?.result === 'lost') continue;
    const side = sideOf(teams, unit.ownerId);
    const players = presence.sides.get(side) ?? [];
    const entry = players.find((p) => p.leader === unit.ownerId);
    if (entry) entry.count++;
    else players.push({ leader: unit.ownerId, count: 1, first: unit.id });
    presence.sides.set(side, players);
  }
  return presence;
}

/** The player of a side with the most units there; ties: the one whose unit came first. */
const leaderOf = (players: readonly { leader: PlayerId; count: number; first: EntityId }[]) =>
  [...players].sort((a, b) => b.count - a.count || a.first - b.first)[0]?.leader ?? null;

/** The one side standing at a shrine alone, with its leading player; null otherwise. */
function aloneAt(presence: Presence): { side: string; leader: PlayerId } | null {
  if (presence.monsters || presence.sides.size !== 1) return null;
  const only = [...presence.sides][0];
  const leader = only ? leaderOf(only[1]) : null;
  return only && leader !== null ? { side: only[0], leader } : null;
}

/** A held shrine: its holder's side refills the bar, anyone else's drains it. */
function holdOrLose(teams: Teams, state: ShrineState, side: string, leader: PlayerId) {
  const { owner, progress } = state;
  if (owner !== null && sideOf(teams, owner) === side) {
    return progress >= CAPTURE_TICKS ? state : { ...state, progress: progress + 1 };
  }
  // Drained empty, it is no one's and the drainer's to fill.
  if (progress > 1) return { ...state, progress: progress - 1 };
  return { ...state, owner: null, claimant: leader, progress: 0 };
}

/** An unheld shrine: someone else's half-filled bar drains first, then it fills. */
function claim(teams: Teams, tick: number, state: ShrineState, side: string, leader: PlayerId) {
  const { claimant, progress } = state;
  if (claimant !== null && sideOf(teams, claimant) !== side) {
    if (progress > 1) return { ...state, progress: progress - 1 };
    return { ...state, claimant: leader, progress: 0 };
  }
  const filled = progress + 1;
  const taker = claimant ?? leader;
  if (filled < CAPTURE_TICKS) return { ...state, claimant: taker, progress: filled };
  return { owner: taker, claimant: null, progress: CAPTURE_TICKS, takenAt: tick };
}

/** A shrine whose holder (or whose claimant, while it fills the bar) has lost the game. */
const abandoned = (state: ShrineState, outcome: Outcomes) => {
  const who = state.owner ?? state.claimant;
  return who !== null && outcome[who]?.result === 'lost';
};

/** One tick of a shrine's bar (`SHRINE_RULES`). */
function capture(teams: Teams, tick: number, state: ShrineState, presence: Presence): ShrineState {
  const alone = aloneAt(presence);
  if (!alone) return state;
  return state.owner === null
    ? claim(teams, tick, state, alone.side, alone.leader)
    : holdOrLose(teams, state, alone.side, alone.leader);
}

/** The holder's units near its shrine heal, and its heroes there learn. Mutates them. */
function bless(
  shrine: BuildingInstance,
  owner: PlayerId,
  units: UnitInstance[],
  research: ResearchState,
): void {
  const reach = SHRINE_RULES.auraRadius ** 2;
  const heal = SHRINE_RULES.healPerSecond * SHRINE_RULES.auraSeconds;
  const experience = SHRINE_RULES.experiencePerSecond * SHRINE_RULES.auraSeconds;
  for (const unit of units) {
    if (unit.ownerId !== owner || !isAlive(unit)) continue;
    if ((unit.x - shrine.x) ** 2 + (unit.z - shrine.z) ** 2 > reach) continue;
    if (unit.hero) gainExperience(unit, experience);
    unit.health = Math.min(maxHealthOf(research, unit), unit.health + heal);
  }
}

/**
 * One tick of every shrine: its bar moves for whoever stands there alone, and while held
 * it pays its holder gold and blesses the holder's units nearby. A holder that has lost
 * the game lets go of it (nobody is then paid), and units of defeated players don't count. Mutates the working
 * copies of `units`; returns the shrines and stocks (the same objects when unchanged).
 */
export function updateShrines(
  teams: Teams,
  tick: number,
  buildings: readonly BuildingInstance[],
  units: UnitInstance[],
  shrines: Shrines,
  stocks: Readonly<Record<PlayerId, Readonly<ResourceAmounts>>>,
  research: ResearchState,
  outcome: Outcomes = {},
): { shrines: Shrines; stocks: Readonly<Record<PlayerId, Readonly<ResourceAmounts>>> } {
  let nextShrines: Record<EntityId, ShrineState> | null = null;
  let nextStocks: Record<PlayerId, Readonly<ResourceAmounts>> | null = null;
  for (const building of buildings) {
    const state = shrines[building.id];
    if (state === undefined) continue;
    const after = abandoned(state, outcome)
      ? { ...UNHELD, takenAt: state.takenAt }
      : capture(teams, tick, state, presenceAt(teams, building, units, outcome));
    if (after !== state) (nextShrines ??= { ...shrines })[building.id] = after;
    const { owner } = after;
    if (owner === null) continue;
    const stock = (nextStocks ?? stocks)[owner];
    if (stock && tick % GOLD_TICKS === 0) {
      (nextStocks ??= { ...stocks })[owner] = { ...stock, gold: stock.gold + SHRINE_RULES.gold };
    }
    if (tick % AURA_TICKS === 0) bless(building, owner, units, research);
  }
  return { shrines: nextShrines ?? shrines, stocks: nextStocks ?? stocks };
}
