import { defineConfig, devices } from '@playwright/test';

/**
 * E2E contra o build de produção (`npm run build` antes) com banco isolado.
 *   PLAYWRIGHT_HTML_OPEN=never npx playwright test
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:3100',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: 'node --experimental-strip-types scripts/e2e-server.ts',
    url: 'http://localhost:3100/api/catalog',
    timeout: 120_000,
    reuseExistingServer: false,
    stdout: 'ignore',
  },
});
