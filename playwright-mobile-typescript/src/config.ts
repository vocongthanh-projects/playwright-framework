import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MobilecliDriver } from '@mobilewright/driver-mobilecli';
import {
  defineConfig,
  type MobilewrightConfig,
  type MobilewrightDriver,
  type MobilewrightProjectConfig,
  type MobilewrightUseOptions,
} from 'mobilewright';
import type { AppResetPolicy } from './app-lifecycle.js';
import { isMobilePlatform, type MobilePlatform } from './platform.js';

const LOCK_TEARDOWN_MODULE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'global-teardown.js',
);

export class MobileFrameworkConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MobileFrameworkConfigError';
  }
}

export interface MobilePlatformTarget {
  bundleId?: string;
  deviceId?: string;
  deviceName?: RegExp;
  deviceType?: 'simulator' | 'emulator' | 'real';
  osVersion?: string;
  installApps?: string | string[];
}

export interface MobileTimeoutsConfig {
  test?: number;
  action?: number;
  expect?: number;
  appLaunch?: number;
  install?: number;
}

export interface MobileConfigOptions {
  /** Default target platform (`'android'` or `'ios'`). */
  platform: MobilePlatform;
  /** Application package (Android) or bundle identifier (iOS). */
  bundleId?: string;
  /** Physical device UDID or emulator serial. */
  deviceId?: string;
  /** App binary paths (`.apk` / `.ipa` / `.app`) to install or use for `reinstall`. */
  installApps?: string | string[];
  /** Multi-platform target matrix (`android` and/or `ios`). */
  platforms?: Partial<Record<MobilePlatform, MobilePlatformTarget>>;
  /** Optional remote mobilecli WebSocket server (`host:port` or `ws://host:port/ws`). */
  remoteServerUrl?: string;
  /** Explicit Mobilewright driver instance when connecting to remote/cloud pools. */
  driver?: MobilewrightDriver;
  /** Spec directory. Defaults to `'./tests'`. */
  testDir?: string;
  /** Spec match pattern (defaults to all `.spec.ts` files). */
  testMatch?: string | RegExp | Array<string | RegExp>;
  /** Artifact output directory. Defaults to `'./test-results/mobile'`. */
  outputDir?: string;
  /** Default pre-test app reset policy. Defaults to `'relaunch'`. */
  defaultAppReset?: AppResetPolicy;
  /** Companion app package IDs cleared alongside `clear-data`/`reinstall` (e.g. SSO browser). */
  companionApps?: string[];
  /** Enable `setup -> main -> guest` (`teardown`) project dependency graph. */
  authWorkflow?: boolean;
  /** Setup file matcher when `authWorkflow` is enabled. Defaults to `/.*\.setup\.ts/`. */
  setupMatch?: RegExp;
  /**
   * Lock physical device screen ONCE at suite completion (`globalTeardown`).
   * Defaults to `process.env.MOBILE_LOCK_ON_FINISH === 'true'`.
   */
  lockScreenOnFinish?: boolean;
  /** Explicit timeouts validated fail-fast before session creation. */
  timeouts?: MobileTimeoutsConfig;
  /** Additional Mobilewright config overrides. */
  overrides?: MobilewrightConfig;
}

const EXCLUDE_OTHER_PLATFORM_TAG: Record<MobilePlatform, RegExp> = {
  android: /@ios-only/,
  ios: /@android-only/,
};

function normalizeInstallApps(installApps?: string | string[]): string[] {
  if (!installApps) {
    return [];
  }
  return [installApps]
    .flat()
    .map((item) => item.trim())
    .filter(Boolean);
}

function assertPositiveTimeout(value: number | undefined, name: string): void {
  if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
    throw new MobileFrameworkConfigError(
      `Timeout "${name}" must be greater than zero (received: ${value})`,
    );
  }
}

/**
 * Chuẩn hoá địa chỉ server thiết bị từ xa (`host:port` -> `ws://host:port/ws`) và chặn ngay
 * URL sai định dạng hoặc URL có nhúng thông tin đăng nhập (userinfo) theo quy tắc bảo mật chung.
 */
export function normalizeRemoteServerUrl(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return undefined;
  }
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
    ? trimmed
    : `ws://${trimmed.replace(/\/+$/, '')}/ws`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new MobileFrameworkConfigError(`Invalid remoteServerUrl "${trimmed}"`);
  }

  if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
    throw new MobileFrameworkConfigError(
      `remoteServerUrl must use ws:// or wss:// protocol (received: "${parsed.protocol}")`,
    );
  }
  if (parsed.username || parsed.password) {
    throw new MobileFrameworkConfigError('remoteServerUrl must not embed credentials in the URI');
  }
  if (parsed.port) {
    const portNum = Number(parsed.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65_535) {
      throw new MobileFrameworkConfigError(`Invalid port in remoteServerUrl: "${parsed.port}"`);
    }
  }
  return parsed.toString();
}

