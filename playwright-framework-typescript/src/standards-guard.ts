import fs from 'node:fs';
import path from 'node:path';

export interface ConsumerStandardsOptions {
  /** Root directory of the consumer project. */
  projectRoot: string;
  /** Relative test directories to inspect (default: `['tests', 'workflows']`). */
  specDirs?: string[];
  /** Relative UI object directories to inspect for forbidden waits (default: `['pages', 'screens', 'components']`). */
  uiObjectDirs?: string[];
}

export interface StandardsViolation {
  rule:
    | 'no-inline-selector-in-spec'
    | 'no-direct-runner-import-in-spec'
    | 'missing-step-comment-in-spec'
    | 'no-fixed-wait-timeout'
    | 'no-hardcoded-timeout-override';
  file: string;
  line: number;
  detail: string;
}

const INLINE_SELECTOR_RE =
  /\b(?:page|screen|frame|Element)\s*\.\s*(?:locator|getByRole|getByText|getByLabel|getByPlaceholder|getByAltText|getByTitle|getByTestId)\s*\(/;
const DIRECT_RUNNER_IMPORT_RE =
  /^\s*import\s+(?!type\b)[^;]*from\s+['"](?:@playwright\/test|@mobilewright\/test)['"]/;
const FIXED_WAIT_RE = /\.\s*waitForTimeout\s*\(/;
const HARDCODED_TIMEOUT_OVERRIDE_RE =
  /\.\s*(?:goto|reload|waitForURL|waitForLoadState|waitFor|toBeVisible|toBeHidden|toBeEnabled|toHaveURL|toContainText|toHaveText|click|fill)\s*\([^{;\n]*\{\s*(?:[^{}]*,\s*)?timeout\s*:\s*\d/;
const STEP_ONE_COMMENT_RE = /\/\/\s*step\s+1\s*[—–-]/;

function walkTsFiles(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      results.push(full);
    }
  }
  return results.sort();
}

function stripCommentsPreservingLines(source: string): string {
  const withoutBlock = source.replace(/\/\*[\s\S]*?\*\//g, (match) =>
    '\n'.repeat(match.split('\n').length - 1),
  );
  return withoutBlock.replace(/^\s*\/\/.*$/gm, '');
}

/**
 * Fast, zero-browser static architecture & FLI standards analyzer for consumer projects.
 * Detects inline selectors in specs, direct `@playwright/test` value imports in specs,
 * missing `// step 1 — "..."` comments, and forbidden `waitForTimeout(...)` calls.
 */
export function auditConsumerSourceStandards(
  options: ConsumerStandardsOptions,
): StandardsViolation[] {
  const specDirs = options.specDirs ?? ['tests', 'workflows'];
  const uiObjectDirs = options.uiObjectDirs ?? ['pages', 'screens', 'components'];
  const violations: StandardsViolation[] = [];

  for (const relDir of specDirs) {
    for (const fullPath of walkTsFiles(path.join(options.projectRoot, relDir))) {
      const relFile = path.relative(options.projectRoot, fullPath).split(path.sep).join('/');
      const raw = fs.readFileSync(fullPath, 'utf-8');
      const codeOnly = stripCommentsPreservingLines(raw);
      const lines = codeOnly.split('\n');

      const isExecutableSpec =
        relFile.endsWith('.spec.ts') || relFile.endsWith('.setup.ts');

      if (isExecutableSpec && !STEP_ONE_COMMENT_RE.test(raw)) {
        violations.push({
          rule: 'missing-step-comment-in-spec',
          file: relFile,
          line: 1,
          detail: 'Spec file must include Vietnamese step comments starting with `// step 1 — "..."`',
        });
      }

      lines.forEach((lineText, idx) => {
        const lineNo = idx + 1;
        if (DIRECT_RUNNER_IMPORT_RE.test(lineText)) {
          violations.push({
            rule: 'no-direct-runner-import-in-spec',
            file: relFile,
            line: lineNo,
            detail: 'Import `{ test, expect }` from the consumer root `fixtures.ts`, not directly from runner packages',
          });
        }
        if (INLINE_SELECTOR_RE.test(lineText)) {
          violations.push({
            rule: 'no-inline-selector-in-spec',
            file: relFile,
            line: lineNo,
            detail: 'Move raw locator calls into Page/Screen/Component classes',
          });
        }
        if (FIXED_WAIT_RE.test(lineText)) {
          violations.push({
            rule: 'no-fixed-wait-timeout',
            file: relFile,
            line: lineNo,
            detail: 'Replace `waitForTimeout` with auto-retrying assertions or bounded condition waits',
          });
        }
        if (HARDCODED_TIMEOUT_OVERRIDE_RE.test(lineText)) {
          violations.push({
            rule: 'no-hardcoded-timeout-override',
            file: relFile,
            line: lineNo,
            detail:
              'Do not scatter inline `{ timeout: <ms> }` on UI navigation/locator calls; configure base timeouts in `playwright.config.ts` and use `BasePage.gotoUntilReady` / `transitionUntilReady` for Web page transitions',
          });
        }
      });
    }
  }

  for (const relDir of uiObjectDirs) {
    for (const fullPath of walkTsFiles(path.join(options.projectRoot, relDir))) {
      const relFile = path.relative(options.projectRoot, fullPath).split(path.sep).join('/');
      const codeOnly = stripCommentsPreservingLines(fs.readFileSync(fullPath, 'utf-8'));
      codeOnly.split('\n').forEach((lineText, idx) => {
        if (FIXED_WAIT_RE.test(lineText)) {
          violations.push({
            rule: 'no-fixed-wait-timeout',
            file: relFile,
            line: idx + 1,
            detail: 'Replace `waitForTimeout` with auto-retrying assertions or bounded condition waits',
          });
        }
        if (HARDCODED_TIMEOUT_OVERRIDE_RE.test(lineText)) {
          violations.push({
            rule: 'no-hardcoded-timeout-override',
            file: relFile,
            line: idx + 1,
            detail:
              'Do not scatter inline `{ timeout: <ms> }` on UI navigation/locator calls; configure base timeouts in `playwright.config.ts` and use `BasePage.gotoUntilReady` / `transitionUntilReady` for Web page transitions',
          });
        }
      });
    }
  }

  return violations;
}

/**
 * Throws a formatted multi-line error if any consumer standard violation is found.
 */
export function assertConsumerSourceStandards(options: ConsumerStandardsOptions): void {
  const violations = auditConsumerSourceStandards(options);
  if (violations.length === 0) return;
  const formatted = violations
    .map((v) => `  - [${v.rule}] ${v.file}:${v.line} — ${v.detail}`)
    .join('\n');
  throw new Error(`Consumer automation standards check failed (${violations.length}):\n${formatted}`);
}
