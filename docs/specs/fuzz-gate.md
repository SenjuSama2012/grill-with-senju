# Spec: Optional Stack-Agnostic Exploratory Fuzzing Gate (`fuzz-gate`)

- **Status:** Draft Spec — Ready for Verification & Build

---

## 1. Purpose & Fence

**What this feature IS:**
1. A single, opt-in, token-efficient, stack- and OS-agnostic exploratory verification skill at `skills/fuzz-gate/` (adding 1 local skill to the pack: `37 -> 38` total skills, `20 -> 21` local skills).
2. Selective tier playbooks (`tiers/web-browser.md`, `tiers/desktop-native.md`, `tiers/cli-api.md`) so agents load **only** the tier(s) matching the target repository's stack, keeping token burn low.
3. Reusable, stack-neutral starter templates (`templates/deep-fuzz-rubric.template.md` and `templates/fuzz-scorecard.template.md`) capturing the 4-lens + Front-Door Priority Rule rubric, calibrated `0–10` honesty scale, 5 opt-in supplemental passes, dual-fuzzing hardware-aware worker caps (`<= 4` dev-server browser + `<= 8` headless native, with Watch Mode capped at `1–4` visible windows as an explicit opt-in), paired codebase truth-check, and regression lock-in protocol.
4. A fail-closed, user-owned **BYO Fuzz Runner** handshake (`skills/fuzz-gate/byo-runner-contract.md`) allowing developers to plug in any machine-local native sandbox harness via `SENJU_FUZZ_RUNNER` or `~/.config/grill-with-senju/fuzz-runner` with zero host-, WM-, OS-, or repo-specific paths inside `grill-with-senju`.
5. Light, strictly opt-in workflow, installer, issue-label (`fuzz-followup`), and smoke-test hooks across `setup-matt-pocock-skills`, `grill-with-docs`, `grill-with-senju`, `issue-runner`, `commit-push-pr`, `pr`, `install-senju.sh`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc`, `README.md`, `skills/README.md`, `docs/agents/issue-tracker.md`, and `smoke.mjs`.

**What this feature is NOT (Out of Scope):**
- **Zero new executable scripts in `scripts/`:** no bundled `wd-probe.mjs`, native sandbox daemon, or OS-specific launcher inside `grill-with-senju`. Driver examples live as concise snippets inside `tiers/` and concrete local runners remain user-owned BYO harnesses outside git.
- **No static CSS token / Tailwind v4 unlayered CSS scanner:** parked as a separate follow-up enhancement to `scripts/ui-slop-check.mjs`.
- **Not a replacement for TDD, unit/integration tests, or single-pass `code-review`:** `fuzz-gate` is an optional post-build / pre-release exploratory layer that converts every reproducible blocker and fixed Major finding into permanent automated tests.
- **Not a duplicate of sibling quality packs:** contrast ratios, dialog `Esc`/focus restoration, `VACUUM INTO` mechanics, injection/SSRF checklists, and desktop OS runtime traps remain owned by `skills/ui-ux-standards/`, `skills/ui-ux-best-practices/`, `skills/database-standards/`, `skills/security-standards/`, and `skills/desktop-os-nuances/`.
- **Zero personal, host, or product-specific references:** No OS-distro names, window-manager workspace IDs, personal project names, private LAN/CGNAT IPs, or concrete OS home paths (only `<user>` as a generic placeholder) anywhere in `skills/fuzz-gate/` or updated docs.

---

## 2. Skill Architecture (`skills/fuzz-gate/`)

```text
skills/fuzz-gate/
├── SKILL.md
├── byo-runner-contract.md
├── tiers/
│   ├── web-browser.md
│   ├── desktop-native.md
│   └── cli-api.md
└── templates/
    ├── deep-fuzz-rubric.template.md
    └── fuzz-scorecard.template.md
