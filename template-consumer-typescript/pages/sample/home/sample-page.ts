import { BasePage, role, text, testId, dynamicLocator } from '@ots/playwright-core-ts';

/**
 * Page Object mẫu trung lập minh hoạ cách kế thừa `BasePage`, bọc `this.step('<mô tả tiếng Việt>', ...)`
 * và dùng helper định vị của framework theo thang 4 bậc FLI.
 * Khi khởi tạo dự án thật, thay thế class này bằng các màn hình theo cấu trúc `pages/<portal>/<module>/`.
 */
export class SamplePage extends BasePage {
  readonly heading = role('heading', { name: 'Sample Application' })(this.page);

  /**
   * `dynamicLocator` gộp các locator thay thế qua `Locator.or()` gốc của Playwright.
   * LƯU Ý: Vì `Locator.or()` kiểm tra đồng thời trên DOM chứ không chạy vòng lặp `try/catch`,
   * tại một thời điểm chỉ nên có DUY NHẤT một candidate khớp để tránh lỗi strict mode ambiguity.
   */
  readonly submitButton = dynamicLocator(
    'sample.submit_button',
    testId('sample-submit-btn'),
    role('button', { name: 'Submit' }),
  )(this.page);

  readonly statusMessage = text(/Success/i)(this.page);

  async openSampleDocument(dataUrl: string): Promise<void> {
    await this.step('nạp tài liệu HTML mẫu phục vụ kiểm thử khói', async () => {
      await this.goto(dataUrl);
    });
  }

  async clickSubmit(): Promise<void> {
    await this.step('bấm nút gửi biểu mẫu trên màn hình mẫu', async () => {
      await this.submitButton.click();
    });
  }
}
