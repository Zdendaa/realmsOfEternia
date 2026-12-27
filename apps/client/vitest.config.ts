import { defineConfig } from 'vitest/config';

// Resolve workspace packages (@roe/*) to their TypeScript sources, like the dev server.
const conditions = ['@roe/source', 'module', 'node', 'development|production'];

// Tests of the client's plain logic: they run in Node, without a browser.
export default defineConfig({
  resolve: { conditions },
  define: { __BUILD_ID__: JSON.stringify('test') },
  ssr: { resolve: { conditions } },
  test: { include: ['src/**/*.test.ts', 'test/**/*.test.ts'] },
});
