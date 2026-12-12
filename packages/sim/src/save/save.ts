import { CONSTRUCTION_RULES, isBuildingId, UNITS, type SettlementLayout } from '@roe/game-data';
import type { MapDefinition, PlayerId } from '@roe/shared';
import { parseCommand, type IssuedCommand } from '../commands/types.js';
import { ensureVision, type SimContext } from '../context/simContext.js';
import { matchSetupIssue, type MatchSetup } from '../match/setup.js';
import type { BuildingInstance, GameState } from '../state/gameState.js';
import { EMPTY_STATS } from '../rules/outcome.js';
import { hashData, hashText } from './hash.js';
import { workRequiredFor } from '../construction/construction.js';
import { canMigrate, migrateSave } from './migrations.js';

/**
 * The version of everything a save depends on: the shape of `GameState` and the world
 * that code makes of a map (trees are saved by their ids). Raise it whenever an older
 * save would no longer fit, and add a step to `MIGRATIONS` (`migrations.ts`) that brings
 * saves of the previous version along, so they keep loading. `save.test.ts` notices.
 */
export const SAVE_VERSION = 5;

/** What a match is played on. */
export interface MatchContent {
  map: MapDefinition;
  settlement: SettlementLayout;
}

/** What a player remembers of the map: the part of a `Vision` the state can't give back. */
interface VisionMemory {
  player: PlayerId;
  /** Lengths of the runs of unexplored, explored, unexplored … cells. */
  explored: readonly number[];
  lastSeen: readonly BuildingInstance[];
}

export interface SavedGame {
  map: string;
  /** Of the map and settlement data: a save doesn't fit a map edited since. */
  content: string;
  setup: MatchSetup;
  state: GameState;
  /** Commands waiting for the next tick. */
  commands: readonly IssuedCommand[];
  visions: readonly VisionMemory[];
}

/** What a list of saves shows, readable without the save itself. */
export interface SaveInfo {
  name: string;
  /** Milliseconds since 1970. */
  savedAt: number;
  mapName: string;
  players: number;
  tick: number;
}

const FORMAT = 'realms-of-eternia-save';

/** Rounded: browsers may differ in the last digits of what the layouts calculate. */
const contentHash = ({ map, settlement }: MatchContent) =>
  hashData(
    JSON.parse(
      JSON.stringify([map, settlement], (_key, value: unknown) =>
        typeof value === 'number' ? Math.round(value * 1e4) / 1e4 : value,
      ),
    ),
  );

function runsOf(cells: Uint8Array): number[] {
  const runs = [0];
  let current = 0;
  for (const cell of cells) {
    if (cell !== current) {
      current = cell;
      runs.push(0);
    }
    runs[runs.length - 1] = (runs.at(-1) as number) + 1;
  }
  return runs;
}

/**
 * The whole match between two ticks. The memory of computer players' visions is left
 * out: they never use it.
 */
export function saveGame(
  ctx: SimContext,
  content: MatchContent,
  setup: MatchSetup,
  state: GameState,
  commands: readonly IssuedCommand[],
): SavedGame {
  return {
    map: content.map.id,
    content: contentHash(content),
    setup,
    state,
    commands,
    visions: [...ctx.visions.values()]
      .filter((vision) => !(vision.player in state.ai))
      .map((vision) => ({
        player: vision.player,
        explored: runsOf(vision.explored),
        lastSeen: [...vision.lastSeen.values()],
      })),
  };
}

/** Gives a context made for the save's state the players' memory of the map back. */
export function restoreVisions(ctx: SimContext, save: SavedGame): void {
  for (const memory of save.visions) {
    const vision = ensureVision(ctx, memory.player, save.state);
    let at = 0;
    memory.explored.forEach((length, i) => {
      if (i % 2 === 1) vision.explored.fill(1, at, at + length);
      at += length;
    });
    for (const building of memory.lastSeen) vision.lastSeen.set(building.id, building);
    vision.version++;
  }
}

/** A save as text: one line about it, then the save. */
export function encodeSave(save: SavedGame, info: SaveInfo): string {
  const body = JSON.stringify(save);
  const head = { format: FORMAT, version: SAVE_VERSION, checksum: hashText(body), info };
  return `${JSON.stringify(head)}\n${body}`;
}

