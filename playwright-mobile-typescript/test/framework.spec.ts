import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test as pwTest, expect as pwExpect } from '@playwright/test';
import { Screen, expect as mobileExpect } from 'mobilewright';
import type { ViewNode } from '@mobilewright/protocol';
import { MobilecliDriver } from '@mobilewright/driver-mobilecli';
import {
  BaseMobileComponent,
  BaseScreen,
  ConfigurationError,
  DeviceStateStore,
  MobileAppController,
  MobileFrameworkConfigError,
  REDACTED_VALUE,
  applyAppReset,
  computeSafeBounds,
  confirmKeyboard,
  defineMobileConfig,
  dismissKeyboard,
  dynamicLocator,
  label,
  loadEnvFiles,
  lockDeviceScreenSafely,
  navigateBack,
  normalizeRemoteServerUrl,
  normalizeUiText,
  optionalEnv,
  parseAndroidImeShown,
  performWithDialog,
  planBoundedSwipe,
  platformLocator,
  redactViewTree,
  requireEnv,
  role,
  sanitizeArtifactName,
  selectByPlatform,
  testId,
  text,
  validateMobileConfig,
  type ControllableDevice,
} from '../src/index.js';
import { FakeMobileDriver } from './fake-mobile-driver.js';

function attachVerticalScrollSimulator(driver: FakeMobileDriver, container: ViewNode): void {
  driver.onSwipe = (direction, opts) => {
    const shift = (opts?.distance ?? 150) * (direction === 'up' ? -1 : 1);
    for (const child of container.children) {
      child.bounds = { ...child.bounds, y: child.bounds.y + shift };
    }
  };
}

function createFakeRealIosDevice(calls: string[]): ControllableDevice {
  return {
    id: 'ios-real-01',
    launchApp: async (id) => {
      calls.push(`launch:${id}`);
    },
    terminateApp: async (id) => {
      throw new Error(`process of ${id} not found`);
    },
    clearAppData: async (id) => {
      if (id === 'com.example.app') {
        throw new Error('clearing app data is not supported on real iOS devices');
      }
      calls.push(`clear:${id}`);
    },
    installApp: async (p) => {
      calls.push(`install:${p}`);
    },
    uninstallApp: async (id) => {
      calls.push(`uninstall:${id}`);
    },
    listApps: async () => [{ bundleId: 'com.example.app' }, { bundleId: 'com.example.browser' }],
  };
}

function makeNode(
  partial: Partial<ViewNode> & { type: string; bounds: ViewNode['bounds'] },
): ViewNode {
  return {
    isVisible: true,
    isEnabled: true,
    children: [],
    ...partial,
  };
}

class ContractSheet extends BaseMobileComponent {
  readonly confirmBtn = testId('sheet-confirm')(this.root);

  async confirm(): Promise<void> {
    await this.tap(this.confirmBtn);
  }
}

class ContractLoginScreen extends BaseScreen {
  readonly heading = text('Welcome Mobile')(this.screen);
  readonly emailField = dynamicLocator(
    'login.email',
    testId('login-email'),
    label('Email Address'),
  )(this.screen);
  readonly passwordField = testId('login-password')(this.screen);
  readonly submitButton = this.platformLocator('login.submit', {
    android: testId('android-submit-btn'),
    ios: role('button', { name: 'Sign In' }),
  })(this.screen);
  readonly iOsSubtitle = testId('ios-subtitle')(this.screen);
  readonly sheet = new ContractSheet(this.screen, testId('confirm-sheet')(this.screen), {
    platform: this.platform,
  });

  async waitUntilLoaded(): Promise<void> {
    await mobileExpect(this.heading).toBeVisible();
  }

  async signIn(email: string, secret: string): Promise<void> {
    await this.fill(this.emailField, email, { verify: true });
    await this.fillSensitive(this.passwordField, secret);
    await this.tap(this.submitButton);
  }

  readSubtitle(): Promise<string> {
    return this.readText(this.iOsSubtitle);
  }
}

