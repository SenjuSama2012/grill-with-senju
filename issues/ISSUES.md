# Skill issues

Backlog of problems found while using Grill with Senju skills from a downstream project repo. Take these back to `grill-with-senju` to tune the kit.

Append new entries at the bottom. Leave old entries as they were written.

## Entry format

```markdown
### YYYY-MM-DD — Short description

What happened. Name the command, where it ran, and the result.
```

## Log

### 2026-12-05 — Installer lives in Grill with Senju, not in gamer-dad

`./install-senju.sh` is in `grill-with-senju`. This repo has no installer. Run from Grill with Senju, the script exited 0: Node v26.14.0, the Forgejo token file, Forgejo HTTP 200 at `<forgejo-host>`, the `forgejo` remote, and `node smoke.mjs`. A test that starts here cannot run that install.

### 2026-12-05 — No markdown trigger folder, only the Wayfinder prompt

This repo had no markdown folder and no skill trigger directory. The only markdown file was `WAYFINDER-PROMPT.md`. It says to run Wayfinder and not build. It does not name Forgejo or an install command. `.cursor` and `.claude` were empty.

### 2026-12-05 — Plain clone from Forgejo fails on username

`git clone <forgejo-host>/<owner>/grill-with-senju.git` failed with `could not read Username for '<forgejo-host>': No such device or address`. The same URL cloned when git used `~/.config/forgejo/git-credential`. A pull with no helper never reaches the skills.

### 2026-12-05 — Remote skills listing omitted the subdirectories

`git ls-tree -d --name-only forgejo/master skills` printed only `skills`. It did not list the skill folders. `git ls-tree --name-only forgejo/master:skills` then showed all of them (22 `SKILL.md` files, commit `1850e4f`, same as the local kit). The website copy of `skills/wayfinder/SKILL.md` matched that tree (HTTP 200, 12408 bytes). The first listing looked empty of subdirectories. The files were on Forgejo.

### 2026-12-05 — Wayfinder blocked on a new project until the pin check and approval

`node scripts/skill-tool.mjs wayfinder` exited 0 and printed the path to `SKILL.md`. It does not run the skill. A missing name printed `no SKILL.md` and exited 1. Wayfinder itself did not start. Grill with Senju blocks Wayfinder on a new project until the vendored 1.3.2 skills are diffed against the latest release and the maintainer approves it.

### 2026-12-05 — Skills stayed in Grill with Senju instead of gamer-dad

The install test used the kit at `Projects/grill-with-senju`. The twenty-two skills were not pulled into gamer-dad, the repo being worked in. The pull-into-project flow did not work. Skills have to land inside whichever repo is being worked in, not stay in the source kit.

### 2026-12-05 — Slash-command skill invocation is missing

The user expects to type `/wayfinder` or `/skill-name` in the session to trigger an installed skill. That command surface does not work in this repo. Skills on disk are not reachable that way.

### 2026-12-05 — Skill output is not visible in the chat

When Wayfinder was triggered, its questions and options were only delivered through the voice channel. They never appeared as written text in the chat transcript. The user cannot read or respond to them in the session. Both this and the missing slash command break the intended interactive skill workflow.

### 2026-12-05 — grill-with-ui was never published as a skill

There is no `skills/grill-with-ui` in gamer-dad, in `Projects/grill-with-senju`, or on Forgejo commit `1850e4f`. Git history in Grill with Senju never mentions that name. The card page is three files outside the skills folder: `page.html`, `server.mjs`, and `monitor.mjs`. The skills pull copied `skills/` only, so those three files never landed in gamer-dad.

### 2026-12-05 — Wayfinder, grill-with-ui, implement pipeline is broken

The intended order is Wayfinder or grill-with-docs, then grill-with-ui, then implement. grill-with-ui is not a skill, so that middle step cannot be invoked. `skills/grill-with-senju/SKILL.md` tells a session to run `node server.mjs` and `node monitor.mjs` from the kit repo. Those commands are not in the project that pulled the skills.

