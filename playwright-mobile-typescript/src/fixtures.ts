import path from 'node:path';
import { test as base, expect } from '@mobilewright/test';
import type { Screen } from 'mobilewright';
import {
  MobileAppController,
  wakeDeviceScreenSafely,
  type AppResetPolicy,
} from './app-lifecycle.js';
import type { BaseScreen } from './base-screen.js';
import { redactViewTree } from './evidence.js';
import { resolveMobilePlatform, type MobilePlatform } from './platform.js';

export type MobileScreenConstructor<T extends BaseScreen> = new (
  screen: Screen,
  opts?: { platform?: MobilePlatform; deviceId?: string },
) => T;

export interface MobileFrameworkOptions {
  /** Chính sách reset app trước khi test chạy (`'relaunch'` mặc định, `'clear-data'`, hoặc `'reinstall'`). */
  appReset: AppResetPolicy;
  /** Đường dẫn file cài (`.apk` / `.ipa`) dùng khi `appReset` là `'reinstall'` hoặc `'clear-data'` trên iOS thật. */
  appPath: string;
  /** Danh sách app đồng hành cần xoá dữ liệu cùng app chính (ví dụ trình duyệt giữ cookie SSO). */
  companionApps: string[];
  /** Thư mục lưu sổ trạng thái từng thiết bị nằm ngoài `test-results/` để không bị xoá sau mỗi lần chạy. */
  stateDir: string;
  /** Đính kèm file `view-tree-redacted.json` đã che dữ liệu nhạy cảm khi test fail (và tắt raw viewTree). Mặc định `true`. */
  redactEvidence: boolean;
  /** Tự đánh thức và mở khoá màn hình thiết bị vật lý trước khi mở app. Mặc định `true`. */
  wakeScreenBeforeRun: boolean;
}

export interface MobileFrameworkFixtures {
  /** Nền tảng đang chạy được phân giải cho test hiện tại (`'android'` hoặc `'ios'`). */
  mobilePlatform: MobilePlatform;
  /** Bộ điều khiển vòng đời app (`launch`, `terminate`, `restart`, `isInstalled`, `reset`, `stateStore`). */
  mobileApp: MobileAppController | undefined;
  /** Khởi tạo Screen Object kế thừa `BaseScreen`, tự gắn sẵn `screen`, `mobilePlatform` và `device.id`. */
  createScreen: <T extends BaseScreen>(ScreenClass: MobileScreenConstructor<T>) => T;
}

/**
 * Điểm mở rộng duy nhất cho mọi dự án consumer Mobile Playwright TypeScript (tương đương
 * `fixtures.ts` trong `@ots/playwright-core-ts`). Consumer bắt buộc extend `test` từ đây,
 * tuyệt đối không import thẳng từ `@mobilewright/test` hay `@playwright/test`.
 */
export const test = base.extend<MobileFrameworkOptions & MobileFrameworkFixtures>({
  // Playwright Test bắt buộc dùng destructuring `{}` ở tham số đầu tiên của fixture không phụ thuộc.
  // eslint-disable-next-line no-empty-pattern
  autoAppLaunch: async ({}, use) => {
    await use(false);
  },
  appReset: ['relaunch', { option: true }],
  appPath: ['', { option: true }],
  companionApps: [[], { option: true }],
  stateDir: [path.join(process.cwd(), '.mobile-state'), { option: true }],
  redactEvidence: [true, { option: true }],
  wakeScreenBeforeRun: [true, { option: true }],

  // Tắt `view-tree-on-failure` gốc chưa che của Mobilewright mỗi khi `redactEvidence` đang bật.
  viewTree: async ({ redactEvidence }, use) => {
    await use(redactEvidence ? 'off' : 'on-failure');
  },

  mobilePlatform: async ({ platform }, use) => {
    await use(resolveMobilePlatform(platform));
  },

  mobileApp: [
    async (
      {
        device,
        bundleId,
        appReset,
        appPath,
        companionApps,
        stateDir,
        redactEvidence,
        wakeScreenBeforeRun,
        mobilePlatform,
      },
      use,
      testInfo,
    ) => {
      if (wakeScreenBeforeRun) {
        await wakeDeviceScreenSafely(device, mobilePlatform);
      }

      let controller: MobileAppController | undefined;
      if (bundleId?.trim()) {
        controller = new MobileAppController(device, bundleId.trim(), {
          appPath: appPath || undefined,
          companionApps,
          stateDir,
        });
        await controller.reset(appReset);
      }

      await use(controller);

      if (redactEvidence && testInfo.status !== testInfo.expectedStatus) {
        const rawTree = await device.screen.viewTree().catch(() => undefined);
        if (rawTree) {
          const safeTree = redactViewTree(rawTree);
          await testInfo.attach('view-tree-redacted.json', {
            body: Buffer.from(JSON.stringify(safeTree, null, 2), 'utf8'),
            contentType: 'application/json',
          });
        }
      }
    },
    { auto: true },
  ],

  createScreen: async ({ screen, device, mobilePlatform }, use) => {
    await use(<T extends BaseScreen>(ScreenClass: MobileScreenConstructor<T>) => {
      return new ScreenClass(screen, { platform: mobilePlatform, deviceId: device.id });
    });
  },
});

export { expect };
