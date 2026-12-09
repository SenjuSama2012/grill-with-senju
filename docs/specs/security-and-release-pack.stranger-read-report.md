# Stranger-Read Report: `docs/specs/security-and-release-pack.md`

## Round 1

- **Spec:** `docs/specs/security-and-release-pack.md`
- **Fence:**
  - **IS:** Adding modular `security-standards` and `public-release` skills, zero-dependency `scripts/pre-push-leak-check.mjs`, zero-hardcode Forgejo resolution, targeted security/redaction hooks across existing skills, `install-senju.sh` and `server.mjs` hardening, `smoke.mjs` tests, and sanitizing tracked `grill-with-senju` files.
  - **IS NOT:** Rewriting git history or pushing to GitHub in this PR, adding npm dependencies, building framework-coupled CI generators, or replacing external scanners like `gitleaks` or `cargo audit`.
- **Readers:** `Naive` (completed), `Skeptic` (completed), `Hostile` (completed)

### Deduplicated Findings & Verdicts

| ID | Severity | Readers | Summary | Move |
| --- | --- | --- | --- | --- |
| R1-01 | **Blocker** | Naive, Skeptic, Hostile | `--full-tree` self-failure: spec itself embedded literal RFC 1918 IP and concrete `/home/` path; tracked `issues/ISSUES.md` and `docs/audit-and-v2-plan.md` omitted from sanitization list; `smoke.mjs` synthetic test fixtures need dynamic construction or `leak-check:ignore`. | **Fix** (Autonomous) |
| R1-02 | **Blocker** | Hostile, Naive | `public-release` Initial Seed & Snapshot Sync ran `--full-tree` before `git add -A` (0 tracked files scanned) and `--check-identity` before `git remote add origin`. | **Fix** (Autonomous) |
| R1-03 | **Blocker** | Hostile, Naive | Default-mode leak gate missed intermediate commits (`git diff <base>...HEAD` vs `git log -p -U0 <base>..HEAD`), skipped initial-commit files when no base ref exists, deadlocked on deleting forbidden files (missing `--diff-filter=ACMR`), and lacked unborn `HEAD` / invalid `--base` / non-regular entry handling. | **Fix** (Autonomous) |
| R1-04 | **Major** | Hostile | Forgejo host resolution lacked strict `^https?://[A-Za-z0-9._-]+(:[0-9]+)?$` validation, userinfo stripping/rejection, and `curl -K -` stdin token passing in `install-senju.sh`. | **Fix** (Autonomous) |
| R1-05 | **Major** | Naive, Skeptic | Forgejo precedence omitted `docs/agents/issue-tracker.md` (colliding with `issue-runner`), left `install-senju.sh` `--into` remote target ambiguous, and left empty-`HOST` glob `"${HOST}"/*` and check-skip scope ambiguous. | **Fix** (Autonomous) |
| R1-06 | **Major** | Hostile, Naive | `pre-push-leak-check.mjs` needed `execFileSync` + `--end-of-options`, exact `github.com` host parsing, `--git-common-dir` worktree denylist support, PGP `PRIVATE KEY BLOCK`, `*.env` coverage, `leak-check:ignore` scope, `<= 12` char full-mask redaction, and case-insensitive placeholder exclusions. | **Fix** (Autonomous) |
| R1-07 | **Major** | Naive | "7-point Hostile Security Pass" in `goldfish/SKILL.md` was referenced without enumerating the 7 points. | **Fix** (Autonomous) |
| R1-08 | **Major** | Hostile | Running `--full-tree` as a hard fail inside `install-senju.sh --into <dir>` would block installing the kit into unsanitized existing repos. | **Fix** (Autonomous) |
| R1-09 | **Major** | Naive | `commit-push-pr` leak gate specified exit `1` only (should fail closed on any non-zero exit) and did not specify `--check-identity` on GitHub pushes. | **Fix** (Autonomous) |
| R1-10 | **Major** | Skeptic, Naive | Cross-agent rules update omitted mirrored `.cursor/rules/senju-chat.mdc`. | **Fix** (Autonomous) |
| R1-11 | **Minor** | Naive, Skeptic, Hostile | Dependency audit timing (`implement`/`implement-spec` vs read-only `code-review`), `GLOSSARY.md` `- **Avoid:**` anti-terms, `README.md`/`skills/README.md` skill counts (30 total / 13 local), and `server.mjs` per-UID `/tmp` fallback + `lstatSync` check. | **Fix** (Autonomous) |

**Round 1 Outcome:** 3 Blockers, 7 Majors, 1 Minor — all unambiguous autonomous fixes applied to `docs/specs/security-and-release-pack.md`. Proceeding to **Round 2** verification.

---

## Round 2 (Final Pass)

- **Spec:** `docs/specs/security-and-release-pack.md`
- **Readers:** `Naive` (completed), `Skeptic` (completed), `Hostile` (completed)

### Deduplicated Findings & Verdicts

| ID | Severity | Readers | Summary | Move |
| --- | --- | --- | --- | --- |
| R2-01 | **Blocker** | Hostile, Naive | Unpushed-commit scan needed `-m` (merge commits), explicit `git log -m --name-only --diff-filter=ACMR -z` (binary/empty/100%-rename forbidden files), and `--no-ext-diff --no-textconv -c diff.noprefix=false -c diff.mnemonicPrefix=false`. | **Fix** (Autonomous) |
| R2-02 | **Blocker** | Hostile, Skeptic, Naive | `server.mjs` `/tmp` fallback needed ownership + `0o700` check (anti-squatting) and shared `fallbackRoot()` helper for `sessionRootsForList()`, plus consistent `mode: 0o700` on `GRILL_HOME` and removing duplicate `mkdirSync` in `cmdNew()`. | **Fix** (Autonomous) |
| R2-03 | **Major** | Naive | SSH `forgejo` remote should yield no HTTP(S) candidate and fall through to Step 6 (unset), not Step 5 (invalid URL error). | **Fix** (Autonomous) |
| R2-04 | **Major** | Skeptic | Extend rather than replace `Hostile` reader brief in `skills/goldfish/SKILL.md` so non-security adversarial checks stay intact. | **Fix** (Autonomous) |
| R2-05 | **Major** | Hostile | Initial-push fallback (no upstream/base ref) scans full `HEAD` commit history; `execFileSync` uses explicit `maxBuffer: 64 * 1024 * 1024` (exit `2` on overflow). | **Fix** (Autonomous) |
| R2-06 | **Major** | Hostile, Naive | `install-senju.sh`: validate/strip Forgejo token before `curl -K -`, check `resolve_forgejo_host` with `|| exit 2` under `set -u`, specify `- **Host:**` parsing & placeholder filter for `docs/agents/issue-tracker.md`, and document `--strict-leak-check` in CLI/help. | **Fix** (Autonomous) |
| R2-07 | **Major** | Naive | Clarify dependency audit evidence seam (`implement`/`implement-spec` records audit command/result in commit message or PR Evidence; `code-review` checks commit list/context when lockfiles change). | **Fix** (Autonomous) |
| R2-08 | **Minor** | Naive, Hostile | Delete untracked advisory files in `issues/` during implementation before final `--full-tree` verification; specify deterministic `<rule-id>` and `<location>` output formats. | **Fix** (Autonomous) |

### Final Verdict: **PASS**
- **0 remaining Blockers, 0 remaining Majors, clean Spec Hygiene Gate.**
- All Round 2 findings were unambiguous autonomous fixes and have been applied directly to `docs/specs/security-and-release-pack.md`. Ready for Autonomous Build Engine.
