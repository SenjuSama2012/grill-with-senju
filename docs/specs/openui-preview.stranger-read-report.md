# Stranger-Read Report: `docs/specs/openui-preview.md`

## Fence
- **IS:** Optional `preview: { format: "openui", defaultVariant, variants }` on `grill-with-ui` question cards rendered in `page.html` via a pre-built, lazy-loaded static bundle (`skills/grill-with-ui/assets/openui-preview.bundle.js`); decoupled A/B/C toggle + fullscreen modal + Pick button + graceful fallback; wiring OpenUI Preview + a new stack-agnostic `skills/ui-ux-standards/SKILL.md` into `grill-with-senju`, `grill-with-docs`, `grill-with-ui`, and `code-review`.
- **IS NOT:** Adding npm dependencies to target repos, replacing `prototype/UI.md` Sub-shape A for existing styled pages, generating production UI code, or adding a server-side OpenUI parser to `server.mjs`.

---

## Round 1
- **Readers:** Naive (`ran`), Skeptic (`ran`), Hostile (`ran`)
- **Result:** 4 deduplicated Blockers, 6 deduplicated Majors, 3 Minors — all resolved via autonomous fixes (0 Hand-Back items).

| ID | Severity | Sources | Finding | Disposition |
| --- | --- | --- | --- | --- |
| R1-1 | Blocker | Naive, Skeptic, Hostile | Unresolved renderer fork (`@openuidev/*` + `esbuild` vs. self-contained bundle) & undefined OpenUI Lang grammar/props + Node testability without DOM | **Fix** — Pinned single zero-dep self-contained browser IIFE (`skills/grill-with-ui/assets/openui-preview.bundle.js`) with explicit OpenUI Lang grammar, prop contract, Shadow DOM styles, and pure-Node `parse()` seam testable in `smoke.mjs`. Removed dead `.css`/`.map` and `esbuild` fork. |
| R1-2 | Blocker | Naive, Skeptic, Hostile | `page.html` `main.innerHTML` overwrite wipes mounted preview, leaks `unmount()`, breaks tab focus and fullscreen modal | **Fix** — Dedicated persistent `#preview-region` outside `innerHTML`-replaced question body + explicit `unmount()` lifecycle + modal mounted outside `<main>` with clear close/pick rules. |
| R1-3 | Blocker | Hostile, Naive | Missing XSS / HTML-injection and CSS-isolation boundary for untrusted LLM `v.code` | **Fix** — Mandated Shadow DOM isolation + strictly DOM-API/`textContent`-only rendering (no `innerHTML`/`eval`/`new Function`, reject `javascript:`/`data:` URLs). |
| R1-4 | Blocker | Naive, Skeptic, Hostile | `install-senju.sh --dry-run /tmp/...` exits `2` (missing `--into`), `--dry-run` doesn't list `assets/`, local symlinks needed for `check` | **Fix** — Updated Section 6.3 to `bash install-senju.sh --into /tmp/senju-dry-check` + file assertion + `bash install-senju.sh check` + local symlink creation. |
| R1-5 | Major | Naive, Skeptic, Hostile | `selectOption(opt)` expects DOM element, not key string; `"Selected"` state ambiguous | **Fix** — Added `selectOptionByKey(k)` contract and explicit staged-vs-answered `"Selected"` definition. |
| R1-6 | Major | Naive, Hostile | Missing lazy-loader state machine (`idle \| loading \| ready \| failed`), loading UI state, and stale `onload` guard | **Fix** — Specified singleton loader state machine, loading state, failure caching, and stale-callback guard. |
| R1-7 | Major | Naive, Skeptic, Hostile | Theme sync omitted `"system"` resolution (`matchMedia`) and `applyTheme()` re-sync | **Fix** — Specified `resolveEffectiveTheme()`, `matchMedia` listener, and `syncPreview()` in `applyTheme()`. |
| R1-8 | Major | Naive | Ambiguous `ok` vs `partial` return contract from `mount()` | **Fix** — Pinned exact `{ ok: true, partial: false }`, `{ ok: true, partial: true, warnings }`, and `{ ok: false, partial: false, error }` branches. |
| R1-9 | Major | Hostile, Naive | `/assets/<filename>` regex matched `.`/`..` and lacked `stat.isFile()` check | **Fix** — Explicitly reject `.`/`..` with `400`, require `stat.isFile()`, and restrict to `.js`. |
| R1-10 | Major | Naive, Skeptic, Hostile | `code-review` UI file trigger, Hard-vs-Polish split in `ui-ux-standards`, `grill-with-docs` UI Surface Contract, Sub-shape B overlap, README count sync | **Fix** — Pinned exact file extensions, Hard Failure vs. Non-blocking Polish table, `grill-with-docs` spec step, Sub-shape B clarification, and README inventory sync. |
| R1-11 | Minor | Naive, Hostile | Poll interval (`1s` vs `2s`), optional `v.label` tab format, exact validation errors for non-object variants / non-string label, CLI `ok: true` wording, stale `activePreviewByQ` fallback | **Fix** — Corrected all wording and pinned exact error strings and fallback behavior. |

---

## Round 2 (Final Verification)
- **Readers:** Naive (`ran`), Skeptic (`ran`), Hostile (`ran`)
- **Result:** 1 Blocker, 4 Majors, 3 Minors — all unambiguously resolved in `docs/specs/openui-preview.md` (0 leftover follow-ups).

| ID | Severity | Sources | Finding | Disposition |
| --- | --- | --- | --- | --- |
| R2-1 | Blocker | Hostile, Naive | WHATWG `new URL("/assets/..")` normalizes dot-segments to `/` before `/assets/` check; `fetch()` normalizes client-side | **Fix** — Checked raw `(req.url \|\| "/").split("?")[0]` for `/assets/` before `/` route and rejected `%`; updated `smoke.mjs` test to use raw `node:http` request. |
| R2-2 | Major | Naive | Top-down `root` assignment requires two-pass symbol resolution + defined unresolved/cycle recovery | **Fix** — Specified two-pass assignment resolution with `partial: true` + `warnings[]` + safe placeholder on unresolved/cyclic refs. |
| R2-3 | Major | Naive | Underspecified prop shapes for `Tabs`, `NavList`, `Header`, and single/variadic child normalization | **Fix** — Pinned exact prop contracts for `Tabs`, `NavList`, `Header`, and container child normalization. |
| R2-4 | Major | Hostile, Naive | Shadow DOM event retargeting defeats `←`/`→` guard; modal tablist & a11y (`role="dialog"`, focus return) unspecified | **Fix** — Scoped `←`/`→` directly to `[role="tablist"]` (`e.target.closest('[role="tab"]')`), added `role="dialog"`, `aria-modal="true"`, initial focus, and focus return to `"Expand"`. |
| R2-5 | Major | Naive | `#preview-host` loading text & mount-key missing `previewLoaderState` | **Fix** — Included `previewLoaderState` in mount key, moved loading status outside `#preview-host`, and hid/unmounted `#preview-host` on failure. |
| R2-6 | Minor | Skeptic, Naive, Hostile | Step 2 vs Step 3/4 in `code-review`, "two" vs "three" containers + `!q` branch, `#preview-modal` `position: fixed` + `[hidden]` CSS | **Fix** — Corrected all three in `docs/specs/openui-preview.md`. |

**Pass.**
- **Real fixes applied:** `docs/specs/openui-preview.md` (Sections 2, 3.2, 3.3, 4.1, 4.2, 4.3, 5.5, 6.1).
- **Filed `goldfish-followup` issues:** None (0 leftover Blockers/Majors).
