import { BaseMobileComponent, testId } from '@ots/playwright-mobile-ts';

export class ConfirmSheet extends BaseMobileComponent {
  readonly confirmButton = testId('sample.confirm.accept')(this.root);

  async accept(): Promise<void> {
    await this.tap(this.confirmButton);
  }
}
