# Changelog — `@ots/playwright-mobile-ts`

All notable changes to `@ots/playwright-mobile-ts` are documented in this file.
Adheres to [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.4.0] - 2026-12-02

### Added
- `standardReporters()` exported from the package root (list/html/json/junit/allure).

## [1.3.0] - 2026-12-02

### Changed
- Synced monorepo release version (`1.3.0`) and shared `ui-testing-standards.md` rule prohibiting inline `{ timeout: <ms> }` overrides in consumer specs and screens.

## [1.2.0] - 2026-12-02

### Security
- Exported reusable GitLab CI secret scanning template (`/ci/security.gitlab-ci.yml`) and `.gitleaks.toml` (mandatory redacted MR/push diff scan via Gitleaks + optional local pre-commit check).
- Updated `template-consumer-mobile-typescript` to inherit `secret-scan` from `ref: 'v1.2.0'`.

## [1.1.1] - 2026-12-02

### Added
- Automated GitLab NPM Package Registry publishing on annotated `v*` Git tags via `CI_JOB_TOKEN`.
- Bundled `CHANGELOG.md` and `README.md` in published package `"files"`.
- Synced shared `Semantic Versioning, CHANGELOG.md & Release Tag Notes` rule.

## [1.1.0] - 2026-12-02

### Added
- **`this.step()` on `BaseScreen` & `BaseMobileComponent` (`base-screen.ts`)**: Mandatory Playwright `test.step()` wrapper formatting Vietnamese screen/component actions cleanly in HTML reports and traces.
- **`MobileApiHelper` & `pollMobileUntil()` (`api-and-wait.ts`)**: Native `fetch`-backed API seeding/verification client with secret redaction and bounded condition polling for hybrid `System A [API] -> Mobile App B [UI] -> System A [API]` E2E flows.
- **`assertMobileConsumerSourceStandards()` (`standards-guard.ts`)**: Static source guard enforcing consumer `fixtures.ts` imports, zero raw selectors in specs, zero `Promise.all` concurrent device dispatches, mandatory `// step N —` comments, and the Mobilewright `expect(locator).toBeVisible()`-before-`toBeDisabled()` guard.

### Consumer Upgrade Notes
- Bump dependency `"@ots/playwright-mobile-ts": "^1.1.1"` in consumer `package.json`.
- Optional recommended script in consumer `package.json`:
  `"check:standards": "node --input-type=module -e \"import { assertMobileConsumerSourceStandards } from '@ots/playwright-mobile-ts'; assertMobileConsumerSourceStandards({ projectRoot: process.cwd() });\""`

## [1.0.0] - 2026-11-29

### Added
- Initial Mobilewright + Playwright Test TypeScript framework (`BaseScreen`, `BaseMobileComponent`, `platformLocator`, `MobileActions`, `DeviceStateStore`, `wakeDeviceScreenSafely`, `lockDeviceScreenSafely`, redacted view-tree failure evidence, and Unicode `NFC` text normalization).
