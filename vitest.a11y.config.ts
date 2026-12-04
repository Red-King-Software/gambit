import {defineConfig} from 'vitest/config';

// The accessibility check opens the HTML report in headless Chrome, so it is not part of
// `npm test`. CI runs it on every pull request.
export default defineConfig({
  test: {
    include: ['test/a11y/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
