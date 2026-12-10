import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Rolldown } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const SRC = fileURLToPath(new URL('./src', import.meta.url));

// The FastAPI server (`docker compose up fastapi-server` publishes it on 5001).
const API_URL = process.env.REACT_APP_API_URL ?? 'http://localhost:5001';

const APP_CODE = /[\\/]src[\\/]/;
const ENTRY_CODE = /[\\/]src[\\/](main\.tsx|embed\.ts|startOmeInContainers\.ts)$/;

// The code every page needs goes in a few files, because each extra file delays the first page.
// They are split by how often they change, so a browser keeps the third-party part cached across
// releases and between the node and a CMS page. Code that only a lazy page uses stays with that
// page. The entries and the preload helper stay out of the app chunk: main.tsx starts the app as
// soon as it runs, and a CMS page without OME on it must load only ome.js and that helper.
const chunkGroups: Rolldown.CodeSplittingGroup[] = [
  { name: 'preload-helper', test: /vite[\\/]preload-helper/, priority: 4 },
  { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, tags: ['$initial'], priority: 3 },
  { name: 'vendor', test: /node_modules[\\/]/, tags: ['$initial'], priority: 2 },
  { name: 'app', test: (id) => APP_CODE.test(id) && !ENTRY_CODE.test(id), tags: ['$initial'], priority: 1 },
];

const OME_VERSION: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

export default defineConfig(({ command }) => ({
  // The production build is served under /static/, Dockerfile-fe rewrites it to /imls/.
  base: command === 'build' ? '/static/' : '/',
  plugins: [react()],
  resolve: {
    alias: [{ find: /^@\//, replacement: `${SRC}/` }],
  },
  define: {
    __OME_VERSION__: JSON.stringify(OME_VERSION),
  },
  server: {
    port: 4000,
    proxy: { '/api': { target: API_URL, changeOrigin: true } },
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
        codeSplitting: { groups: chunkGroups },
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
