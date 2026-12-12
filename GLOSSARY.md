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
