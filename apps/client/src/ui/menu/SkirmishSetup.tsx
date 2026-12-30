import {
  AI_DIFFICULTIES,
  AI_PERSONALITIES,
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
import { FactionNotes } from './FactionNotes';
import { MapPicker } from './MapPicker';
import { RaidsToggle } from './RaidsToggle';
import { FACTION_OPTIONS, named, TEAMS } from './options';
import { Select } from './Select';

/** What each personality does, in a line, for whoever chooses. */
const PERSONALITY_HINTS: Readonly<Record<AiPersonalityId, string>> = {
  balanced: 'A few towers, a mixed army, attacks now and then.',
  aggressive: 'No towers. Masses soldiers early, attacks often, rarely turns back to defend.',
  defensive: 'Walls and many towers, one late, big attack. Comes home when attacked.',
};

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
      <td data-label="People">
        <Select<FactionId>
          label={`${who}: faction`}
          value={seat.faction}
          options={FACTION_OPTIONS}
          disabled={off}
          onChange={(faction) => onChange({ faction })}
        />
      </td>
      <td data-label="Difficulty">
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
      <td data-label="Personality">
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
      <td data-label="Team">
        <Select
          label={`${who}: team`}
          value={String(seat.team)}
          options={TEAMS}
          disabled={off}
          onChange={(team) => onChange({ team: Number(team) })}
        />
      </td>
      <td data-label="Color">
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
  const [raids, setRaids] = useState(false);
  const chooseMap = (id: string) => {
    setMapId(id);
    rememberSkirmishMap(id);
  };
  const room = startSlotsOf(skirmishMapById(mapId)?.map ?? SKIRMISH_MAP).length;
  const issue = formIssue(seats, room);
  const start = () => {
    // Which of the computer players' seeded choices a match gets: any number will do.
    const seed = 1 + (Math.floor(performance.timeOrigin + performance.now()) % 100_000);
    onStart(skirmishQuery(seats, seed, mapId, raids));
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
      <FactionNotes factions={seats.filter((s) => s.open).map((s) => s.faction)} />
      <RaidsToggle mapId={mapId} checked={raids} onChange={setRaids} />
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
