<div align="center">
  <img src="assets/logo.png" alt="Grill with Senju" width="180" />

  <h1>Grill with Senju</h1>

  <p>
    <strong>A zero-dependency AI engineering skill pack for disciplined design, adversarial spec verification, and autonomous delivery.</strong>
  </p>

  <p>
    <a href="https://github.com/SenjuSama2012/grill-with-senju/actions/workflows/ci.yml">
      <img src="https://github.com/SenjuSama2012/grill-with-senju/actions/workflows/ci.yml/badge.svg" alt="CI" />
    </a>
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-C8A24A.svg" alt="License: MIT" />
    </a>
    <img src="https://img.shields.io/badge/node-20%2B-339933.svg?logo=node.js&logoColor=white" alt="Node 20+" />
    <img src="https://img.shields.io/badge/dependencies-zero-8B1E24.svg" alt="Zero Dependencies" />
    <img src="https://img.shields.io/badge/skills-30-1E1E24.svg" alt="30 Skills" />
  </p>

  <p>
    <em>Works out of the box with <strong>Antigravity</strong>, <strong>Claude Code</strong>, and <strong>Cursor</strong> · Built for <strong>Forgejo</strong> &amp; <strong>GitHub</strong></em>
  </p>
</div>

---

**Grill with Senju** combines Matt Pocock's engineering discipline, a zero-dependency local browser Card UI (`grill-with-ui`), and the **Elephant-Goldfish** spec verification gate into one portable skill pack.

**Node 20 or newer. Zero npm packages. Zero build step.**

> Tip: Open [`overview.html`](overview.html) in any browser for a one-page visual summary of the full cycle.

## The 3-Touchpoint Cycle

```mermaid
flowchart LR
    T1["Touchpoint 1: Design<br/>(You + Agent · Elephant)<br/>Card UI · GLOSSARY · ADRs · Spec"]
    T2["Touchpoint 2: Goldfish Gate<br/>(Max 2 Rounds)<br/>Naive · Skeptic · Hostile"]
    AUTO["Autonomous Build Engine<br/>to-tickets → implement-spec (TDD)<br/>→ single-pass code-review → PR"]
    T3["Touchpoint 3: Final Review<br/>(You)<br/>Review PR + Follow-Up Issues → Merge"]

    T1 --> T2 --> AUTO --> T3
```

1. **Touchpoint 1 — Front-End Design (`You + Agent` · "The Elephant")**
   - **Multi-session effort:** Run `skills/wayfinder/SKILL.md` to map decision tickets on Forgejo, GitHub, or local markdown (`.scratch/<effort>/decisions/`).
   - **Single session:** Run `skills/grill-with-docs/SKILL.md`, combining `grilling` + `domain-modeling` through the local Card UI transport (`skills/grill-with-ui/SKILL.md`).
   - Questions appear in **both chat and the Card UI**. Settled terms land in `GLOSSARY.md` immediately; ADRs land in `docs/adr/` only for hard-to-reverse trade-offs. Ends with one buildable spec on disk — **no product code yet**.
2. **Touchpoint 2 — Goldfish Gate (Token-Capped Spec Review · Max 2 Rounds)**
   - Run `skills/goldfish/SKILL.md` on the written spec.
   - Spawns three **isolated, read-only subagents** (`Naive`, `Skeptic`, `Hostile`) in parallel with zero chat history and a 4-level severity rubric (`Blocker`, `Major`, `Minor`, `Nit`).
   - **Early-exits after Round 1** on a clean spec (0 valid `Blocker`/`Major` findings). Otherwise fixes Round 1 findings, batches only true human decisions (`Hand back`), and runs Round 2 — auto-filing any leftover non-blocking `Major` items as `goldfish-followup` issues instead of looping forever.
3. **Autonomous Build Engine (Hands-Off)**
   - Once Goldfish passes, `skills/grill-with-senju/SKILL.md` chains straight through:
     `to-tickets` → `implement-spec` (TDD + parallel slices + single-pass two-axis `code-review`, filing non-blocking leftovers as `review-followup` issues) → `commit-push-pr` (pushes explicitly to Forgejo or GitHub and attaches a structured `pr` body + `## Follow-Up Issues`).
4. **Touchpoint 3 — Final Review (`You`)**
   - Review the pull request on Forgejo or GitHub, inspect the code-review summary and follow-up issue links, and merge.

---

## Quickstart: Install Into Any Project

Clone the pack:

