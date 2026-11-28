import { defineConfig } from '@playwright/test';

/**
 * Contract test runner configuration for the mobile framework package itself.
 * Contract tests run against an in-memory FakeMobileDriver (zero physical devices,
 * emulators, or product apps required).
 */
export default defineConfig({
  testDir: './test',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/junit.xml' }]]
    : [['list']],
});
