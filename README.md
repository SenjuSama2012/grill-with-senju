<div align="center">
  <img src="assets/logo.png" alt="Grill with Senju" width="190" />

  <h1>Grill with Senju</h1>

  <p>
    <strong>Make your AI coding agent think before it builds — with only 3 human check-ins.</strong>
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
    <img src="https://img.shields.io/badge/skills-39-1E1E24.svg" alt="39 Skills" />
    <a href="https://github.com/SenjuSama2012/grill-with-senju/wiki">
      <img src="https://img.shields.io/badge/docs-Wiki-C8A24A.svg" alt="Wiki" />
    </a>
  </p>

  <p>
    Works with <strong>Antigravity</strong> · <strong>Claude Code</strong> · <strong>Cursor</strong> &nbsp;|&nbsp; Built for <strong>Forgejo</strong> &amp; <strong>GitHub</strong>
  </p>
</div>

<br />

## What Is This? *(The Plain-English Version)*

AI coding agents are like ridiculously fast contractors: if you wave your hands and say *"build me a deck,"* they will happily start hammering before asking where the door is.

**Grill with Senju** is a portable playbook of **39 AI skills** that flips the script:

1. **First, the AI interviews *you*.** It asks sharp, structured questions in both chat and a clean local browser Card UI until the plan is crystal clear — zero code written yet.
2. **Next, three skeptical AIs try to break the plan.** Three fresh, isolated reviewers (*Naive*, *Skeptic*, and *Hostile*) read the spec cold with zero memory of your chat and catch blind spots before a single line of code is written.
3. **Then, the AI builds, tests, reviews, and opens the PR on its own.** You step back in at the end to review the finished pull request and hit merge.

**Node 20+. Zero npm packages. Zero build step.**

