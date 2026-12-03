import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __APP_VERSION__: '"test"', __BUILD_DATE__: '"test"' },
  test: {
    include: ['src/**/*.test.ts', 'worker/src/**/*.test.ts'],
    environment: 'node',
  },
});
