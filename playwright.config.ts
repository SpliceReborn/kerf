import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 4382);
const evidence = process.env.E2E_EVIDENCE === '1';

// Specs run against the production build served by `vite preview`. Set E2E_BASE_URL to point
// them at a dev server instead (faster while iterating on the look).
export default defineConfig({
  testDir: './e2e',
  // The look and listen runs only save files, the speed checks are set for one laptop, and the
  // play-through takes minutes: all four run when asked for, by path (or E2E_LOOK=1 for the
  // look runs).
  testIgnore: [
    ...(process.env.E2E_LOOK || process.argv.some((arg) => arg.includes('e2e/look')) ? [] : ['**/look/**']),
    ...(process.argv.some((arg) => arg.includes('e2e/listen')) ? [] : ['**/listen/**']),
    ...(process.argv.some((arg) => arg.includes('e2e/performance')) ? [] : ['**/performance/**']),
    ...(process.argv.some((arg) => arg.includes('e2e/play')) ? [] : ['**/play/**']),
  ],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: Number(process.env.E2E_WORKERS ?? 2),
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'e2e-results/results.json' }]],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}/`,
        reuseExistingServer: false,
        timeout: 180_000,
      },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`,
    channel: 'chrome',
    // WebGL needs the real GPU; without it Chrome falls back to a slow software renderer.
    launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'], slowMo: Number(process.env.E2E_SLOWMO ?? 0) },
    locale: 'en-GB',
    trace: evidence ? 'on' : 'retain-on-failure',
    screenshot: evidence ? 'on' : 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
});
