# Grill with Senju — Audit & v2 Streamline Plan

> **Goal:** A personal, Forgejo-hosted homelab skill kit that runs software development with **minimal human interruption** — keeping you in the loop only at **3 touchpoints** (Front-end design, Goldfish decisions, Final PR review) while automating everything in between.

---

## 1. Current Audit (Findings to Fix)

| # | Area | Severity | File(s) | Problem | Planned v2 Fix |
| --- | --- | --- | --- | --- | --- |
| 1 | Cross-project install | Blocker | `install-senju.sh`, `scripts/skill-tool.mjs` | `--into <dir>` copies `skills/` and `.cursor/rules/senju-chat.mdc`, but omits `scripts/skill-tool.mjs`, leaving `grill-with-docs` and `grill-with-ui` referencing a missing script. | Bundle `skill-tool.mjs` (or remove the indirection where hosts read `SKILL.md` directly) and ensure `--into` installs everything self-contained. |
| 2 | Skill visibility | Blocker | 12 `skills/*/SKILL.md` files | `disable-model-invocation: true` hides 12 of 23 skills (`wayfinder`, `grill-with-docs`, `grill-with-ui`, `grill-with-senju`, `to-spec`, `to-tickets`, `implement`, `implement-spec`, `commit-push-pr`, `setup-matt-pocock-skills`, etc.) from agent auto-discovery in Antigravity and similar hosts. | Remove `disable-model-invocation: true` where auto-discovery/chaining is wanted; keep it only on truly destructive or manual-only gates (if any), and generate explicit slash-command wrappers where supported. |
| 3 | Goldfish pipeline break | Blocker | `skills/grill-with-docs/SKILL.md`, `skills/grill-with-ui/SKILL.md`, `skills/grill-with-senju/SKILL.md` | `grill-with-docs` and `grill-with-ui` jump straight from writing the spec into `implement`, skipping the Goldfish gate required by `README.md` and `grill-with-senju`. | Enforce one unified pipeline order across every skill: `Design (Wayfinder / Grill) -> Spec -> Goldfish -> Auto-Build & Review -> PR`. |
| 4 | Card-UI hook corruption | Major | `skills/grill-with-ui/server.mjs`, `monitor.mjs` | `wakeAgent()` spawns `GRILL_AGENT_CMD` with inherited `stdout`, mixing arbitrary hook logs into the NDJSON stream parsed by `monitor.mjs` (can drop `wake.jsonl` events). | Pipe or redirect hook `stdout` to `stderr` (or a log file) so `server.mjs` stdout stays strictly valid NDJSON; check/log non-zero exit codes. |
| 5 | Card-UI polling bugs | Major | `skills/grill-with-ui/page.html` | 1s `poll()` unconditionally re-renders the DOM: re-enables `#send` mid-flight (double sends), wipes unfocused `#free`/`#thread` textareas, and clears Send error messages after 1s. | Diff state before re-rendering, track an `inFlight` lock on `#send`, preserve both textarea drafts regardless of focus, and keep send errors until dismissed or retried. |
| 6 | Stale server URL & sandbox paths | Major | `skills/grill-with-ui/server.mjs`, `smoke.mjs` | `url` prints `server.json` without checking if `pid` is alive; default `~/.grill-with-senju` fails in sandboxed runs when `$HOME` is read-only. | Verify PID liveness (`process.kill(pid, 0)`) in `url`; support workspace-local fallback or clean `GRILL_HOME` handling in `smoke.mjs`. |
| 7 | Git push target bug | Major | `skills/commit-push-pr/SKILL.md` | Runs bare `git push`, which pushes to `origin` on cloned repos instead of `forgejo`. | Always push explicitly to the configured Forgejo remote (`git push -u forgejo HEAD`) and pre-check credential helper existence. |
| 8 | Missing Forgejo tracker template | Major | `skills/setup-matt-pocock-skills/` | Only ships GitHub, GitLab, and local markdown templates; no native Forgejo template. | Add `issue-tracker-forgejo.md` using `tea` + Forgejo REST API (`~/.config/forgejo/token`, configurable `FORGEJO_URL`), and default to it for homelab repos. |
| 9 | Missing cross-agent rules | Major | `.cursor/rules/senju-chat.mdc`, `install-senju.sh` | Chat-transcript rule only installs for Cursor; Claude Code (`CLAUDE.md`) and Antigravity/generic (`AGENTS.md`) never receive the chat rule, PR-skill rule, or autonomous-mode contract. | Scaffold/merge a clean `## Grill with Senju` block into `AGENTS.md` / `CLAUDE.md` alongside `.cursor/rules/`. |
| 10 | Missing `GRILL_AGENT_CMD` bridge | Major | `README.md`, `.env.example` | Server warns when `GRILL_AGENT_CMD` is unset, but no working reference bridge script exists. | Ship a clean reference hook script (or document direct polling/MCP/subagent integration depending on host harness). |
| 11 | Missing `triage` / dangling labels | Minor | `skills/to-spec/SKILL.md`, `skills/to-tickets/SKILL.md`, `skills/setup-matt-pocock-skills/SKILL.md` | `to-spec` and `to-tickets` apply `ready-for-agent` even though `triage` is not vendored and `triage-labels.md` is skipped. | Either vendor `triage` or decouple default Forgejo labels from `triage` installation. |
| 12 | Overlapping grill skills | Cleanup | `grill-with-senju`, `grill-with-docs`, `grill-with-ui`, `skills/README.md` | `grill-with-docs` and `grill-with-ui` are near-duplicates (both 48 lines); `grill-with-senju` overlaps both and points at root `server.mjs`; `skills/README.md` still claims `grill-with-docs` is a one-liner and Pocock files are unedited. | Consolidate into one clear front-end entry skill + one focused UI transport layer; separate vendored upstream files from local overrides clearly. |
| 13 | Hardcoded repo leaks | Cleanup | `README.md`, `skills/grill-with-senju/SKILL.md`, `.env.example`, `install-senju.sh`, `skills/goldfish/SKILL.md` | References to personal project names, hardcoded stack assumptions, and local agent profile paths. | Keep Forgejo homelab defaults configurable via env/config, remove project-specific leaks, and make stack per-project. |
| 14 | Stale docs & Goldfish review debt | Cleanup | `overview.html`, `README.md`, `docs/goldfish-review.md` | `overview.html` marks Goldfish as "Placeholder" and orders it before Card UI; `README.md` contradicts itself on who runs `GRILL_AGENT_CMD`; round 1 Goldfish review failed with ~15 open `Fix` items. | Rebuild `overview.html` and `README.md` to match v2, then re-run Goldfish until 2 clean rounds pass. |

