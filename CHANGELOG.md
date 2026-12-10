# Changelog

All notable changes to `framework-playwright` (`@ots/playwright-core-ts`, `@ots/playwright-mobile-ts`, and `vn.ots.qc.web:playwright-framework`) are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.5.0] - 2026-12-10

### Added
- **`captureDownloadedFile()` & `parseCsvRows()` (`@ots/playwright-core-ts/download.ts`)**: Shared browser download capture and content parser verifying non-empty bytes, UTF-8/BOM integrity (zero `\uFFFD` mojibake), `.xlsx` ZIP/PK magic bytes, RFC-4180 CSV headers/rows, and JSON payloads.
- **Updated AI Rules & Skills**:
  - `ai-coding-standard.md` & `run-and-triage/SKILL.md`: Added **Sequential Cross-Layer Execution & Worker Isolation** rule (never run API and UI test suites concurrently against the same shared environment; scale workers only within a single suite/layer).
  - `ui-testing-standards.md`: Added **Export / Download Content Verification** rule forbidding filename-only export checks and requiring real content + zero-secret-leak assertions.

### Consumer Upgrade Notes
- Update `@ots/playwright-core-ts` to `^1.5.0` and use `captureDownloadedFile` / `parseCsvRows` in Page Objects for Export / Download tests.

## [1.4.0] - 2026-12-02

### Added
- **`standardReporters()` (`reporting.ts`)**: one-call reporter set (`list`, `html`, `json`, `junit` XML, optional `allure-playwright`) so every consumer publishes GitLab "Tests" tab data and an Allure report. `allure-playwright` is an optional peer dependency.
### Added
- **Failure breakdown in CI notifications (`scripts/notify_telegram.py`)**: GitLab failure messages now separate root causes (security gate, source standards, build/dependency, test-environment config, test cases, runner/target infra) per job, including downstream child pipelines, plus test totals and links to the GitLab Test report and job artifacts. Best-effort: any API error falls back to the plain message.
- **Java templates**: `template-consumer-java` adds `allure-testng` (test scope).

### Consumer Upgrade Notes
- Update to `^1.4.0`, use `reporter: standardReporters()` in `playwright.config.ts`, and add `allure-playwright` + `allure` dev dependencies to get HTML reports.

## [1.3.0] - 2026-12-02

### Added
- **Resilient Web Navigation (`gotoUntilReady` & `transitionUntilReady`)**:
  - Added `gotoUntilReady` and `transitionUntilReady` to `BasePage` in `@ots/playwright-core-ts` (`playwright-framework-typescript`) and `vn.ots.qc.web.page.BasePage` (`playwright-framework-java`) to automatically recover from stuck/spinning Web page transitions via up to 3 `page.reload()` attempts before raising `[NAVIGATION_TIMEOUT_AFTER_RELOADS]` with runner/target-server saturation diagnostics.
- **Hardcoded Timeout Guard (`no-hardcoded-timeout-override`)**:
  - Extended `assertConsumerSourceStandards()` in `@ots/playwright-core-ts` and `.agents/rules/ui-testing-standards.md` to forbid per-call `{ timeout: <ms> }` overrides on UI navigation/locator/assertion calls in consumer pages and specs.

### Consumer Upgrade Notes
- Update `@ots/playwright-core-ts` / `@ots/playwright-mobile-ts` to `^1.3.0` (or `1.3.0` in Java `pom.xml`) and replace inline navigation `{ timeout }` overrides with `gotoUntilReady()` / `transitionUntilReady()`.

## [1.2.0] - 2026-12-02

### Security
- **Reusable Mandatory CI Secret Scanning Gate (`ci/security.gitlab-ci.yml` + `.gitleaks.toml`)**:
  - Added `secret-scan` (`zricethezav/gitleaks:v8.24.0`, `allow_failure: false`, `--redact`) scanning commit diffs on Merge Requests and pushes without full-history CI overhead.
  - Consumer repositories inherit the exact versioned gate via GitLab CI `include: project: 'qc-quality-control/framework-playwright'`, `ref: 'v1.2.0'`, `file: '/ci/security.gitlab-ci.yml'`.
  - Updated `.githooks/pre-commit` to run optional early local `gitleaks` staged scanning when installed locally.

