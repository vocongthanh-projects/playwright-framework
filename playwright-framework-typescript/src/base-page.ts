import type { Page } from '@playwright/test';

/**
 * Lớp cơ sở cho mọi Page Object của dự án consumer (tương đương `BasePage` bên Java).
 * Giữ `page` ở phạm vi instance để mỗi test có một ngữ cảnh trình duyệt cô lập hoàn toàn.
 */
export class BasePage {
  constructor(readonly page: Page) {}

  /** Điều hướng tới đường dẫn tương đối (ghép với `baseURL` trong `playwright.config.ts`) hoặc URL đầy đủ. */
  goto(path = '/') {
    return this.page.goto(path);
  }
}
