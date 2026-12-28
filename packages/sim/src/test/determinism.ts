/**
 * Test-only: what every JavaScript engine must compute identically. Computer players
 * fight on every skirmish map; the world and the state are hashed along the way.
 * `apps/client/scripts/determinism.mjs` bundles this and runs it in Node, Chrome, Firefox
 * and Safari's engine.
 */
import { AI_PERSONALITIES, SKIRMISH_MAPS, type AiPersonalityId } from '@roe/game-data';
import { startSlotsOf } from '@roe/shared';
import { createSimContext } from '../context/simContext.js';
import { createMatch, type MatchSetup } from '../match/setup.js';
import { hashState } from '../save/hash.js';
import { stepGame } from '../tick/stepGame.js';
import { worldFingerprint } from '../world/fingerprint.js';

const COLORS = ['blue', 'red', 'green', 'yellow'] as const;
const PERSONALITIES = Object.keys(AI_PERSONALITIES) as AiPersonalityId[];

/** One line per checkpoint, so the first one that differs names the map and the minute. */
export function determinismProbe(ticks = 15000, every = 1000): string[] {
  const lines: string[] = [];
  for (const { map, settlement } of SKIRMISH_MAPS) {
    const setup: MatchSetup = {
      seed: 7,
      // Optional in a match; on here so wave spawning is compared too.
      neutralRaids: true,
      seats: startSlotsOf(map).map((_, i) => ({
        player: `p${i + 1}`,
        slot: i,
        team: i + 1,
        color: COLORS[i] ?? 'blue',
        faction: i % 2 === 0 ? 'human' : 'orc',
        controller: {
          kind: 'ai',
          difficulty: 'hard',
          personality: PERSONALITIES[i % PERSONALITIES.length] ?? 'balanced',
        },
      })),
    };
    const match = createMatch(map, settlement, setup);
    const ctx = createSimContext(match.world, match.state);
    lines.push(`${map.id} world ${worldFingerprint(match.world)}`);
    let state = match.state;
    for (let i = 1; i <= ticks; i++) {
      state = stepGame(ctx, state).state;
      if (i % every === 0) lines.push(`${map.id} tick ${i} ${hashState(state)}`);
    }
  }
  return lines;
}
