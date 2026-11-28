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
              name: '@ots/playwright-core-ts',
              message:
                'Specs must import { test, expect } from project root fixtures.ts; keep page helpers in pages/ or components/.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'CallExpression[callee.type="MemberExpression"][callee.property.name=/^(locator|getByRole|getByLabel|getByText|getByTestId|getByPlaceholder|getByAltText|getByTitle)$/]',
          message:
            'Do not declare raw selectors inside spec files (e.g. page.locator / this.page.getBy*). Move locators into Page/Component Objects under pages/ or components/.',
        },
      ],
    },
  },
  {
    ignores: ['node_modules', 'test-results', 'playwright-report', 'eslint.config.mjs'],
  },
);
