import { defineConfig, devices } from '@playwright/test';

const PORT = 4100;
// The same build, served the way a node serves it: under /imls (see e2e/serve.mjs).
const NODE_PORT = 4101;
const CMS_PORT = 4102;
// Recording talks to a real node, which can take seconds per answer.
const RECORDING = Boolean(process.env.E2E_API_URL);
const ONLY_IN_OWN_PROJECT = ['node.spec.ts', 'cms.spec.ts', 'dspace.spec.ts', 'quality.spec.ts'];

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/results',
  fullyParallel: true,
  timeout: RECORDING ? 120_000 : 30_000,
  expect: { timeout: RECORDING ? 60_000 : 5_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', testIgnore: ONLY_IN_OWN_PROJECT, use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', testIgnore: ONLY_IN_OWN_PROJECT, use: { ...devices['Pixel 7'] } },
    { name: 'quality', testMatch: 'quality.spec.ts', use: { ...devices['Desktop Chrome'] } },
    { name: 'dspace', testMatch: 'dspace.spec.ts', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'cms',
      testMatch: 'cms.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${CMS_PORT}` },
    },
    {
      name: 'node',
      testMatch: 'node.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${NODE_PORT}` },
    },
  ],
  webServer: [
    {
      command: 'node e2e/serve.mjs',
      url: `http://localhost:${PORT}/`,
      // A running server may not pass /api/ on to the node, so recording always starts its own.
      reuseExistingServer: !process.env.CI && !RECORDING,
      env: { E2E_PORT: String(PORT), E2E_API_URL: process.env.E2E_API_URL ?? '' },
    },
    {
      command: 'node e2e/serve.mjs',
      url: `http://localhost:${NODE_PORT}/imls`,
      reuseExistingServer: !process.env.CI,
      env: { E2E_PORT: String(NODE_PORT), E2E_NODE_BASE: '/imls' },
    },
    {
      command: 'node e2e/cms/serve.mjs',
      url: `http://localhost:${CMS_PORT}/library/ome`,
      reuseExistingServer: !process.env.CI,
      env: { E2E_PORT: String(CMS_PORT), E2E_NODE_URL: `http://localhost:${PORT}/static/` },
    },
  ],
});
