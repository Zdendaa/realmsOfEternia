import { DEFAULT_FACTION } from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import { encodeSave, type SaveInfo } from '@roe/sim';
import { create } from 'zustand';
import { currentSave, LOCAL_PLAYER, useGameStore } from './gameStore';
import { MATCH, RESUMED } from './matchConfig';
import { PROTOTYPE } from './matchContents';
import { forgetResume, noteResume } from './resume';
import { loadQuery, saveSlots } from './saveSlots';
import { skirmishQuery } from './skirmishForm';

/** Game time between automatic saves. */
const EVERY_TICKS = 3 * 60 * SIMULATION_TICK_RATE;
/** A match left sooner than this isn't worth one of the automatic saves. */
const WORTH_TICKS = 30 * SIMULATION_TICK_RATE;

/** Whether the last save failed: the browser's storage is full or blocked. */
export const useSaveProblem = create(() => ({ failed: false }));

/** The automatic save this page wrote last; leaving the match updates it. */
let own: string | null = RESUMED;
let leaving = false;
let savedAt = useGameStore.getState().state.tick;
const startedAt = savedAt;

/** The running match as a save's text. */
export function matchAsText(name: string): string {
  const { tick } = useGameStore.getState().state;
  const info: SaveInfo = {
    name,
    savedAt: Date.now(),
    mapName: MATCH.map.name,
    players: MATCH.setup.seats.length,
    tick,
  };
  return encodeSave(currentSave(), info);
}

export function saveMatch(id: string, name: string): boolean {
  const ok = saveSlots.write(id, matchAsText(name));
  useSaveProblem.setState({ failed: !ok });
  return ok;
}

export const isOver = () => useGameStore.getState().state.outcome[LOCAL_PLAYER] !== undefined;

function autosave(id: string): boolean {
  savedAt = useGameStore.getState().state.tick;
  const ok = saveMatch(id, 'Autosave');
  if (ok) own = id;
  return ok;
}

/** Saves the match every few minutes and when the page is left. Returns how to stop. */
export function startAutosave(): () => void {
  const unsubscribe = useGameStore.subscribe(({ state }) => {
    if (state.tick - savedAt >= EVERY_TICKS && !isOver()) autosave(saveSlots.nextAuto());
  });
  const onLeave = () => {
    if (leaving || isOver()) return;
    const { tick } = useGameStore.getState().state;
    const worth = RESUMED !== null || tick - startedAt >= WORTH_TICKS;
    if (worth && autosave(own ?? saveSlots.nextAuto()) && own) noteResume(own);
  };
  window.addEventListener('pagehide', onLeave);
  return () => {
    unsubscribe();
    window.removeEventListener('pagehide', onLeave);
  };
}

const leaveFor = (go: () => void) => {
  leaving = true;
  forgetResume();
  go();
};

/** Saves the match and goes to the main menu. False (and stays) if it can't be saved. */
export function quitToMenu(anyway = false): boolean {
  if (!anyway && !isOver() && !autosave(own ?? saveSlots.nextAuto())) return false;
  leaveFor(() => window.location.assign(window.location.pathname));
  return true;
}

/** Leaves this match (saved first, never over the save being loaded) for a saved one. */
export function loadFromMatch(id: string): void {
  if (!isOver()) autosave(own !== null && own !== id ? own : saveSlots.nextAuto(id));
  leaveFor(() => window.location.assign(window.location.pathname + loadQuery(id)));
}

/** The address of this match from its start (a loaded one's address names the save). */
function matchQuery(): string {
  if (MATCH.map.id === PROTOTYPE.map.id) return '?map=prototype';
  const seats = MATCH.setup.seats.map(({ team, color, controller, faction }) => ({
    open: true,
    faction: faction ?? DEFAULT_FACTION,
    team,
    color,
    difficulty: controller.kind === 'ai' ? controller.difficulty : ('normal' as const),
    personality: controller.kind === 'ai' ? controller.personality : ('balanced' as const),
  }));
  return skirmishQuery(seats, MATCH.setup.seed, MATCH.map.id);
}

/** The same match from its start. */
export const playAgain = () =>
  leaveFor(() => window.location.assign(window.location.pathname + matchQuery()));
