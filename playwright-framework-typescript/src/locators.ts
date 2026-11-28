import type { Locator, Page } from '@playwright/test';

export type LocatorStrategy = (page: Page) => Locator;

/**
 * Thứ tự ưu tiên chọn locator (theo chuẩn Playwright & đồng bộ với bên Java):
 * Ưu tiên `role`, `label`, `text` vì chúng bám vào accessibility tree nên bền vững khi đổi
 * markup/CSS; chỉ lùi về `testId` rồi mới đến `css` khi phần tử không có ngữ nghĩa accessibility.
 */
export const role =
  (...args: Parameters<Page['getByRole']>): LocatorStrategy =>
  (page) =>
    page.getByRole(...args);

export const label =
  (text: string | RegExp): LocatorStrategy =>
  (page) =>
    page.getByLabel(text);

export const text =
  (content: string | RegExp): LocatorStrategy =>
  (page) =>
    page.getByText(content);

export const testId =
  (id: string): LocatorStrategy =>
  (page) =>
    page.getByTestId(id);

export const css =
  (selector: string): LocatorStrategy =>
  (page) =>
    page.locator(selector);

/**
 * Gộp hai locator đại diện cho hai biến thể UI thật sự khác nhau tại cùng một vị trí
 * (ví dụ A/B testing hoặc feature flag) — không dùng để đoán mò cùng một phần tử.
 * Tại một thời điểm chỉ một biến thể được phép xuất hiện trong DOM; nếu cả hai cùng khớp,
 * strict mode của Playwright sẽ báo lỗi mơ hồ đúng như kỳ vọng.
 */
export function eitherVariant(a: Locator, b: Locator): Locator {
  return a.or(b);
}

/**
 * Gộp các chiến lược định vị thay thế cho cùng một control logic (ví dụ trong lúc chuyển đổi
 * markup) bằng `Locator.or()` gốc của Playwright (tự động chờ, không tự viết vòng lặp poll).
 * Lưu ý: đây là phép hợp chứ không phải fallback tuần tự; tại thời điểm thao tác chỉ nên có đúng
 * một candidate khớp. Tham số `name` gắn qua `Locator.describe()` để report hiện tên logic thay vì selector thô.
 */
export function dynamicLocator(name: string, ...strategies: LocatorStrategy[]): LocatorStrategy {
  if (strategies.length === 0) {
    throw new Error(`dynamicLocator("${name}") needs at least one strategy`);
  }
  return (page) =>
    strategies
      .map((strategy) => strategy(page))
      .reduce((combined, candidate) => combined.or(candidate))
      .describe(name);
}
