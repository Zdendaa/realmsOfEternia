import { Room, type Client } from '@colyseus/core';
import { MAX_PLAYERS, SIMULATION_TICK_MS } from '@roe/shared';
import {
  createInitialState,
  createSimContext,
  dropVision,
  ensureVision,
  parseCommand,
  stepGame,
  type GameState,
  type IssuedCommand,
  type SimContext,
} from '@roe/sim';
import { MatchState, PlayerState, type MatchStateInstance } from './MatchState.js';
import { roomWorld } from './roomMap.js';

interface QueuedCommand extends IssuedCommand {
  client: Client;
}

/**
 * Match room. Runs the shared `@roe/sim` tick at `SIMULATION_TICK_RATE`. Commands from
 * clients are parsed, queued and applied at the start of the next tick, in arrival order,
 * with the issuer always taken from the network session, never from the message.
 * (Syncing the game state to clients comes with the multiplayer phase; for now the
 * server keeps it privately and replies with each command's result.) The room is made for
 * the map its options name by id (`{ mapId }`, `roomMapOf`); an unknown id refuses it.
 */
export class MatchRoom extends Room<{ state: MatchStateInstance }> {
  override maxClients = MAX_PLAYERS;
  override state = new MatchState({ mapId: '' });
  private game!: GameState;
  private ctx!: SimContext;
  private queue: QueuedCommand[] = [];

  override onCreate(options: unknown): void {
    const world = roomWorld(options);
    this.state.mapId = world.map.id;
    // The starting settlements stay neutral until rooms seat players (Phase 10).
    this.game = createInitialState(world);
    this.ctx = createSimContext(world, this.game);
    this.onMessage('command', (client: Client, message: unknown) => {
      const command = parseCommand(message);
      if (!command) {
        client.send('commandResult', { ok: false, issues: ['malformed'] });
        return;
      }
      this.queue.push({ client, issuer: client.sessionId, command });
    });
    this.setSimulationInterval(() => this.tick(), SIMULATION_TICK_MS);
  }

  private tick(): void {
    const queued = this.queue;
    this.queue = [];
    const { state, results } = stepGame(this.ctx, this.game, queued);
    this.game = state;
    results.forEach((result, i) => {
      const { client } = queued[i] as QueuedCommand;
      client.send(
        'commandResult',
        result.ok ? { ok: true } : { ok: false, issues: result.check.issues },
      );
    });
  }

  override onJoin(client: Client): void {
    const playerNumber = this.state.players.size + 1;
    this.state.players.set(
      client.sessionId,
      new PlayerState({ name: `Player ${playerNumber}`, ready: false }),
    );
    // Fog of war: the server knows what each player sees (filtering what clients receive,
    // and checking that attacks target something visible). Views are sent with Phase 10.
    ensureVision(this.ctx, client.sessionId, this.game);
    console.log(`[match ${this.roomId}] ${client.sessionId} joined`);
  }

  override onLeave(client: Client): void {
    this.state.players.delete(client.sessionId);
    dropVision(this.ctx, client.sessionId);
    console.log(`[match ${this.roomId}] ${client.sessionId} left`);
  }
}