> Want a one-page visual tour? Open [`overview.html`](overview.html) in your browser, or jump straight into the **[Project Wiki](https://github.com/SenjuSama2012/grill-with-senju/wiki)**.

<br />

## How the 3-Touchpoint Cycle Works

```mermaid
flowchart LR
    T1["1. Design (You + Agent)<br/>Card UI · Glossary · Spec"]
    T2["2. Goldfish Gate (Max 2 Rounds)<br/>Naive · Skeptic · Hostile"]
    AUTO["Autonomous Build Engine<br/>Tickets → TDD → Review → PR"]
    T3["3. Final Review (You)<br/>Inspect PR & Merge"]

    T1 --> T2 --> AUTO --> T3
```

| Stage | Who's Driving | What Happens |
| :--- | :--- | :--- |
| **Touchpoint 1 — Design** *("The Elephant")* | You + Agent | Answer questions in chat or the local Card UI (`grill-with-ui`). Settled terms land in `GLOSSARY.md`, big trade-offs land in ADRs, and you finish with one concrete spec. |
| **Touchpoint 2 — Goldfish Gate** | 3 Isolated AIs *(max 2 rounds)* | Three read-only subagents (`Naive`, `Skeptic`, `Hostile`) audit the spec with zero chat history. Clean Round 1 exits immediately; Round 2 fixes defects and files non-blocking leftovers as issues instead of looping forever. |
| **Autonomous Build Engine** | Agent *(hands-off)* | Breaks the spec into tickets (`to-tickets`), builds them test-first (`implement-spec` + `tdd`), runs a single-pass two-axis `code-review`, and opens a structured PR (`commit-push-pr`). |
| **Touchpoint 3 — Final Review** | You | Read the PR summary, evidence, merge danger, and any linked follow-up issues — then merge. |

<br />

## Quickstart *(2 Minutes)*

Clone the skill pack:

```sh
git clone https://github.com/SenjuSama2012/grill-with-senju.git
cd grill-with-senju
```

Install all 39 skills, helper scripts, leak-check, UI slop & DB hygiene gates, and cross-agent rules (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/`) into any project:

```sh
./install-senju.sh --into /path/to/your-project
```

> **Preview first?** Run `./install-senju.sh --dry-run --into /path/to/your-project` to see every change before anything is written.

Once installed in a new project, run `setup-matt-pocock-skills` once to scaffold your tracker config (Forgejo or GitHub) and domain docs.

<details>
<summary><strong>All installer flags &amp; verification commands</strong></summary>

<br />

| Command | What it does |
| :--- | :--- |
| `./install-senju.sh --into <dir>` | Install skills, scripts, symlinks, and cross-agent rules into a target project |
| `./install-senju.sh --dry-run --into <dir>` | Preview all changes without writing |
| `./install-senju.sh` | Link this kit repo, upsert root `AGENTS.md`/`CLAUDE.md`, and run checks |
| `./install-senju.sh --strict-forgejo` | Fail if Forgejo is unreachable (default warns locally and succeeds offline) |
| `./install-senju.sh --strict-leak-check` | Fail if `pre-push-leak-check.mjs --full-tree` flags leaks in an external target |
| `./install-senju.sh --strict-ui-check` | Fail if `ui-slop-check.mjs --full-tree` flags hard UI/motion violations in an external target |
| `./install-senju.sh --strict-db-check` | Fail if `db-hygiene-check.mjs --full-tree` flags hard DB/migration/cache violations in an external target |
| `./install-senju.sh check` | Read-only machine check (`smoke.mjs` in temp dir + full-tree leak, UI slop & DB hygiene checks) |
| `node smoke.mjs` | Run the full end-to-end Card UI, CSRF, wait/timeout, leak-check, UI slop-check, and DB hygiene test suite |

</details>

> **Testing an Experimental Branch with `git worktree`:** Keep your stable clone on `main` and spin up a sibling worktree when dogfooding an experimental branch (e.g., `git worktree add ../grill-with-senju-exp feat/creative-ui-ux`). Install from that worktree via `../grill-with-senju-exp/install-senju.sh --into /path/to/app`; external installs automatically stamp `<!-- senju-source: <branch>@<short-sha> -->` inside the target's `AGENTS.md`/`CLAUDE.md`. Re-run `./install-senju.sh --into /path/to/app` from `main` anytime to switch back.

<br />

## What's Inside *(39 Auto-Discoverable Skills)*

Every skill auto-discovers across **Antigravity**, **Claude Code**, and **Cursor**. See [`skills/README.md`](skills/README.md) or the **[Skills Catalog Wiki](https://github.com/SenjuSama2012/grill-with-senju/wiki/Skills-Catalog)** for the full breakdown.

### Senju Orchestration, Verification & Quality Floors *(22)*

| Area | Skills |
| :--- | :--- |
| **Workflow & Card UI** | `grill-with-senju`, `grill-with-docs`, `grill-with-ui`, `skill-tool`, `research-pack` |
| **Adversarial Review & Delivery** | `goldfish`, `fuzz-gate`, `issue-runner`, `commit-push-pr`, `retro`, `public-release` |
| **Creative UI, Motion & Hardening** | `creative-ui-design`, `ui-ux-standards`, `ui-ux-best-practices`, `motion-best-practices`, `security-standards`, `desktop-os-nuances` |
| **Language, Persistence & Protocol Quality Floors** | `rust-best-practices`, `typescript-best-practices`, `react-best-practices`, `database-standards`, `mcp-standards` |

### Vendored Engineering Discipline *(17 · Matt Pocock v1.3.2+)*

`wayfinder` · `grilling` · `domain-modeling` · `grill-me` · `to-spec` · `to-tickets` · `implement` · `implement-spec` · `tdd` · `code-review` · `setup-matt-pocock-skills` · `codebase-design` · `diagnosing-bugs` · `improve-codebase-architecture` · `pr` · `research` · `prototype`

<br />

## Built-In Safety & Delivery

- **Local-Only Card UI:** `grill-with-ui` binds strictly to `127.0.0.1` with per-session CSRF tokens, `0700` session folders, and optional OpenUI A/B/C layout previews.
- **Fail-Closed Leak, UI Slop & DB Hygiene Gates:** `scripts/pre-push-leak-check.mjs` blocks accidental secrets, personal emails, or homelab IPs before they leave your machine; `scripts/ui-slop-check.mjs` catches mechanical UI/UX and motion Hard No-Go violations deterministically; and `scripts/db-hygiene-check.mjs` catches dialect-aware SQLite, PostgreSQL, Redis, and sync/outbox Hard No-Go violations (`PRAGMA synchronous=OFF`, non-`CONCURRENTLY` live indexes, missing `lock_timeout`, `KEYS *`/`FLUSHALL`) with zero LLM tokens. For major milestones, optional `skills/fuzz-gate/` adds stack-agnostic exploratory fuzzing, calibrated `0–10` scorecards, and permanent regression lock-in (supporting an optional user-owned BYO native runner via `SENJU_FUZZ_RUNNER`).
- **AI Co-Author Attribution:** Every AI-assisted commit carries a `Co-Authored-By:` trailer so Forgejo and GitHub credit the models that helped build it.
- **Forgejo + GitHub Native:** Works seamlessly with self-hosted Forgejo (dynamic host resolution, zero hardcoded IPs) and GitHub (`gh` CLI), including 1-to-1 Push Mirrors and clean-history public releases.

See [`SECURITY.md`](SECURITY.md) for vulnerability reporting and security guarantees.

<br />

## Explore the Wiki

Deep-dive guides live in the **[Project Wiki](https://github.com/SenjuSama2012/grill-with-senju/wiki)**:

- **[Home](https://github.com/SenjuSama2012/grill-with-senju/wiki)** — Plain-English overview and quick navigation
- **[How the 3-Touchpoint Cycle Works](https://github.com/SenjuSama2012/grill-with-senju/wiki/How-The-3-Touchpoint-Cycle-Works)** — Step-by-step walkthrough from idea to merged PR
- **[Card UI Guide](https://github.com/SenjuSama2012/grill-with-senju/wiki/Card-UI-Guide)** — `grill-with-ui` CLI commands, session files, and OpenUI previews
- **[Skills Catalog](https://github.com/SenjuSama2012/grill-with-senju/wiki/Skills-Catalog)** — What all 39 skills do and when they run
- **[Forgejo & GitHub Setup](https://github.com/SenjuSama2012/grill-with-senju/wiki/Forgejo-and-GitHub-Setup)** — Self-hosted Forgejo, 1-to-1 Push Mirrors, leak gates, and `Co-Authored-By:` trailers

<details>
<summary><strong>Repository layout</strong></summary>

```text
grill-with-senju/
  README.md                 Overview, quickstart, and acknowledgments
  LICENSE                   MIT license (plus skills/POCOCK-LICENSE)
  SECURITY.md               Private vulnerability reporting & security model
  AGENTS.md                 Cross-agent rules (Antigravity / Codex)
  CLAUDE.md                 Cross-agent rules (Claude Code)
  overview.html             One-page visual summary
  install-senju.sh          Cross-project installer + machine checks
  smoke.mjs                 End-to-end Card UI & leak-check test suite
  assets/logo.png           Project crest
  .github/workflows/ci.yml  Hardened CI (leak check + smoke suite)
  scripts/
    skill-tool.mjs          Prints SKILL.md paths + text for host tools
    pre-push-leak-check.mjs Zero-dependency secret/PII pre-push & full-tree leak gate
    ui-slop-check.mjs       Zero-dependency deterministic UI/UX & motion Hard No-Go gate
    db-hygiene-check.mjs    Zero-dependency dialect-aware SQLite/PG/Redis/sync Hard No-Go gate
  skills/                   39 skills (17 Pocock v1.3.2+ + 22 Senju/local skills)
```

</details>

<br />

## Acknowledgments & Inspirations

**Grill with Senju** is a custom, battle-tested Frankenstein kit — forged across real-world projects and standing on the shoulders of some seriously great open-source work:

- **Matt Pocock** — [mattpocock/skills](https://github.com/mattpocock/skills) *(core engineering workflow skills, vendored v1.3.2+ under MIT — see [`skills/POCOCK-LICENSE`](skills/POCOCK-LICENSE))*
- **jasonku09** — [jasonku09/grill-with-ui](https://github.com/jasonku09/grill-with-ui) *(inspiration and foundation for the local browser Card UI interview transport)*
- **Thesys** — [thesysdev/openui](https://github.com/thesysdev/openui) *(generative UI layout preview layer powering `grill-with-ui`'s A/B/C previews)*
- **Leonardo Maldonado** — [leonardomso/rust-skills](https://github.com/leonardomso/rust-skills) *(inspiration for structured Rust agent skill rules)*
- **Matthias Endler** — [mre/idiomatic-rust](https://github.com/mre/idiomatic-rust) *(idiomatic Rust guidance and patterns)*

## License

Released under the **[MIT License](LICENSE)**.