/**
 * Kiểm tra cấu hình mobile theo cơ chế fail-fast trước khi cấp phát thiết bị
 * (tương đương `FrameworkConfigValidator` bên `framework-appium` và `playwright-framework-java`).
 */
export function validateMobileConfig(options: MobileConfigOptions): void {
  if (!isMobilePlatform(options.platform)) {
    throw new MobileFrameworkConfigError(
      `Invalid mobile platform "${String(options.platform)}" (expected "android" or "ios")`,
    );
  }

  const timeouts = options.timeouts;
  if (timeouts) {
    assertPositiveTimeout(timeouts.test, 'timeouts.test');
    assertPositiveTimeout(timeouts.action, 'timeouts.action');
    assertPositiveTimeout(timeouts.expect, 'timeouts.expect');
    assertPositiveTimeout(timeouts.appLaunch, 'timeouts.appLaunch');
    assertPositiveTimeout(timeouts.install, 'timeouts.install');
  }

  if (options.remoteServerUrl !== undefined) {
    normalizeRemoteServerUrl(options.remoteServerUrl);
  }

  const targets: Array<[string, MobilePlatformTarget]> = options.platforms
    ? (Object.entries(options.platforms).filter(([, t]) => t !== undefined) as Array<
        [string, MobilePlatformTarget]
      >)
    : [
        [
          options.platform,
          {
            bundleId: options.bundleId,
            deviceId: options.deviceId,
            installApps: options.installApps,
          },
        ],
      ];

  if (targets.length === 0) {
    throw new MobileFrameworkConfigError('At least one mobile platform target must be configured');
  }

  const seenDeviceIds = new Set<string>();
  for (const [platformKey, target] of targets) {
    if (!isMobilePlatform(platformKey)) {
      throw new MobileFrameworkConfigError(
        `Unsupported platform key "${platformKey}" in platforms matrix`,
      );
    }
    const id = target.deviceId?.trim();
    if (id) {
      if (seenDeviceIds.has(id)) {
        throw new MobileFrameworkConfigError(
          `Duplicate deviceId "${id}" across mobile targets — concurrent targets cannot share the same physical device`,
        );
      }
      seenDeviceIds.add(id);
    }
    if (options.defaultAppReset === 'reinstall') {
      const files = normalizeInstallApps(target.installApps ?? options.installApps);
      if (files.length === 0) {
        throw new MobileFrameworkConfigError(
          `defaultAppReset "reinstall" on platform "${platformKey}" requires installApps (.apk/.ipa)`,
        );
      }
    }
  }
}

function buildPlatformProjects(
  platform: MobilePlatform,
  names: { setup: string; main: string; guest: string },
  testMatch: MobileConfigOptions['testMatch'],
  setupMatch: RegExp,
  authWorkflow: boolean,
  baseUse: Record<string, unknown>,
): MobilewrightProjectConfig[] {
  const otherTag = EXCLUDE_OTHER_PLATFORM_TAG[platform];
  const withUse = (extra: Record<string, unknown> = {}): MobilewrightUseOptions =>
    ({ ...baseUse, ...extra }) as MobilewrightUseOptions;

  if (!authWorkflow) {
    return [
      {
        name: names.main,
        testMatch,
        grepInvert: [otherTag],
        use: withUse(),
      },
    ];
  }

  return [
    {
      name: names.setup,
      testMatch: setupMatch,
      use: withUse(),
      ...({ teardown: names.guest } as object),
    },
    {
      name: names.main,
      testMatch,
      grepInvert: [/@guest/, otherTag],
      dependencies: [names.setup],
      use: withUse(),
    },
    {
      name: names.guest,
      testMatch,
      grep: /@guest/,
      grepInvert: [otherTag],
      use: withUse({ appReset: 'clear-data' }),
    },
  ];
}

/**
 * Tạo cấu hình Mobilewright đã được validate fail-fast theo quy chuẩn chung của framework:
 * - Mặc định chạy tuần tự (`workers: 1`, `fullyParallel: false`) để các bài test không tranh chấp một màn hình thiết bị
 * - Tắt cứng `viewTree` thô của Mobilewright (`'off'`) để không rò rỉ dữ liệu nhạy cảm bên cạnh `view-tree-redacted.json`
 * - Đăng ký `globalTeardown` khoá màn hình một lần duy nhất khi kết thúc suite nếu bật `lockScreenOnFinish`
 */
