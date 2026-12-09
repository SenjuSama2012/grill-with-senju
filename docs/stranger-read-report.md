# Goldfish Stranger-Read Report — Grill with Senju v2

**Target:** Grill with Senju v2 kit (`.`)
**Fence:**
- **IN:** Personal, Forgejo-hosted homelab skill kit that installs cleanly into any target project (`./install-senju.sh --into <dir>`), defines a unified 3-touchpoint workflow (Design on Card UI → semi-autonomous Goldfish spec gate → autonomous `to-tickets` / `implement-spec` / `code-review` / `commit-push-pr`), passes `node smoke.mjs`, and works consistently across Antigravity, Claude Code, and Cursor with zero contradictions.
- **OUT:** Publishing to public GitHub, building a separate product app, visual CSS restyling, or rewriting upstream vendored Matt Pocock prose beyond auto-discovery and Forgejo support.

---

## Round 1

**Readers:** Naive (ran), Skeptic (ran), Hostile (ran). Zero chat history; read-only.

### Deduplicated Findings & Triage

| ID | Severity | Raised By | Finding | Move |
| --- | --- | --- | --- | --- |
| R1-01 | **Blocker** | Naive | `skills/grill-with-ui/SKILL.md` Round 1 patch example sets `"handled": 1`, deadlocking `wait` on the first Send (`seq: 1`). | **Fix** (Autonomous) |
| R1-02 | **Blocker** | Naive, Skeptic, Hostile | Autonomous Build Engine (`grill-with-senju`) conflicts with vendored `to-tickets` (Step 4 user quiz), `implement-spec` (mid-build draft PR, duplicate `code-review`, early ticket close), `code-review` (unspecified base ref), and `commit-push-pr` (already-committed integration branch). | **Fix** (Autonomous — add explicit Autonomous Mode Overrides in `grill-with-senju` & support clean branches in `commit-push-pr`) |
| R1-03 | **Blocker** | Hostile | `install-senju.sh` uses logical `pwd`, so symlinked `$ROOT` vs `$TARGET` bypasses `same=1` and runs `rm -rf` on source `skills/`. | **Fix** (Autonomous — `pwd -P` + `[ -ef ]`) |
| R1-04 | **Blocker** | Hostile | `page.html` clears `sentPending` immediately on the same tick `POST /send` completes because `S.pendingSeqs` hasn't refreshed yet. | **Fix** (Autonomous — track `sentPendingSeq` against `S.agent.handled`) |
| R1-05 | **Blocker** | Hostile | Non-numeric `q.round` passes `server.mjs patch` validation and throws `TypeError` in `page.html` `renderNav()`. | **Fix** (Autonomous — validate positive int in `server.mjs` + guard in `page.html`) |
| R1-06 | **Blocker** | Naive, Skeptic, Hostile | `skills/skill-tool/SKILL.md` claims JSON-path-only output while `scripts/skill-tool.mjs` prints raw markdown + interview-only prompt and lacks path-traversal validation. | **Fix** (Autonomous — harden `skill-tool.mjs` + sync `SKILL.md`) |
| R1-07 | **Major** | Naive, Skeptic, Hostile | `./install-senju.sh check` unconditionally runs `install_helper`, mutating `~/.config/forgejo/git-credential` and `~/.gitconfig`, and double-checks `TOKEN_FILE`. | **Fix** (Autonomous — gate `install_helper` on `CHECK_ONLY=0`) |
| R1-08 | **Major** | Naive, Skeptic, Hostile | Cross-agent rules (`AGENTS.md` vs `CLAUDE.md`) leave one host unconfigured in fresh repos and skip the kit repo itself. | **Fix** (Autonomous — install/upsert `AGENTS.md` + `CLAUDE.md` cleanly and document in `setup-matt-pocock-skills`) |
| R1-09 | **Major** | Skeptic | 7 vendored `skills/*/agents/openai.yaml` files still set `allow_implicit_invocation: false`. | **Fix** (Autonomous — flip to `true`) |
| R1-10 | **Major** | Naive, Skeptic, Hostile | Ambiguous Goldfish "clean round" definition lets edited rounds pass, and Round 2+ readers aren't told to ignore `stranger-read-report.md` sitting next to the spec. | **Fix** (Autonomous — define consecutive zero-Blocker/Major clean rounds + per-spec report naming + reader ignore rule) |
| R1-11 | **Major** | Hostile | `server.mjs` operational/security holes: read-modify-write race in `patch`, concurrent `GRILL_AGENT_CMD`, unhandled `EPIPE` on `child.stdin`, `POST /send` CSRF (no `Origin`/`Content-Type` check), duplicate `serve`, `wait` ignoring dead server/transient read errors, `url` uncaught JSON error, missing `stop` command. | **Fix** (Autonomous) |
| R1-12 | **Major** | Naive, Skeptic, Hostile | Missing Card UI protocol contracts in `skills/grill-with-ui/SKILL.md` (`send` event actions, `patch` rules, `q.answer.option`, `q.thread`, `note`, `GRILL_SESSION`, `stop`) and root-relative `node server.mjs` paths that fail in `--into` repos. | **Fix** (Autonomous) |
| R1-13 | **Major** | Naive, Skeptic, Hostile | Missing Forgejo REST headers (`Content-Type: application/json`), JSON payload schemas (`{"body":"..."}`, `{"labels":[...]}`), label removal endpoint (`DELETE`), and `ready-for-agent` label alignment when `triage` isn't installed. | **Fix** (Autonomous) |
| R1-14 | **Major** | Hostile | Root `server.mjs`/`monitor.mjs` shims exit `0` on signal kill; `smoke.mjs` `fail()` skips `finally` cleanup leaving orphan servers; `install-senju.sh` doesn't catch failed commands or empty symlink dirs. | **Fix** (Autonomous) |
| R1-15 | **Minor** | Naive, Skeptic, Hostile | `overview.html` DOM order puts `#goldfish` above `#ku`; `README.md` skill count says 18 vs 17 Pocock; `page.html` thread-only badge / keyboard `Enter`/`Space` / `reopened` sent notice / `S.axes` display names; `grill-with-docs` stops Card UI right before Goldfish may use it; stale `issues/ISSUES.md` open statuses. | **Fix** (Autonomous) |

