# Changelog — `@ots/playwright-core-ts`

All notable changes to `@ots/playwright-core-ts` are documented in this file.
Adheres to [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.5.0] - 2026-12-10

### Added
- **`captureDownloadedFile()` & `parseCsvRows()` (`download.ts`)**: Exported from the package root for verifying downloaded CSV, JSON, and XLSX files (size > 0, UTF-8/BOM integrity, RFC-4180 CSV parsing, and ZIP/PK header validation).

## [1.4.0] - 2026-12-02

### Added
- `standardReporters()` exported from the package root (list/html/json/junit/allure).

## [1.3.0] - 2026-12-02

### Added
- **`BasePage.gotoUntilReady()` & `BasePage.transitionUntilReady()` (`base-page.ts`)**: Zero-overhead primary Web navigation/transition verification with automatic `page.reload()` recovery (default `maxReloads = 3`, optional `abortReloadIf` early-exit) and `[NAVIGATION_TIMEOUT_AFTER_RELOADS]` diagnostics when CI workers or target servers are saturated.
- **`no-hardcoded-timeout-override` (`standards-guard.ts`)**: Static source check rejecting inline `{ timeout: <ms> }` overrides on Playwright navigation, locator, and assertion calls in consumer specs/pages.

## [1.2.0] - 2026-12-02

### Security
- Exported reusable GitLab CI secret scanning template (`/ci/security.gitlab-ci.yml`) and `.gitleaks.toml` (mandatory redacted MR/push diff scan via Gitleaks + optional local pre-commit check).
- Updated `template-consumer-typescript` to inherit `secret-scan` from `ref: 'v1.2.0'`.

## [1.1.1] - 2026-12-02

### Added
- Automated GitLab NPM Package Registry publishing on annotated `v*` Git tags via `CI_JOB_TOKEN`.
- Bundled `CHANGELOG.md` and `README.md` in published package `"files"`.
- Synced shared `Semantic Versioning, CHANGELOG.md & Release Tag Notes` rule.

## [1.1.0] - 2026-12-02

### Added
- **`BaseComponent` & `this.step()` (`step.ts`, `base-page.ts`)**: Built-in Playwright `test.step()` narrative wrapper (`<ClassName>: <hành động tiếng Việt>`) for `BasePage` and reusable dialogs/drawers/menus (`BaseComponent`).
- **`ApiHelper` & `api` Fixture (`api.ts`, `fixtures.ts`)**: Typed HTTP client wrapper over Playwright `APIRequestContext` for fast API-assisted test seeding, state verification, and idempotent cleanup.
- **`pollUntil()` (`wait.ts`)**: Bounded async condition poller with configurable interval/timeout to eliminate `waitForTimeout`.
- **`StructuredLogger` (`logger.ts`)**: Redacted structured event logger for framework diagnostics.
- **`assertConsumerSourceStandards()` (`standards-guard.ts`)**: Zero-dependency static source verifier enforcing consumer `fixtures.ts` imports, zero raw selectors in specs, zero `waitForTimeout`, and mandatory `// step N —` Vietnamese step narratives.

### Consumer Upgrade Notes
- Bump dependency `"@ots/playwright-core-ts": "^1.1.1"` in consumer `package.json`.
- Optional recommended script in consumer `package.json`:
  `"check:standards": "node -e \"require('@ots/playwright-core-ts').assertConsumerSourceStandards({ projectRoot: process.cwd() })\""`

## [0.1.0] - 2026-10-20

### Added
- Initial TypeScript Web Playwright framework (`BasePage`, `dynamicLocator`, `ElementActions`, `BrowserEvents`, `loadConfig`, `Actor`, and base fixtures).
