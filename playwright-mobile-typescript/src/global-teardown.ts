import { execFileSync } from 'node:child_process';
import { MobilecliDriver } from '@mobilewright/driver-mobilecli';

/**
 * Hook `globalTeardown` cấp suite, được đăng ký tự động khi bật `lockScreenOnFinish`
 * (`MOBILE_LOCK_ON_FINISH=true`). Chỉ chạy ĐÚNG MỘT LẦN sau khi toàn bộ suite kết thúc để tắt
 * màn hình thiết bị lab (không bao giờ khoá xen giữa các test case làm gián đoạn bài sau).
 */
export default async function globalLockScreenTeardown(): Promise<void> {
  const remoteUrl = process.env.OTS_MOBILE_LOCK_REMOTE_URL?.trim();
  const platforms = (process.env.OTS_MOBILE_LOCK_PLATFORMS ?? 'android')
    .split(',')
    .map((item) => item.trim())
    .filter((item): item is 'android' | 'ios' => item === 'android' || item === 'ios');

  for (const platform of platforms) {
    const configuredDeviceId =
      process.env[`OTS_MOBILE_LOCK_DEVICE_${platform.toUpperCase()}`]?.trim();

    if (platform === 'android' && !remoteUrl) {
      try {
        const prefix = configuredDeviceId ? ['-s', configuredDeviceId] : [];
        // KEYCODE_SLEEP đưa màn hình về trạng thái tắt một cách an toàn (không bị bật lại nếu đang tắt như phím POWER)
        execFileSync('adb', [...prefix, 'shell', 'input', 'keyevent', 'KEYCODE_SLEEP'], {
          timeout: 3_000,
          stdio: 'ignore',
        });
        continue;
      } catch {
        // Fall through to driver LOCK command
      }
    }

    if (configuredDeviceId || remoteUrl) {
      const driver = new MobilecliDriver({
        ...(remoteUrl ? { url: remoteUrl } : {}),
        autoStart: false,
      });
      try {
        await driver.connect({
          platform,
          ...(configuredDeviceId ? { deviceId: configuredDeviceId } : {}),
          timeout: 5_000,
        });
        await driver.pressButton('LOCK');
      } catch {
        // Đóng màn hình ở teardown là thao tác bảo vệ phần cứng best-effort, không làm fail kết quả test đã chạy xong
      } finally {
        await driver.disconnect().catch(() => {});
      }
    }
  }
}
