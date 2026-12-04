import {defineConfig} from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['test/live/**', 'test/a11y/**', 'node_modules/**'],
    environment: 'node',
  },
});
