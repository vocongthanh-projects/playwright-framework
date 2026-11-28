import { execFileSync } from 'node:child_process';
import type { Bounds, ViewNode } from '@mobilewright/protocol';
import type { Locator, Screen } from 'mobilewright';
import { REDACTED_VALUE } from './evidence.js';
import {
  computeSafeBounds,
  containsBounds,
  planBoundedSwipe,
  resolveBounds,
  sameBounds,
  walkViewTree,
  type SwipeAxis,
} from './gestures.js';
import type { MobilePlatform } from './platform.js';

const DEFAULT_DISPLACEMENT_FACTOR: Record<MobilePlatform, number> = {
  android: 1.0,
  ios: 0.93,
};

// Nhãn nút xác nhận trên bàn phím iOS (bao gồm tiếng Anh và tiếng Việt qua Unicode escape)
const IOS_KEYBOARD_CONFIRM_LABELS =
  /^(return|done|go|next|search|send|ok|xong|\u0111i|ti\u1ebfp|t\u00ecm|g\u1eedi)$/i;

const ANDROID_NATIVE_DIALOG_IDS = {
  accept: [
    'android:id/button1',
    'com.android.permissioncontroller:id/permission_allow_foreground_only_button',
    'com.android.permissioncontroller:id/permission_allow_button',
  ],
  dismiss: ['android:id/button2', 'com.android.permissioncontroller:id/permission_deny_button'],
} as const;

export interface ScrollIntoBoundsOptions {
  /** Scrollable region (locator or explicit bounds) within which the target must become fully visible. */
  within: Locator | Bounds;
  axis?: SwipeAxis;
  margin?: number;
  maxSwipes?: number;
  progression?: 'forward' | 'backward';
  displacementFactor?: number;
}

export interface TapOptions {
  /** Scroll target into this container before tapping (prevents tapping through bottom bars or headers). */
  within?: Locator | Bounds;
  /**
   * Optional post-condition locator awaited after the tap completes.
   * Never re-taps automatically so side-effecting actions (submit, create, pay) cannot fire twice.
   */
  expectVisible?: Locator;
  timeout?: number;
  /** Optional local Android device serial used when checking ADB IME keyboard state. */
  androidSerial?: string;
}

export interface FillOptions {
  within?: Locator | Bounds;
  /** Verify non-sensitive input value (normalized to NFC) after filling and retry once on mismatch. */
  verify?: boolean;
  /** Submit via soft/hardware keyboard confirmation key after filling. */
  submit?: boolean;
  /** Dismiss virtual keyboard after filling. */
  dismissKeyboard?: boolean;
  timeout?: number;
  androidSerial?: string;
}

export interface DialogHandlingOptions {
  /** When true, missing dialog returns `false` instead of throwing. */
  optional?: boolean;
  timeout?: number;
  /** Custom app-rendered modal buttons (when dialog is an in-app overlay rather than OS Alert). */
  buttons?: {
    accept?: Locator;
    dismiss?: Locator;
  };
}

function isLocatorError(error: unknown): boolean {
  return error instanceof Error && error.name === 'LocatorError';
}

function computeViewportSignature(nodes: readonly ViewNode[], region: Bounds): string {
  const entries: string[] = [];
  for (const node of nodes) {
    const label = node.label || node.text;
    if (label && node.bounds && containsBounds(node.bounds, region)) {
      entries.push(`${node.bounds.y}:${node.bounds.x}:${label}`);
    }
  }
  return entries.sort().join('|');
}

/**
 * Phát hiện các ô có toạ độ giả ngoài màn hình trên iOS: nhiều cell khác chữ nhưng dùng chung
 * một khung `bounds` (cùng `x, y, width, height`) khi chưa cuộn tới vùng hiển thị.
 */
function hasSharedPlaceholderBounds(nodes: readonly ViewNode[], rect: Bounds): boolean {
  const distinctLabels = new Set<string>();
  for (const node of nodes) {
    const label = node.label || node.text;
    if (label && node.bounds && sameBounds(node.bounds, rect)) {
      distinctLabels.add(label);
    }
  }
  return distinctLabels.size >= 2;
}

/**
 * Cuộn vùng `within` cho tới khi `target` nằm trọn trong vùng an toàn.
 * Tự động đảo chiều một lần nếu cuộn tới cuối danh sách mà chưa thấy phần tử.
 */
