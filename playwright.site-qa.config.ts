import { defineConfig } from '@playwright/test';

const viewports = [
  { width: 1366, height: 900 },
  { width: 320, height: 568 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
];

export default defineConfig({
  testDir: './tests/site-qa',
  fullyParallel: true,
  workers: 4,
  forbidOnly: true,
  reporter: [['list'], ['json', { outputFile: 'test-results/site-qa-report.json' }]],
  outputDir: 'test-results/site-qa',
  timeout: 120_000,
  expect: { timeout: 3_000 },
  use: {
    browserName: 'chromium',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: { args: ['--no-proxy-server'] },
  },
  webServer: {
    command: 'npm run build && node tests/site-qa/preview.mjs',
    env: { ASTRO_TELEMETRY_DISABLED: '1' },
    wait: { stdout: /Site QA ready on (?<SITE_QA_PORT>\d+)/ },
    timeout: 120_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
  projects: viewports.map((viewport) => ({
    name: [viewport.width, viewport.height].join('x'),
    use: { viewport, hasTouch: viewport.width < 769 },
  })),
});
