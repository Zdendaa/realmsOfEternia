import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** The module the game reads its file list from. */
const MODULE = 'virtual:game-files';
const RESOLVED = `\0${MODULE}`;
const MEDIA = /\.(glb|ogg|wav|m4a|png)$/;

const filesIn = (folder: string) =>
  readdirSync(folder, { recursive: true })
    .map(String)
    .filter((file) => statSync(join(folder, file)).isFile())
    .map((file) => file.replaceAll('\\', '/'))
    .sort();

const hash = (content: string | Uint8Array) =>
  createHash('sha256').update(content).digest('hex').slice(0, 16);

/**
 * Playing without a connection:
 * - `virtual:game-files` lists every model, sound and icon with its size, for the loading screen;
 * - a production build gets `sw.js`, the service worker with the list of everything built.
 */
export function gameFiles(): Plugin {
  let publicDir = '';
  return {
    name: 'game-files',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    resolveId: (id) => (id === MODULE ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return;
      const files = filesIn(publicDir).filter(
        // The home-screen icons are for the phone, not for the match.
        (file) => MEDIA.test(file) && !file.startsWith('app-icons/'),
      );
      const sizes = files.map((file) => [file, statSync(join(publicDir, file)).size]);
      return `export default ${JSON.stringify(sizes)}`;
    },
    generateBundle: {
      // After the page itself has been written.
      order: 'post',
      handler(_options, bundle) {
        const files: Record<string, string> = {};
        for (const file of filesIn(publicDir)) {
          if (!file.split('/').at(-1)?.startsWith('.')) {
            files[file] = hash(readFileSync(join(publicDir, file)));
          }
        }
        for (const [name, output] of Object.entries(bundle)) {
          files[name] = hash(output.type === 'chunk' ? output.code : output.source);
        }
        const worker = readFileSync(join(import.meta.dirname, 'serviceWorker.js'), 'utf8');
        const source = `self.GAME_FILES = ${JSON.stringify(files)};\n${worker}`;
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
}
