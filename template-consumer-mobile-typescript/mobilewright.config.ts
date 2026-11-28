import {
  defineMobileConfig,
  loadEnvFiles,
  optionalEnv,
  requireEnv,
  resolveMobilePlatform,
} from '@ots/playwright-mobile-ts';

/**
 * Thứ tự ưu tiên nạp cấu hình (đồng bộ với `FrameworkConfig` bên Java):
 *   1. Biến môi trường CLI / CI (cao nhất — ví dụ khi chạy `npm run test:ios`)
 *   2. `config-local` (UDID thiết bị, đường dẫn `.apk`/`.ipa` và tài khoản local, đã gitignore)
 *   3. `config` (giá trị mặc định an toàn được commit)
 */
loadEnvFiles(['config-local', 'config']);

export default defineMobileConfig({
  platform: resolveMobilePlatform(undefined, process.env),
  bundleId: requireEnv('MOBILE_BUNDLE_ID'),
  deviceId: optionalEnv('MOBILE_DEVICE_ID'),
  installApps: optionalEnv('MOBILE_APP_PATH'),
  remoteServerUrl: optionalEnv('MOBILE_REMOTE_SERVER_URL'),
  testDir: './tests',
  timeouts: {
    test: 90_000,
    action: 10_000,
    expect: 10_000,
  },
});
