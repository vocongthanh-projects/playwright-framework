# Mobile Playwright + TypeScript Framework (`@ots/playwright-mobile-ts`)

Framework kiểm thử tự động Mobile Native/Hybrid (Android & iOS) chạy trên hệ sinh thái Playwright Test + Mobilewright bằng TypeScript. Package này là mảnh ghép Mobile TypeScript song hành cùng [`playwright-framework-typescript`](../playwright-framework-typescript/README.md) (Web TypeScript), [`playwright-framework-java`](../playwright-framework-java/README.md) (Web Java), và `framework-appium` (Mobile Java).

Theo đúng ranh giới chung của toàn hệ thống: **framework chỉ sở hữu cơ chế hạ tầng tái sử dụng**; các repository sản phẩm (consumer) sở hữu `BaseScreen` nghiệp vụ, selector ứng dụng, bundle/package ID, thiết bị, kịch bản kiểm thử và thông tin xác thực.

## Cấu trúc

```text
playwright-mobile-typescript/
├── src/
│   ├── index.ts           # public API barrel duy nhất của package
│   ├── platform.ts        # phân giải nền tảng android | ios và selectByPlatform
│   ├── locators.ts        # role, label, text, placeholder, testId, viewType, dynamicLocator, platformLocator
│   ├── gestures.ts        # tính toán vùng an toàn & swipe theo tỷ lệ khung (không hard-code toạ độ)
│   ├── interactions.ts    # thao tác xuyên nền tảng: tap, fill, fillSensitive, scrollTo, dialog, bàn phím
│   ├── base-screen.ts     # BaseScreen & BaseMobileComponent gắn với Playwright step report
│   ├── app-lifecycle.ts   # MobileAppController, chính sách reset (relaunch/clear-data/reinstall), DeviceStateStore
│   ├── evidence.ts        # redactViewTree (<redacted>) và sanitizeArtifactName
│   ├── config.ts          # validateMobileConfig fail-fast & defineMobileConfig preset
│   └── fixtures.ts        # điểm nối test/expect duy nhất cho mọi dự án consumer
├── test/                  # contract test của chính framework (dùng FakeMobileDriver, không cần máy thật)
├── dist/                  # kết quả build (gitignored), đóng gói publish npm
├── playwright.config.ts   # cấu hình chạy contract test nội bộ
├── tsconfig.json
├── tsconfig.build.json
└── eslint.config.mjs
```

## Tương đồng logic cốt lõi giữa các framework trong hệ thống

| Năng lực cốt lõi             | Web TS (`@ots/playwright-core-ts`)                         | Appium Java (`vn.ots.qc.mobile`)                              | Mobile TS (`@ots/playwright-mobile-ts`)                                                                                                    |
| ---------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Đối tượng màn hình**       | `BasePage` (`goto`)                                        | `BaseScreen`                                                  | `BaseScreen` (`waitUntilLoaded`) + `BaseMobileComponent`                                                                                   |
| **Chiến lược định vị**       | `role`, `label`, `text`, `testId`, `css`, `dynamicLocator` | `MobileLocator` + `LocatorSet` (Android/iOS)                  | `role`, `label`, `text`, `placeholder`, `testId`, `viewType`, `dynamicLocator`, `platformLocator`                                          |
| **Bảo mật input & evidence** | Che thông tin nhạy cảm                                     | `typeSensitive`, `PageSourceRedactor` (`<redacted>`)          | `fillSensitive` (không log/echo giá trị), `redactViewTree` (`<redacted>`)                                                                  |
| **Cử chỉ (Gestures)**        | Cuộn tự động DOM                                           | `Gestures` (tỷ lệ `0..1`, kiểm biên)                          | `swipeWithin`, `scrollIntoBounds` (tỷ lệ khung an toàn, không dùng pixel cứng)                                                             |
| **Quản lý vòng đời & phiên** | `storageState`                                             | `MobileApplication` (`activate/terminate/restart`)            | `MobileAppController`, `applyAppReset` (`relaunch`/`clear-data`/`reinstall`), `DeviceStateStore` (TTL + atomic write)                      |
| **Validate cấu hình**        | Cấu hình runner                                            | `FrameworkConfigValidator` (fail-fast, chặn đụng độ thiết bị) | `validateMobileConfig` & `defineMobileConfig` (fail-fast timeout, URL không chứa credential, chặn trùng `deviceId`, mặc định `workers: 1`) |
| **Điểm mở rộng test**        | `fixtures.ts` (`test`, `expect`)                           | `BaseMobileTest` / `MobileWorld`                              | `fixtures.ts` (`test`, `expect`, `createScreen`, `mobileApp`)                                                                              |

## Cách dùng ở dự án Consumer

Khởi tạo dự án mới từ [`template-consumer-mobile-typescript`](../template-consumer-mobile-typescript/README.md):