**Round 1 Verdict:** **Not Clean** (6 Blockers, 8 Majors raised; 0 Hand-Back items required — all 15 items resolved via autonomous Fix). Proceeding to apply fixes and run Round 2 with 3 fresh readers.

---

## Round 2

**Readers:** Naive (ran), Skeptic (ran — 0 Blockers, 0 Majors), Hostile (ran). Zero chat history; ignored Round 1 report.

### Deduplicated Findings & Triage

| ID | Severity | Raised By | Finding | Move |
| --- | --- | --- | --- | --- |
| R2-01 | **Blocker** | Hostile | `withStateLock()` evaluates `Number("") === 0` on a freshly created 0-byte lockfile, treating it as a dead PID and unlinking a live lock. | **Fix** (Autonomous — require `/^\d+$/` and `ownerPid > 0`, plus PID ownership check on unlock) |
| R2-02 | **Major** | Naive, Hostile | `wait` freezes `watchServer` at startup, hanging 600s if `serve` died between rounds or hadn't written `server.json` yet. | **Fix** (Autonomous — continuous liveness check with short startup grace window, exiting `2` on `server_gone`) |
| R2-03 | **Major** | Hostile, Naive, Skeptic | `commit-push-pr` REST snippets omit `${FORGEJO_URL}` resolution, double-quote raw Markdown with backticks in `tea pulls edit`, and reference untracked `pr-body.md`. | **Fix** (Autonomous — dynamic `FORGEJO_HOST`, `node` JSON serializer via single-quoted heredoc / `mktemp`) |
| R2-04 | **Minor** | Naive, Skeptic, Hostile | `install-senju.sh check --into <missing>` created `<missing>` directory; `resolveHome()` didn't probe `W_OK` on existing read-only dirs; `POST /send` returned `500` on JSON `null`; `validate()` didn't check `Array.isArray(s.terms)`; `page.html` didn't render `q.answer.text`; `senju-chat.mdc` / `grill-with-senju` "four stages" / `monitor.mjs` header / `README.md` layout drift. | **Fix** (Autonomous) |

