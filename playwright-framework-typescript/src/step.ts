/**
 * Reporter steps chuẩn FLI/qc-kit: biến HTML report và trace từ danh sách thao tác phẳng
 * thành tường thuật tiếng Việt dễ đọc ("LoginPage: đăng nhập tài khoản ...").
 * Tự động hạ cấp an toàn khi chạy ngoài ngữ cảnh test (setup script hoặc CLI độc lập).
 */
import { test, type TestInfo } from '@playwright/test';

/** Trả về TestInfo của ca kiểm thử đang chạy, hoặc undefined nếu gọi ngoài test runner. */
export function currentTestInfo(): TestInfo | undefined {
  try {
    return test.info();
  } catch {
    return undefined;
  }
}

/** Bọc `body` trong `test.step(title, body)` khi có test đang chạy; ngược lại thực thi trực tiếp. */
export async function step<T>(title: string, body: () => Promise<T>): Promise<T> {
  return currentTestInfo() ? test.step(title, body) : body();
}
