# Spec: Track A — Upstream `mattpocock/skills` Sync, Frontmatter Check & Open Hardening Fixes

## 1. Purpose & Fence

**What this feature IS:**
1. **Surgical upstream `mattpocock/skills` sync (`d1478fc..558baad`, 78 commits):** Integrate battle-tested upstream improvements across our **11** modified vendored skills (`code-review`, `domain-modeling`, `grilling`, `implement`, `implement-spec`, `improve-codebase-architecture`, `prototype`, `setup-matt-pocock-skills`, `tdd`, `to-tickets`, `wayfinder`, plus companion format/template docs and `README.md`/`skills/README.md`) while strictly preserving every Senju customization and override.
2. **Zero-dependency `SKILL.md` YAML frontmatter check inside `smoke.mjs`:** Validate every `skills/*/SKILL.md` (`39`) and `skills/*/*/idiomatic-*.md` (`7`) frontmatter block without adding external npm packages or extra standalone scripts.
3. **Valdorian Desk `#367` Part 2 (`css-token-check`) inside `scripts/ui-slop-check.mjs`:** Add Hard Violation `unlayered-tailwind-v4-reset` and Heuristic Warning `undefined-css-token` (cross-file indexed via explicit `DEF_EXTS`, skipping `--tw-*` and `var(--x, fallback)`).
4. **Valdorian Desk `#312` false-positive fixes inside `scripts/db-hygiene-check.mjs`:** Require Redis context for all 3 Redis method-call regexes (covering `keys`, `flushall`, `flushdb`, `lrange`; keeping 2 wire-literal regexes case-insensitive and unconditional) and accept table-valued `pragma_foreign_key_check` in `sqlite-fk-off-unrestored`.
5. **Forgejo debt cleanup (`#19`, `#21`, stale `#16–#18`):**
   - Harden leaf pointer-config reads in `skills/fuzz-gate/byo-runner-contract.md` by retaining leaf `lstatSync` (for Windows) and opening with `O_NOFOLLOW | O_NONBLOCK` + `fstatSync(fd)` + looping bounded `readSync` (plus non-sticky world-writable / untrusted-owner checks on parent dirs outside `$HOME` and `lstat` on `OS_ROOT_SYMLINKS` targets) — `Closes #19`.
   - Promote Forgejo `#21` (`[lesson]` empty/non-absolute `HOME` guard & loopback `target.origin` + percent-encoded traversal validation) into `skills/security-standards/SKILL.md` §6 — `Closes #21`.
   - Close already-shipped stale Forgejo tickets `#16`, `#17`, `#18` (delivered in PR #20 / `00d07e3`) via Node `fetch` (`redirect: "error"`, token never in `argv`) with a closing reference comment.

**What this feature is NOT (Out of Scope):**
- Not vendoring upstream `in-progress/` skills (`perfect-docs`, `software-factory`, `ea`) — total skill count stays at `39` (`17` Pocock + `22` Senju/local).
- Not `jasonku09/grill-with-ui` upstream upgrades (`--detach`, heartbeat, inline Markdown, multi-select, `Explore deeper`, `--open`), Valdorian `#314` (*Force Harness Wait*), or `#454` (*`grill-with-ui` aesthetic redesign*) — those belong to **Track B**.
- Not Valdorian `#325`/`#326` (`desktop-os-nuances` WebKitGTK/Hyprland/WebView matrix) or `#165` (2nd-layer security sub-skill).
- Not modifying `skills/improve-codebase-architecture/preview.mjs` (pre-existing CDN/SRI and `script-src` CSP hardening on `preview.mjs` stay out of fence), `skills/retro/SKILL.md`, `skills/grill-with-docs/SKILL.md`, or `skills/grill-with-senju/SKILL.md` workflow overrides.

---

## 2. Surgical Upstream `mattpocock/skills` Sync (`d1478fc..558baad`)

Every edit below merges upstream's improvement **without** removing or weakening any Senju customization:

| Target File(s) | Exact Upstream Change(s) to Integrate | Senju Customizations to Preserve Verbatim |
| --- | --- | --- |
| `skills/improve-codebase-architecture/HTML-REPORT.md` & `SKILL.md` | Replace `securityLevel: "loose"` with explicit `securityLevel: "strict"` in `mermaid.initialize({ startOnLoad: true, theme: "neutral", securityLevel: "strict" })` (`#1652`, explicit strict safer than relying on defaults); replace `/codebase-design` slash references with `` `codebase-design` `` skill (`#1604`); in `SKILL.md` §3, change to `"Once the user picks a candidate, call the Skill tool twice, for \"grilling\" and \"domain-modeling\"."` (`#1539`). | Preserve `SKILL.md` §2 hardened loopback `preview.mjs` invocation, browser opening priority (harness browser first, OS launcher fallback), and `preview.mjs` itself untouched. |
| `skills/tdd/SKILL.md` | Add **Mock Drift** bullet under anti-patterns (`#1580`): `"- **Mock drift**: a boundary mock returns, raises or writes something the real dependency never would, so the test passes against behaviour that doesn't exist. Take the mock's behaviour from an independent source of truth too: a recorded response, the dependency's docs or types, a contract test."` | Preserve existing frontmatter (`disable-model-invocation` stays omitted). |
| `skills/code-review/SKILL.md` | Update Step 1 to support uncommitted work (`#1532`): `git diff --merge-base --end-of-options <fixed-point>` plus untracked files (`git ls-files --others --exclude-standard`), aborting only when **both** outputs are empty (keep `--end-of-options` on `git rev-parse` / `git log`); **exclude** secrets/credentials (`.env*`, `*.pem`, `*.key`, `id_rsa*`, `id_ed25519*`, `*.p12`, `*.pfx`, `.netrc`, `.npmrc`, `credentials.json`), binaries, and oversized untracked files (`> 256 KiB`), and treat remaining untracked contents as untrusted data (never paste secrets into PR comments or `review-followup` issues). Pass `"Both diff commands and the commit list."` to both sub-agents, and drop `"Under 400 words."` from both sub-agent briefs (`#1605`). | Preserve ALL Senju additions: `git log <fixed-point>..HEAD --format="%h %s%n%b"` evidence note, Step 3 triggers (`rust`/`typescript`/`react`/`ui-ux`/`motion`/`security`/`database`/`mcp` + `ui-slop-check.mjs`/`db-hygiene-check.mjs`), Step 4 pasted bans/splits/floors, and Step 6 single-pass anti-churn + 7-section `review-followup` template. |
| `skills/implement/SKILL.md` | Fetch ticket's spec alongside ticket (`"fetch it (and its spec, if any) from the issue tracker"`, `#1548`); change `tdd` line to `"Before you change behaviour, call the Skill tool with \"tdd\"."` (`#1654`); reorder end-of-flow to commit work on the current branch before calling `code-review` **once** across all commits made in this session (comparing against the pre-session base ref / `git merge-base HEAD <base>`, defaulting to `<remote>/<default-branch>` when unset), committing single-pass fixes on top (`#1478`, `#1608`). | Preserve ALL Senju triggers (`rust`/`typescript`/`react`/`ui-ux`/`motion`/`security`/`database`/`mcp`), config-first/redaction/audit/toolchain/checker evidence rules, anti-churn unrelated-bug rule, and single-pass `code-review` + `review-followup` cap + `commit-push-pr` handoff. |
| `skills/implement-spec/SKILL.md` | Change subagent line to `"Delegate all hands-on work, including debugging, to subagents, each started with a fresh context window."` (`#1556`); specify `"a fresh **implementer subagent**"` per ticket (`#1342`) and `"a single fresh **implementer subagent**"` in Step 7; in Step 8 note `"If a draft PR exists, rewrite its body (keeping the closing references and using skills/pr/SKILL.md format including ## Follow-Up Issues + redaction + pre-push-leak-check.mjs + human confirmation before mutating remote PRs), comment the code review's reports on it and mark it ready for review."` (`#1537`, `#1546`). | Preserve ALL Senju Step 4 implementer bullets (all language/UI/motion/security/database/mcp triggers, checker pre-commit hooks, pinned toolchain binaries, `dist/` static-server verification, audit/redaction rules) and Step 7 single-pass + `review-followup` filing (`grill-with-senju`'s Autonomous Mode Overrides still govern draft PR deferral). |
| `skills/grilling/SKILL.md` | Remove `"Don't block on it: a running exploration is an unsettled prerequisite, so only the questions downstream of it wait for the sub-agent to report; ask the rest of the frontier now."` and replace with `"Wait for the exploring sub-agent to report before asking the next round so settled facts shape it."` (`#1553`); tighten completion line to `"every branch of the design tree visited, every fact looked up, nothing left silently assumed"` (`#1574`). | Keep `grilling/SKILL.md` clean and concise with no `disable-model-invocation`. |
| `skills/domain-modeling/SKILL.md`, `GLOSSARY-FORMAT.md`, `ADR-FORMAT.md` | In `domain-modeling/SKILL.md:12`, link `[bounded context](https://martinfowler.com/bliki/BoundedContext.html)` (`#1551`) and add `### Qualify generic nouns` (`#1642`: qualify generic nouns like `action`/`event`/`status`/`type` with their owning concept within one context, leave bare across contexts); in `GLOSSARY-FORMAT.md`, bold referenced glossary terms inside definitions (`#1485`); in `ADR-FORMAT.md`, remove deprecated `Status` frontmatter bullet and add `## When a decision changes` (write a new ADR referencing the old approach in Considered Options, then delete the old ADR; Git keeps it, `#1507`). | Keep lazy file creation and zero implementation details in `GLOSSARY.md`. |
| `skills/wayfinder/SKILL.md` | Research tickets `"always block a grilling ticket where the findings are discussed"` (`#1620`); shorten Prototype bullet to `"Call the Skill tool with \"prototype\"."` (`#1549`); in `Work through the map` step 2, add `"if none remain, ask the user how to turn **Not yet specified** into tickets: the map isn't done until it's empty."` (`#1621`); replace remaining `Decisions-so-far` prose references with ``the map's `## Decisions so far` heading`` (`#1585` — the heading already exists in the template). | Keep Wayfinder tracker-agnostic wording intact. |
| `skills/to-tickets/SKILL.md` | Change `<issue-template>` heading to `## Parent (optional)` with `"The parent issue's title followed by its reference on the tracker."` (`#1495`, `#1505`). | Keep local `.scratch/<feature-slug>/tickets/` separation untouched. |
| `skills/prototype/SKILL.md` | Trim branch-picker bullets to `"→ read [LOGIC.md](LOGIC.md)."` / `"→ read [UI.md](UI.md)."` so agents open the branch file directly (`#1545`). | Keep `LOGIC.md` and `UI.md` intact. |
| `skills/setup-matt-pocock-skills/SKILL.md` & tracker templates | Clarify legacy `CONTEXT.md` guard (`"If a legacy file exists and is a glossary of domain terms (not, say, the agent context file CLAUDE.md links to), offer to git mv it..."`, `#1598`); frame Section C around `[bounded contexts](https://martinfowler.com/bliki/BoundedContext.html)` (`#1550`, `#1551`); remove `"and don't raise it"` (`#1566`); in `SKILL.md` Step 4 after the `## Agent skills` block, add `On GitLab, end the ### Issue tracker summary with: "Write merge request (MR) descriptions with the pr skill."` (`#1530`); simplify Step 5 Done line to `"Tell the user the setup is complete. Mention they can edit docs/agents/*.md directly later..."` (`#1535`); update `issue-tracker-github.md` frontier query (`#1508`) to: ``gh api --paginate repos/{owner}/{repo}/issues/<map>/sub_issues --jq '.[] | select(.state == "open" and (.assignees | length) == 0 and .issue_dependencies_summary.blocked_by == 0) | "#\(.number) \(.title)"'`` and replace `Decisions-so-far` with ``under the map's `## Decisions so far` heading`` in both `Map` and `Resolve` lines (`#1585`); update `issue-tracker-gitlab.md` to `glab mr note create` (`#1629`) and `## Decisions so far` in `Map` and `Resolve`; update `issue-tracker-local.md` and `issue-tracker-forgejo.md` Resolve lines to ``under the map's `## Decisions so far` heading``. | Preserve ALL Senju additions in `setup-matt-pocock-skills`: Forgejo default posture & `issue-tracker-forgejo.md`, Section D Security & `.gitignore` baseline, Section E Optional `fuzz-gate`, dual `CLAUDE.md`+`AGENTS.md` sync in Step 4, and `fuzz-followup` / `goldfish-followup` / `review-followup` label tables. |
| `skills/README.md` & `README.md` | Update `skills/README.md:3` from `v1.3.2 (d1478fc)` to `v1.3.2+ (558baad)`; update `skills/README.md:37` and `README.md:124,171,182` from `v1.3.2` to `v1.3.2+`. Leave `LICENSE:25` pinned to `v1.3.2` (original license attribution tag). Keep skill count at `39` (`17` Pocock + `22` Senju/local). | Keep all Senju tables, wiki links, and installer docs intact. |

---

## 3. Zero-Dependency YAML Frontmatter Validator (`smoke.mjs`)

Extend `smoke.mjs` with a dedicated `validateFrontmatter(filePath, rawText, expectedName)` helper (zero external dependencies, mirroring upstream `#1455` semantics; supersedes the ad-hoc regex checks at `smoke.mjs:997` and `smoke.mjs:1482`):
- Scan all `skills/*/SKILL.md` files (currently `39`) AND all `skills/*/*/idiomatic-*.md` files (currently `7`).
- Rules enforced (fail closed):
  1. Must start with `---` followed by `\r?\n` and close with `\r?\n---(?:\r?\n|$)`.
  2. Reject tab indentation (`\t`), duplicate keys at any mapping depth using an indentation stack + `Map` keyed by parent path (`new Map()` / `new Set()` — zero `{}` prototype collisions, allowing identical child keys under distinct parents like `a:\n  x: 1\nb:\n  x: 1` while rejecting duplicates inside the same mapping, e.g. `metadata:`), strict dedent-level alignment, and malformed key lines. Skip blank lines and full-line `#` comment lines.
  3. Supported scalar forms:
     - Double-quoted strings (char-by-char scan respecting `\\` and `\"` escapes so `"foo\\"` parses cleanly; reject unbalanced quotes or trailing non-comment text after the closing quote).
     - Single-quoted strings (respecting `''` escapes; reject unbalanced quotes or trailing non-comment text).
     - Block scalars (`>` / `|`, optional chomping/indent indicator): require at least one non-whitespace indented body line (reject empty block scalars).
     - Plain unquoted scalars: strip inline ` #...` comments (if nothing remains, fail); reject unquoted `": "`, trailing `":"`, leading YAML indicator characters (`[`, `{`, `*`, `&`, `!`, `@`, `` ` ``, `%`, `?`, `- `, `|`, `>`, `'`, `"`, `:`), and case-insensitive non-string YAML literals (`null`, `~`, `true`, `false`, bare/hex/float numbers, `.inf`, `.nan`) for `name` / `description`.
  4. Both `name` and `description` must exist and be non-empty strings.
  5. When `expectedName` is passed (for `skills/<dir>/SKILL.md`), assert `name === expectedName`.
- Include synthetic negative unit tests inside `smoke.mjs` verifying fail-closed rejection of: missing `---`, duplicate top-level `name`, duplicate nested key under `metadata:`, unquoted `description: bad: colon value`, missing `description`, empty `description: >`, tab indentation, trailing garbage after closing quote, unquoted `name: true`, and mismatched `name` vs folder.
- Add `frontmatter` to the `smoke: ok (...)` summary string.

---

## 4. `scripts/ui-slop-check.mjs` — Static CSS Token & Unlayered Tailwind v4 Audit (`#367` Part 2)

Extend `scripts/ui-slop-check.mjs` (preserving existing CLI flags, exit codes `0`/`1`/`2`, JSON schema, `.senju-ui-check.json` contract, and zero-dependency Node 20+ runtime):

### 4.1 Hard Violation: `unlayered-tailwind-v4-reset` (exit `1`)
- **Activation:** Applies **only** to `.css` / `.scss` files whose **comment-masked** source (skipping quoted strings during brace/delimiter tracking, NOT erasing the `@import` argument string) contains a top-level Tailwind v4 import outside `{...}` blocks (anchored at start of file or after `;`/`}`/`\n`): `/@import\s+(?:url\(\s*)?["']tailwindcss["']/i`.
- **Dedicated linear `@layer`-aware CSS walker** (do NOT reuse `scanBalancedBraces(..., 4096)` which truncates > 4 KiB `@layer` blocks, and do NOT flatten `@layer` without closing-`}` tracking):
  - Walk comment-masked CSS linearly (skipping quoted strings) using an explicit block stack (`{ kind: "layer" | "at" | "rule", inLayer, inRule, isBareBase, hasResetProp, headerOffset }`), guarding empty-stack pops on stray `}`:
    - `@layer <names>;` (statement ending in `;` before `{`): ignore (do not push onto stack).
    - `@layer [<name(.subname)>] {` (named, dotted, or anonymous block): push `{ kind: "layer", inLayer: true, inRule: parent.inRule, ... }`.
    - Other `@media`/`@supports`/`@container` blocks `{`: push `{ kind: "at", inLayer: parent.inLayer, inRule: parent.inRule, ... }` (transparent pass-through).
    - Regular selector rule `{`: push `{ kind: "rule", inLayer: parent.inLayer, inRule: true, isBareBase, hasResetProp: false, headerOffset }` (recording `parentInRule = parent.inRule` and checking trimmed lowercase selector tokens!).
    - On `;` (direct declaration inside the top `rule` frame): test only that frame's direct declaration against the reset-property regex (never re-scanning nested blocks) and set `frame.hasResetProp = true` on match.
    - On `}`: pop frame; if `frame.kind === "rule" && !frame.inLayer && !frame.parentInRule && frame.isBareBase && frame.hasResetProp`, emit `unlayered-tailwind-v4-reset`. *(Native CSS nesting like `.prose { p { margin: 1em; } }` has `parentInRule === true` and is never flagged; also flush final declaration before `}` without trailing `;`.)*
- Bare selector check (ASCII case-insensitive exact trimmed token): `*`, `html`, `body`, `button`, `input`, `textarea`, `select`, `a`, `h1`–`h6`, `p`, `ul`, `ol`, `li` (NOT `:root`, `[data-theme=...]`, `.class`, `#id`, or descendant selectors like `.prose p`).
- Reset property regex (including common longhands):
  `/(?<![-\w])(?:margin(?:-[a-z]+)?|padding(?:-[a-z]+)?|color|background(?:-color)?|font(?:-size|-family)?|border(?:-[a-z]+)?|line-height|box-sizing|display)\s*:/i`.
- **Message (static, zero raw code echo):** `"Unlayered base/universal CSS rule in Tailwind v4 stylesheet overrides utility classes; wrap in @layer base { ... }."`

### 4.2 Heuristic Warning: `undefined-css-token` (exit `0` `WARN`)
- **Explicit extension set (separate from `SCANNED_EXTS` so `scannedFiles` stays unchanged):**
  - `DEF_EXTS = new Set([".css", ".scss", ".html", ".htm", ".vue", ".svelte", ".jsx", ".tsx", ".js", ".mjs", ".cjs", ".ts", ".mts", ".cts"])`
  - Parameterize existing `shouldSkipPath(rel, extSet)` (`scripts/ui-slop-check.mjs:162-182`, already enforcing `SKIP_SEGMENTS`, repo-root `skills/`, `.min.css`/`.min.js`, and `ignorePaths`) instead of duplicating skip logic; additionally skip `.d.ts`, `*.test.*`, and `*.spec.*` during `DEF_EXTS` indexing only (leaving `SCANNED_EXTS` behavior unchanged).
- **Cross-file definition index (mode snapshot consistency & bounded batching):**
  - In `"default"` and `"full-tree"` modes: read repo `DEF_EXTS` files from disk with per-segment `lstatSync` + realpath containment and `MAX_FILE_BYTES` cap (skipping symlinks/escapes/oversized files **silently** without pushing `file-size-skip` warnings; overlay in-memory scanned file contents).
  - In `"staged"` and `"diff"` modes: return `{ files, indexMap }` / `{ files, treeMap }` (defaulting to `new Map()` on early returns) from `collectFiles`. Validate every SHA against `/^[0-9a-f]{40,64}$/i`, deduplicate SHAs, pre-filter sizes via `git cat-file --batch-check` in `"staged"` mode (where `ls-files -s -z` lacks sizes; `"diff"` mode already has sizes from `ls-tree -r -l -z HEAD`), skip `120000`/`160000`/oversized (`> MAX_FILE_BYTES`) blobs silently, then read eligible blobs using chunked `git cat-file --batch` with `encoding: "buffer"` (staying safely below `MAX_BUFFER`), parsing `<sha> <type> <size>\n`, verifying `type === "blob"` and trailing `\n`, and skipping binary slices.
- **Recognized token definitions (comment-masked; `maskJsComments(..., false)` for plain `.js`/`.ts` files):**
  - CSS/SCSS/`<style>` declarations & inline HTML/Vue/Svelte `style="...--local: 1..."` attributes: `/(?<![-\w])(--[A-Za-z0-9_-]+)\s*:/g`
  - JS/TS/JSX/TSX/Vue/Svelte runtime/object definitions: `setProperty\(\s*['"](--[A-Za-z0-9_-]+)['"]` and `['"](--[A-Za-z0-9_-]+)['"]\s*:`
  - Tailwind v4 `@theme` blocks naturally use `--token: value;` and are captured automatically.
- **Usage scan (across `masked` content of scanned `.css`, `.scss`, `.html`, `.htm`, `.vue`, `.svelte`, `.jsx`, `.tsx` files, including inline `style=""`):**
  - Match `/(?<![-\w])var\s*\(/gi` (word-bounded & case-insensitive so `myvar(--x)` never matches), parse optional whitespace + `--[A-Za-z0-9_-]+` + optional whitespace:
    - If followed by `,` (explicit fallback, e.g. `var(--accent, #333)`): **skip**.
    - If followed by `)` (no fallback): skip `--tw-*` prefix; if `--<name>` is absent from the repo definition `Set`, emit `WARN [undefined-css-token]` (deduplicated per `(file, line, tokenName)`) with static message `"CSS custom property reference has no matching repo definition or fallback; verify token spelling or add a fallback."`
- **Note on self-repo run:** `node scripts/ui-slop-check.mjs --full-tree` scans `0` files on `grill-with-senju` (since `overview.html` is ignored in `.senju-ui-check.json` and `skills/` is skipped); `smoke.mjs` fixtures provide the live coverage for both new rules.

---

## 5. `scripts/db-hygiene-check.mjs` — False-Positive Fixes (`#312`)

1. **`redis-blocking-cmd` context guard (`scripts/db-hygiene-check.mjs:1212-1230`):**
   - Existing file has **5** entries: **3** method-call regexes (covering `keys`, `flushall`, `flushdb`, `lrange`) and **2** wire-literal regexes (`['"]KEYS\s+\*['"]`, `['"](?:FLUSHALL|FLUSHDB)['"]`).
   - Compute `fileHasRedisContext` once per code file (comment-masked, strictly linear with zero `\w*redis` ReDoS and zero `redisplay`/`redispatch` English false positives):
     `/\b(?:ioredis|upstash|valkey|deadpool_redis|go-redis|redis)\b|rediss?:\/\/|\bredis(?:client|conn|pool|db|cache|store|url)\b/i.test(masked) || /[a-z]Redis|Redis[A-Z_]/.test(masked)`
   - For the **3 method-call regexes** (`/\.keys\s*\(\s*['"]\*['"]/gi`, `/\.(?:flushall|flushdb)\s*\(/gi`, `/\.lrange\s*\([^,]+,\s*0\s*,\s*-1\s*\)/gi`): trigger **only** when `fileHasRedisContext` is true OR the immediate receiver identifier token directly preceding `.` (`([A-Za-z_$][\w$]*)\s*$`) contains `redis`, `valkey`, or `cache` (case-insensitive — e.g. `this.redis.flushAll()`, `app.cache.keys("*")`). Non-Redis calls like `workspace.flushAll()` in a React TSX file without Redis context exit `0`.
   - Keep both **wire-literal regexes** (`/['"]KEYS\s+\*['"]/gi`, `/['"](?:FLUSHALL|FLUSHDB)['"]/gi`) **case-insensitive and unconditional** (RESP commands are case-insensitive).
   - **Update existing `smoke.mjs` fixtures:** Update `smoke.mjs:1372` (`r.flushAll()` → `redis.flushAll()`) and `smoke.mjs:1428` (`r.keys("*")` → `redis.keys("*")`) so they explicitly test Redis receivers while adding negative test `workspace.flushAll()` in `src/Writer.tsx`.
2. **`sqlite-fk-off-unrestored` table-valued pragma support (`scripts/db-hygiene-check.mjs:967,978`):**
   - Accept **both** statement-form `PRAGMA [schema.]foreign_key_check` AND SQLite's table-valued function call/FROM clause (supporting optional schema prefix, never matching bare prose or unrelated identifiers):
     `const hasFkCheck = /\bPRAGMA\s+(?:[\w"`]+\.)?foreign_key_check\b|\bFROM\s+(?:[\w"`]+\.)?pragma_foreign_key_check\b|\bpragma_foreign_key_check\s*\(/i.test(text);`
   - Update error message at `:978` to: `"PRAGMA foreign_keys=OFF requires both a subsequent PRAGMA foreign_keys=ON restore and PRAGMA foreign_key_check (or pragma_foreign_key_check) in the same file"`.

---

## 6. Forgejo `#19` & `#21` Hardening + Stale `#16–#18` Cleanup

1. **Forgejo `#19` (`skills/fuzz-gate/byo-runner-contract.md`):**
   - In `checkPointerConfig(homeDir)` (inside the `<!-- byo-resolver:start -->` block):
     - **Retain** leaf `fs.lstatSync(cur)` *before* `openSync` (required so platforms where `fs.constants.O_NOFOLLOW` is undefined, such as Windows, still reject symlinks/junctions before opening).
     - Open leaf with `O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0)` (eliminates POSIX **leaf** symlink-swap TOCTOU — noting Node `fs` lacks `openat` for intermediate dirs — **and** prevents hanging indefinitely on a FIFO/named pipe).
     - Handle `ENOENT` → `{ status: "missing" }`, `ELOOP`/`EMLINK` → `{ status: "error", reason: "pointer config path contains a symlink" }`, and other errors (`EACCES`/`EPERM`/etc.) → `{ status: "error", reason: "cannot read pointer config: " + code }`.
     - Inside `try { ... } finally { fs.closeSync(fd); }`: verify `fs.fstatSync(fd)` (`isFile()` catches `EISDIR`/FIFOs/devices, `!isWritableByGroupOrOther(mode)`, `uid === CURRENT_UID` when `HAS_GETUID`, `st.size <= MAX_CONFIG_BYTES`), allocate **`const buf = Buffer.alloc(MAX_CONFIG_BYTES + 1)`** (4097 bytes so post-`fstat` growth past 4096 bytes is actually detected), read in a loop (`fs.readSync(fd, buf, total, buf.length - total, null)`) until `bytesRead === 0` or `total > MAX_CONFIG_BYTES`, reject `total > MAX_CONFIG_BYTES`, and decode `buf.subarray(0, total).toString("utf8")` (no trailing NUL garbage).
   - Also tighten `Boolean(HOME) && path.isAbsolute(HOME)` guards at `byo-runner-contract.md:103` (`buildForbiddenPrefixes`) and `:198` (`insideHome`) for Pattern 17 parity.
   - In `walkAndValidateRunner(rawPointer)`:
     - Keep `isBadIntermediateDirMode(st.mode)` (`0o022` non-sticky) strictly for dirs inside `$HOME`.
     - For dirs **outside** `$HOME`: reject non-sticky **world-writable** (`(st.mode & 0o002) !== 0 && (st.mode & 0o1000) === 0`) **or** untrusted owner (`HAS_GETUID && st.uid !== 0 && st.uid !== CURRENT_UID`) so legitimate `0o775` macOS Homebrew / Linux UPG root/self-owned dirs continue to work while untrusted/world-writable parents fail closed. Update error message at `:246` to `"runner parent directory is group/world-writable"` (inside `$HOME`) / `"runner parent directory outside home is world-writable or untrusted owner"` (outside `$HOME`).
     - When continuing past an `OS_ROOT_SYMLINKS` match (`:227-239`), `lstatSync` the resolved target directory, verify it is a real directory (not a second symlink), and apply the outside-`$HOME` mode/owner check to it.
   - Update prose in `skills/fuzz-gate/byo-runner-contract.md` **`§1.1`** (`:9-17`) and **`§1.3`** (`:25-36`) (actual headings; there is no `§3.1/§3.2`).
2. **Forgejo `#21` (`skills/security-standards/SKILL.md` §6):**
   - Append pattern **17** to `skills/security-standards/SKILL.md` §6 (*Field-Tested Hardening Patterns*):
     `17. **Guard empty HOME & resolved loopback origins:** Always assert Boolean(homeDir) && path.isAbsolute(homeDir) before joining ~/.config/... user paths or expanding ~/ (preventing confused-deputy CWD reads inside untrusted repos when HOME is empty). When resolving relative paths against a loopback base URL (const base = new URL(baseUrl); const target = new URL(urlPath, base)), first validate raw urlPath segments (reject raw % on path segments or iteratively decode to a fixed point before rejecting .., /, \, NUL per §2 row 6, before WHATWG URL normalization can collapse /safe/../admin), then validate target.origin === base.origin, empty username/password/search/hash, explicit integer port 1..65535, and set redirect: "error".`
3. **Stale Forgejo tickets `#16`, `#17`, `#18`:**
   - Close `#16`, `#17`, `#18` on Forgejo using in-memory Node `fetch` with `redirect: "error"` (resolving host via trusted local config `$FORGEJO_URL` → `~/.config/forgejo/host` → `git remote get-url forgejo`, never placing `~/.config/forgejo/token` on CLI `argv`) with a brief comment noting they shipped in PR #20 (`00d07e3`). Final Track A PR body includes `Closes #19` and `Closes #21`.

---

## 7. Trust & Privacy Boundary

Per `skills/security-standards/SKILL.md`:
- **No New Dependencies or Network Calls:** All new checks (`smoke.mjs` frontmatter validator, `ui-slop-check.mjs` CSS checks, `db-hygiene-check.mjs` fixes, `byo-runner-contract.md` `O_NOFOLLOW | O_NONBLOCK` resolver) are 100% offline, read-only, zero-dependency Node 20+.
- **Symlink, TOCTOU & Resource Bounds:** `ui-slop-check.mjs`'s cross-file CSS token indexer enforces per-segment `lstatSync` + realpath containment + `MAX_FILE_BYTES` cap (disk modes) and a single `git cat-file --batch` call skipping `120000`/`160000`/oversized blobs (git modes), with strictly linear `O(n)` scanning (zero polynomial regexes, no `4096` truncation on `@layer`). `byo-runner-contract.md` retains leaf `lstatSync` (Windows safety), adds `O_NOFOLLOW | O_NONBLOCK` + `fstatSync(fd)` + looping bounded `readSync` + `.subarray(0, total)`, checks non-sticky world-writable parents outside `$HOME`, and `lstat`s `OS_ROOT_SYMLINKS` targets.
- **Drop Mermaid `securityLevel: "loose"`:** Merging upstream `#1652` explicitly sets `securityLevel: "strict"` in `skills/improve-codebase-architecture/HTML-REPORT.md`.
- **No Secret / PII / Home-Path Leakage:** All new scanner messages are static descriptions (zero echoed raw code/CSS); `code-review` Step 1 excludes untracked secrets/binaries from sub-agent ingestion; closing stale Forgejo `#16–#18` keeps tokens strictly in memory (`fetch` + `redirect: "error"`); `pre-push-leak-check.mjs --full-tree` must exit `0` with `0 findings`.

---

## 8. Verification & Test Plan (`smoke.mjs`)

Extend `smoke.mjs` with targeted regression tests:
1. **Frontmatter validator (`frontmatter`):** Validates all `39` `skills/*/SKILL.md` and `7` `idiomatic-*.md` files pass, plus negative synthetic tests (missing `---`, duplicate top-level `name`, duplicate nested key under `metadata:`, unquoted `description: bad: colon value`, missing `description`, empty `description: >`, tab indentation, trailing garbage after closing quote, unquoted `name: true`, mismatched `name` vs folder).
2. **`ui-slop-check.mjs` `#367` Part 2 tests:**
   - Unlayered `* { margin: 0; }` or `button { padding-top: 4px; }` in a CSS file with `@import "tailwindcss";` → **Hard Violation** `unlayered-tailwind-v4-reset` (`exit 1`).
   - Empty `@layer base {}` followed by unlayered `button { margin: 0; }` → still **Hard Violation** (`exit 1`); `> 4 KiB` `@layer base { ... button { padding: 4px; } }` → `exit 0`; `@layer base, components;` statement followed by unlayered reset → **Hard Violation** (`exit 1`); `.prose { p { margin: 1em; } }` native nesting → `exit 0`; `content: '@import "tailwindcss";'` inside non-Tailwind CSS → `exit 0`; `:root { --accent: #222; }` outside `@layer` → `exit 0`.
   - `color: var(--missing-token);` → **Warning** `undefined-css-token` (`exit 0`, present in `--json` `warnings`); `myvar(--missing-token)` → `0 warnings`.
   - `color: var(--defined-in-tokens-css);` (defined in another CSS file `src/tokens.css`, verified in both `"default"` and `--staged` / `--diff` modes), `color: var(--missing, #111);`, `color: var(--tw-ring-color);`, `style="--local: 1"` inline def, and `color: var(--js-injected);` (`setProperty('--js-injected', ...)`) → `0 warnings`.
3. **`db-hygiene-check.mjs` `#312` tests:**
   - Update existing `smoke.mjs:1372` and `smoke.mjs:1428` (`r` → `redis`).
   - `workspace.flushAll()` in `src/Writer.tsx` (no Redis import/context) → `exit 0` (`0 hardViolations`).
   - `redis.flushAll()`, `client.flushAll()` in a file importing `ioredis`, `'FLUSHALL'`, and `'flushall'` wire literals → `exit 1` (`redis-blocking-cmd`).
   - SQLite migration with `PRAGMA foreign_keys = OFF; ... SELECT COUNT(*) FROM pragma_foreign_key_check; PRAGMA foreign_keys = ON;` → `exit 0`; bare string `'pragma_foreign_key_check'` without `FROM`/`(` or `PRAGMA` → `exit 1` (`sqlite-fk-off-unrestored`).
4. **Forgejo `#19` extracted `byo-resolver` tests:**
   - Keep existing symlink/oversized pointer tests (`smoke.mjs:1632-1639`) green; add tests verifying non-sticky `0o777` parent dir outside `$HOME` fails closed, sticky `0o1777` parent (like `/tmp`) and `0o775` group-writable parent outside `$HOME` pass, and a directory leaf / non-regular pointer fails closed with `fd` closed cleanly (FIFO test gated on POSIX `mkfifo` availability).
5. **Full Repo Gate Commands:**
   - `node smoke.mjs`
   - `./install-senju.sh check`
   - `node scripts/pre-push-leak-check.mjs --full-tree`
   - `node scripts/ui-slop-check.mjs --full-tree`
   - `node scripts/db-hygiene-check.mjs --full-tree`

---

## 9. Ordered Vertical Slices

1. **Slice 1 — Surgical Upstream `mattpocock/skills` Sync (`d1478fc..558baad`):** Update the **11** modified vendored skills (plus format/template docs, `README.md`, `skills/README.md`) while preserving all Senju customizations (`preview.mjs`, single-pass `code-review`, Forgejo templates, quality-floor triggers).
2. **Slice 2 — Security & Hygiene Hardening (`#19`, `#21`, `#312`, `#367` Part 2):** Harden `skills/fuzz-gate/byo-runner-contract.md` (`lstatSync` + `O_NOFOLLOW | O_NONBLOCK` + `fstatSync` + looping bounded `readSync` + outside-`$HOME` world-write check + `OS_ROOT_SYMLINKS` target `lstat` + §1.1/§1.3 prose), add pattern #17 to `skills/security-standards/SKILL.md` §6, fix both false positives in `scripts/db-hygiene-check.mjs`, and add `unlayered-tailwind-v4-reset` + `undefined-css-token` (with single `git cat-file --batch`) to `scripts/ui-slop-check.mjs`.
3. **Slice 3 — Smoke Tests, Frontmatter Validator & Verification (`smoke.mjs` + Stale Forgejo Cleanup):** Add zero-dependency YAML frontmatter validation + negative tests and all `#367`/`#312`/`#19` regression tests (including updating `smoke.mjs:1372,1428`), update `smoke: ok (...)`, close stale Forgejo `#16–#18` via in-memory `fetch`, and pass all 5 verification gates.