**Round 2 Verdict:** **Not Clean** (1 Blocker, 2 Majors raised; 0 Hand-Back items — all fixed autonomously). Proceeding to Round 3 with 3 fresh readers.

---

## Round 3

**Readers:** Naive (ran — **0 Blockers, 0 Majors**), Skeptic (ran — **0 Blockers, 0 Majors**), Hostile (ran — **0 Blockers, 2 Majors**). Zero chat history; ignored prior reports.

### Deduplicated Findings & Triage

| ID | Severity | Raised By | Finding | Move |
| --- | --- | --- | --- | --- |
| R3-01 | **Major** | Hostile | `page.html` `render()` called `saveDrafts()` before `renderMain()`, overwriting destination question drafts on click and re-filling cleared textareas after staging text/thread notes. | **Fix** (Autonomous — remove `saveDrafts()` from `render()` and clear DOM values explicitly on stage) |
| R3-02 | **Minor** | Hostile | `page.html` `staged = {}` after `POST /send` could drop items staged while the request was in flight. | **Fix** (Autonomous — delete only `sentKeys`) |
| R3-03 | **Minor** | Hostile | `pidAlive()` in `server.mjs` didn't verify `/proc/<pid>/cmdline` against PID reuse before `stop` sends `SIGTERM`. | **Fix** (Autonomous — check `/proc/<pid>/cmdline` for `server.mjs` on Linux) |
| R3-04 | **Minor** | Naive, Skeptic, Hostile | Round 5 boundary phrasing in `goldfish/SKILL.md`; `defer`/`reopen` patch note in `grill-with-ui/SKILL.md`; `stop` omitted in `skills/README.md`; trailing slash trim in `commit-push-pr/SKILL.md`; voice-summary sentence sync in `install-senju.sh` (`AGENTS.md`/`CLAUDE.md`). | **Fix** (Autonomous) |

**Round 3 Verdict:** **Not Clean** (0 Blockers, 1 shared Major root cause in `page.html`; 0 Hand-Back items — all fixed autonomously). Proceeding to Round 4 verification.

---

## Round 4

**Readers:** Naive (ran — **0 Blockers, 0 Majors**), Skeptic (ran — **0 Blockers, 0 Majors**), Hostile (ran — **0 Blockers, 2 Majors**). Zero chat history; ignored prior reports.

### Deduplicated Findings & Triage

| ID | Severity | Raised By | Finding | Move |
| --- | --- | --- | --- | --- |
| R4-01 | **Major** | Hostile | Unhandled `EPIPE` on `process.stdout` crashes `server.mjs` / `monitor.mjs` if backgrounded stdout pipe closes before `POST /send`. | **Fix** (Autonomous — attach `process.stdout.on("error")` ignoring `EPIPE`) |
| R4-02 | **Major** | Hostile | Non-array `terms[].avoid` (e.g. string) passed `validate()` and threw `TypeError` in `page.html` `renderTerms()`, silently freezing the UI. | **Fix** (Autonomous — validate `terms[].avoid` array of strings & `thread[]` objects in `server.mjs`, plus defensive guards in `page.html`) |
| R4-03 | **Minor** | Naive, Skeptic, Hostile | `cmdStop()` now waits up to 2s for exit before returning; `cmdList()` scans both preferred and `/tmp` fallback dirs safely; `pidAlive()` rejects empty `/proc/<pid>/cmdline` zombies; `page.html` deletes sent `staged` keys by value identity; `install_helper()` checks write/chmod exit status; `commit-push-pr` splits push vs API auth pre-flight; `grill-with-ui/SKILL.md` documents echoing `{ "who": "you" }` on thread replies; `check` clarifies `/tmp` smoke run. | **Fix** (Autonomous) |

**Round 4 Verdict:** **Not Clean** (0 Blockers, 2 Majors raised by Hostile; 0 Hand-Back items — all fixed autonomously). Proceeding to final Round 5 verification.
