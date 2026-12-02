import {
  BaseApiClient,
  BaseComponent,
  BasePage,
  BaseUiObject,
  createApiFixture,
  expect,
  logger,
  pollUntil,
  requireEnv,
  step,
  test as base,
} from '@ots/playwright-core-ts';
import { SamplePage } from './pages/sample/home/sample-page';

/**
 * Cửa vào fixture duy nhất của dự án consumer theo chuẩn hợp nhất OTS + FLI.
 * Kế thừa sẵn `createPage` và `capturedLog` từ `@ots/playwright-core-ts`.
 */
type ConsumerFixtures = {
  samplePage: SamplePage;
};

export const test = base.extend<ConsumerFixtures>({
  samplePage: async ({ page }, use) => {
    await use(new SamplePage(page));
  },
});

export {
  BaseApiClient,
  BaseComponent,
  BasePage,
  BaseUiObject,
  createApiFixture,
  expect,
  logger,
  pollUntil,
  requireEnv,
  step,
};