export async function scrollIntoBounds(
  screen: Screen,
  platform: MobilePlatform,
  target: Locator,
  opts: ScrollIntoBoundsOptions,
): Promise<{ swipes: number }> {
  const { within, axis = 'vertical', margin = 16, maxSwipes = 15 } = opts;
  let progression = opts.progression ?? 'forward';
  const displacementFactor = opts.displacementFactor ?? DEFAULT_DISPLACEMENT_FACTOR[platform];

  if (!(await target.exists())) {
    await target
      .scrollIntoViewIfNeeded({
        maxSwipes,
        direction: progression === 'forward' ? 'up' : 'down',
      })
      .catch(() => {});
  }

  const container = await resolveBounds(within);
  const safeRegion = computeSafeBounds(container, margin);

  let previousRect: Bounds | undefined;
  let previousSignature: string | undefined;
  let reversedOnce = false;

  for (let swipes = 0; swipes <= maxSwipes; swipes++) {
    const currentRect = await target.boundingBox({ timeout: 0 }).catch(() => undefined);
    const allNodes = [...walkViewTree(await screen.viewTree())];
    const currentSignature = computeViewportSignature(allNodes, container);
    const didMove = previousSignature !== undefined && currentSignature !== previousSignature;

    let trustedRect =
      currentRect && !(platform === 'ios' && hasSharedPlaceholderBounds(allNodes, currentRect))
        ? currentRect
        : undefined;

    if (trustedRect && previousRect && sameBounds(trustedRect, previousRect) && didMove) {
      trustedRect = undefined;
    }

    if (trustedRect && containsBounds(trustedRect, safeRegion)) {
      return { swipes };
    }

    if (previousSignature !== undefined && !didMove) {
      if (reversedOnce) {
        break;
      }
      reversedOnce = true;
      progression = progression === 'forward' ? 'backward' : 'forward';
    }

    previousSignature = currentSignature;
    if (swipes === maxSwipes) {
      break;
    }

    const plan = planBoundedSwipe({
      container,
      margin,
      axis,
      progression,
      target: trustedRect,
      displacementFactor,
    });
    await screen.swipe(plan.direction, {
      distance: plan.distance,
      duration: plan.duration,
      startX: plan.startX,
      startY: plan.startY,
    });
    previousRect = currentRect;
  }

  throw new Error(
    `scrollIntoBounds: failed to bring target element inside scrollable bounds after ${maxSwipes} swipes`,
  );
}

/**
 * Phân tích đầu ra `adb shell dumpsys input_method` để biết bàn phím ảo đang mở (`mInputShown=true`).
 * Trên máy Android thật, cửa sổ bàn phím không xuất hiện trong cây accessibility view tree.
 */
export function parseAndroidImeShown(dumpsysOutput: string): boolean {
  return /\bmInputShown=true\b/.test(dumpsysOutput);
}