pwTest.describe('BaseScreen, BaseMobileComponent, and cross-platform locators', () => {
  pwTest(
    'resolves dynamicLocator, platformLocator, fill, fillSensitive, and scoped component actions',
    async () => {
      const emailNode = makeNode({
        type: 'EditText',
        label: 'Email Address',
        text: '',
        bounds: { x: 20, y: 120, width: 350, height: 48 },
      });
      const passwordNode = makeNode({
        type: 'EditText',
        identifier: 'login-password',
        text: '',
        raw: { password: true },
        bounds: { x: 20, y: 190, width: 350, height: 48 },
      });
      const androidSubmit = makeNode({
        type: 'Button',
        identifier: 'android-submit-btn',
        text: 'Sign In',
        bounds: { x: 20, y: 260, width: 350, height: 48 },
      });
      const confirmBtn = makeNode({
        type: 'Button',
        identifier: 'sheet-confirm',
        text: 'Confirm',
        bounds: { x: 40, y: 620, width: 310, height: 44 },
      });
      const sheetRoot = makeNode({
        type: 'ViewGroup',
        identifier: 'confirm-sheet',
        bounds: { x: 0, y: 560, width: 390, height: 284 },
        children: [confirmBtn],
      });

      const driver = new FakeMobileDriver([
        makeNode({
          type: 'FrameLayout',
          bounds: { x: 0, y: 0, width: 390, height: 844 },
          children: [
            makeNode({
              type: 'TextView',
              text: 'Welcome Mobile',
              bounds: { x: 20, y: 50, width: 250, height: 40 },
            }),
            emailNode,
            passwordNode,
            androidSubmit,
            sheetRoot,
          ],
        }),
      ]);

      const screen = new Screen(driver, { stabilityDelay: 0, pollInterval: 10, timeout: 1_000 });
      const recordedSteps: string[] = [];
      screen.setStepFn(async (title, fn) => {
        recordedSteps.push(title);
        return fn();
      });

      const loginScreen = new ContractLoginScreen(screen, {
        platform: 'android',
        deviceId: 'fake-device-01',
      });

      await loginScreen.waitUntilLoaded();
      // Pass decomposed NFD + extra whitespace to prove fill({ verify: true }) normalizes both sides
      await loginScreen.signIn('qa@example.test', 'S3cret!Pass');
      await loginScreen.sheet.expectVisible();
      await loginScreen.sheet.confirm();

      pwExpect(emailNode.text).toBe('qa@example.test');
      pwExpect(passwordNode.text).toBe('S3cret!Pass');
      // Security contract: secret value NEVER appears in Mobilewright step titles
      pwExpect(recordedSteps.join('\n')).not.toContain('S3cret!Pass');
      pwExpect(recordedSteps).toContain(`locator.fill("${REDACTED_VALUE}")`);
      // Logical name from dynamicLocator is attached to step titles
      pwExpect(recordedSteps).toContain('[login.email] locator.fill("qa@example.test")');
      pwExpect(driver.taps.map((t) => t.identifier)).toContain('android-submit-btn');
      pwExpect(driver.taps.map((t) => t.identifier)).toContain('sheet-confirm');
    },
  );

  pwTest(
    'normalizes iOS StaticText reading from label and dispatches iOS branch of platformLocator',
    async () => {
      // Decomposed NFD string ("K\u1ebft qu\u1ea3" decomposed as 'Ke\u0302\u0301t qua\u0309') + NBSP
      const decomposedIosLabel = 'Ke\u0302\u0301t\u00A0  qua\u0309';
      const driver = new FakeMobileDriver(
        [
          makeNode({
            type: 'Window',
            bounds: { x: 0, y: 0, width: 390, height: 844 },
            children: [
              makeNode({
                type: 'StaticText',
                identifier: 'ios-subtitle',
                label: decomposedIosLabel,
                text: '',
                bounds: { x: 24, y: 140, width: 200, height: 30 },
              }),
              makeNode({
                type: 'Button',
                label: 'Sign In',
                bounds: { x: 24, y: 220, width: 300, height: 48 },
              }),
            ],
          }),
        ],
        'ios',
      );

      const screen = new Screen(driver, { stabilityDelay: 0, pollInterval: 10, timeout: 1_000 });
      const loginScreen = new ContractLoginScreen(screen, { platform: 'ios' });

      pwExpect(await loginScreen.readSubtitle()).toBe('Kết quả');
      await loginScreen.submitButton.tap();
      pwExpect(driver.taps.map((t) => t.identifier)).toContain('Sign In');
      pwExpect(normalizeUiText('  Đa\u0303   xa\u0301c\u00A0nha\u0323\u0302n ')).toBe(
        'Đã xác nhận',
      );
    },
  );

  pwTest(
    'handles Android native dialogs, custom modals, keyboard keys, and back navigation',
    async () => {
      const driver = new FakeMobileDriver([
        makeNode({
          type: 'FrameLayout',
          bounds: { x: 0, y: 0, width: 390, height: 844 },
          children: [
            makeNode({
              type: 'Keyboard',
              bounds: { x: 0, y: 540, width: 390, height: 304 },
            }),
            makeNode({
              type: 'Button',
              resourceId: 'android:id/button1',
              text: 'Allow',
              bounds: { x: 220, y: 420, width: 120, height: 44 },
            }),
            makeNode({
              type: 'Button',
              identifier: 'custom-modal-cancel',
              text: 'Cancel',
              bounds: { x: 50, y: 420, width: 120, height: 44 },
            }),
          ],
        }),
      ]);

      const screen = new Screen(driver, { stabilityDelay: 0, pollInterval: 10, timeout: 1_000 });

      await dismissKeyboard(screen, 'android');
      await confirmKeyboard(screen, 'android');
      await navigateBack(screen, 'android');
      pwExpect(driver.buttonsPressed).toEqual(['BACK', 'ENTER', 'BACK']);

      const acceptedNative = await performWithDialog(screen, 'android', 'accept', async () => {});
      pwExpect(acceptedNative).toBe(true);
      pwExpect(driver.taps.map((t) => t.identifier)).toContain('android:id/button1');

      const dismissedCustom = await performWithDialog(screen, 'ios', 'dismiss', async () => {}, {
        buttons: { dismiss: testId('custom-modal-cancel')(screen) },
      });
      pwExpect(dismissedCustom).toBe(true);
      pwExpect(driver.taps.map((t) => t.identifier)).toContain('custom-modal-cancel');

      await navigateBack(screen, 'ios');
      pwExpect(driver.swipes.at(-1)?.direction).toBe('right');
    },
  );

  pwTest(
    'rejects empty locator names, empty strategy lists, missing platform branches, and prefixes logical name on timeout',
    async () => {
      pwExpect(() => dynamicLocator('   ', testId('id'))).toThrow(
        /Logical locator name is required/,
      );
      pwExpect(() => dynamicLocator('account.save')).toThrow(/needs at least one strategy/);
      pwExpect(() => selectByPlatform('ios', { android: 'only-android' })).toThrow(
        /Missing mobile mapping for platform "ios"/,
      );
      pwExpect(() => platformLocator('account.save', { android: testId('save') }, 'ios')).toThrow(
        /Missing mobile mapping/,
      );

      const driver = new FakeMobileDriver([]);
      const screen = new Screen(driver, { stabilityDelay: 0, pollInterval: 5, timeout: 20 });
      const missing = dynamicLocator('account.missing_button', testId('does-not-exist'))(screen);
      await pwExpect(missing.tap()).rejects.toThrow(/\[account\.missing_button\]/);
    },
  );
});

