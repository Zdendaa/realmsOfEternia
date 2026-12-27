/**
 * Fetches the newest version of the game and reloads into it: a plain reload would still
 * show the old one while the new one downloads.
 */
export async function updateGame(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) {
      await registration.update();
      const worker = registration.installing ?? registration.waiting;
      if (worker) {
        await new Promise<void>((resolve) => {
          const done = () => {
            if (worker.state === 'activated' || worker.state === 'redundant') resolve();
          };
          worker.addEventListener('statechange', done);
          done();
          setTimeout(resolve, 60_000);
        });
      }
    }
  } catch (error) {
    console.warn('[offline] could not update', error);
  }
  window.location.reload();
}

/** Keeps the game in the browser (`build/serviceWorker.js`). Not in the dev server. */
export function installOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error: unknown) => {
    // The game works without it, only not without a connection.
    console.warn('[offline] not available', error);
  });
}
