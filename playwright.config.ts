import { defineConfig, devices } from '@playwright/test';

/** Port for the production server Playwright starts (kept off 3000 so it never clashes with dev). */
const PORT = 3100;
/** Set E2E_BASE_URL to run against a server that is already up (e.g. the dev server). */
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: './e2e',
  // The dev-only lab (/lab/wood 404s in production) has its own config: playwright.lab.config.ts.
  testIgnore: ['lab/**'],
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: external ?? `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        // Software WebGL so the canvas renders on machines and CI runners without a GPU.
        launchOptions: {
          args: [
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
          ],
        },
      },
    },
  ],
  webServer: external
    ? undefined
    : {
        command: `npm run build && npx next start -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !process.env.CI,
        timeout: 300_000,
      },
});