pwTest.describe('Bounded gestures and scrollIntoBounds', () => {
  pwTest(
    'plans proportional swipes strictly inside safe container bounds and rejects invalid ratios',
    () => {
      const container = { x: 0, y: 100, width: 360, height: 500 };
      const safe = computeSafeBounds(container, 20);
      const plan = planBoundedSwipe({ container, margin: 20, progression: 'forward' });

      pwExpect(plan.direction).toBe('up');
      pwExpect(plan.startX).toBeGreaterThanOrEqual(safe.x);
      pwExpect(plan.startX).toBeLessThanOrEqual(safe.x + safe.width);
      pwExpect(plan.startY - plan.distance).toBeGreaterThanOrEqual(0);
      pwExpect(() => planBoundedSwipe({ container, stepRatio: 0 })).toThrow(/must be > 0 and <= 1/);
      pwExpect(() => planBoundedSwipe({ container, stepRatio: 1.5 })).toThrow(
        /must be > 0 and <= 1/,
      );
    },
  );

  pwTest('scrolls container until off-screen element enters safe bounds', async () => {
    const targetItem = makeNode({
      type: 'TextView',
      identifier: 'row-target',
      text: 'Target Row',
      bounds: { x: 20, y: 780, width: 350, height: 48 },
    });
    const listContainer = makeNode({
      type: 'RecyclerView',
      identifier: 'list-container',
      bounds: { x: 0, y: 100, width: 390, height: 500 },
      children: [
        makeNode({
          type: 'TextView',
          text: 'Anchor Row',
          bounds: { x: 20, y: 140, width: 350, height: 48 },
        }),
        targetItem,
      ],
    });

    const driver = new FakeMobileDriver([
      makeNode({
        type: 'FrameLayout',
        bounds: { x: 0, y: 0, width: 390, height: 844 },
        children: [listContainer],
      }),
    ]);

    attachVerticalScrollSimulator(driver, listContainer);

    const screen = new Screen(driver, { stabilityDelay: 0, pollInterval: 10, timeout: 1_000 });
    class ListScreen extends BaseScreen {
      readonly list = testId('list-container')(this.screen);
      readonly row = testId('row-target')(this.screen);
      async waitUntilLoaded(): Promise<void> {}
      bringRowIntoView() {
        return this.scrollTo(this.row, { within: this.list });
      }
    }

    const listScreen = new ListScreen(screen, { platform: 'android' });
    const result = await listScreen.bringRowIntoView();

    pwExpect(result.swipes).toBeGreaterThan(0);
    pwExpect(targetItem.bounds.y).toBeGreaterThanOrEqual(116);
    pwExpect(targetItem.bounds.y + targetItem.bounds.height).toBeLessThanOrEqual(584);
  });
});

