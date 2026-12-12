# Senju Pack Upgrades (14 Tracked Improvement Cards · 3 Waves)

## 1. Overview & Goals

Upgrade the `grill-with-senju` skill pack (`skills/`, `install-senju.sh`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc`, `README.md`, `skills/README.md`, `smoke.mjs`) to land **14 concrete workflow, UX, security, release-packaging, language-rule, and desktop-OS improvements** harvested from real-world engineering runs.

All 14 items are organized into **3 vertical-slice waves** within this single spec so cross-file updates stay consistent, `smoke.mjs` verifies every executable behavior, and the user can ship all 3 waves in one autonomous `/goal` run or scope `/goal` wave-by-wave.

### Card-to-Wave Traceability Matrix

| Wave | Card # | Summary | Target Files |
| --- | --- | --- | --- |
| **Wave 1 — Harness UX** | **#164** | `grill-with-ui` unlock key `--copy` + mandatory chat/terminal handoff | `skills/grill-with-ui/server.mjs`, `skills/grill-with-ui/page.html`, `skills/grill-with-ui/SKILL.md`, `skills/grill-with-docs/SKILL.md`, `skills/grill-with-senju/SKILL.md`, `install-senju.sh`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc`, `smoke.mjs` |
| **Wave 1 — Harness UX** | **#171** | `improve-codebase-architecture` loopback HTTP preview + harness browser auto-open | `skills/improve-codebase-architecture/preview.mjs` (new), `skills/improve-codebase-architecture/SKILL.md`, `smoke.mjs` |
| **Wave 2 — Workflow, Goldfish, Security & Releases** | **#187** | Goldfish → Spec & Slice Summary + Ready-to-Paste `/goal` Handoff (All / Scoped / Interactive) | `skills/grill-with-senju/SKILL.md`, `skills/goldfish/SKILL.md`, `install-senju.sh`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc` |
| **Wave 2 — Workflow, Goldfish, Security & Releases** | **#199** | Anti-Drift Workflow, Git Leak Recovery & Pinned Toolchains | `skills/setup-matt-pocock-skills/SKILL.md`, `skills/public-release/SKILL.md`, `skills/grill-with-senju/SKILL.md`, `skills/goldfish/SKILL.md`, `skills/implement-spec/SKILL.md`, `skills/implement/SKILL.md` |
| **Wave 2 — Workflow, Goldfish, Security & Releases** | **#197** | Static `dist/` Verification & Desktop Scaffold / Vite Dev-Server Hardening | `skills/implement-spec/SKILL.md`, `skills/code-review/SKILL.md`, `skills/security-standards/SKILL.md`, `skills/goldfish/SKILL.md` |
| **Wave 2 — Workflow, Goldfish, Security & Releases** | **#198** | AppSec Edge Cases (Percent-Encoded Paths, Archive Symlinks, PowerShell, Private Release Headers) | `skills/security-standards/SKILL.md`, `skills/code-review/SKILL.md` |
| **Wave 2 — Workflow, Goldfish, Security & Releases** | **#196** | CI/CD & Release Packaging Rules (Forgejo v3 SHA Pins, `$RUNNER_TEMP`, `actions/checkout`, `GH_REPO`, `appimagetool`) | `skills/public-release/SKILL.md`, `skills/security-standards/SKILL.md` |
| **Wave 2 — Workflow, Goldfish, Security & Releases** | **#192** | Security & Pre-Push Rules (LLM Fencing, Fail-Closed Loaders, Module Clipboard, RFC Test Hosts) | `skills/security-standards/SKILL.md`, `skills/code-review/SKILL.md` |
| **Wave 2 — Workflow, Goldfish, Security & Releases** | **#193** | Goldfish & CI/CD Hardening (Pre-Goldfish Live-Repo Grep, Pausable HITL Timeouts, Multi-OS Release Resilience) | `skills/grill-with-senju/SKILL.md`, `skills/goldfish/SKILL.md`, `skills/security-standards/SKILL.md`, `skills/public-release/SKILL.md` |
| **Wave 3 — Language Rules, UI/UX & Desktop OS** | **#188** | Rust Rules: Tokio Cold-Boot Reactor Context (`async-runtime-context.md`) & RAII Concurrency Slot Guards (`conc-raii-slot-guard.md`) | `skills/rust-best-practices/rust/rules/async-runtime-context.md` (new), `skills/rust-best-practices/rust/rules/conc-raii-slot-guard.md` (new), `skills/rust-best-practices/SKILL.md` |
| **Wave 3 — Language Rules, UI/UX & Desktop OS** | **#190** | React & UI Rules: StrictMode Re-Arming, Ref-Stabilized Listeners / TOCTOU, Portal Fixed Modals | `skills/react-best-practices/react/rules/effect-strictmode-rearm.md` (new), `skills/react-best-practices/react/rules/effect-callback-ref-toctou.md` (new), `skills/react-best-practices/SKILL.md`, `skills/ui-ux-standards/SKILL.md`, `skills/code-review/SKILL.md` |
| **Wave 3 — Language Rules, UI/UX & Desktop OS** | **#191** | TypeScript Rules: Tri-State Tagged Unions, Prototype-Safe Lookups, Wire-Casing Parity | `skills/typescript-best-practices/typescript/rules/narrow-tristate-tagged-union.md` (new), `skills/typescript-best-practices/typescript/rules/narrow-prototype-safe-lookup.md` (new), `skills/typescript-best-practices/typescript/rules/wire-casing-parity.md` (new), `skills/typescript-best-practices/SKILL.md` |
| **Wave 3 — Language Rules, UI/UX & Desktop OS** | **#200** | UI Hard Failures (Drag-Then-Click, Dialog Initial Focus & Backdrop Cancel, Deep-Link Filter Reveal) | `skills/ui-ux-standards/SKILL.md`, `skills/code-review/SKILL.md` |
| **Wave 3 — Language Rules, UI/UX & Desktop OS** | **#189** | New Optional Skill: `skills/desktop-os-nuances/SKILL.md` | `skills/desktop-os-nuances/SKILL.md` (new), `skills/security-standards/SKILL.md`, `skills/ui-ux-standards/SKILL.md`, `skills/README.md`, `README.md`, `install-senju.sh`, `smoke.mjs` |

---

## 2. Wave 1 — Harness UX Fixes (`#164`, `#171`)

### 2.1 Card #164 — `grill-with-ui` Unlock Key `--copy` & Mandatory Chat/Terminal Contract

#### Problem
`skills/grill-with-ui/server.mjs` requires `x-grill-token` on `/state`, `/events`, and `/send` and intentionally omits the secret from URLs. Running `node skills/grill-with-ui/server.mjs token --session <dir>` prints the raw token so users have to highlight and copy it manually, while piping into `wl-copy` is Wayland-only and exits silently with no confirmation.

#### CLI Contract (`skills/grill-with-ui/server.mjs`)
Add a boolean `hasFlag(name)` helper (checking `argv.includes("--" + name)` without requiring a following value, so both `token --session <dir> --copy` and `token --copy --session <dir>` work) and extend `cmdToken()` and the Usage string (`server.mjs:955`):
```sh
node skills/grill-with-ui/server.mjs token --session <dir> [--copy]
```
1. **Without `--copy` (backward-compatible):** Existing behavior is unchanged — writes `<secret>\n` to stdout and exits `0` (preserving existing scripts and `smoke.mjs`).
2. **With `--copy`:**
   - Resolves the session secret via `ensureSessionSecret(files)` without printing the secret to stdout or stderr.
   - Invokes clipboard candidates via `spawnSync(cmd, args, { shell: false, input: secret, stdio: ["pipe", "ignore", "ignore"], timeout: 5000 })`:
     - Using `stdio: ["pipe", "ignore", "ignore"]` is **mandatory** so daemonized Linux clipboard owners (`xclip`, `wl-copy`) do not inherit an open stderr pipe and stall `spawnSync` until the 5s timeout, and child stderr can never reflect the secret.
   - **Deterministic test override (`GRILL_CLIPBOARD_CMD`):**
     - Check `Object.hasOwn(process.env, "GRILL_CLIPBOARD_CMD")` (fail-closed: if the env var is present — even empty or whitespace — **never** fall back to OS clipboard tools).
     - Validate that `GRILL_CLIPBOARD_CMD` is non-empty and contains no whitespace; invoke it directly with empty args `[]`.
   - **OS clipboard candidate order (when `GRILL_CLIPBOARD_CMD` is absent):**
     - **macOS (`darwin`):** `["pbcopy", []]`
     - **Windows (`win32`):** `["clip", []]`
     - **Linux / other POSIX:** Try in order, advancing to the next candidate on `ENOENT` or non-zero exit (until one exits `0` or all fail):
       1. If `process.env.WAYLAND_DISPLAY` is non-empty: `["wl-copy", []]`
       2. `["xclip", ["-selection", "clipboard"]]`
       3. `["xsel", ["--clipboard", "--input"]]`
       4. If `wl-copy` was not already tried: `["wl-copy", []]`
   - **On success (`status === 0`):** Write to stdout:
     ```text
     Session key copied to your clipboard — paste it into the Card UI in your browser.
     ```
     and exit `0`. The secret MUST NEVER appear in stdout or stderr when `--copy` is passed.
   - **On failure (no candidate exited `0`):** Map the failure to a fixed safe `<reason>` string (`invalid GRILL_CLIPBOARD_CMD`, `no clipboard tool found`, `timed out`, `killed by signal <signal>`, `exit status <N>`, or `spawn error: <err.code>` — never raw child output). When `GRILL_CLIPBOARD_CMD` fails with `ENOENT`, emit `spawn error: ENOENT`. When probing multiple Linux OS candidates and all fail, prefer the first non-`ENOENT` failure reason (reporting `no clipboard tool found` only when every candidate returned `ENOENT`). Write to stderr (without printing the secret):
     ```text
     Could not copy session key to clipboard (<reason>). Run without --copy to print it:
       node skills/grill-with-ui/server.mjs token --session <dir>
     ```
     and exit `1`.

#### Browser Prompt & Mandatory Agent Contract
- Update `skills/grill-with-ui/page.html` token prompt hint to reference `node skills/grill-with-ui/server.mjs token --session <dir> --copy` (header-based `x-grill-token` auth remains unchanged).
- Update `skills/grill-with-ui/SKILL.md`, `skills/grill-with-docs/SKILL.md`, `skills/grill-with-senju/SKILL.md`, `install-senju.sh` (managed block), `AGENTS.md`, `CLAUDE.md`, and `.cursor/rules/senju-chat.mdc`:
  - Whenever **any** `grill-with-ui` browser session is opened or resumed, the agent **must** print in chat right below the Card UI URL (`http://127.0.0.1:<port>/`) a copy-pasteable code block with the `--copy` command:
    ```sh
    node skills/grill-with-ui/server.mjs token --session <dir> --copy
    ```
  - The agent must **never** paste the raw secret into chat or append it to the URL, and should direct the user to run that one command in their terminal so the key copies straight to their clipboard with a confirmation message.

### 2.2 Card #171 — `improve-codebase-architecture` Loopback Preview Server & Harness Browser Auto-Open

#### Problem
`skills/improve-codebase-architecture/SKILL.md` currently writes `<tmpdir>/architecture-review-<timestamp>.html` and runs `xdg-open`, which often fails in sandboxes or leaves a `file://` link in chat that opens as raw HTML source in IDEs instead of a rendered page.

#### Preview Helper Contract (`skills/improve-codebase-architecture/preview.mjs`)
Add a zero-dependency Node helper `skills/improve-codebase-architecture/preview.mjs`:
```sh
node skills/improve-codebase-architecture/preview.mjs --file <path-to-html> [--port 0] [--timeout 1800]
```
1. **CLI Argument Validation:**
   - `--file` is required and must end with `.html` (case-insensitive).
   - `--port` defaults to `0`; must be an integer in `0..65535`.
   - `--timeout` defaults to `1800` (30 minutes); must be a finite number in `0..2147483` (`0` disables auto-exit; upper bound prevents 32-bit `setTimeout` overflow).
   - Any missing or invalid argument writes a clear error to stderr and exits `1`.
2. **TOCTOU-Safe Single Startup Open & Byte Cap:**
   - Call `lstatSync(resolvedPath)` first and reject symlinks and non-regular files (`!lst.isFile()`, preventing FIFO open hangs), then open `--file` **once at startup** with `fs.openSync(resolvedPath, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0))`.
   - Call `fs.fstatSync(fd)`: reject non-regular files (`!st.isFile()`) and files exceeding `10 * 1024 * 1024` bytes (10 MiB).
   - Read from `fd` in bounded chunks with a running byte counter capped at `10 * 1024 * 1024` bytes (rejecting with exit `1` if additional bytes remain after the cap), assemble an immutable `Buffer`, close `fd` in a `finally` block, and serve **only** that pinned in-memory buffer for the lifetime of the process (zero per-request disk reads, zero `/tmp` symlink swap window, zero post-`fstat` growing-file bypass).
3. **Loopback Binding, `Host` Validation & Response Headers:**
   - Binds strictly to `127.0.0.1` on `--port`.
   - Validates `String(req.headers.host || "").toLowerCase()` against exact bound loopback hosts (`127.0.0.1:<port>`, `localhost:<port>`, `[::1]:<port>`), returning `403` JSON `{ "error": "forbidden host" }` otherwise (blocks DNS rebinding).
   - Accepts **only** `GET` (all other methods including `HEAD` and `POST` return `405` with `Allow: GET`).
   - Matches `new URL(req.url || "/", "http://127.0.0.1").pathname` strictly against `/` or `/index.html` (all other paths return `404`).
   - Returns `200` with headers:
     - `Content-Type: text/html; charset=utf-8`
     - `Cache-Control: no-store`
     - `X-Content-Type-Options: nosniff`
     - `X-Frame-Options: DENY`
     - `Referrer-Policy: no-referrer`
     - `Content-Security-Policy: frame-ancestors 'none'` *(blocks cross-origin framing while allowing the report's CDN Tailwind/Mermaid assets to render)*.
4. **Readiness & Bounded Lifetime:**
   - Once listening, prints one NDJSON line to stdout:
     ```json
     {"type":"ready","url":"http://127.0.0.1:<port>/","file":"<resolved-path>","pid":12345}
     ```
   - Shuts down cleanly after `--timeout` seconds (when `> 0`) or on `SIGINT`/`SIGTERM` by clearing the idle timer, calling `server.closeAllConnections?.()`, calling `server.close(() => process.exit(0))`, and exiting `0` (preventing HTTP/1.1 keep-alive sockets from stalling shutdown).

#### Skill Update (`skills/improve-codebase-architecture/SKILL.md`)
Update Section 2 (*Present candidates as an HTML report*):
- After writing `<tmpdir>/architecture-review-<timestamp>.html`, launch `node skills/improve-codebase-architecture/preview.mjs --file <path>` in the background and read its `http://127.0.0.1:<port>/` readiness URL.
- **Browser opening priority:**
  1. If the host harness provides a built-in browser tool/subagent (e.g., Antigravity's `browser` subagent / IDE preview), open `http://127.0.0.1:<port>/` directly in the harness browser so the rendered HTML report opens automatically.
  2. Otherwise, attempt `xdg-open` (Linux) / `open` (macOS) / `start` (Windows) on `http://127.0.0.1:<port>/` and print both the clickable loopback URL and the local HTML file path in chat.

---

## 3. Wave 2 — Workflow, Goldfish, Security & Release Upgrades (`#187`, `#199`, `#197`, `#198`, `#196`, `#192`, `#193`)

### 3.1 Card #187 — Goldfish → Ready-to-Paste `/goal` Handoff

Update `skills/grill-with-senju/SKILL.md` (Touchpoint 2 & Autonomous Build Engine), `skills/goldfish/SKILL.md` (Exit Gate / handoff line), `install-senju.sh`, `AGENTS.md`, `CLAUDE.md`, and `.cursor/rules/senju-chat.mdc`:
- **When to emit Goal Handoff:** Whenever Goldfish passes (**Round 1 early-exit clean** or **Round 2 PASS**) on a **buildable spec** during an interactive design session (not already inside an autonomous `/goal` run):
  - **Pause after Goldfish PASS** (updating `goldfish/SKILL.md` final handoff line and `grill-with-senju/SKILL.md` Touchpoint 2 → Build Engine transition) and emit a standardized **Goal Handoff** in chat:
    1. **Spec & Slice Summary:** A concise, readable list of every approved spec/wave/slice explaining in plain words what it builds and which files/surfaces it touches.
    2. **Ready-to-Paste `/goal` Block (All Approved Slices — Default):** A fenced code block starting with `/goal` containing:
       - Exact spec file path(s), Goldfish report path (`Pass`), and ordered vertical slices
       - Exact verification/test commands for the repo
       - Instructions to run `to-tickets` → `implement-spec` (TDD) → single-pass `code-review` (filing non-blocking follow-ups as `review-followup`) → `node scripts/pre-push-leak-check.mjs`, and **stop for explicit human confirmation before `git push` or PR creation**
    3. **3-Way Choice right below the block:**
       - **A (All — default):** Paste the `/goal` block above to run all approved slices autonomously.
       - **B (Scoped `/goal`):** Reply with specific specs or slices (e.g., `goal: Wave 1` or `goal: 1, 2`) — the agent immediately regenerates a narrowed `/goal` prompt containing **only** those items plus an explicit **Scoped `/goal` Fence** (`Out of Scope: ...`) listing deferred specs/slices so the autonomous agent never drifts into them.
       - **C (Interactive):** Reply `interactive` (or `proceed`) to run `to-tickets` → `implement-spec` directly in the current conversation without `/goal`.
- **Re-entry rule (preventing loops & duplicate Goldfish runs):** When Goldfish passes, record `Spec SHA-256: <hex>` (computed over the spec file bytes) in `<spec-stem>.stranger-read-report.md` and echo it in the emitted `/goal` block. When the user pastes an emitted `/goal` prompt referencing a spec whose `<spec-stem>.stranger-read-report.md` records a completed `Pass` and whose current file SHA-256 matches the recorded `Spec SHA-256`, the `/goal` session enters the Autonomous Build Engine directly without re-running Goldfish or pausing again at Goal Handoff. If the spec has changed since that pass (SHA-256 mismatch), re-run Goldfish first.
- **Product-spec-only checkpoint rule preserved:** When Goldfish runs as a **product-spec-only checkpoint** (`skills/grill-with-senju/SKILL.md` Buildable Spec Check path 2), stop after Touchpoint 2 and do **not** emit a build `/goal` handoff until a follow-on Technical + UI spec pass defines the buildable surfaces.

### 3.2 Card #199 — Anti-Drift Workflow, Git Leak Recovery & Pinned Toolchains

- **`skills/setup-matt-pocock-skills/SKILL.md`:**
  - Ensure `.scratch/` is added to `.gitignore` from day one during repo setup (intentionally gitignored even when the local-markdown tracker stores scratch specs/tickets under `.scratch/`, keeping ephemeral agent state untracked).
  - Keep ephemeral agent `/goal` prompts and scratch notes out of tracked `docs/` (prevents concrete OS home path leaks and prompt-file commit churn).
- **`skills/public-release/SKILL.md` (`## 5. Incident Response: If a Secret or Private History Leaks`):**
  - Explicitly ban `git filter-branch`.
  - Prefer `git filter-repo` or a fresh `git archive` clean-history re-seed.
  - After any history scrub, require running `git show-ref` and verifying zero `refs/original/*` refs and zero empty scrub commits remain before force-pushing or exporting.
- **`skills/grill-with-senju/SKILL.md`, `skills/goldfish/SKILL.md`, & `skills/implement-spec/SKILL.md`:**
  - Never let self-chaining micro-slice prompts bypass Goldfish (only `issue-runner` Fast Track for already-clear bugs/follow-ups skips Goldfish, and a pasted `/goal` re-entry requires an existing Goldfish `Pass` report on disk).
  - Reinforce Goldfish Round 2: never waive Round 2 after fixing any Round 1 **Blocker or Major** (preserving the existing Round 1 early-exit gate: 0 valid Blockers AND 0 valid Majors).
  - In `skills/implement-spec/SKILL.md`, `skills/implement/SKILL.md`, and pointer in `skills/grill-with-senju/SKILL.md`: invoke local pinned toolchain binaries (e.g., `./node_modules/typescript/bin/tsc` / `./node_modules/.bin/...`) instead of floating `bunx`/`npx`; ensure `check`/`typecheck` scripts compile source files directly and pair hand-authored `.d.ts` declarations with runtime shape tests.

### 3.3 Card #197 — Static `dist/` Verification & Desktop Scaffold / Dev-Server Hardening

- **`skills/implement-spec/SKILL.md`:**
  - For web/desktop frontends, require verifying the built `dist/` bundle served from a **plain static HTTP server** (not only Vite dev/preview middleware + `build exit 0`), confirming referenced images/assets/fonts exist in `dist/` and web fonts load (`FontFace.status === "loaded"`), and recording the static-server verification command and result in the commit message (matching lockfile audit evidence).
  - Add `vite.config.*`, `tauri.conf.json`, and `capabilities/*.json` to the security-sensitive trigger list in Step 4.
- **`skills/code-review/SKILL.md`:**
  - Add `vite.config.*`, `tauri.conf.json`, `capabilities/*.json`, and frontend font/asset build configs to the trigger lists (`Step 3` & `Step 4`).
  - On the **Standards** axis (Hard Failure for web/desktop frontend diffs), pass full commit messages (`git log <fixed-point>..HEAD --format="%h %s%n%b"`) when frontend assets/fonts/build config change so the Standards subagent verifies static-server `dist/` verification evidence, and flag unhardened desktop scaffold defaults or permissive Vite `server.fs.allow` config in the single fix pass.
- **`skills/security-standards/SKILL.md` & `skills/goldfish/SKILL.md`:**
  - Add `vite.config.*`, `tauri.conf.json`, and `capabilities/*.json` to `skills/security-standards/SKILL.md` trigger lists (`Section 1` & `Section 7`), and update or remove the `(1–11)` count suffix on `## 6. Field-Tested Hardening Patterns`.
  - Require auditing desktop scaffold templates (e.g., `create-tauri-app` defaults `csp: null`, `opener:default`, example `greet` command): enforce a concrete CSP, remove unused plugins/example commands, start capabilities with `permissions: []`, and keep updater plugins/capabilities disabled until signing keys and endpoints are configured.
  - Lock down Vite dev server config: scope `server.fs.allow` to exact subdirectories via `import.meta.dirname` (never the repo root), keep `server.fs.strict: true`, `server.cors: false`, and `server.host: false`.

### 3.4 Card #198 — AppSec Edge Cases

Update `skills/security-standards/SKILL.md` (Threat Model & Field-Tested Hardening Patterns sections) and sync the pasted Hard Failures summary in `skills/code-review/SKILL.md`:
- **Percent-encoded traversal:** Local asset URL sanitizers must reject raw `%` on local asset path segments (or iteratively decode to a fixed point before rejecting `..`, `/`, `\`, and NUL so double-encoding like `%252e%252e` cannot bypass validation) while preserving safe query strings.
- **Archive intermediate symlink walks:** During archive/unpack extraction, validate symlinks on **every** intermediate directory along the destination path (not only the unpack root and leaf file).
- **Windows PowerShell quoting:** Never interpolate file paths or untrusted strings into `powershell -Command "..."`; pass values via `$env:...` environment variables.
- **Private release downloads & status redaction:** Forward origin-scoped auth headers on private release tarball downloads (never on cross-origin redirects), and explicitly strip internal fields (`download_headers`, `origins`, tokens) before serializing update/release status JSON to the UI.

### 3.5 Card #196 — CI/CD & Release Packaging Rules

Update `skills/public-release/SKILL.md` (CI/CD & Release Hardening section) and `skills/security-standards/SKILL.md` (Supply Chain & CI/CD section):
- **Forgejo vs. GitHub artifact actions:** Forgejo Actions runners must pin `actions/upload-artifact@v3` / `actions/download-artifact@v3` by commit SHA (`v4` targets the GitHub-only artifact backend).
- **Clean artifact directories:** Store API response scratch files (e.g., `release.json`) in `$RUNNER_TEMP`, never inside `dist/`, and enumerate explicit artifact globs/filenames for checksums instead of `sha256sum *`.
- **Standalone publish / finalizer jobs:** Standalone GitHub release `publish` jobs must run `actions/checkout` (or set explicit `GH_REPO` on checkout-less finalizer jobs) before `gh release create`.
- **Pinned packaging tools & copy-list audits:** Pin and SHA-256 verify CI-fetched packaging tools (e.g., `appimagetool`) — never `curl` moving `continuous` tags; audit packager copy-lists whenever new runtime files/assets are added.

### 3.6 Card #192 — Security & Pre-Push Rules

Update `skills/security-standards/SKILL.md` and sync the pasted Hard Failures summary in `skills/code-review/SKILL.md`:
- **LLM context fencing:** Untrusted content passed to LLMs must use delimiter-safe, fixed-point, case-insensitive, byte-capped fencing so embedded closing tags cannot break out of the fence.
- **Fail-closed policy/trust loaders & token hygiene:** Config/policy/trust loaders must distinguish `NotFound` (first-run default) from corrupt, symlink, oversized, or I/O errors (always fail closed); hash server-side stored local API tokens (SHA-256, as distinct from client-held `0600` credential files); test static tool allowlists against the live tool registry.
- **Secret clipboard auto-clear:** In GUI apps, secret clipboard auto-clear timers must live at module/app scope (surviving modal unmount) and clear immediately on app lock.
- **RFC test hosts:** Unit tests, fixtures, and comments must use RFC 2606 / RFC 5737 reserved domains and IPs (`*.example.test`, `192.0.2.x`, `198.51.100.x`, `203.0.113.x`), never CGNAT (`100.64.x.x`) or private LAN IPs.

### 3.7 Card #193 — Goldfish & CI/CD Hardening

- **Pre-Goldfish live-repo & surface-scoped checks (`skills/grill-with-senju/SKILL.md` Pre-Goldfish Handoff Gates — updating "two quick checks" to "three quick checks" — plus pointer in `skills/goldfish/SKILL.md` Step 1):**
  1. Grep referenced file paths, symbols, and DB columns in the spec against the live repo before spawning readers.
  2. *When the spec touches SQLite:* audit proposed migrations for un-droppable `CHECK` constraints or offline-sync-breaking `UNIQUE` constraints on synced natural keys.
  3. *When the spec touches HTTP clients or sync/retry loops:* verify the spec defines byte, row, and iteration caps (including error response bodies, per `skills/security-standards/SKILL.md`) plus forward-progress guards.
- **Interactive HITL stream timeouts (`skills/security-standards/SKILL.md` — target-app AI/agent streams, not `grill-with-ui` `cmdWait`):** Long-lived interactive human-in-the-loop agent/LLM streams must use pausable idle timeouts with wakeup notifiers rather than short fixed wall-clock read timeouts.
- **Multi-OS CI/CD resilience (`skills/public-release/SKILL.md`):**
  - Lint workflow YAML (e.g., `actionlint` or YAML syntax check) before merge.
  - Use `strategy.fail-fast: false` on multi-OS build matrices and handle cancelled non-critical OS legs gracefully in finalizer jobs (`if: ${{ !cancelled() }}` with explicit `needs.<job>.result` checks).
  - On Ubuntu 24.04 Linux desktop runners, install `libayatana-appindicator3-dev` instead of `libappindicator3-dev` to avoid apt package conflicts (see `skills/desktop-os-nuances/SKILL.md` when installed).
  - *(Note: Rust `cargo deny check` is already covered in `skills/security-standards/SKILL.md` and `GH_REPO` is consolidated in §3.5 — do not duplicate.)*

---

## 4. Wave 3 — Language Rules, UI/UX & New `desktop-os-nuances` Skill (`#188`, `#190`, `#191`, `#200`, `#189`)

### 4.1 Card #188 — Rust Rules: Tokio Cold-Boot Reactor Context & RAII Concurrency Slot Guards

- Create `skills/rust-best-practices/rust/rules/async-runtime-context.md` (matching existing `async-` index):
  - Never call Tokio reactor APIs (`TcpListener::from_std`, `tokio::time::interval`, `tokio::spawn`) synchronously from an OS/GUI main thread or `setup()` hook without entering a `tokio::runtime::Handle` (`let _enter = handle.enter();`).
  - Always cover `setup()`-reachable functions with a plain synchronous `#[test]` (not `#[tokio::test]`) so missing reactor context fails in CI immediately.
  - Cross-reference existing rules `async-spawn-blocking.md`, `async-tokio-fs.md`, and `async-no-lock-await.md` for blocking HTTP/fs/crypto and `Mutex` hygiene (avoiding duplication).
- Create `skills/rust-best-practices/rust/rules/conc-raii-slot-guard.md` (matching existing `conc-` index):
  - Use RAII `Drop` guards for per-key concurrency slots / permits so early returns and panics never leak slots.
- Add concise pointers in `skills/rust-best-practices/SKILL.md` under `## Load` pointing to `async-runtime-context.md` and `conc-raii-slot-guard.md`.

### 4.2 Card #190 — React & UI Rules

- Create two concise rule files under `skills/react-best-practices/react/rules/` (matching existing `effect-` index):
  1. `effect-strictmode-rearm.md`: Imperative controllers held in `useRef` and torn down in `useEffect` cleanup must expose an idempotent `mount()`/`rearm()` called at the top of the effect so React 18+ StrictMode double-mount never leaves them dead.
  2. `effect-callback-ref-toctou.md`: Mount long-lived event listeners once via callback refs (avoiding churn on every render), and re-read live state/refs **after** every `await` before committing (post-await TOCTOU guard).
- Update `skills/react-best-practices/SKILL.md` (`## Load`) with explicit pointers to `effect-strictmode-rearm.md` and `effect-callback-ref-toctou.md` so agents discover them without listing the directory.
- Update `skills/ui-ux-standards/SKILL.md` under **`## Hard Failures (Fix in Single Review Pass)`** (and sync the pasted Hard Failures summary in `skills/code-review/SKILL.md`):
  - **Portal fixed modals:** Always portal fixed modals (`role="dialog"`) to `document.body` with `max-h-[85vh]` and an internal scrollable body so ancestor `overflow-hidden`, `transform`, or `backdrop-filter` never clips headers or actions.

### 4.3 Card #191 — TypeScript Rules

- Create three concise rule files under `skills/typescript-best-practices/typescript/rules/`:
  1. `narrow-tristate-tagged-union.md`: Never model tri-state JSON/IPC patch fields (`keep` / `clear` / `set`) with nested optionals (`T | null | undefined`); use an explicit tagged union (`{ kind: "keep" } | { kind: "clear" } | { kind: "set"; value: T }`).
  2. `narrow-prototype-safe-lookup.md`: Use `Map` or `Object.create(null)` + `Object.hasOwn` for untrusted string-keyed lookups (blocking `constructor` / `toString` / `__proto__` prototype bugs) and cap `localStorage` deserialized map sizes.
  3. `wire-casing-parity.md`: Require a wire-casing parity test (`snake_case` vs `camelCase`) on every cross-language DTO (e.g., TypeScript ↔ Rust/Go/Python IPC or JSON boundary).
- Update `skills/typescript-best-practices/SKILL.md` (`## Load`) to add the `wire-` prefix (`wire-` cross-language wire contracts) and explicit pointers to the three new rules without altering the existing Hard no-go bans.

### 4.4 Card #200 — UI Hard Failures

Update `skills/ui-ux-standards/SKILL.md` under **`## Hard Failures (Fix in Single Review Pass)`** (and sync the pasted Hard Failures summary in `skills/code-review/SKILL.md`):
- **Drag-then-click suppression:** Pointer-draggable items must suppress the trailing `click` event once pointer movement crosses the drag threshold so dragging never toggles or activates the item.
- **Dialog initial focus & backdrop cancel:** Confirmation modals must move initial focus to an explicit action on open and allow both backdrop click and `Esc` to cancel without mutating state.
- **Deep-link / cross-link filter reveal:** Jumping via URL hash or cross-link to an item currently hidden by an active filter must relax or switch the filter so the target opens cleanly.

### 4.5 Card #189 — New Optional Skill: `skills/desktop-os-nuances/SKILL.md`

- Create `skills/desktop-os-nuances/SKILL.md` (public-safe, zero repo-specific or private identifiers, installed by default via `install-senju.sh` with clear progressive-disclosure trigger metadata so agents only load it for Electron/Tauri/WebKit desktop apps):
  - **Tauri v2 capability scoping:** Always `"webviews": ["main"]`, never `"windows": ["main"]` (prevents over-granting native IPC capabilities to docked child webviews).
  - **Cross-OS custom URI schemes:** Accept only exact host equality (`host === "localhost" || host === "<scheme>.localhost"`, never wildcard `*.localhost`), authorizing strictly on the requesting webview label.
  - **Linux WebKitGTK & Wayland quirks:**
    - Never unmount a focused `<input>` synchronously on Enter+blur (AT-SPI crash → defer via `requestAnimationFrame`).
    - Filter transient Wayland `0x0` resize events.
    - Calibrate docked child-webview bounds against actual container/window dimensions under fractional scaling.
    - Attach throttled `web-process-terminated` recovery handlers to main and child webviews.
    - **NVIDIA DMA-BUF ultrawide perf trap:** NEVER force `WEBKIT_DISABLE_DMABUF_RENDERER=1` unconditionally on NVIDIA (on high-res/high-refresh displays such as 5120×1440 @ 240Hz, disabling DMA-BUF forces multi-GB/s CPU `wl_shm` copies and severe UI drag). Keep GPU DMA-BUF enabled by default (with `__NV_DISABLE_EXPLICIT_SYNC=1`) and offer an opt-in Linux Compatibility Mode toggle plus a crash-loop hint if `web-process-terminated` fires `>= 3` times in 30s.
    - Note Ubuntu 24.04 CI runners should install `libayatana-appindicator3-dev` rather than conflicting `libappindicator3-dev`.
  - **Safe OS file watching (`inotify`/`notify`):** Explicit non-recursive, non-symlink walk with a bounded watch cap, graceful `ENOSPC` handling, and ignoring `Access` events.
- **Inventory & installer updates:**
  - Cross-reference `skills/desktop-os-nuances/SKILL.md` from `skills/security-standards/SKILL.md` and `skills/ui-ux-standards/SKILL.md`.
  - Add `desktop-os-nuances/` to `skills/README.md` (`## Local Grill with Senju Skills`).
  - Update `README.md` skill table and hardcoded skill counts (`30` → `31` total skills; `13` → `14` Senju/local skills).
  - In `install-senju.sh`, guard the `node smoke.mjs` invocation inside `machine_checks` so when `SENJU_SKIP_SMOKE=1` is set, `install-senju.sh` logs `pass "Smoke test skipped (SENJU_SKIP_SMOKE=1)"` and skips re-invoking `smoke.mjs` (preventing infinite recursion when `smoke.mjs` tests `./install-senju.sh --into <tmpDir>`).

---

## 5. Trust & Privacy Boundary

Per `skills/security-standards/SKILL.md`:
1. **Local Auth & Secrets (`#164`):**
   - `grill-with-ui` session tokens remain strictly excluded from URLs, query parameters, fragments, and chat transcripts.
   - `server.mjs token --session <dir> --copy` pipes the secret over stdin (`shell: false`, `stdio: ["pipe", "ignore", "ignore"]`, no secret in argv) to the OS clipboard binary and **never** echoes the secret to stdout, stderr, or audit logs.
   - `GRILL_CLIPBOARD_CMD` is checked via `Object.hasOwn` (fail-closed, no shell execution, no OS fallback when set).
2. **Loopback Preview Server (`#171`):**
   - `skills/improve-codebase-architecture/preview.mjs` binds exclusively to `127.0.0.1`, validates `Host` against exact loopback + bound port (`403` otherwise), opens `--file` once at startup with `O_NOFOLLOW` + `fstatSync` + 10 MiB cap into an immutable buffer, serves only `GET /` and `GET /index.html`, sets `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Content-Security-Policy: frame-ancestors 'none'`, and enforces a bounded auto-shutdown timeout.
3. **Public-Safe Content (`#187`–`#200`):**
   - All new/updated skill files, docs, and examples use generic RFC 2606 / RFC 5737 placeholders (`*.example.test`, `192.0.2.x`) and zero private IPs, concrete OS home paths, tokens, or private repo names. Verified fail-closed by `node scripts/pre-push-leak-check.mjs --full-tree`.

---

## 6. Verification & Smoke Test Contract

1. **`smoke.mjs` additions:**
   - **#164 (`token --copy`):** Invoke `server.mjs token --session <dir> --copy` with `GRILL_CLIPBOARD_CMD` pointing to a tiny temp Node/sh script that captures stdin to a temp file: assert exit `0`, captured stdin equals the exact session secret, stdout contains the confirmation message and does **not** contain the secret, and stderr is empty. Also verify fail-closed failure modes (`GRILL_CLIPBOARD_CMD=""` and non-existent path) exit `1` without leaking the secret.
   - **#171 (`preview.mjs`):** Launch `skills/improve-codebase-architecture/preview.mjs --file <tmp.html> --timeout 30`: assert readiness NDJSON on `127.0.0.1`, `GET /` returns `200` with HTML and `nosniff`/`no-store`/`X-Frame-Options: DENY`/`frame-ancestors 'none'` headers, `GET /` with spoofed `Host: evil.example:1234` (sent via `node:http` `http.request`, since `fetch()` overrides `Host`) returns `403`, `GET /other` returns `404`, `POST /` and `HEAD /` return `405`, symlink `--file` and non-`.html` `--file` are rejected with exit `1`, and `SIGTERM` shuts down cleanly (exit `0` within `stopProc`'s grace window).
   - **#189 (`desktop-os-nuances`):** Verify `skills/desktop-os-nuances/SKILL.md` exists with valid frontmatter (`name: desktop-os-nuances`) and is copied by `SENJU_SKIP_SMOKE=1 ./install-senju.sh --into <tmpDir>` (invoked with isolated `HOME: tmpHome` and `FORGEJO_URL` unset so host `~/.gitconfig` and `~/.config/forgejo/` are never touched) into `<tmpDir>/skills/desktop-os-nuances/SKILL.md`.
2. **Full verification commands (required before commit/PR):**
   - `node smoke.mjs`
   - `node scripts/pre-push-leak-check.mjs --full-tree`

---

## 7. Out of Scope

- **Card #165 (`Waiting: 2nd Harder Layer Security Sub-Skill`):** Parked until external cybersecurity engineering practices arrive.
- **External board mutations during design/implementation:** Tracked improvement cards remain in their current columns until each wave is implemented and verified, then moved to `Done` with a short note.
- **Changes to `page.html` authentication model:** Session tokens remain header-based (`x-grill-token`), never passed via URL query or fragment.