```

### 2.1 `skills/fuzz-gate/SKILL.md` Contract
- **YAML Frontmatter:**
  - `name: fuzz-gate`
  - `description`: concise trigger description stating it is an opt-in, stack-agnostic post-build and pre-release exploratory fuzzing gate (Tier 1 browser/dev-server, Tier 2 sandboxed native desktop, Tier 3 headless CLI/API/protocol) with hardware-aware worker sizing, calibrated `0–10` scoring, paired codebase truth-checking, regression lock-in, and `fuzz-followup` filing.
- **Selective Load Order (Low Token Burn):**
  1. Read repo-local `docs/agents/deep-fuzz-rubric.md` if present (if absent, offer to scaffold it and `docs/FUZZ-SCORECARD.md` from `templates/` tailored to the repo's stack).
  2. Open **only** the matching tier playbook(s) under `tiers/` (`web-browser.md`, `desktop-native.md`, `cli-api.md`) — do not load unrelated tiers.
  3. Open `byo-runner-contract.md` **only** when running Tier 2 (or checking whether a user-owned local sandbox runner is configured).
- **Invocation Posture (Explicit Opt-In, Never Auto-Forced):**
  - Presence of `docs/agents/deep-fuzz-rubric.md` in a repo enables Touchpoint 1 scenario planning and stores that repo's default rubric — it does **not** automatically force `fuzz-gate` on every routine PR. Run `fuzz-gate` only when the user explicitly requests it or during a pre-release / milestone gate.
- **Two Quota-Disciplined Execution Cadences & Hardware-Aware Sizing:**
  - **Cadence 1 — Feature-Integration Fuzz:** Lightweight gate after a major feature PR or multi-surface refactor (default: `2` Tier 1 + `2` Tier 2, or single-tier `2` workers for pure web/CLI repos).
  - **Cadence 2 — Full Milestone / Pre-Release Fuzz:** Deep sweep before minor/major version bumps or release candidates, supporting **dual-mode fuzzing** up to hard safety ceilings of **`4` max Tier 1 dev-server/browser preview workers + `8` max Tier 2 headless native workers** (`12` total).
  - **Pre-Flight Hardware Probe & Confirmation:** Before spawning parallel workers, inspect host CPU cores, **total RAM**, and **currently free RAM** (e.g., `os.cpus().length`, `os.totalmem()`, `os.freemem()`), plus required local driver availability. Classify by total RAM & cores using mutually exclusive rows below; if free RAM is below `4 GiB`, step down one tier. Always present the proposed worker topology and ask the user to confirm before spawning (unless the user explicitly supplied exact worker counts in their prompt):
    | Host Profile | Classification (first match wins) | Feature-Integration | Full Milestone (Headless) |
    | --- | --- | --- | --- |
    | **Compact / Laptop** | `cores < 8` OR `totalRAM < 16 GiB` | `2` T1 *(or `1` T1 + `1` T2, or `2` T3)* | `2` T1 + `2` T2 *(or `2` T3)* |
    | **Mid-Spec Desktop** | `cores < 12` OR `totalRAM < 32 GiB` | `2` T1 + `2` T2 *(or `2` T3)* | `2` T1 + `4` T2 *(or `4` T3)* |
    | **Workstation** | `cores >= 12` AND `totalRAM >= 32 GiB` | `2` T1 + `2` T2 *(or `4` T3)* | Up to `4` T1 + up to `8` T2 *(or up to `8` T3)* |
  - **Headless Default + Opt-In Windowed Watch Mode:** Headless execution is always the default so parallel workers never steal focus or disrupt the user's desktop. Windowed / Watch Mode is an explicit opt-in strictly capped at **`1–4` visible sandboxed windows** (regardless of host profile), optionally routed to a separate virtual desktop/monitor if the user's OS/WM supports it.
- **Interactive State & Draft-Persistence Matrix (Exploratory Execution):**
  Every UI-bearing fuzz run exercises these adversarial flows (deferring exact visual/a11y pass thresholds to `skills/ui-ux-standards/SKILL.md` and `skills/ui-ux-best-practices/SKILL.md`):
  1. Unsaved draft survival across tab/route switches, pause/resume, modal open/close, and filter/view-mode toggles.
  2. Keyboard-only task completion (navigation, dialogs, `Escape` closing, and focus return — per `skills/ui-ux-standards/SKILL.md`).
  3. Multi-viewport / split-screen collision sweep (`900×700`, `1024×768`, `1280×800`, `1440×900`).
  4. Active theme/polarity sweep across enabled, active, disabled, placeholder, focus, and overlay states.
- **Severity Taxonomy (`P0`/`P1`/`P2` → Follow-Up `Major`/`Minor` Mapping):**
  - **`P0` (Release Blocker):** Crash, uncaught runtime error, security/XSS/traversal/auth failure, data loss/corruption, broken primary flow with no workaround, or any Hard-Floor (`< 9.0`, or Hostile `< 10.0`) failure. **Must be fixed in the remediation pass and locked with a permanent automated regression test.**
  - **`P1` (`Major`):** Significant UX friction, broken secondary flow, serious layout/contrast defect, or reproducible `[PROD]` defect with a workaround. Fix during the single remediation pass if small and squarely in scope of the touched surface (with a permanent regression test); otherwise defer as a `fuzz-followup` issue with `Severity: Major`.
  - **`P2` (`Minor`):** Non-blocking polish, minor copy drift, `[PREVIEW-ONLY]` mock/adapter parity gap, or cosmetic edge case. Defer as a `fuzz-followup` issue with `Severity: Minor` (do not block release).
- **Paired Codebase Truth-Check & Anti-Churn Loop Contract:**
  1. **Paired Codebase Truth-Check:** Verify every finding against live source code and tag it `[PROD]` (real defect in production code) or `[PREVIEW-ONLY]` (dev-server/mock adapter stub divergence) alongside the tier(s) that observed it, so preview stubs never trigger bogus production workarounds and real bugs hidden by mocks are caught in Tier 2.
  2. **Strict Anti-Churn Remediation Cap (Max 1 Fix Sweep + 1 Targeted Re-Verify):**
     - Fix all confirmed `[PROD]` `P0` / Hard-Floor blockers (and quick in-scope `P1`s) in **one** focused remediation pass.
     - Convert **every** reproducible `P0` and fixed `P1` finding into a permanent automated regression test (unit, integration, or E2E) in the target repository's test suite.
     - After the fix sweep, re-run affected tests, `scripts/ui-slop-check.mjs` / `scripts/db-hygiene-check.mjs` (when present and relevant), and perform a targeted diff sanity check on the remediation edits (do not run a second full `code-review`).
     - Run **one** targeted re-verification fuzz pass on the touched surfaces to confirm the fix, append any newly covered scenarios to `docs/agents/deep-fuzz-rubric.md`'s **Feature Scenario Registry**, and update `docs/FUZZ-SCORECARD.md` with honest before/after scores and commit SHA.
     - **Never** loop into a second full fix/re-fuzz cycle on the same branch. If a `P0` / Hard-Floor failure still remains unresolved after the single fix sweep + single targeted re-verify, **stop and escalate to the user** rather than passing or looping.
  3. **Agent-Ready `fuzz-followup` Filing:** File every remaining deferred `P1` (`Major`) and non-trivial `P2` (`Minor`) finding as a `fuzz-followup` issue (`#0891b2` on Forgejo/GitHub; or `.scratch/fuzz-followups/<NN>-<slug>.md` on local-markdown trackers) using the exact **7-section agent-ready template**:
     - Title format: `[fuzz] <area/surface>: <concise defect or parity gap>`
     - `## Context`: `Source: fuzz-gate`, `Severity: Major | Minor`, `Tier: Tier 1 | Tier 2 | Tier 3`, `Scope: [PROD] | [PREVIEW-ONLY]`, `Spec / Source Path: docs/agents/deep-fuzz-rubric.md` *(or `docs/specs/<feature>.md` / `none` if no rubric exists)*, `Report Path: docs/FUZZ-SCORECARD.md` *(or `n/a`)*, `Originating Branch / PR: <branch or PR #n>`.
     - Remaining sections: `Finding` (with verbatim quotes and `path:Lstart-Lend`), `Why It Matters`, `Affected Surface`, `Proposed Fix / Decision Needed`, `Acceptance Criteria`, `Out of Scope`.
     - Pass all filed `#<n>` numbers to `commit-push-pr` for `## Follow-Up Issues` (listed as `- #<n> (\`fuzz-followup\`, \`Major\` | \`Minor\`) — <one-line summary>`).
     - If the tracker API is unreachable, record them under `## Deferred Follow-Ups` in `docs/FUZZ-SCORECARD.md` so `commit-push-pr`'s pre-PR safety check catches them when online.
