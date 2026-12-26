# Goldfish Stranger-Read Report: `docs/specs/fuzz-gate.md`

- **Spec Path:** `docs/specs/fuzz-gate.md`
- **Fence:**
  - **IS:** Optional, stack- and OS-agnostic exploratory fuzzing skill (`skills/fuzz-gate/`) with selective `tiers/` playbooks, reusable rubric/scorecard templates, a user-owned fail-closed `byo-runner-contract.md` handshake (`SENJU_FUZZ_RUNNER` / `~/.config/grill-with-senju/fuzz-runner`), light opt-in workflow/setup/installer/`fuzz-followup` hooks, and `smoke.mjs` verification tests.
  - **IS NOT:** New executable scripts in `scripts/`, a static CSS token / Tailwind v4 scanner, a replacement for TDD or `code-review`, or any OS-distro/WM/host/personal-project-specific harness.

---

## Round 1

- **Reader Status:** `Naive` (completed, `flash`) · `Skeptic` (completed, `flash`) · `Hostile` (completed, primary reasoning model)
- **Outcome:** Blockers and Majors found → all resolved autonomously in `docs/specs/fuzz-gate.md`; proceeding to **Round 2** (3 brand-new isolated readers).

### Deduplicated Findings & Triage

| ID | Severity | Raised By | Summary | Move | Fix Applied |
| --- | --- | --- | --- | --- | --- |
| R1-1 | **Blocker** | Hostile #1, Naive #1, Skeptic #3 | BYO runner CLI handshake lacked `stop`/teardown lifecycle, CLI arg validation (`--app`, `--binary`, `--base-port`, `--width`/`--height`), Watch-Mode `<= 4` cap, timeouts, stdout/stderr caps, env scrubbing, prototype-key guard, and speculative `smoke`/`seed-refresh` contract bloat. | **Fix** | Simplified §3.2 to minimal hardened `start` + `stop --run-id <runId>` (plus foreground `SIGTERM` note), added explicit arg regex/range checks, `<= 4` Watch-Mode cap, 60s/15s timeouts, 1 MiB/256 KiB caps, env scrubbing, strict JSON key guard, and failure JSON/exit contract. |
| R1-2 | **Major** | Hostile #2 | `driverUrl` loopback rule lacked strict `new URL()` parsing, empty userinfo/search/hash checks, and `redirect: "error"`. | **Fix** | Specified exact `new URL()` checks (`http:`, empty `username`/`password`/`search`/`hash`, `127.0.0.1` or `[::1]`, port `1..65535`) and `redirect: "error"`. |
| R1-3 | **Major** | Hostile #3, Naive #3 | Pointer/runner validation missed `(mode & 0o022) === 0`, intermediate symlinks on config dir, `lstat` re-check before `spawn`, macOS `/private/etc`, `trim() !== ""`, `path.isAbsolute(expanded)` before `path.resolve()`, `ENOENT` → `"invalid"`, `invokeWith` precedence, and exact stdout JSON/exit-code contract. | **Fix** | Tightened §3.1.1–3.1.4 with all exact checks and clarified `~/.config` forbidden prefix applies only to the resolved runner path (not the pointer config file itself). |
| R1-4 | **Major** | Hostile #4, Naive #9 | Non-standard BYO runner `--help` / sibling `README.md` lacked explicit byte cap and untrusted context fencing. | **Fix** | Added `16 KiB` cap, `shell: false` + 5s timeout on `--help`, regular non-symlink check on sibling `README.md`, and mandatory delimiter-safe fixed-point context fencing. |
| R1-5 | **Major** | Skeptic #1 | `skills/issue-runner/SKILL.md` omitted from §4 for `fuzz-followup` label filtering and tier mapping. | **Fix** | Added `skills/issue-runner/SKILL.md` to §4.3 and Slice 3. |
| R1-6 | **Major** | Skeptic #2 | `smoke.mjs` BYO resolver test phrasing allowed duplicating logic instead of extracting the copyable snippet. | **Fix** | Added `<!-- byo-resolver:start -->` / `<!-- byo-resolver:end -->` markers in §3.1.4 and required `smoke.mjs` to extract and run that exact block directly via `node -e`. |
| R1-7 | **Major** | Skeptic #4 | Restated contrast/keyboard/`VACUUM INTO` thresholds duplicated sibling skills. | **Fix** | Trimmed restated thresholds in §2.1 and §2.3, keeping only exploratory execution matrices and delegating rules to sibling skills. |
| R1-8 | **Major** | Naive #2, Skeptic #5 | Undefined `P0`/`P1`/`P2` severity taxonomy and mismatch with `skills/pr/SKILL.md` (`Major | Minor`). | **Fix** | Added explicit `P0`/`P1`/`P2` → `Major`/`Minor` mapping, 7-section `Context` fields, and `[fuzz] <area/surface>: <summary>` title format in §2.1. |
| R1-9 | **Major** | Naive #4, Hostile #5 | Ambiguous automatic vs. manual `fuzz-gate` triggering and missing post-remediation check rule. | **Fix** | Explicitly made `fuzz-gate` always opt-in per invocation (never auto-forced by rubric presence) and required re-running affected tests + static gates + targeted diff sanity check after the single fix sweep. |
| R1-10 | **Major** | Naive #5 | Missing `.scratch/` follow-up path for local-markdown trackers; `issue-tracker-local.md` omitted. | **Fix** | Added `.scratch/fuzz-followups/<NN>-<slug>.md` and wired `skills/setup-matt-pocock-skills/issue-tracker-local.md` into §4.2 and Slice 3. |
| R1-11 | **Major** | Naive #6 | Hardware sizing table boundary overlaps (`12` cores, `16`/`32` GiB), total vs. available RAM mismatch, missing Tier 3 rows, and Watch-Mode cap inconsistency. | **Fix** | Rewrote table with mutually exclusive first-match-wins rows, total RAM + low-free-RAM clamp, Tier 3 defaults/ceilings, `1–4` Watch-Mode cap everywhere, and confirmation step. |
| R1-12 | **Minor** | Naive #7–#9, Skeptic #6–#7, Hostile #6–#7 | Interview residue (`Q1..Q11 = A`), missing `## Deferred Follow-Ups` in scorecard template, misplaced Feature Scenario Registry update in `grill-with-docs`, missing `setup-matt-pocock-skills` Step 3 preview / `README.md:148` / `issue-tracker-github.md` prose, `installTarget` reuse in `smoke.mjs`, `dataDir` hygiene, `<user>` regex clarity, Tier 1 unavailable-driver fallback, denylist delegation. | **Fix** | Cleaned all items across §1–§7. |

