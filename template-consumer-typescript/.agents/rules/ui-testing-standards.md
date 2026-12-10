---
trigger: always_on
description: Standards for Web & Mobile UI automation — assertion integrity, POM/Screen boundaries, locator/testid contract, session lifecycle, cross-screen mapping, and device safety.
---

# Web & Mobile UI Automation Standards (`ui-testing-standards`)

## 1. Assertion Integrity & Bug Reporting (No False-Pass Workarounds)
- **Never weaken assertions to pass broken behavior**:
  - Assert strictly against business specifications (BRD/PRD/AC). Never relax expected text/status, accept multiple undocumented outcomes, swallow errors in `try/catch`, or wrap required assertions inside `if (await locator.isVisible())`.
  - When an assertion fails due to application or environment data drift, **do not alter the expected value to force green** — stop and report `Expected` vs `Actual` clearly to the user.
  - **Mobilewright `toBeDisabled()` False-Pass Guard**: On Mobilewright, `expect(locator).toBeDisabled()` passes even when the element is absent from the UI tree. Always assert `await expect(locator).toBeVisible()` immediately before `await expect(locator).toBeDisabled()`.
  - **Requirement Grounding (`requirement` vs `context` vs `inferred`)**: Never invent unstated business rules that merely "sound plausible". Tag any unconfirmed assumption explicitly (`ASSUMPTION: ...`) for QC review instead of encoding guessed expectations silently.
  - **Stop on Contradiction**: If requirements, UI labels, API payloads, or test data contradict one another, halt and flag the exact conflict before writing workarounds.
- **Before – Action – After & List ↔ Detail Consistency**:
  - For state-mutating flows (Create, Update, Approve, Delete), verify precondition state, perform the UI action, and assert post-condition state.
  - Entity status/labels shown in a **List/Table/Card view** and its **Detail view/screen** must match 100%; any mismatch is a synchronization/caching bug and must fail the test.
- **Export / Download Content Verification (No Filename-Only False Passes)**:
  - For every **Export / Kết xuất** action (`CSV`, `XLSX`, `JSON`), never stop at checking `download.suggestedFilename()` or file extension alone. Always read and parse the downloaded file via the shared helper (`captureDownloadedFile` / `parseCsvRows` from `@ots/playwright-core-ts`), verifying: (1) non-empty `sizeBytes > 0`, (2) valid UTF-8 encoding (BOM-safe, zero `\uFFFD` mojibake) or valid ZIP/PK header for `.xlsx`, (3) real headers and data rows reconciling with visible UI filters/KPIs, and (4) zero raw secret/token leakage on credential or config exports.

## 2. Page / Screen / Component Ownership, Reuse & Locator Contract
- **Single Runner Seam, Reuse-Before-Create & Zero Inline Selectors**:
  - Consumer specs (`tests/**/*.spec.ts`, `workflows/**/*.spec.ts`) must import `{ test, expect }` exclusively from the consumer's root `fixtures.ts` (TypeScript) or extend the consumer base test/Cucumber world (Java) — never directly from `@playwright/test` or `@mobilewright/test`.
  - Never write raw selectors (`page.locator`, `page.getBy*`, `screen.getBy*`, CSS/XPath) inside spec files or Cucumber glue. All locators belong inside `pages/` (Web `BasePage`), `screens/` (Mobile `BaseScreen`), or reusable `components/` (`BaseComponent` / `BaseMobileComponent` for dialogs, drawers, menus, sidebars without a standalone URL — never fake a URL `path` on a modal just to extend `BasePage`).
  - **Reuse Existing UI Objects First**: Before adding a locator or method, inspect existing `Page`/`Screen`/`Tab` and shared `Component` classes by **real UI element** (never create duplicate locators like `addDevice` and `addDeviceButton` for the same button; conversely, two "Delete" buttons in two separate modals are two distinct locators).
  - **Intent-Based Methods & Assertion Placement**: Name Page/Screen methods after **user intent** (`openAddUserModal`, `searchByKeyword`), never mechanics (`clickAddBtn`). Keep screen-invariant checks (`waitUntilLoaded`, `expectDialogOpen`) inside `Page`/`Component`, and keep scenario-specific value assertions inside the **spec**.
  - **Mandatory Reporter Steps (`this.step`)**: Every public action method in `BasePage`, `BaseComponent`, `BaseScreen`, and `BaseMobileComponent` subclasses MUST wrap its body in `await this.step('<hành động tiếng Việt>', async () => { ... })` so HTML reports and traces read as a clear Vietnamese narrative (`UserManagementPage: mở hộp thoại Thêm người dùng`) rather than anonymous clicks.
