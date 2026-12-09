---
name: commit-push-pr
description: Commit changes, push explicitly to the configured remote (Forgejo or GitHub), open a pull request, draft the PR body using the pr skill (Summary, Evidence, Merge Danger + any Follow-Up Issues), and attach it. Runs automatically at the end of Grill with Senju, or manually whenever the user says "commit, push, and PR".
---

# Commit, Push, and PR (Forgejo & GitHub)

Standardized delivery sequence for both self-hosted **Forgejo** (homelab default) and **GitHub** (`gh` CLI). Every pull request created in this workflow must go through this sequence and use `skills/pr/SKILL.md` for its body.

## 1. Detect the Target Host & Remote

Inspect `docs/agents/issue-tracker.md` (if present) and `git remote -v`:

1. **Forgejo:** Use when `docs/agents/issue-tracker.md` specifies Forgejo, or a `forgejo` git remote exists. Target remote: **`forgejo`**.
2. **GitHub:** Use when `docs/agents/issue-tracker.md` specifies GitHub, or no `forgejo` remote exists and `origin` points at `github.com`. Target remote: **`origin`**.
3. If both `forgejo` and a GitHub `origin` exist and `docs/agents/issue-tracker.md` does not name one, default to **`forgejo`** (or ask if ambiguous).

## 2. Pre-Flight Checks

Stop and report the exact missing item if any of these fail — never invent credentials or push to the wrong remote:

* **Not on the default branch:** Confirm you are on a feature/integration branch (not pushing directly to `master`/`main`).
* **Pre-push leak gate (fail closed):** Whenever `scripts/pre-push-leak-check.mjs` exists in the repo, run it before every `git push`:
  * Forgejo: `node scripts/pre-push-leak-check.mjs`
  * GitHub: `node scripts/pre-push-leak-check.mjs --check-identity`
  Stop immediately on **any non-zero exit code** — never push past a leak-gate failure.
* **For Forgejo:**
  * Resolve `FORGEJO_HOST` (stripping trailing `/`) in this canonical order (zero hardcoded IPs):
    1. `$FORGEJO_URL` env var
    2. First non-empty, non-`#` line of `~/.config/forgejo/host`
    3. Explicit non-placeholder `http://` or `https://` URL on the `- **Host:**` line of `docs/agents/issue-tracker.md`
    4. Origin (`scheme://host[:port]`, stripping any `userinfo@`) extracted from `git remote get-url forgejo` (HTTP/HTTPS remotes only; SSH remotes fall through)
    Every non-empty candidate must match `^https?://[A-Za-z0-9._-]+(:[0-9]+)?$`. If unset, fail fast and tell the user to set `FORGEJO_URL`, create `~/.config/forgejo/host`, or add an HTTP(S) `forgejo` remote.
  * *Git push auth:* `~/.config/forgejo/git-credential` exists (HTTP) or SSH key auth works (SSH).
  * *API/PR auth:* `~/.config/forgejo/token` is non-empty, or `tea` is logged into that host.
* **For GitHub:**
  * `git remote get-url origin` points at `github.com`.
  * `gh auth status` succeeds (covers both PR API and git auth when `gh auth setup-git` / SSH is configured).
* Never commit tokens or `.env` files, and never echo raw token contents into chat or PR bodies.

## 3. Sequence

1. **Commit (when working tree has uncommitted changes):** Inspect `git status`, `git diff`, and `git log -n 5 --oneline` for message style. Stage intended changes (leave secrets, `.env`, and temp files unstaged) and commit with a clear, diff-backed message. **Non-negotiable:** Always append an accurate `Co-Authored-By:` trailer after a blank line identifying the AI model/harness that assisted (e.g., `Co-Authored-By: Grok <noreply@x.ai>`, `Co-Authored-By: Gemini <noreply@google.com>`, `Co-Authored-By: Claude <noreply@anthropic.com>`). *(If the integration branch already has clean commits ahead of `<remote>/<base>` — e.g., after `implement-spec` — skip straight to Step 2.)*
2. **Push explicitly to the target remote:**
   * Forgejo: `git push -u forgejo HEAD`
   * GitHub: `git push -u origin HEAD`
   Always name the remote explicitly (never bare `git push`). Never force-push unless explicitly instructed.
