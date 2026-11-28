import { test as base, expect } from '@ots/playwright-mobile-ts';
import { SampleHomeScreen } from './screens/sample/home/sample-home-screen.js';

/**
 * Điểm mở rộng fixture cho dự án consumer Mobile.
 * Luôn extend `test` từ `@ots/playwright-mobile-ts` (tuyệt đối không import thẳng từ
 * `@mobilewright/test` hay `@playwright/test`) để kế thừa vòng đời thiết bị, chính sách reset
 * app và cơ chế che dữ liệu nhạy cảm `<redacted>` khi test fail.
 */
type ConsumerMobileFixtures = {
  sampleHomeScreen: SampleHomeScreen;
};

export const test = base.extend<ConsumerMobileFixtures>({
  sampleHomeScreen: async ({ createScreen }, use) => {
    await use(createScreen(SampleHomeScreen));
  },
});

export { expect };
