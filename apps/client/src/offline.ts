/** Keeps the game in the browser (`build/serviceWorker.js`). Not in the dev server. */
export function installOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error: unknown) => {
    // The game works without it, only not without a connection.
    console.warn('[offline] not available', error);
  });
}