- **Verb + UI Object Action Mapping (Never Map by Verb Alone)**:
  - **"Kiểm tra / Xác nhận" (Inspection) MUST NEVER Mutate State**: *"Kiểm tra button X clickable"* is a pure assertion (`toBeVisible()` + `toBeEnabled()`), **never** `click()` (clicking fires navigation/side effects and corrupts subsequent steps).
  - **Dropdowns**: Selecting an option in custom UI libraries (Ant Design, MUI, Radix) requires **2 clicks** (open trigger -> click option), **never** `selectOption()` unless the DOM element is a native `<select>`.
  - **Checkbox / Radio**: Always use idempotent `check()` / `uncheck()`, **never** `click()`.
- **4-Tier Locator Ladder, `data-testid` Formula & Explicit Gap Markers**:
  - Resolve locators strictly from the live DOM / real UI tree (`npx mobilewright inspect` / `error-context.md`), never guessing `data-testid` or labels from prose:
    1. **`data-testid` / `accessibilityId`** (highest priority target).
    2. **ARIA role / label** independent of unstable display copy (`getByRole`, `getByLabel`, `getByPlaceholder`).
    3. **Stable `id` or semantic attribute**.
    4. **Visible text or structural XPath/CSS** — valid fallback ONLY when tiers 1–3 are unavailable, and MUST include a Vietnamese comment explaining why tiers 1–3 could not be used. When an app supports multiple languages (`vi`/`en`), centralize display copy in per-feature `locales/<feature>.ts` (`{ vi, en }`) rather than scattering raw strings. **Strictly prohibited**: anchoring locators on a specific user's personal email/name.
  - **`data-testid` Naming Contract with Dev** (when proposing `TESTID-ĐỀ-NGHỊ` in `docs/testid-requests/<module>.md`):
    - Formula: `<module>-<field-or-action>-<element-type>[-<qualifier>]` in lowercase kebab-case on the **real interactive element** (never outer wrapper `<div>`), using standard suffixes (`-btn`, `-icon-btn`, `-input`, `-select`, `-option-<val>`, `-checkbox`, `-radio-group`, `-radio-<val>`, `-heading`, `-form`, `-modal`, `-table`, `-row-<id>`, `-list`, `-item-<idx>`, `-error`, `-link`).
    - **4 Cases Strictly Forbidden to Infer `TESTID-ĐỀ-NGHỊ` (must use `LOCATOR-TBD`)**: (1) repeated items needing runtime `<id>`/`<index>` (table rows, OTP boxes), (2) element types not in the suffix contract (QR image, canvas, step badge), (3) screens outside Dev's codebase (3rd-party IdP/SSO, payment gateway), (4) screens with no declared `<module>` prefix.
  - Use `dynamicLocator` / `platformLocator` / `byPlatform` only to resolve the same logical control across markup or Android/iOS — never an alternate business flow.
  - **Standard Grep-able Gap Markers**:
    - `LOCATOR-TBD`: Keep test **enabled** so it fails loudly with `LOCATOR-TBD` in the error report.
    - `TESTID-ĐỀ-NGHỊ`: Proposed `data-testid` following formula; keep test **enabled** (fails loudly until Dev attaches it) and list in `docs/testid-requests/<module>.md`.
    - `DATA-TBD`: Guard with `test.skip(true, 'DATA-TBD: ...')` referencing exact missing `.env.example` key/channel — **never invent fake `.env` variable names**.
    - `ENDPOINT-TBD`: Mark `test.fixme(true, 'ENDPOINT-TBD: ...')` so unintercepted routes never produce a false green.
- **In-App Click Navigation, Resilient Web Transitions & Portal / Module Isolation**:
  - Only the initial entry point of a test uses `open()` / `gotoUntilReady()`. All subsequent navigation inside the app MUST click real UI navigation elements (`Sidebar`, `Tab`, `Menu`, `Button`) — never jump mid-test via `page.goto()`, which can pass on routes unreachable by real users.
  - **Mandatory Resilient Web Navigation (`gotoUntilReady` / `transitionUntilReady` — Web Only)**: Normal element interactions rely on Playwright's built-in auto-waiting, whereas Web page loads and SPA route transitions can spin indefinitely when a CI runner has many concurrent workers, low CPU/RAM, or target-server OOM/lag. Always use `BasePage.gotoUntilReady(...)` (for initial URL entry) and `BasePage.transitionUntilReady(...)` (for click-triggered route transitions such as Login submit or Sidebar navigation): they verify destination readiness immediately with zero extra delay on healthy runs, attempt up to **3 automatic `page.reload()` (`F5`) recoveries** if the transition hangs, and fail with `[NAVIGATION_TIMEOUT_AFTER_RELOADS]` so QC/DevOps can distinguish worker/server saturation from functional bugs.
  - Follow `docs/CONSUMER_SOURCE_LAYOUT.md`: organize by `portal` and `module`; split multi-tab screens into frame Page + `tabs/*Tab.ts` instead of "God Pages/Screens", and place cross-module/cross-portal journeys in `workflows/<workflow>/`.

