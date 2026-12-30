import {
  AI_DIFFICULTIES,
  AI_PERSONALITIES,
  PLAYER_COLOR_IDS,
  PLAYER_COLORS,
  type FactionId,
} from '@roe/game-data';
import {
  lobbySetup,
  MAX_NAME_LENGTH,
  type LobbyAction,
  type LobbySlot,
  type LobbyState,
} from '@roe/sim';
import { useState } from 'react';
import { updateGame } from '../../offline';
import { saveNickname, savedNickname } from '../../net/nickname';
import { hostGame, joinGame, leaveGame, sendLobby, useNetStore } from '../../net/session';
import { FactionNotes } from '../menu/FactionNotes';
import { MapPicker } from '../menu/MapPicker';
import { RaidsToggle } from '../menu/RaidsToggle';
import { FACTION_OPTIONS, named, TEAMS } from '../menu/options';
import { Select } from '../menu/Select';
import { GameList } from './GameList';

const KINDS = [
  ['open', 'Waiting for a player'],
  ['ai', 'Computer'],
  ['closed', 'Nobody'],
] as const;

interface SlotRowProps {
  index: number;
  slot: LobbySlot;
  you: number;
  host: number;
  send: (action: LobbyAction) => void;
}

function SlotRow({ index, slot, you, host, send }: SlotRowProps) {
  const mine = index === you;
  const hosting = you === host;
  const who = mine
    ? 'You'
    : slot.kind === 'human'
      ? slot.name || `Player ${index + 1}`
      : `Seat ${index + 1}`;
  const color = 'color' in slot ? slot.color : null;
  return (
    <tr className={slot.kind === 'closed' ? 'is-closed' : undefined}>
      <th scope="row">
        <span
          className="setup-swatch"
          style={{ background: color ? PLAYER_COLORS[color].hex : 'transparent' }}
          aria-hidden="true"
        />
        {slot.kind === 'human' ? (
          <>
            {mine && slot.name ? `${slot.name} (you)` : who}
            {hosting && !mine && (
              <button
                type="button"
                className="selection-action seat-kick"
                aria-label={`Remove ${who} from the game`}
                onClick={() => send({ type: 'kick', slot: index })}
              >
                Kick
              </button>
            )}
          </>
        ) : (
          <Select
            label={`Seat ${index + 1}: who`}
            value={slot.kind}
            options={KINDS}
            disabled={!hosting}
            onChange={(kind) => send({ type: 'slot', slot: index, kind })}
          />
        )}
      </th>
      <td data-label="People">
        {'faction' in slot && (
          <Select
            label={`${who}: faction`}
            value={slot.faction}
            options={FACTION_OPTIONS}
            disabled={slot.kind === 'human' ? !mine : !hosting}
            onChange={(faction) =>
              send(
                slot.kind === 'human'
                  ? { type: 'me', faction }
                  : { type: 'slot', slot: index, kind: 'ai', faction },
              )
            }
          />
        )}
      </td>
      <td data-label="Computer / status">
        {slot.kind === 'ai' && (
          <>
            <Select
              label={`${who}: difficulty`}
              value={slot.difficulty}
              options={named(AI_DIFFICULTIES)}
              disabled={!hosting}
              onChange={(difficulty) => send({ type: 'slot', slot: index, kind: 'ai', difficulty })}
            />
            <Select
              label={`${who}: personality`}
              value={slot.personality}
              options={named(AI_PERSONALITIES)}
              disabled={!hosting}
              onChange={(personality) =>
                send({ type: 'slot', slot: index, kind: 'ai', personality })
              }
            />
          </>
        )}
        {slot.kind === 'human' && (
          <span className="setup-muted">
            {index === host ? 'Host' : slot.ready ? 'Ready' : 'Not ready'}
          </span>
        )}
      </td>
      <td data-label="Team">
        {'team' in slot && (
          <Select
            label={`${who}: team`}
            value={String(slot.team)}
            options={TEAMS}
            disabled={!hosting}
            onChange={(team) => send({ type: 'team', slot: index, team: Number(team) })}
          />
        )}
      </td>
      <td data-label="Color">
        {color && (
          <Select
            label={`${who}: color`}
            value={color}
            options={PLAYER_COLOR_IDS.map((id) => [id, PLAYER_COLORS[id].name] as const)}
            disabled={!mine}
            onChange={(chosen) => send({ type: 'me', color: chosen })}
          />
        )}
      </td>
    </tr>
  );
}

const inviteLink = (code: string) =>
  `${window.location.origin}${window.location.pathname}?join=${code}`;

