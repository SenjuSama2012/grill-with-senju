# Issue tracker: Forgejo

Issues and pull requests for this repo live on Forgejo. `commit-push-pr` pushes to the `forgejo` remote and opens pull requests here.

- **Remote:** `forgejo` (`git remote get-url forgejo`)
- **Host:** Resolved dynamically via `$FORGEJO_URL` -> `~/.config/forgejo/host` -> `git remote get-url forgejo` origin (never hardcode private LAN IPs)
- **Repo:** Derived dynamically (`<owner>/<repo>`) from `git remote get-url forgejo` (stripping trailing `.git`)
- **Auth:** API token in `~/.config/forgejo/token` (never commit it). Header `Authorization: token $(cat ~/.config/forgejo/token)`. Git pushes use `~/.config/forgejo/git-credential` or SSH.

## Leftover findings & labels

Goldfish (Round 2), Code Review (after its single fix pass), and optional Fuzz Gate (`skills/fuzz-gate/SKILL.md`, after its single remediation sweep) file leftover non-blocking `Major` and non-trivial `Minor`/smell findings as Forgejo issues instead of looping or leaving them only in a report.

- **Labels:**
  - `ready-for-agent` (`#2f855a`) — implementation-ready ticket tag.
  - `goldfish-followup` (`#d97706`) — deferred Round 2 spec findings from `skills/goldfish/SKILL.md`.
  - `review-followup` (`#7c3aed`) — deferred post-pass findings from `skills/code-review/SKILL.md`.
  - `fuzz-followup` (`#0891b2`) — deferred exploratory fuzz findings from `skills/fuzz-gate/SKILL.md`.
  Create any missing label once with `POST /api/v1/repos/<owner>/<repo>/labels` (`{"name":"<label>","color":"<hex>"}`), then send its id on the issue.
- **Create:** `POST /api/v1/repos/<owner>/<repo>/issues` with `title`, `body`, and `labels` (or `tea issues create` when logged into this host).
- **Required structure (Agent-Ready):** Every follow-up issue must follow the 7-section template in `skills/goldfish/SKILL.md` / `skills/code-review/SKILL.md` / `skills/fuzz-gate/SKILL.md` (`Context`, `Finding`, `Why It Matters`, `Affected Surface`, `Proposed Fix / Decision Needed`, `Acceptance Criteria`, `Out of Scope`), always citing the exact repo-relative **Spec / Source Path**, **Report Path**, and `path:Lstart-Lend` references so a cold downstream agent can pull and fix `#<n>` end-to-end.
- **Do not skip** because this file was missing at the start of a pass. File on the same host and repo `commit-push-pr` pushes to; use `## Deferred Follow-Ups` only when the Forgejo API cannot be reached.

`commit-push-pr` lists every `goldfish-followup`, `review-followup`, and `fuzz-followup` issue under `## Follow-Up Issues` on the PR (and runs a pre-PR safety check to file any unfiled leftovers if the API is reachable).

## When a skill says "publish to the issue tracker"

Create a Forgejo issue on `<owner>/<repo>` (derived from `git remote get-url forgejo`).

## When a skill says "fetch the relevant ticket"

`GET /api/v1/repos/<owner>/<repo>/issues/<number>` plus its comments, or `tea issues <number> --comments`.
