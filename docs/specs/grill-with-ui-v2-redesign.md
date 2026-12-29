# Specification: `grill-with-ui` v2 — Upstream Upgrades, Listener Heartbeat & Bespoke Workbench Redesign

**Status:** Ready for Autonomous Build Engine (Goldfish Round 2 Pass)  
**Target Spec Path:** `docs/specs/grill-with-ui-v2-redesign.md`  
**Related Trackers:** Valdorian Desk `#314` (*Force Harness Wait during Grill With UI Section*) & `#454` (*Make `grill-with-ui` look better*)  
**Upstream Reference:** `jasonku09/grill-with-ui` (`fc0de40`, Oct 22, 2026)  
**Art Direction Contract:** `DESIGN.md` (repo root)

---

## 1. Goal & Non-Goals

### Goal
Upgrade `skills/grill-with-ui/` in two coordinated ways while strictly preserving `grill-with-senju`'s zero-dependency Node 20+ architecture, single-HTML offline footprint, loopback-only CSRF/unlock-key security boundary, and OpenUI Preview renderer:

1. **High-Value Upstream Sync & Harness-Wait Enforcement (`#314`):**
   - Port `serve --detach` and the live `/listener` **Listener Heartbeat** (`listener.json` written by `wait` + `state.json` post-patch grace window) so the Card UI always shows whether an agent is actively listening.
   - Port safe inline Markdown rendering (`skills/grill-with-ui/markdown.mjs` + behaviorally identical inline scanner in `page.html`), multi-select questions (`multiSelect: true` -> `"Pick one or more"`), the `Explore deeper` action, best-effort `--open` browser launch (`shell: false`), and the missing upstream PR #39 pieces (canonical `state.axes` rating chip alignment and pill contrast — insertion-order question ordering already exists in `patchQuestions()` / `renderNav()`).
   - Enforce a **two-layer harness-wait defense**: live UI heartbeat pill (`Agent listening` vs `No agent listening`) paired with explicit non-negotiable harness-wait guardrails across `skills/grill-with-ui/SKILL.md`, `skills/grill-with-docs/SKILL.md`, `skills/grill-with-senju/SKILL.md`, `AGENTS.md`, `CLAUDE.md`, `install-senju.sh` (both `upsert_agent_rules_block()` and quickstart snippet), and `.cursor/rules/senju-chat.mdc`.
2. **Bespoke Zero-Dep Workbench Redesign (`#454`):**
   - Elevate `skills/grill-with-ui/page.html` into a signature **Valdorian Tactile Editorial** workbench governed by repo-root `DESIGN.md`, featuring **4 curated OKLCH palettes** (`senju-editorial`, `imperial-slate`, `archival-ivory`, `phosphor-foundry`), **2 bespoke local `.webp` assets** (`senju-crest.webp` and `atelier-surface.webp`, `<= 150 KB` combined) served from `/assets/`, responsive `< 1080px` slide-over drawers for narrow internal harness browsers, a crafted Unlock Gate Card, a Header Command Strip, and a Sticky Bottom Action Dock.

### Explicit Non-Goals
- **No `--lan` / non-loopback binding:** `server.mjs` remains strictly bound to `127.0.0.1` with loopback-only `Host` and `Origin` checks.
- **No upstream `/visual` iframe tab or `Use subagent` toggle:** `grill-with-senju` already provides interactive Touchpoint 1 layout prototyping via **OpenUI Preview** (`preview.format === "openui"`).
- **No npm packages, bundlers, or external CDN requests:** Everything stays plain Node 20+ ESM, single-file `page.html`, and local `/assets/`.
- **No trademarked palette names or new `carriedNotes` state schema:** All 4 palettes use original public-safe names, and the Right Discussion Rail reuses existing `q.thread` + staged follow-up notes.

---

## 2. Trust & Privacy Boundary

