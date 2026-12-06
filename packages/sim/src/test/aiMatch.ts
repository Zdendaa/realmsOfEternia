/** Test-only: a match against computer players, to play on and to change from outside. */
import {
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  type AiDifficultyId,
  type AiPersonalityId,
  type UnitKind,
  type TechId,
} from '@roe/game-data';
import type { MapDefinition, PlayerId, Vec2 } from '@roe/shared';
import { thinkInterval } from '../ai/schedule.js';
import type { AiState } from '../ai/state.js';
import { isSoldier } from '../ai/strength.js';
import { thinkAi } from '../ai/think.js';
import type { Command } from '../commands/types.js';
import { createSimContext, syncContext } from '../context/simContext.js';
import { createMatch, type MatchSetup } from '../match/setup.js';
import type { GameState } from '../state/gameState.js';
import { createUnit, isAlive } from '../state/units.js';
import { stepGame } from '../tick/stepGame.js';

/** A human who does nothing in slot 0 and computer players from slot 1 on. */
export const setupOf = (
  players: readonly (readonly [AiDifficultyId, AiPersonalityId])[],
  seed = 5,
): MatchSetup => ({
  seed,
  seats: [
    { player: 'human', slot: 0, team: 1, color: 'blue', controller: { kind: 'human' } },
    ...players.map(([difficulty, personality], i) => ({
      player: `ai-${i + 1}` as PlayerId,
      slot: i + 1,
      team: i + 2,
      color: (['red', 'green', 'yellow'] as const)[i] ?? ('red' as const),
      controller: { kind: 'ai' as const, difficulty, personality },
    })),
  ],
});

/** `research`: what every player starts with already researched; `map`: Four Corners. */
export function play(
  setup: MatchSetup,
  options: { dev?: boolean; research?: readonly TechId[]; map?: MapDefinition } = {},
) {
  const map = options.map ?? SKIRMISH_MAP;
  const { world, state: first } = createMatch(map, SKIRMISH_SETTLEMENT, setup, {
    research: options.research,
  });
  const ctx = createSimContext(world, first, { dev: options.dev });
  let state = first;
  const refused: string[] = [];
  const given: { tick: number; player: PlayerId; command: Command }[] = [];
  return {
    world,
    ctx,
    refused,
    given,
    get state() {
      return state;
    },
    set state(next: GameState) {
      state = next;
      syncContext(ctx, state);
    },
    run(ticks: number, until?: (s: GameState) => boolean) {
      for (let i = 0; i < ticks && !until?.(state); i++) {
        const result = stepGame(ctx, state);
        for (const { issuer, command, result: outcome } of result.ai) {
          if (!outcome.ok) refused.push(`${issuer} ${command.type} ${outcome.check.issues}`);
          given.push({ tick: state.tick, player: issuer, command });
        }
        state = result.state;
      }
    },
    /** Adds `count` units of `kind` for `owner` around `at`; returns their ids. */
    add(owner: PlayerId, kind: UnitKind, count: number, at: Vec2) {
      const first = state.nextEntityId;
      const units = Array.from({ length: count }, (_, i) =>
        createUnit(first + i, kind, owner, {
          x: at.x + (i % 5) * 1.2,
          z: at.z + Math.floor(i / 5) * 1.2,
        }),
      );
      this.state = {
        ...state,
        units: [...state.units, ...units],
        nextEntityId: first + count,
      };
      return units.map((u) => u.id);
    },
    hall(owner: PlayerId) {
      const hall = state.buildings.find((b) => b.type === 'townHall' && b.ownerId === owner);
      if (!hall) throw new Error(`no Town Hall for ${owner}`);
      return hall;
    },
    /** Changes the memory of `player`. */
    remember(player: PlayerId, change: Partial<AiState>) {
      const ai = state.ai[player];
      if (!ai) throw new Error('no such computer player');
      this.state = { ...state, ai: { ...state.ai, [player]: { ...ai, ...change } } };
    },
    /** What `player` would order on its next turns. */
    ordersOf(player: PlayerId) {
      const ai = state.ai[player];
      let tick = state.tick;
      while (ai && tick % thinkInterval(ai) !== ai.order) tick++;
      return thinkAi(ctx, { ...state, tick }).commands.filter((c) => c.issuer === player);
    },
  };
}

export type Play = ReturnType<typeof play>;

export const army = (state: GameState, player: PlayerId) =>
  state.units.filter((u) => u.ownerId === player && isAlive(u) && isSoldier(u));
