import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BrowserContext } from '@playwright/test';

interface StorageStatePayload {
  cookies?: unknown[];
  origins?: unknown[];
}

/**
 * Kiểm tra file `storageState` đã lưu có tồn tại, còn trong thời hạn `maxAgeMs` và chứa ít nhất
 * một cookie hoặc origin hay không (tương đương `StorageStateManager` bên `playwright-framework-java`).
 */
export function isStorageStateValid(filePath: string, maxAgeMs: number): boolean {
  if (!filePath?.trim() || maxAgeMs <= 0 || !fs.existsSync(filePath)) {
    return false;
  }
  try {
    const stat = fs.statSync(filePath);
    const ageMs = Date.now() - stat.mtimeMs;
    // Cho phép sai số làm tròn nano-giây của filesystem (APFS) / lệch đồng hồ nhỏ để không báo hết hạn oan ngay sau khi vừa ghi.
    if (!Number.isFinite(ageMs) || ageMs < -60_000 || ageMs > maxAgeMs) {
      return false;
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as StorageStatePayload;
    const hasCookies = Array.isArray(parsed.cookies) && parsed.cookies.length > 0;
    const hasOrigins = Array.isArray(parsed.origins) && parsed.origins.length > 0;
    return hasCookies || hasOrigins;
  } catch {
    return false;
  }
}

/**
 * Ghi `context.storageState()` theo cơ chế nguyên tử (ghi ra file tạm cùng thư mục rồi `rename`)
 * để các worker chạy song song không bao giờ đọc trúng file JSON đang ghi dở.
 */
export async function saveStorageStateAtomically(
  context: Pick<BrowserContext, 'storageState'>,
  filePath: string,
): Promise<void> {
  if (!filePath?.trim()) {
    throw new Error('saveStorageStateAtomically requires a non-empty filePath');
  }
  const state = await context.storageState();
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tempPath, filePath);
}
