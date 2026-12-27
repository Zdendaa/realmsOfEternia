/** Test-only: whole matches between computer players, played headless, and what came of them. */
import {
  isFlying,
  isHallBuilding,
  isWall,
  towerOf,
  trainsOf,
  PLAYER_COLOR_IDS,
  SKIRMISH_SETTLEMENT,
  skirmishMapById,
  type AiDifficultyId,
  type AiOverrides,
  type AiPersonalityId,
  type FactionId,
} from '@roe/game-data';
import { dmath, SIMULATION_TICK_RATE, type PlayerId, type Vec2 } from '@roe/shared';
import { isSoldier, totalStrength } from '../ai/strength.js';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import { createSimContext } from '../context/simContext.js';
import { createMatch, type MatchSetup } from '../match/setup.js';
import { now } from '../test/bench.js';
import { isAlive } from '../state/units.js';
import { stepGame } from '../tick/stepGame.js';

export interface Contender {
  /** The faction it plays (absent: the Humans; absent from the report too, so older reports stay as they were). */
  faction?: FactionId;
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
    /** The most fliers it had at once, and the game minute its flier-training building first stood (null: none). */
    fliersPeak?: number;
    roostAt?: number | null;
    /** Its army's size when its first attack set out. */
    firstArmy: number | null;
    /** Times its base was attacked while its army was out, and times it recalled it. */
    hitWhileOut: number;
    recalls: number;
    /** What it got at its Market (base worth), and whether it built one. */
    traded: number;
    market: boolean;
    /** Game minute its side first held a shrine (null: never). */
    shrineAt: number | null;
    /**
     * The longest its marching army stood still (seconds): on a march, not fighting, not
     * at its target, its middle within `STILL` of where it was. And where that was.
     */
    stuck: number;
    stuckAt: Vec2 | null;
    /** Its units killed by skeleton waves, and by other players (camp guards are neither). */
    lostToWaves: number;
    lostToPlayers: number;
    /** Who was attacking its hall in the last minute before it fell (absent: it stands). */
    fellTo?: 'waves' | 'players' | 'both' | 'unseen';
  }[];
  /** Skeletons the waves sent, and how many of them were killed. */
  waveSent: number;
  waveKilled: number;
  refused: number;
  /** Path searches (not breaches) that hit the search cap without reaching their goal. */
  capped: number;
  /** Real milliseconds per tick: average and slowest. */
  tickMean: number;
  tickMax: number;
}

const toMinutes = (ticks: number) => Math.round((ticks / SIMULATION_TICK_RATE / 60) * 10) / 10;

/** An army whose middle moves less than this has stood still. */
const STILL = 4;
/** The search cap of plain path searches (`astar.ts`). */
const SEARCH_CAP = 30_000;

/**
 * Plays one match of computer players until a side has won or `limit` game minutes pass,
 * on the skirmish map `mapId`.
 */
