# Goldfish Stranger-Read Report: `docs/specs/pocock-sync-and-hardening.md`

## Round 1

- **Spec Path:** `docs/specs/pocock-sync-and-hardening.md`
- **Fence:**
  - **IS:** Surgical upstream `mattpocock/skills` sync (`d1478fc..558baad`) across 11 vendored skills preserving all Senju customizations; zero-dependency YAML frontmatter validator in `smoke.mjs`; Valdorian `#367` Part 2 (`unlayered-tailwind-v4-reset` Hard + `undefined-css-token` Warning) in `scripts/ui-slop-check.mjs`; Valdorian `#312` false-positive fixes in `scripts/db-hygiene-check.mjs`; Forgejo `#19`, `#21`, and closing stale `#16–#18`; regression tests in `smoke.mjs`.
  - **IS NOT:** Not upstream `in-progress/` skills; not `jasonku09/grill-with-ui` upgrades or `#314`/`#454` (Track B); not `#325`/`#326`/`#165`; not modifying `preview.mjs`, `skills/retro/SKILL.md`, `skills/grill-with-docs/SKILL.md`, or `skills/grill-with-senju/SKILL.md`.
- **Reader Status:** `Naive` ran · `Skeptic` ran · `Hostile` ran
- **Round 1 Raw Counts (deduplicated):** **2 Blockers · 7 Majors · 8 Minors**

### Deduplicated Findings & Triage