1. **Config & Defaults (Fail-Closed Loopback):**
   - `server.mjs` binds exclusively to `127.0.0.1` (`--port` validated integer `0..65535`).
   - Every HTTP request checks `hostOk(req)` (`127.0.0.1`, `localhost`, `[::1]`); foreign `Host` headers return `403` and are recorded in `audit.jsonl`.
   - `POST /send` enforces `originOk(req, allowedOrigins)` (exact loopback origin match), `tokenOk(req, sessionSecret)` (`crypto.timingSafeEqual` on `X-Grill-Token`), `Content-Type: application/json`, and `1_000_000`-byte body cap (`413` on overflow).
   - **No secret in URLs or chat:** `X-Grill-Token` is sent exclusively in request headers (never `?t=` query strings). `serve --detach` reads `session.secret` locally from the session directory when probing `/listener` for readiness.
2. **Auth & SSRF Protection on `/listener` and `serve --detach`:**
   - `GET /listener` enforces both `hostOk(req)` and `tokenOk(req, sessionSecret)` (returning `401` if unauthenticated), matching `/state` and `/events`.
   - Response JSON is strictly metadata-only: `{ "listening": boolean, "via": "wait" | "patch" | "monitor" | null, "ageMs": number | null }`. Never leaks secrets, OS paths, or command-line arguments.
   - `serve --detach` readiness probe **never** trusts `info.url` from `server.json`: it verifies `info.pid === child.pid`, validates `Number.isInteger(info.port) && info.port >= 1 && info.port <= 65535`, constructs the probe URL strictly as `http://127.0.0.1:${info.port}/listener`, sends `fetch(probeUrl, { headers: { "x-grill-token": secret }, redirect: "error", signal: AbortSignal.timeout(1500) })`, caps response reading to `4096` bytes, and requires `res.ok` + valid JSON object with boolean `listening`.