---

## 2. Target v2 Architecture — The 3-Touchpoint Pipeline

To eliminate constant agent interruptions (the Hermes problem) while keeping tight quality control, every step is explicitly classified as **Human-in-the-Loop** or **Autonomous**:

```mermaid
flowchart LR
  subgraph T1["Touchpoint 1 · Design (You + Agent)"]
    A["Wayfinder (multi-session)<br/>or Grill with Docs (1 session)"] --> B["Grill with UI Card Page<br/>(decisions + GLOSSARY.md + ADRs)"]
    B --> C["Spec Written on Disk"]
  end

  subgraph T2["Touchpoint 2 · Goldfish Gate (Auto-Fix + Escalate)"]
    C --> D["3 Isolated Readers in Parallel<br/>(Naive · Skeptic · Hostile)"]
    D --> E{"Finding Triage"}
    E -->|"Fix / Contest / Drop"| F["Agent Auto-Fixes Spec<br/>(no interruption)"]
    E -->|"Hand Back (needs your call)"| G["Single Batched Prompt<br/>for Your Approvals"]
    F --> H{"Clean Round?<br/>(no open Blocker/Major)"}
    G --> H
    H -->|"No (up to 5 rounds)"| D
  end

  subgraph AUTO["Autonomous Build Engine (Hands-Off)"]
    H -->|"2 Clean Rounds / Approved"| I["to-tickets<br/>(Forgejo or local slices)"]
    I --> J["implement-spec + TDD<br/>(parallel slices on branch)"]
    J --> K["code-review<br/>(Standards + Spec in parallel)"]
    K -->|"Auto-fixable issues"| J
    K -->|"Clean"| L["commit-push-pr<br/>(Forgejo PR + pr body)"]
  end

  subgraph T3["Touchpoint 3 · Final Review (You)"]
    L --> M["Review Forgejo PR<br/>+ Code Review Summary"]
  end
```

### How Goldfish Stays Fast Without Nagging You
1. **True isolation:** Explicitly require the host to spawn 3 parallel read-only subagents with zero chat history (just `spec path` + `fence` + role rubric) so models never roleplay all 3 in one context window.
2. **Autonomous triage by default:**
   - **Auto-Fix:** Missing details already answered by the codebase, internal spec contradictions, broken paths/names -> agent fixes silently and logs it in `stranger-read-report.md`.
   - **Auto-Contest / Auto-Drop:** Already answered in the spec, out-of-fence findings, or minor nits -> resolved without bothering you.
   - **Batch Hand-Backs:** Only genuine product/trade-off ambiguities that live solely in your head get collected into **one concise decision batch** (ideally right on the Grill with UI card page or one short chat turn).
