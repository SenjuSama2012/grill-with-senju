# Glossary

Canonical terms for the Grill with Senju workflow and Card UI.

## OpenUI Preview
An optional per-question interactive layout preview rendered in the local Card UI from compact OpenUI Lang variants (`A`, `B`, `C`, etc.) during Touchpoint 1, without writing product code into the target repository.
- **Avoid:** production UI, live app

## Preview Variant
One named layout option (keyed to a question's lettered option, such as `A`, `B`, or `C`) inside an OpenUI Preview that the user can toggle between independently of selecting their final answer.
- **Avoid:** theme swap, color skin

## UI Surface Contract
The locked screen hierarchy, component roles, interaction states (including empty, loading, and error states), and responsive rules written into `spec.md` at the Pre-Goldfish Buildable Spec Check and audited by Goldfish before implementation.
- **Avoid:** mockup, wireframe dump

## UI/UX Standards Rubric
A stack-agnostic checklist of visual, structural, and accessibility standards (layout hierarchy, spacing, contrast, keyboard navigation, and state coverage) applied during Touchpoint 1 spec authoring and verified once during `code-review`'s Standards axis.
- **Avoid:** CSS framework, component library

## Trust & Privacy Boundary
The explicit per-feature security and privacy contract (config/defaults, untrusted inputs/sandboxing, auth/secrets/network exposure, and logging/deletion) emitted into `spec.md` at Touchpoint 1 and audited by Goldfish before implementation.
- **Avoid:** security later, threat doc dump

## Security Standards Rubric
A stack-agnostic cybersecurity, privacy, AI-agent/MCP, and supply-chain checklist (`skills/security-standards/SKILL.md`) applied across design, Goldfish Hostile audits, security-sensitive implementation, and single-pass `code-review`.
- **Avoid:** compliance theater, language-specific linter

## Pre-Push Leak Gate
The zero-dependency automated scanner (`scripts/pre-push-leak-check.mjs`) run before every `git push` (and in `--full-tree` mode before public releases) that fails closed on private IPs, secrets, concrete OS home paths, forbidden filenames, or untracked personal denylist matches.
- **Avoid:** manual grep, post-push cleanup

## Clean-History Snapshot
A sanitized working tree exported via `git archive` into a separate public repository clone so private development commit history is never mirrored to a public remote.
- **Avoid:** force-pushing private history, dual-pushing dev clone

## Goal Handoff
The post-Goldfish summary of approved specs and vertical slices paired with a ready-to-paste `/goal` prompt and a 3-way user choice (All `/goal`, Scoped `/goal`, or Interactive).
- **Avoid:** auto-run prompt, blind handoff

## Scoped /goal Fence
An explicit `Out of Scope` section injected into a narrowed `/goal` prompt when the user selects a subset of specs or slices, preventing an autonomous agent from drifting into deferred work.
- **Avoid:** partial prompt, soft scope

## Art Direction Contract
A project's locked aesthetic stance, typography pairing, palette and materiality tokens, signature Design Spell, and explicit visual anti-patterns captured in a repo-root `DESIGN.md` and referenced by the UI Surface Contract.
- **Avoid:** theme preset, vibe prompt

## OKF Design Bundle
An optional, user-owned external Open Knowledge Format v0.3 directory (resolved via `SENJU_DESIGN_WIKI` or untracked user config, never hardcoded in git) exposing `index.md`, `log.md`, `presets/`, `recipes/`, `teardowns/`, and `postmortems/` for progressive-disclosure reuse across repositories.
- **Avoid:** embedded wiki, hardcoded vault path

## Design Spell
One intentional, signature tactile or visual micro-detail (such as a mechanical press detent, origin-aware spring drawer, or subtle paper grain texture) chosen during Touchpoint 1 so an application feels bespoke without clutter.
- **Avoid:** random animation, eyecandy bloat

## Deterministic UI Slop Gate
A zero-dependency local scanner (`scripts/ui-slop-check.mjs`) that checks staged, diffed, or full-tree UI files for unambiguous mechanical Hard No-Go violations at zero LLM token cost, failing closed on confirmed breaches while emitting non-blocking warnings for softer heuristics.
- **Avoid:** LLM style police, regex sanitizer

## Prefix-Indexed Rules
Domain rule files under a skill's `rules/` directory grouped by short filename prefix (such as `sqlite-`, `pg-`, `redis-`, `sync-`) so agents open only the files matching the technology touched by the current diff instead of loading the entire domain catalog.
- **Avoid:** monolithic rubric, load-everything skill

## Metadata-Only Quarantine
Isolating a legacy or unparseable persistence/sync record by recording only structural metadata (record ID, schema version, error class, timestamp, cursor/offset) with zero raw payload body stored or logged, preventing secret/PII leakage while allowing the main cursor to advance past non-security decode failures.
- **Avoid:** dead-letter payload dump, silent skip

## Expand-and-Contract
A multi-release zero-downtime schema migration discipline (add nullable column or non-volatile default → dual-write → batched backfill → `NOT VALID` constraint + `VALIDATE` → drop old column in a later release) that prevents `ACCESS EXCLUSIVE` table rewrites and cross-version outages.
- **Avoid:** in-place destructive migration

## Deterministic DB Hygiene Gate
A zero-dependency local scanner (`scripts/db-hygiene-check.mjs`) that checks staged, diffed, or full-tree SQL, migration, and persistence files for unambiguous, dialect-aware Hard No-Go violations at zero LLM token cost, failing closed on confirmed breaches while emitting non-blocking warnings for softer heuristics.
- **Avoid:** SQL parser replacement, blind regex linter

## Fuzz Gate
An optional, stack-agnostic post-build and pre-release exploratory verification skill (`skills/fuzz-gate/`) combining multi-persona adversarial testing, honest longitudinal scoring, paired codebase truth-checking, and permanent regression lock-in.
- **Avoid:** unit test replacement, hardcoded desktop script

## Fuzz Tier
One of three stack-neutral execution modes—Tier 1 (Dev-Server / Browser Preview), Tier 2 (Sandboxed Native Compiled Binary), or Tier 3 (Headless CLI / API / Protocol)—loaded selectively under `skills/fuzz-gate/tiers/` so agents pay zero token cost for unused stacks.
- **Avoid:** distro-specific mode, single-platform harness

## Deep Fuzz Rubric
A repo-local living contract (`docs/agents/deep-fuzz-rubric.md`) scaffolded from a stack-neutral template defining that project's adversarial personas, hard pass bars, execution cadences, and evolving Feature Scenario Registry.
- **Avoid:** static checklist, app-specific rules in public pack

## Fuzz Scorecard
A repo-local longitudinal ledger (`docs/FUZZ-SCORECARD.md`) recording honest `0–10` persona/surface scores, stability metrics, commit SHAs, and remediation outcomes across milestones using synthetic-only, leak-checked data.
- **Avoid:** vanity score, raw crash dump folder

## BYO Fuzz Runner
An optional, user-owned machine-local native sandbox runner resolved via `SENJU_FUZZ_RUNNER` or an untracked user config pointer (`~/.config/grill-with-senju/fuzz-runner`), never referenced from tracked repository files, keeping OS-specific window-manager or sandbox scripts cleanly outside the public pack.
- **Avoid:** committed host script, hardcoded `$HOME` path

## MCP Surface Contract
The locked MCP transport, protocol-version negotiation, tool catalog (with annotations and partial-update rules), output caps, and conformance test matrix written into `spec.md` at Touchpoint 1 and audited by Goldfish before implementation.
- **Avoid:** tool list dump, ad-hoc MCP endpoint

## Wire-Handshake Conformance Matrix
The mandatory automated integration test suite exercising MCP `initialize` across omitted, empty, whitespace-only, non-string, oversized/non-printable, matched, older (`2024-11-05`), and newer/future (`2025-11-25`, `2099-01-01`) protocol versions, plus `initialize`-time and post-init `MCP-Protocol-Version` header handling on Streamable HTTP.
- **Avoid:** happy-path init test

## Catalog Linter Test
An automated test that recursively inspects a live server's serialized `tools/list` payload (failing closed on circular schemas or excessive nesting) to verify cross-provider JSON Schema compatibility (root `type: "object"`, no multi-type arrays, no `$ref`/`$defs`/`definitions`, no root or nested combinators such as `oneOf`/`anyOf`/`allOf`/`dependentRequired`/`if`/`then`/`else`/`not` in `inputSchema` or `outputSchema`) and annotation field presence/types.
- **Avoid:** manual schema eyeball

## Mock Drift
A test anti-pattern where a boundary mock returns, raises, or writes behavior the real dependency never would, letting tests pass against non-existent behavior.
- **Avoid:** stale mock, fake stub

## Unlayered Tailwind v4 Reset
A top-level CSS rule targeting base elements or universal selectors outside an `@layer` block in a Tailwind v4 stylesheet, silently overriding utility classes due to CSS cascade layer precedence.
- **Avoid:** global reset, base CSS override

## Listener Heartbeat
A live `/listener` endpoint on the local Card UI server that inspects `listener.json` (written periodically by a running `wait` process) and `state.json` modification time so the browser UI always indicates whether an agent is actively listening for user Sends.
- **Avoid:** silent wait, polling hack
