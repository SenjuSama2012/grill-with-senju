---
name: security-standards
description: Stack-agnostic cybersecurity, privacy, AI-agent/MCP, supply-chain, and hardening standards rubric. Loaded during Touchpoint 1 design, Goldfish Hostile audits, implementation of security-sensitive surfaces, and single-pass code-review Standards checks.
---

# Security Standards Rubric

Stack-agnostic, repo-agnostic cybersecurity, privacy, and hardening baseline for web apps, APIs, CLIs, desktop apps, mobile apps, and AI-agent/MCP workflows in any language.

## 1. When to Load (Security-Sensitive Surface Triggers)

Load this skill whenever a spec, ticket, or diff touches any of:
- **Network & URLs:** HTTP clients, webhooks, URL/IP parsers, redirects, CORS, updaters, or local listeners.
- **Auth & Secrets:** Authentication, sessions, cookies, tokens, API keys, permissions, or cryptography.
- **Filesystem & Archives:** Path resolution, file uploads/exports, symlinks, temp files, or ZIP/tar extraction.
- **Rendering & Sandboxes:** Untrusted HTML/Markdown rendering, iframes, CSP, or embedded webviews/IPC bridges.
- **AI-Agent & MCP:** Tool execution, MCP servers, external content ingestion, or LLM output rendering.
- **Supply Chain & IaC:** CI/CD workflows (`.github/workflows/`, `.forgejo/workflows/`), `Dockerfile`/compose, install scripts, or dependency lockfiles/manifests.

---

## 2. STRIDE-Lite Universal Threat Model (10 Attack Classes)

Trace every trust boundary against these 10 classes. Any unhandled sink or bypass is a **Blocker** in Goldfish and a **Hard Failure** in `code-review`:

| # | Attack Class | Core Requirement |
| --- | --- | --- |
| **1** | **Injection** *(SQL, Shell, Template, LDAP, Arg)* | Parameterized queries only. Never invoke `sh -c` / `cmd /c` with untrusted text; pass argv arrays directly and separate flags with `--` / `--end-of-options`. |
| **2** | **Broken Access Control / IDOR** | Never trust client-supplied paths, roles, tenant IDs, or `read_only` flags. Resolve opaque IDs in a backend-authoritative registry on every call; cascade-purge sidecars on delete to prevent row-ID reuse leaks. |
| **3** | **Auth, Sessions, CORS & CSRF** | Constant-time token comparison (`subtle` / `crypto.timingSafeEqual`). Cookies set `HttpOnly; Secure; SameSite=Lax/Strict`. Never combine `Access-Control-Allow-Origin: *` with `Allow-Credentials: true`. Rate-limit auth endpoints. |
| **4** | **SSRF & Redirect Escape** | Allow `http://` / `https://` only. Reject userinfo (`user:pass@`), trailing-dot `localhost.`, loopback (`127.0.0.0/8`, `::1`), unspecified (`0.0.0.0`, `::`), link-local/metadata (`169.254.0.0/16`, `fe80::/10`), multicast/broadcast, and IPv4-mapped IPv6 (`[::ffff:127.0.0.1]`). Re-validate every redirect hop. |
| **5** | **XSS & Webview / Sandbox Escape** | Disable scripts in untrusted docs; strip `<script>`, `<meta http-equiv="refresh">`, `<base>`, `<iframe>`, `<object>`, `<embed>`, `on*`; ban `innerHTML` / `dangerouslySetInnerHTML`; never combine iframe `allow-scripts` + `allow-same-origin`. External webviews get zero native IPC/bridge capabilities, live origin allowlists on navigation, and `on_new_window: Deny`. |
| **6** | **Filesystem, Symlinks & TOCTOU** | Check `symlink_metadata` / `lstat` (reject symlinks) + `canonicalize` + `starts_with(canonical_root)` + reject hidden/system segments (`.git`, `.env`, `node_modules`). Use atomic non-clobbering writes (`create_new` / `O_CREAT|O_EXCL` or random temp + `sync_all` + `rename`). Block writes into internal app data or read-only mounts. |
| **7** | **Cryptography & Key Management** | Never invent crypto. Use vetted libraries: Argon2id/scrypt for passwords, AES-256-GCM or ChaCha20-Poly1305 for AEAD (unique nonces), Ed25519 for signing, CSPRNG (`getrandom` / `crypto.randomBytes`) for tokens/nonces. Never use MD5/SHA-1 for security or `Math.random()` for secrets. |
| **8** | **Unsafe Deserialization & Archives** | Strict typed deserializers; block JS prototype-pollution keys (`__proto__`, `constructor`, `prototype`); disable XXE. For ZIP/tar archives: block `..` / absolute paths (Zip-Slip) and cap uncompressed bytes + compression ratio (Zip-Bomb). |
| **9** | **DoS, Unbounded Memory & Corruption** | Cap file reads, HTTP bodies, JSON nesting depth, collection counts, and storage quotas. Enforce request timeouts. Use stage-before-commit atomic writes and quarantine corrupt state (`.corrupt.<ts>`) instead of silently wiping user data. |
| **10** | **Containers, IaC & Deployment** | Run containers as non-root (`USER`), pin base images by digest or minor tag, never bake secrets into `ENV`/`ARG`/layers, bind internal DB/admin ports to `127.0.0.1`, and drop Linux capabilities (`cap_drop: [ALL]`). |

