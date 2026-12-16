# Spec: Database & Persistence Engineering Standards (`database-standards`) & Deterministic DB Hygiene Gate

## 1. Purpose & Fence

**What this feature IS:**
1. A single, token-efficient, modular skill pack (`skills/database-standards/`) combining Hard No-Go bans, a Hard Failures vs. Non-Blocking (`review-followup`) rubric, a concise core persistence floor (`database/idiomatic-database.md`), and prefix-indexed rule files (`sqlite-`, `pg-`, `redis-`, `sync-`) so agents load only the persistence engine(s) touched by a diff.
2. A zero-dependency Node 20+ deterministic static gate (`scripts/db-hygiene-check.mjs`) mirroring `scripts/ui-slop-check.mjs` that catches near-zero-false-positive persistence/migration/cache footguns with SQLite vs. PostgreSQL dialect disambiguation.
3. Surface-scoped trigger hooks across `grill-with-docs`, `goldfish`, `implement`, `implement-spec`, `code-review`, `grill-with-senju`, `install-senju.sh`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc`, `README.md`, `skills/README.md`, `skills/rust-best-practices/rust/rules/serde-deny-unknown-fields.md`, `skills/rust-best-practices/rust/rules/serde-default-compat.md`, and `smoke.mjs`.

**What this feature is NOT (Out of Scope):**
- Not a full SQL AST parser, query planner, or ORM code generator.
- Not a replacement for `skills/security-standards/SKILL.md` (which remains authoritative for SQL injection sanitization/boundaries, TLS, secret storage, and ACL design) or language packs (`rust-best-practices`, `typescript-best-practices`).
- Not repo-specific database schemas, migrations, or product-repo fixes (downstream repos keep their own repo-specific rules locally).
- Not a runtime database client, migration runner, or backup daemon.

---

## 2. Skill Architecture (`skills/database-standards/`)

Both the standards rubric (Touchpoint 1 / Goldfish / `code-review` Hard Failures vs. Non-Blocking split) and the targeted best-practice rules live in **one** skill directory (adding 1 skill entry to the catalog: `36 -> 37` total, `19 -> 20` local):

```text
skills/database-standards/
├── SKILL.md
└── database/
    ├── idiomatic-database.md
    ├── rules/
    │   ├── sqlite-pragmas-wal.md
    │   ├── sqlite-migrations-backup.md
    │   ├── sqlite-local-first-sync.md
    │   ├── pg-zero-downtime-ddl.md
    │   ├── pg-pooling-multitenancy.md
    │   ├── pg-append-only-bloat.md
    │   ├── redis-ephemeral-ttl.md
    │   ├── redis-blocking-atomic.md
    │   ├── sync-outbox-lifecycle.md
    │   ├── sync-poison-quarantine.md
    │   └── sync-serde-schema-backup.md
    └── restricted/
        ├── sqlite-banned-patterns.md
        ├── pg-banned-patterns.md
        ├── redis-banned-patterns.md
        └── sync-banned-patterns.md
