import fs from 'node:fs';
import path from 'node:path';
import { test as mwTest } from '@mobilewright/test';
import { expect, type Locator, type Screen } from 'mobilewright';
import { sanitizeArtifactName } from './evidence.js';
import { swipeWithin, type SwipeDirection, type SwipeGestureOptions } from './gestures.js';
import {
  confirmKeyboard,
  dismissKeyboard,
  fillElement,
  fillSensitiveElement,
  navigateBack,
  performWithDialog,
  readElementText,
  scrollIntoBounds,
  tapElement,
  type DialogHandlingOptions,
  type FillOptions,
  type ScrollIntoBoundsOptions,
  type TapOptions,
} from './interactions.js';
import {
  platformLocator,
  type MobileLocatorStrategy,
  type PlatformLocatorCandidates,
} from './locators.js';
import { resolveMobilePlatform, selectByPlatform, type MobilePlatform } from './platform.js';

function activeTestInfo() {
  try {
    return mwTest.info();
  } catch {
    return undefined;
  }
}

export async function step<T>(title: string, body: () => Promise<T>): Promise<T> {
  if (!activeTestInfo()) {
    return body();
  }
  return mwTest.step(title, body);
}

/**
 * Lớp nền dùng chung cho cả `BaseScreen` và `BaseMobileComponent`.
 * Sử dụng `test` từ `@mobilewright/test` làm nguồn duy nhất cho `testInfo` và `test.step`,
 * tránh lỗi lệch instance khi consumer cài nhiều bản `@playwright/test`.
 * Chỉ ghi tên hành động vào report — tuyệt đối không ghi giá trị input hay mật khẩu.
 */
export abstract class MobileUiScope {
  private readonly explicitPlatform?: MobilePlatform;
  private readonly androidSerial?: string;

  constructor(
    readonly screen: Screen,
    opts?: { platform?: MobilePlatform; deviceId?: string },
  ) {
    this.explicitPlatform = opts?.platform;
    this.androidSerial = opts?.deviceId;
  }

  get platform(): MobilePlatform {
    const info = activeTestInfo() as { project?: { use?: { platform?: unknown } } } | undefined;
    return this.explicitPlatform ?? resolveMobilePlatform(info?.project?.use?.platform);
  }

  protected step<T>(description: string, action: () => Promise<T>): Promise<T> {
    return step(`${this.constructor.name}: ${description}`, action);
  }

  protected byPlatform<T>(choices: Partial<Record<MobilePlatform, T>>): T {
    return selectByPlatform(this.platform, choices);
  }

  protected platformLocator(
    name: string,
    candidates: PlatformLocatorCandidates,
  ): MobileLocatorStrategy {
    return platformLocator(name, candidates, this.platform);
  }

  protected tap(target: Locator, opts?: TapOptions): Promise<void> {
    return this.step('tap element', () =>
      tapElement(this.screen, this.platform, target, {
        androidSerial: this.androidSerial,
        ...opts,
      }),
    );
  }

  protected fill(target: Locator, value: string, opts?: FillOptions): Promise<void> {
    return this.step('fill input', () =>
      fillElement(this.screen, this.platform, target, value, {
        androidSerial: this.androidSerial,
        ...opts,
      }),
    );
  }

  protected fillSensitive(
    target: Locator,
    secret: string,
    opts?: Omit<FillOptions, 'verify'>,
  ): Promise<void> {
    return this.step('fill sensitive input', () =>
      fillSensitiveElement(this.screen, this.platform, target, secret, {
        androidSerial: this.androidSerial,
        ...opts,
      }),
    );
  }

  protected readText(target: Locator): Promise<string> {
    return readElementText(this.screen, target);
  }

  protected scrollTo(target: Locator, opts: ScrollIntoBoundsOptions): Promise<{ swipes: number }> {
    return this.step('scroll to element', () =>
      scrollIntoBounds(this.screen, this.platform, target, opts),
    );
  }

  protected swipe(direction: SwipeDirection, opts?: SwipeGestureOptions): Promise<void> {
    return this.step(`swipe ${direction}`, () => swipeWithin(this.screen, direction, opts));
  }

  protected hideKeyboard(dismissArea?: Locator): Promise<void> {
    return this.step('dismiss keyboard', () =>
      dismissKeyboard(this.screen, this.platform, dismissArea, {
        androidSerial: this.androidSerial,
      }),
    );
  }

  protected submitKeyboard(): Promise<void> {
    return this.step('submit keyboard', () => confirmKeyboard(this.screen, this.platform));
  }

  protected goBack(backButton?: Locator): Promise<void> {
    return this.step('navigate back', () => navigateBack(this.screen, this.platform, backButton));
  }

  protected handleDialog(
    decision: 'accept' | 'dismiss',
    trigger: () => Promise<unknown>,
    opts?: DialogHandlingOptions,
  ): Promise<boolean> {
    return this.step(`handle dialog (${decision})`, () =>
      performWithDialog(this.screen, this.platform, decision, trigger, opts),
    );
  }

  protected async attachScreenshot(name: string, producer: () => Promise<Buffer>): Promise<Buffer> {
    const safeName = sanitizeArtifactName(name);
    return this.step(`capture screenshot "${safeName}"`, async () => {
      const info = activeTestInfo();
      const targetPath = info
        ? info.outputPath(`${safeName}.png`)
        : path.join('test-results', 'screenshots', `${safeName}.png`);
      const buffer = await producer();
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, buffer);
      await info?.attach(safeName, { path: targetPath, contentType: 'image/png' });
      return buffer;
    });
  }
}

/**
 * Lớp cơ sở cho mọi Screen Object mobile (tương đương `BasePage` bên `@ots/playwright-core-ts`
 * và `BaseScreen` bên `framework-appium`).
 * Khác với web, màn hình native không có URL nên lớp con bắt buộc tự cài `waitUntilLoaded()`
 * để xác nhận phần tử neo đặc trưng của màn hình đã sẵn sàng.
 */
export abstract class BaseScreen extends MobileUiScope {
  abstract waitUntilLoaded(): Promise<void>;

  screenshot(name: string): Promise<Buffer> {
    return this.attachScreenshot(name, () => this.screen.screenshot());
  }
}

/**
 * Thành phần UI mobile có thể tái sử dụng, neo vào một locator gốc `root` (ví dụ bottom sheet,
 * hộp thoại, thanh điều hướng, thẻ danh sách), tương ứng `BaseComponent` bên Java.
 */
export abstract class BaseMobileComponent extends MobileUiScope {
  constructor(
    screen: Screen,
    protected readonly root: Locator,
    opts?: { platform?: MobilePlatform; deviceId?: string },
  ) {
    super(screen, opts);
  }

  isVisible(opts?: { timeout?: number }): Promise<boolean> {
    return this.root.isVisible(opts);
  }

  async waitForVisible(timeout?: number): Promise<void> {
    await this.step('wait until visible', () => this.root.waitFor({ state: 'visible', timeout }));
  }

  async waitForHidden(timeout?: number): Promise<void> {
    await this.step('wait until hidden', () => this.root.waitFor({ state: 'hidden', timeout }));
  }

  async expectVisible(): Promise<void> {
    await expect(this.root).toBeVisible();
  }

  async expectHidden(): Promise<void> {
    await expect(this.root).toBeHidden();
  }

  screenshot(name: string): Promise<Buffer> {
    return this.attachScreenshot(name, () => this.root.screenshot());
  }
}
