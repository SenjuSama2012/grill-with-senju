# Stranger-Read Report — `docs/specs/senju-pack-upgrades.md`

**Spec:** `docs/specs/senju-pack-upgrades.md`

**Fence:**
- **IS:** Upgrading the `grill-with-senju` skill pack (`skills/`, `install-senju.sh`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc`, `README.md`, `skills/README.md`, `smoke.mjs`) across 3 waves: Wave 1 harness UX (`server.mjs token --copy` and `improve-codebase-architecture/preview.mjs`), Wave 2 workflow/Goldfish/security/release skill-doc upgrades, and Wave 3 language/UI rules + new `skills/desktop-os-nuances/SKILL.md`.
- **IS NOT:** Not a 2nd-layer security sub-skill (Card #165 is parked), not changing `page.html`'s header-based `x-grill-token` auth model to URL tokens, and not mutating external board cards during design.

---

## Round 1

**Readers:** `Naive` (completed), `Skeptic` (completed), `Hostile` (completed)

### Deduplicated Findings & Triage

| ID | Severity | Sources | Summary | Move | Resolution |
| --- | --- | --- | --- | --- | --- |
| **F1** | Blocker | Hostile (H1) | `preview.mjs` lacked `Host` header validation and framing headers (`X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`) | **Fix** | Added exact loopback `Host` validation (`403` otherwise) and framing/referrer headers to §2.2, §5, and §6. |
| **F2** | Blocker | Hostile (H2) | `preview.mjs` `--file` validation had a `/tmp` symlink TOCTOU window and no byte size cap | **Fix** | Mandated single startup open (`O_RDONLY \| O_NOFOLLOW` on POSIX), `fstatSync(fd).isFile()`, `<= 10 MiB` cap, immutable in-memory buffer, and `close(fd)` in §2.2 & §5. |
| **F3** | Blocker | Hostile (H3) | `token --copy` `spawnSync` with piped `stderr` hangs 5s on daemonized X11 `xclip` | **Fix** | Changed OS clipboard `spawnSync` to `stdio: ["pipe", "ignore", "ignore"]` and restricted `<reason>` to fixed safe error codes in §2.1 & §5. |
| **F4** | Blocker | Hostile (H4), Naive (N1) | `smoke.mjs` invoking `install-senju.sh --into` triggers infinite recursion via `machine_checks` → `node smoke.mjs` | **Fix** | Added `SENJU_SKIP_SMOKE=1` recursion guard in `install-senju.sh` (added to `#189` Target Files) and updated §6 `smoke.mjs` contract. |
| **F5** | Major | Hostile (M1), Naive (N2) | `#187` Goal Handoff pause/re-entry/product-spec-only semantics collided with `goldfish/SKILL.md:130` and `grill-with-senju/SKILL.md:33,42` | **Fix** | Specified explicit pause on buildable spec PASS outside `/goal`, direct re-entry when a pasted `/goal` sees an existing `Pass` report on disk, and preserved product-spec-only checkpoint stop in §3.1. |
| **F6** | Major | Hostile (M2) | Tracked spec named private projects, contradicting §5.3 and risking leak-gate failure | **Fix** | Replaced all private project names with generic public-safe wording across `docs/specs/senju-pack-upgrades.md`. |
| **F7** | Major | Skeptic (S1), Naive (N6) | `.cursor/rules/senju-chat.mdc` omitted from `#164` and `#187` parity updates | **Fix** | Added `.cursor/rules/senju-chat.mdc` to `#164` and `#187` Target Files and instructions. |
| **F8** | Major | Skeptic (S2), Naive (N4, N5) | `#193` duplicated `cargo deny check` and `GH_REPO`, misplaced Ubuntu 24.04 / CI items, left HITL timeout scope and conditional SQLite/HTTP scoping unclear | **Fix** | Deduplicated `cargo deny check` and `GH_REPO`; placed Pre-Goldfish live-repo grep in `grill-with-senju` + pointer in `goldfish`; scoped SQLite/HTTP checks conditionally; specified concrete CI patterns (`fail-fast: false`, `!cancelled()`, `libayatana-appindicator3-dev`) and scoped HITL timeouts to target-app streams. |
| **F9** | Major | Skeptic (S3) | `#188` duplicated existing `async-spawn-blocking.md`/`async-tokio-fs.md`/`async-no-lock-await.md` and misfiled RAII slot guards under `async-` | **Fix** | Scoped `async-runtime-context.md` to Tokio cold-boot reactor context + sync `#[test]` + cross-refs; moved RAII concurrency slot guards to `conc-raii-slot-guard.md`. |
| **F10** | Major | Skeptic (S4), Naive (N9) | `#189` omitted `skills/README.md` and hardcoded skill counts (`30`→`31`, `13`→`14`) in `README.md` | **Fix** | Added `skills/README.md` and `README.md` count updates (`30`→`31`, `13`→`14`) to `#189`. |
| **F11** | Major | Hostile (M3), Naive (N8), Skeptic (S8, S9) | `token --copy` `GRILL_CLIPBOARD_CMD=""` fail-closed, Linux multi-tool fallback, `hasFlag("copy")`, Usage string, and `page.html:961` prompt hint | **Fix** | Specified `Object.hasOwn(process.env, "GRILL_CLIPBOARD_CMD")` fail-closed, Linux fallback across `ENOENT` and non-zero exit, `hasFlag("copy")`, `server.mjs:955` Usage update, and `page.html:961` hint update. |
| **F12** | Major | Hostile (M4), Naive (N7), Skeptic (S5) | `#190` omitted `skills/react-best-practices/SKILL.md` pointers, `ui-ux-standards` Hard Failures placement, and `code-review/SKILL.md:81-82` rubric sync | **Fix** | Added explicit `react-best-practices/SKILL.md` pointers, placed Portal Fixed Modals under `## Hard Failures`, and added `code-review/SKILL.md:81-82` summary sync. |
| **F13** | Major | Hostile (M5) | `preview.mjs` CLI argument validation, query string handling, `HEAD` method, and `.html` casing underspecified | **Fix** | Specified `URL.pathname` matching, `GET`-only (`HEAD`/`POST` → `405`), case-insensitive `.html`, and exit `1` on invalid `--port`/`--timeout`/missing `--file`. |
| **F14** | Major | Naive (N3) | `#197` `code-review` enforcement contract for static `dist/` verification was undefined | **Fix** | Defined Standards-axis Hard Failure check on diff/commit evidence for web/desktop frontends in §3.3. |
| **F15** | Minor | Skeptic (S6, S7), Naive (N10), Hostile (m1–m4) | TS `wire-` prefix & non-Rust phrasing; `.scratch/` local-tracker clarification & toolchain placement; `security-standards` heading names; fixed-point `%` rejection; Round 1 Blocker/Major retention; exact `<scheme>.localhost` equality | **Fix** | Applied all 6 clarifications cleanly in §3.2, §3.4, §4.3, and §4.5. |
| **F16** | Nit | Naive (N11) | 1-line rationale phrasing for `"webviews": ["main"]` and fixed-point fencing | **Drop** | Nit (covered naturally when authoring skill text). |

**Round 1 Verdict:** 4 Blockers, 10 Majors fixed autonomously (0 Hand-Back items). Proceeding to **Round 2** verification.

---

## Round 2 (Final Verification Round)

**Readers:** `Naive` (completed), `Skeptic` (completed), `Hostile` (completed)  
**Blockers:** 0

### Deduplicated Findings & Triage

| ID | Severity | Sources | Summary | Move | Resolution |
| --- | --- | --- | --- | --- | --- |
| **R2-1** | Major | Hostile (#1), Naive (#4) | `preview.mjs` shutdown via `server.close()` alone hangs on HTTP/1.1 keep-alive sockets (`smoke.mjs` 2s `stopProc` window) | **Fix** | Added `clearTimeout(idleTimer)` + `server.closeAllConnections?.()` + `server.close(() => process.exit(0))` in §2.2 & §6. |
| **R2-2** | Major | Hostile (#2), Skeptic (#2), Naive (#7) | `smoke.mjs` `#189` `install-senju.sh --into` test lacked `HOME`/`FORGEJO_URL` isolation and `SENJU_SKIP_SMOKE=1` log behavior | **Fix** | Mandated isolated `HOME: tmpHome` + unset `FORGEJO_URL` in §6 and `pass "Smoke test skipped (SENJU_SKIP_SMOKE=1)"` in §4.5. |
| **R2-3** | Major | Hostile (#3) | `preview.mjs` startup open had FIFO hang window (`lstatSync` only checked symlink) and post-`fstatSync` growing-file cap bypass | **Fix** | Mandated `!lst.isFile()` before `openSync` and bounded chunk reading capped at 10 MiB in §2.2. |
| **R2-4** | Major | Naive (#1) | `#187` `/goal` re-entry freshness check lacked a concrete digest mechanism | **Fix** | Added `Spec SHA-256` recording in `<spec-stem>.stranger-read-report.md` and `/goal` block, requiring Goldfish re-run on SHA-256 mismatch in §3.1. |
| **R2-5** | Major | Naive (#2), Skeptic (#1) | `#197` lacked `implement-spec` commit-evidence recording, `code-review` full commit-body inspection, and `vite.config.*`/`tauri.conf.json`/`capabilities/*.json` trigger wiring | **Fix** | Added commit-evidence recording in `implement-spec`, full commit-body log in `code-review`, and trigger list updates across `implement-spec`, `code-review`, and `security-standards` in §3.3. |
| **R2-6** | Minor | Hostile (#4–#6), Naive (#3, #5, #6), Skeptic (#3–#5) | `--timeout` 32-bit cap (`<= 2147483`), `Host` lowercase normalization, `token --copy` signal & precedence rules, `http.request` for spoofed `Host` test, `skills/implement/SKILL.md` parity, server-side SHA-256 clarification, heading/count updates, conditional Wave 2→3 ref | **Fix** | Applied all 8 clarifications cleanly in §2.1, §2.2, §3.2, §3.6, §3.7, and §6. |

### Final Verdict

**Pass.**  
- **Spec Path:** `docs/specs/senju-pack-upgrades.md`
- **Spec SHA-256:** `66b865654babc0b49101899b54473ec16381bcfbd44b15f94827c16152f527c1`
- **Spec Hygiene Gate:** Clean (zero process residue, zero open working-rules sections).
- **Follow-Up Issues Filed:** None (all Round 2 findings resolved cleanly in the spec).
- **Card UI Server:** Stopped cleanly (`node skills/grill-with-ui/server.mjs stop`).