export function defineMobileConfig(options: MobileConfigOptions): MobilewrightConfig {
  validateMobileConfig(options);

  const {
    platform,
    bundleId,
    deviceId,
    installApps,
    platforms,
    remoteServerUrl,
    driver,
    testDir = './tests',
    testMatch = '**/*.spec.ts',
    outputDir = './test-results/mobile',
    defaultAppReset = 'relaunch',
    companionApps = [],
    authWorkflow = false,
    setupMatch = /.*\.setup\.ts/,
    lockScreenOnFinish = process.env.MOBILE_LOCK_ON_FINISH === 'true',
    timeouts,
    overrides,
  } = options;

  const normalizedRemoteUrl = normalizeRemoteServerUrl(remoteServerUrl);
  const resolvedDriver =
    driver ??
    (normalizedRemoteUrl
      ? new MobilecliDriver({ url: normalizedRemoteUrl, autoStart: false })
      : undefined);

  const isCi = !!process.env.CI;
  const multiPlatform = !!platforms;
  const resolvedTargets: Partial<Record<MobilePlatform, MobilePlatformTarget>> = platforms ?? {
    [platform]: { bundleId, deviceId, installApps },
  };
  const activePlatforms = Object.keys(resolvedTargets) as MobilePlatform[];

  if (lockScreenOnFinish) {
    process.env.OTS_MOBILE_LOCK_PLATFORMS = activePlatforms.join(',');
    process.env.OTS_MOBILE_LOCK_REMOTE_URL = normalizedRemoteUrl ?? '';
    for (const p of activePlatforms) {
      process.env[`OTS_MOBILE_LOCK_DEVICE_${p.toUpperCase()}`] =
        resolvedTargets[p]?.deviceId?.trim() ?? '';
    }
  }

  const buildTargetUse = (p: MobilePlatform): Record<string, unknown> => {
    const target = resolvedTargets[p] ?? {};
    const apps = normalizeInstallApps(target.installApps);
    const trimmedBundle = target.bundleId?.trim();
    const trimmedDevice = target.deviceId?.trim();

    return {
      platform: p,
      ...(trimmedBundle ? { bundleId: trimmedBundle } : {}),
      ...(trimmedDevice ? { deviceId: trimmedDevice } : {}),
      ...(target.deviceName ? { deviceName: target.deviceName } : {}),
      ...(target.deviceType ? { deviceType: target.deviceType } : {}),
      ...(target.osVersion
        ? { osVersion: target.osVersion }
        : p === 'android' && !trimmedDevice
          ? { osVersion: '>=9' }
          : {}),
      ...(apps.length > 0 ? { installApps: apps, appPath: apps[0] } : {}),
    };
  };

  const projects: MobilewrightProjectConfig[] | undefined = multiPlatform
    ? activePlatforms.flatMap((p) =>
        buildPlatformProjects(
          p,
          { setup: `${p}-setup`, main: p, guest: `${p}-guest` },
          testMatch,
          setupMatch,
          authWorkflow,
          buildTargetUse(p),
        ),
      )
    : authWorkflow
      ? buildPlatformProjects(
          platform,
          { setup: 'setup', main: 'mobile', guest: 'mobile-guest' },
          testMatch,
          setupMatch,
          true,
          {},
        )
      : undefined;

  const { appPath: singleAppPath, ...singleDeviceConfig } = multiPlatform
    ? ({} as Record<string, unknown>)
    : buildTargetUse(platform);

  const userTeardowns = [overrides?.globalTeardown ?? []].flat().filter(Boolean);
  const globalTeardown = lockScreenOnFinish
    ? [...userTeardowns, LOCK_TEARDOWN_MODULE]
    : userTeardowns;

  const baseConfig: MobilewrightConfig = {
    ...(singleDeviceConfig as MobilewrightConfig),
    platform,
    ...(projects ? { projects } : {}),
    ...(resolvedDriver ? { driver: resolvedDriver } : {}),
    testDir,
    testMatch,
    outputDir,
    workers: 1,
    fullyParallel: false,
    forbidOnly: isCi,
    retries: isCi ? 2 : 0,
    ...(timeouts?.test ? { timeout: timeouts.test } : {}),
    ...(timeouts?.expect ? { expect: { timeout: timeouts.expect } } : {}),
    // Tắt viewTree gốc của Mobilewright; fixture `mobileApp` chỉ đính kèm duy nhất `view-tree-redacted.json`.
    viewTree: 'off',
    use: {
      animations: 'off',
      ...(timeouts?.action ? { actionTimeout: timeouts.action } : {}),
      ...(timeouts?.appLaunch ? { appLaunchTimeout: timeouts.appLaunch } : {}),
      ...(timeouts?.install ? { installTimeout: timeouts.install } : {}),
      ...({
        appReset: defaultAppReset,
        companionApps,
        ...(singleAppPath ? { appPath: singleAppPath } : {}),
        video: 'retain-on-failure',
      } as object),
    },
    reporter: isCi
      ? [['list'], ['html', { open: 'never' }], ['junit', { outputFile: `${outputDir}/junit.xml` }]]
      : [['list'], ['html', { open: 'never' }]],
  };

  const merged: MobilewrightConfig = {
    ...baseConfig,
    ...overrides,
    // Không cho phép `overrides` bật lại `viewTree` thô chưa che; muốn tắt che chỉ chỉnh `redactEvidence: false` trong `test.use`.
    viewTree: 'off',
    ...(globalTeardown.length > 0 ? { globalTeardown } : {}),
    use: {
      ...baseConfig.use,
      ...overrides?.use,
    },
  };

  return defineConfig(merged);
}
