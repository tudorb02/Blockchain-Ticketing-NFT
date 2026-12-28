import { defineConfig } from '@playwright/test';
import { WEB_PORT } from './tests/e2e/support/config.mjs';

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: `test-results/${process.env.E2E_SLOT ?? 0}`,
  // Toate testele folosesc același lanț Anvil, deci rulează pe rând.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  timeout: 30_000,
  expect: {
    timeout: 8_000,
    // Pragul implicit de culoare (0.2) nu observă nici schimbarea culorii de accent.
    toHaveScreenshot: { animations: 'disabled', threshold: 0.05, maxDiffPixels: 50 },
  },
  snapshotPathTemplate: '{testDir}/imagini/{arg}{ext}',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    viewport: { width: 1440, height: 900 },
    locale: 'ro-RO',
    timezoneId: 'Europe/Bucharest',
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node tests/e2e/support/start-stack.mjs',
    url: `http://localhost:${WEB_PORT}`,
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
});
