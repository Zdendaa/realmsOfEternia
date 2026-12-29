import { AI_DIFFICULTIES, skirmishMapById } from '@roe/game-data';
import type { GameListing, ListedSeat } from '@roe/sim';
import { useEffect, useState } from 'react';
import { fetchGames, sameBuild } from '../../net/games';
import { joinGame } from '../../net/session';
import { updateGame } from '../../offline';
import { FACTION_OPTIONS } from '../menu/options';

/** How long after an answer the list is asked for again. */
const POLL_MS = 4000;
/** A sleeping server takes about a minute: say so once it is clearly slow. */
const SLOW_MS = 2500;

interface Listing {
  games: readonly GameListing[] | null;
  /** The last request failed. */
  failed: boolean;
  slow: boolean;
}

function useGames(): Listing {
  const [listing, setListing] = useState<Listing>({ games: null, failed: false, slow: false });
  useEffect(() => {
    let done = false;
    let next: number | undefined;
    const slow = window.setTimeout(() => setListing((now) => ({ ...now, slow: true })), SLOW_MS);
    const ask = async () => {
      try {
        // A page nobody looks at needn't keep the server busy.
        if (!document.hidden) {
          const games = await fetchGames();
          window.clearTimeout(slow);
          if (!done) setListing({ games, failed: false, slow: false });
        }
      } catch {
        if (!done) setListing((now) => ({ ...now, failed: true }));
      }
      if (!done) next = window.setTimeout(() => void ask(), POLL_MS);
    };
    void ask();
    return () => {
      done = true;
      window.clearTimeout(slow);
      window.clearTimeout(next);
    };
  }, []);
  return listing;
}

const factionName = (id: string) => FACTION_OPTIONS.find(([value]) => value === id)?.[1] ?? id;

function seatText(seat: ListedSeat) {
  if (seat.kind === 'open') return 'Open seat';
  const who =
    seat.kind === 'human'
      ? seat.name || 'Player'
      : `Computer, ${AI_DIFFICULTIES[seat.difficulty].name}`;
  return `${who} (${factionName(seat.faction)}, team ${seat.team})`;
}

function Game({ game }: { game: GameListing }) {
  const [updating, setUpdating] = useState(false);
  const open = game.seats.filter((seat) => seat.kind === 'open').length;
  const host = game.host || 'Player';
  const fits = sameBuild(game);
  return (
    <li className="game-listing">
      <div>
        <strong>{host}’s game</strong> · {skirmishMapById(game.mapId)?.map.name ?? game.mapId} ·{' '}
        {game.seats.length - open} of {game.seats.length} seats taken · neutral raids{' '}
        {game.raids ? 'on' : 'off'}
        <div className="setup-muted">{game.seats.map(seatText).join(' · ')}</div>
      </div>
      {fits ? (
        <button
          type="button"
          className="selection-action"
          disabled={open === 0}
          aria-label={`Join ${host}’s game`}
          onClick={() => void joinGame(game.code)}
        >
          {open === 0 ? 'Full' : 'Join'}
        </button>
      ) : (
        <button
          type="button"
          className="selection-action"
          disabled={updating}
          title="That game runs another version."
          onClick={() => {
            setUpdating(true);
            void updateGame();
          }}
        >
          {updating ? 'Updating…' : 'Update the game'}
        </button>
      )}
    </li>
  );
}

/** The public games still waiting for players. */
export function GameList() {
  const { games, failed, slow } = useGames();
  return (
    <section aria-label="Open games">
      <h3 className="game-list-title">Open games</h3>
      {failed && <p className="setup-issue">The server can’t be reached. Trying again…</p>}
      {!games ? (
        !failed && (
          <p role="status">{slow ? 'Waking the server… this can take a minute.' : 'Looking…'}</p>
        )
      ) : games.length === 0 ? (
        <p className="setup-muted">Nobody has a public game open. Host one and make it public.</p>
      ) : (
        <ul className="game-list">
          {games.map((game) => (
            <Game key={game.code} game={game} />
          ))}
        </ul>
      )}
    </section>
  );
}
