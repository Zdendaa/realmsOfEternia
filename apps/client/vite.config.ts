import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';
import { buildId } from './build/buildId.ts';
import { gameFiles } from './build/gameFiles.ts';

export default defineConfig({
  plugins: [react(), gameFiles()],
  define: { __BUILD_ID__: JSON.stringify(buildId()) },
  resolve: {
    // Resolve workspace packages (@roe/*) straight to their TypeScript sources.
    conditions: ['@roe/source', ...defaultClientConditions],
  },
  server: {
    port: 5173,
  },
  build: {
    // three.js alone is ~700 kB minified; vendor chunks are split out for caching.
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            {
              name: 'r3f',
              test: /node_modules[\\/](@react-three|three-stdlib|three-mesh-bvh)[\\/]/,
            },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
});
