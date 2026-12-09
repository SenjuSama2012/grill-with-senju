# Security Policy

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub or Forgejo issues, discussions, or pull requests.

Instead, report vulnerabilities privately via **GitHub Private Vulnerability Reporting**:

1. Open the repository's **Security** tab on GitHub (`https://github.com/SenjuSama2012/grill-with-senju/security/advisories`).
2. Click **Report a vulnerability**.
3. Include a clear description of the issue, reproduction steps, affected file paths, and potential impact.

You can expect an acknowledgment within 7 days. Once validated, a fix and advisory will be coordinated before public disclosure.

## Supported Versions

Security fixes are applied to the latest commit on the default branch (`main`).

## Security Model & Shipped Controls

- **Zero runtime dependencies:** `grill-with-senju` runs on Node.js 20+ standard libraries only, eliminating third-party npm supply-chain exposure.
- **Authenticated loopback Card UI:** `skills/grill-with-ui/server.mjs` binds strictly to `127.0.0.1` inside a `0700` session directory, generates a `crypto.randomBytes(32)` per-session secret stored at mode `0600` (never placed in the URL), requires `X-Grill-Token` (constant-time `crypto.timingSafeEqual`) on `GET /state`, `GET /events`, and `POST /send`, rejects missing or non-matching `Origin` headers (including other loopback ports), spawns `GRILL_AGENT_CMD` with `shell: false`, returns fixed error strings for invalid JSON, and records accept/reject metadata (never secrets or answer text) in `audit.jsonl`.
- **Installer trust boundary:** `install-senju.sh` only sends Forgejo tokens to hosts explicitly configured in `$FORGEJO_URL` or `~/.config/forgejo/host` (never hosts read from a target repository), passes tokens via a temporary `0600` `curl -K` config file rather than command-line arguments, and never authorizes unattended `git push`.
- **Pattern-based leak gate:** `scripts/pre-push-leak-check.mjs` scans tracked files, commit diffs, commit messages, and git author identity for private IPs, private keys, common provider tokens, `Authorization: Bearer`/`token` headers, concrete OS home paths, and forbidden filenames — with no inline ignore bypass. It is a fast first-line pattern gate, not a complete secret scanner; pair it with `gitleaks` (see `skills/public-release/SKILL.md`) and GitHub secret scanning / push protection.
- **Hardened CI:** GitHub Actions workflows enforce top-level `permissions: {}`, `contents: read` on verification jobs, full 40-character commit SHA pinning, `persist-credentials: false`, and maintainer approval for first-time contributor fork PRs.
