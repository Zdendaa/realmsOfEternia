import {
  AI_BEHAVIORS,
  AI_DIFFICULTIES,
  AI_PERSONALITIES,
  DEFAULT_FACTION,
  isAiDifficultyId,
  isAiPersonalityId,
  isFactionId,
  isTechId,
  PLAYER_COLORS,
  type AiDifficultyId,
  type AiOverrides,
  type AiPersonalityId,
  type FactionId,
  type PlayerColorId,
  type SettlementLayout,
  type TechId,
} from '@roe/game-data';
import { MAX_PLAYERS, startSlotsOf, type MapDefinition, type PlayerId } from '@roe/shared';
import { mixSeed } from '../ai/schedule.js';
import { freshAiState, type AiPlayers } from '../ai/state.js';
import { MONSTER_PLAYER, type Teams } from '../combat/hostility.js';
import { withoutNeutralRaids } from '../mission/mission.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { createWorld, type SimWorld } from '../world/createWorld.js';

/** Who plays a seat. */
export type SeatController =
  | { kind: 'human' }
  | {
      kind: 'ai';
      difficulty: AiDifficultyId;
      personality: AiPersonalityId;
      /** How it departs from the two above (`AiOverrides`). */
      overrides?: AiOverrides;
    };

export interface SeatSetup {
  player: PlayerId;
  /** The faction it plays; absent: the Humans (what every match played before factions). */
  faction?: FactionId;
  /** Index into the map's start slots. */
  slot: number;
  /** Seats with the same number are allies. */
  team: number;
  color: PlayerColorId;
  controller: SeatController;
  /** Technologies this seat starts with already researched (a scenario's head start). */
  research?: readonly TechId[];
}

/**
 * Everything that, with a map, decides how a match starts. Client and server build the
 * same match from the same setup.
 */
export interface MatchSetup {
  /** Seeds the match's randomness (the computer players'). */
  seed: number;
  seats: readonly SeatSetup[];
  /**
   * The optional game mode: recurring neutral waves on every player, on maps that have
   * them (`hasNeutralRaids`). Absent or false: none.
   */
  neutralRaids?: boolean;
}

/**
 * Why `overrides` can't be used, or null: only behaviors and values that exist, and numbers
 * where numbers belong. (Values that are lists or objects are taken as they are: setups
 * come from our own code so far; the server will have to check them when clients send
 * setups.)
 */
function overridesIssue(overrides: AiOverrides): string | null {
  const unknown = overrides.off?.find((b) => !(AI_BEHAVIORS as readonly string[]).includes(b));
  if (unknown !== undefined) return `Unknown computer player behavior "${unknown}"`;
  const sections = [
    [overrides.difficulty, AI_DIFFICULTIES.normal],
    [overrides.personality, AI_PERSONALITIES.balanced],
  ] as const;
  for (const [values, known] of sections) {
    for (const [name, value] of Object.entries(values ?? {})) {
      // A personality's research list lives in its faction's record, not on the personality.
      const research = values === overrides.personality && name === 'research';
      if (
        name === 'name' ||
        name === 'thinkSeconds' ||
        (!research && !Object.hasOwn(known, name))
      ) {
        return `A computer player's "${name}" can't be overridden`;
      }
      const isNumber = typeof known[name as keyof typeof known] === 'number';
      if (isNumber && !(typeof value === 'number' && Number.isFinite(value) && value >= 0)) {
        return `Bad value for a computer player's "${name}"`;
      }
    }
  }
  return null;
}

