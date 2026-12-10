import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ProxyOptions } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';

const SRC = fileURLToPath(new URL('./src', import.meta.url));

// The FastAPI server (`docker compose up fastapi-server` publishes it on 5001).
const API_URL = process.env.REACT_APP_API_URL ?? 'http://localhost:5001';

// Optional: send only the save route somewhere else, for example to the json-server mock
// (`npm run start:dev:server`, see config/mock/saveToLibrary.js) while the rest of the API
// still comes from FastAPI. First match wins, so the save rule comes before `/api`.
const SAVE_API_URL = process.env.REACT_APP_SAVE_API_URL;

function apiProxy(): Record<string, ProxyOptions> {
  const proxy: Record<string, ProxyOptions> = {};
  if (SAVE_API_URL) proxy['^/api/channel/[^/]+/save'] = { target: SAVE_API_URL, changeOrigin: true };
  proxy['/api'] = { target: API_URL, changeOrigin: true };
  return proxy;
}

const OME_VERSION: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

export default defineConfig(({ command }) => ({
  // The production build is served under /static/, Dockerfile-fe rewrites it to /imls/.
  base: command === 'build' ? '/static/' : '/',
  plugins: [
    react(),
    svgr({ include: '**/*.svg', svgrOptions: { exportType: 'default' } }),
  ],
  resolve: {
    alias: [{ find: /^@\//, replacement: `${SRC}/` }],
  },
  define: {
    __IS_DEV__: JSON.stringify(command === 'serve'),
    __OME_VERSION__: JSON.stringify(OME_VERSION),
  },
  server: {
    port: 4000,
    proxy: apiProxy(),
  },
  build: {
    outDir: 'build',
    emptyOutDir: true,
    sourcemap: 'hidden',
    rolldownOptions: {
      input: { index: 'index.html', ome: 'src/embed.ts' },
      output: {
        // A CMS page loads ome.js by a fixed name, the other files keep a hash
        entryFileNames: (chunk) => (chunk.name === 'ome' ? 'ome.js' : 'assets/[name]-[hash].js'),
        // Third-party code that every page needs gets its own file, which stays cached across
        // releases of the app and between the node and a CMS page. Code only a lazy page uses,
        // such as the menu of a select field, stays with that page.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, tags: ['$initial'], priority: 1 },
            { name: 'vendor', test: /node_modules[\\/]/, tags: ['$initial'] },
          ],
        },
      },
    },
  },
  experimental: {
    // Files that JavaScript loads (the chunks of the pages) are found next to
    // the script itself, so the build works under /static/, under /imls/ on a node and from a
    // script tag on a CMS page. Only index.html keeps the /static/ that Dockerfile-fe rewrites. A
    // url() in CSS would also keep /static/, which Dockerfile-fe does not rewrite, so its file would not load.
    renderBuiltUrl: (_filename, { hostType }) => (hostType === 'js' ? { relative: true } : undefined),
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    setupFiles: ['src/shared/testing/setup.ts'],
  },
}));