### 2026-12-05 — Matt Pocock setup skill was never run

Origin: gamer-dad `issues/ISSUES.md`. Copied here so it can be discussed in Grill with Senju. Not found in this repo's own run.

Status: open

`setup-matt-pocock-skills` was never run in gamer-dad. It is a conversation, not a script. When it runs it writes `docs/agents/issue-tracker.md`, `docs/agents/domain.md`, and an Agent skills block in either `CLAUDE.md` or `AGENTS.md`, and it asks which of those two to create. It skips triage labels because the `triage` skill is not installed. It does not create `GLOSSARY.md`. That file comes from domain modeling during grilling. `design.md` is not on its list. A review note in Grill with Senju mentions `docs/design.md`, and that file is absent.

In gamer-dad, `GLOSSARY.md` exists. `AGENTS.md`, `CLAUDE.md`, `docs/agents/issue-tracker.md`, `docs/agents/domain.md`, `docs/adr`, and `design.md` are absent. They are absent because the setup skill never ran, not because grilling skipped them. The grilling did run. That is why `GLOSSARY.md` is present.

The installer only copies skills. It does not write these files. The setup skill was not run, and the missing files were not created.

### 2026-12-05 — A pull request must go through the PR skill

Status: open

Whenever a pull request is created as part of the Grill with Senju process, it must be created through `skills/pr/SKILL.md`, wrapped by `skills/commit-push-pr/SKILL.md`.

Push only to the `forgejo` remote. Open the pull request with a title first. Then write the body from the PR skill: Summary, Evidence, and Merge Danger. Attach that body to the pull request.

This came up because a pull request was about to be opened without following that skill. No commit and no push were made for this entry.

This is every pull request, with no exception. Not sometimes.

Also consider writing the same requirement into the Agent skills block that `setup-matt-pocock-skills` adds to `AGENTS.md` or `CLAUDE.md`, so the rule is still there after that install. Those files do not exist yet. The setup skill was not run, and this note does not create them.

### 2026-12-05 — Grill with UI does not carry the Grill with Docs interview

Status: open

Grill with UI is not derived from Grill with Docs. Docs is the fuller interview. It loads `grilling` and `domain-modeling`, asks in rounds, yes accepts the recommendation, writes `GLOSSARY.md` as terms settle, and writes an ADR only for a hard, surprising trade-off. Goldfish runs only if he says so after a spec is on disk. Docs says write one spec, stop the page, then read `skills/implement/SKILL.md`.

UI is the card page. It binds `127.0.0.1`, serves `page.html`, and takes answers through `POST /send`. It is missing the interview. It never says to load those two skills, write the glossary, or write the spec. It only says stop once a spec is already on disk.

Compared in `skills/grill-with-ui/SKILL.md` and `skills/grill-with-docs/SKILL.md` on the fix/skill-install tree. This entry was missing from commit `0904a74`.

### 2026-12-06 — Goldfish does not verify Wayfinder-to-spec traceability

Origin: gamer-dad `issues/ISSUES.md`. Copied here so it can be fixed in Grill with Senju.

Status: resolved

Observed during Goldfish Round 3 on `.scratch/gamer-dad/spec.md`. Because Goldfish intentionally reads `spec.md` cold (without reading `.scratch/gamer-dad/map.md` or `.scratch/gamer-dad/issues/01–19`), nothing in `grill-with-senju` checks whether every resolved Wayfinder decision actually survived synthesis into `spec.md`, or whether `map.md` still has stale wording superseded during Goldfish (for example, `map.md:L10` still says `"One summary on the note"` after `spec.md` moved to one summary per fact). Consider adding a lightweight synthesis-traceability check between Touchpoint 1 and Touchpoint 2.

### 2026-12-06 — Goldfish Round 2 passed with open working rules and process residue inside `spec.md`

