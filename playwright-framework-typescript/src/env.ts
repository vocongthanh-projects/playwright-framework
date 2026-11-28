import fs from 'node:fs';

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

const PLACEHOLDER_PATTERN = /^(replace[_-]me|https?:\/\/replace-me|com\.replace-me\b|<[^>]+>)/i;

function unquoteEnvValue(raw: string): string {
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1);
  }
  const commentIndex = raw.indexOf(' #');
  return (commentIndex >= 0 ? raw.slice(0, commentIndex) : raw).trim();
}

/**
 * Nạp các file cấu hình dạng `KEY=VALUE` theo thứ tự ưu tiên từ cao xuống thấp, tuyệt đối
 * không ghi đè biến đã tồn tại trên `targetEnv` (biến truyền từ CLI hoặc CI/CD).
 *
 * Thứ tự ưu tiên mặc định (`['config-local', 'config']`):
 *   1. Biến môi trường CLI / CI (cao nhất — luôn thắng mọi file cấu hình)
 *   2. `config-local` (override riêng trên máy cá nhân, đã gitignore)
 *   3. `config` (giá trị mặc định dùng chung được commit lên Git)
 */
export function loadEnvFiles(
  filePaths: readonly string[] = ['config-local', 'config'],
  targetEnv: NodeJS.ProcessEnv = process.env,
): void {
  for (const filePath of filePaths) {
    if (!fs.existsSync(filePath)) {
      continue;
    }
    const content = fs.readFileSync(filePath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) {
        continue;
      }
      const normalized = line.startsWith('export ') ? line.slice(7).trim() : line;
      const eqIndex = normalized.indexOf('=');
      if (eqIndex <= 0) {
        continue;
      }
      const key = normalized.slice(0, eqIndex).trim();
      const value = unquoteEnvValue(normalized.slice(eqIndex + 1).trim());
      if (key && (targetEnv[key] === undefined || targetEnv[key] === '')) {
        targetEnv[key] = value;
      }
    }
  }
}

/**
 * Đọc biến môi trường tuỳ chọn; tự động coi chuỗi rỗng hoặc placeholder mẫu (`REPLACE_ME...`)
 * là `undefined` để tránh chạy nhầm vào cấu hình chưa điền.
 */
export function optionalEnv(key: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const value = env[key]?.trim();
  if (!value || PLACEHOLDER_PATTERN.test(value)) {
    return undefined;
  }
  return value;
}

/**
 * Đọc biến môi trường bắt buộc theo cơ chế fail-fast.
 * Ném `ConfigurationError` ngay nếu thiếu, rỗng hoặc vẫn còn placeholder mẫu, giúp bộ test
 * dừng trước khi mở trình duyệt thay vì âm thầm fallback sang server dev cũ.
 */
export function requireEnv(key: string, env: NodeJS.ProcessEnv = process.env): string {
  const value = optionalEnv(key, env);
  if (!value) {
    throw new ConfigurationError(
      `Missing required configuration "${key}". Set it in config-local (local) or CI/CD variables — never hardcode fallback URLs or credentials in source code.`,
    );
  }
  return value;
}

/**
 * Chuẩn hoá chuỗi UI giữa các engine trình duyệt (Chromium dùng NFC, còn WebKit/macOS hay trả
 * NFD tách dấu) và thay khoảng trắng không ngắt (`\u00A0`) để so sánh tiếng Việt ổn định 100%.
 */
export function normalizeUiText(value: string): string {
  return value
    .normalize('NFC')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}