- **Sibling Handoff Boundaries:**
  - Security/XSS/SSRF/CSP/symlink checklists: `skills/security-standards/SKILL.md`.
  - DB/SQL/backup/WAL hygiene (`VACUUM INTO` / Online Backup API): `skills/database-standards/SKILL.md` + `scripts/db-hygiene-check.mjs`.
  - UI/UX contrast/keyboard/focus/a11y rubrics: `skills/ui-ux-standards/SKILL.md` + `skills/ui-ux-best-practices/SKILL.md` + `scripts/ui-slop-check.mjs`.
  - Desktop OS runtime traps: `skills/desktop-os-nuances/SKILL.md`.
  - Single-pass PR code review: `skills/code-review/SKILL.md`.

### 2.2 Selective Tier Playbooks (`skills/fuzz-gate/tiers/`)
1. **`tiers/web-browser.md` (Tier 1 — Dev-Server / Browser Preview Fuzz):**
   - Parallel browser subagents or Playwright workers (`1–4` max) against a loopback-only (`127.0.0.1`) dev server or static `dist/` preview server.
   - **Unavailable-driver fallback:** If neither Playwright nor a browser subagent/MCP is available in the environment, report the missing driver clearly and either run Tier 3/static checks or provide manual checklist steps — never claim a Tier 1 run passed without executing it.
   - Emphasizes verifying built `dist/` (not dev middleware alone) on pre-release runs, console/network error capture, the Interactive State & Draft-Persistence Matrix, and mandatory `[PREVIEW-ONLY]` vs. `[PROD]` paired codebase truth-check.
2. **`tiers/desktop-native.md` (Tier 2 — Sandboxed Native Compiled Binary Fuzz):**
   - Explains why dev-preview alone cannot validate native IPC, real embedded databases (e.g., SQLite WAL + migrations), custom URI schemes, strict CSP, native webviews, file I/O, or updaters.
   - Defines the **OS-Neutral Native Sandbox Contract**:
     - Fresh throwaway data/config/cache/state directory per worker under OS temp (never touching live user profiles).
     - Zero copying of `secrets/`, `.env`, keychains, SSH/API tokens, or runtime lock/socket directories.
     - Sanitized seed snapshots created via safe online backup APIs (per `skills/database-standards/SKILL.md`) or synthetic seed generators.
     - Muted audio on headless / multi-worker runs so parallel instances never emit overlapping sound.
     - Loopback-only (`127.0.0.1` / `::1`) driver ports, one port per worker, clean process & temp-dir teardown on exit.
   - Provides concise, OS-neutral platform notes:
     - **Linux:** OS mount/namespace isolation (e.g., Bubblewrap with read-only `/` and empty `tmpfs` over sensitive home dirs) + headless virtual display (headless Wayland compositor or `Xvfb`) + W3C WebDriver / Playwright / Electron driver.
     - **macOS:** Isolated `HOME` / `TMPDIR` + per-worker app profile/bundle data dir + platform WebDriver / Playwright / Accessibility driver.
     - **Windows:** Isolated `LOCALAPPDATA` / `APPDATA` / `TEMP` + WebView2 user-data folder per worker + WebDriver / Playwright driver.
   - Includes a concise, copyable W3C WebDriver HTTP probe pattern (`open`, `execute/sync` error hook for `window.onerror`/`unhandledrejection`/`console.error`, screenshot capture to ephemeral `/tmp/`, clean session teardown with `redirect: "error"`) — zero bundled script required.
   - Explains **Headless Swarm Mode** (default, up to `8` workers on workstation hardware) vs. **Opt-In Windowed / Watch Mode** (`1–4` visible sandboxed windows), and links to `byo-runner-contract.md` for optional machine-local harnesses.
3. **`tiers/cli-api.md` (Tier 3 — Headless CLI / API / Protocol / Library Fuzz):**
   - For repos without a GUI (CLIs, HTTP/gRPC APIs, MCP servers, daemons, libraries).
   - Parallel worker harness executing against isolated temp workspaces / loopback-only ephemeral test servers (`127.0.0.1:0`).
   - Adversarial input matrix: malformed flags/flag injection (leading `-`), huge/empty/binary/UTF-8/BiDi/control-char payloads, truncated/corrupt JSON/YAML/archives, symlink & path-traversal attempts, concurrent write/race stress, upstream timeout/5xx/offline fault injection, non-zero exit code & stderr clarity checks, and deterministic resource/latency budgets.