/** Why `setup` can't be played on `map`, or null when it can. */
export function matchSetupIssue(map: MapDefinition, setup: MatchSetup): string | null {
  const { seats, seed } = setup;
  if (!Number.isInteger(seed)) return 'The seed must be a whole number';
  if (setup.neutralRaids !== undefined && typeof setup.neutralRaids !== 'boolean') {
    return 'Neutral raids are either on or off';
  }
  if (seats.length === 0) return 'A match needs a seat';
  if (seats.length > MAX_PLAYERS) return `At most ${MAX_PLAYERS} seats`;
  const slots = startSlotsOf(map).length;
  const unique = (values: readonly unknown[]) => new Set(values).size === values.length;
  if (!unique(seats.map((s) => s.player))) return 'Two seats have the same player';
  if (!unique(seats.map((s) => s.slot))) return 'Two seats have the same start slot';
  if (!unique(seats.map((s) => s.color))) return 'Two seats have the same color';
  for (const seat of seats) {
    if (!seat.player || seat.player === MONSTER_PLAYER) return `Bad player id "${seat.player}"`;
    if (!Number.isInteger(seat.slot) || seat.slot < 0 || seat.slot >= slots) {
      return `The map has no start slot ${seat.slot}`;
    }
    if (seat.faction !== undefined && !isFactionId(seat.faction)) {
      return `Unknown faction "${String(seat.faction)}"`;
    }
    if (!Number.isInteger(seat.team) || seat.team < 0) return `Bad team ${seat.team}`;
    if (!Object.hasOwn(PLAYER_COLORS, seat.color)) return `Unknown color "${seat.color}"`;
    const unknownTech = seat.research?.find((tech) => !isTechId(tech));
    if (unknownTech !== undefined) return `Unknown technology "${unknownTech}"`;
    const { controller } = seat;
    if (controller.kind === 'ai') {
      if (!isAiDifficultyId(controller.difficulty)) return 'Unknown difficulty';
      if (!isAiPersonalityId(controller.personality)) return 'Unknown personality';
      const refused = overridesIssue(controller.overrides ?? {});
      if (refused) return refused;
    }
  }
  return null;
}

/** The faction of each seat's start slot; slots nobody holds are not listed. */
export const factionsBySlot = (setup: MatchSetup): Readonly<Record<number, FactionId>> =>
  Object.fromEntries(setup.seats.map((seat) => [seat.slot, seat.faction ?? DEFAULT_FACTION]));

/**
 * The factions that are not the default, by player (absent: the whole match is Human, and
 * its state carries no `factions` at all, so it is what it was before factions).
 */
export function factionsOf(setup: MatchSetup): Readonly<Record<PlayerId, FactionId>> | undefined {
  const others = setup.seats.filter(
    (seat) => (seat.faction ?? DEFAULT_FACTION) !== DEFAULT_FACTION,
  );
  if (others.length === 0) return undefined;
  return Object.fromEntries(
    setup.seats.map((seat) => [seat.player, seat.faction ?? DEFAULT_FACTION]),
  );
}

export const teamsOf = (setup: MatchSetup): Teams =>
  Object.fromEntries(setup.seats.map((seat) => [seat.player, seat.team]));

/** A fresh memory for every computer player of the match. */
export function aiPlayersOf(setup: MatchSetup): AiPlayers {
  let order = 0;
  return Object.fromEntries(
    setup.seats.flatMap(({ player, slot, controller }) => {
      if (controller.kind !== 'ai') return [];
      const { difficulty, personality, overrides } = controller;
      const seed = mixSeed(setup.seed, slot);
      const ai = freshAiState({ difficulty, personality, seed, order: order++ });
      return [[player, overrides ? { ...ai, overrides } : ai]];
    }),
  );
}

export interface Match {
  world: SimWorld;
  state: GameState;
}

/** The world and first state of a match: a settlement for every seat at its start slot. */
export function createMatch(
  map: MapDefinition,
  settlement: SettlementLayout,
  setup: MatchSetup,
  options: { research?: readonly TechId[] } = {},
): Match {
  const issue = matchSetupIssue(map, setup);
  if (issue) throw new Error(`Bad match setup: ${issue}`);
  const world = createWorld(
    setup.neutralRaids ? map : withoutNeutralRaids(map),
    settlement,
    setup.seats.map((seat) => seat.slot),
    (slot) => factionsBySlot(setup)[slot] ?? DEFAULT_FACTION,
  );
  return { world, state: createInitialState(world, { setup, research: options.research }) };
}
