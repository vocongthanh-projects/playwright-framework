import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '../src/fixtures';
import { BaseComponent, BasePage } from '../src/base-page';
import { BaseApiClient, createApiFixture, resolveApiProxy } from '../src/api';
import { logger, redactLogText } from '../src/logger';
import { auditConsumerSourceStandards } from '../src/standards-guard';
import { step } from '../src/step';
import { pollUntil } from '../src/wait';
import { standardReporters } from '../src/reporting';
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

class SampleDialogComponent extends BaseComponent {
  readonly confirmBtn = role('button', { name: 'Confirm' })(this.page);

  async confirm(): Promise<void> {
    await this.step('xác nhận hộp thoại', async () => {
      await this.clickWhenReady(this.confirmBtn);
    });
  }
}

test('BaseComponent and step wrapper execute nested reporter steps cleanly', async ({ page }) => {
  const html =
    'data:text/html,<button onclick="document.body.dataset.confirmed=\'yes\'">Confirm</button>';
  await page.goto(html);

  const dialog = new SampleDialogComponent(page);
  await step('step 1 — bấm nút xác nhận trên dialog', async () => {
    await dialog.confirm();
  });

  await expect(page.locator('body')).toHaveAttribute('data-confirmed', 'yes');
});

test('createPage, redactLogText, resolveApiProxy, pollUntil, BaseApiClient, and standards guard work end-to-end', async ({
  createPage,
}) => {
  // 1. createPage instantiates BasePage subclasses cleanly
  const html = 'data:text/html,<h1>Framework contract</h1><div data-testid="marker">ok</div>';
  const contractPage = createPage(ContractPage);
  await contractPage.goto(html);
  await expect(contractPage.heading).toBeVisible();

  // 2. redactLogText scrubs tokens, passwords, and embedded URI credentials
  logger.info('Authorization=Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');
  expect(
    redactLogText(
      'Bearer secretToken123456 password=MyPass! https://admin:SuperSecret@db.example/app',
    ),
  ).toBe('Bearer <redacted> password=<redacted> https://admin:<redacted>@db.example/app');

  // 3. resolveApiProxy honors precedence and explicit off/false
  expect(
    resolveApiProxy(undefined, {
      API_PROXY: 'http://proxy-a:8080',
      HTTPS_PROXY: 'http://proxy-b:8080',
      NO_PROXY: 'localhost,127.0.0.1',
    }),
  ).toEqual({ server: 'http://proxy-a:8080', bypass: 'localhost,127.0.0.1' });
  expect(resolveApiProxy(false, { API_PROXY: 'http://proxy-a:8080' })).toBeUndefined();
  expect(resolveApiProxy(undefined, { API_PROXY: 'off' })).toBeUndefined();

  // 4. pollUntil resolves as soon as predicate matches
  let attempts = 0;
  const settled = await pollUntil(
    async () => {
      attempts += 1;
      return attempts;
    },
    (n) => n >= 3,
    { timeout: 2_000, interval: 20, message: 'counter reaches 3' },
  );
  expect(settled).toBe(3);

  // 5. BaseApiClient + local in-process HTTP server verifies Origin/Authorization headers
  class ItemsClient extends BaseApiClient {
    protected override readonly basePath = '/v1/items';
    async createItem(name: string): Promise<{ id: string; origin: string; auth: string }> {
      return this.json('post', '', { data: { name } });
    }
  }

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });
    req.on('end', () => {
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { name: string };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: parsed.name,
          origin: req.headers.origin,
          auth: req.headers.authorization,
        }),
      );
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as import('node:net').AddressInfo;

  try {
    expect(typeof createApiFixture).toBe('function');
    const pwReq = await (await import('@playwright/test')).request.newContext({
      baseURL: `http://127.0.0.1:${port}`,
      extraHTTPHeaders: { Origin: 'https://portal.example' },
    });
    try {
      const client = new ItemsClient(pwReq, 'tok-xyz');
      const created = await client.createItem('alpha');
      expect(created).toEqual({
        id: 'alpha',
        origin: 'https://portal.example',
        auth: 'Bearer tok-xyz',
      });
    } finally {
      await pwReq.dispose();
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // 6. auditConsumerSourceStandards catches inline selectors, runner imports, missing steps, and fixed waits
  const tmpConsumer = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-standards-guard-'));
  try {
    fs.mkdirSync(path.join(tmpConsumer, 'tests'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpConsumer, 'tests', 'bad.spec.ts'),
      `import { test } from '@playwright/test';\ntest('bad', async ({ page }) => {\n  await page.getByText('x').click();\n  await page.waitForTimeout(500);\n  await page.waitForURL('/home', { timeout: 15000 });\n});\n`,
      'utf-8',
    );
    const violations = auditConsumerSourceStandards({ projectRoot: tmpConsumer });
    expect(violations.map((v) => v.rule).sort()).toEqual([
      'missing-step-comment-in-spec',
      'no-direct-runner-import-in-spec',
      'no-fixed-wait-timeout',
      'no-hardcoded-timeout-override',
      'no-inline-selector-in-spec',
    ]);
  } finally {
    fs.rmSync(tmpConsumer, { recursive: true, force: true });
  }

  // 7. BasePage.gotoUntilReady recovers automatically via reload and fails clearly after maxReloads
  let flakyHits = 0;
  const flakyServer = http.createServer((req, res) => {
    if (req.url === '/flaky') {
      flakyHits += 1;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(flakyHits >= 3 ? '<h1 id="ready">Loaded</h1>' : '<div id="spinner">Loading...</div>');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<div id="hung">Forever spinning...</div>');
  });
  await new Promise<void>((resolve) => flakyServer.listen(0, '127.0.0.1', resolve));
  const flakyPort = (flakyServer.address() as import('node:net').AddressInfo).port;

  try {
    class FlakyAppPage extends BasePage {
      readonly readyHeading = this.page.locator('#ready');
    }
    const flakyPage = createPage(FlakyAppPage);
    await flakyPage.gotoUntilReady(`http://127.0.0.1:${flakyPort}/flaky`, {
      readyCheck: async () => {
        if ((await flakyPage.readyHeading.count()) === 0) {
          throw new Error('Not ready yet');
        }
      },
      maxReloads: 3,
    });
    expect(flakyHits).toBe(3);

    await expect(
      flakyPage.gotoUntilReady(`http://127.0.0.1:${flakyPort}/always-hung`, {
        readyCheck: async () => {
          if ((await flakyPage.readyHeading.count()) === 0) {
            throw new Error('Still spinning');
          }
        },
        maxReloads: 2,
      }),
    ).rejects.toThrow(/\[NAVIGATION_TIMEOUT_AFTER_RELOADS\]/);
  } finally {
    await new Promise<void>((resolve) => flakyServer.close(() => resolve()));
  }
});

test('standardReporters emits list, html, json, junit outputs under the report directory', async () => {
  const reporters = standardReporters({ reportDir: 'out-report' });
  const names = reporters.map(([name]) => name);
  expect(names).toEqual(expect.arrayContaining(['list', 'html', 'json', 'junit']));
  const junit = reporters.find(([name]) => name === 'junit');
  expect(junit?.[1]).toEqual({ outputFile: 'out-report/junit.xml' });
});
