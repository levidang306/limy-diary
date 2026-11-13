import { existsSync } from 'node:fs';

import { defineConfig } from 'vitest/config';

if (existsSync('.env')) process.loadEnvFile('.env');
// E2E tests run against a separate database (created by infra/postgres/init.sql).
const testDbUrl =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL?.replace(/\/limy(\?|$)/, '/limy_test$1');

if (testDbUrl) process.env.DATABASE_URL = testDbUrl;

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    fileParallelism: false,
  },
});
