import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.TEST_PORT || 3100);
const EXTRAS_PORT = PORT + 1; // same build with the owner-requested additions on (bell, CG phone…)
const serverEnv = {
  DATA_BACKEND: 'memory',
  NEXT_PUBLIC_DEMO_MODE: 'true',
  APP_FIXED_TODAY: '2026-12-01',
  APP_TZ: 'Asia/Bangkok',
  CG_CODE_PREFIX: '6911',
  ENABLE_TEST_RESET: '1',
  SESSION_SECRET: 'test-secret-test-secret',
};

export default defineConfig({
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    timezoneId: 'Asia/Bangkok',
    locale: 'th-TH',
    viewport: { width: 1100, height: 900 },
    deviceScaleFactor: 1,
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  projects: [
    { name: 'e2e', testDir: 'tests/e2e' },
    { name: 'parity', testDir: 'tests/parity' },
    { name: 'extras', testDir: 'tests/extras', use: { baseURL: `http://127.0.0.1:${EXTRAS_PORT}` } },
  ],
  webServer: [
    {
      command: `pnpm exec next start -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}/login`,
      reuseExistingServer: !!process.env.REUSE_SERVER,
      timeout: 180_000,
      // Reference-identical mode: e2e + parity compare against the prototype (no owner-requested additions)
      env: { ...serverEnv, REFERENCE_MODE: 'true' },
    },
    {
      command: `pnpm exec next start -p ${EXTRAS_PORT}`,
      url: `http://127.0.0.1:${EXTRAS_PORT}/login`,
      reuseExistingServer: !!process.env.REUSE_SERVER,
      timeout: 180_000,
      env: { ...serverEnv, REFERENCE_MODE: 'false' },
    },
  ],
});