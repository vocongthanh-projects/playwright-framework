export type MobilePlatform = 'android' | 'ios';

export function isMobilePlatform(value: unknown): value is MobilePlatform {
  return value === 'android' || value === 'ios';
}

/**
 * Xác định nền tảng mobile đang chạy theo thứ tự ưu tiên:
 * `use.platform` của project đang thực thi → biến môi trường `MOBILE_PLATFORM` → mặc định `'android'`.
 */
export function resolveMobilePlatform(
  projectPlatform?: unknown,
  env: NodeJS.ProcessEnv = process.env,
): MobilePlatform {
  if (isMobilePlatform(projectPlatform)) {
    return projectPlatform;
  }
  const envValue = env.MOBILE_PLATFORM?.trim().toLowerCase();
  if (isMobilePlatform(envValue)) {
    return envValue;
  }
  return 'android';
}

/**
 * Chọn giá trị hoặc locator tương ứng với nền tảng đang chạy; tuyệt đối không fallback ngầm.
 * Nếu thiếu nhánh của nền tảng hiện tại sẽ báo lỗi ngay để tránh chạy nhầm logic.
 */
export function selectByPlatform<T>(
  platform: MobilePlatform,
  mapping: Partial<Record<MobilePlatform, T>>,
): T {
  if (!(platform in mapping) || mapping[platform] === undefined) {
    const configured = Object.keys(mapping).filter(
      (key) => mapping[key as MobilePlatform] !== undefined,
    );
    throw new Error(
      `Missing mobile mapping for platform "${platform}" (configured: ${configured.join(', ') || 'none'})`,
    );
  }
  return mapping[platform] as T;
}
