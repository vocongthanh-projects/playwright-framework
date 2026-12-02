import { test as base, expect, type Page } from '@playwright/test';
import type { BaseUiObject } from './base-page';
import { attachLog } from './logger';

export type PageConstructor<T extends BaseUiObject> = new (page: Page) => T;

export interface CoreWebFixtures {
  /** Instantiates a consumer `BasePage` or `BaseComponent` bound to the current test's `Page`. */
  createPage: <T extends BaseUiObject>(ctor: PageConstructor<T>) => T;
  /** Automatically attaches buffered redacted `run.log` lines at test teardown. */
  capturedLog: void;
}

/**
 * Single runner seam for all Web TypeScript consumer projects.
 * Consumer projects MUST extend `test` from `@ots/playwright-core-ts` rather than
 * importing directly from `@playwright/test`, inheriting `createPage`, per-test
 * redacted log attachment, and future cross-cutting lifecycle hooks automatically.
 */
export const test = base.extend<CoreWebFixtures>({
  createPage: async ({ page }, use) => {
    await use(<T extends BaseUiObject>(Ctor: PageConstructor<T>) => new Ctor(page));
  },
  capturedLog: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use, testInfo) => {
      await use();
      await attachLog(testInfo);
    },
    { auto: true },
  ],
});

export { expect };