### Consumer Upgrade Notes
- Update `@ots/playwright-core-ts` / `@ots/playwright-mobile-ts` to `^1.2.0` (or `1.2.0` in Java `pom.xml`) and reference `ref: 'v1.2.0'` in `.gitlab-ci.yml` `include:`.

## [1.1.1] - 2026-12-02

### Added
- **GitLab Package Registry CI Publishing (`publish` stage on Git tags)**: Pushing an annotated `v*` tag to GitLab automatically publishes `@ots/playwright-core-ts` and `@ots/playwright-mobile-ts` to GitLab NPM Package Registry and deploys `vn.ots.qc.web:playwright-framework` modules to GitLab Maven Package Registry via `CI_JOB_TOKEN`.
- **CHANGELOG & SemVer Governance**: Added root and package-level `CHANGELOG.md` files (bundled into npm tarballs via `package.json` `"files"`) and enforced the shared `Semantic Versioning, CHANGELOG.md & Release Tag Notes` rule in `.agents/rules/ai-coding-standard.md`.

### Consumer Upgrade Notes
- Update `@ots/playwright-core-ts` / `@ots/playwright-mobile-ts` to `^1.1.1` in `package.json` (or `1.1.1` in Java `pom.xml`).

## [1.1.0] - 2026-12-02

### Added
- **`@ots/playwright-core-ts` (`playwright-framework-typescript`)**:
  - `BasePage.step()` & `BaseComponent` (`step.ts`) wrapping every Page/Component action in Vietnamese Playwright reporter narratives (`PageName: <mô tả>`).
  - `ApiHelper` (`api.ts`) and `api` fixture for API-assisted test data seeding, verification, and idempotent teardown.
  - `pollUntil()` (`wait.ts`) bounded condition poller replacing arbitrary `waitForTimeout` sleeps.
  - `StructuredLogger` (`logger.ts`) with sensitive key redaction.
  - `assertConsumerSourceStandards()` (`standards-guard.ts`) static AST/source guard blocking inline selectors in specs, direct `@playwright/test` imports, `waitForTimeout`, and missing `// step N —` Vietnamese step narratives.
- **`@ots/playwright-mobile-ts` (`playwright-mobile-typescript`)**:
  - `BaseScreen.step()` & `BaseMobileComponent.step()` Vietnamese reporter step wrappers.
  - `MobileApiHelper` & `pollMobileUntil()` (`api-and-wait.ts`) for hybrid `API -> Mobile UI -> API` journeys.
  - `assertMobileConsumerSourceStandards()` (`standards-guard.ts`) including the Mobilewright `expect(locator).toBeVisible()`-before-`toBeDisabled()` false-pass guard.
- **`playwright-framework-java`**:
  - `BasePage.step()` and `BaseComponent.step()` structured step wrappers.
- **Unified AI Rules, Skills & Anti-Leak Guard**:
  - Standardized English `.agents/rules/{ai-coding-standard,no-hardcode-config,ui-testing-standards}.md` and `.agents/skills/{explore-module,gen-automation-script,run-and-triage}/SKILL.md` across root and all consumer templates (preserving mandatory Vietnamese step narratives and 6-dimension Cross-Screen `A <-> B` mapping).
  - Upgraded 4-layer anti-scratch & anti-credential-leak guard (`scripts/check_hygiene.py`, `.githooks/pre-commit`, `.gitignore`, `.gitlab-ci.yml`).

### Changed
- Renamed `.agents/rules/ui-mobile-testing-standards.md` to `.agents/rules/ui-testing-standards.md` and removed duplicate nested `.agents/` directories inside sub-packages.

## [1.0.0] - 2026-11-29

### Added
- Initial multi-stack release of Java Web (`playwright-framework-java`), TypeScript Web (`@ots/playwright-core-ts`), TypeScript Mobile (`@ots/playwright-mobile-ts`), and consumer templates (`template-consumer-*`).
