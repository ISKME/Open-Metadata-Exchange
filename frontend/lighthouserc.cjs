const RECORDINGS = [
  'home-shows-the-newest-resources-and-the-channels',
  'search-shows-the-results-for-the-query-of-the-url',
  'explore-lists-every-channel-of-the-node-with-subscribe-on-all-but-its-own',
].map((name) => `e2e/har/desktop/${name}.har`);

module.exports = {
  ci: {
    collect: {
      startServerCommand: `E2E_RECORDING=${RECORDINGS.join(',')} node e2e/serve.mjs`,
      startServerReadyPattern: 'e2e server on',
      url: ['/', '/search?q=biology', '/explore'].map((path) => `http://localhost:4100${path}`),
      numberOfRuns: 5,
    },
    assert: {
      assertions: {
        'largest-contentful-paint': ['error', { maxNumericValue: 2500, aggregationMethod: 'median-run' }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1, aggregationMethod: 'median-run' }],
        'total-blocking-time': ['error', { maxNumericValue: 200, aggregationMethod: 'median-run' }],
      },
    },
    upload: { target: 'filesystem', outputDir: 'lighthouse' },
  },
};