```

### 2.1 `skills/database-standards/SKILL.md` Contract
- **YAML Frontmatter:** `name: database-standards`, concise `description` summarizing trigger surfaces (SQLite, PostgreSQL, Redis, migrations, sync logs, outbox/queues, backup/restore, persisted/synced serialization models) and key Hard No-Go bans.
- **Load Order & `checkPack` Contract:**
  1. Always read `database/idiomatic-database.md` first (core floor).
  2. Open **only** the matching prefix files under `database/rules/` (`sqlite-`, `pg-`, `redis-`, `sync-`). Do not list the directory.
  3. Both `SKILL.md` and `database/idiomatic-database.md` **must** state verbatim: do not open `database/restricted/` `"unless the user explicitly asks for that file"` (matching `smoke.mjs` `checkPack()`).
  4. Precedence: **Hard No-Go bans** > `database/idiomatic-database.md` > `database/rules/*.md`. Repo ADRs win only when stricter; nothing lifts a Hard No-Go ban.
- **Sibling Handoff Boundaries:**
  - Parameterized-query / SQLi boundaries, TLS, credential storage, secret redaction, and symlink/archive security belong to `skills/security-standards/SKILL.md`.
  - Rust `unsafe`/`.unwrap()` bans and general config/API DTO `serde` hygiene belong to `skills/rust-best-practices/SKILL.md` (where `serde-deny-unknown-fields.md` applies to strict config/API boundaries; `database-standards` owns **versioned persisted/synced wire records** and JSON `null`-vs-missing persistence semantics, cross-linked from `serde-deny-unknown-fields.md` and `serde-default-compat.md`).
  - TypeScript `any`/type-override bans and TypeScript tri-state patch unions (`narrow-tristate-tagged-union.md`) belong to `skills/typescript-best-practices/SKILL.md` (cross-linked from `sync-serde-schema-backup.md` for TypeScript patch/wire types).
  - Desktop OS file-watcher / WebKitGTK / WebView2 quirks belong to `skills/desktop-os-nuances/SKILL.md`.
- **10 Hard No-Go Bans (Always Fail Review):**
  1. **SQLite durability & live-copy corruption:** No `PRAGMA synchronous = OFF|0`, no `PRAGMA journal_mode = OFF|MEMORY` on persistent DBs, and no naive OS file copy (`cp`/`fs.copyFile`/`std::fs::copy`) of a live WAL database (use `VACUUM INTO` or Online Backup API).
  2. **SQLite foreign-key & lock traps:** No omitting per-connection `PRAGMA foreign_keys = ON`, no toggling `PRAGMA foreign_keys` inside an active transaction (silent no-op), no leaving `foreign_keys = OFF` on table-rebuild error paths, and no `busy_timeout = 0` or `BEGIN DEFERRED` write upgrades under contention (`BEGIN IMMEDIATE` required).
  3. **SQLite synced natural-key `UNIQUE`:** No hard `UNIQUE` constraints on mutable/user-entered natural keys in offline-synced tables (use surrogate UUID/ULID PKs + deterministic conflict resolution/tombstones).
  4. **PostgreSQL blocking DDL & rewrites:** No non-`CONCURRENTLY` `CREATE/DROP INDEX` on live tables, no `ADD CONSTRAINT` (`CHECK`/`FOREIGN KEY`) without `NOT VALID`, no `ALTER TABLE` without a non-zero `SET lock_timeout`, no volatile `ADD COLUMN ... DEFAULT` (`gen_random_uuid()`, `random()`, `clock_timestamp()`), and no same-release `DROP COLUMN`/`DROP TABLE` breaking rolling deploys.
  5. **PostgreSQL PgBouncer & multi-tenant leaks:** No session-scoped `SET`, `LISTEN`, SQL `PREPARE`, or session `pg_advisory_lock` under PgBouncer transaction pooling (use `SET LOCAL` and `pg_advisory_xact_lock`); no missing tenant scoping or session-level tenant context when RLS/multi-tenancy is active.
  6. **Unbounded deletes & hot-table log bloat:** No unqualified `DELETE`/`UPDATE` without `WHERE` in runtime paths, and no mixing unbounded high-churn append-only audit/sync logs into hot OLTP tables without partitioning/retention. *(Query row/response-size caps remain owned by `skills/security-standards/SKILL.md`.)*
  7. **Redis durability & event-loop blocking:** Never treat Redis as sole source of truth for durable user/business data; no `KEYS *`, `FLUSHALL`/`FLUSHDB`, or unbounded `LRANGE 0 -1` on production request paths; no cache writes without explicit TTL when eviction relies on `volatile-*`.
  8. **Redis non-atomic coordination & outage cascades:** No non-atomic `GET -> check -> SET/INCR -> EXPIRE` for locks or rate limits (use `SET key token NX PX ms` + Lua compare-and-delete, or Lua/`EVALSHA`), and no uncaught Redis connection/timeout errors crashing the app instead of explicit fallback/circuit-breaking.
  9. **Outbox/Queue race & zombie-send bugs:** No updating outbox rows by `id` alone after network I/O (require OCC `WHERE id = :id AND status = 'sending' AND worker_id = :w AND epoch = :e`), and no user Cancel racing `status = 'sending'` without a `cancel_requested` / state guard.
  10. **Poison-pill leaks, persisted serde `null` mangling & unsafe restores:** Never advance cursors past integrity/auth/decrypt failures (fail closed & halt); never store or log raw payload bodies in poison-pill quarantine (metadata only + auto-clear when superseded); never use bare `#[serde(default)]` where explicit JSON `null` must be distinguished from missing fields or `#[serde(deny_unknown_fields)]` on versioned persisted/synced wire types; never wipe live user DBs before staging and verifying a restore.
- **Hard Failures vs. Non-Blocking (`review-followup`) Split:**
  - **Hard Failures (fix in single pass):** Any Hard No-Go breach above, missing transaction boundaries for multi-step writes, WAL checkpoint starvation (holding read transactions open across network/UI I/O), missing pre-migration snapshot/`PRAGMA foreign_key_check` on destructive SQLite table rebuilds, or unverified `db-hygiene-check.mjs` hard violations.
  - **Non-Blocking (`review-followup`):** Missing `PRAGMA optimize`, unnecessary `AUTOINCREMENT`, legacy non-`STRICT` tables not touched by the diff, missing covering indexes on low-churn FKs, per-table autovacuum scale tuning, `DEL` → `UNLINK` / `EVAL` → `EVALSHA` micro-optimizations, and telemetry metrics.

### 2.2 `database/idiomatic-database.md` & Rule Files
- `database/idiomatic-database.md` (<= 40 lines): universal persistence floor across SQLite, Postgres, Redis, and cross-store sync/outbox/serde.
- 11 focused rule files under `database/rules/` (`sqlite-*`, `pg-*`, `redis-*`, `sync-*`), each concise (~40–70 lines). Ownership boundaries are non-overlapping:
  - `sqlite-migrations-backup.md` owns SQLite-specific `VACUUM INTO` / Online Backup API snapshot mechanics and 12-step table rebuilds.
  - `sync-serde-schema-backup.md` owns cross-store staged restore verification drills (stage → verify integrity/migrations/counts → atomic swap), persisted serde `null`-vs-missing handling, and schema evolution (cross-referencing `sqlite-migrations-backup.md` for SQLite snapshot mechanics).
- 4 banned-example files under `database/restricted/` (`sqlite-banned-patterns.md`, `pg-banned-patterns.md`, `redis-banned-patterns.md`, `sync-banned-patterns.md`), excluded from normal lookup.

---

## 3. Deterministic DB Hygiene Gate (`scripts/db-hygiene-check.mjs`)

### 3.1 CLI, Git Retrieval, Bounds & Output Contract (Aligned with `scripts/ui-slop-check.mjs`)
- **Runtime:** Zero-dependency Node 20+ ESM (`#!/usr/bin/env node`), executable (`0755`). All git invocations use `execFileSync("git", args, { cwd, shell: false, maxBuffer: MAX_BUFFER })` — never shell interpolation.
- **Resource Bounds:** `MAX_FILE_BYTES = 2 * 1024 * 1024` (2 MiB), `MAX_BUFFER = 64 * 1024 * 1024` (64 MiB), `MAX_WALK_DEPTH = 32`, `MAX_CONFIG_BYTES = 64 * 1024` (64 KiB), `MAX_IGNORE_PATHS = 256`. Skip binary buffers (any NUL byte in the first 8 KiB) and files exceeding `MAX_FILE_BYTES`.
- **Usage:**
  `node scripts/db-hygiene-check.mjs [--repo <dir>] [--full-tree | --staged | --diff <ref>] [--json] [--help | -h]`
  - Reject leading `-` on `--repo <dir>` and `--diff <ref>` values (fail closed `exit 2` against CLI flag injection).
  - Resolve `canonicalRepo = fs.realpathSync(repoRoot)` (with `/` root guard) before all containment checks so symlinked repo parents (e.g., `/var` → `/private/var`) do not false-fail.
  - **Default mode (`mode: "working-tree"`):** Requires a git repo (exit `2` if not a git repo); scans changed (staged + unstaged) + untracked non-ignored files on disk (with `lstatSync` + containment checks). Handles `HEAD`-less repos gracefully (all tracked/untracked files treated as new).
  - **`--staged` (`mode: "staged"`):** Requires a git repo (`exit 2` otherwise). Reads index entries via `git --literal-pathspecs ls-files -s -z` (skipping mode `120000` symlinks and `160000` gitlinks), checks blob size via `git cat-file -s <sha>`, and reads blobs via `git cat-file blob <sha>` (preserving bracketed paths like `[id]`).
  - **`--diff <ref>` (`mode: "diff"`):** Requires a git repo (`exit 2` otherwise). Validates `<ref>` via `git rev-parse --verify --end-of-options <ref>^{commit}` (fail closed `exit 2` on bad/non-commit ref), lists added/copied/modified/renamed files via `git diff --name-only --diff-filter=ACMR -z <ref>...HEAD` (three-dot merge-base), and reads `HEAD` blobs via `git ls-tree -r -l -z HEAD` + `git cat-file blob <sha>` (skipping `120000` symlinks, `160000` submodules, and blobs `> MAX_FILE_BYTES`).
  - **`--full-tree` (`mode: "full-tree"`):** Works in both git and non-git directories; in git repos uses `git ls-files -z --cached --others --exclude-standard` + per-segment `lstatSync`/realpath containment (respecting `.gitignore`, matching `ui-slop-check.mjs`), and in non-git directories walks disk up to `MAX_WALK_DEPTH` with per-segment `lstatSync` + realpath containment. Always respects skip dirs (`node_modules`, `.git`, `dist`, `build`, `target`, `.next`, `.nuxt`, `coverage`, `vendor`, `.scratch`) and skips repo-root `skills/` while **still scanning** nested `src/skills/`. Skip dirs and repo-root `skills/` exclusion apply across **all** modes (`working-tree`, `staged`, `diff`, `full-tree`).
- **Exit codes:**
  - `0`: clean (0 hard violations; warnings may be present).
  - `1`: 1+ hard violations found (fail closed).
  - `2`: invalid CLI flags, bad/non-commit git ref, missing/unreadable repo, non-git repo in git-only modes, or invalid/symlinked `.senju-db-check.json`.
- **Output:**
  - **Text mode (mirrors `ui-slop-check.mjs`):**
    - Per finding: `FAIL  [${f.rule}] ${f.file}:${f.line} — ${f.message}` and `WARN  [${w.rule}] ${w.file}:${w.line} — ${w.message}`.
    - Summary line: `db-hygiene-check: <N> file(s) scanned, <H> hard violation(s), <W> warning(s)`.
    - Violation `message` strings are **static rule descriptions only** — never echo raw matched SQL/code lines (which may contain literals or PII).
  - **`--json` mode:**
    `{ "ok": boolean, "mode": "working-tree"|"staged"|"diff"|"full-tree", "dialect": "sqlite"|"postgres"|"both"|"auto", "scannedFiles": number, "hardViolations": [{ "rule": string, "file": string, "line": number, "message": string }], "warnings": [{ "rule": string, "file": string, "line": number, "message": string }] }`.
    - `"dialect"` reports the configured dialect (`"sqlite"`, `"postgres"`, `"both"`) when set in `.senju-db-check.json`, or `"auto"` when auto-detecting.
  - **Path redaction:** Redact `os.homedir()` plus generic `/home/<user>/`, `/Users/<user>/`, and `C:\Users\<user>\` patterns in all stdout/stderr output (matching `scripts/ui-slop-check.mjs`).

### 3.2 Configuration Contract (`.senju-db-check.json`)
- Optional file at repo root.
- **Fail-closed validation (exit `2`):**
  - Inspected with `fs.lstatSync` + realpath containment (`canonicalTarget.startsWith(canonicalRepo + path.sep)`) before reading; symlinks fail closed (`exit 2`).
  - Size must be `<= MAX_CONFIG_BYTES` (64 KiB).
  - Must parse as a plain JSON object; inspect `Object.getOwnPropertyNames(parsed)` and reject `__proto__`, `constructor`, `prototype`, or any unknown key.
  - Allowed keys only:
    - `ignorePaths`: optional array of `<= MAX_IGNORE_PATHS` (256) non-empty relative **path prefixes** (exact file or directory prefix: `rel === ign || rel.startsWith(ign + "/")`, matching `ui-slop-check.mjs` — **no globs**, preventing ReDoS and matcher divergence). Reject absolute paths, backslashes, NUL bytes, or `..` segments.
    - `dialect`: optional enum `"sqlite" | "postgres" | "both"`.

### 3.3 SQL Dialect Disambiguation Algorithm
1. If `.senju-db-check.json` sets `"dialect"` (`"sqlite"`, `"postgres"`, or `"both"`), use that exact setting across both `.sql` and code files (`"sqlite"` disables all `pg-*` rules; `"postgres"` disables all `sqlite-*` rules).
2. Otherwise (`"dialect": "auto"`):
   - **Repo signals** (inspected once from root manifests `Cargo.toml`, `package.json`, `pyproject.toml`, `requirements.txt`, `go.mod`, `prisma/schema.prisma`, `drizzle.config.ts`, `drizzle.config.js`, `drizzle.config.mjs`, `drizzle.config.cjs`, `drizzle.config.json`):
     - In `working-tree` and `full-tree` modes, read manifests from disk with per-segment `lstatSync` + containment and `MAX_FILE_BYTES` cap (skipping symlinked, escaping, oversized, or unparseable manifests without failing the run — dialect detection is advisory; `.senju-db-check.json` remains strict fail-closed `exit 2`). In `staged` and `diff` modes, read root manifests from the corresponding git index or `HEAD` blob (skipping `120000`/`160000`/oversized) so dialect detection matches the scanned snapshot.
     - For `package.json`: parse JSON and inspect dependency keys in `dependencies`, `devDependencies`, `optionalDependencies`, `peerDependencies` (exact keys `"pg"`, `"postgres"`, `"@neondatabase/serverless"`, `"better-sqlite3"`, `"sqlite3"`, `"@libsql/client"` — never raw substring `"pg"`, which matches `jpg`/`png`/`svg`).
     - For `Cargo.toml` / `pyproject.toml` / `requirements.txt` / `go.mod` / Prisma / Drizzle: match crate/package/provider/dialect names (`\brusqlite\b`, `\blibsql\b`, `\b(?:aio|py)?sqlite\d*\b`, `\btokio-postgres\b`, `\bpostgres\b`, `\bpgx\b`, `\bpsycopg\d*(?:-binary)?\b`, `\basyncpg\b`, `github\.com/jackc/pgx`, `github\.com/lib/pq`, `provider\s*=\s*"sqlite"`, `provider\s*=\s*"postgres(?:ql)?"`, `dialect\s*:\s*['"](?:postgresql|sqlite|turso)['"]`).
   - **Per-`.sql` file signals** (comment-stripped, case-insensitive):
     - `fileHasSqlite`: `\bPRAGMA\b`, `\bAUTOINCREMENT\b`, `\bWITHOUT\s+ROWID\b`, or a table-closing `)\s*(?:WITHOUT\s+ROWID\s*,\s*)?STRICT\s*;` (scoped to the end of `CREATE TABLE` after the balanced column-list `)` so `VARCHAR(10), strict BOOLEAN` and PG `INTO STRICT` / `FUNCTION ... STRICT` never collide).
     - `fileHasPostgres`: `\bTIMESTAMPTZ\b`, `\bJSONB\b`, `\b(BIG|SMALL)?SERIAL\b`, `\bCREATE\s+EXTENSION\b`, `\bCONCURRENTLY\b`, `\bpg_advisory_`, `\block_timeout\b`, `\bFORCE\s+ROW\s+LEVEL\s+SECURITY\b`.
   - **Effective dialect for a `.sql` file:**
     - **Universal SQL rules** (`sql-unqualified-delete`) run on all non-test `.sql` files.
     - **SQLite rules** run when `fileHasSqlite` OR (`repoHasSqlite` and not `fileHasPostgres`).
     - **PostgreSQL DDL rules** run ONLY when `fileHasPostgres` OR (`repoHasPostgres` and not `repoHasSqlite` and not `fileHasSqlite`). Never run PG-only DDL rules on SQLite-only files/repos.
   - **Effective dialect for non-`.sql` code files:**
     - `sqlite-*` (`PRAGMA ...`) and `pg-session-advisory-lock` (`pg_advisory_lock(`) are syntactically unambiguous, so under `"auto"` they run on all non-test code files (and are disabled only when `.senju-db-check.json` explicitly sets the opposite single dialect).
   - **Same-file identifier normalization & initial/baseline PG migration exemption:**
     - Normalize table/index identifiers created in the same `.sql` file by stripping `TEMP`/`TEMPORARY`/`UNLOGGED`/`IF NOT EXISTS`, dropping optional schema prefix (e.g., `public.`), stripping surrounding double quotes, and lowercasing.
     - A `.sql` file is a **baseline PG migration** (exempt from `pg-index-not-concurrent`, `pg-constraint-not-valid`, `pg-alter-no-lock-timeout`, and `pg-volatile-default` on same-file tables) when its basename matches `/^(0000|0001|001|01|init)[_-]|[_-]init\.sql$|^V1__.*\.sql$/i` AND its comment-stripped body contains no `ALTER TABLE`, `DROP TABLE`, or `TRUNCATE` targeting tables not created in that same file (allowing `CREATE TABLE`, `CREATE INDEX`, `CREATE EXTENSION`, `CREATE TYPE`, `CREATE SCHEMA`, `CREATE FUNCTION`, `BEGIN`, `COMMIT`). `pg-destructive-ddl` still applies to pre-existing tables, `VACUUM FULL`, and `CLUSTER`, while exempting `DROP TABLE` / `TRUNCATE` on tables created in that same file (e.g., `CREATE TEMP TABLE tmp ...; DROP TABLE tmp;`).

### 3.4 Comment Masking, Test Exclusions & Rule Catalog
- **Extension-aware, string-literal-aware comment masking** (preserving newlines so line numbers stay exact):
  - `.sql`: mask `-- ...` and `/* ... */` outside single-quoted (`'...'`, `''`) and dollar-quoted (`$$...$$` and tagged `$tag$...$tag$` where `tag` matches `[A-Za-z_][A-Za-z0-9_]*`) literals, while recording lines that carry the inline pragma `-- db-hygiene:allow-destructive`.
  - `.rs`, `.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.go`: mask `// ...` and `/* ... */` outside string/template/raw-string literals (in `.rs`, distinguish lifetime tokens like `'a` from char literals `'x'`/`'\n'` so `'a` never opens a string state; `--` is **never** treated as a comment in code files so `i--` cannot bypass).
  - `.py`: mask `# ...` outside single/double/triple-quoted string literals.