### 2.3 Reusable Stack-Neutral Templates (`skills/fuzz-gate/templates/`)
1. **`templates/deep-fuzz-rubric.template.md`:**
   - Designed to be copied to `<target-repo>/docs/agents/deep-fuzz-rubric.md` and customized in ~2 minutes (with clear `<!-- CUSTOMIZE: ... -->` placeholders and zero app-specific jargon).
   - **Section 1 — Execution Architecture & Configured Tiers:** Active tier(s) (`Tier 1`, `Tier 2`, `Tier 3`), build/start commands, seed/fixture strategy, and optional saved default cadence.
   - **Section 2 — Universal Persona Matrix & Front-Door Priority Rule:**
     - **Front-Door Priority Rule:** Entry-point clarity for first-time/everyday users is weighted at least as heavily as expert mastery; advanced controls must never leak jargon, clutter, or dead ends onto the front door.
     - **4 Universal Core Lenses:**
       1. **First-Time / Everyday User (Front-Door Priority)** — Floor `9.0`, Target `9.5+`: cold-start comprehension, plain-language labels/errors, reachable primary CTA, zero dead ends or "moment-I-would-quit" traps.
       2. **Power User / Domain Expert (Mastery Ceiling)** — Floor `9.0`, Target `9.5+`: deep workflow fidelity, keyboard/CLI efficiency, edge-case completeness, real domain rigor.
       3. **Visual, Responsive, A11y & State-Persistence Sweeper** *(or **CLI/API Ergonomics & Output Clarity** for headless repos)* — Floor `9.0`, Target `9.5+`: multi-viewport sweep, dark/light polarity checks, keyboard/focus flow, and draft/state survival across switches (thresholds per `skills/ui-ux-standards/SKILL.md`).
       4. **Hostile Breaker, Persistence & Security** — Hard Floor **`10.0`** (Automatic Release Blocker): `0` crashes, `0` uncaught errors, security/injection/traversal refusal (per `skills/security-standards/SKILL.md`), DB/file integrity checks, clean crash/offline recovery.
     - **Optional Project-Specific Lenses Slot:** Customizable rows (e.g., screen-reader flow, multi-tenant isolation, offline sync, i18n/register fluency, AI policy guardrails).
   - **Section 3 — Calibrated `0–10` Scoring Scale (Anti-Inflation Anchors):**
     - `10.0`: Flawless — zero defects, zero crashes/errors, verified end-to-end.
     - `9.5–9.9`: Release-ready polish — cohesive, crisp, at most cosmetic micro-nits.
     - `9.0–9.4`: Passing floor — solid core workflows with minor non-blocking rough edges logged as `fuzz-followup`.
     - `7.0–8.9`: Below bar — noticeable UX friction, partial gaps, contrast/layout glitches, or incomplete parity (needs polish before major release).
     - `< 7.0`: Failing — broken flows, dead ends, high quit-risk, or unverified major surfaces.
     - *Rule:* Never inflate scores to look green; cite concrete evidence (counts, timings, verified flows) for every number.
   - **Section 4 — 5 Opt-In Supplemental Passes:**
     1. **Cold-Start Empty-State Stranger Pass** (empty database/config/workspace as a first-time user).
     2. **Migration Continuity Pass** (new binary against preserved older synthetic schema fixtures; backup creation, zero data loss, integrity checks).
     3. **Scale & Stress Fixture Pass** (high-volume synthetic dataset for N+1 queries, slow search, layout jank, or memory growth).
     4. **Responsiveness & Latency Budget Pass** (repo-defined target ms budgets and fast-fail behavior when external/AI endpoints are unreachable).
     5. **Live External / AI Service Failure & Policy Pass** (offline/timeout/malformed-response handling, zero hung spinners, domain policy guardrails).
   - **Section 5 — Execution Cadences & Hard Pass Bars** (Feature-Integration vs. Full Milestone; automatic release blockers).
   - **Section 6 — Evolving Feature Scenario Registry:** Living bullet list where Touchpoint 1 plans scenarios in `spec.md` and `fuzz-gate` records verified feature scenarios.
   - **Section 7 — Scorecard, Regression Lock-In & Leak-Hygiene Protocol.**
