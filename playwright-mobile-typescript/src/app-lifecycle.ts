import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { sanitizeArtifactName } from './evidence.js';
import type { MobilePlatform } from './platform.js';

/**
 * Ba mức reset ứng dụng từ nhanh đến sạch hoàn toàn — chọn mức thấp nhất đủ cho từng test:
 * - `relaunch`   : Tắt rồi mở lại app, giữ nguyên phiên đăng nhập/storage (mặc định cho suite đã login)
 * - `clear-data` : Xoá dữ liệu app chính + `companionApps` (trình duyệt SSO); trên iOS thật tự chuyển sang `reinstall` nếu có `appPath`
 * - `reinstall`  : Gỡ hoàn toàn và cài lại từ `appPath`, dùng cho case onboarding / cấp quyền lần đầu
 */
export type AppResetPolicy = 'relaunch' | 'clear-data' | 'reinstall';

export interface StoredDeviceState<T = Record<string, unknown>> {
  updatedAt: string;
  data: T;
}

/**
 * Kho lưu trạng thái JSON riêng cho từng thiết bị theo cơ chế ghi tạm rồi `rename` nguyên tử
 * và hỗ trợ hạn dùng TTL (tương đương `StorageStateManager` bên `playwright-framework-java`),
 * giúp các tiến trình không bao giờ đọc trúng file JSON đang ghi dở.
 */
export class DeviceStateStore {
  readonly filePath: string;

  constructor(directory: string, deviceId: string) {
    const safeDevice = sanitizeArtifactName(deviceId || 'default-device');
    this.filePath = path.join(directory, `${safeDevice}.state.json`);
  }