- **Test, fixture & self-scanner exclusions:**
  - Excluded across **all** Hard Violation and Warning rules: filenames matching `*.test.*` or `*.spec.*`, any path containing a directory segment `__tests__`, `tests`, `fixtures`, or `testdata` (at any depth), repo-root `smoke.mjs` (`rel === "smoke.mjs"`), and `scripts/db-hygiene-check.mjs` (`rel === "scripts/db-hygiene-check.mjs"`).
- **Escape hatch (`-- db-hygiene:allow-destructive`):**
  - Applies **only** when placed on `stmtLine` (same line) or `stmtLine - 1` (immediately preceding line, no blank lines between) of the offending statement (never file-wide).
  - Allowed **only** on `sql-unqualified-delete` and `pg-destructive-ddl` (`DROP TABLE`, `TRUNCATE`, `VACUUM FULL`, `CLUSTER`). Never silences `sqlite-sync-off`, `sqlite-journal-off`, `sqlite-ignore-check`, `sqlite-fk-off-unrestored`, `pg-index-not-concurrent`, `pg-constraint-not-valid`, `pg-alter-no-lock-timeout`, `pg-volatile-default`, `pg-session-advisory-lock`, or `redis-blocking-cmd`.
- **Linear statement & action-clause parsing for `.sql`:** Split comment-masked `.sql` linearly on depth-0 `;` outside quotes into statements, and split `ALTER TABLE` action lists linearly on depth-0 `,` (tracking balanced parentheses `()` and quotes) so multi-action `ALTER TABLE` statements, composite FKs (`FOREIGN KEY (a, b)`), and `CHECK (x IN ('a', 'b'))` are evaluated per action in strictly `O(n)` time with zero polynomial regex backtracking.
- **Scanned extensions:** `.sql`, `.rs`, `.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.py`, `.go`. All SQL patterns match case-insensitively (`/i`).