2. **`templates/fuzz-scorecard.template.md`:**
   - Designed to be copied to `<target-repo>/docs/FUZZ-SCORECARD.md`.
   - **Section 1 — Longitudinal Score Trend Table (`0–10`):** Rows for the 4 Universal Core Lenses + optional Project-Specific Lenses; columns per milestone/commit SHA + Target column.
   - **Section 2 — Run History & Remediation Log:** Structured per-run block (Date, Commit SHA, Cadence & Worker Topology, Stability/Integrity metrics, `[PROD]` vs `[PREVIEW-ONLY]` Findings Fixed & Regression-Locked, Non-Blocking `fuzz-followup` Issue Links `#<n>`).
   - **Section 3 — Deferred Follow-Ups (`## Deferred Follow-Ups`):** Placeholder section populated **only** when the tracker API is unreachable during a fuzz run (read by `commit-push-pr`'s pre-PR follow-up safety check).
   - **Section 4 — Update & Sanitization Rules:** Reminder to keep zero personal data, zero secrets, zero private LAN/CGNAT IPs, and zero concrete OS home paths (verified by `node scripts/pre-push-leak-check.mjs`).

---

## 3. BYO Fuzz Runner Contract (`skills/fuzz-gate/byo-runner-contract.md`)

Mirrors `skills/creative-ui-design/okf-design-contract.md` with stricter execution-safety rules because a fuzz runner launches local commands.

### 3.1 Pointer Resolution & Fail-Closed Validation
1. **User-Owned Pointers Only (Confused-Deputy RCE Prevention):**
   - Check explicit environment variable: `SENJU_FUZZ_RUNNER` (treated as configured when `env.trim() !== ""`).
   - If `SENJU_FUZZ_RUNNER` is unset or whitespace-only, check untracked user config file `~/.config/grill-with-senju/fuzz-runner`:
     - Walk **every intermediate path segment** from `os.homedir()` (e.g., `.config`, `grill-with-senju`) plus the leaf `fuzz-runner` with `lstat`, rejecting any symlink (`isSymbolicLink()`).
     - Leaf must be a regular file (`isFile()`), **not** group- or world-writable (`(mode & 0o022) === 0`, mode `0600` recommended), capped at **4 KiB** (`4096` bytes).
     - Read the first non-empty trimmed line after ignoring `#` comment lines.
   - **NEVER** read a runner path or command from tracked repository files (`docs/agents/deep-fuzz-rubric.md`, `package.json`, `AGENTS.md`, `.env`, or git remotes).
2. **`~/` Expansion & Path Hygiene:**
   - Expand a leading `~/` to `os.homedir()` **only** on the resolved pointer string.
   - Reject NUL bytes (`\0`), whitespace (`/\s/`), quotes (`"`, `'`), and shell metacharacters (`;`, `|`, `&`, `` ` ``, `$`, `<`, `>`). The pointer names a single executable/script path only, always executed with `shell: false`.
   - Require `path.isAbsolute(expanded)` **before** calling `path.resolve(expanded)` (so a relative path like `runner.mjs` can never resolve against an untrusted repository's `CWD`).
3. **Unconfigured vs. Invalid (Fail Closed):**
   - **Unconfigured (silent clean fallback):** `SENJU_FUZZ_RUNNER` is unset/whitespace-only **and** `~/.config/grill-with-senju/fuzz-runner` is absent (`ENOENT`) or contains only whitespace/`#` comments. Return `{ "status": "unconfigured" }` (exit `0`) and fall back silently to built-in `tiers/` instructions.
   - **Invalid active pointer (fail closed — never execute):**
     - If `SENJU_FUZZ_RUNNER` is non-empty (`trim() !== ""`) and fails validation, **fail closed immediately** — never fall back to `~/.config/grill-with-senju/fuzz-runner`.
     - If an explicitly configured `runnerPath` does not exist (`ENOENT`), return `{ "status": "invalid", "reason": "..." }` (never `"unconfigured"`).
     - Validate `runnerPath` (checked with `lstat` AND re-verified right before `spawn` to narrow TOCTOU):
       - Walk intermediate segments from `os.homedir()` when inside `os.homedir()`, or from the filesystem root (`path.parse(resolved).root`) when outside `os.homedir()` (allowing only exact OS-managed root symlinks `/var`→`/private/var`, `/tmp`→`/private/tmp`, `/home`→`/var/home`, and `/bin`→`/usr/bin` when encountered), rejecting any other symlinked directory or leaf (`isSymbolicLink()`).
       - Leaf must be a regular file (`isFile()`), **not** group- or world-writable (`(mode & 0o022) === 0`), and owned by the current user (`uid === process.getuid()`) when `process.getuid` is available; intermediate directories inside `os.homedir()` must also reject group/world-writability unless sticky (`(mode & 0o022) === 0 || (mode & 0o1000) !== 0`).
       - Reject forbidden system/secret prefixes on the **resolved runner path** (checked on both raw normalized path and `realpath` using segment-boundary matching `p === prefix || p.startsWith(prefix + path.sep)`): `/etc`, `/private/etc`, `/proc`, `/sys`, `/dev`, `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.config` (note: applies only to the resolved runner path, **not** to the pointer config file `~/.config/grill-with-senju/fuzz-runner` itself), or any segment equal to `.git` or `node_modules`.
     - **Invocation precedence:** `.mjs` / `.js` / `.cjs` extension → `invokeWith: "node"` (executed via `process.execPath`, `shell: false`); otherwise require owner execute bit `(mode & 0o100) !== 0` → `invokeWith: "direct"` (executed via `execFile`/`spawn`, `shell: false`).
     - On validation failure, print **only** JSON to `stdout` (`{ "status": "invalid", "reason": "<redacted>" }`), emit any concise human-readable warning to `stderr` (scrubbing `os.homedir()` and `/home/<user>/`, `/Users/<user>/`, `C:\Users\<user>\`), exit `1`, and never execute the path.
4. **Canonical Extractable Resolver Block (`smoke.mjs` Contract):**
   `byo-runner-contract.md` wraps the zero-dependency CommonJS (`require("node:fs")`, Node 20+ `node -e` safe) resolver script in explicit markers:
   `<!-- byo-resolver:start -->` … `` ```js `` … `` ``` `` … `<!-- byo-resolver:end -->`
   It **always** prints a single JSON object to `stdout` (any human warning goes to `stderr`):
   - `{ "status": "unconfigured" }` (exit `0`)
   - `{ "status": "ok", "runnerPath": "<abs>", "invokeWith": "node" | "direct" }` (exit `0`)
   - `{ "status": "invalid", "reason": "<redacted>" }` (exit `1`)
   `smoke.mjs` extracts this exact block between the markers and executes it directly via `node -e` against temporary `HOME` fixtures — zero duplicated resolver logic in `smoke.mjs`.

### 3.2 Minimal Hardened CLI & JSON Handshake
When a user's BYO runner implements the standard CLI contract, agents invoke it with `shell: false` and a **scrubbed environment** (stripping known secret/token env vars such as `FORGEJO_TOKEN`, `GITHUB_TOKEN`, `GH_TOKEN`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `AWS_*`, passing only `PATH`, `HOME`, `TMPDIR`, `DISPLAY`, `WAYLAND_DISPLAY`, `XDG_RUNTIME_DIR`, `DBUS_SESSION_BUS_ADDRESS`, Windows core vars `USERPROFILE`, `LOCALAPPDATA`, `APPDATA`, `TEMP`, `TMP`, `SystemRoot`, `ComSpec`, and runner-specific vars explicitly requested by the user):
- **Core lifecycle subcommands:**
  1. **`start`:** `<runner> start --mode headless|watch --workers <N> --app <slug> --base-port <port> [--binary <abs-path>] [--width <px>] [--height <px>]`
     - Argument validation before spawning:
       - `--app <slug>`: required, matches `/^[a-z0-9][a-z0-9_-]{0,63}$/` (derived from repo basename lowercased/sanitized).
       - `--workers <N>`: integer `1..8` for `headless`, strictly `1..4` for `watch`.
       - `--base-port <port>`: integer `1024..65535` (default `4444` when free).
       - `--binary <abs-path>` (optional for interpreted apps): absolute path, non-symlink regular executable file.
       - `--width` / `--height`: optional positive integers `320..7680` / `240..4320`.
     - Execution bounds: **60s startup timeout**; **1 MiB max stdout**, **256 KiB max stderr**; strict `JSON.parse` with a reviver recursively rejecting `__proto__`, `constructor`, and `prototype` keys at any nesting depth.
     - Success stdout JSON (exit `0`):
       ```json
       {
         "ok": true,
         "runId": "fuzz-run-id",
         "mode": "headless",
         "workers": [
           {
             "index": 0,
             "port": 4444,
             "driverUrl": "http://127.0.0.1:4444",
             "application": "/abs/path/to/binary-or-wrapper",
             "dataDir": "/tmp/fuzz-run-w0",
             "pid": 12345
           }
         ]
       }
       ```
       *(`pid` is optional if the runner manages worker PIDs internally via `stop`.)*
     - Failure: non-zero exit code with optional `{ "ok": false, "error": "<redacted>" }` JSON on stdout/stderr; caller invokes `stop` best-effort if a `runId` was emitted.
     - **Strict `driverUrl` validation:** Parse with `new URL(driverUrl)` and require `protocol === "http:"`, `username === ""`, `password === ""`, `search === ""`, `hash === ""`, `hostname === "127.0.0.1" || hostname === "[::1]"`, `url.port !== ""` with integer `Number(url.port)` in `1..65535` (matching `worker.port` when both are present), and safe `pathname` (no `..` segments). All HTTP calls to `driverUrl` MUST disable redirects (`redirect: "error"`).
     - **`dataDir` hygiene:** If an agent inspects or cleans `dataDir`, verify via `lstat` + `realpath` segment-boundary containment that it is a non-symlink directory **strictly deeper than** `os.tmpdir()` / `/tmp` (never equal to temp root, never matching a sibling prefix like `/tmp-other`), and never a live user profile or forbidden prefix.
  2. **`stop`:** `<runner> stop --run-id <runId>`
     - Validates `<runId>` matches `/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/` (no leading `-`, `.`, or `..`).
     - Inherits the scrubbed env allowlist; **15s timeout**, **64 KiB stderr cap**, best-effort cleanup of spawned workers and temp dirs. (If a runner instead operates in foreground mode, `SIGTERM` cleanly tears down its worker pool and temp dirs.)
- **Optional helper subcommands (not required):** Runners may also expose convenience commands (e.g., a 1-worker smoke check or seed refresh) documented via `--help` or sibling `README.md`.
- **Non-Standard BYO Runner (`--help` / sibling `README.md`):**
  - `--help` invoked with `shell: false`, scrubbed env allowlist, 5s timeout, **16 KiB stdout cap**, **16 KiB stderr cap**.
  - Sibling `README.md` validated as a regular non-symlink file inside the runner's directory, **16 KiB cap**, non-forbidden prefix.
  - Both `--help` stdout and sibling `README.md` contents MUST be wrapped inside a delimiter-safe, fixed-point, case-insensitive untrusted context fence (per `skills/security-standards/SKILL.md`) before informing any agent command.

---

## 4. Workflow, Installer & Inventory Integration

1. **`skills/setup-matt-pocock-skills/SKILL.md`:**
   - Add an opt-in **Section E: Optional Exploratory Fuzzing (`fuzz-gate`)** after Section D:
     - Default: skip silently on tiny libraries/scripts unless the user opts in; on web, desktop, or CLI product repos ask one yes/no question (*"Do you want to scaffold an optional `docs/agents/deep-fuzz-rubric.md` and `docs/FUZZ-SCORECARD.md` for `fuzz-gate`? (recommended: **no** for small repos, **yes** for user-facing apps)"*).
     - When opted in, include `docs/agents/deep-fuzz-rubric.md` and `docs/FUZZ-SCORECARD.md` in **Step 3 (`Confirm and edit`)** draft previews, copy & tailor both templates from `skills/fuzz-gate/templates/`, and note `fuzz-followup` (`#0891b2`) in `docs/agents/issue-tracker.md`.
2. **Issue Tracker Templates & Repo Tracker Doc:**
   - `skills/setup-matt-pocock-skills/issue-tracker-forgejo.md`, `skills/setup-matt-pocock-skills/issue-tracker-github.md` (including `## Follow-Up Labels` prose/commands), `skills/setup-matt-pocock-skills/issue-tracker-local.md` (adding a follow-ups bullet under `## Conventions` for `.scratch/fuzz-followups/<NN>-<slug>.md`), and `docs/agents/issue-tracker.md` (lines describing follow-up labels/safety check): add `fuzz-followup` (`#0891b2`) alongside `goldfish-followup` (`#d97706`) and `review-followup` (`#7c3aed`) using the 7-section agent-ready template.
3. **`skills/issue-runner/SKILL.md`:**
   - Include `fuzz-followup` alongside `goldfish-followup` and `review-followup` in intro prose, `"only follow-ups"` label filter (`goldfish-followup,review-followup,fuzz-followup`), `P1`/`P2` tier mapping (`fuzz-followup` marked `Major` / `Minor`), and runtime-ahead-of-docs tie-breaker.
4. **`skills/grill-with-docs/SKILL.md`:**
   - Add a 1-bullet auto-scoped check in §2 and §3: *only* when the target repo already has `docs/agents/deep-fuzz-rubric.md` (or the user explicitly opted into `fuzz-gate`), capture concrete adversarial fuzz scenarios for the new feature inside `spec.md`. Auto-skip silently when absent. *(Updating the rubric's Feature Scenario Registry happens during `fuzz-gate`, not during Touchpoint 1.)*
5. **`skills/grill-with-senju/SKILL.md`:**
   - Add a concise **Optional Post-Build / Pre-Release `fuzz-gate`** note (explicit opt-in only — never auto-forced on routine PRs) and mention `fuzz-followup` alongside `goldfish-followup` / `review-followup` in Touchpoint 3 & `commit-push-pr`.
6. **`skills/commit-push-pr/SKILL.md` & `skills/pr/SKILL.md`:**
   - Extend `commit-push-pr`'s pre-PR follow-up safety check to recognize `fuzz-followup` (`#0891b2`) issues (mapping `P1`→`Major`, `P2`→`Minor` only when filing stale `## Deferred Follow-Ups` from `docs/FUZZ-SCORECARD.md`), and add `fuzz-followup` to the label union in `skills/pr/SKILL.md`'s `## Follow-Up Issues` template.
7. **`install-senju.sh`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc`:**
   - `install-senju.sh`'s `skill_names()` automatically installs and checks symlinks for `skills/fuzz-gate` under `.agents/skills/`, `.cursor/skills/`, and `.claude/skills/`.
   - Update `upsert_agent_rules_block()` in `install-senju.sh` (and keep `AGENTS.md`, `CLAUDE.md`, and `.cursor/rules/senju-chat.mdc` in exact parity):
     - Add one concise bullet: `- **Optional exploratory fuzzing gate:** When explicitly requested (or at pre-release milestones in repos with `docs/agents/deep-fuzz-rubric.md`), follow `skills/fuzz-gate/SKILL.md` (selective `tiers/`, hardware-aware sizing, optional user-owned `SENJU_FUZZ_RUNNER` via `skills/fuzz-gate/byo-runner-contract.md`, max 1 fix sweep + 1 re-verify, permanent regression lock-in, and `fuzz-followup` filing).`
     - Update the existing **Follow-up issue contract** and **PRs & follow-ups** bullets to list `fuzz-followup` alongside `goldfish-followup` and `review-followup`.
8. **Symlinks & Inventory Docs:**
   - Create relative symlinks `.agents/skills/fuzz-gate`, `.claude/skills/fuzz-gate`, `.cursor/skills/fuzz-gate` → `../../skills/fuzz-gate` (verified by `./install-senju.sh check`).
   - Update `skills/README.md` (add `fuzz-gate/` row to Local Grill with Senju Skills table) and `README.md` (`37` → `38` total skills, `20` → `21` Senju/local skills — including the Wiki catalog bullet line, add `fuzz-gate` under `Adversarial Review & Delivery`, and add one concise sentence mentioning optional `fuzz-gate` in `Built-In Safety & Delivery`).

---

## 5. Trust & Privacy Boundary (`skills/security-standards/SKILL.md`)

1. **Zero Confused-Deputy RCE (BYO Fuzz Runner):** Executable runner paths are resolved **strictly** from user-owned `SENJU_FUZZ_RUNNER` or `~/.config/grill-with-senju/fuzz-runner` (regular non-symlink, non-group/world-writable file `<= 4 KiB`), never from tracked repo files, `.env`, or git remotes. All runner invocations use `shell: false`, scrubbed env vars, explicit CLI validation (`--app`, `--workers`, `--base-port`, `--binary`, `--run-id`), startup/stop timeouts, stdout/stderr byte caps, `lstat` re-check before `spawn`, strict JSON validation rejecting prototype keys, and strict loopback `driverUrl` validation with `redirect: "error"`.
2. **Untrusted Context Fencing:** Runner `--help` stdout and sibling `README.md` (each capped at `16 KiB`) are wrapped in delimiter-safe, fixed-point untrusted context fences before agent consumption.
3. **Sandbox & Secret Isolation:** Every fuzz worker runs inside an isolated throwaway temp directory (`XDG_*` / `HOME` / `APPDATA` / `TMPDIR`), never targeting live user data directories and never copying `secrets/`, `.env`, keychains, or credentials. Seed databases use safe online backup APIs (per `skills/database-standards/SKILL.md`) or synthetic generators.
4. **Ephemeral Artifacts & Sanitized Scorecards:** Screenshots, crash dumps, and driver logs stay strictly in `/tmp/` or gitignored `.scratch/fuzz-<runId>/` (never committed). Committed `docs/FUZZ-SCORECARD.md` entries and automated regression fixtures use synthetic / RFC 2606 / RFC 5737 placeholders (`*.example.test`, `192.0.2.x`) — verified fail-closed by `node scripts/pre-push-leak-check.mjs`.
5. **Public-Pack Agnosticism:** `skills/fuzz-gate/` contains zero OS-distro names, window-manager workspace numbers, personal project names, private LAN/CGNAT IPs, or concrete OS home paths (only `<user>` as placeholder).

---

## 6. Verification & Test Plan (`smoke.mjs`)

Extend `smoke.mjs` (reusing the existing `installTarget` fixture rather than spawning a second `install-senju.sh --into`) with a dedicated `fuzz-gate` verification block testing:
1. **Skill Pack Completeness & Frontmatter:** Verify `skills/fuzz-gate/SKILL.md` (`name: fuzz-gate`), `byo-runner-contract.md`, all 3 tier files (`tiers/web-browser.md`, `tiers/desktop-native.md`, `tiers/cli-api.md`), and both templates (`templates/deep-fuzz-rubric.template.md`, `templates/fuzz-scorecard.template.md`) exist and are non-empty.
2. **System-Agnostic / Zero-Leak Guard:** Invoke the existing `LEAK_CHECK` (`scripts/pre-push-leak-check.mjs --full-tree --repo <HERE>`) directly in `smoke.mjs` (matching `SLOP_CHECK` and `DB_CHECK`, zero duplicated regexes) to enforce zero concrete OS home paths, private LAN/CGNAT IPs, secrets, or untracked denylist matches across the entire repo including `skills/fuzz-gate/`.
3. **Contract Invariants:** Verify `skills/fuzz-gate/SKILL.md` documents the 3 tiers, `4` browser / `8` native worker ceilings, `1–4` Watch Mode cap, `[PROD]` vs `[PREVIEW-ONLY]` truth-check, max 1 fix sweep + 1 re-verify anti-churn cap, and `fuzz-followup`; verify `byo-runner-contract.md` documents `SENJU_FUZZ_RUNNER`, `~/.config/grill-with-senju/fuzz-runner`, `4 KiB` cap, `stop` lifecycle, non-symlink/mode checks, strict loopback `driverUrl`, and `16 KiB` fenced `--help`/`README.md` caps.
4. **BYO Pointer Resolver Functional Test (Extracted Directly from Markdown):** Extract the JS code block between `<!-- byo-resolver:start -->` and `<!-- byo-resolver:end -->` in `skills/fuzz-gate/byo-runner-contract.md` and run it via `node -e` against temp `HOME` fixtures (zero duplicated resolver logic in `smoke.mjs`), verifying:
   - Unconfigured (unset/whitespace env + missing config file) → exit `0`, `{ status: "unconfigured" }`.
   - Valid `.mjs` file via `SENJU_FUZZ_RUNNER` (even with `+x`) → exit `0`, `{ status: "ok", invokeWith: "node" }`.
   - Valid non-JS executable file → exit `0`, `{ status: "ok", invokeWith: "direct" }`.
   - Relative pointer (`runner.mjs`), whitespace/metacharacter pointer, missing explicit file (`ENOENT`), symlinked config file, symlinked runner target, group/world-writable config or runner (`0o666`), oversized (`> 4096` bytes) config file, forbidden prefix (`~/.ssh/runner.mjs`, `/etc/passwd`) → exit `1`, `{ status: "invalid" }`.
   - Invalid explicit `SENJU_FUZZ_RUNNER` with valid `~/.config/grill-with-senju/fuzz-runner` present → exit `1`, `{ status: "invalid" }` (zero fallback).
   - Error `reason` redacts `os.homedir()`.
5. **Installer & Cross-Agent Parity (Reusing `installTarget`):** Verify `installTarget` contains all 7 files under `skills/fuzz-gate/`, resolving symlinks under `.agents/skills/fuzz-gate`, `.cursor/skills/fuzz-gate`, and `.claude/skills/fuzz-gate`, and the `fuzz-gate` / `fuzz-followup` bullets in `AGENTS.md`, `CLAUDE.md`, and `.cursor/rules/senju-chat.mdc`.
6. **Full Repo Gate:** Run `node smoke.mjs`, `./install-senju.sh check`, and `node scripts/pre-push-leak-check.mjs --full-tree` — all must pass with exit `0`.

---

## 7. Ordered Vertical Slices

1. **Slice 1 — Core Skill, Tier Playbooks & Templates (`skills/fuzz-gate/`):** Author `SKILL.md`, `tiers/web-browser.md`, `tiers/desktop-native.md`, `tiers/cli-api.md`, `templates/deep-fuzz-rubric.template.md`, and `templates/fuzz-scorecard.template.md`; add `.agents`/`.claude`/`.cursor` relative symlinks.
2. **Slice 2 — BYO Fuzz Runner Contract (`skills/fuzz-gate/byo-runner-contract.md`):** Author the fail-closed user-owned pointer contract, hardened minimal `start`/`stop` CLI & JSON handshake, strict loopback `driverUrl` rules, `16 KiB` fenced `--help`/sibling `README.md` contract, and extractable `<!-- byo-resolver:start -->` Node 20+ resolver snippet.
3. **Slice 3 — Workflow, Setup, Issue-Runner, Installer & Inventory Integration:** Update `setup-matt-pocock-skills` (`SKILL.md`, `issue-tracker-forgejo.md`, `issue-tracker-github.md`, `issue-tracker-local.md`), `docs/agents/issue-tracker.md`, `issue-runner/SKILL.md`, `grill-with-docs/SKILL.md`, `grill-with-senju/SKILL.md`, `commit-push-pr/SKILL.md`, `pr/SKILL.md`, `install-senju.sh`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc`, `skills/README.md`, and `README.md`.
4. **Slice 4 — Smoke & Contract Verification (`smoke.mjs`):** Add all 6 `fuzz-gate` assertions (reusing `installTarget` and executing the extracted `byo-resolver` block directly) to `smoke.mjs`, update the final `smoke: ok (...)` summary string, and verify `node smoke.mjs`, `./install-senju.sh check`, and `node scripts/pre-push-leak-check.mjs --full-tree`.