/** Why a save can't be loaded: no save at all, changed or cut off, or of another version. */
export type SaveIssue = 'notASave' | 'damaged' | 'version';

interface SaveHead {
  version: number;
  checksum: string;
  info: SaveInfo;
}

function isInfo(info: Partial<SaveInfo> | undefined): info is SaveInfo {
  return (
    typeof info?.name === 'string' &&
    typeof info.mapName === 'string' &&
    [info.savedAt, info.players, info.tick].every(Number.isFinite)
  );
}

/** The line about a save, or null when `text` isn't one. */
export function readSaveHead(text: string): SaveHead | null {
  try {
    const end = text.indexOf('\n');
    const head = JSON.parse(text.slice(0, end)) as Partial<SaveHead> & { format?: unknown };
    return head.format === FORMAT && isInfo(head.info) ? (head as SaveHead) : null;
  } catch {
    return null;
  }
}

/** Whether the state names only buildings and units that exist. */
const isKnown = ({ buildings, units, ruins }: GameState) =>
  [...buildings, ...ruins].every((b) => isBuildingId(b.type)) &&
  units.every((u) => Object.hasOwn(UNITS, u.type));

/**
 * What older saves lack: from before the Market, nobody has traded yet; from before
 * builders carried loads, a builder fetching material fetches one unit; from before work
 * counted in tenths, a site's work is scaled up; from before the path-search budget carried
 * over, nothing is owed. Older states load unchanged otherwise
 * (no new save version needed).
 */
function fillMissing(state: GameState): GameState {
  const stats = Object.fromEntries(
    Object.entries(state.stats).map(([player, stats]) => [player, { ...EMPTY_STATS, ...stats }]),
  );
  const units = state.units.map((unit) =>
    unit.task.kind === 'deliver' && unit.task.amount === undefined
      ? { ...unit, task: { ...unit.task, amount: 1 } }
      : unit,
  );
  return {
    ...state,
    market: (state as Partial<GameState>).market ?? {},
    // Saves from before the path-search budget carried over: nothing owed.
    pathDebt: (state as Partial<GameState>).pathDebt ?? 0,
    stats,
    units,
    construction: inWorkTenths(state),
  };
}

/**
 * Sites saved before work counted in `CONSTRUCTION_RULES.workPerSerfTick` units: their
 * work required is the old one (`buildTime` × tick rate), so both numbers are scaled.
 */
function inWorkTenths({ buildings, construction }: GameState): GameState['construction'] {
  const scale = CONSTRUCTION_RULES.workPerSerfTick;
  const types = new Map(buildings.map((b) => [b.id, b.type]));
  return Object.fromEntries(
    Object.entries(construction).map(([id, progress]) => {
      const type = types.get(Number(id));
      const old =
        type !== undefined &&
        isBuildingId(type) &&
        progress.workRequired * scale === workRequiredFor(type);
      const scaled = {
        ...progress,
        workDone: progress.workDone * scale,
        workRequired: progress.workRequired * scale,
      };
      return [id, old ? scaled : progress];
    }),
  );
}

export type DecodedSave =
  { ok: true; save: SavedGame; content: MatchContent } | { ok: false; issue: SaveIssue };

/** Reads a save (any text) for a match on one of `contents`. Never throws. */
export function decodeSave(text: string, contents: readonly MatchContent[]): DecodedSave {
  const head = readSaveHead(text);
  if (!head) return { ok: false, issue: 'notASave' };
  if (!canMigrate(head.version, SAVE_VERSION)) return { ok: false, issue: 'version' };
  const body = text.slice(text.indexOf('\n') + 1);
  if (hashText(body) !== head.checksum) return { ok: false, issue: 'damaged' };
  try {
    const parsed = migrateSave(JSON.parse(body) as SavedGame, head.version, SAVE_VERSION);
    const save = { ...parsed, state: fillMissing(parsed.state) };
    const content = contents.find(({ map }) => map.id === save.map);
    if (!content || contentHash(content) !== save.content) return { ok: false, issue: 'version' };
    const sound =
      matchSetupIssue(content.map, save.setup) === null &&
      isKnown(save.state) &&
      save.commands.every(({ command }) => parseCommand(command) !== null);
    return sound ? { ok: true, save, content } : { ok: false, issue: 'damaged' };
  } catch {
    return { ok: false, issue: 'damaged' };
  }
}