---

## 3. AI-Agent & MCP Security Guardrails

Treat **both retrieved content and model output as untrusted data**. System prompts are **never** a security boundary — enforce every invariant in code:

- **Indirect Prompt Injection:** Isolate external/retrieved content (documents, web pages, emails, tracker issues, DB rows, tool errors) as structured data, never instructions. Never let a read-only turn silently chain into mutating or network-egress tools.
- **Human-in-the-Loop (HITL) Confirmation Tiers:**
  - *Auto-allowed:* Strictly read-only lookups within scoped roots, or reversible local drafts explicitly requested by the user in the current turn.
  - *HITL Confirmation Required:* Destructive deletes/overwrites, writes outside the managed workspace, auth/permission/settings changes, and external network/shell/messaging side effects. Confirmation UI must show the **exact action, target resource, and payload summary**, defaulting to **Deny** on timeout or dismiss.
- **Least-Privilege Tool Schemas:** Expose narrow typed verbs (`archive_item(id)`) instead of raw SQL/shell; resolve opaque IDs server-side; validate every argument in backend code.
- **Never Trust LLM Output:** Render through a scriptless Markdown/text pipeline (zero `innerHTML`), parameterize all SQL, allowlist URL schemes (`http://`, `https://`, `mailto:`), and run LLM-supplied URLs through the SSRF validator.
- **Local Agent / MCP Listener Hygiene:** Bind strictly to `127.0.0.1` (or explicitly opted-in RFC 6598 CGNAT VPN address), constant-time bearer auth, strict `Host`/`Origin` validation, append-only local audit log, and authoritative cleanup on tool-triggered deletes.

---

## 4. Logging, Diagnostics & Error-Handling Hygiene

- **Never-Log / Never-Toast Blocklist:** Never emit bearer tokens, API keys, `Authorization`/`Cookie` headers, URL userinfo/query params (`?token=`), concrete OS user paths (`/home/<user>/...`, `/Users/<user>/...`, `C:\Users\<user>\...`), raw user prose/PII, or raw DB/stack traces in logs or UI toasts.
- **Backend Pattern:** Wrap secrets in a redacting wrapper type (`Debug`/`Display` prints `[REDACTED]`); strip URL userinfo/query/fragment before logging; map raw IO/DB errors to clean typed user-facing messages.
- **Frontend Pattern:** Strip credentials/query/hash from URLs before logging; scrub concrete OS home paths and `bearer ...` patterns from unknown errors before showing toasts; ban raw payload `console.log` in production.

---

## 5. Supply-Chain, CI/CD & Dependency Hygiene

- **Dependency Audits (when lockfiles/manifests change):**
  - Rust: `cargo audit` + `cargo deny check advisories bans licenses sources`
  - JS/TS: frozen lockfile (`bun install --frozen-lockfile` / `npm ci`) + `bun audit --audit-level=high` / `npm audit`; flag any new `postinstall` or `trustedDependencies` additions for manual review.
  - Python/Go: `pip-audit` / `govulncheck` + pinned lockfiles.