3. **Open the pull request:** Determine the repo's default base branch (`master` or `main` on `<remote>`).
   * **Forgejo (`tea` or REST API):**
     * With `tea`: `tea pulls create --base <base> --head <branch> --title '<title>'`
     * With REST API (serialize JSON via `node` so quotes/newlines never break):
       ```sh
       # Resolve FORGEJO_HOST via Step 2 canonical order (fail fast if unset)
       FORGEJO_HOST="${FORGEJO_HOST%/}"
       [ -n "$FORGEJO_HOST" ] || { echo "FORGEJO_HOST is unset (set FORGEJO_URL, ~/.config/forgejo/host, or HTTP(S) forgejo remote)" >&2; exit 1; }
       node -e 'process.stdout.write(JSON.stringify({ title: process.argv[1], head: process.argv[2], base: process.argv[3] }))' \
         "<title>" "<branch>" "<base>" \
         | curl -fsS -X POST \
           -H "Authorization: token $(cat ~/.config/forgejo/token)" \
           -H "Content-Type: application/json" \
           --data-binary @- \
           "${FORGEJO_HOST}/api/v1/repos/<owner>/<repo>/pulls"
       ```
   * **GitHub (`gh` CLI):**
     ```sh
     gh pr create --base <base> --head <branch> --title "<title>" --body ""
     ```
   Record the returned PR number (`index`) and URL.
4. **Draft the body via `skills/pr/SKILL.md`:** Read and follow `skills/pr/SKILL.md` — **Summary** (smallest clear picture), **Evidence** (before/after + test & code-review results), and **Merge Danger** (one-way vs two-way door + blast radius), using terms from `GLOSSARY.md`. Include `Closes #<n>` for any tickets resolved by this PR.
   * **Follow-Up Issues (with Pre-PR Safety Check):** Goldfish (`goldfish-followup`) and Code Review (`review-followup`) own creating follow-up issues, so normally this step only **lists** them. Before drafting the body, check the current run's `*stranger-read-report.md` and `code-review` results for any unfiled non-blocking Majors or non-trivial Minors/smells (including stale `## Deferred Follow-Ups` written while the tracker is actually reachable). If any unfiled leftovers exist and the Forgejo/GitHub API is reachable, file them first using the agent-ready template in `skills/goldfish/SKILL.md` / `skills/code-review/SKILL.md` (creating `goldfish-followup` `#d97706` or `review-followup` `#7c3aed` if missing), update the report with the `#<n>` numbers, and then append `## Follow-Up Issues` directly below `## Merge Danger` listing each item as `- #<n> (\`<label>\`, \`<Severity>\`) — <one-line summary>`. A missing `docs/agents/issue-tracker.md` is never a reason to omit the section.
5. **Attach the body (never double-quote raw Markdown with backticks in a shell command):**
   * **Forgejo (REST API via single-quoted heredoc piped through `node`):**
     ```sh
     # Resolve FORGEJO_HOST via Step 2 canonical order (fail fast if unset)
     FORGEJO_HOST="${FORGEJO_HOST%/}"
     [ -n "$FORGEJO_HOST" ] || { echo "FORGEJO_HOST is unset (set FORGEJO_URL, ~/.config/forgejo/host, or HTTP(S) forgejo remote)" >&2; exit 1; }
     node -e 'process.stdout.write(JSON.stringify({ body: require("node:fs").readFileSync(0, "utf8") }))' <<'EOF' \
       | curl -fsS -X PATCH \
         -H "Authorization: token $(cat ~/.config/forgejo/token)" \
         -H "Content-Type: application/json" \
         --data-binary @- \
         "${FORGEJO_HOST}/api/v1/repos/<owner>/<repo>/pulls/<index>"
     <markdown body>
     EOF
     ```
     *(Or with `tea`: write to `BODY_FILE="$(mktemp)"` with `<<'EOF'`, run `tea pulls edit <index> --description "$(cat "$BODY_FILE")"`, then `rm -f "$BODY_FILE"`.)*
   * **GitHub (`gh` CLI via single-quoted heredoc on stdin):**
     ```sh
     gh pr edit <number> --body-file - <<'EOF'
     <markdown body>
     EOF
     ```
   Then report the PR URL to the user.

Do not draft step 4 before the PR exists. Do not push before commits exist on the branch. If any step fails, stop and report the exact failing step rather than opening duplicate PRs.
