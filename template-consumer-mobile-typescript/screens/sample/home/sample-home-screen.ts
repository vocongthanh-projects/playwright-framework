import {
  BaseScreen,
  dynamicLocator,
  expect,
  role,
  testId,
  text,
} from '@ots/playwright-mobile-ts';
import { ConfirmSheet } from '../../../components/sample/home/confirm-sheet.js';

/**
 * Screen Object mẫu trung lập minh hoạ cách kế thừa `BaseScreen`, lồng `BaseMobileComponent`
 * và dùng `dynamicLocator` / `platformLocator` tách biệt Android–iOS mà không gắn selector sản phẩm thật.
 */
export class SampleHomeScreen extends BaseScreen {
  readonly title = text('Sample Mobile Application')(this.screen);

  readonly accountField = dynamicLocator(
    'sample.account_input',
    testId('sample-account-input'),
    role('textfield', { name: 'Account' }),
  )(this.screen);

  readonly passcodeField = testId('sample-passcode-input')(this.screen);

  readonly submitButton = this.platformLocator('sample.submit', {
    android: testId('sample-submit-android'),
    ios: role('button', { name: 'Continue' }),
  })(this.screen);

  readonly confirmSheet = new ConfirmSheet(
    this.screen,
    testId('sample-confirm-sheet')(this.screen),
    { platform: this.platform },
  );

  async waitUntilLoaded(): Promise<void> {
    await expect(this.title).toBeVisible();
  }

  async submitCredentials(account: string, passcode: string): Promise<void> {
    await this.fill(this.accountField, account, { verify: true });
    await this.fillSensitive(this.passcodeField, passcode);
    await this.tap(this.submitButton);
  }
}
