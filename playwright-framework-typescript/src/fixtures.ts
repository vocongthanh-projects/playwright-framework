import { test, expect } from '@playwright/test';

/**
 * Điểm nối duy nhất của toàn bộ framework Web TypeScript.
 * Mọi dự án consumer bắt buộc extend `test` từ đây (tuyệt đối không import thẳng từ `@playwright/test`)
 * — giữ vai trò tương đương `BaseWebTest`/`WebTestContext` bên Java để khi framework bổ sung cơ chế
 * dùng chung (thu evidence, kiểm tra session, validate config) thì mọi consumer tự động được hưởng.
 */
export { test, expect };