## 3. Session Lifecycle, Concurrency & Real Device Safety
- **Authenticate Once, Never in `beforeEach`**:
  - Do not repeat UI login sequences inside `beforeEach` or embed fragile UI logout click-chains inside generic hooks. Use Playwright `setup` projects + expiring `storageState` (Web) or `appReset: 'relaunch'` + atomic `DeviceStateStore` (Mobile), reserving clean contexts / `clear-data` (run as `teardown` of `setup` on mobile so `@guest` never wipes active session mid-run) for `@guest` and authentication specs.
- **Mobile Hardware Serialization, Zero Hardcoded Timeouts & No `Promise.all` UI Dispatch**:
  - Never send concurrent UI actions (`Promise.all([tap(...), fill(...)])`) to a single mobile device. Keep `workers: 1` unless each worker is isolated on a distinct `deviceId` and forwarding port.
  - Never use fixed `waitForTimeout` / `Thread.sleep`, and **never** scatter inline `{ timeout: <ms> }` overrides onto `goto`, `waitForURL`, `waitFor`, `toHaveURL`, or `toBeVisible` in consumer specs/pages to work around lag (configure base timeouts centrally in `playwright.config.ts` / `framework.properties` only, and use `gotoUntilReady` / `transitionUntilReady` for Web route transitions; rely on `pollUntil` / `BoundedPoller` for non-UI async backend jobs).
- **Real Device Screen Power Management Rule**:
  - Physical devices plugged into lab hosts 24/7 must wake/unlock before execution (`wakeDeviceScreenSafely`) and lock/turn off the screen ONCE at suite completion via `globalTeardown` (`MOBILE_LOCK_ON_FINISH=true` / `lockScreenOnFinish`) — never between individual tests — to prevent battery swelling, thermal throttling, and screen burn-in.
- **Mobile Failure Evidence Boundaries**:
  - Keep Mobilewright's raw `viewTree` set to `'off'` so only `<redacted>` `view-tree-redacted.json` is attached on failure. Note that native OS screenshots and screen recordings capture the device framebuffer directly (relying on OS-level `SecureTextField` / `FLAG_SECURE` masking rather than DOM cloning).
- **Cross-Platform Vietnamese Text Normalization**:
  - Normalize UI text to Unicode `NFC` and collapse non-breaking spaces (`normalizeUiText` / `readText`) when comparing Vietnamese text across Android (NFC) and iOS/WebKit (often decomposed NFD).

## 4. API-Assisted Seeding, Record Isolation & Vietnamese Step Convention
- **API-Assisted Test Data & Strict Record Ownership**:
  - **Update / Delete / Mutate tests MUST create their own uniquely named record BEFORE step 1** (via consumer API client whenever an API exists; only via UI when no API exists) and clean it up idempotently in `finally` (ignoring already-deleted records so teardown never masks assertion failures). Combine human-readable names with `unique()` suffixes so parallel workers never collide.
  - **Never mutate or delete shared/positional records** (never target `"firstRow"` / `nth(0)` for edit, lock, reset, or delete, and never mutate administrator accounts). Always filter/locate the exact test-owned record by its unique ID or name, and never assert hardcoded total counts on shared environment tables.
  - Do not trust an HTTP `200` receipt alone — re-search/re-read on UI or API to prove real state persistence, and wrap tests that mutate a shared role/config/account state in `test.describe.configure({ mode: 'serial' })` with deterministic restoration in `finally`.
