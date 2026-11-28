# Mobile Consumer Repository AI Instructions

This is a Mobile Playwright (Mobilewright) + TypeScript consumer starter, not the shared framework source. The consumer owns product screens, components, selectors, scenarios, bundle IDs, credentials, and test data; the framework owns reusable mobile automation infrastructure. Group consumer screens, components, and tests by portal/module; keep root fixtures and `mobilewright.config.ts` at project root.

- Read this file, `README.md`, [consumer source layout](../docs/CONSUMER_SOURCE_LAYOUT.md), and the framework APIs used by the change before editing.
- Do not add product-specific behavior to the shared framework or invent APIs absent from its published/source version.
- Keep environment values, device UDIDs, app binary paths, and credentials in local or CI secret configuration, never in source control.
- On GitLab 10, source push pipelines are limited to configuration/dependency checks and typecheck/compile. Run mobile device suites only through dedicated device lab infrastructure or an explicitly requested trigger.
- Do not publish, deploy, push, or trigger a remote pipeline unless explicitly requested.

<!-- workspace-ai-standard -->
## Shared coding standard

Follow `.agents/rules/ai-coding-standard.md`, `.agents/rules/no-hardcode-config.md`, and `.agents/rules/ui-mobile-testing-standards.md` as the common baseline for Claude Code, Codex, and Antigravity. Also follow applicable project rules in `.agents/AGENTS.md`, `.agents/rules/`, and deeper `AGENTS.md` files.
<!-- workspace-ai-standard -->