function Lobby({ lobby }: { lobby: LobbyState }) {
  const you = useNetStore((s) => s.you);
  const code = useNetStore((s) => s.code);
  const problem = useNetStore((s) => s.problem);
  const [copied, setCopied] = useState(false);
  const hosting = you === lobby.host;
  const mine = lobby.slots[you];
  const ready = mine?.kind === 'human' && mine.ready;
  const start = lobbySetup(lobby);
  const copy = () => {
    void navigator.clipboard.writeText(inviteLink(code)).then(() => setCopied(true));
  };
  return (
    <>
      <p className="friend-code">
        Game code <strong>{code}</strong>
        <button type="button" className="selection-action" onClick={copy}>
          {copied ? 'Link copied' : 'Copy invite link'}
        </button>
      </p>
      <p className="setup-muted">
        <label>
          <input
            type="checkbox"
            checked={lobby.public === true}
            disabled={!hosting}
            onChange={(event) => sendLobby({ type: 'public', on: event.target.checked })}
          />{' '}
          <strong>Public game:</strong>{' '}
          {lobby.public
            ? 'listed under Open games, anyone can join.'
            : 'only people with the code or the link can join.'}
        </label>
      </p>
      <MapPicker
        value={lobby.mapId}
        disabled={!hosting}
        onChange={(mapId) => sendLobby({ type: 'map', mapId })}
      />
      <RaidsToggle
        mapId={lobby.mapId}
        checked={lobby.neutralRaids === true}
        disabled={!hosting}
        onChange={(on) => sendLobby({ type: 'raids', on })}
      />
      <table className="setup-seats">
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">People</th>
            <th scope="col">Computer / status</th>
            <th scope="col">Team</th>
            <th scope="col">Color</th>
          </tr>
        </thead>
        <tbody>
          {lobby.slots.map((slot, index) => (
            <SlotRow
              key={index}
              index={index}
              slot={slot}
              you={you}
              host={lobby.host}
              send={sendLobby}
            />
          ))}
        </tbody>
      </table>
      {(problem ?? (hosting && !start.ok ? start.why : null)) && (
        <p className="setup-issue" role="status">
          {problem ?? (start.ok ? '' : start.why)}
        </p>
      )}
      <FactionNotes
        factions={lobby.slots.flatMap((slot) =>
          'faction' in slot ? [slot.faction as FactionId] : [],
        )}
      />
      <div className="setup-actions">
        {hosting ? (
          <button
            type="button"
            className="selection-action setup-start"
            disabled={!start.ok}
            onClick={() => sendLobby({ type: 'start' })}
          >
            Start match
          </button>
        ) : (
          <button
            type="button"
            className="selection-action setup-start"
            onClick={() => sendLobby({ type: 'me', ready: !ready })}
          >
            {ready ? 'Not ready after all' : 'Ready'}
          </button>
        )}
        <button type="button" className="selection-action" onClick={leaveGame}>
          Leave
        </button>
      </div>
    </>
  );
}

/** Host a game or join one (from the list or by its code), then the shared lobby. */
export function FriendGame({ invited }: { invited: string }) {
  const phase = useNetStore((s) => s.phase);
  const waking = useNetStore((s) => s.waking);
  const problem = useNetStore((s) => s.problem);
  const outdated = useNetStore((s) => s.outdated);
  const lobby = useNetStore((s) => s.lobby);
  const [updating, setUpdating] = useState(false);
  const [code, setCode] = useState(invited);
  const [nickname, setNickname] = useState(savedNickname);
  if (phase === 'lobby' && lobby) return <Lobby lobby={lobby} />;
  if (phase !== 'idle') {
    return (
      <p role="status">{waking ? 'Waking the server… this can take a minute.' : 'Connecting…'}</p>
    );
  }
  return (
    <>
      <p className="friend-join">
        <label>
          Your nickname
          <input
            className="nickname"
            value={nickname}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="nickname"
            spellCheck={false}
            placeholder="Player"
            onChange={(event) => {
              setNickname(event.target.value);
              saveNickname(event.target.value);
            }}
          />
        </label>
      </p>
      <div className="setup-actions">
        <button type="button" className="selection-action setup-start" onClick={() => hostGame()}>
          Host a game
        </button>
      </div>
      <form
        className="friend-join"
        onSubmit={(event) => {
          event.preventDefault();
          void joinGame(code);
        }}
      >
        <label>
          Game code
          <input
            value={code}
            maxLength={5}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
          />
        </label>
        <button type="submit" className="selection-action" disabled={code.trim().length !== 5}>
          Join
        </button>
      </form>
      {problem && (
        <p className="setup-issue" role="alert">
          {problem}
        </p>
      )}
      {outdated && (
        <button
          type="button"
          className="selection-action"
          disabled={updating}
          onClick={() => {
            setUpdating(true);
            void updateGame();
          }}
        >
          {updating ? 'Updating…' : 'Update the game'}
        </button>
      )}
      <GameList />
    </>
  );
}
