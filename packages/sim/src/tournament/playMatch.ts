/** Test-only: whole matches between computer players, played headless, and what came of them. */
import {
  isWall,
  towerOf,
  PLAYER_COLOR_IDS,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  type AiDifficultyId,
  type AiOverrides,
  type AiPersonalityId,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type PlayerId } from '@roe/shared';
import { isSoldier, totalStrength } from '../ai/strength.js';
import { createSimContext } from '../context/simContext.js';
import { createMatch, type MatchSetup } from '../match/setup.js';
import { now } from '../test/bench.js';
import { stepGame } from '../tick/stepGame.js';

export interface Contender {
  difficulty: AiDifficultyId;
  personality: AiPersonalityId;
  /** Contenders with the same team are allies (default: everyone alone). */
  team?: number;
  /** The start slot (default: the contender's place in the list). */
  slot?: number;
  /** How it departs from its difficulty and personality (for finding out why). */
  overrides?: AiOverrides;
}

export interface MatchReport {
  /** Indices (into the contenders) of those who won, or null when time ran out. */
  winners: number[] | null;
  /** Game minutes until it was decided, or the limit. */
  minutes: number;
  players: {
    lostAt: number | null;
    soldiersTrained: number;
    kills: number;
    buildings: number;
    strength: number;
    /** Attacks on players it sent, and the game minute of the first (null: none). */
    raids: number;
    firstAttack: number | null;
    /** Towers and wall segments it ever started (gates count as walls). */
    towers: number;
    walls: number;
    /** Its soldiers (heroes not counted) at 10 and 20 minutes (null: over by then), and most. */
    armyAt10: number | null;
    armyAt20: number | null;
    armyPeak: number;
    /** Its army's size when its first attack set out. */
    firstArmy: number | null;
    /** Times its base was attacked while its army was out, and times it recalled it. */
    hitWhileOut: number;
    recalls: number;
    /** What it got at its Market (base worth), and whether it built one. */
    traded: number;
    market: boolean;
  }[];
  refused: number;
  /** Real milliseconds per tick: average and slowest. */
  tickMean: number;
  tickMax: number;
}

const toMinutes = (ticks: number) => Math.round((ticks / SIMULATION_TICK_RATE / 60) * 10) / 10;

/** Plays one match of computer players until a side has won or `limit` game minutes pass. */
export function playMatch(
  contenders: readonly Contender[],
  seed: number,
  limit: number,
): MatchReport {
  const id = (i: number): PlayerId => `ai-${i + 1}`;
  const setup: MatchSetup = {
    seed,
    seats: contenders.map((c, i) => ({
      player: id(i),
      slot: c.slot ?? i,
      team: c.team ?? i + 1,
      color: PLAYER_COLOR_IDS[i] ?? 'blue',
      controller: {
        kind: 'ai',
        difficulty: c.difficulty,
        personality: c.personality,
        ...(c.overrides ? { overrides: c.overrides } : {}),
      },
    })),
  };
  const { world, state: first } = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, setup);
  const ctx = createSimContext(world, first);
  let state = first;
  let refused = 0;
  let spent = 0;
  let slowest = 0;
  const end = limit * 60 * SIMULATION_TICK_RATE;
  const winners = () => {
    const won = contenders.flatMap((_, i) => (state.outcome[id(i)]?.result === 'won' ? [i] : []));
    return won.length > 0 ? won : null;
  };
  const soldiers = (player: PlayerId) =>
    state.units.filter((u) => u.ownerId === player && isSoldier(u) && !u.hero).length;
  const track = contenders.map(() => ({
    firstAttack: null as number | null,
    firstArmy: null as number | null,
    armyAt10: null as number | null,
    armyAt20: null as number | null,
    armyPeak: 0,
    hitWhileOut: 0,
    recalls: 0,
    /** Whether the attack on its base going on found its army out. */
    counted: false,
    towers: new Set<number>(),
    walls: new Set<number>(),
  }));
  const second = SIMULATION_TICK_RATE;
  /** Notes what has changed in each player's numbers. */
  const observe = () => {
    const starting = first.buildings.length;
    for (const b of state.buildings) {
      if (b.id <= starting || b.ownerId === null) continue;
      const mine = track[Number(b.ownerId.slice(3)) - 1];
      if (!mine) continue;
      // An upgraded tower keeps its id: it counts once.
      if (towerOf(b.type)) mine.towers.add(b.id);
      else if (isWall(b.type)) mine.walls.add(b.id);
    }
    contenders.forEach((_, i) => {
      const mine = track[i];
      if (!mine) return;
      const army = soldiers(id(i));
      mine.armyPeak = Math.max(mine.armyPeak, army);
      if (state.tick === 10 * 60 * second) mine.armyAt10 = army;
      if (state.tick === 20 * 60 * second) mine.armyAt20 = army;
      if (mine.firstAttack === null && (state.ai[id(i)]?.army.raids ?? 0) > 0) {
        mine.firstAttack = toMinutes(state.tick);
        mine.firstArmy = army;
      }
    });
  };
  while (state.tick < end && !winners()) {
    const from = now();
    const before = state;
    const result = stepGame(ctx, state);
    const took = now() - from;
    spent += took;
    slowest = Math.max(slowest, took);
    refused += result.ai.filter((c) => !c.result.ok).length;
    state = result.state;
    contenders.forEach((_, i) => {
      const mine = track[i];
      const was = before.ai[id(i)]?.army;
      const is = state.ai[id(i)]?.army;
      if (!mine || !was || !is || was === is) return;
      if (!is.defending) mine.counted = false;
      else if (was.mission) {
        if (!mine.counted) mine.hitWhileOut++;
        mine.counted = true;
        if (!is.mission) mine.recalls++;
      }
    });
    if (state.tick % second === 0) observe();
  }
  return {
    winners: winners(),
    minutes: toMinutes(state.tick),
    players: contenders.map((_, i) => {
      const player = id(i);
      const outcome = state.outcome[player];
      return {
        lostAt: outcome?.result === 'lost' ? toMinutes(outcome.at) : null,
        soldiersTrained: state.stats[player]?.soldiersTrained ?? 0,
        kills: state.stats[player]?.enemiesKilled ?? 0,
        buildings: state.buildings.filter((b) => b.ownerId === player).length,
        strength: Math.round(
          totalStrength(state.units.filter((u) => u.ownerId === player && isSoldier(u))),
        ),
        raids: state.ai[player]?.army.raids ?? 0,
        firstAttack: track[i]?.firstAttack ?? null,
        firstArmy: track[i]?.firstArmy ?? null,
        armyAt10: track[i]?.armyAt10 ?? null,
        armyAt20: track[i]?.armyAt20 ?? null,
        armyPeak: track[i]?.armyPeak ?? 0,
        towers: track[i]?.towers.size ?? 0,
        walls: track[i]?.walls.size ?? 0,
        hitWhileOut: track[i]?.hitWhileOut ?? 0,
        recalls: track[i]?.recalls ?? 0,
        traded: state.stats[player]?.worthTraded ?? 0,
        market: state.buildings.some((b) => b.ownerId === player && b.type === 'market'),
      };
    }),
    refused,
    tickMean: Math.round((spent / Math.max(1, state.tick)) * 100) / 100,
    tickMax: Math.round(slowest * 10) / 10,
  };
}
