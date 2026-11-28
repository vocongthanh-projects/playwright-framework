import { test as base, expect } from '@ots/playwright-core-ts';
import { SamplePage } from './pages/sample/home/sample-page';

/**
 * Định nghĩa các Page Object fixture riêng của dự án consumer.
 * Luôn extend `test` từ `@ots/playwright-core-ts` (không import thẳng từ `@playwright/test`)
 * để spec chỉ cần nhận Page Object qua fixture mà không phải tự `new` rải rác.
 */
type ConsumerFixtures = {
  samplePage: SamplePage;
};

export const test = base.extend<ConsumerFixtures>({
  samplePage: async ({ page }, use) => {
    await use(new SamplePage(page));
  },
});

export { expect };
