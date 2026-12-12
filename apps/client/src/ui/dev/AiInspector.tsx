import {
  AI_DIFFICULTIES,
  AI_PERSONALITIES,
  AI_UNIT_STRENGTH,
  BUILDINGS,
  PLAYER_COLORS,
  TECHNOLOGIES,
  UNITS,
  isHallBuilding,
  isSerfKind,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type PlayerId } from '@roe/shared';
import {
  isAlive,
  maxHealthOf,
  researchOf,
  researchProgress,
  stockOf,
  type AiState,
  type GameState,
} from '@roe/sim';
import { cameraRig } from '../../render/camera/cameraRig';
import { useGameStore } from '../../state/gameStore';
import { seatOf } from '../../state/matchConfig';
import { useSettingsStore } from '../../state/settingsStore';
import { describeEvent, eventLog } from './eventLog';

const clock = (tick: number) => {
  const seconds = Math.floor(tick / SIMULATION_TICK_RATE);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

const WAITING = {
  resources: 'saving up',
  pause: 'pausing',
  sites: 'waiting for a free site',
} as const;

/** The building it wants next and why it isn't started yet. */
function goalLine({ goal, search }: AiState): string {
  if (!goal) return 'Next: nothing (build order met, or no room)';
  const status = goal.waiting ? WAITING[goal.waiting] : search ? 'looking for a spot' : 'starting';
  return `Next: ${BUILDINGS[goal.building].name} (${status})`;
}

/** Its buildings under construction, with how far each is. */
function siteLine(state: GameState, player: PlayerId): string {
  const sites = state.buildings
    .filter((b) => b.ownerId === player && b.status === 'construction')
    .map((b) => {
      const progress = state.construction[b.id];
      const done = progress ? Math.floor((100 * progress.workDone) / progress.workRequired) : 0;
      return `${BUILDINGS[b.type].name} ${done}%`;
    });
  return `Building: ${sites.join(', ') || 'nothing'}`;
}

/** What it remembers of the ore deposits and of enemies. */
function memoryLine(ai: AiState): string {
  const { deposits } = useGameStore.getState().world;
  const seen = Object.entries(ai.deposits).map(
    ([i, what]) => `${deposits[Number(i)]?.kind} ${what}`,
  );
  return `Deposits: ${seen.join(', ') || 'none seen'} · dangers: ${ai.dangers.length}`;
}

const STUDY_WAITS = {
  resources: 'can’t pay yet',
  pause: 'pausing',
  army: 'soldiers first',
} as const;

/** What it is researching or about to, and what it has researched. */
function researchLine(state: GameState, player: PlayerId, ai: AiState): string {
  const research = researchOf(state.research, player);
  const progress = researchProgress(research, state.tick);
  const now = progress
    ? `${TECHNOLOGIES[progress.tech].name} ${Math.floor((100 * progress.done) / progress.total)}%`
    : ai.study
      ? `next ${TECHNOLOGIES[ai.study.tech].name}${ai.study.waiting ? ` (${STUDY_WAITS[ai.study.waiting]})` : ''}`
      : 'nothing';
  const done = research.done.map((tech) => TECHNOLOGIES[tech].name).join(', ');
  return `Research: ${now} · done ${research.done.length}${done ? `: ${done}` : ''}`;
}

/** Its soldiers by kind, with what they are worth in a fight. */
function armyLine(state: GameState, player: PlayerId): string {
  const soldiers = state.units.filter(
    (u) => u.ownerId === player && isAlive(u) && u.combat && UNITS[u.type].controllable,
  );
  const kinds = new Map<string, number>();
  for (const unit of soldiers) {
    kinds.set(UNITS[unit.type].name, (kinds.get(UNITS[unit.type].name) ?? 0) + 1);
  }
  const strength = soldiers.reduce(
    (sum, u) => sum + (AI_UNIT_STRENGTH[u.type] * u.health) / maxHealthOf(state.research, u),
    0,
  );
  const parts = [...kinds].map(([name, n]) => `${n} ${name.toLowerCase()}`);
  return `Army (${Math.round(strength)}): ${parts.join(', ') || 'none'}`;
}

/** Its heroes, standing or fallen. */
function heroLine(state: GameState, player: PlayerId, ai: AiState): string {
  const standing = state.units
    .filter((u) => u.ownerId === player && u.hero && isAlive(u))
    .map((u) => {
      const percent = Math.round((100 * u.health) / maxHealthOf(state.research, u));
      const doing = ai.army.resting.includes(u.id)
        ? ', falling back'
        : u.task.kind === 'cast'
          ? `, casting ${u.task.ability}`
          : '';
      return `${UNITS[u.type].name} L${u.hero?.level} ${percent}%${doing}`;
    });
  const fallen = state.graves
    .filter((g) => g.ownerId === player)
    .map((g) => {
      const coming = ai.army.reviving?.grave === g.id && ai.army.reviving.units.length > 0;
      return `${UNITS[g.hero].name} fallen${coming ? ' (reviving)' : ''}`;
    });
  return `Heroes: ${[...standing, ...fallen].join(' · ') || 'none'}`;
}

const STAGES = { gather: 'gathering', march: 'marching', retreat: 'retreating' } as const;

/** What its army is doing: defending, on an expedition, scouting or waiting. */
function missionLine({ army, sightings }: AiState): string {
  const parts: string[] = [];
  if (army.defending) parts.push('defending the base');
  const { mission } = army;
  if (mission) {
    const { x, z } = mission.target;
    const what = mission.kind === 'camp' ? 'camp' : 'enemy';
    parts.push(
      `${STAGES[mission.stage]}: ${mission.units.length} vs ${what} at ${Math.round(x)}, ${Math.round(z)}`,
    );
  }
  if (army.scout) parts.push('scout out');
  return `${parts.join(' · ') || 'at home'} · attacks ${army.raids} · enemy buildings known ${sightings.length}`;
}

/** Its serfs by what they are doing. */
function serfLine(state: GameState, player: PlayerId): string {
  const { world } = useGameStore.getState();
  const count = { wood: 0, stone: 0, building: 0, idle: 0, other: 0 };
  for (const unit of state.units) {
    if (unit.ownerId !== player || !isSerfKind(unit.type)) continue;
    if (unit.task.kind === 'gather') {
      const kind = world.decorations[unit.task.nodeId]?.kind;
      count[kind === 'rock' ? 'stone' : 'wood']++;
    } else if (unit.task.kind === 'build' || unit.task.kind === 'deliver') count.building++;
    else if (unit.task.kind === 'idle') count.idle++;
    else count.other++;
  }
  const parts = Object.entries(count).map(([what, n]) => `${n} ${what}`);
  return `Serfs: ${parts.join(', ')}`;
}

function AiEntry({ player, ai }: { player: PlayerId; ai: AiState }) {
  const watching = useSettingsStore((s) => s.watchSeat === player);
  const watch = useSettingsStore((s) => s.setWatchSeat);
  const { state } = useGameStore.getState();
  const stock = stockOf(state, player);
  const color = PLAYER_COLORS[seatOf(player)?.color ?? 'blue'].hex;
  const outcome = state.outcome[player];

  const toggle = () => {
    watch(watching ? null : player);
    const hall = state.buildings.find((b) => isHallBuilding(b.type) && b.ownerId === player);
    if (!watching && hall) cameraRig.current?.lookAt(hall.x, hall.z);
  };

  return (
    <article className="dev-ai-entry">
      <header>
        <span className="dev-ai-swatch" style={{ background: color }} />
        <strong>{player}</strong>
        <button type="button" aria-pressed={watching} onClick={toggle}>
          {watching ? 'Stop watching' : 'Watch'}
        </button>
      </header>
      <p>
        {AI_DIFFICULTIES[ai.difficulty].name} · {AI_PERSONALITIES[ai.personality].name} · team{' '}
        {state.teams[player]}
        {outcome ? ` · ${outcome.result}` : ''}
      </p>
      <p>
        Wood {stock.wood} · stone {stock.stone} · food {stock.food} · grain {stock.grain} · flour{' '}
        {stock.flour} · iron {stock.iron} · gold {stock.gold}
      </p>
      <p>{serfLine(state, player)}</p>
      <p>{armyLine(state, player)}</p>
      <p>{missionLine(ai)}</p>
      <p>{heroLine(state, player, ai)}</p>
      <p>{researchLine(state, player, ai)}</p>
      <p>{goalLine(ai)}</p>
      <p>{siteLine(state, player)}</p>
      <p>{memoryLine(ai)}</p>
      <ol>
        {ai.log
          .slice(-4)
          .reverse()
          .map((decision, i) => (
            <li key={`${decision.tick}-${i}`} className={decision.refused ? 'is-refused' : ''}>
              {clock(decision.tick)} {decision.note}
              {decision.refused ? ` (refused: ${decision.refused.join(', ')})` : ''}
            </li>
          ))}
      </ol>
    </article>
  );
}

/** The simulation events the local player has been told of (what sound will play). */
function EventLog() {
  const { counts, latest } = eventLog();
  return (
    <article className="dev-ai-entry">
      <header>
        <strong>Events you can perceive</strong>
      </header>
      <p>{counts.map(([kind, n]) => `${kind} ${n}`).join(' · ') || 'none yet'}</p>
      <ol>
        {latest.map(({ tick, event }, i) => (
          <li key={`${tick}-${i}`}>
            {clock(tick)} {event.kind}: {describeEvent(event)}
          </li>
        ))}
      </ol>
    </article>
  );
}

/**
 * Development only: what each computer player is doing, and a switch to see the map
 * through its fog of war; below them, the log of simulation events. Reads the whole state
 * (it is a debugging tool). Refreshed once a game second.
 */
export function AiInspector() {
  useGameStore((s) => Math.floor(s.state.tick / SIMULATION_TICK_RATE));
  // Also redrawn at once when watching changes.
  useSettingsStore((s) => s.watchSeat);
  const players = Object.entries(useGameStore.getState().state.ai);
  return (
    <details className="hud-panel dev-ai" aria-label="AI inspector">
      <summary>AI inspector ({players.length})</summary>
      {players.map(([player, ai]) => (
        <AiEntry key={player} player={player} ai={ai} />
      ))}
      <EventLog />
    </details>
  );
}