Origin: gamer-dad `issues/ISSUES.md`. Copied here so it can be fixed in Grill with Senju.

Status: resolved

Observed when reading `.scratch/gamer-dad/spec.md` after Round 2 passed in Grok Build. `spec.md` still contained Goldfish process metadata (`L105`: `"Goldfish Round 2 is the last round the skill allows. ready-for-agent is not applied."`), stale Wayfinder interview rules (`L101`), and an `## Open decisions / working rules` section (`L107-L110`) introducing `"temporary rooms"` that were never defined in `## Solution` or `## User Stories` and directly collided with offline sync. `skills/goldfish/SKILL.md` should explicitly forbid passing a spec while undefined working rules or process residue remain inside the spec body.

### 2026-12-06 — Parked schema/window/tests in product spec collides with autonomous `to-tickets` → `implement-spec`

Origin: gamer-dad `issues/ISSUES.md`. Copied here so it can be fixed in Grill with Senju.

Status: resolved

Observed while preparing to hand off from Goldfish to `to-tickets` under `skills/grill-with-senju/SKILL.md`. `.scratch/gamer-dad/spec.md` explicitly parks the schema, window/UI, and module/API contracts (`L5`, `L73-L76`, `L82`: `"Tests start when a later spec names a surface"`), while `grill-with-senju` chains directly from Touchpoint 2 (`goldfish`) into `to-tickets` (vertical slices across schema, API, UI, tests) and `implement-spec` (TDD). `grill-with-senju` should clarify whether a product-only spec requires a technical/surface spec pass before `to-tickets` or whether the first vertical slice is allowed to establish the schema and window.

### 2026-12-06 — Local markdown tracker path collision between Wayfinder tickets and `to-tickets`

Origin: gamer-dad `issues/ISSUES.md`. Copied here so it can be fixed in Grill with Senju.

Status: resolved

Observed when preparing to move from Goldfish into `to-tickets`. `docs/agents/issue-tracker.md` specifies `.scratch/<feature-slug>/issues/<NN>-<slug>.md` (numbered from `01`) for **both** Wayfinder decision tickets and `to-tickets` implementation slices. Because `.scratch/gamer-dad/issues/` already contains `01-what-gamer-dad-is.md` through `19-many-games.md`, running `to-tickets` into `.scratch/gamer-dad/issues/` numbered from `01` would collide with the resolved Wayfinder tickets. `docs/agents/issue-tracker.md` and `skills/to-tickets/SKILL.md` should separate Wayfinder decision tickets (e.g. `.scratch/<effort>/wayfinder/` or `decisions/`) from implementation tickets (`.scratch/<effort>/tickets/`).

### 2026-12-06 — Grill with Senju assumes Wayfinder's output is always a buildable spec (no gate for parked UI/schema design)

Origin: gamer-dad `issues/ISSUES.md`. Copied here so it can be fixed in Grill with Senju.

Status: resolved

Observed after Goldfish Round 3 on `.scratch/gamer-dad/spec.md`. `WAYFINDER-PROMPT.md` intentionally scoped Wayfinder to product identity only (`"Do not design the schema or the window in this session"`), so the synthesized `.scratch/gamer-dad/spec.md` parked the UI/window, data schema, and testing surface. Because `skills/grill-with-senju/SKILL.md` treats Wayfinder's end state as immediately ready for Touchpoint 2 (Goldfish) → `to-tickets` → `implement-spec`, the agent jumped straight from product Wayfinder to Goldfish without offering a Technical/UI design pass (`grill-with-docs` / `prototype`). Also clarify in `grill-with-senju` docs that `grill-with-ui` is the **Card UI transport** for interviews, not an app-UI design skill. Add an explicit **"Buildable Spec Check"** at the end of Touchpoint 1: if schema, UI/window, or technical seams were parked during product Wayfinder, run a Technical + UI `grill-with-docs` pass (and optional `prototype`) before entering the Autonomous Build Engine.