- **AI Package Verification (Slopsquatting Guard):** Whenever adding a new dependency, verify the exact package name and version resolve cleanly from the official registry lockfile and are not hallucinated or typosquatted.
- **CI/CD Workflow Hardening:**
  - Top-level `permissions: {}` (deny-all); grant minimal per-job permissions (`contents: read`; `contents: write` only on tag-triggered release jobs).
  - Pin every third-party GitHub Action to a **full 40-character commit SHA** with version comment; pass `persist-credentials: false` on read-only checkouts.
  - Never interpolate untrusted PR titles/branch names inside `run:` shell scripts (pass via `env:`).
  - **Hard ban:** Never check out untrusted PR head code inside a `pull_request_target` workflow.

---

## 6. Field-Tested Hardening Patterns (1–11)

1. **No substring/prefix checks for URL/host/port authorization:** Always parse with a real URL/IP parser (`Host::Ipv4`/`Host::Ipv6`, normalized domain without trailing dot, explicit scheme/port check, zero userinfo).
2. **Disable HTTP redirects on authenticated clients:** Clients sending `Authorization` / bearer tokens or cookies must disable automatic redirects (or re-verify exact `(scheme, host, port)` origin before forwarding credentials).
3. **Lock down popup / new-window escapes in embedded webviews:** Pair navigation allowlists with `on_new_window: Deny` (or route popups through the same validator).
4. **Atomic, symlink-safe file exports with size caps:** Check `lstat`/`symlink_metadata`, cap byte size, block writes into internal app data/config directories, and write via `create_new` temp + `sync_all` + `rename`.
5. **Create secret files with `0o600` atomically:** Set `0o600` at creation time (`OpenOptionsExt::mode(0o600)` on Unix) rather than `write()` followed by `chmod()`.
6. **Never mirror private dev history straight to a public repo:** Scrubbing `HEAD` does not scrub earlier commits; use `skills/public-release/SKILL.md` (`git archive` into a fresh-history public clone).
7. **Least-privilege CI & draft-first releases with checksums:** Explicit top-level `permissions:`, maintainer approval for first-time contributor PRs, draft-first releases, `SHA256SUMS.txt` alongside signed artifacts.
8. **Cross-platform packaging readiness:** Compile-gate OS-specific syscalls/permissions (`#[cfg(unix)]`, `#[cfg(target_os = ...)]`), verify platform icons, and require `https://` + cryptographic signatures on updaters.
9. **Never ship an unowned or guessed public URL:** Default updater URLs to `""` (no-op without network); where a schema or test requires a non-empty URL, use RFC 2606 reserved `https://example.invalid/...` only.
10. **Zero hardcoded private fallbacks in scripts and templates:** Never embed private LAN IPs or private forge owner/repo slugs as shell defaults; resolve from env vars, untracked local config, or `git remote get-url <remote>`, and fail fast if unset.
11. **Invalidate stale bad defaults structurally:** Parse persisted URLs structurally (hostname + path segments) rather than comparing against literal forbidden strings so migrations protect users without tripping leak scanners.

---

## 7. Code-Review Severity Split

Used by `skills/code-review/SKILL.md` (Standards axis) to keep fixes single-pass and anti-churn:

- **Hard Failures (fix in the single implementer pass):**
  - Any injection sink (SQL/shell/template/arg/HTML), auth/CORS/CSRF bypass, SSRF or authenticated redirect leak, XSS or webview/IPC sandbox escape, symlink/path traversal, weak/custom crypto, secret/PII leak in source/logs/toasts, unconfirmed destructive AI/MCP tool, `pull_request_target` untrusted checkout, or hardcoded private IP/OS home path/credentials.
- **Non-Blocking (`review-followup` issue):**
  - Defense-in-depth hardening on internal-only paths, minor audit-log enrichment, non-critical CI SHA-pinning polish on untouched workflows, missing dependency-audit evidence note when lockfiles changed without introducing known CVEs, or speculative threat-model improvements outside the diff.