**Hard Violations (exit `1`):**
| Rule ID | Surface | Linear Detection Contract (case-insensitive) | Escape Hatch |
| --- | --- | --- | --- |
| `sqlite-sync-off` | SQLite `.sql`, code | `PRAGMA\s+(?:[\w"`]+\.)?synchronous\s*(?:=\|\()\s*['"]?(?:OFF\|0)['"]?` | None |
| `sqlite-journal-off` | SQLite `.sql`, code | `PRAGMA\s+(?:[\w"`]+\.)?journal_mode\s*(?:=\|\()\s*['"]?(?:OFF\|MEMORY)['"]?` | None |
| `sqlite-ignore-check` | SQLite `.sql`, code | `PRAGMA\s+(?:[\w"`]+\.)?(?:ignore_check_constraints\|legacy_alter_table)\s*(?:=\|\()\s*['"]?(?:ON\|1\|TRUE\|YES)['"]?` | None |
| `sqlite-fk-off-unrestored` | SQLite `.sql`, code | Every `PRAGMA ... foreign_keys` set to `OFF\|0\|FALSE\|NO` requires **both** (a) a subsequent `PRAGMA ... foreign_keys` set to `ON\|1\|TRUE\|YES` appearing later in the same file (`lastOnOffset > offOffset`) **and** (b) `PRAGMA ... foreign_key_check` appearing in the same file (`!(hasOnAfterOff && hasFkCheck)`) | None |
| `sql-unqualified-delete` | `.sql` | Statement starting with `DELETE\s+FROM\s+(?:ONLY\s+)?(?:"[^"]+"\|`[^`]+`\|[\w.]+)(?:\s+(?:AS\s+)?[\w"]+)?` that has no `WHERE\b` clause before `RETURNING\b`, `;`, or EOF | `stmtLine` / `stmtLine - 1` `-- db-hygiene:allow-destructive` |
| `pg-index-not-concurrent` | PG non-baseline `.sql` | Statement starting with `CREATE\s+(?:UNIQUE\s+)?INDEX\b` missing `CONCURRENTLY` on a normalized table not created in the same file; OR `DROP\s+INDEX\b` missing `CONCURRENTLY` for a normalized index name not created in the same file | None |
| `pg-constraint-not-valid` | PG non-baseline `.sql` | For each depth-0 `,`-separated action clause inside an `ALTER TABLE` statement on a pre-existing table: if the clause starts with `ADD\s+CONSTRAINT\b` and contains `CHECK\b` or `FOREIGN\s+KEY\b` (outside quotes), require `NOT\s+VALID\b` in that same action clause | None |
| `pg-alter-no-lock-timeout` | PG non-baseline `.sql` | Track active `lock_timeout` linearly across statements: `SET [LOCAL] lock_timeout (= \| TO) <val>` activates the guard **only** when `<val>` (stripped of optional matching quotes) parses as a strictly positive numeric duration (rejecting `0`, `00`, `0 ms`, `0s`, `0min`, `0h`, `0d`, `0us`, `DEFAULT`); `RESET lock_timeout` or setting `0`/`DEFAULT` deactivates the guard. Flag any `ALTER TABLE` on a pre-existing table when the guard is inactive | None |
| `pg-volatile-default` | PG non-baseline `.sql` | For each depth-0 `,`-separated action clause inside `ALTER TABLE` (on a pre-existing table): if the clause starts with `ADD\s+(?:COLUMN\s+)?` and contains `DEFAULT\b` followed by `(?:gen_random_uuid\|uuid_generate_v4\|random\|clock_timestamp\|timeofday)\s*\(` (linear per-clause check, zero chained `[^;]*`) | None |
| `pg-destructive-ddl` | PG `.sql` | Statement starting with `DROP\s+TABLE\b` or `TRUNCATE\b` on a table not created in the same file, OR statement starting with `VACUUM\s+FULL\b` or `CLUSTER\b` (statement-start anchored so `CREATE TABLE cluster` and `ALTER TABLE t CLUSTER ON idx` never false-positive) | `stmtLine` / `stmtLine - 1` `-- db-hygiene:allow-destructive` |
| `pg-session-advisory-lock` | PG `.sql`, code | `\bpg_advisory_lock\s*\(` (non-`xact` session lock) | None |
| `redis-blocking-cmd` | Code | Case-insensitive `\.keys\s*\(\s*['"]\*['"]`, `['"]KEYS\s+\*['"]`, `\.(?:flushall\|flushdb)\s*\(`, `['"](?:FLUSHALL\|FLUSHDB)['"]`, `\.lrange\s*\([^,]+,\s*0\s*,\s*-1\s*\)` | None |

**Heuristic Warnings (exit `0` with `WARN` output):**
| Rule ID | Surface | Pattern / Condition |
| --- | --- | --- |
| `sync-deny-unknown-fields` | `.rs` | `#[serde(...deny_unknown_fields...)]` (matching standalone or combined serde attributes) in files containing `schema_version`, `sync_`, or `outbox` |
| `sync-unguarded-outbox-update` | `.sql`, code | `UPDATE\s+\w*outbox\w*\s+SET\b` followed by `WHERE\s+id\s*=` where the `WHERE` predicate (bounded by `;` in `.sql`, or by `;`/closing string quote/backtick in code files — never scanning past the SQL literal into host code) lacks `status`, `worker_id`, `epoch`, or `lease` |

---

## 4. Workflow, Installer & Inventory Integration

1. **`skills/grill-with-docs/SKILL.md`:** Add an auto-scoped **Data & Persistence Boundary** bullet in §2 (alongside Art Direction and Trust & Privacy Boundary) and §3 (emit a `## Data & Persistence Boundary` section in `spec.md` whenever a feature introduces/modifies schemas, migrations, caches, sync logs, or outbox queues; auto-skip for non-DB features).
2. **`skills/goldfish/SKILL.md`:** Update L23 to reference `Pre-Goldfish Handoff Gates`, `skills/database-standards/SKILL.md`, and `skills/security-standards/SKILL.md` without duplicating the inline bullets, and add a conditional persistence audit note for **Skeptic** and **Hostile** when a spec touches databases, migrations, caches, or sync/outbox lifecycles.
3. **`skills/implement/SKILL.md` & `skills/implement-spec/SKILL.md`:** Trigger `database-standards` (loading `idiomatic-database.md` + only matching `rules/` prefix) and `node scripts/db-hygiene-check.mjs` (guarded on `when scripts/db-hygiene-check.mjs exists`, recording the command and result in the commit message matching `ui-slop-check.mjs`) whenever a diff touches `*.sql`, `migrations/`, `prisma/`, `drizzle/`, `schema.*`, or files importing/referencing SQLite/Postgres/Redis/outbox/sync/backup persistence.
4. **`skills/code-review/SKILL.md`:** Add `database-standards` trigger in Step 3 (`*.sql`, `migrations/`, `prisma/`, `drizzle/`, or DB/cache/sync/outbox code), run `node scripts/db-hygiene-check.mjs --diff <fixed-point>` (guarded on `when scripts/db-hygiene-check.mjs exists`, plus default mode for uncommitted WIP changes), and paste the 10 Hard No-Go bans + Hard Failures vs. Non-Blocking split + `idiomatic-database.md` floor into the Standards sub-agent prompt in Step 4.
5. **`skills/grill-with-senju/SKILL.md`:**
   - Touchpoint 1 `Outputs` (L24): include optional `## Data & Persistence Boundary` referencing `skills/database-standards/SKILL.md` when schemas/caches/queues are in scope.
   - Pre-Goldfish Handoff Gates (L36–37): delegate SQLite/persistence/sync checks to `skills/database-standards/SKILL.md` while explicitly **preserving** HTTP-client error-body/retry caps tied to `skills/security-standards/SKILL.md`.
   - Autonomous Build Engine (`implement-spec`, L54) & Touchpoint 3 `Final Review` (L68): reference `skills/database-standards/SKILL.md` and `node scripts/db-hygiene-check.mjs --diff <base>` on persistence diffs when present.
6. **`skills/rust-best-practices/rust/rules/serde-deny-unknown-fields.md` & `serde-default-compat.md`:** Add a 1-line cross-reference noting that versioned persisted/synced wire records and JSON `null`-vs-missing persistence semantics follow `skills/database-standards/database/rules/sync-serde-schema-backup.md`.
7. **`install-senju.sh`:**
   - Add `db-hygiene-check.mjs` to `install_scripts()`.
   - Add `--strict-db-check` flag (mirroring `--strict-ui-check` including `is_same_repo || [ "$STRICT_DB_CHECK" -eq 1 ]` fail-closed parity in `machine_checks()`, warning exit `0` on external `--into` targets unless `--strict-db-check` is passed) and update both usage strings (header `--help` comment + bumping `sed -n '2,18p'` at L70 to `2,19p`, and the CLI parse-error usage string).
   - Add presence check for `$TARGET/scripts/db-hygiene-check.mjs` in `machine_checks()`.
   - Add a 1-line **Database & persistence hygiene gate** bullet to `upsert_agent_rules_block()` (updating `AGENTS.md` and `CLAUDE.md`) and update the static `.cursor/rules/senju-chat.mdc` file identically.
8. **Symlinks & Inventory Docs:**
   - Symlink `skills/database-standards` under `.agents/skills/`, `.claude/skills/`, and `.cursor/skills/` (verified by `./install-senju.sh check`).
   - Update `README.md` (`36` → `37` skills, `19` → `20` Senju/local skills, L78 `"leak-check, UI slop & DB hygiene gates"`, `--strict-db-check` table row, add `database-standards` to `Language & Persistence Quality Floors` row in `Senju Orchestration, Verification & Quality Floors` table, `Built-In Safety & Delivery` bullet, and `db-hygiene-check.mjs` tree entry) and `skills/README.md` (add `database-standards/` row).

---

## 5. Trust & Privacy Boundary

Per `skills/security-standards/SKILL.md`:
- **Config & Symlink Safety:** `scripts/db-hygiene-check.mjs` validates `.senju-db-check.json`, walked directories/files, and root manifests with per-segment `lstatSync` + realpath containment (`canonicalTarget.startsWith(canonicalRepo + path.sep)` with root `/` guard), failing closed (`exit 2`) on symlinked configs and skipping symlinked paths that escape the repo root. Git blob modes skip `120000` symlinks and `160000` submodules.
- **No Injection or ReDoS:** All git calls use `execFileSync` with `shell: false`, reject leading `-` on `--repo` / `--diff <ref>`, and validate `<ref>` via `git rev-parse --verify --end-of-options <ref>^{commit}`. `.senju-db-check.json` rejects `__proto__`/`constructor`/`prototype` keys and uses prefix-only `ignorePaths` (no globs).
- **No Secret / PII / Path Leakage:** Violation messages are static rule descriptions (never echoing raw SQL/code lines). All stdout/stderr redacts `os.homedir()` and cross-platform `/home/<user>/`, `/Users/<user>/`, `C:\Users\<user>\` patterns. `skills/database-standards/` mandates **metadata-only quarantine** (zero raw payload bodies logged or persisted) and fails closed on integrity/auth/decrypt errors.
- **Safe Recovery & Destructive Guards:** Restore drills must stage into an isolated temp DB/path and verify integrity + migrations before atomic swap; `-- db-hygiene:allow-destructive` (same line or immediately preceding comment line only) opts out only `sql-unqualified-delete` and `pg-destructive-ddl` (`DROP TABLE`, `TRUNCATE`, `VACUUM FULL`, `CLUSTER`), never `sqlite-sync-off` or `redis-blocking-cmd`.
- **Zero External Network or Credentials:** `db-hygiene-check.mjs` is 100% offline, zero-dependency, read-only, and contains no hardcoded IPs, tokens, or personal paths.

---

## 6. Verification & Test Plan (`smoke.mjs`)

Extend `smoke.mjs` with a `db-hygiene-check` section (mirroring `ui-slop-check`) testing:
1. **Pack integrity (`checkPack`):** `checkPack("database-standards", "database", 11, 4, ["sqlite-", "pg-", "redis-", "sync-"])`.
2. **SQLite hard violations:** `PRAGMA synchronous = OFF` (including lowercase/schema-qualified), `PRAGMA foreign_keys = OFF` without both subsequent `ON` and `foreign_key_check`, unqualified `DELETE FROM users;` (and `RETURNING id;`).
3. **Dialect isolation:** A SQLite repo (`rusqlite` in `Cargo.toml` + `PRAGMA` in `.sql`) running `CREATE INDEX idx_a ON t(a);` and `ALTER TABLE t ADD COLUMN x TEXT;` exits `0`; a `package.json` containing `"jpg"` / `"svg"` does not trigger PG detection; PG `CREATE FUNCTION ... STRICT` does not trigger SQLite detection.
4. **PostgreSQL hard violations:** A Postgres repo (`"pg"` in `package.json` `dependencies`) running non-`CONCURRENTLY` `CREATE INDEX` / `DROP INDEX`, `ADD CONSTRAINT ... CHECK` without `NOT VALID` (including multi-action `ALTER TABLE`), `ALTER TABLE` without non-zero `lock_timeout` (including `SET lock_timeout = 0` rejection), volatile `DEFAULT gen_random_uuid()`, `pg_advisory_lock(1)`, and `DROP TABLE` / `VACUUM FULL` (fails `1`, passes `0` only with same/preceding-line `-- db-hygiene:allow-destructive`). Initial baseline `0001_init.sql` (including `CREATE EXTENSION` + `CREATE TABLE` + `CREATE INDEX`) exits `0`.
5. **Redis hard violations, comment masking & test exclusion:** `redis.keys("*")` / `redis.flushAll()` fails `1` in `src/cache.ts`, passes `0` in `src/cache.test.ts`; `for (let i=n; i--; ) redis.keys("*");` still fails `1` (proving `--` is not stripped in JS/TS); `# redis.keys("*")` in `.py` passes `0`.
6. **Heuristic warnings:** `#[serde(default, deny_unknown_fields)]` on a `schema_version` sync model emits warning in `--json` while exiting `0`.
7. **Fail-closed config, flag injection & symlink escapes:** Bad JSON, unknown key, `__proto__` key, invalid `dialect`, `..` in `ignorePaths`, symlinked `.senju-db-check.json`, and `--diff --all` exit `2`; sibling-prefix symlink (`/tmp/app-evil`) and repo-root `skills/` skipped while `src/skills/` is scanned.
8. **Git modes:** `--staged` (index blob with `[id]` path) and `--diff HEAD~1` (committed blob).
9. **Installer checks:** `install-senju.sh --into` copies `skills/database-standards/SKILL.md` + `scripts/db-hygiene-check.mjs`, warns (exit `0`) by default on external target DB violations, and fails (exit `1`) with `--strict-db-check`; `./install-senju.sh check` and `node scripts/pre-push-leak-check.mjs` pass.

---

## 7. Ordered Vertical Slices

1. **Slice 1 — Skill Pack (`skills/database-standards/`):** Author `SKILL.md`, `database/idiomatic-database.md`, 11 prefix-indexed `database/rules/*.md` files, and 4 `database/restricted/*.md` files; add `.agents`/`.claude`/`.cursor` symlinks and 1-line cross-references in `skills/rust-best-practices/rust/rules/serde-*.md`.
2. **Slice 2 — Deterministic Gate (`scripts/db-hygiene-check.mjs`):** Implement the zero-dependency scanner with extension-aware comment masking, dialect detection, `.senju-db-check.json` fail-closed validation, `ls-files`/`ls-tree`+`cat-file` git modes, per-segment `lstatSync` containment, and cross-platform home-path redaction.
3. **Slice 3 — Workflow & Installer Integration:** Wire triggers into `grill-with-docs`, `goldfish`, `implement`, `implement-spec`, `code-review`, `grill-with-senju`, `install-senju.sh`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc`, `README.md`, and `skills/README.md`.
4. **Slice 4 — Regression Tests & Full Verification (`smoke.mjs`):** Add `checkPack` and the full `db-hygiene-check` + installer test matrix to `smoke.mjs` and verify `node smoke.mjs`, `./install-senju.sh check`, and `node scripts/pre-push-leak-check.mjs`.
