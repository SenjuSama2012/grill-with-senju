# Skills Inventory

This directory combines pinned upstream skills from [mattpocock/skills](https://github.com/mattpocock/skills) **v1.3.2+** (`558baad`, MIT — see `POCOCK-LICENSE`) with Grill with Senju's local orchestration, Card UI, Goldfish, and Forgejo skills.

**Notes on v2:**
- `disable-model-invocation: true` was removed from frontmatter so every skill is auto-discoverable across Antigravity, Claude Code, and Cursor.
- `setup-matt-pocock-skills` includes a local `issue-tracker-forgejo.md` template for self-hosted Forgejo.
- `grill-with-docs` is customized to run the interview through `grill-with-ui` and hand off to `goldfish` before any implementation.

## Local Grill with Senju Skills

| Path | Role |
| --- | --- |
| `grill-with-senju/` | Master 3-touchpoint orchestrator (Design → 2-round Goldfish → Autonomous Build → Forgejo/GitHub PR). |
| `grill-with-docs/` | Single-session design interview on the Card UI (`grilling` + `domain-modeling` → spec → `goldfish`). |
| `grill-with-ui/` | Local browser Card UI transport (`page.html`, `server.mjs`, `monitor.mjs`, lazy `assets/openui-preview.bundle.js`) with `wait`, `stop`, `list`, `patch`, `pending`, `url`, and decoupled OpenUI A/B/C layout previews. |
| `goldfish/` | Token-capped spec verification gate (3 isolated read-only subagents, max 2 rounds, auto-fix + Forgejo/GitHub `goldfish-followup` filing + batched Hand-Back). |
| `fuzz-gate/` | Optional, stack- and OS-agnostic exploratory fuzzing gate (selective `tiers/`, rubric/scorecard templates, fail-closed `byo-runner-contract.md`, calibrated `0–10` scoring, regression lock-in, and `fuzz-followup` filing). |
| `commit-push-pr/` | Explicit Forgejo or GitHub push, PR creation, `pr` body + `## Follow-Up Issues` attachment. |
| `issue-runner/` | Pull & severity-rank open Forgejo/GitHub issues, let the user pick one, and route into Fast Track or Design Track through to a `Closes #<n>` PR. |
| `skill-tool/` | Host helper for `node scripts/skill-tool.mjs <name>` (echoes `SKILL.md` path and body). |
| `rust-best-practices/` | Rust floor: core style guide, then one file from `rust/rules/`. Unsafe blocks are a hard no-go. |
| `typescript-best-practices/` | TypeScript floor: core style guide, then one file from `typescript/rules/`. `any`, an overriding `as`, a non-null `!`, and ts-comment suppressions are a hard no-go. |
| `react-best-practices/` | React floor: core style guide, then one file from `react/rules/`. State-copying effects, click-handling effects, index keys on changing lists, and render-time keys are a hard no-go. |
| `ui-ux-standards/` | Stack-agnostic UI/UX rubric for Touchpoint 1 UI Surface Contracts and single-pass `code-review` Standards checks (Hard Failures vs. Non-Blocking Polish). |
| `creative-ui-design/` | Touchpoint 1 art direction (12-archetype Vibe-to-Lingo matrix, 3-question interview, 9-section `DESIGN.md` contract, 100% free artistic arsenal, optional MCP slots, and public BYOW `okf-design-contract.md`). |
| `ui-ux-best-practices/` | UI/UX floor: core style guide (`ui-ux/idiomatic-ui-ux.md`), 36 rules across 8 prefixes, and 9 Hard No-Go bans covering client XSS/SVG/URLs, font privacy, paste/zoom/focus a11y, and interactive states. |
| `motion-best-practices/` | Motion & GPU floor: core guide (`motion/idiomatic-motion.md`), 25 rules across 7 prefixes, and 6 Hard No-Go bans covering compositor-only properties, `transition: all`, rAF/GSAP/WebGL cleanup, vestibular safety, and `will-change`. |
| `security-standards/` | Stack-agnostic security, privacy, AI-agent/MCP, supply-chain, and hardening rubric loaded across Touchpoint 1, Goldfish Hostile audits, implementation, and `code-review`. |
| `database-standards/` | Persistence floor & rubric: core guide (`database/idiomatic-database.md`), 11 prefix-indexed rules (`sqlite-`, `pg-`, `redis-`, `sync-`), 10 Hard No-Go bans, and Hard Failures vs. Non-Blocking split paired with `scripts/db-hygiene-check.mjs`. |
| `mcp-standards/` | MCP protocol & schema floor: core guide (`mcp/idiomatic-mcp.md`), 10 prefix-indexed rules (`protocol-`, `schema-`, `ergonomics-`, `security-`), 8 Hard No-Go bans, and Hard Failures vs. Non-Blocking split enforced via Wire-Handshake Conformance Matrix and recursive `tools/list` Catalog Linter Tests. |
| `desktop-os-nuances/` | Opt-in desktop OS hardening & runtime nuances for Tauri, Electron, WebKitGTK, Wayland, Windows WebView2, NVIDIA DMA-BUF, and OS file watchers. |
| `public-release/` | Stack-agnostic playbook for pre-open-source sanitization, two-clone clean-history GitHub publishing, release hardening, and leak incident response. |
| `research-pack/` | Publishes the external research-pack directory schema (`{date}-{slug}/round-N`) without committing filled packs into product repos. |
| `retro/` | Post-merge retrospective: asks three scar questions and files reusable lessons as `lesson` issues (or `## Deferred Follow-Ups` if offline). |

## Vendored Matt Pocock Skills (v1.3.2+)

| Path | Role |
| --- | --- |
| `wayfinder/` | Map of decision tickets when the work is bigger than one session. |
| `grilling/` | Design-tree frontier interview. Worded so "yes" accepts the recommendation. |
| `domain-modeling/` | Writes `GLOSSARY.md` as terms settle, and ADRs only for hard, surprising trade-offs. |
| `grill-me/` | The same interview without a repo or files. |
| `to-spec/` | Turn the settled conversation into one spec. No second interview. |
| `to-tickets/` | Break a spec into tracer-bullet tickets with blocking edges. |
| `implement/` | Build one ticket, tests first at the agreed seams, then review. |
| `implement-spec/` | Build a whole spec on one integration branch, unblocked tickets in parallel. |
| `tdd/` | Red, green, refactor, one vertical slice at a time. |
| `code-review/` | Two-axis parallel review: Standards + Spec (Drift Check). |
| `setup-matt-pocock-skills/` | Once per repo: issue tracker (Forgejo/GitHub/GitLab/local) + domain docs. |
| `codebase-design/` | Vocabulary for deep modules: interface, seam, depth, adapter. |
| `diagnosing-bugs/` | Tight red loop for hard bugs and performance regressions. |
| `improve-codebase-architecture/` | HTML report of deepening candidates, then a grill on the chosen one. |
| `pr/` | Pull-request body: Summary, Evidence (before/after), Merge Danger. |
| `research/` | Look up facts from primary sources and write them down. |
| `prototype/` | Throwaway HTML prototype to settle a UI or logic question. |
