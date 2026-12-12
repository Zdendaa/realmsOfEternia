import type { SoundId } from '@roe/game-data';
import type { Command, CommandCheck, CommandIssue } from '@roe/sim';

export const rejectionCue = (issues: readonly CommandIssue[]): SoundId =>
  issues.includes('notEnoughResources') ? 'uiNoResources' : 'uiError';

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
  // No coin sound in the library yet: the button's own click.
  trade: null,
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
export const commandCue = (command: Command, check: CommandCheck): SoundId | null =>
  check.ok ? ACCEPTED[command.type] : rejectionCue(check.issues);
