# Stranger-Read Report: `docs/specs/database-standards.md`

## Round 1

- **Spec:** `docs/specs/database-standards.md`
- **Fence:**
  - **IS:** One modular skill pack (`skills/database-standards/` with `SKILL.md`, `database/idiomatic-database.md`, 11 prefix-indexed `database/rules/*.md`, 4 `database/restricted/*.md`), a zero-dependency Node 20+ static gate (`scripts/db-hygiene-check.mjs`) with SQLite/Postgres dialect disambiguation, workflow/installer/inventory hooks, and `smoke.mjs` tests.
  - **IS NOT:** A full SQL AST parser, a replacement for `security-standards` or language packs, repo-specific schemas/fixes for downstream repos, or a runtime DB client/migration runner.
- **Readers:** Naive (`ok`), Skeptic (`ok`), Hostile (`ok`).

### Deduplicated Findings & Triage

| ID | Severity | Source(s) | Summary | Move |
| --- | --- | --- | --- | --- |
| R1-B1 | **Blocker** | Hostile | `canonicalTarget.startsWith(canonicalRepo)` allows sibling-directory prefix bypass (`/tmp/app-evil`); missing per-segment `lstatSync` on walked paths and root manifests. | **Fix** (autonomous) |
| R1-B2 | **Blocker** | Hostile, Skeptic, Naive | Guaranteed self-failure on `smoke.mjs` (and `scripts/db-hygiene-check.mjs`) because `.mjs` is scanned and test exclusions only mentioned "runtime-only Redis/SQL checks". | **Fix** (autonomous) |
| R1-M1 | **Major** | Hostile, Skeptic, Naive | `git show` diverges from `ui-slop-check.mjs`, risks git CLI flag injection (`--diff <ref>`), and omits `shell: false`, `120000`/`160000` filtering, `MAX_FILE_BYTES`, `MAX_BUFFER`, `MAX_WALK_DEPTH`, binary skip, and non-git exit behavior. | **Fix** (autonomous) |
| R1-M2 | **Major** | Hostile, Skeptic, Naive | `ignorePaths` "glob" semantics undefined and invite ReDoS; missing `__proto__`/`constructor`/`prototype` ban and `MAX_IGNORE_PATHS` cap. | **Fix** (autonomous) |
| R1-M3 | **Major** | Hostile, Naive | Cross-language comment stripping (`--` in JS/TS/Rust/Go breaks `i--`; missing Python `#`; string-literal `"http://..."` corruption). | **Fix** (autonomous) |
| R1-M4 | **Major** | Hostile, Naive | `-- db-hygiene:allow-destructive` scope unspecified (same-line/preceding-line vs file-wide) and §5 omitted `VACUUM FULL`/`CLUSTER` from §3.4. | **Fix** (autonomous) |
| R1-M5 | **Major** | Hostile, Naive | Rule pattern ambiguities: missing `/i`, `sqlite-fk-off-unrestored` boolean/ordering ambiguity, `DROP INDEX` table-tracking impossibility, `lock_timeout = 0` bypass, multi-action `ALTER TABLE`, schema-qualified `PRAGMA`, `DELETE ... RETURNING`, combined `#[serde(..., deny_unknown_fields)]`. | **Fix** (autonomous) |
| R1-M6 | **Major** | Hostile, Skeptic, Naive | `--json` schema (`scannedFiles`, item shape, `mode`, `dialect`), `FAIL`/`WARN` text format, code-file dialect gating, `"pg"` substring FP in `package.json`, SQLite `STRICT` vs PG `STRICT`, and baseline migration filename/body rules. | **Fix** (autonomous) |
| R1-M7 | **Major** | Skeptic | Potential split authority with `skills/rust-best-practices/rust/rules/serde-deny-unknown-fields.md` and `serde-default-compat.md`. | **Fix** (autonomous) |
| R1-M8 | **Major** | Skeptic, Naive | Missing `checkPack` contract phrase (`"unless the user explicitly asks for that file"`) and `smoke.mjs` `checkPack(...)` call; clarify backup split between `sqlite-migrations-backup.md` and `sync-serde-schema-backup.md`. | **Fix** (autonomous) |
| R1-M9 | **Major** | Skeptic | Unreconciled existing inline SQLite/sync checks in `grill-with-senju/SKILL.md:36-37` & `goldfish/SKILL.md:23`; missing Touchpoint 1/3 hooks and exact `implement`/`implement-spec` extension triggers. | **Fix** (autonomous) |
| R1-m1 | **Minor** | Skeptic | Add `README.md` table + safety bullet updates and note `.cursor/rules/senju-chat.mdc` is static. | **Fix** (autonomous) |
| R1-m2 | **Minor** | Hostile, Naive | Specify `is_same_repo \|\| [ "$STRICT_DB_CHECK" -eq 1 ]` parity and both usage strings in `install-senju.sh`. | **Fix** (autonomous) |
| R1-m3 | **Minor** | Hostile | Guard `code-review` `db-hygiene-check.mjs` invocation on script existence + default mode for WIP changes. | **Fix** (autonomous) |
| R1-m4 | **Minor** | Hostile | Specify static rule messages (never echo raw SQL/code lines) and cross-platform home-path redaction. | **Fix** (autonomous) |

- **Round 1 Verdict:** **Fail** (2 Blockers, 9 Majors, 4 Minors — all resolved autonomously in `docs/specs/database-standards.md`, 0 Hand-back items). Proceeding to **Round 2** verification.

