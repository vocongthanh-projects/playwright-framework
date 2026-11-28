---
trigger: always_on
description: Standards for Web & Mobile Playwright automation — assertion integrity, POM/Screen boundaries, session lifecycle, and device safety.
---

# Web & Mobile UI Automation Standards

## 1. Assertion Integrity & Bug Reporting (No False-Pass Workarounds)
- **Never weaken assertions to pass broken behavior**:
  - Assert strictly against business specifications (BRD/PRD/AC). Never relax expected text/status, accept multiple undocumented outcomes, swallow errors in `try/catch`, or wrap required assertions inside `if (await locator.isVisible())`.
  - When an assertion fails due to application or environment data drift, **do not alter the expected value to force green** — stop and report `Expected` vs `Actual` clearly to the user.
  - **Stop on Contradiction**: If requirements, UI labels, API payloads, or test data contradict one another, halt and flag the exact conflict before writing workarounds.
- **Before – Action – After & List ↔ Detail Consistency**:
  - For state-mutating flows (Create, Update, Approve, Delete), verify precondition state, perform the UI action, and assert post-condition state.
  - Entity status/labels shown in a **List/Table/Card view** and its **Detail view/screen** must match 100%; any mismatch is a synchronization/caching bug and must fail the test.

## 2. Page / Screen Ownership & Consumer Boundaries
- **Single Runner Seam & Zero Inline Selectors**:
  - Consumer specs (`tests/**/*.spec.ts`, `workflows/**/*.spec.ts`) must import `{ test, expect }` exclusively from the consumer's root `fixtures.ts` (TypeScript) or extend the consumer base test/Cucumber world (Java) — never directly from `@playwright/test` or `@mobilewright/test`.
  - Never write raw selectors (`page.locator`, `page.getBy*`, `screen.getBy*`, CSS/XPath) inside spec files or Cucumber glue. All locators belong inside `pages/` (Web), `screens/` (Mobile), or scoped `components/`.
  - Prefer accessibility/semantic locators (`role`, `label`, `placeholder`, `text`, `testId`) and `dynamicLocator` / `platformLocator` for legitimate cross-markup or Android/iOS differences. Locator fallbacks may only resolve the same logical control — never an alternate business flow.
- **Portal / Module Isolation**:
  - Follow `docs/CONSUMER_SOURCE_LAYOUT.md`: organize by `portal` and `module`; avoid "God Pages/Screens" and never import internal pages/screens across independent portals. Cross-module/cross-portal end-to-end journeys belong in `workflows/<workflow>/`.

## 3. Session Lifecycle, Concurrency & Real Device Safety
- **Authenticate Once, Never in `beforeEach`**:
  - Do not repeat UI login sequences inside `beforeEach` or embed fragile UI logout click-chains inside generic hooks. Use Playwright `setup` projects + expiring `storageState` (Web) or `appReset: 'relaunch'` + atomic `DeviceStateStore` (Mobile), reserving clean contexts / `clear-data` for `@guest` and authentication specs.
- **Mobile Hardware Serialization & No `Promise.all` UI Dispatch**:
  - Never send concurrent UI actions (`Promise.all([tap(...), fill(...)])`) to a single mobile device. Keep `workers: 1` unless each worker is isolated on a distinct `deviceId` and forwarding port.
  - Never use fixed `waitForTimeout` / `Thread.sleep`; rely on auto-retrying `expect(locator)` assertions and bounded condition waits.
- **Real Device Screen Power Management Rule**:
  - Physical devices plugged into lab hosts 24/7 must wake/unlock before execution (`wakeDeviceScreenSafely`) and lock/turn off the screen ONCE at suite completion via `globalTeardown` (`MOBILE_LOCK_ON_FINISH=true` / `lockScreenOnFinish`) — never between individual tests — to prevent battery swelling, thermal throttling, and screen burn-in.
- **Mobile Failure Evidence Boundaries**:
  - Keep Mobilewright's raw `viewTree` set to `'off'` so only `<redacted>` `view-tree-redacted.json` is attached on failure. Note that native OS screenshots and screen recordings capture the device framebuffer directly (relying on OS-level `SecureTextField` / `FLAG_SECURE` masking rather than DOM cloning).
- **Cross-Platform Vietnamese Text Normalization**:
  - Normalize UI text to Unicode `NFC` and collapse non-breaking spaces (`normalizeUiText` / `readText`) when comparing Vietnamese text across Android (NFC) and iOS/WebKit (often decomposed NFD).

## 4. API-Assisted Seeding & Language Convention
- **API-Assisted Test Data**: When UI scenarios require complex mutable preconditions, seed uniquely owned fixtures via consumer API clients, verify initial state, test user-facing behavior through UI, and clean up test-owned records via API in teardown (`finally`/fixtures) — never delete directly in the database or mutate administrator accounts.
- **Language Convention**: Write all executable code (classes, methods, variables, logical locator names, assertion messages, logs) in **English**; write domain/business explanations and complex technical comments/JSDoc in **Vietnamese**.
