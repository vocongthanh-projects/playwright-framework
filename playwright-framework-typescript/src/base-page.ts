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
}
