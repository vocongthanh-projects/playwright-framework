import fs from 'node:fs';
import path from 'node:path';

export interface ConsumerStandardsOptions {
  /** Root directory of the consumer project. */
  projectRoot: string;
  /** Relative test directories to inspect (default: `['tests', 'workflows']`). */
  specDirs?: string[];
  /** Relative UI object directories to inspect for forbidden waits (default: `['screens', 'pages', 'components']`). */
  uiObjectDirs?: string[];
}

export interface StandardsViolation {
  rule:
    | 'no-inline-selector-in-spec'
    | 'no-direct-runner-import-in-spec'
    | 'missing-step-comment-in-spec'
    | 'no-fixed-wait-timeout'
    | 'mobilewright-disabled-requires-visible';
  file: string;
  line: number;
  detail: string;
}

const INLINE_SELECTOR_RE =
  /\b(?:screen|page|frame)\s*\.\s*(?:locator|getByRole|getByText|getByLabel|getByPlaceholder|getByAltText|getByTitle|getByTestId|getByType)\s*\(/;
const DIRECT_RUNNER_IMPORT_RE =
  /^\s*import\s+(?!type\b)[^;]*from\s+['"](?:@playwright\/test|@mobilewright\/test)['"]/;
const FIXED_WAIT_RE = /\.\s*waitForTimeout\s*\(/;
const STEP_ONE_COMMENT_RE = /\/\/\s*step\s+1\s*[—–-]/;
const TO_BE_DISABLED_RE = /expect\s*\(\s*([^)]+?)\s*\)\s*\.\s*toBeDisabled\s*\(/;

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
 * Fast, zero-device static architecture & standards analyzer for mobile consumer projects.
 * Detects inline selectors in specs, direct `@mobilewright/test`/`@playwright/test` value imports,
 * missing `// step 1 — "..."` comments, forbidden `waitForTimeout(...)`, and `toBeDisabled()`
 * without a preceding `toBeVisible()` assertion on Mobilewright.
 */
export function auditConsumerSourceStandards(
  options: ConsumerStandardsOptions,
): StandardsViolation[] {
  const specDirs = options.specDirs ?? ['tests', 'workflows'];
  const uiObjectDirs = options.uiObjectDirs ?? ['screens', 'pages', 'components'];
  const violations: StandardsViolation[] = [];

  for (const relDir of specDirs) {
    for (const fullPath of walkTsFiles(path.join(options.projectRoot, relDir))) {
      const relFile = path.relative(options.projectRoot, fullPath).split(path.sep).join('/');
      const raw = fs.readFileSync(fullPath, 'utf-8');
      const codeOnly = stripCommentsPreservingLines(raw);
      const lines = codeOnly.split('\n');

      const isExecutableSpec = relFile.endsWith('.spec.ts') || relFile.endsWith('.setup.ts');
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
            detail:
              'Import `{ test, expect }` from the consumer root `fixtures.ts`, not directly from runner packages',
          });
        }
        if (INLINE_SELECTOR_RE.test(lineText)) {
          violations.push({
            rule: 'no-inline-selector-in-spec',
            file: relFile,
            line: lineNo,
            detail: 'Move raw locator calls into Screen/Component classes',
          });
        }
        if (FIXED_WAIT_RE.test(lineText)) {
          violations.push({
            rule: 'no-fixed-wait-timeout',
            file: relFile,
            line: lineNo,
            detail: 'Replace `waitForTimeout` with auto-retrying assertions or `pollUntil`',
          });
        }
        const disabledMatch = TO_BE_DISABLED_RE.exec(lineText);
        if (disabledMatch) {
          const prevWindow = lines.slice(Math.max(0, idx - 3), idx + 1).join('\n');
          if (!prevWindow.includes('toBeVisible(')) {
            violations.push({
              rule: 'mobilewright-disabled-requires-visible',
              file: relFile,
              line: lineNo,
              detail:
                'Assert `await expect(locator).toBeVisible()` immediately before `toBeDisabled()` on Mobilewright to prevent false passes on missing nodes',
            });
          }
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
            detail: 'Replace `waitForTimeout` with auto-retrying assertions or `pollUntil`',
          });
        }
      });
    }
  }

  return violations;
}

export function assertConsumerSourceStandards(options: ConsumerStandardsOptions): void {
  const violations = auditConsumerSourceStandards(options);
  if (violations.length === 0) return;
  const formatted = violations
    .map((v) => `  - [${v.rule}] ${v.file}:${v.line} — ${v.detail}`)
    .join('\n');
  throw new Error(
    `Consumer mobile automation standards check failed (${violations.length}):\n${formatted}`,
  );
}
