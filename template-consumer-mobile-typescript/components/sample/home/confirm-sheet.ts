import { BaseMobileComponent, testId } from '@ots/playwright-mobile-ts';

/**
 * Component hộp thoại xác nhận trên Mobile minh hoạ cách bọc `this.step` tiếng Việt.
 */
export class ConfirmSheet extends BaseMobileComponent {
  readonly confirmButton = testId('sample.confirm.accept')(this.root);

  async accept(): Promise<void> {
    await this.step('bấm nút xác nhận trên bảng chọn Mobile', async () => {
      await this.tap(this.confirmButton);
    });
  }
}
