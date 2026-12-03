/**
 * The game's files in memory. They are all downloaded before a match starts, so a running
 * match never needs the connection.
 */
export interface GameFile {
  path: string;
  bytes: number;
}

/** How many files are downloaded at once. */
const AT_ONCE = 8;

export function createFileStore(
  download: (path: string) => Promise<Blob>,
  urlFor: (blob: Blob) => string,
) {
  const urls = new Map<string, string>();
  const running = new Map<string, Promise<void>>();
  /** Two loads at the same time share their downloads. */
  const fetchOnce = (path: string) => {
    let promise = running.get(path);
    if (!promise) {
      promise = download(path)
        .then((blob) => void urls.set(path, urlFor(blob)))
        .finally(() => running.delete(path));
      running.set(path, promise);
    }
    return promise;
  };
  return {
    /** The address of a loaded file in memory; undefined for any other. */
    urlOf: (path: string) => urls.get(path),

    /**
     * Downloads what isn't here yet, telling `onProgress` the share done (0–1). Rejects
     * if any file failed; calling it again fetches only those.
     */
    async load(files: readonly GameFile[], onProgress: (share: number) => void): Promise<void> {
      const total = files.reduce((sum, file) => sum + file.bytes, 0);
      const missing = files.filter((file) => !urls.has(file.path));
      let left = missing.reduce((sum, file) => sum + file.bytes, 0);
      const report = () => onProgress(total === 0 ? 1 : 1 - left / total);
      report();
      const waiting = [...missing];
      let failure: unknown = null;
      const next = async () => {
        for (let file = waiting.shift(); file && failure === null; file = waiting.shift()) {
          try {
            await fetchOnce(file.path);
            left -= file.bytes;
            report();
          } catch (error) {
            failure ??= error;
          }
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, next));
      if (failure !== null) throw failure;
    },
  };
}