function queryLocalAndroidImeShown(androidSerial?: string): boolean | undefined {
  if (process.env.MOBILE_REMOTE_SERVER_URL?.trim()) {
    return undefined;
  }
  const serial = androidSerial?.trim() || process.env.MOBILE_DEVICE_ID?.trim();
  // Bỏ qua lệnh adb khi chạy contract test với thiết bị giả in-memory (`fake-*`)
  if (serial && /^fake-/i.test(serial)) {
    return undefined;
  }
  try {
    const args = serial
      ? ['-s', serial, 'shell', 'dumpsys input_method | grep mInputShown= || true']
      : ['shell', 'dumpsys input_method | grep mInputShown= || true'];
    const out = execFileSync('adb', args, {
      encoding: 'utf8',
      timeout: 1_500,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return parseAndroidImeShown(out);
  } catch {
    return undefined;
  }
}

/**
 * Kiểm tra bàn phím ảo đang hiển thị hay không.
 * Trên Android local đọc `dumpsys input_method` (`mInputShown=true`); trên iOS hoặc fake driver
 * kiểm tra node `Keyboard` / `Key` trong cây UI.
 */
export async function isVirtualKeyboardVisible(
  screen: Screen,
  platform: MobilePlatform = 'ios',
  opts?: { androidSerial?: string },
): Promise<boolean> {
  if (platform === 'android') {
    const fromAdb = queryLocalAndroidImeShown(opts?.androidSerial);
    if (fromAdb !== undefined) {
      return fromAdb;
    }
  }
  for (const node of walkViewTree(await screen.viewTree())) {
    if (/Keyboard/i.test(node.type ?? '') || node.type === 'Key') {
      return true;
    }
  }
  return false;
}

/**
 * Đóng bàn phím ảo an toàn: nhấn `BACK` trên Android, hoặc bấm phím Return/Done (nếu không có
 * thì chạm vào `dismissArea`) trên iOS.
 */
export async function dismissKeyboard(
  screen: Screen,
  platform: MobilePlatform,
  dismissArea?: Locator,
  opts?: { androidSerial?: string },
): Promise<void> {
  if (!(await isVirtualKeyboardVisible(screen, platform, opts))) {
    return;
  }

  if (platform === 'android') {
    await screen.pressButton('BACK');
    return;
  }

  const keyButton = screen.getByRole('button', { name: IOS_KEYBOARD_CONFIRM_LABELS });
  if (await keyButton.exists()) {
    await keyButton.first().tap();
  } else if (dismissArea) {
    await dismissArea.tap();
  } else {
    throw new Error(
      'dismissKeyboard (iOS): no Return/Done key found on keyboard; pass a `dismissArea` locator',
    );
  }
}

/**
 * Gửi form từ ô đang nhập bằng phím xác nhận của bàn phím (`ENTER` trên Android, phím
 * `Return`/`Done`/`Go` trên iOS).
 */
export async function confirmKeyboard(screen: Screen, platform: MobilePlatform): Promise<void> {
  if (platform === 'android') {
    await screen.pressButton('ENTER');
    return;
  }
  const keyButton = screen.getByRole('button', { name: IOS_KEYBOARD_CONFIRM_LABELS });
  if (!(await keyButton.exists())) {
    throw new Error('confirmKeyboard (iOS): keyboard confirmation button is not visible');
  }
  await keyButton.first().tap();
}

/**
 * Chuẩn hoá chuỗi UI giữa Android và iOS: đưa Unicode tổ hợp (NFD trên iOS) về dạng dựng sẵn
 * (NFC trên Android), thay khoảng trắng không ngắt và gom khoảng trắng thừa để so sánh tiếng Việt chính xác.
 */
export function normalizeUiText(value: string): string {
  return value
    .normalize('NFC')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * Đọc chữ hiển thị chuẩn hoá cho cả Android và iOS theo thứ tự `text` → `label` → `value`
 * (StaticText trên iOS thường đặt chữ ở `label`), kèm chuẩn hoá Unicode NFC.
 */
export async function readElementText(screen: Screen, target: Locator): Promise<string> {
  const direct = await target.getText();
  if (direct) {
    return normalizeUiText(direct);
  }
  const rect = await target.boundingBox();
  for (const node of walkViewTree(await screen.viewTree())) {
    if (node.bounds && sameBounds(node.bounds, rect)) {
      return normalizeUiText(node.text || node.label || node.value || '');
    }
  }
  return '';
}

/**
 * Chạm phần tử kèm tuỳ chọn cuộn trước (`within`), tự đóng bàn phím nếu bị che khuất và chờ phần
 * tử kết quả (`expectVisible`). Tuyệt đối không tự chạm lại lần hai sau khi tap thành công để tránh
 * kích hoạt trùng thao tác tạo dữ liệu hoặc thanh toán.
 */
export async function tapElement(
  screen: Screen,
  platform: MobilePlatform,
  target: Locator,
  opts: TapOptions = {},
): Promise<void> {
  if (opts.within) {
    await scrollIntoBounds(screen, platform, target, { within: opts.within });
  }
  try {
    await target.tap({ timeout: opts.timeout });
  } catch (error) {
    if (
      !isLocatorError(error) ||
      !(await isVirtualKeyboardVisible(screen, platform, { androidSerial: opts.androidSerial }))
    ) {
      throw error;
    }
    await dismissKeyboard(screen, platform, undefined, { androidSerial: opts.androidSerial });
    await target.tap({ timeout: opts.timeout });
  }

  if (opts.expectVisible) {
    await opts.expectVisible.waitFor({ state: 'visible', timeout: opts.timeout });
  }
}

/**
 * Nhập văn bản vào ô điều khiển. Nếu bật `verify: true`, đối chiếu giá trị đọc lại sau khi chuẩn hoá
 * NFC và tuyệt đối không in chuỗi đã nhập vào thông báo lỗi.
 */
export async function fillElement(
  screen: Screen,
  platform: MobilePlatform,
  target: Locator,
  value: string,
  opts: FillOptions = {},
): Promise<void> {
  if (opts.within) {
    await scrollIntoBounds(screen, platform, target, { within: opts.within });
  }
  await target.fill(value, { timeout: opts.timeout });

  if (opts.verify) {
    const expected = normalizeUiText(value);
    const current = await readElementText(screen, target);
    if (current !== expected) {
      await target.fill(value, { timeout: opts.timeout });
      const retried = await readElementText(screen, target);
      if (retried !== expected) {
        throw new Error('fillElement: field value did not match expected input after retry');
      }
    }
  }

  if (opts.submit) {
    await confirmKeyboard(screen, platform);
  }
  if (opts.dismissKeyboard) {
    await dismissKeyboard(screen, platform, undefined, { androidSerial: opts.androidSerial });
  }
}

/**
 * Nhập thông tin nhạy cảm (mật khẩu, token, OTP) đồng thời che step title nội bộ của Mobilewright
 * thành `locator.fill("<redacted>")` và xoá sạch secret khỏi thông báo lỗi nếu phát sinh exception.
 */
export async function fillSensitiveElement(
  screen: Screen,
  platform: MobilePlatform,
  target: Locator,
  secret: string,
  opts: Omit<FillOptions, 'verify'> = {},
): Promise<void> {
  if (opts.within) {
    await scrollIntoBounds(screen, platform, target, { within: opts.within });
  }

  const originalStepFn = target._stepFn;
  target._stepFn = async (title, fn, location) => {
    const safeTitle = title.replace(
      /locator\.fill\([\s\S]*\)/,
      `locator.fill("${REDACTED_VALUE}")`,
    );
    return originalStepFn ? originalStepFn(safeTitle, fn, location) : fn();
  };

  try {
    await target.fill(secret, { timeout: opts.timeout });
  } catch (error) {
    if (secret && error instanceof Error && error.message.includes(secret)) {
      error.message = error.message.split(secret).join(REDACTED_VALUE);
    }
    throw error;
  } finally {
    target._stepFn = originalStepFn;
  }

  if (opts.submit) {
    await confirmKeyboard(screen, platform);
  }
  if (opts.dismissKeyboard) {
    await dismissKeyboard(screen, platform, undefined, { androidSerial: opts.androidSerial });
  }
}

/**
 * Quay lại màn trước bằng nút cứng `BACK` trên Android, hoặc bấm `backButton` / vuốt mép trái trên iOS.
 */
export async function navigateBack(
  screen: Screen,
  platform: MobilePlatform,
  backButton?: Locator,
): Promise<void> {
  if (platform === 'android') {
    await screen.pressButton('BACK');
    return;
  }
  if (backButton) {
    await backButton.tap();
    return;
  }
  await screen.swipe('right', { startX: 4, distance: 200, duration: 300 });
}

/**
 * Đăng ký xử lý hộp thoại bao quanh `trigger`: đăng ký trước khi trigger đối với native alert iOS,
 * dùng ID chuẩn hệ thống trên Android, hoặc bấm nút modal tuỳ biến của app khi khai báo `buttons`.
 */
export async function performWithDialog(
  screen: Screen,
  platform: MobilePlatform,
  decision: 'accept' | 'dismiss',
  trigger: () => Promise<unknown>,
  opts: DialogHandlingOptions = {},
): Promise<boolean> {
  const timeout = opts.timeout ?? 10_000;
  const customButton = opts.buttons?.[decision];

  if (customButton) {
    await trigger();
    const visible = await customButton.isVisible({ timeout });
    if (!visible) {
      if (opts.optional) {
        return false;
      }
      throw new Error(
        `performWithDialog: custom "${decision}" modal button not visible within ${timeout}ms`,
      );
    }
    await customButton.tap();
    return true;
  }

  if (platform === 'ios') {
    const waitDialog = screen.waitForEvent('dialog', { timeout }).catch((err: unknown) => {
      if (opts.optional) {
        return undefined;
      }
      throw new Error(
        `performWithDialog (iOS): native dialog did not appear within ${timeout}ms (${(err as Error)?.message ?? err})`,
      );
    });
    await trigger();
    const dialog = await waitDialog;
    if (!dialog) {
      return false;
    }
    if (decision === 'accept') {
      await dialog.accept();
    } else {
      await dialog.dismiss();
    }
    return true;
  }

  await trigger();
  const candidates = ANDROID_NATIVE_DIALOG_IDS[decision].map((id) => screen.getByTestId(id));
  const combined = candidates.slice(1).reduce((acc, item) => acc.or(item), candidates[0]);
  const visible = await combined.first().isVisible({ timeout });
  if (!visible) {
    if (opts.optional) {
      return false;
    }
    throw new Error(
      `performWithDialog (Android): native dialog did not appear within ${timeout}ms`,
    );
  }
  await combined.first().tap();
  return true;
}
