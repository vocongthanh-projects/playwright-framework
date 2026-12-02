import { expect, type Locator, type Page } from '@playwright/test';
import { currentTestInfo, step } from './step';

/**
 * Lớp nền dùng chung cho cả `BasePage` (màn hình có URL riêng) và `BaseComponent` (dialog, drawer,
 * sidebar, header mở đè không có URL riêng).
 *
 * Mọi method hành động public của lớp con bọc thân hàm trong `this.step('<mô tả tiếng Việt>', ...)`
 * để Playwright HTML Report và Trace hiển thị tường thuật rõ ràng theo tên class.
 */
export abstract class BaseUiObject {
  constructor(readonly page: Page) {}

  /** Bọc hành động trong reporter step kèm tiền tố tên class (`<ClassName>: <title>`). */
  protected step<T>(title: string, body: () => Promise<T>): Promise<T> {
    return step(`${this.constructor.name}: ${title}`, body);
  }

  /**
   * Chụp ảnh màn hình an toàn cho nhiều worker song song thông qua `testInfo.outputPath()`
   * và đính kèm trực tiếp vào report của ca kiểm thử hiện tại.
   */
  protected async capture(name: string, take: (file: string) => Promise<Buffer>): Promise<Buffer> {
    return this.step(`screenshot "${name}"`, async () => {
      const info = currentTestInfo();
      const file = info ? info.outputPath(`${name}.png`) : `test-results/screenshots/${name}.png`;
      const buffer = await take(file);
      await info?.attach(name, { path: file, contentType: 'image/png' });
      return buffer;
    });
  }

  protected async clickWhenReady(locator: Locator): Promise<void> {
    await expect(locator).toBeEnabled();
    await locator.click();
  }

  protected async fillIfPresent(locator: Locator, value?: string): Promise<void> {
    if (value === undefined) return;
    await locator.fill(value);
  }
}

/**
 * Lớp cơ sở cho Component dùng lại ở nhiều màn hình hoặc mở đè không có URL riêng (Dialog, Drawer,
 * Popover, Sidebar, Header).
 */
export abstract class BaseComponent extends BaseUiObject {}

export interface NavigationRecoveryOptions {
  /**
   * Destination element proving the target screen rendered cleanly.
   * When omitted and `readyCheck` is also omitted, `this.waitUntilLoaded()` is awaited.
   */
  readyLocator?: Locator;
  /**
   * Optional destination assertion (e.g. `() => expect(page).not.toHaveURL(/\/login/)`).
   */
  readyCheck?: () => Promise<void>;
  /**
   * Maximum automatic `page.reload()` (`F5`) recovery attempts after an initial timeout (default: 3).
   */
  maxReloads?: number;
  /**
   * Optional predicate evaluated before reloading during `transitionUntilReady`.
   * If it returns `true` (e.g. a visible validation/authentication error message appeared),
   * recovery aborts immediately without reloading so real functional errors fail fast.
   */
  abortReloadIf?: () => Promise<boolean>;
}

function formatErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Lớp cơ sở cho mọi Page Object có đường dẫn định tuyến riêng của dự án consumer.
 * Giữ `page` ở phạm vi instance để mỗi test có một ngữ cảnh trình duyệt cô lập hoàn toàn.
 */
export class BasePage extends BaseUiObject {
  /** Đường dẫn mặc định của màn hình (lớp con có thể override khi cần gọi `openPage()`). */
  protected readonly path: string = '/';

  /** Điều hướng tới đường dẫn tương đối (ghép với `baseURL` trong `playwright.config.ts`) hoặc URL đầy đủ. */
  goto(targetPath = this.path) {
    return this.step(`goto "${targetPath}"`, () => this.page.goto(targetPath));
  }

  /** Hook chờ phần tử đặc trưng của màn hình hiển thị sau khi điều hướng. */
  async waitUntilLoaded(): Promise<void> {
    // Mặc định không chặn; lớp con override để assert heading/bảng đặc trưng hiển thị.
  }

