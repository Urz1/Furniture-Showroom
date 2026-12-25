import { defineConfig, devices } from '@playwright/test';

/**
 * The wood lab is dev-only (404 in production), so its screenshots run against `next dev`.
 * Next allows one dev server per project: set LAB_BASE_URL to reuse one that is already running.
 */
const PORT = 3200;
const external = process.env.LAB_BASE_URL;

export default defineConfig({
  testDir: './e2e/lab',
  outputDir: './test-results/lab',
  reporter: [['list']],
  timeout: 180_000,
  use: { baseURL: external ?? `http://localhost:${PORT}` },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // 720p keeps SwiftShader frames short enough for the lab's 340k-splat high tier.
        viewport: { width: 1280, height: 720 },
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
        command: `npx next dev -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