---

## Round 2

- **Reader Status:** `Naive` (completed, `flash`) · `Skeptic` (completed, `flash`) · `Hostile` (completed, primary reasoning model)
- **Outcome:** **Pass.** 0 Blockers across all 3 fresh isolated readers; all 5 deduplicated Round 2 Majors and accompanying Minors resolved directly as unambiguous fixes in `docs/specs/fuzz-gate.md`. No `goldfish-followup` issues required. Spec Hygiene Gate clean (no interview residue, no open working rules).
- **Spec SHA-256:** `cd3e59b395ee84feff143c33f090d2dd07f00310ad633c980bbf3fee20002f13`

### Deduplicated Findings & Triage

| ID | Severity | Raised By | Summary | Move | Fix Applied |
| --- | --- | --- | --- | --- | --- |
| R2-1 | **Major** | Hostile #1 | `runId` regex permitted `.`, `..`, and leading `-` (path traversal / flag confusion). | **Fix** | Tightened `--run-id` regex in §3.2 to `/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/`. |
| R2-2 | **Major** | Hostile #2 | `dataDir` hygiene lacked strict proper-subdirectory containment under OS temp. | **Fix** | Required `lstat` + `realpath` segment-boundary containment strictly deeper than `os.tmpdir()` / `/tmp` (never equal to temp root or sibling prefixes). |
| R2-3 | **Major** | Hostile #3, Naive #1 | BYO resolver symlink walk outside `os.homedir()`, segment-boundary prefix matching, and intermediate-dir writability/owner checks were ambiguous. | **Fix** | Specified explicit OS-managed root symlink allowlist (`/var`→`/private/var`, `/tmp`→`/private/tmp`, `/home`→`/var/home`, `/bin`→`/usr/bin`), segment-boundary prefix matching (`p === prefix || p.startsWith(prefix + path.sep)`), POSIX `uid === process.getuid()`, and non-group/world-writable intermediate directories inside `os.homedir()` (unless sticky). |
| R2-4 | **Major** | Skeptic #1 | `smoke.mjs` §6.2 proposed a custom regex duplicating `scripts/pre-push-leak-check.mjs`. | **Fix** | Replaced custom regex in §6.2 with invoking existing `LEAK_CHECK` (`scripts/pre-push-leak-check.mjs --full-tree --repo <HERE>`), matching `SLOP_CHECK` and `DB_CHECK`. |
| R2-5 | **Major** | Skeptic #2 | `fuzz-followup` `## Context` renamed `Spec / Source Path` to `Rubric Path`, diverging from `AGENTS.md`, `issue-tracker.md`, and `issue-runner`. | **Fix** | Restored canonical `Spec / Source Path` field in §2.1 `fuzz-followup` `## Context` alongside `Report Path`. |
| R2-6 | **Minor** | Hostile #4–#8, Naive #1–#5, Skeptic #1 | CommonJS note for Node 20 `node -e` resolver block, `stderr` warning stream, `Number(url.port)` / `pathname` / `worker.port` match, recursive `JSON.parse` prototype-key reviver, `--help`/`stop` scrubbed env & `stderr` caps, `.cjs` invocation precedence, Windows core env vars, unresolved-`P0` escalation rule after 1-sweep cap, `issue-tracker-local.md` `## Conventions` placement, and `P1`/`P2` mapping scope in `commit-push-pr`. | **Fix** | Applied cleanly across §2.1, §3.1, §3.2, and §4.2/§4.6. |

### Verdict

**Pass.** All findings closed cleanly in Round 2 (0 Blockers remaining, 0 `goldfish-followup` issues needed). Card UI server stopped cleanly.