export function playMatch(
  contenders: readonly Contender[],
  seed: number,
  limit: number,
  mapId = 'skirmish',
  /** False: the map without its mission (no skeleton waves), as a control. */
  waves = true,
): MatchReport {
  const found = skirmishMapById(mapId)?.map;
  if (!found) throw new Error(`no skirmish map "${mapId}"`);
  const map = waves ? found : { ...found, mission: undefined };
  const id = (i: number): PlayerId => `ai-${i + 1}`;
  const setup: MatchSetup = {
    seed,
    seats: contenders.map((c, i) => ({
      player: id(i),
      slot: c.slot ?? i,
      team: c.team ?? i + 1,
      color: PLAYER_COLOR_IDS[i] ?? 'blue',
      ...(c.faction ? { faction: c.faction } : {}),
      controller: {
        kind: 'ai',
        difficulty: c.difficulty,
        personality: c.personality,
        ...(c.overrides ? { overrides: c.overrides } : {}),
      },
    })),
  };
  const { world, state: first } = createMatch(map, SKIRMISH_SETTLEMENT, setup);
  const ctx = createSimContext(world, first);
  let capped = 0;
  const search = ctx.paths.findPath.bind(ctx.paths);
  ctx.paths.findPath = (from, to, options) => {
    const route = search(from, to, options);
    const cap = options?.maxExpansions ?? SEARCH_CAP;
    if (!options?.breach && !route.reachedGoal && route.expanded >= cap) capped++;
    return route;
  };
  let state = first;
  // Monsters that appear after the start are a wave's (camp guards are there from the start).
  const guards = new Set(first.units.map((u) => u.id));
  const waveIds = new Set<number>();
  let waveKilled = 0;
  const lost = contenders.map(() => ({ waves: 0, players: 0 }));
  /** Attackers seen at each hall, once a second. */
  const sieges = contenders.map(() => [] as { tick: number; waves: number; players: number }[]);
  const fellTo: MatchReport['players'][number]['fellTo'][] = [];
  const hallOf = (s: typeof state, player: PlayerId) =>
    s.buildings.find((b) => isHallBuilding(b.type) && b.ownerId === player);
  /** Who of `before` was after `target`: skeletons of a wave, and other players' units. */
  const attackersOf = (before: typeof state, target: number, owner: PlayerId) => {
    let fromWaves = 0;
    let fromPlayers = 0;
    for (const u of before.units) {
      if (u.combat?.targetId !== target || u.ownerId === owner || !isAlive(u)) continue;
      if (waveIds.has(u.id)) fromWaves++;
      else if (u.ownerId !== MONSTER_PLAYER) fromPlayers++;
    }
    return { waves: fromWaves, players: fromPlayers };
  };
  /** Notes the deaths of this tick and the attacks on halls. */
  const watchFighting = (before: typeof state) => {
    for (const u of state.units) {
      if (u.ownerId === MONSTER_PLAYER && !guards.has(u.id)) waveIds.add(u.id);
    }
    const living = new Set(state.units.filter(isAlive).map((u) => u.id));
    for (const u of before.units) {
      if (!isAlive(u) || living.has(u.id)) continue;
      if (waveIds.has(u.id)) waveKilled++;
      const mine = lost[Number(u.ownerId?.slice(3)) - 1];
      if (!mine || !u.ownerId) continue;
      const by = attackersOf(before, u.id, u.ownerId);
      if (by.waves > by.players) mine.waves++;
      else if (by.players > 0) mine.players++;
    }
    contenders.forEach((_, i) => {
      const player = id(i);
      const hall = hallOf(before, player);
      if (!hall || fellTo[i]) return;
      const gone = !hallOf(state, player);
      if (!gone && state.tick % SIMULATION_TICK_RATE !== 0) return;
      sieges[i]?.push({ tick: state.tick, ...attackersOf(before, hall.id, player) });
      if (!gone) return;
      const last = (sieges[i] ?? []).filter((s) => s.tick > state.tick - 60 * SIMULATION_TICK_RATE);
      const w = last.reduce((sum, s) => sum + s.waves, 0);
      const p = last.reduce((sum, s) => sum + s.players, 0);
      fellTo[i] = w + p === 0 ? 'unseen' : w >= 3 * p ? 'waves' : p >= 3 * w ? 'players' : 'both';
    });
  };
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
    fliersPeak: 0,
    roostAt: null as number | null,
    hitWhileOut: 0,
    recalls: 0,
    /** Whether the attack on its base going on found its army out. */
    counted: false,
    towers: new Set<number>(),
    walls: new Set<number>(),
    shrineAt: null as number | null,
    /** Where its marching army stood, and since when. */
    still: null as { at: Vec2; since: number } | null,
    stuck: 0,
    stuckAt: null as Vec2 | null,
  }));
  /** How long each army on a march has stood still. */
  const watchMarches = () => {
    contenders.forEach((_, i) => {
      const mine = track[i];
      const mission = state.ai[id(i)]?.army.mission;
      if (!mine) return;
      const units = state.units.filter((u) => mission?.units.includes(u.id));
      const fighting = units.some((u) => (u.combat?.targetId ?? null) !== null);
      if (!mission || mission.stage !== 'march' || units.length === 0 || fighting) {
        mine.still = null;
        return;
      }
      const at = {
        x: units.reduce((s, u) => s + u.x, 0) / units.length,
        z: units.reduce((s, u) => s + u.z, 0) / units.length,
      };
      const there = dmath.hypot(at.x - mission.target.x, at.z - mission.target.z) < 12;
      if (
        there ||
        !mine.still ||
        dmath.hypot(at.x - mine.still.at.x, at.z - mine.still.at.z) > STILL
      ) {
        mine.still = there ? null : { at, since: state.tick };
        return;
      }
      const seconds = (state.tick - mine.still.since) / second;
      if (seconds > mine.stuck) {
        mine.stuck = seconds;
        mine.stuckAt = { x: Math.round(at.x), z: Math.round(at.z) };
      }
    });
  };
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
      const fliers = state.units.filter(
        (u) => u.ownerId === id(i) && isAlive(u) && isFlying(u.type),
      ).length;
      mine.fliersPeak = Math.max(mine.fliersPeak, fliers);
      if (
        mine.roostAt === null &&
        state.buildings.some(
          (b) => b.ownerId === id(i) && b.status === 'complete' && trainsOf(b.type).some(isFlying),
        )
      ) {
        mine.roostAt = toMinutes(state.tick);
      }
      if (state.tick === 10 * 60 * second) mine.armyAt10 = army;
      if (state.tick === 20 * 60 * second) mine.armyAt20 = army;
      const holds = Object.values(state.shrines).some(
        (s) => s.owner !== null && state.teams[s.owner] === state.teams[id(i)],
      );
      if (mine.shrineAt === null && holds) mine.shrineAt = toMinutes(state.tick);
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
    watchFighting(before);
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
    if (state.tick % second === 0) {
      observe();
      watchMarches();
    }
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
        // (Only for players that had fliers, so older reports and Human-only matches are as they were.)
        ...((track[i]?.fliersPeak ?? 0) > 0 ? { fliersPeak: track[i]?.fliersPeak } : {}),
        ...(track[i]?.roostAt != null ? { roostAt: track[i]?.roostAt } : {}),
        towers: track[i]?.towers.size ?? 0,
        walls: track[i]?.walls.size ?? 0,
        hitWhileOut: track[i]?.hitWhileOut ?? 0,
        recalls: track[i]?.recalls ?? 0,
        traded: state.stats[player]?.worthTraded ?? 0,
        market: state.buildings.some((b) => b.ownerId === player && b.type === 'market'),
        shrineAt: track[i]?.shrineAt ?? null,
        stuck: track[i]?.stuck ?? 0,
        stuckAt: track[i]?.stuckAt ?? null,
        lostToWaves: lost[i]?.waves ?? 0,
        lostToPlayers: lost[i]?.players ?? 0,
        ...(fellTo[i] ? { fellTo: fellTo[i] } : {}),
      };
    }),
    waveSent: waveIds.size,
    waveKilled,
    refused,
    capped,
    tickMean: Math.round((spent / Math.max(1, state.tick)) * 100) / 100,
    tickMax: Math.round(slowest * 10) / 10,
  };
}
