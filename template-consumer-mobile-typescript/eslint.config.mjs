import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import playwright from 'eslint-plugin-playwright';

export default tseslint.config(
  eslint.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
    },
  },
  {
    files: ['tests/**/*.ts', 'workflows/**/*.ts'],
    ...playwright.configs['flat/recommended'],
    rules: {
      ...playwright.configs['flat/recommended'].rules,
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-conditional-in-test': 'error',
      'playwright/no-conditional-expect': 'error',
      'playwright/expect-expect': 'error',
      'playwright/no-focused-test': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@playwright/test',
              message:
                'Import { test, expect } from project root fixtures.ts instead of @playwright/test.',
            },
            {
              name: '@mobilewright/test',
              message:
                'Import { test, expect } from project root fixtures.ts instead of @mobilewright/test.',
            },
            {
              name: '@ots/playwright-mobile-ts',
              message:
                'Specs must import { test, expect } from project root fixtures.ts; keep screen helpers in screens/ or components/.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'CallExpression[callee.type="MemberExpression"][callee.property.name=/^(getByRole|getByLabel|getByText|getByTestId|getByPlaceholder|getByType|getByWebView)$/]',
          message:
            'Do not declare raw selectors inside spec files (e.g. screen.getBy* / this.screen.getBy*). Move locators into Screen/Component Objects under screens/ or components/.',
        },
      ],
    },
  },
  {
    ignores: [
      'node_modules',
      'test-results',
      'mobilewright-report',
      'playwright-report',
      '.mobile-state',
      'eslint.config.mjs',
      'scripts/**',
    ],
  },
);
