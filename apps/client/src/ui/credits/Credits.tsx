import { useRef } from 'react';
import { CREDIT_SECTIONS } from './creditList';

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
        {CREDIT_SECTIONS.map((section) => (
          <section key={section.title}>
            <h3>{section.title}</h3>
            <ul>
              {section.works.map((work) => (
                <li key={work.source}>
                  <strong>{work.title}</strong> by {work.author}
                  <span>
                    <Link href={work.source}>Source</Link> ·{' '}
                    <Link href={work.license.url}>{work.license.name}</Link>
                    {work.changes && ` · Edited: ${work.changes}`}
                  </span>
                  {work.credit && <span>{work.credit}</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
        <form method="dialog">
          <button type="submit" className="selection-action">
            Close
          </button>
        </form>
      </dialog>
    </>
  );
}
