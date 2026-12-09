# Stranger read: language best-practices skills

## Round 1

**Fence.** This pass IS the three language-skill contracts and their wiring: each `SKILL.md` loads its core guide, looks up matching files under `rules/`, keeps `restricted/` out of normal lookup unless the user explicitly asks for that file, and states a hard ban that wins over the guide and over both folders. `implement`, `implement-spec`, and `code-review` each call all three skills, and the code-review standards prompt pastes each ban. It is NOT a rewrite of rule-file bodies, a change to `AGENTS.md`, a product build, or a commit.

**Readers.** Naive ran. Skeptic ran. Hostile ran.

### Findings (deduped)

| ID | Severity | Finding |
| --- | --- | --- |
| R1-1 | Major | The code-review paste did not say the ban wins over the guide. The Rust paste attached "unless the guide's own exception applies" to production unwrap as well as to allocator and `target-cpu`. The TypeScript paste dropped `as any as` and `as unknown as`. The React paste said "a list that can change" instead of insert, delete, or reorder. |
| R1-2 | Major | The guides said "names" or "asks" for opening `restricted/`. The skills said "explicitly asks." |
| R1-3 | Blocker | Rust guide line 17 let ADRs win with no "stricter" test. Line 8 required stricter. "He" had no antecedent. |
| R1-4 | Major | "Touches Rust / TypeScript / React" was undefined, so a `.tsx` file could load one skill or both. |
| R1-5 | Major | "An `as` that overrides" did not say whether a single overlap `as` is banned. |
| R1-6 | Minor | `useId()` was not classified against "do not generate a key during render." |
| R1-7 | Major | The Rust verification line said the diff follows the rule files, while the skill says the guide wins when they disagree. |

### Verdict

| ID | Move |
| --- | --- |
| R1-1 | **Fix.** Each paste now states the ban, that it wins over the guide, and the guide's floor. The Rust exception covers only allocator, `target-cpu`, and mimalloc. The React index-key words match the skill. |
| R1-2 | **Fix.** All three guides now say "explicitly asks for that file." |
| R1-3 | **Fix.** ADRs win only when stricter. "He" is now "the user." |
| R1-4 | **Fix.** Each wiring file defines the extensions. A `.tsx` file touches both TypeScript and React. |
| R1-5 | **Fix.** A single `as` the checker already accepts is not the ban. `as any as` and `as unknown as` are. |
| R1-6 | **Drop.** Not enough to change the key ban. |
| R1-7 | **Fix.** The verification line now says the guide wins where it disagrees with a rule file. |

No Hand-back. Round 2 is required.

## Round 2

**Readers.** Naive ran. Skeptic ran. Hostile ran. None opened this report.

### Findings (deduped)

| ID | Severity | Finding |
| --- | --- | --- |
| R2-1 | Blocker | The Rust guide still allowed `unsafe` with a `// SAFETY:` comment while the skill forbids it. The paste's "except for this ban" clause named unwrap and allocators, not the ban. |
| R2-2 | Major | The TypeScript paste dropped the single-`as` allowance. The React paste ranked "keys are stable ids" and an unlimited query fetch above the conditional ban. |
| R2-3 | Major | A `.jsx` file loaded React and not TypeScript, while the React skill says a React file is still TypeScript. |
| R2-4 | Major | Rust named four prefixes and then "the other prefixes" while forbidding a directory listing. |
| R2-5 | Major | "Production" `.unwrap()` and `.expect()` does not say whether tests, examples, and benches count. |

### Verdict

| ID | Move |
| --- | --- |
| R2-1 | **Fix.** Guide step 4 now says do not write `unsafe`, and a safety comment does not allow it. The paste separates the ban from the guide's floor. |
| R2-2 | **Fix.** The TypeScript paste includes the single-`as` sentence. The React paste keeps the conditional index-key ban and the fetch limit, and labels the rest as the guide's floor. |
| R2-3 | **Fix.** `.jsx` touches both TypeScript and React in all three wiring files. |
| R2-4 | **Fix.** The Rust index now names every prefix on disk. |
| R2-5 | **File follow-up.** Whether tests, examples, and benches are "production" stays open. Filed as Forgejo issue `#9` (`goldfish-followup`). |

## Filed Follow-Ups

1. `#9` (`goldfish-followup`, `Major`) — Decide whether "no production `.unwrap()` or `.expect()`" covers `tests/`, `examples/`, `benches/`, and `#[cfg(test)]` inside `src/`.

**Pass.** Round 2 is the last round. Fixes applied: the Rust guide no longer allows `unsafe` with a safety comment; the three code-review pastes separate each ban from the guide's floor; `.jsx` loads both TypeScript and React; the Rust prefix index lists every prefix. Filed follow-up issue: `#9` (tracked via `docs/agents/issue-tracker.md`).