3. **Clear exit gate:** Once 2 clean rounds pass (or you approve the final hand-back batch), the pipeline transitions straight into `to-tickets` -> `implement-spec` -> `code-review` -> `commit-push-pr` without asking "Should I continue?" at every step.

---

## 3. Upstream Reference Synthesis

How the three inspiring repos (plus Google's **Elephant-Goldfish Model**) fit together cleanly — and what was lost in the v1 merge:

| Source | What It Owns | What v1 Kept | What v1 Lost / Should Pull Back |
| --- | --- | --- | --- |
| **[mattpocock/skills](https://github.com/mattpocock/skills)** | Core engineering discipline: `wayfinder`, `grill-with-docs`, `domain-modeling`, `to-spec`, `to-tickets`, `implement-spec` (parallel worktrees + TDD), `code-review`, `pr` | 18 vendored skills pinned at v1.3.2 | Clean handoff chain (`to-spec` → `to-tickets` → `implement-spec`) got broken by custom edits to `grill-with-docs` and `disable-model-invocation: true` hiding half the chain. |
| **[jasonku09/grill-with-ui](https://github.com/jasonku09/grill-with-ui)** | Zero-dependency local Card UI (`server.mjs` + `page.html`), atomic `patch`, non-linear staging, per-question threads | Basic `new`/`serve`/`patch`/`pending`/`url`, card layout, rating chips, threads | **1) `wait` mode** (foreground blocking wait on `events.jsonl` for harnesses without persistent background monitors — explains why `overview.html` claimed wait mode existed while `server.mjs` didn't have it). **2) `resume` / session listing** for queued offline answers. **3) Visual prototype hook** (`Explore Deeper` / inline HTML preview link) for UI questions. |
| **[intelligentrascal/skills](https://github.com/intelligentrascal/skills)** | Unified **One Local Hub** wrapping Matt Pocock's `grill-me`, `grill-with-docs`, and `wayfinder` + a **Live Wayfinder Ticket Board** | Idea of pairing Pocock + Card UI | Unified hub + live Wayfinder board instead of 3 overlapping/contradicting `grill-*` skills (`grill-with-senju`, `grill-with-docs`, `grill-with-ui`). |
| **Elephant-Goldfish Model (EGM)** *(Dave Rensin / Google)* | Strict separation between the **Elephant** (long-context planner — *never writes code*) and **Goldfish** (stateless, zero-chat-memory spec reviewers) + post-build **Drift Check** | 3-reader Goldfish protocol (`Naive`, `Skeptic`, `Hostile`) | **1) Hard isolation enforcement** (mandatory fresh read-only subagents). **2) Auto-triage** (auto-fix unambiguous findings, batch only human trade-offs). **3) Drift check** inside `code-review` comparing final diff back against the spec. |

---

## 4. v2 Implementation Status

- [x] **Phase 1 — Clean Core & Skill Consolidation**
  - Collapsed `grill-with-senju`, `grill-with-docs`, and `grill-with-ui` into a unified 3-touchpoint workflow with zero contradictory handoffs.
  - Removed `disable-model-invocation: true` across skills so Antigravity, Claude Code, and Cursor auto-discover the full pipeline.
  - Upgraded `goldfish` with mandatory 3 isolated read-only subagents, reader prompt templates, 4-level severity rubric (`Blocker`/`Major`/`Minor`/`Nit`), autonomous auto-fix triage, and single-batch Hand-Back escalation.
  - Added first-class Forgejo tracker template (`skills/setup-matt-pocock-skills/issue-tracker-forgejo.md`), fixed `commit-push-pr` (`git push -u forgejo HEAD`), and added `AGENTS.md`/`CLAUDE.md` rule injection + `scripts/skill-tool.mjs` copy to `install-senju.sh`.
  - Stripped hardcoded stack (`Rust, Tauri...`), `valdorian`, and `gamer-dad` leaks from core kit docs/skills.
- [x] **Phase 2 — Card UI & Transport Upgrade**
  - Fixed `server.mjs` (isolated `GRILL_AGENT_CMD` stdout to stderr, PID liveness check in `url`, sandbox-safe `GRILL_HOME` fallback).
  - Added `server.mjs wait --timeout` (exits `124` cleanly on timeout; never treats timeout as approval) and `server.mjs list` for session discovery/resume.
  - Fixed `page.html` (diffed state renders, `inFlight` lock on `#send`, preserved unfocused drafts, persistent send error display, pending queue indicator).
- [x] **Phase 3 — Docs & Verification**
  - Synced `README.md`, `skills/README.md`, `.env.example`, and `overview.html`.
  - Expanded `smoke.mjs` and verified end-to-end plus `--into` target repo installation.


