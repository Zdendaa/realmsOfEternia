import {
  CONSTRUCTION_RULES,
  PROTOTYPE_MAP,
  PROTOTYPE_SETTLEMENT,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import type { IssuedCommand } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
import { createMatch, type MatchSetup, type SeatSetup } from '../match/setup.js';
import type { GameState } from '../state/gameState.js';
import { stepGame } from '../tick/stepGame.js';
import { createWorld } from '../world/createWorld.js';
import { hashData, hashState } from './hash.js';
import {
  decodeSave,
  encodeSave,
  restoreVisions,
  SAVE_VERSION,
  saveGame,
  type MatchContent,
} from './save.js';

const SKIRMISH = { map: SKIRMISH_MAP, settlement: SKIRMISH_SETTLEMENT };
const PROTOTYPE = { map: PROTOTYPE_MAP, settlement: PROTOTYPE_SETTLEMENT };
const CONTENTS: readonly MatchContent[] = [PROTOTYPE, SKIRMISH];
const INFO = { name: 'Test', savedAt: 1, mapName: 'Four Corners', players: 3, tick: 0 };

const ai = (slot: number, personality: 'balanced' | 'aggressive'): SeatSetup => ({
  player: `ai-${slot}`,
  slot,
  team: slot + 1,
  color: slot === 1 ? 'red' : 'green',
  controller: { kind: 'ai', difficulty: 'hard', personality },
});
const setup: MatchSetup = {
  seed: 7,
  seats: [
    { player: 'local', slot: 0, team: 1, color: 'blue', controller: { kind: 'human' } },
    ai(1, 'balanced'),
    ai(2, 'aggressive'),
  ],
};

/** A match played for a while: the human's hero walks off and back, so fog stays behind. */
function played(ticks: number) {
  const { world, state: first } = createMatch(SKIRMISH.map, SKIRMISH.settlement, setup);
  const ctx = createSimContext(world, first, { visions: ['local'] });
  const hero = first.units.find((u) => u.ownerId === 'local' && u.hero);
  if (!hero) throw new Error('no hero');
  const walk = (x: number, z: number): IssuedCommand => ({
    issuer: 'local',
    command: { type: 'moveUnits', unitIds: [hero.id], x, z },
  });
  let state = first;
  for (let i = 0; i < ticks; i++) {
    const orders = i === 0 ? [walk(0, 0)] : i === ticks / 2 ? [walk(hero.x, hero.z)] : [];
    state = stepGame(ctx, state, orders).state;
  }
  return { world, ctx, state, pending: [walk(0, 0)] };
}

describe('saving a match', () => {
  const { world, ctx, state, pending } = played(1200);
  const text = encodeSave(saveGame(ctx, SKIRMISH, setup, state, pending), INFO);

  it('goes on exactly as it would have without saving', () => {
    const loaded = decodeSave(text, CONTENTS);
    if (!loaded.ok) throw new Error(loaded.issue);
    const { save } = loaded;
    expect(loaded.content).toBe(SKIRMISH);
    expect(hashState(save.state)).toBe(hashState(state));

    const again = createSimContext(world, save.state, { visions: ['local'] });
    const before = ctx.visions.get('local');
    const bare = again.visions.get('local')?.explored.slice();
    restoreVisions(again, save);
    const after = again.visions.get('local');
    expect(after?.explored).toEqual(before?.explored);
    expect(after?.explored).not.toEqual(bare);
    expect(after?.lastSeen).toEqual(before?.lastSeen);

    let a: GameState = state;
    let b: GameState = save.state;
    for (let i = 0; i < 900; i++) {
      a = stepGame(ctx, a, i === 0 ? pending : []).state;
      b = stepGame(again, b, i === 0 ? save.commands : []).state;
      if (i % 100 === 0) expect(hashState(b)).toBe(hashState(a));
    }
    expect(hashState(b)).toBe(hashState(a));
    expect(after?.explored).toEqual(before?.explored);
  }, 60_000);

  it('refuses what is no save, damaged, or of another version', () => {
    const issue = (t: string, contents = CONTENTS) => {
      const result = decodeSave(t, contents);
      return result.ok ? null : result.issue;
    };
    expect(issue('')).toBe('notASave');
    expect(issue('{"format":"something else"}\n{}')).toBe('notASave');
    expect(issue(text.slice(0, -10))).toBe('damaged');
    expect(issue(text.replace('"tick":1200', '"tick":1201'))).toBe('damaged');
    expect(issue(text.replace(`"version":${SAVE_VERSION}`, '"version":0'))).toBe('version');
    const edited = { ...SKIRMISH, map: { ...SKIRMISH_MAP, size: 100 } };
    expect(issue(text, [edited])).toBe('version');
    const unknown = { ...state, buildings: [{ ...state.buildings[0], type: 'castle' }] };
    const save = { ...saveGame(ctx, SKIRMISH, setup, state, []), state: unknown as GameState };
    expect(issue(encodeSave(save, INFO))).toBe('damaged');
  });

  it('loads saves from before the Market: nobody has traded yet', () => {
    const { ctx, state } = played(20);
    // Leaves out what is new: the prices and the worth traded.
    const without = (record: object, key: string) =>
      Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
    const older = without(state, 'market');
    const stats = Object.fromEntries(
      Object.entries(state.stats).map(([player, s]) => [player, without(s, 'worthTraded')]),
    );
    const save = { ...saveGame(ctx, SKIRMISH, setup, state, []), state: { ...older, stats } };
    const loaded = decodeSave(encodeSave(save as never, INFO), CONTENTS);
    expect(loaded.ok && loaded.save.state.market).toEqual({});
    for (const player of Object.keys(state.stats)) {
      expect(loaded.ok && loaded.save.state.stats[player]?.worthTraded).toBe(0);
    }
  });

  it('loads saves from before the path-search debt: nothing is owed', () => {
    const { ctx, state } = played(20);
    const older = Object.fromEntries(Object.entries(state).filter(([k]) => k !== 'pathDebt'));
    const save = { ...saveGame(ctx, SKIRMISH, setup, state, []), state: older };
    const loaded = decodeSave(encodeSave(save as never, INFO), CONTENTS);
    expect(loaded.ok && loaded.save.state.pathDebt).toBe(0);
  });

  it('loads saves from before loads: a builder fetching material fetches one unit', () => {
    const { ctx, state } = played(20);
    const unit = state.units.find((u) => u.type === 'serf');
    if (!unit) throw new Error('no serf');
    const fetching = {
      ...unit,
      task: {
        kind: 'deliver',
        siteId: 1,
        slot: 0,
        manual: false,
        resource: 'wood',
        phase: 'toStorage',
      },
    };
    const older = { ...state, units: state.units.map((u) => (u.id === unit.id ? fetching : u)) };
    const save = { ...saveGame(ctx, SKIRMISH, setup, state, []), state: older };
    const loaded = decodeSave(encodeSave(save as never, INFO), CONTENTS);
    const task = loaded.ok ? loaded.save.state.units.find((u) => u.id === unit.id)?.task : null;
    expect(task).toMatchObject({ kind: 'deliver', resource: 'wood', amount: 1 });
  });

  it('loads saves from before work counted in tenths: older sites are scaled up', () => {
    const { ctx, state } = played(20);
    const id = state.nextEntityId;
    const site = (n: number): GameState['buildings'][number] => ({
      id: id + n,
      type: 'house',
      x: 40 + 10 * n,
      z: 40,
      rotation: 0,
      ownerId: 'local',
      status: 'construction',
    });
    const required = 30 * SIMULATION_TICK_RATE; // a house before: 30 s of one serf's ticks
    const scale = CONSTRUCTION_RULES.workPerSerfTick;
    const sites: GameState = {
      ...state,
      buildings: [...state.buildings, site(0), site(1)],
      construction: {
        ...state.construction,
        [id]: { workDone: 120, workRequired: required, delivered: { wood: 2 } },
        [id + 1]: { workDone: 120, workRequired: required * scale, delivered: {} },
      },
      nextEntityId: id + 2,
    };
    const save = { ...saveGame(ctx, SKIRMISH, setup, state, []), state: sites };
    const loaded = decodeSave(encodeSave(save, INFO), CONTENTS);
    const construction = loaded.ok ? loaded.save.state.construction : {};
    expect(construction[id]).toEqual({
      workDone: 120 * scale,
      workRequired: required * scale,
      delivered: { wood: 2 },
    });
    // A site saved since keeps its numbers.
    expect(construction[id + 1]).toEqual(sites.construction[id + 1]);
  });

  it('has a version that belongs to the shape of the state and to the worlds', () => {
    const keys = (items: readonly object[]) => [...new Set(items.flatMap(Object.keys))].sort();
    const decorations = CONTENTS.map(({ map, settlement }) =>
      hashData(createWorld(map, settlement).decorations),
    );
    // If this fails, saves made before your change no longer fit: raise SAVE_VERSION,
    // then update the snapshot. (M.1 moved it without one: the maps' own maths changed the
    // last bit of a few trees' places, which leaves every old save playing the same.)
    expect({
      version: SAVE_VERSION,
      state: keys([state]),
      units: keys(state.units),
      combat: keys(state.units.flatMap((u) => u.combat ?? [])),
      heroes: keys(state.units.flatMap((u) => u.hero ?? [])),
      buildings: keys(state.buildings),
      ai: keys(Object.values(state.ai)),
      decorations,
    }).toMatchInlineSnapshot(`
      {
        "ai": [
          "army",
          "builtAt",
          "dangers",
          "deposits",
          "difficulty",
          "goal",
          "guards",
          "log",
          "noRoom",
          "order",
          "personality",
          "search",
          "seed",
          "shrineGuards",
          "sightings",
          "study",
          "visited",
          "wallCheckedAt",
        ],
        "buildings": [
          "id",
          "ownerId",
          "rotation",
          "status",
          "type",
          "x",
          "z",
        ],
        "combat": [
          "anchor",
          "breachId",
          "home",
          "provokedBy",
          "readyAt",
          "strikeAt",
          "targetId",
        ],
        "decorations": [
          "1ab4522f4dd1a7",
          "7cefc745013bc",
        ],
        "heroes": [
          "cooldowns",
          "experience",
          "hurtAt",
          "level",
        ],
        "state": [
          "ai",
          "buildingDamage",
          "buildings",
          "casts",
          "construction",
          "fields",
          "graves",
          "market",
          "mission",
          "nextEntityId",
          "outcome",
          "pathDebt",
          "projectiles",
          "research",
          "resourceNodes",
          "reveals",
          "ruins",
          "shrines",
          "stats",
          "stocks",
          "teams",
          "tick",
          "towerCooldowns",
          "training",
          "units",
          "upgrades",
        ],
        "units": [
          "activity",
          "boosts",
          "burning",
          "carrying",
          "combat",
          "diedAt",
          "health",
          "hero",
          "id",
          "movement",
          "ownerId",
          "slowed",
          "stunned",
          "task",
          "type",
          "x",
          "z",
        ],
        "version": 7,
      }
    `);
  });
});