---

## Round 2 (Final Verification)

- **Spec:** `docs/specs/database-standards.md`
- **Readers:** Naive (`ok`), Skeptic (`ok`), Hostile (`ok`).
- **Spec Hygiene Gate:** Clean (zero process residue, zero open working-rules sections).

### Deduplicated Findings & Triage

| ID | Severity | Source(s) | Summary | Move |
| --- | --- | --- | --- | --- |
| R2-B1 | **Blocker** | Hostile, Naive | `pg-alter-no-lock-timeout` negative lookahead had a backtracking bug on quoted `'0'`/`'0ms'`, missed `TO`/`DEFAULT`/`RESET`, and did not track active `lock_timeout` in statement order. | **Fix** (autonomous) |
| R2-M1 | **Major** | Hostile | `pg-volatile-default` chained `[^;]*` quantifiers created polynomial ReDoS (`O(n^3)`) and false-positived across multi-action commas. | **Fix** (autonomous) |
| R2-M2 | **Major** | Hostile, Naive | `pg-constraint-not-valid` `[^,;]*` broke on composite FKs and `CHECK (... IN (a, b))` containing inner commas; requires parenthesis-balanced depth-0 comma action splitting. | **Fix** (autonomous) |
| R2-M3 | **Major** | Hostile, Naive | Root manifest dialect detection lacked a byte cap, exact `drizzle.config.{ts,js,mjs,cjs,json}` enumeration, `psycopg2`/`aiosqlite` package tokens, fail-open clarity, and index/`HEAD` blob parity in `--staged`/`--diff`. | **Fix** (autonomous) |
| R2-M4 | **Major** | Hostile, Naive | Unanchored `CLUSTER\b` collided with table/column names and `ALTER TABLE ... CLUSTER ON`; baseline exemption scope conflicted between §3.3 (3 rules) and §3.4 (5 rules); missing table/index identifier normalization. | **Fix** (autonomous) |
| R2-M5 | **Major** | Hostile, Naive | Comment masking omitted tagged PG dollar-quotes (`$tag$...$tag$`) and Rust lifetime `'a` disambiguation; escape-hatch adjacency tightened to `stmtLine`/`stmtLine - 1`; `sql-unqualified-delete` expanded for `ONLY`/aliases/EOF; code-file `sync-unguarded-outbox-update` bounded to SQL string literal. | **Fix** (autonomous) |
| R2-M6 | **Major** | Skeptic | `--full-tree` in git repos now uses `.gitignore`-aware `git ls-files -z --cached --others --exclude-standard` + `coverage` skip dir (matching `ui-slop-check.mjs`). | **Fix** (autonomous) |
| R2-M7 | **Major** | Skeptic | Preserved HTTP-client error-body/retry caps tied to `skills/security-standards/SKILL.md` in `grill-with-senju/SKILL.md:37` while delegating SQLite/persistence/sync checks to `skills/database-standards/SKILL.md`. | **Fix** (autonomous) |
| R2-m1 | **Minor** | Skeptic, Naive, Hostile | Cross-linked `narrow-tristate-tagged-union.md` for TS tri-state patches; added script-existence guard + commit evidence in `implement`/`implement-spec`; noted `install-senju.sh:70` `sed -n '2,19p'`, `README.md:78` + table row placement, `canonicalRepo = fs.realpathSync(repoRoot)`, `STRICT` table-end scoping, SQLite `FALSE`/`NO`/`TRUE`/`YES` synonyms, and exact path-segment test exclusion scope. | **Fix** (autonomous) |

### Fixes Applied to `docs/specs/database-standards.md`
- Replaced backtracking `pg-alter-no-lock-timeout` regex and chained `pg-volatile-default` regex with strictly linear statement + depth-0 parenthesis-balanced action-clause parsing (`§3.4`).
- Updated `pg-constraint-not-valid` to evaluate depth-0 `,`-separated `ALTER TABLE` action clauses (`§3.4`).
- Added root manifest byte cap (`MAX_FILE_BYTES`), exact `drizzle.config.{ts,js,mjs,cjs,json}` list, `psycopg2`/`aiosqlite`/Drizzle dialect patterns, and index/`HEAD` blob reads in `--staged`/`--diff` (`§3.3`).
- Anchored `CLUSTER` to statement start, aligned baseline PG exemption with same-file `DROP TABLE`/`TRUNCATE` normalization, added tagged `$tag$...$tag$` dollar-quotes + Rust `'a` lifetime handling, pinned `-- db-hygiene:allow-destructive` to `stmtLine` / `stmtLine - 1`, and bounded code-file outbox `WHERE` scanning (`§3.3`–`§3.4`).
- Aligned `--full-tree` in git repos to `git ls-files -z --cached --others --exclude-standard` + `coverage` skip dir (`§3.1`), preserved HTTP-client caps in `grill-with-senju/SKILL.md:37` (`§4`), and added `narrow-tristate-tagged-union.md` cross-link + `install-senju.sh` `2,19p` bump (`§2.1`, `§4`).

### Final Verdict
**Pass.**
- **Spec SHA-256:** `f8cbc405535d1654a01d8825ca15cb8e308ee74b244284d370e8750c12904419`
- **Filed `goldfish-followup` issues:** None (all Round 2 findings resolved cleanly in the spec).
