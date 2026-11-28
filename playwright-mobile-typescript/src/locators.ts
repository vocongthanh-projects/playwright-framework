import type { Locator, Role, Screen } from 'mobilewright';
import { selectByPlatform, type MobilePlatform } from './platform.js';

/**
 * Cả `Screen` và `Locator` của Mobilewright đều dùng chung bộ hàm truy vấn (`getByRole`,
 * `getByTestId`...), cho phép một chiến lược định vị gắn vào toàn màn hình hoặc thu hẹp trong
 * `root` của một `BaseMobileComponent`.
 */
export type MobileLocatorTarget = Pick<
  Screen,
  'getByRole' | 'getByLabel' | 'getByText' | 'getByPlaceholder' | 'getByTestId' | 'getByType'
>;

export type MobileLocatorStrategy = (target: MobileLocatorTarget) => Locator;

function requireLogicalName(name: string): string {
  const trimmed = name?.trim();
  if (!trimmed) {
    throw new Error('Logical locator name is required');
  }
  return trimmed;
}

/**
 * Gắn tên logic dễ đọc vào `Locator` của Mobilewright thông qua hook `_stepFn`.
 * Khi report hoặc `LocatorError` báo lỗi timeout, tên logic (vd: `[login.email]`) sẽ hiện ngay
 * ở đầu thông báo giúp định vị nhanh control bị lỗi mà không phải đọc chuỗi selector thô.
 */
export function describeLocator(locator: Locator, logicalName: string): Locator {
  const tag = `[${requireLogicalName(logicalName)}]`;
  const previousStepFn = locator._stepFn;
  locator._stepFn = async (title, fn, location) => {
    const labeledTitle = title.startsWith(tag) ? title : `${tag} ${title}`;
    const wrappedBody = async () => {
      try {
        return await fn();
      } catch (error) {
        if (error instanceof Error && !error.message.includes(tag)) {
          error.message = `${tag} ${error.message}`;
        }
        throw error;
      }
    };
    return previousStepFn ? previousStepFn(labeledTitle, wrappedBody, location) : wrappedBody();
  };
  return locator;
}

/**
 * Thứ tự ưu tiên chọn locator (đồng nhất với `@ots/playwright-core-ts` và `framework-appium`):
 * Ưu tiên `testId` (`testID` của React Native / `resource-id` Android / `accessibilityIdentifier` iOS),
 * sau đó tới `role`, `label`, `placeholder`, `text`; chỉ dùng `viewType` khi không còn thuộc tính định danh nào.
 */
export const role =
  (roleName: Role, opts?: { name?: string | RegExp }): MobileLocatorStrategy =>
  (target) =>
    target.getByRole(roleName, opts);

export const label =
  (value: string, opts?: { exact?: boolean }): MobileLocatorStrategy =>
  (target) =>
    target.getByLabel(value, opts);

export const text =
  (content: string | RegExp, opts?: { exact?: boolean }): MobileLocatorStrategy =>
  (target) =>
    target.getByText(content, opts);

export const placeholder =
  (value: string, opts?: { exact?: boolean }): MobileLocatorStrategy =>
  (target) =>
    target.getByPlaceholder(value, opts);

export const testId =
  (id: string): MobileLocatorStrategy =>
  (target) =>
    target.getByTestId(id);

export const viewType =
  (nativeType: string): MobileLocatorStrategy =>
  (target) =>
    target.getByType(nativeType);

/**
 * Gộp hai locator đại diện cho hai biến thể UI thật sự khác nhau tại cùng một vị trí (ví dụ A/B
 * test hoặc feature flag) — tại một thời điểm chỉ một trong hai xuất hiện trên màn hình.
 */
export function eitherVariant(a: Locator, b: Locator): Locator {
  return a.or(b);
}

/**
 * Kết hợp các chiến lược định vị thay thế cho cùng một control logic (chẳng hạn trong giai đoạn
 * chuyển đổi `testID`). Dùng phép hợp `or()` và gắn `name` vào step/lỗi để dễ tra cứu.
 * Lưu ý: tại thời điểm thao tác chỉ nên có đúng một candidate khớp trên màn hình.
 */
export function dynamicLocator(
  name: string,
  ...strategies: MobileLocatorStrategy[]
): MobileLocatorStrategy {
  const logicalName = requireLogicalName(name);
  if (strategies.length === 0) {
    throw new Error(`dynamicLocator("${logicalName}") needs at least one strategy`);
  }
  return (target) => {
    const union = strategies
      .map((strategy) => strategy(target))
      .reduce((combined, candidate) => combined.or(candidate));
    return describeLocator(union, logicalName);
  };
}

export interface PlatformLocatorCandidates {
  android?: MobileLocatorStrategy | MobileLocatorStrategy[];
  ios?: MobileLocatorStrategy | MobileLocatorStrategy[];
}

/**
 * Locator động xuyên nền tảng (tương đương `MobileLocator` + `LocatorSet` trong `framework-appium`).
 * Tự động chọn candidate (hoặc danh sách candidate) tương ứng với Android hoặc iOS đang chạy.
 */
export function platformLocator(
  name: string,
  candidates: PlatformLocatorCandidates,
  platform: MobilePlatform,
): MobileLocatorStrategy {
  const logicalName = requireLogicalName(name);
  const selected = selectByPlatform(platform, candidates);
  const list = Array.isArray(selected) ? selected : [selected];
  return dynamicLocator(`${logicalName}.${platform}`, ...list);
}
