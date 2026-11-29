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

## 5. Cross-System & Multi-Application E2E Architecture (Beyond Isolated CRUD)
- **Think in End-to-End Business Journeys, Not Isolated CRUD**:
  - Never stop at single-screen CRUD happy paths when a business process spans multiple applications or services. Map the full data/state lifecycle across systems and place cross-portal/cross-system journeys under `workflows/<workflow>/`.
- **Pattern A — Multi-System Backend Chain (`System A -> System B -> System C` via API)**:
  - When verifying data routing, state transitions, or synchronization across multiple backend/portal systems (A -> B -> C), execute the entire chain via **API workflow tests** (verifying state machine integrity, idempotency, bounded polling for async/eventual consistency, error propagation, and cleanup).
- **Pattern B — Hybrid Cross-System UI Verification (`System A [API] -> System B [UI] -> System A [API]`)**:
  - When a business flow requires checking UI on System B triggered by data from System A (e.g., Web Command/Admin Portal A dispatching an order/alert to Mobile App B, or Mobile App B reporting back to Portal A):
    1. **Trigger/seed upstream System A via API** (fast, deterministic — never click through brittle UI flows on System A just to prepare data for System B).
    2. **Verify user-facing behavior and live UI state on System B** (using bounded condition waits, never fixed `sleep`/`waitForTimeout`).
    3. **Verify reverse/downstream propagation back on System A via API** (confirming zero synchronization drift across systems), and clean up test-owned records via API in teardown.
- **Missing Upstream Context (Anti-Loop & Ask-Human Rule)**:
  - When a task AC is brief (e.g. "Handle incident / Reject incident") and does not state where the upstream data comes from: (1) check `flows` (`seedRef`) in `.plane-automation.json` and read that exact file; (2) if unlisted, perform at most **1 bounded search** in `workflows/` and Plane `parent`/`relations`; (3) if still unclear, **STOP IMMEDIATELY and ask the human** (max 3 concise questions: upstream trigger/API, actor roles, reverse-sync check). Never loop-search or fabricate endpoints.

## 6. Testcase Coverage Completeness & Non-Automatable Escalation Protocol
- **Mandatory 5 Coverage Dimensions** (whenever generating testcases from requirements/Plane):
  1. **Happy Path**: Core acceptance criteria and primary user journey.
  2. **Validation & Boundary**: Empty, malformed, max-length, duplicate, and invalid state transition inputs.
  3. **Authentication & RBAC Negative**: Unauthenticated (`401`), unauthorized (`403`), cross-role, and cross-tenant denial.
  4. **State Persistence & List ↔ Detail Consistency + Cleanup**: Before–Action–After verification and deterministic teardown.
  5. **Cross-System Propagation** (when applicable): Multi-system API chain (`A -> B -> C`) or Hybrid (`A [API] <-> B [UI]`).
- **When a Testcase Cannot Be Automated (Strict Escalation Protocol)**:
  - **Prohibited**: Never bypass CAPTCHA/anti-bot/security controls, never write dummy passing stubs (`expect(true).toBe(true)`), never weaken assertions, and never silently drop an acceptance criterion.
  - **Classify the exact blocker (Category + Severity)**:
    - `MANUAL_ONLY`: CAPTCHA, hardware biometrics (FaceID/TouchID), physical camera/GPS sensors, real bank/SMS OTP with no test hook, or subjective visual polish.
    - `NEEDS_TESTABILITY_HOOK`: Missing `data-testid`/`accessibilityId`, missing staging OTP bypass, or missing seed/cleanup API.
    - `BLOCKED_BY_SPEC`: Ambiguous/contradictory AC or missing API/UI contract.
    - **Severity Decision Rule (`critical` vs `non_critical`)**:
      - `critical`: Stuck on the **core A–Z happy path** (e.g., cannot authenticate, missing core upstream seed/API, missing critical screen contract) → record via `qa_record_gap` (`severity: 'critical'`) and **STOP immediately to ask Human** before proceeding.
      - `non_critical`: Stuck only on a **secondary branch, edge case, or partial hook** that does **not** block the A–Z happy path → record via `qa_record_gap` (`severity: 'non_critical'`), **continue full automation → verify → CI/CD**, and report post-run via Bug Triage Hub + Telegram.
  - **Document & Report Transparently**: Record clear manual verification steps + concrete Dev/BA unblock request (if applicable), and always report a split summary to QC: **Automated Cases** vs **Manual / Blocked Cases** (`Critical` vs `Non-Critical`).