  read<T = Record<string, unknown>>(): StoredDeviceState<T> | undefined {
    if (!fs.existsSync(this.filePath)) {
      return undefined;
    }
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      return JSON.parse(raw) as StoredDeviceState<T>;
    } catch {
      return undefined;
    }
  }

  /**
   * Returns stored data only when present and younger than `maxAgeMs`.
   */
  readValid<T = Record<string, unknown>>(maxAgeMs: number): T | undefined {
    if (maxAgeMs <= 0) {
      return undefined;
    }
    const entry = this.read<T>();
    if (!entry?.updatedAt) {
      return undefined;
    }
    const ageMs = Date.now() - Date.parse(entry.updatedAt);
    if (!Number.isFinite(ageMs) || ageMs < -60_000 || ageMs > maxAgeMs) {
      return undefined;
    }
    return entry.data;
  }

  write<T = Record<string, unknown>>(data: T): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tempPath = `${this.filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
    const payload: StoredDeviceState<T> = {
      updatedAt: new Date().toISOString(),
      data,
    };
    fs.writeFileSync(tempPath, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tempPath, this.filePath);
  }

  clear(): void {
    if (fs.existsSync(this.filePath)) {
      fs.rmSync(this.filePath, { force: true });
    }
  }
}

export interface ControllableDevice {
  readonly id: string;
  launchApp(bundleId: string): Promise<void>;
  terminateApp(bundleId: string): Promise<void>;
  clearAppData(bundleId: string): Promise<void>;
  installApp(appPath: string): Promise<void>;
  uninstallApp(bundleId: string): Promise<void>;
  listApps(): Promise<{ bundleId: string; version?: string }[]>;
  screen?: {
    pressButton?(button: 'LOCK' | 'HOME'): Promise<void>;
    waitForEvent(event: 'dialog', opts: { timeout: number }): Promise<{ dismiss(): Promise<void> }>;
  };
}

/**
 * Đánh thức và mở khoá màn hình thiết bị trước khi chạy test để thao tác không bị kẹt ở màn khoá.
 */
export async function wakeDeviceScreenSafely(
  device: ControllableDevice,
  platform: MobilePlatform,
  opts?: { androidUnlockPin?: string },
): Promise<boolean> {
  if (platform === 'android' && !process.env.MOBILE_REMOTE_SERVER_URL?.trim()) {
    const serial = device.id?.trim();
    if (serial && !/^fake-/i.test(serial)) {
      try {
        const prefix = ['-s', serial];
        execFileSync('adb', [...prefix, 'shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], {
          timeout: 2_000,
          stdio: 'ignore',
        });
        execFileSync('adb', [...prefix, 'shell', 'wm', 'dismiss-keyguard'], {
          timeout: 2_000,
          stdio: 'ignore',
        });
        const pin = opts?.androidUnlockPin?.trim() || process.env.MOBILE_ANDROID_UNLOCK_PIN?.trim();
        if (pin && /^\d+$/.test(pin)) {
          const policy = execFileSync(
            'adb',
            [...prefix, 'shell', 'dumpsys window policy | grep mInputRestricted'],
            { encoding: 'utf8', timeout: 2_000, stdio: ['ignore', 'pipe', 'ignore'] },
          );
          if (/mInputRestricted=true/.test(policy)) {
            execFileSync('adb', [...prefix, 'shell', 'input', 'text', pin], {
              timeout: 2_000,
              stdio: 'ignore',
            });
            execFileSync('adb', [...prefix, 'shell', 'input', 'keyevent', 'KEYCODE_ENTER'], {
              timeout: 2_000,
              stdio: 'ignore',
            });
          }
        }
        return true;
      } catch {
        // Fall through to driver wake attempt if local adb is unavailable
      }
    }
  }

  if (platform === 'ios' && device.screen?.pressButton) {
    try {
      await device.screen.pressButton('HOME');
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Khoá/tắt màn hình thiết bị khi kết thúc toàn bộ suite (tuyệt đối không gọi giữa từng test)
 * để tránh phồng pin, quá nhiệt và burn-in màn hình trên các máy lab cắm sạc USB 24/7.
 */
export async function lockDeviceScreenSafely(device: ControllableDevice): Promise<boolean> {
  if (!device.screen?.pressButton) {
    return false;
  }
  try {
    await device.screen.pressButton('LOCK');
    return true;
  } catch {
    return false;
  }
}

export interface ResetAppOptions {
  bundleId: string;
  policy: AppResetPolicy;
  appPath?: string;
  companionApps?: readonly string[];
  stateStore?: DeviceStateStore;
  launchAfterReset?: boolean;
}

const LEFTOVER_SYSTEM_DIALOG_TIMEOUT_MS = 2_500;

function isClearDataUnsupportedOnRealIos(error: unknown): boolean {
  return error instanceof Error && /not supported on real iOS/i.test(error.message);
}

function isProcessNotRunningError(error: unknown, bundleId: string): boolean {
  return (
    error instanceof Error &&
    (error.message.includes(`process of ${bundleId} not found`) ||
      /not running/i.test(error.message))
  );
}

async function terminateSafely(device: ControllableDevice, bundleId: string): Promise<void> {
  try {
    await device.terminateApp(bundleId);
  } catch (error) {
    if (!isProcessNotRunningError(error, bundleId)) {
      throw error;
    }
  }
}

async function clearCompanionStorage(
  device: ControllableDevice,
  companionApps: readonly string[],
): Promise<void> {
  if (companionApps.length === 0) {
    return;
  }
  const installed = new Set((await device.listApps()).map((app) => app.bundleId));
  for (const companionId of companionApps) {
    if (installed.has(companionId)) {
      await device.clearAppData(companionId);
    }
  }
}

async function launchDismissingLeftoverDialog(
  device: ControllableDevice,
  bundleId: string,
): Promise<void> {
  try {
    await device.launchApp(bundleId);
  } catch (error) {
    const strayDialog = await device.screen
      ?.waitForEvent('dialog', { timeout: LEFTOVER_SYSTEM_DIALOG_TIMEOUT_MS })
      .catch(() => undefined);
    if (!strayDialog) {
      throw error;
    }
    await strayDialog.dismiss();
    await device.launchApp(bundleId);
  }
}

/**
 * Thực thi chính sách reset ứng dụng (`relaunch` / `clear-data` / `reinstall`) một cách nhất quán.
 */
export async function applyAppReset(
  device: ControllableDevice,
  opts: ResetAppOptions,
): Promise<void> {
  const {
    bundleId,
    policy,
    appPath,
    companionApps = [],
    stateStore,
    launchAfterReset = true,
  } = opts;

  if (!bundleId?.trim()) {
    throw new Error('applyAppReset requires a non-empty bundleId');
  }
  if (policy === 'reinstall' && !appPath?.trim()) {
    throw new Error(
      `Reset policy "reinstall" for "${bundleId}" requires an appPath (.apk/.ipa/.app) so the app can be reinstalled`,
    );
  }

  await terminateSafely(device, bundleId);

  let effectivePolicy: AppResetPolicy = policy;
  if (policy === 'clear-data') {
    try {
      await device.clearAppData(bundleId);
    } catch (error) {
      if (!isClearDataUnsupportedOnRealIos(error)) {
        throw error;
      }
      if (!appPath?.trim()) {
        throw new Error(
          `Reset policy "clear-data" is unsupported on real iOS devices without an appPath (.ipa) to fall back to "reinstall"`,
        );
      }
      effectivePolicy = 'reinstall';
    }
    if (effectivePolicy === 'clear-data') {
      await clearCompanionStorage(device, companionApps);
      stateStore?.clear();
    }
  }

  if (effectivePolicy === 'reinstall') {
    try {
      await device.uninstallApp(bundleId);
    } catch {
      // Ignore if not previously installed.
    }
    await device.installApp(appPath as string);
    await clearCompanionStorage(device, companionApps);
    stateStore?.clear();
  }

  if (launchAfterReset) {
    await launchDismissingLeftoverDialog(device, bundleId);
  }
}

/**
 * Bộ điều khiển vòng đời ứng dụng trên thiết bị (tương đương `MobileApplication` trong `framework-appium`).
 */
export class MobileAppController {
  readonly stateStore: DeviceStateStore;

  constructor(
    private readonly device: ControllableDevice,
    readonly bundleId: string,
    private readonly defaults: {
      appPath?: string;
      companionApps?: readonly string[];
      stateDir: string;
    },
  ) {
    if (!bundleId?.trim()) {
      throw new Error('MobileAppController requires a configured bundleId');
    }
    this.stateStore = new DeviceStateStore(defaults.stateDir, device.id);
  }

  launch(): Promise<void> {
    return launchDismissingLeftoverDialog(this.device, this.bundleId);
  }

  terminate(): Promise<void> {
    return terminateSafely(this.device, this.bundleId);
  }

  async restart(): Promise<void> {
    await this.terminate();
    await this.launch();
  }

  async isInstalled(): Promise<boolean> {
    const apps = await this.device.listApps();
    return apps.some((app) => app.bundleId === this.bundleId);
  }

  reset(policy: AppResetPolicy, opts?: { launchAfterReset?: boolean }): Promise<void> {
    return applyAppReset(this.device, {
      bundleId: this.bundleId,
      policy,
      appPath: this.defaults.appPath,
      companionApps: this.defaults.companionApps,
      stateStore: this.stateStore,
      launchAfterReset: opts?.launchAfterReset,
    });
  }
}