  private async verifyDestinationReady(options: NavigationRecoveryOptions): Promise<void> {
    if (options.readyLocator) {
      await expect(options.readyLocator).toBeVisible();
    }
    if (options.readyCheck) {
      await options.readyCheck();
    }
    if (!options.readyLocator && !options.readyCheck) {
      await this.waitUntilLoaded();
    }
  }

  /**
   * Mở đường dẫn trang Web và xác nhận phần tử đích hiển thị.
   * Nếu trang bị treo xoay vòng do runner nhiều worker / máy yếu / server quá tải, tự động
   * thực hiện tối đa `maxReloads` (mặc định 3) lần `page.reload()` trước khi báo lỗi hạ tầng.
   */
  async gotoUntilReady(
    targetPath = this.path,
    options: NavigationRecoveryOptions = {},
  ): Promise<void> {
    const maxReloads = options.maxReloads ?? 3;
    return this.step(`goto "${targetPath}" (auto-reload recovery up to ${maxReloads}x)`, async () => {
      let lastError: unknown;
      try {
        await this.page.goto(targetPath);
        await this.verifyDestinationReady(options);
        return;
      } catch (err) {
        lastError = err;
      }

      for (let attempt = 1; attempt <= maxReloads; attempt += 1) {
        try {
          await this.step(`recover "${targetPath}" - reload ${attempt}/${maxReloads}`, async () => {
            if (this.page.url() === 'about:blank') {
              await this.page.goto(targetPath);
            } else {
              await this.page.reload();
            }
            await this.verifyDestinationReady(options);
          });
          return;
        } catch (err) {
          lastError = err;
        }
      }

      throw new Error(
        `[NAVIGATION_TIMEOUT_AFTER_RELOADS] Page "${targetPath}" did not become ready after initial navigation + ${maxReloads} reload attempts (current URL: "${this.page.url()}"). Consider reducing concurrent CI workers or ask DevOps to inspect runner/target server resource saturation (CPU/OOM). Cause: ${formatErrorMessage(lastError)}`,
      );
    });
  }

  /**
   * Thực thi thao tác chuyển trang trên Web (VD: bấm Đăng nhập, bấm menu điều hướng) và chờ trang đích sẵn sàng.
   * Khi giao diện xoay vòng mãi không phản hồi, tự động reload phục hồi tối đa `maxReloads` (mặc định 3) lần
   * thay vì ép hardcode `{ timeout }` vào từng ca kiểm thử.
   */
  async transitionUntilReady(
    description: string,
    trigger: () => Promise<void>,
    options: NavigationRecoveryOptions = {},
  ): Promise<void> {
    const maxReloads = options.maxReloads ?? 3;
    return this.step(`${description} (auto-reload recovery up to ${maxReloads}x)`, async () => {
      const originUrl = this.page.url();
      let lastError: unknown;

      try {
        await trigger();
        await this.verifyDestinationReady(options);
        return;
      } catch (err) {
        lastError = err;
      }

      for (let attempt = 1; attempt <= maxReloads; attempt += 1) {
        if (options.abortReloadIf && (await options.abortReloadIf())) {
          throw lastError instanceof Error ? lastError : new Error(formatErrorMessage(lastError));
        }

        try {
          await this.step(`recover transition "${description}" - reload ${attempt}/${maxReloads}`, async () => {
            await this.page.reload();
            if (this.page.url() === originUrl) {
              await trigger();
            }
            await this.verifyDestinationReady(options);
          });
          return;
        } catch (err) {
          lastError = err;
        }
      }

      throw new Error(
        `[NAVIGATION_TIMEOUT_AFTER_RELOADS] Route transition "${description}" did not become ready after initial trigger + ${maxReloads} reload attempts (origin URL: "${originUrl}", current URL: "${this.page.url()}"). Consider reducing concurrent CI workers or ask DevOps to inspect runner/target server resource saturation (CPU/OOM). Cause: ${formatErrorMessage(lastError)}`,
      );
    });
  }
}
