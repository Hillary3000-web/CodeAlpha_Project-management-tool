import { defineConfig } from 'vitest/config';

// Tests run against a real PostgreSQL database (not mocks), one file at a time.
const DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://postgres@localhost:5433/projectsync_test';

export default defineConfig({
  test: {
    env: { NODE_ENV: 'test', DATABASE_URL, JWT_SECRET: 'test-secret-that-is-at-least-32-characters' },
    globalSetup: './tests/global-setup.js',
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
