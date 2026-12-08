#!/usr/bin/env python3
"""
Sinh GitLab Child Pipeline (`generated-ci.yml`) theo chuẩn Monorepo quốc tế:
- Tự động quét mọi module Web/Mobile có `package.json` dưới `modules/web/*` và `modules/mobile/*`
  (hoặc fallback về repo đơn nếu có `package.json` ở root).
- Khi chạy `schedule`, `web`, hoặc sửa file CI gốc -> chạy toàn bộ module.
- Khi push/MR -> chỉ sinh job cho những module có file thay đổi trong `git diff`.
"""
from __future__ import annotations

import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT_FILE = ROOT / "generated-ci.yml"
ZERO_SHA = "0" * 40
CI_DIRECTIVE_RE = re.compile(r"\[ci:([^\]]+)\]", re.I)


def _norm(val: str) -> str:
    return re.sub(r"[^a-z0-9]", "", val.lower())


def requested_targets() -> list[str]:
    """Read explicit module filters from TARGET_MODULES/TARGET_PORTAL/CI_MODULES or [ci:...] in commit message."""
    for env_key in ("TARGET_MODULES", "TARGET_PORTAL", "CI_MODULES"):
        raw = os.environ.get(env_key, "").strip()
        if raw:
            return [_norm(p) for p in raw.split(",") if _norm(p)]

    msg = os.environ.get("CI_COMMIT_MESSAGE", "")
    if not msg:
        try:
            msg = subprocess.check_output(
                ["git", "log", "-1", "--pretty=%B"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL
            )
        except subprocess.CalledProcessError:
            msg = ""
    matches = CI_DIRECTIVE_RE.findall(msg)
    if matches:
        return [_norm(p) for raw in matches for p in raw.split(",") if _norm(p)]
    return []


def discover_modules() -> list[tuple[str, str, str]]:
    """Trả về danh sách (rel_dir, surface_key, kind['web'|'mobile'])."""
    found: list[tuple[str, str, str]] = []
    for kind in ("web", "mobile"):
        base = ROOT / "modules" / kind
        if not base.is_dir():
            continue
        for pkg in sorted(base.glob("*/package.json")):
            mod_dir = pkg.parent
            rel_dir = mod_dir.relative_to(ROOT).as_posix()
            slug = mod_dir.name.removeprefix("ui-")
            found.append((rel_dir, f"{kind}-{slug}", kind))

    if not found and (ROOT / "package.json").is_file():
        kind = "mobile" if (ROOT / "src" / "screens").is_dir() else "web"
        found.append((".", f"{kind}-{ROOT.name}", kind))
    return found


def changed_files() -> list[str] | None:
    """Lấy danh sách file thay đổi; trả về None nếu cần chạy toàn bộ module."""
    source = os.environ.get("CI_PIPELINE_SOURCE", "")
    if source in {"schedule", "web"}:
        return None

    base_sha = os.environ.get("CI_MERGE_REQUEST_DIFF_BASE_SHA") or os.environ.get("CI_COMMIT_BEFORE_SHA", "")
    head_sha = os.environ.get("CI_COMMIT_SHA", "HEAD")

    if not base_sha or base_sha == ZERO_SHA:
        cmd = ["git", "diff-tree", "--no-commit-id", "--name-only", "-r", head_sha]
    else:
        cmd = ["git", "diff", "--name-only", f"{base_sha}..{head_sha}"]

    try:
        out = subprocess.check_output(cmd, cwd=ROOT, text=True, stderr=subprocess.DEVNULL)
    except subprocess.CalledProcessError:
        return None

    files = [line.strip() for line in out.splitlines() if line.strip()]
    if any(f in {".gitlab-ci.yml", "scripts/generate_ci.py"} for f in files):
        return None
    return files


def render_job(rel_dir: str, surface_key: str, kind: str) -> str:
    name_prefix = "root" if rel_dir == "." else Path(rel_dir).name
    job_name = f"{name_prefix}-verify"
    resource_block = "  resource_group: mobile-device\n" if kind == "mobile" else ""
    report_prefix = "" if rel_dir == "." else f"{rel_dir}/"
    cd_line = "" if rel_dir == "." else f"    - cd {rel_dir}\n"

    return f"""{job_name}:
  stage: verify
  interruptible: true
  tags:
    - macmini
{resource_block}  variables:
    GIT_DEPTH: "1"
  cache:
    key:
      prefix: "{name_prefix}"
      files:
        - "{report_prefix}package-lock.json"
    paths:
      - "{report_prefix}node_modules/"
  before_script:
    - export PATH="/opt/homebrew/bin:$PATH"
    - export GITLAB_TOKEN="${{GITLAB_TOKEN:-$CI_JOB_TOKEN}}"
  script:
{cd_line}    - |
      LOCK_SHA="$(shasum -a 256 package-lock.json 2>/dev/null | awk '{{print $1}}' || true)"
      if [ -n "$LOCK_SHA" ] && [ -d node_modules ] && [ "$(cat node_modules/.lock-sha 2>/dev/null || true)" = "$LOCK_SHA" ]; then
        echo "node_modules cache hit (package-lock.json unchanged); skipping npm ci."
      elif [ -f package-lock.json ]; then
        npm ci --prefer-offline --no-audit --no-fund
        [ -n "$LOCK_SHA" ] && printf '%s' "$LOCK_SHA" > node_modules/.lock-sha
      else
        npm install --prefer-offline --no-audit --no-fund
      fi
    - npm run typecheck
    - npx playwright test --retries=1
  after_script:
    - export PATH="/opt/homebrew/bin:$PATH"
    - BRIDGE_DIR="${{QA_TRIAGE_BRIDGE_DIR:-/Users/Shared/qa-plane-bridge}}"
    - DATA_DIR="${{QA_TRIAGE_DATA_DIR:-/Users/Shared/qa-triage}}"
    - |
      if [ -f "$BRIDGE_DIR/dist/triage.js" ] && [ -f "{report_prefix}playwright-report/results.json" ]; then
        node --input-type=module -e '
          import {{ parsePlaywrightJsonReport }} from "'"$BRIDGE_DIR"'/dist/parsers/playwright-json.js";
          import {{ ingestRunsIntoTriage }} from "'"$BRIDGE_DIR"'/dist/triage.js";
          const run = parsePlaywrightJsonReport("{surface_key}", {{ type: "{kind}", framework: "framework-playwright", root: ".", rules: [], verifyCmd: "", runCmd: "", reportFormat: "playwright-json", reportPath: "playwright-report/results.json" }}, "{report_prefix}playwright-report/results.json");
          ingestRunsIntoTriage("'"$DATA_DIR"'/triage-store.json", "'"$DATA_DIR"'/index.html", [run], {{
            branch: process.env.CI_COMMIT_REF_NAME,
            commitSha: process.env.CI_COMMIT_SHA,
            pipelineUrl: process.env.CI_PIPELINE_URL
          }});
        ' || true
      fi
  artifacts:
    when: always
    paths:
      - "{report_prefix}playwright-report/"
      - "{report_prefix}test-results/"
    expire_in: 7 days
"""


def main() -> None:
    modules = discover_modules()
    explicit = requested_targets()
    if explicit:
        selected = [
            (rel_dir, surface_key, kind)
            for rel_dir, surface_key, kind in modules
            if any(
                tok in _norm(Path(rel_dir).name if rel_dir != "." else ROOT.name)
                or tok in _norm(surface_key)
                for tok in explicit
            )
        ]
    else:
        diff = changed_files()
        if diff is None:
            selected = modules
        else:
            selected = [
                (rel_dir, surface_key, kind)
                for rel_dir, surface_key, kind in modules
                if rel_dir == "." or any(path.startswith(f"{rel_dir}/") for path in diff)
            ]

    lines = ["stages:", "  - verify", ""]
    if not selected:
        lines.append(
            """skip-no-module-changes:
  stage: verify
  tags:
    - macmini
  script:
    - echo "No module changes detected; skipping test jobs."
"""
        )
    else:
        for rel_dir, surface_key, kind in selected:
            lines.append(render_job(rel_dir, surface_key, kind))

    OUTPUT_FILE.write_text("\n".join(lines), encoding="utf-8")
    print(f"Generated {OUTPUT_FILE.name} with {len(selected)} module job(s).")


if __name__ == "__main__":
    main()
