import { test, expect } from '../../../fixtures';

/**
 * Mẫu kiểm thử khói (Smoke Test) của dự án consumer Web TypeScript theo chuẩn FLI.
 *
 * DỮ LIỆU — Sử dụng tài liệu HTML tĩnh nội tuyến để xác minh test runner, custom fixtures,
 * `this.step` tiếng Việt và `dynamicLocator` mà không cần kết nối môi trường mạng.
 */
test.describe('Mẫu dự án Consumer Web - Kiểm thử khói (Smoke)', () => {
  test('SMK0.1 Xác minh test runner, custom fixtures và dynamicLocator phân giải chính xác', async ({
    samplePage,
  }) => {
    const sampleHtml =
      'data:text/html,<h1>Sample Application</h1><button>Submit</button><div id="status">Operation Success</div>';

    // step 1 — "Nạp tài liệu HTML mẫu chỉ chứa 1 ứng viên role='button' để kiểm chứng dynamicLocator."
    await samplePage.openSampleDocument(sampleHtml);

    // step 2 — "Kiểm tra tiêu đề, nút gửi và thông báo trạng thái hiển thị đầy đủ."
    await expect(samplePage.heading).toBeVisible();
    await expect(samplePage.submitButton).toBeVisible();
    await expect(samplePage.statusMessage).toBeVisible();
  });
});
