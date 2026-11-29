import { useRef } from 'react';
import { MUSIC_CREDITS } from './musicCredits';

const Link = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

/** A button that opens the credits over whatever is on screen (Esc closes them). */
export function Credits({ className }: { className: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => dialog.current?.showModal()}>
        Credits
      </button>
      <dialog ref={dialog} className="credits" aria-labelledby="credits-title">
        <h2 id="credits-title">Credits</h2>
        <h3>Music</h3>
        <ul>
          {MUSIC_CREDITS.map((track) => (
            <li key={track.source}>
              <strong>{track.title}</strong> by {track.author}
              <span>
                <Link href={track.source}>Source</Link> ·{' '}
                <Link href={track.license.url}>{track.license.name}</Link>
                {track.changes && ` · ${track.changes}`}
              </span>
              {track.credit && <span>{track.credit}</span>}
            </li>
          ))}
        </ul>
        <form method="dialog">
          <button type="submit" className="selection-action">
            Close
          </button>
        </form>
      </dialog>
    </>
  );
}