3. **Untrusted Inputs, XSS & Static Asset Serving:**
   - `markdown.mjs` (`esc`, `md`, `isSafeUrl`) uses a **linear `O(n)` single-pass inline tokenizer** with memoized failed-delimiter positions (`noBacktick`, `noCloseBracket`, `noStar`) so even adversarial unclosed inputs like `` "`".repeat(50000) ``, `"[a".repeat(25000)`, or `"*".repeat(50000)` finish in true `O(n)` time (zero `\0` placeholders, zero backtracking regexes, zero ReDoS risk). Raw URLs are checked by pure-regex `isSafeUrl()` **before** HTML escaping (no `new URL()` dependency, blocking `&quot;`, ASCII control chars `[\x00-\x1f\x7f]`, backslashes `\`, `user:pass@` or bare `@` in authority, `javascript:`, `data:`, `file:`, relative `/path`, protocol-relative `//host`, and `#fragments`). All text and attributes pass through `esc()` before output; `<a>` hrefs are never passed through emphasis formatting. This escape-first tokenizer is the explicit safe contract for `page.html`'s rendered Markdown (no raw unescaped HTML ever reaches `innerHTML`).
   - `GET /assets/<filename>` is intentionally unauthenticated so the Unlock Gate Card can load `senju-crest.webp` and `atelier-surface.webp` before login. It enforces strict filename validation (`^[a-zA-Z0-9][a-zA-Z0-9._-]*$`, rejecting leading dots like `.hidden.webp`, `.`, `..`, `/`, `\`, `%`), an explicit extension allowlist (`.js` -> `application/javascript; charset=utf-8`, `.webp` -> `image/webp`), opens the file with `fs.openSync(full, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0))`, checks `fs.fstatSync(fd).isFile()` and `size <= 262_144` (and verifies `fs.realpathSync(full).startsWith(fs.realpathSync(ASSETS_DIR) + path.sep)` where `O_NOFOLLOW` is absent), reads from `fd` into a bounded `Buffer.alloc(262_145)` loop (rejecting `> 262_144` bytes read), closes in `finally`, and maps `ELOOP`/`ENOENT` to `404`.
   - `PAGE_CSP` remains `"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"` (permits local `/assets/*.webp` while blocking all external origins).
   - `--open` constructs the launch URL strictly from `http://127.0.0.1:${validatedPort}/` (never `server.json`'s raw `url` string). Spawns platform opener with `shell: false`, `detached: true`, `stdio: "ignore"`, attaches `child.on("error", () => {})`, and calls `child.unref()`: `xdg-open` on Linux, `open` on macOS, `rundll32.exe` with `["url.dll,FileProtocolHandler", safeUrl]` on Windows (never `cmd /c`).
4. **Filesystem Safety, Hygiene & Deletion:**
   - Filter dangerous object keys (`__proto__`, `constructor`, `prototype`) in `clean()`, `applyPatch()` (top-level and `agent`), and `patchQuestions()` to prevent prototype-setter mutation.
   - `pidAlive(pid)` on Linux also checks `/proc/<pid>/stat` at `stat.lastIndexOf(")") + 2` (handles spaces and `)` inside `<comm>`) to exclude zombie (`Z`) processes.
   - Extend `writeJsonAtomic(file, value, opts)` to create temp files with `flag: "wx"` and optional `mode` (`0o600` for `listener.json` and `server.json`). `ensureSessionSecret(files)` also uses `flag: "wx"` temp+rename (`mode: 0o600`) and is called by `serve --detach` **before** spawning the detached child to eliminate secret-creation races.
   - `listener.json` is written atomically inside the `0o700` session directory with `mode: 0o600` (`{ "via": "wait", "pid": number, "at": ISOString }`), verified ownership before refresh and before exit unlink, and read via `O_NOFOLLOW` + `fstatSync` + `<= 4096`-byte cap.
   - `serve.log` (created by `serve --detach`) is opened with flags rejecting symlinks (`O_WRONLY | O_CREAT | O_TRUNC | (O_NOFOLLOW || 0)`) and `mode: 0o600` plus best-effort `fs.fchmodSync(logFd, 0o600)` (in case an older `0o644` file is truncated). On startup failure, the parent opens `serve.log` with `O_NOFOLLOW` + `fstatSync(fd).isFile()`, reads at most the last `4096` bytes, takes the last non-empty line, and truncates it to `240` chars.
   - `audit.jsonl` logs only `{ at, method, path, status, result, secretPresent }` (zero token values or user answers).
   - Bespoke `.webp` assets are encoded with metadata stripped (`-metadata none` / `-strip`) because `scripts/pre-push-leak-check.mjs` skips binary buffers.

---

## 3. Protocol & Schema Contracts (`server.mjs` + `markdown.mjs`)

### 3.1 New CLI Flags & Commands
- `serve --session DIR [--port N] [--detach] [--open]`:
  - **`--detach`:** Validates session existence, `--port` range (`0..65535`), and existing live server check in the foreground first.
    - If a live server (`pidAlive(existing.pid)`) already exists for `DIR`: validate `Number.isInteger(existing.port) && existing.port >= 1 && existing.port <= 65535` (fail closed with exit `1` if invalid). If an explicit non-zero `--port` was passed and differs from `existing.port`, exit `1` with a clear port-mismatch error; otherwise reuse it, optionally perform best-effort `--open` with validated `http://127.0.0.1:${existing.port}/`, print `{"type":"ready","url":"http://127.0.0.1:${existing.port}/","session":files.root,"pid":existing.pid}`, and exit `0`.
    - Otherwise call `ensureSessionSecret(files)` first, open `<session>/serve.log` (`0o600`, `O_NOFOLLOW`, `O_TRUNC`, `fchmodSync`), spawn a detached child (`process.execPath`, `[SELF, ...filteredArgsWithoutDetach]`, `detached: true`, `windowsHide: true`, `stdio: ["ignore", logFd, logFd]`), close `logFd` in parent, track `child.on("exit", ...)` to abort polling immediately if the child dies early, and poll `server.json` (requiring `info.pid === child.pid` and valid `info.port`) + authenticated `GET http://127.0.0.1:${info.port}/listener` every `100ms` up to `8000ms`. On success, print `{"type":"ready","url":"http://127.0.0.1:${info.port}/","session":files.root,"pid":info.pid}` and exit `0`. On `8000ms` timeout, send best-effort `SIGTERM` to `child.pid` (never leaving a hung orphan) and exit `1` with the bounded last non-empty line of `serve.log`.
  - **`--open`:** After the server binds and writes `server.json`, best-effort spawns the OS browser opener for `http://127.0.0.1:${live}/`. Composes cleanly with `--detach` (the detached child performs the open once listening).
- `wait --session DIR [--timeout SEC]`:
  - If `immediate.length > 0`, print pending events and exit `0` **without** writing `listener.json`.
  - Otherwise write `<session>/listener.json` (`mode: 0o600`, `{ "via": "wait", "pid": process.pid, "at": new Date().toISOString() }`) immediately upon entering the wait loop and refresh every `5000ms` (with `.unref()` timer). Before each refresh write, read existing `listener.json`; if it belongs to a *different* live PID whose `at` is newer than this process's start time, **skip only that refresh tick** (keep the interval running so this waiter immediately resumes heartbeating if the other waiter exits or unlinks `listener.json`).
  - On exit (`0`, `2`, `124`, `SIGINT` -> exit `130`, `SIGTERM` -> exit `143`), clear the interval and unlink `listener.json` best-effort **only** if its recorded `pid === process.pid`.

### 3.2 Listener Heartbeat Evaluation (`GET /listener`)
Evaluate in strict priority order (`now = Date.now()`, clock-skew tolerance `age >= -2000`, reported `ageMs = Math.max(0, Math.round(age))`):
1. `listener.json` readable (`O_NOFOLLOW`, `<= 4096` bytes, valid JSON object with `typeof obj.at === "string"`), `pidAlive(pid)`, `at` parses to finite timestamp, and `-2000 <= now - t <= 20000` -> `{ "listening": true, "via": "wait", "ageMs": Math.max(0, now - t) }`.
2. `String(process.env.GRILL_AGENT_CMD || "").trim().length > 0` -> `{ "listening": true, "via": "monitor", "ageMs": null }`.
3. `state.json` has `Array.isArray(state.questions) && state.questions.length > 0` AND `-2000 <= now - stat.mtimeMs <= 15000` -> `{ "listening": true, "via": "patch", "ageMs": Math.max(0, now - stat.mtimeMs) }`.
   *(Because `cmdNew()` creates `state.json` with `questions: []`, a brand-new session starts cleanly at `listening: false` until the agent patches questions or launches `wait`.)*
4. Otherwise -> `{ "listening": false, "via": null, "ageMs": staleListenerAgeMsOrNull }`.
   *(Corrupt or symlinked `listener.json` is skipped in step 1 and falls through cleanly to steps 2–4 — never masking an active monitor and never returning HTTP `500`.)*

### 3.3 Question, Validation & Action Schema Extensions
- **Multi-select questions (`patch` & `validate`):**
  - Optional boolean `multiSelect` on each question (`validate` rejects non-boolean if present).
  - If `q.answer !== undefined`: must be a plain object. Reject if both `option` and `options` are present.
  - If `q.answer.options !== undefined`: require `q.multiSelect === true`, non-empty array of unique non-empty strings, and (when `q.options.length > 0`) every key present in `q.options.map((o) => o.k)`.
  - Optional `q.rec.options`: non-empty array of unique non-empty strings for multi-option recommendations (backward-compatible with `q.rec.option`).
- **Tightened `POST /send` action validation:**
  - Explicitly tighten existing `server.mjs` check: require `isObj(a)`, `typeof a.type === "string"`, and `a.type` in `["answer", "thread", "defer", "reopen", "deeper"]` (reject empty or unknown types with `400`).
  - Require non-empty trimmed string `a.q` (`typeof a.q === "string" && a.q.trim().length > 0`).
  - When `a.type === "answer"`: require `a.kind` in `["accept", "option", "options", "text"]`; if `a.kind === "options"`, require `Array.isArray(a.options) && a.options.length > 0`, unique non-empty strings.
  - Incoming `deeper` action shape: `{ "type": "deeper", "q": "q1" }` (optional `"text": "..."` when `#free` has non-empty text).
- **PR #39 Rating Axis Stability:**
  - `patchQuestions()` and `renderNav()` already preserve insertion order per round.
  - `page.html` renders rating chips in a fixed 4-column grid strictly following canonical `state.axes` order (`ux`, `correct`, `risk`, `cost`), emitting an invisible `aria-hidden="true"` placeholder cell when a rating is `"na"` or absent so columns stay vertically aligned across option cards, with high-contrast pill borders/inks across all 4 palettes.

### 3.4 `skills/grill-with-ui/markdown.mjs`
- Standalone zero-dep ES module exporting `esc(s)`, `isSafeUrl(url)`, and `md(text)`.
- Single-pass `O(n)` inline tokenizer with memoized failed-delimiter positions (`noBacktick`, `noCloseBracket`, `noStar`) — zero `\0` placeholders, zero backtracking regexes, zero `O(n²)` worst-case scan:
  - Inline code `` `code` `` (single-line; literal content passed through `esc()` -> `<code>...</code>`; no formatting inside).
  - Safe links `[label](rawUrl)` checked via pure-regex `isSafeUrl(rawUrl)` (no `new URL()` required) on the **unescaped** URL: rejects ASCII control chars (`[\x00-\x1f\x7f]`), rejects backslashes `\`, requires `^https?:\/\/[^/?#@\\\s"'<>]+(?:[/?#][^\s"'<>\\]*)?$`, blocking `user:pass@` / bare `@` authority tricks and all non-`http(s)` schemes. Emits `<a href="${esc(rawUrl)}" target="_blank" rel="noopener noreferrer">${formatInline(label, false)}</a>`. `href` is never touched by emphasis.
  - Bold `**text**` and italic `*text*` (non-whitespace edge guards; `_` left literal so `snake_case` identifiers like `grill_senju_theme` and `state_json` are never mangled).
  - Everything outside recognized syntax is passed through `esc()`.
- `page.html` inlines the identical `esc` / `isSafeUrl` / `md` tokenizer wrapped between `// -- markdown:start --` and `// -- markdown:end --` markers (so `smoke.mjs` runs identical adversarial vectors through both `markdown.mjs` and the extracted `page.html` block via `vm` with zero global pollution) and applies `md()` to question `body`, option `text`, recommendation `why`, discussion `thread` messages, and `Terms` `def`.

---

## 4. UI Surface Contract (Referencing `DESIGN.md`)

All visual styling, typography, spacing, and motion tokens follow repo-root `DESIGN.md`:

1. **4 Curated OKLCH Palettes (`:root[data-palette="..."]`):**
   - `senju-editorial` (default, respects `data-theme="light"|"dark"` or system `prefers-color-scheme`), `imperial-slate` (dark), `archival-ivory` (light), `phosphor-foundry` (dark).
   - Persisted in `localStorage` under **`grill-senju-palette`** (and existing **`grill-senju-theme`** for `system`/`light`/`dark` on `senju-editorial`). Loaded values are strictly allowlisted; invalid/corrupt values fall back silently to `"senju-editorial"` / `"system"`.
   - `resolveEffectiveTheme()` maps active palette to OpenUI Preview polarity: `imperial-slate` -> `"dark"`, `phosphor-foundry` -> `"dark"`, `archival-ivory` -> `"light"`, `senju-editorial` -> follows `grill-senju-theme` / `prefers-color-scheme`.
   - Header **Palette Swatch Picker** opens an accessible menu (`role="menu"`, `role="menuitemradio"`, arrow-key navigation, `Esc` close, focus return to trigger) containing the 4 palette swatches plus the `System` / `Light` / `Dark` selector for `senju-editorial`.
2. **Bespoke Local `.webp` Assets (`skills/grill-with-ui/assets/`):**
   - `senju-crest.webp` — alpha-transparent emblem (`<= 50 KB`, displayed at `28x28px` in Header Command Strip and `48x48px` in Unlock Gate Card).
   - `atelier-surface.webp` — subtle dark-neutral atmospheric texture (`<= 100 KB`, `background-size: cover`, blended at low opacity behind Header Command Strip and Unlock Gate backdrop).
   - Combined size strictly `<= 150 KB`, metadata stripped. Both use `alt=""` and bind `addEventListener("error", ...)` (never inline `onerror=`) to fall back cleanly to CSS monogram/radial texture if missing.
3. **Preserved DOM IDs & Workbench Regions:**
   - Preserve existing `page.html` IDs required by `smoke.mjs` (`#banner`, `#topic`, `#doc`, `#terms-toggle`, `#status`, `#terms`, `#nav`, `#main`, `#main-head`, `#main-body`, `#aside`, `#staged`, `#send-err`, `#send`, `#preview-region`, `#auth-gate`, `#auth-form`, `#auth-token`, `#auth-reveal`, `#auth-error`, `#auth-submit`) and the single `<script>` tag.
   - **Unlock Gate Card (`authRequired === true`):** Centered card displaying `senju-crest.webp`, "Unlock Grill Session" heading (zero pre-auth session metadata), read-only `node skills/grill-with-ui/server.mjs token --session <dir> --copy` hint, masked key input (`autocomplete="off"`), Unlock button, and inline error banner. Pauses `/state` and `/listener` polling while locked.
   - **Header Command Strip:** Crest + topic + live **Agent Heartbeat Pill** (`#status`, fetched immediately alongside `/state` on unlock / tick 0 so it never flashes `No agent listening` when `wait` is running, then polled every 3rd tick inside the existing `1000ms` poll loop sharing `lastOk` debounce; `401` clears token and opens `#auth-gate`, non-`401` failures degrade softly without breaking `/state` polling) + Palette Swatch Picker + **Terms** popover (`#terms-toggle` / `#terms`) + mobile drawer toggles (`< 1080px`).
   - **Heartbeat Pill Priority Order (prevents false flash after Send):**
     1. `gone === true` -> muted dot `Server disconnected`
     2. `authRequired === true` -> paused (locked)
     3. `agent.status === "working"` -> amber dot `Agent working`
     4. `pendingCount() > 0` -> amber dot `Sent · waiting on agent (N queued)`
     5. `listener.listening === true` -> green pulsing dot `Agent listening` (tooltip notes `via` + `handled #N`)
     6. Otherwise -> high-contrast amber warning `No agent listening` (tooltip notes asking agent to run `wait`)
   - **Left Rounds Rail (`#nav`, `248px` on `>= 1080px`, `role="dialog" aria-modal="true"` slide-over drawer on `< 1080px`):** Grouped by round in insertion order, clear answered/staged/open status dots, active hairline bar.
   - **Center Question Canvas (`#main`):** Breadcrumb + importance pill (`careful`, `check`, `yours`, `skim` with `levelReason`) + serif `h2` + Markdown `body` + optional **OpenUI Preview** (preserved intact) + semantic Option Cards (`<button type="button" class="opt" role="radio|checkbox" aria-checked="...">` — avoids `<label><input>` double-click bubbling and stays compatible with `smoke.mjs` `.opt` mocks; remove the duplicate `Enter`/`Space` `document.body` `keydown` handler) + `"Pick one or more"` hint on `multiSelect: true` + Recommendation Spotlight badge (single `rec.option` or all `rec.options`) + fixed 4-column Rating Matrix + Custom free-text answer input (`#free`) + action row (`Explore deeper`, `Defer` / `Reopen`).
   - **`multiSelect` & `Explore deeper` Staging Rules:**
     - `multiSelect: true`: clicking an option (or OpenUI `Pick Option <k>`, or `A–F` hotkey) toggles that key starting from `staged[q.id]?.options` else `q.answer?.options` else `[]`, sorted in `q.options` order; deselecting the last option deletes `staged[q.id]`.
     - `Explore deeper`: stages `{ type: "deeper", q: q.id }` (with optional trimmed `text` from `#free` if non-empty) under separate key `staged[q.id + ":deeper"]` so it never overwrites a staged answer; clicking again unstages it. Update `hasStagedFor(qid)` to check `staged[qid + ":deeper"]` so the nav staged dot lights up when only `Explore deeper` is staged.
   - **Right Discussion Rail (`#aside`, `296px` on `>= 1080px`, `role="dialog" aria-modal="true"` slide-over drawer on `< 1080px`):** Chronological thread rendered with `md()`, follow-up composer, and staged follow-up notes & pending thread drafts (reusing existing `stagedNotes`).
   - **Sticky Bottom Action Dock:** Answered progress bar (`N / Total`, animated via `transform: scaleX(...)` — never `width`), live staged-action counter pill (`#staged`, subtle pulse when incremented), `⌘/Ctrl+Enter` shortcut hint, and primary **Send to Agent** button (`#send`, keeping `$("send").onclick` compatibility with `smoke.mjs`, disabled when `agent.status === "working"` or `staged === 0` with clear status label and `>= 4.5:1` contrast).
4. **Keyboard Shortcuts, Drawers & A11y:**
   - `A–F` (stage/toggle option) and `J/K` or `ArrowUp/ArrowDown` (navigate questions) ignore events when `e.ctrlKey || e.metaKey || e.altKey`, when `authRequired === true`, when a modal/drawer/menu is open, or when `e.composedPath()` includes `INPUT`, `TEXTAREA`, `SELECT`, or `[contenteditable]` (covers OpenUI Preview Shadow DOM).
   - `⌘/Ctrl+Enter` sends staged actions; `Esc` closes popovers/drawers/fullscreen preview and returns focus to the trigger element.
   - Tactile `:active` `1px` press detent, pulsing heartbeat beacon, and staged-count pill pulse disabled under `@media (prefers-reduced-motion: reduce)`.

---

## 5. Vertical Implementation Slices

### Slice 1 — `markdown.mjs` & `server.mjs` v2 Transport
- Create `skills/grill-with-ui/markdown.mjs` (`esc`, `isSafeUrl`, `md` — linear `O(n)` single-pass tokenizer).
- Update `skills/grill-with-ui/server.mjs`:
  - Harden `clean()`, `applyPatch()` (top-level + `agent`), and `patchQuestions()` (drop `__proto__`, `constructor`, `prototype`); harden `pidAlive()` (exclude zombie `Z` state on Linux via `lastIndexOf(")") + 2`); extend `writeJsonAtomic(file, value, opts)` with `flag: "wx"` + `mode`; harden `ensureSessionSecret()` with `flag: "wx"` temp+rename.
  - Extend `GET /assets/*` to serve `.js` and `.webp` with leading-dot rejection, `O_NOFOLLOW` + `fstatSync` + `realpathSync` fallback + bounded `Buffer.alloc(262_145)` read.
  - Add authenticated `GET /listener` + `listenerOf(files)` with `questions.length > 0` check on `via: "patch"`, clock-skew bounds, trimmed `GRILL_AGENT_CMD`, `typeof obj.at === "string"` check, `O_NOFOLLOW` bounded read, and fallthrough to steps 2–4 on corrupt/symlink `listener.json`.
  - Update `cmdWait()` to write/refresh `0o600` `listener.json` every `5000ms` (skip-tick ownership check keeping interval alive, `.unref()`, fast-exit skip when `immediate.length > 0`, and `SIGINT`/`SIGTERM` cleanup exiting `130`/`143`).
  - Add `--detach` (`ensureSessionSecret` before spawn, PID-matched `127.0.0.1:<port>/listener` probe with `redirect: "error"`, `AbortSignal.timeout(1500)`, early-exit detection, `SIGTERM` on `8000ms` timeout, `0o600` `O_NOFOLLOW` `fchmodSync` `serve.log`, `--port` mismatch + invalid `existing.port` fail-closed check) and `--open` (`shell: false`, `rundll32.exe` on Windows, `error` handler + `unref()`, validated `127.0.0.1:<port>/`).
  - Add `multiSelect`, `answer.options`, `rec.options` (unique non-empty strings) validation and tightened `POST /send` action-type allowlist (`answer`, `thread`, `defer`, `reopen`, `deeper`, trimmed `a.q`, valid `a.kind`).

### Slice 2 — Bespoke Local `.webp` Assets & `page.html` Workbench Redesign
- Generate `skills/grill-with-ui/assets/senju-crest.webp` (`<= 50 KB`, transparent) and `skills/grill-with-ui/assets/atelier-surface.webp` (`<= 100 KB`, dark-neutral texture) with metadata stripped (`<= 150 KB` combined). *(Fallback only if a build harness lacks image generation: preserve graceful CSS monogram/radial texture fallback and note skipped generation.)*
- Redesign `skills/grill-with-ui/page.html` implementing `DESIGN.md`:
  - 4 curated OKLCH palettes + `grill-senju-palette` / `grill-senju-theme` persistence + `resolveEffectiveTheme()` polarity mapping + accessible Header Palette Swatch Picker menu.
  - Unlock Gate Card (static, zero pre-auth metadata), Header Command Strip + Heartbeat Pill priority state machine, adaptive `< 1080px` `role="dialog"` drawers, semantic Option Cards (fixed 4-column rating grid, `multiSelect` toggling, `Explore deeper` separate staging key, inline `md()` matching `markdown.mjs`), preserved OpenUI Preview, and Sticky Bottom Action Dock (`transform: scaleX(...)` progress bar).
  - Preserve existing `smoke.mjs` element IDs and single `<script>` tag.

### Slice 3 — Two-Layer Harness-Wait Enforcement (`#314`) & Docs Sync
- Update `skills/grill-with-ui/SKILL.md` documenting `serve --detach`, `--open`, `/listener` heartbeat, `multiSelect`, `deeper` (including expected agent response expanding pros/cons into `q.thread`), inline Markdown, 4 palettes, and the explicit **Non-Negotiable Harness Wait Rule**.
- Mirror the concise non-negotiable harness-wait guardrail in `skills/grill-with-docs/SKILL.md`, `skills/grill-with-senju/SKILL.md`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc`, and `install-senju.sh` (both `upsert_agent_rules_block()` and quickstart hint `serve --session <printed dir> --detach`).

### Slice 4 — Automated Verification in `smoke.mjs` & Hygiene Gates
- Update existing `smoke.mjs` `runPageAuthHarness` mock DOM for new browser helpers (`classList`, `querySelector`, `window.addEventListener`, URL-aware `fetch` routing between `/state` and `/listener`).
- Add `grill-with-ui` v2 tests in `smoke.mjs`:
  - `markdown.mjs` unit + adversarial XSS tests (`**bold**`, `*italic*`, `snake_case` preserved, `` `code` ``, safe `https://` links with `_` and `*` intact, `\0CODE0\0` literal text, `javascript:` / `JaVaScRiPt:` / `&#106;avascript:` / `vbscript:` / `data:` / `/visual` / `//host` / `user:pass@` / `https://evil.test\\@good.test` rejected, attribute breakout quotes escaped, linear-time unclosed `"*".repeat(50000)`, `` "`".repeat(50000) ``, and `"[a".repeat(25000)` fast completion).
  - Behavioral parity test executing identical vectors through both `markdown.mjs` and the `// -- markdown:start --` ... `// -- markdown:end --` block extracted from `page.html` via `vm` (with no `URL` global required).
  - `server.mjs` integration tests: `GET /listener` (`401` unauth, `403` foreign `Host`, `listening: false` on fresh `new`, `listening: true` with `via: "patch"` after `patch` with questions, `listening: false` when `state.json` backdated, `listening: true` with `via: "wait"` while `wait` runs, corrupt/symlink/future-`at` `listener.json` handled safely & falling through to `monitor`/`patch`, cleanup on exit), `serve --detach` startup, reuse, `--port` mismatch, tampered `server.json` (verifying `X-Grill-Token` is NOT forwarded), `multiSelect` / `answer.options` / `deeper` / unknown-action-type validation, `GET /assets/senju-crest.webp` (`200`, `image/webp`) + `.hidden.webp` / traversal / symlink denial (`400`/`404`), and `.webp` combined size budget `<= 150 * 1024` bytes + zero `EXIF`/`XMP ` RIFF chunks.
  - Static `page.html` UI hygiene assertions (zero `transition: all`, zero external `http(s)://` font/img/script/link URLs, zero `outline: none`, zero `user-scalable=no`, zero inline `onerror=`, `@media (prefers-reduced-motion: reduce)` present, `100dvh` present).

---

## 6. Acceptance Criteria & Verification Commands

All commands below must exit `0`:
1. `node smoke.mjs` — passes all existing tests plus new `grill-with-ui` v2 markdown/XSS, behavioral parity, `/listener` heartbeat, `--detach` SSRF/reuse, `multiSelect`/`deeper`, `.webp` asset serving & size budget, and static `page.html` UI hygiene assertions.
2. `./install-senju.sh check` — `0 warnings, 0 failed`.
3. `node scripts/pre-push-leak-check.mjs --full-tree` — `0 findings` *(text files only; `.webp` metadata verified stripped at generation time)*.
4. `node scripts/ui-slop-check.mjs --full-tree` — `0 hard violation(s)` *(regression check for non-`skills/` paths; `skills/grill-with-ui/page.html` is directly checked by `smoke.mjs` static assertions above)*.
5. `node scripts/db-hygiene-check.mjs --full-tree` — `0 hard violation(s)`.
6. Live visual smoke-check of `http://127.0.0.1:<port>/` confirming Unlock Gate Card, all 4 OKLCH palettes, bespoke `.webp` assets, live `Agent listening` heartbeat pill, inline Markdown, multi-select, `Explore deeper`, OpenUI Preview, and `< 1080px` responsive drawers.