- **Language & Mandatory Vietnamese Step Comments**:
  - Write all executable identifiers (classes, methods, variables, types, constants, logical locator names) in **English**.
  - Write **all** `test.describe` / `test` titles (prefixed with the project's case ID / AC code followed by a space, `<CASE_ID> ...`, e.g. `TC1.1 ...`, `AC-01: ...`, so `--grep "TC1\.1 "` matches exact cases without colliding with `TC1.10`), `this.step(...)` descriptions, file-level spec docblocks (documenting scope, `DỮ LIỆU — ...`, and `BUG SẢN PHẨM ĐANG GIỮ ĐỎ`), and inline comments in **Vietnamese**.
  - **Every logical step inside every spec / `@Test` body MUST have a Vietnamese step comment immediately above it**:
    `// step 1 — "<mô tả hành động người dùng hoặc kỳ vọng kiểm chứng>"`
    so reviewers can audit the exact test flow in Vietnamese directly from code.
  - **Scoped Tag Placement (`@smoke`, `@guest`, `@<Feature>`, `@high/@medium/@low`)**: Attach narrow sub-feature tags at the exact `describe` or `test` block they belong to — never on an outer parent `describe` that wraps sibling sub-features and leaks tags into `--grep` runs.
  - When asked to automate a module or application E2E, **never stop at partial smoke coverage** — map and implement all tabs, KPI cards, filters, modals, row actions, validations, RBAC boundaries, and `Dashboard ↔ List ↔ Detail` consistency checks completely.

## 5. Cross-Screen Relational Mapping & Cross-System E2E Architecture (Beyond Isolated CRUD)
- **Mandatory Cross-Screen / Cross-Module Data Mapping (`Screen A [Source] ↔ Screen B [Consumer]`)**:
  - **Never write isolated CRUD + validation scripts in a vacuum**. Whenever Screen A manages master data, categories, roles/groups, credentials, or system settings that feed into dropdowns, filters, scopes, or counters on Screen B (or vice versa), you MUST trace the dependency graph (`Source A -> Consumer B`) and automate these **5 Cross-Screen Mapping Checks**:
    1. **1-to-1 Reference Set Equality (Never Just `count > 0`)**: Dropdowns, comboboxes, filter lists, or selectable options on Screen B MUST match **1-to-1 (`Set` equality)** against the valid/active records from Screen A (e.g., active master categories on Screen A ↔ Create/Filter dropdown options on Screen B).
    2. **Lifecycle & Status Gating (`Active` vs `Inactive` / `Locked` / `Deleted` + `IN_USE` Guard)**: Creating/enabling a record on A must surface it on B; disabling/locking/archiving/deleting on A must hide or block it from new selections on B; and deleting a record on A while referenced on B must enforce the expected `IN_USE` guard.
    3. **Context / Direction / RBAC Scope Subsetting on Screen B**: When Screen B filters A's data by direction, type, or user group/role permissions (e.g., directional channels only expose credentials/targets matching that direction; a user scoped to a specific group/department only sees items assigned to that group on Screen B), assert strictly that **zero out-of-scope items from A leak onto B**.
    4. **Configuration & Permission Live Effect (`Config/RBAC Screen A -> Workflow Behavior on Screen B`)**: Toggling a policy/setting or role/group assignment on Screen A (e.g., approval workflow toggle, data-scope or function permissions) MUST be verified by executing the affected user flow on Screen B (e.g., profile scope tabs, sidebar menu visibility, item routing to Pending Approval vs Published).
    5. **KPI Counter & Activity/Audit Log Reflection (`Action on Screen A -> Summary/Log on Screen B`)**: Mutating data on Screen A must reconcile accurately with KPI counters/`usedBy` counts and searchable Audit/Activity Log rows on Screen B (matching exact actor `username` and action metadata).
- **Think in End-to-End Cross-System Journeys (`workflows/<workflow>/`)**:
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
- **Mandatory 6 Coverage Dimensions** (whenever generating testcases from requirements/Plane):
  1. **Happy Path**: Core acceptance criteria and primary user journey.
  2. **Validation & Boundary**: Empty, malformed, max-length, duplicate, and invalid state transition inputs.
  3. **Authentication & RBAC Negative**: Unauthenticated (`401`), unauthorized (`403`), cross-role, and cross-tenant denial.
  4. **State Persistence & List ↔ Detail Consistency + Cleanup**: Before–Action–After verification and deterministic teardown.
  5. **Cross-Screen / Cross-Module Data Mapping (`Screen A ↔ Screen B`)**: 1-to-1 master-to-dropdown/filter set equality, active/inactive status gating, RBAC/direction subsetting, config-to-workflow effect, and KPI/audit-log reconciliation across related screens.
  6. **Cross-System Propagation** (when applicable): Multi-system API chain (`A -> B -> C`) or Hybrid (`A [API] <-> B [UI]`).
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

## 7. Standard Test Reporting (JUnit XML + Allure)
- **Always use the framework reporter set** — never hand-roll `reporter: [...]` in consumer config:
  - TypeScript Web/Mobile: `reporter: standardReporters()` from `@ots/playwright-core-ts` / `@ots/playwright-mobile-ts` (list + html + json + **junit XML** + **Allure**); add `allure-playwright` and `allure` as dev dependencies.
  - Java (Web/API/Appium): keep surefire JUnit XML and the Allure TestNG integration (`framework-allure` for API, `allure-testng` for Web/Appium).
- **CI must publish both**: `artifacts:reports:junit` (GitLab "Tests" tab shows every case pass/fail) and the generated Allure HTML (`npx allure@3 generate allure-results --output allure-report`) as artifacts `when: always`.
- **Read CI failures by category before debugging tests**: the Telegram failure breakdown separates security gate, source standards, build/dependency, test-environment config, test cases and runner/target infra. Only the "Test cases" category means the scripts executed and assertions failed (product bug or script bug — triage via Allure/Test report).
