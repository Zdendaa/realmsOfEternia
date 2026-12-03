import { Component, type ReactNode } from 'react';
import { SaveError } from '../state/saveError';

/** Instead of a blank page when the game can't start or breaks: what happened, and a way out. */
export class GameBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  override state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  override render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    return (
      <main className="setup">
        <section className="hud-panel setup-panel" role="alert">
          <h1>{error instanceof SaveError ? 'Can’t load this game' : 'Something went wrong'}</h1>
          <p>{error instanceof Error ? error.message : String(error)}</p>
          {!(error instanceof SaveError) && (
            <button
              type="button"
              className="selection-action"
              // The match itself lives outside the page's elements: it goes on.
              onClick={() => this.setState({ error: null })}
            >
              Try again
            </button>
          )}{' '}
          <button
            type="button"
            className="selection-action"
            onClick={() => window.location.assign(window.location.pathname)}
          >
            Main menu
          </button>
        </section>
      </main>
    );
  }
}