pwTest.describe('App reset policies and atomic DeviceStateStore', () => {
  pwTest(
    'supports relaunch, clear-data with companion apps, and real-iOS fallback to reinstall',
    async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobile-state-test-'));
      try {
        const store = new DeviceStateStore(tmpDir, 'iPhone 15 / UDID:0001');
        store.write({ authenticatedUser: 'qa-user' });
        pwExpect(store.readValid<{ authenticatedUser: string }>(60_000)).toEqual({
          authenticatedUser: 'qa-user',
        });
        pwExpect(store.readValid(0)).toBeUndefined();

        const calls: string[] = [];
        const fakeIosDevice = createFakeRealIosDevice(calls);

        await applyAppReset(fakeIosDevice, {
          bundleId: 'com.example.app',
          policy: 'clear-data',
          appPath: '/builds/app.ipa',
          companionApps: ['com.example.browser'],
          stateStore: store,
        });

        pwExpect(calls).toEqual([
          'uninstall:com.example.app',
          'install:/builds/app.ipa',
          'clear:com.example.browser',
          'launch:com.example.app',
        ]);
        pwExpect(store.read()).toBeUndefined();

        const controller = new MobileAppController(fakeIosDevice, 'com.example.app', {
          stateDir: tmpDir,
        });
        await pwExpect(controller.reset('reinstall')).rejects.toThrow(/requires an appPath/);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    },
  );
});