```sh
git clone https://github.com/SenjuSama2012/grill-with-senju.git
cd grill-with-senju
```

Install all 30 skills, `scripts/skill-tool.mjs`, `scripts/pre-push-leak-check.mjs`, editor symlinks (`.agents/skills`, `.cursor/skills`, `.claude/skills`), and cross-agent rules (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/senju-chat.mdc`) into any target repo:

```sh
./install-senju.sh --into /path/to/your-project
```

> **Note:** `--into` replaces any pre-existing `skills/<name>` directory of the same name in the target repo. Run with `--dry-run` first to preview changes.

### Installer Flags

| Command | What it does |
| --- | --- |
| `./install-senju.sh --into <dir>` | Install skills, scripts, symlinks, and agent rules into a target project |
| `./install-senju.sh --dry-run --into <dir>` | Preview all changes without writing |
| `./install-senju.sh` | Link this kit repo, upsert root `AGENTS.md`/`CLAUDE.md`, and run checks |
| `./install-senju.sh --strict-forgejo` | Fail if Forgejo is unreachable (default warns locally and succeeds offline) |
| `./install-senju.sh --strict-leak-check` | Fail if `pre-push-leak-check.mjs --full-tree` flags leaks in an external target |
| `./install-senju.sh check` | Read-only machine verification (`smoke.mjs` in temp dir + full-tree leak check) |

After installing into a new project, run `setup-matt-pocock-skills` once to scaffold `docs/agents/issue-tracker.md` (Forgejo or GitHub) and `docs/agents/domain.md`.

---

## What's Inside (30 Skills)

All 30 skills auto-discover across **Antigravity**, **Claude Code**, and **Cursor**. See [`skills/README.md`](skills/README.md) for the full inventory.

### Local Grill with Senju Skills (13)

| Category | Skills |
| --- | --- |
| **Orchestration & Interview** | `grill-with-senju`, `grill-with-docs`, `grill-with-ui`, `skill-tool` |
| **Verification & Delivery** | `goldfish`, `issue-runner`, `commit-push-pr`, `public-release` |
| **Engineering & Quality Floors** | `security-standards`, `ui-ux-standards`, `rust-best-practices`, `typescript-best-practices`, `react-best-practices` |

### Vendored Matt Pocock Skills (17 · v1.3.2)

`wayfinder`, `grilling`, `domain-modeling`, `grill-me`, `to-spec`, `to-tickets`, `implement`, `implement-spec`, `tdd`, `code-review`, `setup-matt-pocock-skills`, `codebase-design`, `diagnosing-bugs`, `improve-codebase-architecture`, `pr`, `research`, `prototype`.

---

## Local Card UI (`grill-with-ui`)

Zero-dependency local browser UI bound strictly to `127.0.0.1` with CSRF protection, blocking `wait` mode, OpenUI A/B/C layout previews, and session resume.

<details>
<summary><strong>Expand Card UI CLI usage &amp; session files</strong></summary>

All commands work identically inside any target project via `skills/grill-with-ui/`:

```sh
# 1. Create a session
node skills/grill-with-ui/server.mjs new --topic "Feature design" --intent "Settle architecture before spec"

# 2. Start the server in the background (prints {"type":"ready","url":"http://127.0.0.1:<port>/",...})
node skills/grill-with-ui/server.mjs serve --session <session-dir> &

# 3. Publish question cards (never edit state.json by hand; start Round 1 with handled: 0)
node skills/grill-with-ui/server.mjs patch --session <session-dir> <<'JSON'
{
  "agent": { "status": "waiting", "handled": 0 },
  "terms": [{ "term": "Glossary", "def": "The project's own words.", "avoid": ["context file"] }],
  "questions": [{
    "id": "q1",
    "round": 1,
    "title": "Where does a term land?",
    "body": "The next session should not invent the word again.",
    "level": "careful",
    "levelReason": "high stakes, close call",
    "options": [
      { "k": "A", "text": "GLOSSARY.md, the moment it settles.", "ratings": { "ux": "good", "correct": "good", "risk": "mixed", "cost": "good" } },
      { "k": "B", "text": "The chat is enough.", "ratings": { "ux": "poor", "correct": "poor", "risk": "poor", "cost": "good" } }
    ],
    "rec": { "option": "A", "why": "The glossary is the shared language. The spec is the plan." }
  }]
}
JSON

# 4. Wait for the user to click "Send to agent" (default 600s timeout; exits 124 on timeout)
node skills/grill-with-ui/server.mjs wait --session <session-dir> --timeout 600
```

Other commands:
- `node skills/grill-with-ui/monitor.mjs --session <dir>` — persistent monitor wrapper copying each Send to `<session>/wake.jsonl` and forwarding NDJSON events.
- `node skills/grill-with-ui/server.mjs stop --session <dir>` — cleanly stop a running Card UI server.
- `node skills/grill-with-ui/server.mjs list` — list sessions with open question counts, pending Sends, and live URLs.
- `node skills/grill-with-ui/server.mjs pending --session <dir>` — print Sends past `agent.handled`.
- `node skills/grill-with-ui/server.mjs url --session <dir>` — print the live URL (verifies PID liveness).

Sessions live under `~/.grill-with-senju/sessions/<id>/` (override with `GRILL_HOME`; falls back automatically to `/tmp/grill-with-senju-<uid>` with `0700` permissions in read-only sandboxes).

| File | Who writes it |
| --- | --- |
| `state.json` | The agent, only through `patch` |
| `events.jsonl` | The page (`POST /send`), one Send per line |
| `wake.jsonl` | `monitor.mjs`, a copy of each Send |
| `server.json` | `server.mjs`: url, port, pid |

Verify the full server, patch, wait/timeout, CSRF, hook stdout isolation, and PID checks:

```sh
node smoke.mjs
```

</details>

---

## Forgejo, GitHub & Security

- **Forgejo (self-hosted):** Resolves host dynamically via `$FORGEJO_URL` → `~/.config/forgejo/host` → `docs/agents/issue-tracker.md` → `git remote get-url forgejo` (zero hardcoded IPs), with `tea` or Forgejo REST API support.
- **GitHub:** When `docs/agents/issue-tracker.md` specifies GitHub (or an `origin` GitHub remote is used), `commit-push-pr`, `goldfish`, `code-review`, and `issue-runner` automatically use `git push -u origin HEAD` and the `gh` CLI.
- **Fail-closed leak gate:** Run `node scripts/pre-push-leak-check.mjs --full-tree` before pushing (and enforced automatically in [`.github/workflows/ci.yml`](.github/workflows/ci.yml)). See [`SECURITY.md`](SECURITY.md) for vulnerability reporting and security guarantees.

---

## Repository Layout

<details>
<summary><strong>Expand directory tree</strong></summary>

```text
grill-with-senju/
  README.md                 Workflow overview, quickstart, and architecture
  LICENSE                   MIT license (plus skills/POCOCK-LICENSE)
  SECURITY.md               Private vulnerability reporting & security model
  AGENTS.md                 Cross-agent rules (Antigravity / Codex)
  CLAUDE.md                 Cross-agent rules (Claude Code)
  overview.html             One-page visual summary
  install-senju.sh          Cross-project installer + machine checks
  smoke.mjs                 End-to-end Card UI server/wait/monitor test suite
  server.mjs                Root shim -> skills/grill-with-ui/server.mjs
  monitor.mjs               Root shim -> skills/grill-with-ui/monitor.mjs
  page.html                 Symlink -> skills/grill-with-ui/page.html
  .env.example              Documented optional environment variables
  assets/
    logo.png                Project crest
  .github/workflows/
    ci.yml                  Hardened CI (leak check + smoke suite)
  scripts/
    skill-tool.mjs          Prints SKILL.md paths + text for hosts using it
    pre-push-leak-check.mjs Zero-dependency secret/PII pre-push & full-tree leak gate
  docs/                     Architecture & review records
  issues/                   Process issue log
  .cursor/rules/            Cursor rule (mirrored into AGENTS.md / CLAUDE.md)
  .agents/skills/           Symlink per skill -> ../../skills/<name>
  .cursor/skills/           Symlink per skill -> ../../skills/<name>
  .claude/skills/           Symlink per skill -> ../../skills/<name>
  skills/                   30 skills (17 Pocock v1.3.2 + 13 Senju/local skills)
```

</details>

---

## Acknowledgments & License

- Core engineering workflow skills vendored and adapted from [Matt Pocock (`mattpocock/skills`)](https://github.com/mattpocock/skills) (v1.3.2, MIT — see [`skills/POCOCK-LICENSE`](skills/POCOCK-LICENSE)).
- Forged through real-world iteration across personal homelab and desktop software projects.
- Released under the **[MIT License](LICENSE)**.
