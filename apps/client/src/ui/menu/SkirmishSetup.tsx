import {
  AI_DIFFICULTIES,
  AI_PERSONALITIES,
  FACTION_IDS,
  FACTIONS,
  PLAYER_COLOR_IDS,
  PLAYER_COLORS,
  SKIRMISH_MAP,
  skirmishMapById,
  type AiDifficultyId,
  type AiPersonalityId,
  type FactionId,
  type PlayerColorId,
} from '@roe/game-data';
import { startSlotsOf } from '@roe/shared';
import { useState } from 'react';
import { lastSkirmishMap, rememberSkirmishMap } from '../../state/lastSkirmishMap';
import {
  changeSeat,
  defaultSeats,
  formIssue,
  skirmishQuery,
  type SeatForm,
} from '../../state/skirmishForm';
import { MapPicker } from './MapPicker';

/** What each personality does, in a line, for whoever chooses. */
const PERSONALITY_HINTS: Readonly<Record<AiPersonalityId, string>> = {
  balanced: 'A few towers, a mixed army, attacks now and then.',
  aggressive: 'No towers. Masses soldiers early, attacks often, rarely turns back to defend.',
  defensive: 'Walls and many towers, one late, big attack. Comes home when attacked.',
};

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  disabled?: boolean;
  onChange: (value: T) => void;
}

function Select<T extends string>({ label, value, options, disabled, onChange }: SelectProps<T>) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as T)}
    >
      {options.map(([id, name]) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
}

const named = <T extends string>(catalog: Readonly<Record<T, { name: string }>>) =>
  (Object.keys(catalog) as T[]).map((id) => [id, catalog[id].name] as const);

/** The factions that can be played (the interface leaves out those that are data only). */
const FACTION_OPTIONS = FACTION_IDS.filter((id) => FACTIONS[id].playable).map(
  (id) => [id, FACTIONS[id].name] as const,
);

const TEAMS = ['1', '2', '3', '4'].map((t) => [t, `Team ${t}`] as const);

interface SeatRowProps {
  index: number;
  seat: SeatForm;
  onChange: (change: Partial<SeatForm>) => void;
}

function SeatRow({ index, seat, onChange }: SeatRowProps) {
  const human = index === 0;
  const who = human ? 'You' : `Opponent ${index}`;
  const off = !seat.open;
  return (
    <tr className={off ? 'is-closed' : undefined}>
      <th scope="row">
        <label>
          {!human && (
            <input
              type="checkbox"
              checked={seat.open}
              onChange={(event) => onChange({ open: event.target.checked })}
            />
          )}
          <span
            className="setup-swatch"
            style={{ background: PLAYER_COLORS[seat.color].hex }}
            aria-hidden="true"
          />
          {who}
        </label>
      </th>
      <td>
        <Select<FactionId>
          label={`${who}: faction`}
          value={seat.faction}
          options={FACTION_OPTIONS}
          disabled={off}
          onChange={(faction) => onChange({ faction })}
        />
      </td>
      <td>
        {human ? (
          <span className="setup-muted">Human</span>
        ) : (
          <Select<AiDifficultyId>
            label={`${who}: difficulty`}
            value={seat.difficulty}
            options={named(AI_DIFFICULTIES)}
            disabled={off}
            onChange={(difficulty) => onChange({ difficulty })}
          />
        )}
      </td>
      <td>
        {!human && (
          <Select<AiPersonalityId>
            label={`${who}: personality`}
            value={seat.personality}
            options={named(AI_PERSONALITIES)}
            disabled={off}
            onChange={(personality) => onChange({ personality })}
          />
        )}
      </td>
      <td>
        <Select
          label={`${who}: team`}
          value={String(seat.team)}
          options={TEAMS}
          disabled={off}
          onChange={(team) => onChange({ team: Number(team) })}
        />
      </td>
      <td>
        <Select<PlayerColorId>
          label={`${who}: color`}
          value={seat.color}
          options={PLAYER_COLOR_IDS.map((id) => [id, PLAYER_COLORS[id].name] as const)}
          disabled={off}
          onChange={(color) => onChange({ color })}
        />
      </td>
    </tr>
  );
}

/**
 * A new game: set up a skirmish (the map, opponents, their difficulty and personality, teams and
 * colors) or play the single-player map. `onStart` gets the match's address.
 */
export function SkirmishSetup({ onStart }: { onStart: (query: string) => void }) {
  const [seats, setSeats] = useState(defaultSeats);
  const [mapId, setMapId] = useState(lastSkirmishMap);
  const chooseMap = (id: string) => {
    setMapId(id);
    rememberSkirmishMap(id);
  };
  const room = startSlotsOf(skirmishMapById(mapId)?.map ?? SKIRMISH_MAP).length;
  const issue = formIssue(seats, room);
  const start = () => {
    // Which of the computer players' seeded choices a match gets: any number will do.
    const seed = 1 + (Math.floor(performance.timeOrigin + performance.now()) % 100_000);
    onStart(skirmishQuery(seats, seed, mapId));
  };
  const opponents = seats.slice(1).filter((s) => s.open);
  const described = [...new Set(opponents.map((s) => s.personality))];

  return (
    <>
      <MapPicker value={mapId} onChange={chooseMap} />
      <table className="setup-seats">
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">People</th>
            <th scope="col">Difficulty</th>
            <th scope="col">Personality</th>
            <th scope="col">Team</th>
            <th scope="col">Color</th>
          </tr>
        </thead>
        <tbody>
          {seats.map((seat, index) => (
            <SeatRow
              key={index}
              index={index}
              seat={seat}
              onChange={(change) => setSeats((all) => changeSeat(all, index, change))}
            />
          ))}
        </tbody>
      </table>
      <ul className="setup-hints">
        {described.map((id) => (
          <li key={id}>
            <strong>{AI_PERSONALITIES[id].name}:</strong> {PERSONALITY_HINTS[id]}
          </li>
        ))}
      </ul>
      <p className="setup-muted">
        Players on the same team are allies and share what they see. Every computer player plays by
        the same rules as you: no extra resources and no seeing through the fog.
      </p>
      {issue && (
        <p className="setup-issue" role="alert">
          {issue}
        </p>
      )}
      <div className="setup-actions">
        <button
          type="button"
          className="selection-action setup-start"
          disabled={issue !== null}
          onClick={start}
        >
          Start skirmish
        </button>
        <button
          type="button"
          className="selection-action"
          onClick={() => onStart('?map=prototype')}
        >
          Single player against the skeletons
        </button>
      </div>
    </>
  );
}
