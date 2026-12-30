import type { SoundId } from '@roe/game-data';
import type { Command, CommandCheck, CommandIssue } from '@roe/sim';

export const rejectionCue = (issues: readonly CommandIssue[]): SoundId =>
  issues.includes('notEnoughResources') ? 'uiNoResources' : 'uiError';

/** An attack-move of at least this many units sounds the war horn. */
export const ARMY_SIZE = 6;

/** What an accepted command sounds like; null: nothing of its own. */
const ACCEPTED: Readonly<Record<Command['type'], SoundId | null>> = {
  placeBuilding: 'placeBuilding',
  placeWall: 'placeBuilding',
  makeGate: 'placeBuilding',
  recruitSerf: 'queueUnit',
  trainUnit: 'queueUnit',
  startResearch: 'queueUnit',
  upgradeTower: 'queueUnit',
  cancelTraining: 'cancel',
  cancelResearch: 'cancel',
  cancelUpgrade: 'cancel',
  demolish: 'cancel',
  setRally: 'uiClick',
  // No coin sound in the library yet: the button's own click.
  trade: null,
  surrender: 'cancel',
  // Orders to units are answered by voice (`acknowledge.ts`).
  moveUnits: null,
  attack: null,
  attackMove: null,
  stop: null,
  assignBuilders: null,
  gather: null,
  repair: null,
  revive: null,
  useAbility: null,
  debugSpawn: null,
  debugWave: null,
  debugNoise: null,
  debugExperience: null,
  debugFort: null,
  debugResources: null,
};

/**
 * The interface sound for the local player's own command, from the check made when it
 * is sent: instant, and the same in multiplayer. What then happens in the world is
 * heard from the simulation's events (S.2 on).
 */
export const commandCue = (command: Command, check: CommandCheck): SoundId | null => {
  if (!check.ok) return rejectionCue(check.issues);
  // A war band marches out (a few units are no army): a horn, once however many are ordered.
  if (command.type === 'attackMove' && command.unitIds.length >= ARMY_SIZE) return 'warHorn';
  return ACCEPTED[command.type];
};
