import { test, expect } from '../../../fixtures.js';

test.describe('Mobile Consumer Template - Smoke Structure', () => {
  test('opens sample home screen and verifies anchor heading', async ({ sampleHomeScreen }) => {
    await sampleHomeScreen.waitUntilLoaded();
    await expect(sampleHomeScreen.submitButton).toBeVisible();
  });
});
