import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.TEST_PORT || 3100);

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
    // e2e + parity compare with the prototype; owner-requested additions (data-extra) are hidden there
    { name: 'e2e', testDir: 'tests/e2e' },
    { name: 'parity', testDir: 'tests/parity' },
    // the owner-requested additions themselves (bell, CG phone…)
    { name: 'extras', testDir: 'tests/extras' },
  ],
  webServer: {
    command: `pnpm exec next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/login`,
    reuseExistingServer: !!process.env.REUSE_SERVER,
    timeout: 180_000,
    env: {
      DATA_BACKEND: 'memory',
      NEXT_PUBLIC_DEMO_MODE: 'true',
      APP_FIXED_TODAY: '2026-12-01',
      APP_TZ: 'Asia/Bangkok',
      CG_CODE_PREFIX: '6911',
      ENABLE_TEST_RESET: '1',
      SESSION_SECRET: 'test-secret-test-secret',
      // .env.local may point the demo รพ.สต. card at a real Supabase account; the memory seed only has บ้านเวียง
      DEMO_HOSP_EMAIL: 'wiang@example.com',
      DEMO_CG_EMAIL: 'saijai@example.com',
    },
  },
});
