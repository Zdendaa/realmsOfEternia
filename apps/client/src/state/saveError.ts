import type { SaveIssue } from '@roe/sim';

const MESSAGES: Readonly<Record<SaveIssue, string>> = {
  notASave: 'There is no saved game here any more.',
  damaged: 'The saved game is damaged.',
  version: 'The saved game is from another version of the game.',
};

/** The address asks for a save that can't be played. */
export class SaveError extends Error {
  constructor(issue: SaveIssue) {
    super(MESSAGES[issue]);
  }
}
