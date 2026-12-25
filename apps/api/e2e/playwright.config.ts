import { defineConfig, devices } from '@playwright/test';

const server = (name: 'api' | 'map', port: number) => ({
  command: `node serve.ts ${name}`,
  url: `http://127.0.0.1:${port}/privacy`,
  timeout: 90_000,
  // One left running keeps what earlier tests did.
  reuseExistingServer: false,
  gracefulShutdown: { signal: 'SIGTERM' as const, timeout: 5_000 },
});

/** See docs/accounts.md > Testing. */
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.e2e.ts',
  outputDir: '../.wrangler/playwright',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [server('api', 8788), server('map', 8789)],
});
