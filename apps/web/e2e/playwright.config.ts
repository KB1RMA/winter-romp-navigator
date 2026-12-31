import { defineConfig, devices } from '@playwright/test';

const PORT = 4175;

/** See docs/web.md > Accessibility. */
export default defineConfig({
  testDir: '.',
  testMatch: '*.e2e.ts',
  outputDir: '../.wrangler/playwright',
  fullyParallel: true,
  // Drawing the map without a graphics card is slow.
  timeout: 90_000,
  // So is a page that waits for the map, on a busy runner: longer than the usual 5 seconds.
  expect: { timeout: 30_000 },
  forbidOnly: Boolean(process.env['CI']),
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    cwd: '..',
    url: `http://localhost:${PORT}`,
    timeout: 90_000,
    // One left running may be an older build.
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
});
