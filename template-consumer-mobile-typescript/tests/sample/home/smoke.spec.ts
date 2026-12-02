import { test, expect } from '../../../fixtures.js';

/**
 * Mẫu kiểm thử khói (Smoke Test) của dự án consumer Mobile TypeScript theo chuẩn FLI.
 *
 * DỮ LIỆU — Kiểm tra cấu trúc khởi tạo màn hình chính và định vị nút gửi đa nền tảng (Android / iOS).
 */
test.describe('Mẫu dự án Consumer Mobile - Kiểm thử khói (Smoke)', () => {
  test('MOB0.1 Mở màn hình chính ứng dụng mẫu và kiểm tra tiêu đề cùng nút gửi hiển thị', async ({
    sampleHomeScreen,
  }) => {
    // step 1 — "Chờ màn hình chính của ứng dụng Mobile hiển thị tiêu đề neo."
    await sampleHomeScreen.waitUntilLoaded();

    // step 2 — "Xác nhận nút gửi đa nền tảng hiển thị trên màn hình."
    await expect(sampleHomeScreen.submitButton).toBeVisible();
  });
});