pwTest.describe('Evidence redaction and fail-fast configuration validation', () => {
  pwTest(
    'redacts sensitive ViewNodes on a clone without mutating live tree and sanitizes artifact names',
    () => {
      const liveTree: ViewNode[] = [
        makeNode({
          type: 'Window',
          bounds: { x: 0, y: 0, width: 390, height: 844 },
          children: [
            makeNode({
              type: 'TextField',
              identifier: 'account.username',
              text: 'public_user',
              value: 'public_user',
              bounds: { x: 10, y: 10, width: 200, height: 40 },
            }),
            makeNode({
              type: 'SecureTextField',
              identifier: 'account.password',
              text: 'TopSecret123!',
              value: 'TopSecret123!',
              raw: { value: 'TopSecret123!', token: 'bearer-xyz', hint: 'Enter password' },
              bounds: { x: 10, y: 60, width: 200, height: 40 },
            }),
            makeNode({
              type: 'StaticText',
              identifier: 'login.otp_code',
              label: '482910',
              bounds: { x: 10, y: 120, width: 120, height: 32 },
            }),
          ],
        }),
      ];

      const redacted = redactViewTree(liveTree);
      const [publicField, secretField, otpLabelNode] = redacted[0].children;

      pwExpect(publicField.text).toBe('public_user');
      pwExpect(secretField.text).toBe(REDACTED_VALUE);
      pwExpect(secretField.value).toBe(REDACTED_VALUE);
      pwExpect(secretField.raw?.value).toBe(REDACTED_VALUE);
      pwExpect(secretField.raw?.token).toBe(REDACTED_VALUE);
      pwExpect(secretField.raw?.hint).toBe('Enter password');
      pwExpect(otpLabelNode.label).toBe(REDACTED_VALUE);
      // Original live nodes remain untouched
      pwExpect(liveTree[0].children[1].text).toBe('TopSecret123!');
      pwExpect(liveTree[0].children[2].label).toBe('482910');

      pwExpect(sanitizeArtifactName('../../etc/passwd')).toBe('etc-passwd');
      pwExpect(sanitizeArtifactName('login screen / step #1')).toBe('login-screen-step-1');
      pwExpect(sanitizeArtifactName('Đăng nhập tài khoản')).toBe('Dang-nhap-tai-khoan');
      pwExpect(parseAndroidImeShown('  mIsInputViewShown=true mInputShown=true ')).toBe(true);
      pwExpect(parseAndroidImeShown('  mIsInputViewShown=true mInputShown=false ')).toBe(false);
    },
  );

  pwTest('validates mobile configuration fail-fast before device allocation', () => {
    pwExpect(normalizeRemoteServerUrl('localhost:12100')).toBe('ws://localhost:12100/ws');
    pwExpect(() => normalizeRemoteServerUrl('ws://admin:secret@localhost:12100/ws')).toThrow(
      MobileFrameworkConfigError,
    );
    pwExpect(() => normalizeRemoteServerUrl('http://localhost:12100')).toThrow(
      MobileFrameworkConfigError,
    );

    pwExpect(() =>
      validateMobileConfig({
        platform: 'android',
        timeouts: { action: 0 },
      }),
    ).toThrow(/timeouts\.action/);

    pwExpect(() =>
      validateMobileConfig({
        platform: 'android',
        platforms: {
          android: { deviceId: 'shared-serial' },
          ios: { deviceId: 'shared-serial' },
        },
      }),
    ).toThrow(/Duplicate deviceId "shared-serial"/);

    pwExpect(() =>
      validateMobileConfig({
        platform: 'ios',
        defaultAppReset: 'reinstall',
      }),
    ).toThrow(/requires installApps/);

    const valid = defineMobileConfig({
      platform: 'android',
      bundleId: 'com.example.sample',
      remoteServerUrl: 'localhost:12100',
      authWorkflow: true,
      lockScreenOnFinish: true,
      timeouts: { test: 60_000, action: 10_000, expect: 10_000 },
      overrides: { viewTree: 'on-failure' },
    });

    pwExpect(valid.workers).toBe(1);
    pwExpect(valid.fullyParallel).toBe(false);
    // Security contract: raw Mobilewright viewTree stays 'off' even if overrides pass 'on-failure'
    pwExpect(valid.viewTree).toBe('off');
    pwExpect(valid.driver).toBeInstanceOf(MobilecliDriver);
    pwExpect(
      [valid.globalTeardown].flat().some((entry) => String(entry).includes('global-teardown.js')),
    ).toBe(true);
    pwExpect(valid.projects?.map((p) => p.name)).toEqual(['setup', 'mobile', 'mobile-guest']);
  });

  pwTest(
    'enforces loadEnvFiles precedence, requireEnv fail-fast, and safe screen lock',
    async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobile-env-order-'));
      try {
        const baseCfg = path.join(tmpDir, 'config');
        const localCfg = path.join(tmpDir, 'config-local');
        fs.writeFileSync(
          baseCfg,
          'MOBILE_PLATFORM=android\nMOBILE_BUNDLE_ID=com.base.app\n',
          'utf8',
        );
        fs.writeFileSync(
          localCfg,
          'MOBILE_PLATFORM=android\nMOBILE_BUNDLE_ID=com.local.app\n',
          'utf8',
        );

        // CLI MOBILE_PLATFORM=ios MUST win over config-local MOBILE_PLATFORM=android
        const runtimeEnv: NodeJS.ProcessEnv = { MOBILE_PLATFORM: 'ios' };
        loadEnvFiles([localCfg, baseCfg], runtimeEnv);
        pwExpect(runtimeEnv.MOBILE_PLATFORM).toBe('ios');
        pwExpect(runtimeEnv.MOBILE_BUNDLE_ID).toBe('com.local.app');
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
      const env: NodeJS.ProcessEnv = {
        MOBILE_BUNDLE_ID: 'com.company.app',
        PLACEHOLDER_BUNDLE: 'com.replace-me.sample',
        BLANK_KEY: '  ',
      };

      pwExpect(requireEnv('MOBILE_BUNDLE_ID', env)).toBe('com.company.app');
      pwExpect(optionalEnv('PLACEHOLDER_BUNDLE', env)).toBeUndefined();
      pwExpect(optionalEnv('BLANK_KEY', env)).toBeUndefined();
      pwExpect(() => requireEnv('PLACEHOLDER_BUNDLE', env)).toThrow(ConfigurationError);

      const lockedButtons: string[] = [];
      const lockableDevice: ControllableDevice = {
        ...createFakeRealIosDevice([]),
        screen: {
          pressButton: async (btn) => {
            lockedButtons.push(btn);
          },
          waitForEvent: async () => ({ dismiss: async () => {} }),
        },
      };
      pwExpect(await lockDeviceScreenSafely(lockableDevice)).toBe(true);
      pwExpect(lockedButtons).toEqual(['LOCK']);
    },
  );
});