| ID | Severity | Source | Summary | Move | Resolution |
| --- | --- | --- | --- | --- | --- |
| R1-01 | Blocker | Skeptic (#1) / Naive (#1) / Hostile (#2) | Existing `smoke.mjs:1372` (`r.flushAll()`) and `smoke.mjs:1428` (`r.keys("*")`) deterministically fail under §5.1 Redis context guard. | Fix | Explicitly scheduled updating both fixtures (`r` → `redis`) in §5.1 and §8.3 alongside new negative `workspace.flushAll()` test. |
| R1-02 | Blocker | Skeptic (#2) / Naive (#2) / Hostile (#1) | Dropping leaf `lstatSync` breaks Windows symlink checks (where `O_NOFOLLOW` is undefined); missing `O_NONBLOCK` hangs on FIFOs; single `readSync` lacks read loop and `.subarray(0, total)`. | Fix | Retained leaf `lstatSync`, added `O_NONBLOCK`, looping `readSync` + `.subarray(0, total)`, `EISDIR` check via `fstatSync(fd)` inside `finally { closeSync }`, and `EACCES`/`EPERM` fallback. |
| R1-03 | Major | Skeptic (#2) / Naive (#2) / Hostile (#7) | Nonexistent `§3.1/§3.2` citations in `byo-runner-contract.md`; stale `"inside home"` error text; universal `0o022` check breaks `0o775` Homebrew/UPG dirs outside `$HOME`; `OS_ROOT_SYMLINKS` target un-`lstat`ed. | Fix | Fixed citations to `§1.1`/`§1.3`; checked non-sticky world-write (`0o002`) outside `$HOME` while keeping `0o022` inside `$HOME`; updated error messages; `lstat`-verified `OS_ROOT_SYMLINKS` targets. |
| R1-04 | Major | Skeptic (#3) / Naive (#3) / Hostile (#3) | `scanCssRules` lacked `@layer` brace stack (empty `@layer base {}` bypass), capped `scanBalancedBraces` at `4096`, dropped `inLayer` on recursion, flagged native CSS nesting `.prose { p {} }`, and matched `@import` inside CSS strings. | Fix | Specified dedicated linear `@layer`/at-rule/rule stack walker tracking `(inLayer, inRule)` without `4096` cap, ignoring statement `@layer a, b;`, checking top-level `@import` outside strings/blocks, and adding longhands. |
| R1-05 | Major | Skeptic (#5) / Naive (#3) / Hostile (#4) | `ui-slop-check.mjs` `undefined-css-token` used wrong constant/mode names (`skipDirs`/`working-tree`), omitted `DEF_EXTS`, risked per-file `git cat-file` subprocess storms, risked leaking `file-size-skip` warnings on unrelated defs, and needed `(?<![-\w])var\s*\(` anchor. | Fix | Aligned to `SKIP_SEGMENTS`/`"default"`, defined explicit `DEF_EXTS` (separate from `SCANNED_EXTS`), switched git defs to single `git cat-file --batch` subprocess, silenced unrelated def skips, anchored `var(`, and included inline `style="--local: 1"`. |
| R1-06 | Major | Skeptic (#4) / Naive (#4) / Hostile (#5) | `db-hygiene-check.mjs`: 3 method-call regexes (not 4), wire-literal case-sensitivity conflict, `createClient`/`fred` false positives, bare `pragma_foreign_key_check` bypass, and stale `:978` error message. | Fix | Clarified 3 method-call + 2 case-insensitive unconditional wire-literal regexes, tightened `fileHasRedisContext`, scoped table-valued pragma to `FROM pragma_foreign_key_check` / `pragma_foreign_key_check(`, and updated `:978` message. |
| R1-07 | Major | Hostile (#6) | `code-review` untracked-file diff risked secret leaks/prompt injection and lacked `--end-of-options`; `implement-spec` Step 8 needed explicit `pr`/redaction/leak-check/HITL preservation. | Fix | Added `--end-of-options`, empty check across both diff and untracked list, untracked secret/binary exclusion + untrusted-data note in `code-review`, and explicit PR guardrails in `implement-spec` Step 8. |
| R1-08 | Major | Hostile (#8) | Pattern 17 loopback URL check missed percent-encoded `..` parity with `security-standards` §2 row 6. | Fix | Aligned Pattern 17 to reject raw `%` on path segments (or fixed-point decode before rejecting `..`, `/`, `\`, NUL). |
| R1-09 | Major | Naive (#5) | Truncated `...` upstream sync snippets forced cold builders to guess exact text (`issue-tracker-github.md` query, `grilling`, `implement` `<fixed-point>`, `wayfinder`). | Fix | Inlined exact wording and full `gh api --paginate` command directly in §2. |
| R1-10 | Minor | Skeptic (#7) / Naive (#6–#8) | `"12"` → `"11"` modified vendored skills; exact `README.md`/`skills/README.md` attribution updates. | Fix | Updated counts and per-line attribution targets. |
| R1-11 | Minor | Naive (#9) / Hostile (#9) | YAML frontmatter validator edge cases (tabs, nested dup keys, empty `>`/`|`, non-string literals, trailing garbage, `''` escapes, inline `#`, `?`/trailing `:`) and §3 vs §8.1 `name === folder`. | Fix | Fully specified all rules and negative test cases in §3 and §8.1. |
| R1-12 | Minor | Skeptic (#6) / Hostile (#12) | Duplicate `smoke.mjs:1632-1639` test bullets and ad-hoc frontmatter checks (`:997`, `:1482`). | Fix | Noted existing coverage and replaced duplicates with `0o777`/`0o1777`/`0o775`/dir-leaf/FIFO tests; marked `:997`/`:1482` superseded. |
| R1-13 | Minor | Hostile (#10, #11) | `HTML-REPORT.md` explicit `securityLevel: "strict"` (CDN/SRI & `preview.mjs` CSP out of fence); token-free `argv` for Forgejo `#16–#18` closure via `fetch`. | Fix | Updated §2, §6.3, and §7. |

- **Round 1 Outcome:** 2 Blockers, 7 Majors, 4 consolidated Minor rows — all fixed autonomously in `docs/specs/pocock-sync-and-hardening.md` (0 `Hand back` items needed). Proceeding to **Round 2** with 3 brand-new isolated readers.

---

## Round 2 (Final Verification Round)

- **Spec Path:** `docs/specs/pocock-sync-and-hardening.md`
- **Reader Status:** `Naive` ran · `Skeptic` ran · `Hostile` ran
- **Round 2 Raw Counts (deduplicated):** **0 Blockers · 4 Majors · 5 consolidated Minor rows** (all unambiguous precision/security defects — fixed directly without spawning Round 3)

### Deduplicated Findings & Triage

| ID | Severity | Source | Summary | Move | Resolution |
| --- | --- | --- | --- | --- | --- |
| R2-01 | Major | Skeptic (#1) / Naive (#1) / Hostile (#1) | Drafted-in-place `fileHasRedisContext` regex had multiple competing variants, `\w*redis\b` quadratic ReDoS, and `\bredis\w*` English false positives (`redisplay`, `redispatch`). | Fix | Replaced with one clean linear regex pair + explicit immediate receiver token rule (`([A-Za-z_$][\w$]*)\s*$`). |
| R2-02 | Major | Skeptic (#2) / Naive (#2) / Hostile (#5) | `unlayered-tailwind-v4-reset` contradicted itself (`comment-masked AND string-masked` before matching `"tailwindcss"`) and lacked per-frame direct-declaration flushing. | Fix | Dropped `"AND string-masked"` (scan comment-masked source outside `{...}`), accumulated direct declarations per stack frame (flushing on `;` and `}`), guarded empty-stack pops, lowercased base selectors, and handled dotted/anonymous `@layer`. |
| R2-03 | Major | Skeptic (#4) / Naive (#4) / Hostile (#2) | `readSync` buffer lacked explicit `MAX_CONFIG_BYTES + 1` allocation, making `total > MAX_CONFIG_BYTES` unreachable. | Fix | Specified `const buf = Buffer.alloc(MAX_CONFIG_BYTES + 1)` explicitly. |
| R2-04 | Major | Hostile (#3) / Naive (#4) | `byo-runner-contract.md` omitted untrusted-owner check outside `$HOME`, overclaimed leaf+parent TOCTOU elimination, skipped mode check on `OS_ROOT_SYMLINKS` target, and lacked `path.isAbsolute(HOME)` at `:103` and `:198`. | Fix | Added `uid !== 0 && uid !== CURRENT_UID` outside `$HOME`, qualified `O_NOFOLLOW` as *leaf* symlink-swap TOCTOU, checked mode/owner on `OS_ROOT_SYMLINKS` resolved target, and added `Boolean(HOME) && path.isAbsolute(HOME)` at `:103` and `:198`. |
| R2-05 | Major | Skeptic (#3) / Naive (#3) / Hostile (#4) | `staged` mode `git cat-file --batch` lacked `--batch-check` size pre-filter, `encoding: "buffer"` binary framing, SHA validation, chunking under `MAX_BUFFER`, and `shouldSkipPath(rel, extSet)` reuse. | Fix | Specified SHA validation (`/^[0-9a-f]{40,64}$/i`) + dedupe, `--batch-check` pre-filter in `staged` mode, `encoding: "buffer"` framing, chunking under `MAX_BUFFER`, `new Map()` early returns, parameterized `shouldSkipPath(rel, extSet)`, and `maskJsComments(..., false)` for plain `.js`/`.ts`. |
| R2-06 | Minor | Hostile (#6) / Naive (#5) | YAML frontmatter validator needed `Map`/`Set` keyed by parent path, char-by-char `\"` scanning, blank/`#` line skips, extra plain-scalar leading indicators (`- `, `|`, `>`, `'`, `"`, `:`), and full non-string literal set. | Fix | Added all edge cases cleanly to §3. |
| R2-07 | Minor | Hostile (#7) / Skeptic (#5) | `FROM pragma_foreign_key_check` needed optional schema prefix; Pattern 17 needed parsed `URL` + raw `urlPath` check before `new URL()` normalization. | Fix | Updated both in §5.2 and §6.2. |
| R2-08 | Minor | Hostile (#8) / Naive (#6) / Skeptic (#6) | Expanded `code-review` untracked secret exclusions + `256 KiB` cap + `--end-of-options`; specified exact `setup-matt-pocock-skills` / `domain-modeling` / `LICENSE:25` details; confirmed trusted Forgejo host resolution. | Fix | Updated §2 and §6.3. |

### Final Verdict

- **Status:** **Pass.**
- **Spec SHA-256:** `20fbc2d35e0ca5091a4c7fb960274e91bc2a5618f0c32bff17673994a9b58ee8`
- **Follow-Up Issues Filed:** None (all Round 2 Majors and Minors resolved cleanly in-spec before handoff; pre-existing `preview.mjs` CDN/SRI & CSP stays explicitly out of fence).
- **Files Modified in Touchpoint 2:**
  - `docs/specs/pocock-sync-and-hardening.md` — Applied Round 1 (R1-01..R1-13) and Round 2 (R2-01..R2-08) fixes.
  - `docs/specs/pocock-sync-and-hardening.stranger-read-report.md` — Created and closed at Round 2 Pass.
