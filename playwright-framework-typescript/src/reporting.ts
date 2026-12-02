import { createRequire } from 'node:module';

export interface StandardReportersOptions {
  /** Directory receiving machine-readable outputs (`results.json`, `junit.xml`). Default: `playwright-report`. */
  reportDir?: string;
  /** Allure raw results directory. Default: `allure-results`. */
  allureResultsDir?: string;
  /** Environment label shown in the Allure "Environment" widget (e.g. `dev`, `qc`). */
  environment?: string;
}

type ReporterDescription = [string] | [string, unknown];

function isResolvable(moduleName: string): boolean {
  try {
    createRequire(`${process.cwd()}/`).resolve(moduleName);
    return true;
  } catch {
    return false;
  }
}

/**
 * Standard reporter set shared by every Web/Mobile consumer:
 * - `list`: live console progress.
 * - `html`: Playwright native report (traces, screenshots) — never auto-opens.
 * - `json`: machine-readable results consumed by the Bug Triage Hub.
 * - `junit`: international CI-neutral XML (GitLab "Tests" tab, Jenkins, GitHub, Azure DevOps).
 * - `allure-playwright`: rich HTML report (steps, attachments, history, severity) when installed.
 */
export function standardReporters(options: StandardReportersOptions = {}): ReporterDescription[] {
  const reportDir = options.reportDir ?? 'playwright-report';
  const allureResultsDir = options.allureResultsDir ?? 'allure-results';
  const reporters: ReporterDescription[] = [
    ['list'],
    ['html', { open: 'never' }],
    ['json', { outputFile: `${reportDir}/results.json` }],
    ['junit', { outputFile: `${reportDir}/junit.xml` }],
  ];
  if (isResolvable('allure-playwright')) {
    reporters.push([
      'allure-playwright',
      {
        resultsDir: allureResultsDir,
        detail: false,
        suiteTitle: false,
        environmentInfo: options.environment ? { environment: options.environment } : undefined,
      },
    ]);
  }
  return reporters;
}
