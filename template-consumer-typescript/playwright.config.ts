import { defineConfig, devices } from '@playwright/test';
import { loadEnvFiles, optionalEnv, requireEnv } from '@ots/playwright-core-ts';

/**
 * Thứ tự ưu tiên nạp cấu hình (đồng bộ với `FrameworkConfig` bên Java):
 *   1. Biến môi trường CLI / CI (cao nhất — không bao giờ bị file ghi đè)
 *   2. `config-local` (override riêng trên máy dev, đã gitignore)
 *   3. `config` (giá trị mặc định an toàn được commit)
 */
loadEnvFiles(['config-local', 'config']);

const navigationEnabled = process.env.NAVIGATION_ENABLED !== 'false';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: navigationEnabled ? requireEnv('BASE_URL') : optionalEnv('BASE_URL'),
    headless: process.env.HEADLESS !== 'false',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    ...(process.env.CI
      ? [
          {
            name: 'firefox',
            use: { ...devices['Desktop Firefox'] },
          },
        ]
      : []),
  ],
});
