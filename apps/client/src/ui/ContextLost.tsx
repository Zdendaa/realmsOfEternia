import { useContextLost } from '../state/contextLost';

/** Phones take the graphics away when short of memory: say so, and offer a fresh start. */
export function ContextLost() {
  const lost = useContextLost((s) => s.lost);
  if (!lost) return null;
  return (
    <section className="hud-panel game-menu" role="alertdialog" aria-label="Graphics lost">
      <h2>The picture was lost</h2>
      <p>
        The device took the graphics away, usually for lack of memory. Reloading starts them again.
      </p>
      <button type="button" className="selection-action" onClick={() => window.location.reload()}>
        Reload
      </button>
    </section>
  );
}
