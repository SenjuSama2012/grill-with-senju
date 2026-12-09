# Security, Privacy & Public-Release Engineering Pack (v1.0)

## Summary

Integrate universal, stack-agnostic cybersecurity, privacy hygiene, and clean-history public release engineering across the entire Grill with Senju skill pack, ship a zero-dependency automated pre-push leak gate (`scripts/pre-push-leak-check.mjs`), eliminate all hardcoded homelab/personal defaults from the kit, and dogfood the complete pipeline to sanitize `grill-with-senju` itself for both Forgejo and public GitHub distribution.

## Fence (In Scope vs. Out of Scope)

**In scope:**
- Two new modular skills: `skills/security-standards/SKILL.md` and `skills/public-release/SKILL.md`.
- One zero-dependency Node script: `scripts/pre-push-leak-check.mjs` (default staged/unpushed-commit mode, `--full-tree` mode, commit-message scan, optional `--check-identity`, untracked personal denylist, redacted previews, `leak-check:ignore`).
- Targeted security, redaction, and zero-hardcode Forgejo hooks across existing skills (`grill-with-senju`, `grill-with-docs`, `goldfish`, `implement`, `implement-spec`, `code-review`, `commit-push-pr`, `pr`, `issue-runner`, `setup-matt-pocock-skills`).
- `install-senju.sh` updates: copy `scripts/pre-push-leak-check.mjs` into target repos, zero-hardcode Forgejo host resolution, `curl -K -` stdin token passing, synced cross-agent rules (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc`), and `--full-tree` leak gate inside `machine_checks`.
- Defense-in-depth hardening in `skills/grill-with-ui/server.mjs` (per-UID `/tmp` fallback with `lstatSync` symlink check, `0o700` session root/session directory permissions, `X-Content-Type-Options: nosniff`, strict CSP header on `page.html`).
- Automated `smoke.mjs` test coverage for `scripts/pre-push-leak-check.mjs` and the `server.mjs` security headers.
- Full sanitization of all tracked `grill-with-senju` files (removing hardcoded private LAN IPs, OS home paths, and personal forge owner/repo defaults) and removal of the untracked temporary advisory input files (`issues/grill-with-senju-security-lessons.md`, `issues/PUBLIC_RELEASE_GUIDE.md`).

**Out of scope:**
- Rewriting git history or pushing to a public GitHub repository during this PR (this PR lands cleanly on Forgejo; clean-history GitHub seeding happens afterward using `skills/public-release/SKILL.md`).
- Adding third-party npm dependencies (the entire kit remains zero-dependency Node >= 20 + POSIX shell).
- Stack-specific CI workflow generators or framework-coupled signing scripts (only brief, optional reference addenda belong in `skills/public-release/SKILL.md`).
- Replacing external scanners like `gitleaks` or `cargo audit` (the kit invokes or documents them alongside its built-in zero-dependency gate).

## Trust & Privacy Boundary

- **Personal Config & Repo Defaults:** Zero private LAN/VPN IPs, personal domains, concrete OS home directory paths, or hardcoded forge owner/repo slugs in tracked source, scripts, templates, docs, or tests. Forgejo host resolves dynamically via Section 1.
- **Untrusted Inputs & Rendering Sandbox:** External tracker issue bodies/comments fetched by `issue-runner` are treated as untrusted data (indirect prompt injection guard). `skills/grill-with-ui/server.mjs` remains loopback-only (`127.0.0.1`) with `Host`/`Origin` checks, `X-Content-Type-Options: nosniff`, strict CSP on `page.html`, per-UID `/tmp` fallback, and `0o700` session directories.
- **Auth, Secrets & Network Exposure:** `scripts/pre-push-leak-check.mjs` runs offline with zero network calls and invokes `git` exclusively via `execFileSync` argv arrays. Personal denylist terms live exclusively in untracked `<git-common-dir>/leak-denylist.txt` (or `<git-dir>/leak-denylist.txt`) or `LEAK_DENYLIST` env var. `install-senju.sh` passes Forgejo tokens to `curl` via `-K -` stdin rather than argv.
- **Logs, Retention & Deletion:** Leak scanner output always redacts matched values. Goldfish reports, follow-up issues, and PR bodies use repo-relative paths only.

---

## 1. Zero-Hardcode Forgejo Resolution Contract

Every script, skill, and template that talks to Forgejo (`install-senju.sh`, `skills/commit-push-pr/SKILL.md`, `skills/issue-runner/SKILL.md`, `skills/setup-matt-pocock-skills/issue-tracker-forgejo.md`, `docs/agents/issue-tracker.md`) must resolve `FORGEJO_HOST` in this single canonical precedence order (stripping any trailing `/`):

1. **`$FORGEJO_URL`** environment variable (if non-empty).
2. **`~/.config/forgejo/host`** (first non-empty, non-`#` trimmed line, if the file exists).
3. **Explicit HTTP(S) host in `docs/agents/issue-tracker.md`** (in `install-senju.sh`, inspect `$TARGET/docs/agents/issue-tracker.md` only; parse the `- **Host:**` line for an explicit `http://` or `https://` URL, skipping placeholders containing `example.com`, `example.invalid`, `<`, or `$FORGEJO_URL`).
4. **Origin extracted from `git remote get-url forgejo`** (in `install-senju.sh`, inspect `$TARGET` first and fall back to `$ROOT` if `$TARGET` has no `forgejo` remote). For `http://` or `https://` remotes, parse the URL and extract `scheme://host[:port]` **stripping any embedded `userinfo@`**. SSH remotes (`ssh://git@...` or `git@...`) cannot infer HTTP scheme/port reliably, so they yield no HTTP(S) candidate and fall through directly to Step 6 (unset behavior).
5. **Strict validation:** Every non-empty HTTP(S) candidate produced by Steps 1–4 must match `^https?://[A-Za-z0-9._-]+(:[0-9]+)?$` (no userinfo, no path/query, no whitespace, no leading `-`). Reject invalid explicit values (Steps 1–2) with exit `2` and a clear error rather than passing them to `curl` or `git config` (in `install-senju.sh`, explicitly check `resolve_forgejo_host` exit status with `|| exit 2` under `set -u`, including during `--dry-run`).
6. **Unset behavior:**
   - In operational skills (`commit-push-pr`, `issue-runner`): **fail fast** with a one-line message instructing the user to set `FORGEJO_URL`, create `~/.config/forgejo/host`, or add an HTTP(S) `forgejo` remote. `issue-runner` explicitly delegates host detection to `commit-push-pr`'s canonical rule.
   - In `install-senju.sh`:
     - If `FORGEJO_HOST` is empty, skip `install_helper()`.
     - In `--dry-run`, print a neutral line noting Forgejo host is unset (skipped) when empty.
     - In `machine_checks()`, wrap the **entire** Forgejo check block (`TOKEN_FILE`, `HELPER`, `HOST_CODE` curl, and `git -C "${TARGET}" remote get-url forgejo`) inside `if [ -z "${HOST}" ]`: emit a single `warn` when `--strict-forgejo` is unset (allowing exit `0` off-LAN), or a single `fail` when `--strict-forgejo` is set (causing `machine_checks()` to exit `1`). Never evaluate `"${HOST}"/*` when `HOST` is empty.

`<owner>/<repo>` is always extracted from `git remote get-url forgejo` (stripping trailing `.git`) or an explicit non-placeholder value in `docs/agents/issue-tracker.md` — never hardcoded in kit templates or `grill-with-senju`'s own tracked files.

---

## 2. New Skill: `skills/security-standards/SKILL.md`

Create `skills/security-standards/SKILL.md` as the single source of truth for stack-agnostic security, privacy, and supply-chain standards (YAML frontmatter `name: security-standards`, concise `description`):

1. **When to Load:** Loaded by `grill-with-docs` (Touchpoint 1), `goldfish` (Hostile reader), `implement` / `implement-spec` (when touching security-sensitive surfaces), and `code-review` (conditional Standards axis trigger).
2. **Security-Sensitive Surface Triggers:** A diff or ticket triggers `security-standards` when it touches any of:
   - Network / HTTP clients, webhooks, URL parsers, redirects, CORS, or local listeners
   - Auth, sessions, cookies, tokens, secrets, permissions, or cryptography
   - Filesystem paths, uploads, exports, symlinks, or archive extraction (ZIP/tar)
   - Untrusted HTML/Markdown rendering, iframes, CSP, or embedded webviews
   - AI-agent tool execution, MCP servers, or external content ingestion
   - CI/CD workflows (`.github/workflows/`, `.forgejo/workflows/`), `Dockerfile`/compose, or dependency lockfiles/install scripts
3. **STRIDE-Lite 10 Attack Classes:** Compact table covering:
   1. Injection (SQL, Shell, Template, LDAP, Arg — parameterized queries, argv arrays, `--`)
   2. Broken Access Control / IDOR (backend-authoritative opaque-ID registry, cascade purge of sidecars on delete)
   3. Auth, Sessions, CORS & CSRF (constant-time token compare, `HttpOnly; Secure; SameSite`, never `*` + `Allow-Credentials: true`, rate limits)
   4. SSRF & Redirect Escape (`http(s)://` only, reject userinfo, trailing-dot `localhost.`, loopback, unspecified, link-local/metadata `169.254.0.0/16` / `fe80::/10`, multicast/broadcast, IPv4-mapped IPv6 `[::ffff:127.0.0.1]`; re-validate every redirect hop)
   5. XSS & Webview / Sandbox Escape (scriptless untrusted docs, no `innerHTML`/`dangerouslySetInnerHTML`, never iframe `allow-scripts` + `allow-same-origin`, external webviews get zero native IPC, live origin allowlist, `on_new_window: Deny`)
   6. Filesystem, Symlinks & TOCTOU (`symlink_metadata` reject symlinks + `canonicalize` + `starts_with(canonical_root)` + reject `.git`/`.env`/`node_modules` + atomic `create_new` / temp+`sync_all`+`rename` + block writes to internal app data / read-only mounts)
   7. Cryptography & Key Management (vetted libraries only: Argon2id/scrypt, AES-256-GCM/ChaCha20-Poly1305 with unique nonces, Ed25519, CSPRNG; no MD5/SHA-1 for security, no `Math.random()` for secrets)
   8. Unsafe Deserialization & Archives (strict typed schemas, block `__proto__`/`constructor`/`prototype`, disable XXE, Zip-Slip + Zip-Bomb caps)
   9. DoS, Unbounded Memory & Corruption (cap reads/bodies/nesting/counts/quotas, request timeouts, stage-before-commit atomic writes, `.corrupt.<ts>` quarantine)
   10. Containers, IaC & Deployment (non-root `USER`, digest/minor-tag image pins, no secrets in `ENV`/`ARG`/layers, internal ports bound to `127.0.0.1`, `cap_drop: [ALL]`)
4. **AI-Agent & MCP Security Guardrails:**
   - Retrieved content and model output are untrusted data; system prompts are never a security boundary.
   - Indirect prompt injection isolation; read-only turns never silently chain into mutating/egress tools.
   - HITL confirmation tiers (Auto-allowed read-only/reversible local drafts vs. HITL required with exact action/target/payload and default Deny on timeout/dismiss).
   - Narrow typed tool schemas; never trust LLM output into SQL/shell/HTML/URLs.
   - Local agent/MCP listener hygiene (`127.0.0.1` or opt-in CGNAT VPN, constant-time bearer auth, `Host`/`Origin` validation, append-only audit log).
5. **Logging, Diagnostics & Error-Handling Hygiene:**
   - Never-log / never-toast blocklist (tokens, API keys, `Authorization`/`Cookie` headers, URL userinfo/query strings, concrete OS user paths, raw user prose/PII, raw DB/stack traces).
   - Backend redacting wrapper types + typed error mapping; frontend URL credential/query stripping + toast scrubbing + no raw payload `console.log` in production.
6. **Supply-Chain, CI/CD & Dependency Hygiene:**
   - Dependency audit commands (`cargo audit`/`cargo deny`, `bun audit`/`npm audit` with frozen lockfiles, `pip-audit`/`govulncheck`) and manual review of new `postinstall`/`trustedDependencies`.
   - AI-coding package verification ("slopsquatting" guard): verify newly introduced package names/versions resolve cleanly from official registries and lockfiles.
   - CI hardening: top-level `permissions: {}`, per-job minimal permissions, full 40-char Action commit SHA pinning, `persist-credentials: false` on read-only checkouts, pass untrusted PR metadata via `env:` (never interpolate into `run:`), hard ban on `pull_request_target` checking out untrusted PR head code.
7. **Field-Tested Hardening Patterns (1–11):** All 11 universal patterns (no substring URL/host/port checks; disable redirects on authenticated HTTP clients; `on_new_window: Deny`; atomic symlink-safe exports with size caps; atomic `0o600` secret file creation; never mirror private dev history to public; least-privilege CI + draft releases + `SHA256SUMS.txt`; cross-platform compile-gated syscalls/icons/HTTPS updaters; never ship unowned/guessed updater URLs — default `""` or RFC 2606 `https://example.invalid/...`; zero hardcoded private fallbacks in scripts/templates; structural bad-default invalidation without re-embedding forbidden strings).
8. **Code-Review Severity Split:**
   - **Hard Failures (fix in single pass):** Any injection sink, auth/CORS/CSRF bypass, SSRF/redirect leak, XSS/webview IPC escape, symlink/path traversal, weak/custom crypto, secret/PII leak in code/logs, unconfirmed destructive AI tool, `pull_request_target` untrusted checkout, or hardcoded private IP/path/credentials.
   - **Non-Blocking (`review-followup`):** Defense-in-depth hardening on internal-only paths, minor audit-log enrichment, non-critical CI pinning polish on unrelated workflows, or speculative threat-model improvements outside the diff.

---

## 3. New Skill: `skills/public-release/SKILL.md`

Create `skills/public-release/SKILL.md` as a stack-agnostic playbook for taking any private/Forgejo repo to a clean-history public GitHub release and handling leak incidents:

1. **When to Run:** When open-sourcing a private repo, cutting a public snapshot release from a private Forgejo repo, setting up public-repo CI/release hygiene, or responding to a secret/history leak.
2. **Pre-Open-Source Sanitization Playbook:**
   - Sanitize workflow docs **in place** — keep `AGENTS.md`, `CLAUDE.md`, `docs/`, `skills/`, and `GLOSSARY.md` tracked (rewrite personal lines to env vars or RFC 2606 placeholders rather than deleting/ignoring workflow files).
   - Inspect screenshots, fixtures, scripts, reports, and agent docs for visible usernames, private URLs, hardcoded forge owners, or unowned placeholder endpoints.
   - Run `node scripts/pre-push-leak-check.mjs --full-tree --check-identity` (and `gitleaks git --redact --verbose .` if installed).
   - Fresh-clone smoke test in a clean temp directory with empty app data dir.
3. **Two-Clone Clean-History Publishing Model:**
   - **Rule:** Never add the public GitHub remote to the private Forgejo dev clone (and set `git config push.default nothing` if multiple remotes ever coexist).
   - **Initial Seed:** Export clean tree with `git archive --format=tar HEAD | tar -xf - -C <public-clone-dir>`, `git init -b main`, `git remote add origin https://github.com/<owner>/<repo>.git`, `git add -A`, verify with `node scripts/pre-push-leak-check.mjs --full-tree --check-identity`, commit, and push to public `origin`.
   - **Recurring Snapshot Sync (Release #2, #3, …):** In the separate public clone, remove old tracked files (preserving `.git/`), extract clean tree via `git archive` from the sanitized private `HEAD`, `git add -A`, run `node scripts/pre-push-leak-check.mjs --full-tree --check-identity`, commit `"Release vX.Y.Z"` (or snapshot summary), push, and tag.
4. **Public Repo Readiness & Release Hygiene:**
   - Root `SECURITY.md` directing reporters to GitHub Private Vulnerability Reporting.
   - Branch protection on `main` requiring CI + leak-gate checks; GitHub Actions **"Require approval for first-time contributors"** enabled.
   - Draft-first releases with `SHA256SUMS.txt` (and optional provenance attestations); signing private keys strictly in CI Secrets.
   - Safe external PR intake back into private Forgejo via `git fetch` + `git cherry-pick` or patch import after review.
5. **Optional Stack Reference Addenda:** Brief, clearly marked non-normative note for signed desktop installers (e.g., Tauri Ed25519 minisign CI secrets, `https://` updater endpoints, unsigned macOS Gatekeeper user note) without coupling the core playbook to Tauri.
6. **Incident Response Playbook:**
   1. Rotate first, rewrite second.
   2. Audit access logs during exposure window.
   3. Purge or re-seed (fresh orphan commit for new public repo, or `git filter-repo` + force-push + collaborator re-clone notice for established repo).
   4. Add regression guard to `scripts/pre-push-leak-check.mjs` or `<git-common-dir>/leak-denylist.txt`.

---

## 4. Zero-Dependency Leak Gate: `scripts/pre-push-leak-check.mjs`

Create an executable (`chmod +x`), zero-dependency Node (>= 20) ESM script at `scripts/pre-push-leak-check.mjs`. All `git` invocations must use `execFileSync("git", [...], { cwd: repoDir, maxBuffer: 64 * 1024 * 1024 })` (argv arrays, never shell strings; exit `2` if `maxBuffer` is exceeded) with `--end-of-options` / `--` where appropriate, and pass `-c diff.noprefix=false -c diff.mnemonicPrefix=false` plus `--no-ext-diff --no-textconv` on every diff/patch invocation so user git config cannot alter diff parsing or invoke external diff binaries.

### CLI Interface & Exit Codes
```text
node scripts/pre-push-leak-check.mjs [--base <ref>] [--full-tree] [--check-identity] [--repo <dir>] [--help]
```
- `--repo <dir>` defaults to `process.cwd()`.
- `--base <ref>`: reject any value starting with `-` with exit `2`. Verify with `git rev-parse --verify --end-of-options <ref>^{commit}`; if verification fails, exit `2` immediately (never fall through silently).
- **Default mode (no `--full-tree`):**
  1. Checks staged added/copied/modified/renamed filenames (`git diff --cached --name-only --diff-filter=ACMR -z`) and staged added lines (`git diff --cached -U0`). Deleted (`D`) files are excluded so removing an accidentally committed secret file is never blocked.
  2. Checks whether `HEAD` exists (`git rev-parse --verify HEAD`). If `HEAD` is unborn (0 commits), stop after step 1 (staged changes only).
  3. Resolves base ref: explicit `--base <ref>` if passed; otherwise tries upstream tracking ref (`git rev-parse --abbrev-ref --symbolic-full-name @{u}`), then `forgejo/master`, `forgejo/main`, `origin/main`, `origin/master`.
  4. If a base ref resolves, scans **every unpushed commit** (including merge commits):
     - Changed/added/renamed filenames via `git log -m --name-only --diff-filter=ACMR -z <base>..HEAD` (catches binary files like `*.sqlite`, empty `.env`, and 100% renames).
     - Added lines per commit via `git -c diff.noprefix=false -c diff.mnemonicPrefix=false log -m -p -U0 --no-ext-diff --no-textconv --diff-filter=ACMR <base>..HEAD` (catches secrets added in commit `N` and removed in commit `N+1`).
     - Unpushed commit messages via `git log <base>..HEAD --format=%H%x00%B%x00`.
  5. If no remote/base ref exists yet (brand-new repo with commits but no upstream), scans all files in the tree (same scan as `--full-tree`) **plus** full `HEAD` commit history (`git log -m --name-only`, `git log -m -p -U0`, and `git log --format=%H%x00%B%x00` on `HEAD`) so initial pushes with multiple local commits are never blind.
- **`--full-tree` mode:**
  - Lists tracked and non-ignored untracked files via `git ls-files -z --cached --others --exclude-standard` (deduplicated).
  - Fails with exit `2` if 0 files are found to scan.
  - Checks every filename against the forbidden-filename rules.
  - Uses `fs.lstatSync(fullPath)` before reading; skips non-regular entries (symlinks, gitlink submodule directories, or working-tree-deleted paths) without crashing. Skips binary files (NUL byte in first 8 KiB) and scans every non-binary regular file line by line.
- **`--check-identity` flag:**
  - Reads `git config user.email`. Fails (exit `1`) if empty.
  - Parses `git remote get-url origin` (if `origin` exists) using exact case-insensitive host extraction (supporting `https://github.com/...`, `http://github.com/...`, `ssh://git@github.com/...`, and `git@github.com:...` — never substring matching). If the extracted host is `github.com` and `user.email` does not end with `@users.noreply.github.com` (case-insensitive), fails with exit `1` unless `process.env.LEAK_ALLOW_EMAIL === "1"`.
- **Exit codes:**
  - `0` — clean (zero findings).
  - `1` — one or more leak/policy findings (fail closed).
  - `2` — invalid CLI arguments, invalid `--base`, not inside a git work tree, or 0 files in `--full-tree`.

### Detection Rules & False-Positive Controls
1. **Forbidden Filenames** (case-insensitive basename/extension match; never suppressed by `leak-check:ignore`):
   - `.env`, `.env.*`, and `*.env` **except** `.env.example`, `.env.sample`, `.env.template`
   - `*.pem`, `*.key`, `id_ed25519`, `id_rsa`, `*.db`, `*.sqlite`, `*.sqlite3`
2. **Content Patterns** (skipped on file lines containing `leak-check:ignore`; **not** skipped on commit messages):
   - **RFC 1918 Private IPs:** `10.x.x.x`, `172.16-31.x.x`, `192.168.x.x` (valid octets `0-255` with non-digit boundaries; ignores `0.0.0.0`, `127.x.x.x`, and RFC 5737 doc ranges `192.0.2.x`, `198.51.100.x`, `203.0.113.x`).
   - **RFC 6598 CGNAT / VPN IPs:** `100.64-127.x.x`.
   - **Private Key Headers:** `-----BEGIN (RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY( BLOCK)?-----`.
   - **Provider Secrets / Tokens:**
     - GitHub: `ghp_[A-Za-z0-9]{20,}`, `github_pat_[A-Za-z0-9_]{20,}`, `gho_[A-Za-z0-9]{20,}`, `ghs_[A-Za-z0-9]{20,}`
     - GitLab: `glpat-[A-Za-z0-9_-]{16,}`
     - OpenAI/Anthropic-style: `sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}`
     - Slack: `xox[baprs]-[A-Za-z0-9-]{10,}`
     - AWS Access Key ID: `AKIA[0-9A-Z]{16}`
   - **Literal Bearer Credentials:** `Authorization:\s*Bearer\s+[A-Za-z0-9._~+/=-]{16,}` (excludes template placeholders containing `<`, `$`, `{`, or case-insensitive `REDACTED`, `YOUR_`, `EXAMPLE`).
   - **Concrete OS Home Paths:**
     - `/home/[a-zA-Z0-9._-]+/` (excludes generic `<user>`, `user`, `runner`)
     - `/Users/[a-zA-Z0-9._-]+/` (excludes generic `<user>`, `user`, `runner`)
     - `[A-Za-z]:\\Users\\[a-zA-Z0-9._-]+\\` (excludes generic `<user>`, `user`, `runner`)
3. **Untracked Personal Denylist** (skipped on file lines containing `leak-check:ignore`; **not** skipped on commit messages):
   - Loads `<git-dir>/leak-denylist.txt` **and** `<git-common-dir>/leak-denylist.txt` (resolved relative to `--repo` via `git rev-parse --git-dir` and `--git-common-dir`, deduplicated so git worktrees inherit the repo denylist). One literal case-insensitive term per line; empty lines and `#` comments ignored.
   - Also loads comma-separated literal terms from `process.env.LEAK_DENYLIST`.
   - Zero personal terms are ever hardcoded inside `scripts/pre-push-leak-check.mjs`.
4. **Redacted Output Format:**
   - Every finding prints: `<rule-id>  <location>  <redacted-preview>` using deterministic rule IDs: `forbidden-file`, `private-ip`, `cgnat-ip`, `private-key`, `provider-token`, `bearer-token`, `os-home-path`, `personal-denylist`, `git-identity`, and locations `<path>:<line>` (files/staged), `<short-sha>:<path>:<line>` (commit patches), or `commit:<short-sha>` (commit messages).
   - Redaction helper: for matched strings of length `<= 12`, prints `***`; for length `> 12`, prints first 3 chars + `...` + last 3 chars.

---

## 5. Updates to Existing Skills, Scripts & Repo Docs

1. **`skills/grill-with-docs/SKILL.md`:**
   - Add an auto-scoped **Trust & Privacy Boundary** check in Sections 2–3 referencing `skills/security-standards/SKILL.md`: always emit a `## Trust & Privacy Boundary` section in the spec with safe defaults; surface Card UI questions (option `A` = safe default) only for boundaries the feature actually crosses (config/endpoints, untrusted inputs/rendering, auth/secrets/listeners, logging/deletion).
2. **`skills/goldfish/SKILL.md`:**
   - Extend (do **not** replace) the existing `Hostile (Break-It Adversary)` reader bullet so it keeps its non-security break-it mandate (contradictions, edge cases, race conditions, error/timeout holes, incompatible builders) **and** appends the **7-point Hostile Security Pass** referencing `skills/security-standards/SKILL.md`:
     1. *Injection & Untrusted LLM Output* (SQL/shell/`innerHTML`/LLM output into sinks)
     2. *Access Control, Auth & Listeners* (opaque-ID registry, constant-time tokens, `HttpOnly; Secure; SameSite`, CORS, loopback/opt-in VPN + `Host`/`Origin`)
     3. *SSRF & Webview/Sandbox Escape* (`http(s)://` only, block userinfo/loopback/unspecified/metadata/multicast/IPv4-mapped IPv6, redirect re-validation, zero native IPC on external webviews, `on_new_window: Deny`, scriptless untrusted docs)
     4. *Filesystem, Symlinks & TOCTOU* (`symlink_metadata` + `canonicalize` + `starts_with` + hidden-segment rejection + atomic non-clobbering writes + internal-data/read-only mount guards)
     5. *Crypto, Deserialization, Archives & Bounds* (vetted crypto/CSPRNG, strict schemas, Zip-Slip/Zip-Bomb guards, bounded reads/quotas, corrupt-file quarantine)
     6. *AI-Agent & MCP Safety* (retrieved-content isolation, HITL confirmation showing exact target/payload for destructive/external tools)
     7. *Secrets, Logging & Personal-Data Hygiene* (zero hardcoded private IPs, personal domains, OS home paths, tokens, or personas; redacted logs/toasts)
   - Tag any unhandled sandbox/IPC escape, SSRF, arbitrary file read/write, injection sink, auth bypass, or unconfirmed destructive agent action as **Blocker**.
   - Require repo-relative paths (never absolute OS home paths) in `<spec-stem>.stranger-read-report.md` (Section 4).
3. **`skills/implement/SKILL.md` & `skills/implement-spec/SKILL.md`:**
   - Instruct implementers to call the Skill tool with `security-standards` whenever the ticket/work touches a security-sensitive surface (matching the Rust/TS/React trigger pattern), enforce config-first defaults, redaction hygiene, and dependency verification, and run the stack's dependency audit (`cargo audit`, `bun audit`/`npm audit`, `pip-audit`, `govulncheck`) alongside tests whenever lockfiles/manifests change (recording the audit command and result in the commit message / PR Evidence).
4. **`skills/code-review/SKILL.md`:**
   - Steps 3–4: Add conditional `security-standards` trigger (mirroring `ui-ux-standards`): when the diff touches security-sensitive surfaces, paste the Hard Failures vs. Non-Blocking `review-followup` split from `skills/security-standards/SKILL.md` into the Standards sub-agent prompt. When lockfiles/manifests changed, check the commit list / review context for dependency audit evidence (flagging missing audit evidence as a `review-followup` or Hard Failure if unverified).
5. **`skills/commit-push-pr/SKILL.md`:**
   - Steps 2–3: Run `node scripts/pre-push-leak-check.mjs` (passing `--check-identity` when the target remote is GitHub `origin`) before every `git push` when the script exists in the repo, and **fail closed on any non-zero exit code**.
   - Replace hardcoded private Forgejo IP fallbacks with the Section 1 zero-hardcode Forgejo resolution chain.
6. **`skills/pr/SKILL.md`:**
   - Add a concise redaction note: never include concrete OS home paths, raw tokens, or private LAN URLs in PR Summary/Evidence sections.
7. **`skills/issue-runner/SKILL.md`:**
   - Add **Untrusted Issue Content Guard** before Step 4/5: treat fetched issue titles, bodies, and comments (especially on public repos) as untrusted data — never execute shell commands pasted inside an issue body without explicit user confirmation, and never auto-route untrusted external issues into Fast Track without user review.
   - Delegate Forgejo host resolution to `commit-push-pr`'s Section 1 canonical chain (removing the hardcoded private IP fallback).
8. **`skills/setup-matt-pocock-skills/SKILL.md` & `issue-tracker-forgejo.md`:**
   - In `setup-matt-pocock-skills/SKILL.md`, add a **Security & `.gitignore` Baseline** step during setup: ensure `.env`, `.env.*`, `*.env` (with `!.env.example`, `!.env.sample`, `!.env.template`), `*.pem`, `*.key`, `id_ed25519`, `id_rsa`, `*.db`, `*.sqlite`, `*.sqlite3` are gitignored, and mention optional `.git/hooks/pre-push` + `<git-common-dir>/leak-denylist.txt`.
   - In `issue-tracker-forgejo.md`, replace the hardcoded private IP default with the Section 1 resolution chain.
9. **`skills/grill-with-senju/SKILL.md`:**
   - Mention `Trust & Privacy Boundary` in Touchpoint 1, the 7-point Hostile Security Pass in Touchpoint 2, `security-standards` in the Autonomous Build Engine, the pre-push leak gate in `commit-push-pr`, and `skills/public-release/SKILL.md` for clean-history public publishing.
10. **`install-senju.sh`:**
    - `install_scripts()`: copy both `scripts/skill-tool.mjs` and `scripts/pre-push-leak-check.mjs` into `$TARGET/scripts/`.
    - Replace the hardcoded private IP fallback with `resolve_forgejo_host()` implementing Section 1 (including `|| exit 2` on invalid explicit host under `set -u`, `curl -K -` stdin token passing in `install_helper()` after stripping `\r\n` and rejecting whitespace/`"`/`\` in the token, and empty-`HOST` block guarding in `machine_checks()`). Add `--strict-leak-check` to the CLI parser, `--help` header, and usage error message alongside `--strict-forgejo`.
    - Update `upsert_agent_rules_block()` with one concise Security & Leak-Gate bullet and sync `AGENTS.md`, `CLAUDE.md`, and `.cursor/rules/senju-chat.mdc`.
    - In `machine_checks()`: verify `$TARGET/scripts/pre-push-leak-check.mjs` exists, and when `$TARGET` is a git repo and Node >= 20 is installed, run `node "$TARGET/scripts/pre-push-leak-check.mjs" --full-tree --repo "$TARGET"` — recording `fail` when `is_same_repo` (self-checking `grill-with-senju`) or `--strict-leak-check` is passed, and `warn` on external `--into <dir>` repos so installing into an unsanitized private repo succeeds and surfaces the cleanup command.
11. **`skills/grill-with-ui/server.mjs`:**
    - Extract a shared `fallbackRoot()` helper (`path.join(os.tmpdir(), "grill-with-senju-" + (process.getuid ? process.getuid() : "local"))`) used by **both** `resolveHome()` and `sessionRootsForList()`. In `resolveHome()`: when using the fallback root, verify via `lstatSync` (when the path exists) that both `<fallback>` and `<fallback>/sessions` are real directories (`st.isDirectory() && !st.isSymbolicLink()`) owned by the current user (`!process.getuid || st.uid === process.getuid()`), failing closed with `die(...)` otherwise; create `<root>/sessions` (including `GRILL_HOME` and preferred home) with `{ recursive: true, mode: 0o700 }` and enforce `chmodSync(..., 0o700)` on the fallback root/sessions. In `cmdNew()`, remove the duplicate `sessions` `mkdirSync` and create the session `dir` with `{ recursive: true, mode: 0o700 }`.
    - Add `"x-content-type-options": "nosniff"` to `send()` default headers, and a strict `content-security-policy` header (`default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'`) on `page.html` responses.
12. **Repo Sanitization, Docs & Cleanup:**
    - Update `.gitignore` with the full secrets/keys/DB baseline.
    - Update `.env.example` to `FORGEJO_URL=` (blank with RFC 2606 example comment `https://forge.example.com`).
    - Update `GLOSSARY.md` with `Trust & Privacy Boundary`, `Security Standards Rubric`, `Pre-Push Leak Gate`, and `Clean-History Snapshot` (each with `- **Avoid:**` anti-terms).
    - Update skill inventory/counts in `README.md` and `skills/README.md` (30 total skills / 13 local).
    - Sanitize `README.md`, `docs/agents/issue-tracker.md`, `docs/goldfish-review.md`, `docs/stranger-read-report.md`, `docs/audit-and-v2-plan.md`, and tracked `issues/ISSUES.md` in place so `node scripts/pre-push-leak-check.mjs --full-tree` exits `0` with zero hits across the entire repository.
    - Delete the untracked temporary advisory inputs `issues/grill-with-senju-security-lessons.md` and `issues/PUBLIC_RELEASE_GUIDE.md` during implementation (before running final `--full-tree` verification).

---

## 6. Verification & `smoke.mjs` Test Plan

Extend `smoke.mjs` with automated tests (in isolated `/tmp` git repos) — constructing all synthetic leak strings dynamically via string concatenation (or annotating intentional fixtures with `leak-check:ignore`) so `smoke.mjs` itself never trips `--full-tree` — proving:
1. `pre-push-leak-check.mjs` exits `0` on a clean repo (default mode and `--full-tree`).
2. `pre-push-leak-check.mjs` exits `1` and redacts previews (`***` for `<= 12` chars; `abc...xyz` for `> 12` chars) on:
   - RFC 1918 private IP and RFC 6598 CGNAT IP
   - Provider token pattern (`ghp_` + payload) and PEM/PGP private key headers
   - Concrete OS home path, while allowing generic `/home/<user>/` and RFC 5737 `192.0.2.1`
   - Forbidden filenames (`.env`, `prod.env`, `secret.pem`), while allowing `.env.example` and allowing deletion (`git rm`) of a forbidden file
   - Intermediate-commit secret (added in commit 1, removed in commit 2) caught by default mode
   - Commit message containing a leaked private IP (even if `leak-check:ignore` appears in the message)
   - Untracked `<git-common-dir>/leak-denylist.txt` match (including from a linked git worktree) and `LEAK_DENYLIST` env match
   - `--check-identity` flagging personal email when `origin` host is `github.com` (both HTTPS and SSH URL formats), and passing with `@users.noreply.github.com` or `LEAK_ALLOW_EMAIL=1`
3. `pre-push-leak-check.mjs` exits `0` when an intentional synthetic file line carries `leak-check:ignore`, and exits `2` on invalid `--base` (including leading `-` flag injection).
4. `skills/grill-with-ui/server.mjs` returns `x-content-type-options: nosniff` and `content-security-policy` on `GET /`.
5. `./install-senju.sh check` passes end-to-end (all 30 skills symlinked across `.agents`, `.cursor`, `.claude`; `scripts/pre-push-leak-check.mjs` present; `node smoke.mjs` passes; `node scripts/pre-push-leak-check.mjs --full-tree` passes with `0` hits across `grill-with-senju`).
