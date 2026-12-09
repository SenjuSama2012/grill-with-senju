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

## Security Model & Built-In Safeguards

- **Zero runtime dependencies:** `grill-with-senju` runs on Node.js 20+ standard libraries only, eliminating third-party npm supply-chain exposure.
- **Local-only Card UI:** `skills/grill-with-ui/server.mjs` binds strictly to `127.0.0.1` with per-session CSRF token validation and `0700` session directory permissions.
- **Fail-closed leak gate:** `scripts/pre-push-leak-check.mjs` scans tracked files, commit diffs, and git identity before pushes and in CI to prevent accidental secret, token, or private infrastructure leaks.
- **Hardened CI:** GitHub Actions workflows enforce minimal `permissions`, full 40-character commit SHA pinning, and `persist-credentials: false`.
