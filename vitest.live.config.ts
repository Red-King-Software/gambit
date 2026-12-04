import {defineConfig} from 'vitest/config';

// Live tests load real public Shopify stores with Lighthouse. They need Chrome and a network
// connection and take about a minute per store, so they are not part of `npm test`.
export default defineConfig({
  test: {
    include: ['test/live/**/*.test.ts'],
    environment: 'node',
    testTimeout: 240_000,
    hookTimeout: 240_000,
    fileParallelism: false,
  },
});
