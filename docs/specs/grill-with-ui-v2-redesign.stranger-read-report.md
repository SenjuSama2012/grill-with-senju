# Goldfish Stranger-Read Report: `grill-with-ui-v2-redesign.md`

- **Spec:** `docs/specs/grill-with-ui-v2-redesign.md`
- **Design Contract:** `DESIGN.md`
- **Fence:**
  - **IS:** Porting high-value `jasonku09/grill-with-ui` upgrades (`serve --detach`, authenticated `/listener` heartbeat, `listener.json`, `markdown.mjs`, `multiSelect`, `Explore deeper`, `--open`, PR #39 rating stability) + enforcing the two-layer harness-wait rule (`#314`) + redesigning `skills/grill-with-ui/page.html` as a zero-dependency Valdorian Tactile Editorial workbench governed by `DESIGN.md` with 4 OKLCH palettes and 2 local `.webp` assets (`<= 150 KB` combined) + `smoke.mjs` tests.
  - **IS NOT:** Adding `--lan` / non-loopback binding, porting upstream `/visual` iframe or `Use subagent` toggle, adding npm packages / build steps / external CDN assets, or modifying OpenUI Preview's internal rendering primitives.

---

## Round 1

- **Readers:** Naive (`research` / `flash` — completed), Skeptic (`research` / `flash` — completed), Hostile (`research` / Gemini Helium High — completed)
- **Round 1 Counts (deduplicated):** 4 Blockers, 9 Majors, 6 Minors, 0 Nits

| ID | Severity | Readers | Summary | Disposition |
| --- | --- | --- | --- | --- |
| R1-B1 | Blocker | Naive, Skeptic | `GET /listener` 15s `state.json` `mtimeMs` rule contradicted fresh-session `listening: false` test in `smoke.mjs` because `cmdNew()` writes `state.json` immediately | **Fixed** — `via: "patch"` requires `Array.isArray(state.questions) && state.questions.length > 0` plus `-2000 <= age <= 15000`; `smoke.mjs` tests fresh `new` (`false`), post-`patch` (`true`, `"patch"`), and backdated (`false`) |
| R1-B2 | Blocker | Naive | `DESIGN.md` asked for pre-auth "session topic/intent preview" on Unlock Gate Card while `GET /` is static and `/state` requires auth | **Fixed** — Removed pre-auth session metadata from `DESIGN.md` Unlock Gate Card |
| R1-B3 | Blocker | Hostile | `serve --detach` probe trusted `server.json` URL/PID without PID match, strict loopback URL, or `redirect: "error"` (`X-Grill-Token` exfil / SSRF) | **Fixed** — Spec §2.2 & §3.1 require `info.pid === child.pid`, validated integer `port`, probe strictly `http://127.0.0.1:<port>/listener`, `redirect: "error"`, `AbortSignal.timeout(1500)`, `4096`-byte cap, plus tampered `server.json` test in Slice 4 |
| R1-B4 | Blocker | Naive, Hostile, Skeptic | `markdown.mjs` `\0` placeholder collision, unprotected link `href` corrupted by emphasis, `esc()` before `isSafeUrl()`, `snake_case` mangling, and ReDoS risk | **Fixed** — Replaced placeholder-regex design with linear `O(n)` single-pass tokenizer in §2.3 & §3.4; `isSafeUrl()` checks unescaped URL (blocking control chars and `user:pass@`); `_` kept literal; behavioral parity tested via `vm` in `smoke.mjs` |
| R1-M1 | Major | Naive, Skeptic | `smoke.mjs` `runPageAuthHarness` mock DOM & existing IDs (`#status`, `#terms-toggle`, etc.) unaddressed | **Fixed** — Spec §4.3 preserves existing IDs + single `<script>`; Slice 4 explicitly updates `runPageAuthHarness` |
| R1-M2 | Major | Hostile, Skeptic | `ui-slop-check.mjs --full-tree` skips `skills/` (false-green gate for `page.html`) | **Fixed** — Documented scope in §6 #4 and added direct static `page.html` UI hygiene assertions in `smoke.mjs` Slice 4 |
| R1-M3 | Major | Hostile | `GET /assets/<filename>` `lstatSync` → `readFileSync` TOCTOU & allowed leading-dot filenames | **Fixed** — §2.3 enforces `^[a-zA-Z0-9][a-zA-Z0-9._-]*$`, `O_NOFOLLOW` + `fstatSync` + `realpathSync` fallback + `262_144`-byte cap |
| R1-M4 | Major | Hostile, Skeptic | `--open` used `cmd /c start ""`, lacked `error` handler / `unref()`, and `--detach --open` reuse URL safety unspecified | **Fixed** — §2.3 & §3.1 use `rundll32.exe` on Windows, `child.on("error", () => {})`, `unref()`, and strictly constructed `http://127.0.0.1:<port>/` |
| R1-M5 | Major | Naive, Hostile, Skeptic | `listener.json` ownership race, clock skew, `ageMs` semantics, whitespace `GRILL_AGENT_CMD`, `authRequired` polling spam, and missing `pendingCount() > 0` Heartbeat Pill state | **Fixed** — §3.1, §3.2, and §4.3 specify ownership-checked refresh, `-2000ms` clock-skew clamp, `ageMs` per `via`, trimmed `GRILL_AGENT_CMD`, paused polling when locked, and 6-step Heartbeat Pill priority order |
| R1-M6 | Major | Hostile | `serve.log` permissions/`O_NOFOLLOW`/tail cap, early child exit abort, and `--port` mismatch on reuse | **Fixed** — §2.4 & §3.1 specify `0o600` `O_NOFOLLOW` `O_TRUNC` `serve.log`, `4096`-byte / `240`-char tail cap, `child.on("exit")` abort, and `--port` mismatch failure |
| R1-M7 | Major | Naive, Hostile, Skeptic | `Explore deeper` placement/staging/agent reply and `multiSelect` `validate()`/`POST /send`/OpenUI/`rec.options` gaps | **Fixed** — §3.3 & §4.3 tighten `POST /send` allowlist, define full `validate()` rules, stage `deeper` under `staged[q.id + ":deeper"]` (Question Canvas only; removed duplicate from `DESIGN.md`), and define `multiSelect` toggle/sort/unstage rules |
| R1-M8 | Major | Naive, Skeptic | Missing full OKLCH tokens for 3 of 4 palettes in `DESIGN.md`, duplicate `localStorage` keys, and missing OpenUI polarity mapping | **Fixed** — Added complete 14-token table for all 4 palettes in `DESIGN.md`, reused `grill-senju-theme` + `grill-senju-palette`, mapped `resolveEffectiveTheme()`, and placed mode switch inside the Palette Swatch Picker menu |
| R1-M9 | Major | Naive, Hostile, Skeptic | Keyboard shortcut hijacking (`Ctrl+A`, Shadow DOM), drawer/menu ARIA roles, non-semantic `.opt`, and `"carried-notes"` phantom field | **Fixed** — §4.3 & §4.4 add `composedPath()` + modifier/modal/auth guards, semantic `<button>`/`<input>` (removing duplicate `keydown` handler), `role="dialog"` / `role="menu"` semantics, and renamed Right Rail drafts to existing `stagedNotes` |
| R1-m1 | Minor | Skeptic | `GLOSSARY.md` bans `"theme preset"` under Art Direction Contract | **Fixed** — Renamed to `palette` / `data-palette` / `grill-senju-palette` across `DESIGN.md` and spec |
| R1-m2 | Minor | Naive, Hostile | `pre-push-leak-check.mjs` skips binary `.webp` files; `image-generator` portability | **Fixed** — §2.4 requires metadata stripping; Slice 2 notes CSS fallback if a harness lacks image generation |
| R1-m3 | Minor | Naive, Hostile | `markdown.mjs` export list (`isSafeUrl`) & PR #39 fixed 4-column grid clarity | **Fixed** — Reconciled exports in §3.4 and specified fixed 4-column grid with `aria-hidden` spacer cells for `"na"` in §3.3 |
| R1-m4 | Minor | Naive, Skeptic | `Terms` naming vs `Glossary`, `install-senju.sh` quickstart snippet, `clean()` prototype keys, `pidAlive()` zombie check | **Fixed** — All resolved in §2.4, §4.3, and Slice 3 |
| R1-m5 | Minor | Hostile | Inline `onerror=`, `scaleX` progress bar, disabled button contrast | **Fixed** — `DESIGN.md` §4 & spec §4.2/§4.3 require `addEventListener("error", ...)`, `transform: scaleX(...)`, and `>= 4.5:1` disabled contrast |
| R1-m6 | Minor | Hostile | Expanded adversarial `smoke.mjs` test matrix | **Fixed** — Added all adversarial cases in Slice 4 |

- **Round 1 Verdict:** **Fail — proceeding to Round 2 (3 brand-new stateless readers).**

---

## Round 2

- **Readers:** Naive (`research` / `flash` — completed: Clean, 0 Blockers, 0 Majors), Skeptic (`research` / `flash` — completed: 0 Blockers, 1 Major, 2 Minors), Hostile (`research` / Gemini Helium High — completed: 0 Blockers, 4 Majors, 5 Minors, 1 Nit)
- **Round 2 Counts (deduplicated):** 0 Blockers, 5 Majors, 7 Minors, 1 Nit — all unambiguous defects fixed directly in `docs/specs/grill-with-ui-v2-redesign.md`.

| ID | Severity | Readers | Summary | Disposition |
| --- | --- | --- | --- | --- |
| R2-M1 | Major | Hostile | Prototype-setter bypass outside `clean()` (`applyPatch`, `patch.agent`, `patchQuestions`) | **Fixed** — §2.4 & Slice 1 drop `__proto__`, `constructor`, `prototype` in `clean()`, `applyPatch()`, and `patchQuestions()` |
| R2-M2 | Major | Hostile | `listener.json` ownership check stopped interval permanently when raced by an older waiter | **Fixed** — §3.1 & Slice 1 skip only that refresh tick while keeping the interval alive |
| R2-M3 | Major | Hostile | `serve --detach` secret initialization race & `writeJsonAtomic` lacked `flag: "wx"` / `mode: 0o600` | **Fixed** — §2.4, §3.1 & Slice 1 call `ensureSessionSecret()` before spawning child and extend `writeJsonAtomic()` with `flag: "wx"` + `mode` |
| R2-M4 | Major | Hostile | Unclosed `` ` `` / `[` / `*` scan in `markdown.mjs` could degrade to `O(n²)` | **Fixed** — §2.3, §3.4 & Slice 4 memoize failed delimiter positions (`noBacktick`, `noCloseBracket`, `noStar`) and test all 3 unclosed vectors |
| R2-M5 | Major | Skeptic | `smoke.mjs` `runPageAuthHarness` constraints (`sendBtn.onclick()`, missing `URL` global in `vm`, IIFE `<script>` boundary) | **Fixed** — §3.4, §4.3 & Slice 4 preserve `$("send").onclick`, use pure-regex `isSafeUrl()` (no `new URL()`), and mark the inline tokenizer with `// -- markdown:start --` / `// -- markdown:end --` for `vm` parity testing |
| R2-m1 | Minor | Hostile | `isSafeUrl()` allowed backslash (`\`) and bare `@` authority tricks | **Fixed** — §3.4 tightens regex to `^https?:\/\/[^/?#@\\\s"'<>]+(?:[/?#][^\s"'<>\\]*)?$` and adds test vector in Slice 4 |
| R2-m2 | Minor | Hostile | `serve --detach` invalid `existing.port` on reuse & orphan child on `8000ms` timeout | **Fixed** — §3.1 fails closed on invalid `existing.port` and sends best-effort `SIGTERM` on timeout |
| R2-m3 | Minor | Hostile | `serve.log` `fchmodSync(0o600)` on pre-existing file & `O_NOFOLLOW` on tail read | **Fixed** — §2.4 & Slice 1 require both |
| R2-m4 | Minor | Hostile | `/proc/<pid>/stat` parsing offset, `typeof obj.at === "string"`, corrupt `listener.json` fallthrough | **Fixed** — §2.4, §3.2 & Slice 1 read `lastIndexOf(")") + 2`, require string `at`, and fall through to steps 2–4 |
| R2-m5 | Minor | Hostile | `hasStagedFor` check for `:deeper`, trimmed `a.q`, valid `a.kind`, unique `q.rec.options`, `/listener` `401` handling | **Fixed** — §3.3, §4.3 & Slice 1 specify all checks |
| R2-m6 | Minor | Skeptic | `<label><input>` double-click & `smoke.mjs` `.opt` mock constraint; initial `/listener` fetch on unlock | **Fixed** — §4.3 uses semantic `<button type="button" class="opt" role="radio\|checkbox">` and fetches `/listener` immediately on unlock / tick 0 |
| R2-n1 | Nit | Hostile | Automated `.webp` RIFF `EXIF`/`XMP ` check & capped `Buffer.alloc(262_145)` read in `GET /assets/*` | **Fixed** — §2.3 & Slice 4 add both |

- **Follow-Up Issues:** None — every Round 2 finding was resolved cleanly inside the spec (0 deferred).
- **Spec SHA-256:** `aea1a3bb53cb1c3cb52797e5946644604aeedd1a2e641c45028af69629c479c1`
- **Round 2 Verdict:** **Pass.**