```typescript
import { BaseScreen, dynamicLocator, expect, role, testId, text } from '@ots/playwright-mobile-ts';

export class LoginScreen extends BaseScreen {
  readonly heading = text('Sign In')(this.screen);
  readonly username = dynamicLocator(
    'login.username',
    testId('login-username'),
    role('textfield', { name: 'Username' }),
  )(this.screen);
  readonly password = testId('login-password')(this.screen);
  readonly submit = this.platformLocator('login.submit', {
    android: testId('login-submit-android'),
    ios: role('button', { name: 'Sign In' }),
  })(this.screen);

  async waitUntilLoaded(): Promise<void> {
    await expect(this.heading).toBeVisible();
  }

  async login(user: string, secret: string): Promise<void> {
    await this.fill(this.username, user, { verify: true });
    await this.fillSensitive(this.password, secret);
    await this.tap(this.submit);
  }
}
```

Cấu hình `mobilewright.config.ts` tại gốc dự án consumer:

```typescript
import {
  defineMobileConfig,
  loadEnvFiles,
  optionalEnv,
  requireEnv,
  resolveMobilePlatform,
} from '@ots/playwright-mobile-ts';

// Thứ tự ưu tiên: CLI/CI env -> config-local -> config (không bao giờ ghi đè biến CLI)
loadEnvFiles(['config-local', 'config']);

export default defineMobileConfig({
  platform: resolveMobilePlatform(),
  bundleId: requireEnv('MOBILE_BUNDLE_ID'),
  deviceId: optionalEnv('MOBILE_DEVICE_ID'),
  installApps: optionalEnv('MOBILE_APP_PATH'),
  authWorkflow: true,
});
```

## Bảo mật Evidence & Quản lý nguồn thiết bị thật

- **Không lộ mật khẩu trong Step Report & View Tree**:
  - `fillSensitive()` can thiệp trực tiếp vào step hook của `Locator` để ghi `locator.fill("<redacted>")` thay vì giá trị thật.
  - `defineMobileConfig` tắt cứng `viewTree: 'off'` của Mobilewright để không đính kèm cây view thô khi lỗi; thay vào đó fixture `mobileApp` chỉ đính kèm `view-tree-redacted.json` đã qua `redactViewTree()` (`text`, `value`, `label` và thuộc tính `raw` nhạy cảm đều thành `<redacted>`).
  - **Lưu ý giới hạn hệ điều hành đối với ảnh chụp & video**: `screenshot-on-failure` và `video` ghi trực tiếp framebuffer của thiết bị (không phải DOM HTML). Các ô `SecureTextField` / `password` được hệ điều hành che thành dấu chấm tròn, nhưng văn bản hiển thị dạng thường trên màn hình sẽ xuất hiện đúng như mắt thấy.
- **Bảo vệ Pin & Màn hình Thiết bị Lab (`MOBILE_LOCK_ON_FINISH=true`)**:
  - Trước khi mở app, `wakeScreenBeforeRun` tự đánh thức màn hình thiết bị đang ngủ.
  - Khi bật `lockScreenOnFinish` (hoặc biến môi trường `MOBILE_LOCK_ON_FINISH=true`), màn hình chỉ bị khóa **một lần duy nhất ở `globalTeardown` sau khi toàn bộ suite kết thúc**, không bao giờ khóa xen giữa các test case.

## Chính sách Reset Ứng Dụng (`AppResetPolicy`)

- `relaunch` _(mặc định)_: Tắt và mở lại ứng dụng, giữ nguyên phiên đăng nhập để tối ưu tốc độ cho các kịch bản sau đăng nhập.
- `clear-data`: Xoá dữ liệu ứng dụng chính cùng `companionApps` (ví dụ trình duyệt giữ cookie SSO) và xoá `DeviceStateStore`. Trên thiết bị iOS thật (nơi hệ điều hành chặn xoá dữ liệu trực tiếp), framework tự động chuyển sang `reinstall` nếu đã cấu hình `appPath` (`.ipa`).
- `reinstall`: Gỡ cài đặt và cài lại mới từ `appPath`, phục vụ kịch bản onboarding hoặc cấp quyền hệ thống lần đầu.

Có thể ghi đè cục bộ trong từng file spec:

```typescript
test.use({ appReset: 'clear-data' });
```

## Lệnh phát triển & kiểm chứng

```bash
npm install
npm run typecheck     # kiểm tra kiểu dữ liệu TypeScript
npm run lint          # kiểm tra ESLint
npm run build         # biên dịch ESM + declaration vào dist/
npm test              # chạy bộ contract test độc lập phần cứng (FakeMobileDriver)
```

> **Lưu ý CI (OTS/FLI boundary):** Pipeline push mã nguồn trên GitLab chỉ chạy `npm ci`, `npm run typecheck`, `npm run lint`, và `npm run build` — không khởi chạy thiết bị hay emulator trên source runner.
