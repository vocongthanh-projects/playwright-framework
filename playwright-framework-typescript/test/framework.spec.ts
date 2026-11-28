import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '../src/fixtures';
import { BasePage } from '../src/base-page';
import {
  ConfigurationError,
  loadEnvFiles,
  normalizeUiText,
  optionalEnv,
  requireEnv,
} from '../src/env';
import { role, testId, dynamicLocator } from '../src/locators';
import { isStorageStateValid, saveStorageStateAtomically } from '../src/storage-state';

/**
 * Contract test for the framework itself — proves BasePage navigation and the locator
 * strategy helpers resolve correctly. Runs against a self-contained data: URL, never a
 * real product, so it stays a framework contract test rather than an application test.
 */
class ContractPage extends BasePage {
  readonly heading = role('heading', { name: 'Framework contract' })(this.page);
  readonly marker = testId('marker')(this.page);
}

test('BasePage and locator helpers resolve against a static document', async ({ page }) => {
  const html = 'data:text/html,<h1>Framework contract</h1><div data-testid="marker">ok</div>';
  const contractPage = new ContractPage(page);

  await contractPage.goto(html);

  await expect(contractPage.heading).toBeVisible();
  await expect(contractPage.marker).toHaveText('ok');
});

test('dynamicLocator matches the available candidate in its locator union', async ({ page }) => {
  // Only the role candidate matches, so the union resolves to one element.
  const html = 'data:text/html,<button aria-label="Save">Save</button>';
  const save = dynamicLocator(
    'actions.save',
    testId('save-button'),
    role('button', { name: 'Save' }),
  )(page);

  await page.goto(html);

  await expect(save).toBeVisible();
});

test('dynamicLocator rejects an empty strategy list', () => {
  expect(() => dynamicLocator('actions.save')).toThrow(/needs at least one strategy/);
});

test('requireEnv and optionalEnv reject blank values and template placeholders', () => {
  const sampleEnv: NodeJS.ProcessEnv = {
    BASE_URL: 'https://staging.internal.example',
    EMPTY_VAR: '   ',
    PLACEHOLDER_URL: 'https://replace-me-with-app-url.example',
    PLACEHOLDER_TOKEN: 'REPLACE_ME_WITH_TOKEN',
  };

  expect(requireEnv('BASE_URL', sampleEnv)).toBe('https://staging.internal.example');
  expect(optionalEnv('EMPTY_VAR', sampleEnv)).toBeUndefined();
  expect(optionalEnv('PLACEHOLDER_URL', sampleEnv)).toBeUndefined();
  expect(() => requireEnv('MISSING_VAR', sampleEnv)).toThrow(ConfigurationError);
  expect(() => requireEnv('PLACEHOLDER_TOKEN', sampleEnv)).toThrow(
    /Missing required configuration "PLACEHOLDER_TOKEN"/,
  );
  expect(normalizeUiText('  Đa\u0303\u00A0  lưu  ')).toBe('Đã lưu');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-env-order-'));
  try {
    const baseFile = path.join(tmpDir, 'config');
    const localFile = path.join(tmpDir, 'config-local');
    fs.writeFileSync(baseFile, 'TARGET_ENV=base\nONLY_BASE=from-base\n', 'utf8');
    fs.writeFileSync(localFile, 'TARGET_ENV=local\nCLI_OVERRIDE=from-local\n', 'utf8');

    const targetEnv: NodeJS.ProcessEnv = { CLI_OVERRIDE: 'from-cli' };
    loadEnvFiles([localFile, baseFile], targetEnv);

    expect(targetEnv.CLI_OVERRIDE).toBe('from-cli');
    expect(targetEnv.TARGET_ENV).toBe('local');
    expect(targetEnv.ONLY_BASE).toBe('from-base');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('saveStorageStateAtomically and isStorageStateValid enforce TTL and non-empty session', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-storage-state-'));
  try {
    const stateFile = path.join(tmpDir, 'session.json');
    expect(isStorageStateValid(stateFile, 60_000)).toBe(false);

    await saveStorageStateAtomically(
      {
        storageState: async () => ({
          cookies: [
            {
              name: 'sid',
              value: 'token-123',
              domain: 'example.test',
              path: '/',
              expires: -1,
              httpOnly: true,
              secure: true,
              sameSite: 'Lax' as const,
            },
          ],
          origins: [],
        }),
      },
      stateFile,
    );

    expect(isStorageStateValid(stateFile, 60_000)).toBe(true);
    expect(isStorageStateValid(stateFile, 0)).toBe(false);

    const emptyFile = path.join(tmpDir, 'empty.json');
    await saveStorageStateAtomically(
      { storageState: async () => ({ cookies: [], origins: [] }) },
      emptyFile,
    );
    expect(isStorageStateValid(emptyFile, 60_000)).toBe(false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
