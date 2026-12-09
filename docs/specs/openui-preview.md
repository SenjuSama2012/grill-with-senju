# Spec: OpenUI Preview in Grill with UI & UI/UX Standards

## Goal & Fence
- **What this feature IS:**
  1. An optional `preview` field on `grill-with-ui` question cards supporting `format: "openui"` with named variants (`A`, `B`, `C`, etc.), rendered in `skills/grill-with-ui/page.html` via a single self-contained, zero-dependency, lazy-loaded browser bundle (`skills/grill-with-ui/assets/openui-preview.bundle.js`) so both this repo and every target repository remain 100% zero-npm and work offline.
  2. A decoupled interactive variant toggle (`A / B / C` tabs + fullscreen expand modal + explicit **"Pick Option `<k>`"** action + clicking an option row focuses its matching preview tab) with Shadow DOM CSS isolation, XSS-safe DOM rendering, and graceful client-side fallback (partial recovery, non-blocking warning banner, and collapsible raw `OpenUI Lang` source view).
  3. Wiring OpenUI Preview + a new stack-agnostic `skills/ui-ux-standards/SKILL.md` rubric into `skills/grill-with-senju/SKILL.md`, `skills/grill-with-docs/SKILL.md`, `skills/grill-with-ui/SKILL.md`, and `skills/code-review/SKILL.md` (Standards axis).
- **What this feature is NOT:**
  - Not an npm package or build-step dependency added to this repo or any target repository.
  - Not a replacement for `skills/prototype/UI.md` Sub-shape A when tweaking an existing styled page with real app data.
  - Not a production UI code generator or a replacement for stack-specific skills (`react-best-practices`, `omarchy-make-app`, etc.).
  - Not a server-side OpenUI Lang parser inside `skills/grill-with-ui/server.mjs` (which remains pure zero-dependency Node).

---

## 1. Data Contract (`state.json` & `patch` Validation)

### 1.1 Question `preview` Schema
A question object in `state.json` (patched via `node skills/grill-with-ui/server.mjs patch --session <dir>`) may include an optional `preview` property:

```json
{
  "preview": {
    "format": "openui",
    "defaultVariant": "A",
    "variants": [
      { "k": "A", "label": "Split Sidebar", "code": "SplitLayout(sidebar=NavList([\"Overview\", \"Sessions\"]), main=Stack([Header(\"Workspace\"), Stat(\"Active\", 3)]))" },
      { "k": "B", "label": "Top KPI + Table", "code": "Stack([MetricRow([Stat(\"Active\", 12), Stat(\"Passed\", 9)]), DataTable(cols=[\"Spec\", \"Stage\"], rows=[[\"openui\", \"TP1\"]])])" },
      { "k": "C", "label": "Command-First", "code": "CommandShell(placeholder=\"Filter specs...\", panels=[Card(\"Quick Actions\", [Button(\"New Session\")])])" }
    ]
  }
}
```

### 1.2 Validation Rules in `skills/grill-with-ui/server.mjs`
Extend `validate(s)` in `skills/grill-with-ui/server.mjs` with `PREVIEW_FORMATS = new Set(["openui"])`. When `q.preview != null`:
- If `!isObj(q.preview)` → throw `<id> preview must be an object`.
- If `typeof q.preview.format !== "string" || !PREVIEW_FORMATS.has(q.preview.format)` → throw `<id> preview has unsupported format`.
- If `!Array.isArray(q.preview.variants) || q.preview.variants.length === 0` → throw `<id> preview.variants must be a non-empty array`.
- Track `variantKeys = new Set()`. For each element `v` of `q.preview.variants`:
  - If `!isObj(v)` → throw `<id> preview variant must be an object`.
  - If `typeof v.k !== "string" || !v.k` → throw `<id> preview variant missing k`.
  - If `variantKeys.has(v.k)` → throw `<id> duplicate preview variant <v.k>`.
  - `variantKeys.add(v.k)`.
  - If `typeof v.code !== "string" || !v.code.trim()` → throw `<id> preview variant <v.k> missing code`.
  - If `v.label != null && typeof v.label !== "string"` → throw `<id> preview variant <v.k> label must be a string`.
- If `q.preview.defaultVariant != null`:
  - If `typeof q.preview.defaultVariant !== "string" || !variantKeys.has(q.preview.defaultVariant)` → throw `<id> preview.defaultVariant not found in variants`.
- Setting `"preview": null` in a `patch` deletes `q.preview` (handled by `patchQuestions`).
- `server.mjs` MUST NOT parse or syntax-check `v.code`.

---

## 2. HTTP Asset Serving (`skills/grill-with-ui/server.mjs`)

Extend `serve` in `skills/grill-with-ui/server.mjs` to serve static JS assets from `path.join(HERE, "assets")`:
- Route: `GET /assets/<filename>` (after existing `hostOk(req)` check, evaluated **before** `GET /` using the raw request path `const rawPath = (req.url || "/").split("?")[0]` so WHATWG `URL` dot-segment normalization cannot rewrite `/assets/..` to `/`).
- If `rawPath.startsWith("/assets/")`:
  - Extract `<filename>` as `rawPath.slice("/assets/".length)`.
  - Reject with `400` (`{ error: "invalid asset path" }`) if `<filename>` is empty, equals `"."` or `".."`, contains `"/"`, `"\\"`, or `"%"`, or fails `/^[a-zA-Z0-9._-]+$/`.
  - Only `.js` files are served (`application/javascript; charset=utf-8`); any other extension returns `404`.
  - Resolve `const full = path.join(ASSETS_DIR, filename);`. Verify `fs.existsSync(full)` and `fs.statSync(full).isFile()`; otherwise return `404` (`{ error: "not found" }`).
- `server.mjs` MUST start and serve `/` normally even if `skills/grill-with-ui/assets/openui-preview.bundle.js` is absent (`page.html` handles `404` gracefully).

---

## 3. Zero-Dependency OpenUI Preview Renderer (`skills/grill-with-ui/assets/openui-preview.bundle.js`)

### 3.1 Single-File Architecture (Zero npm, Zero Build Step)
- Committed file: `skills/grill-with-ui/assets/openui-preview.bundle.js` (plain ES2020 browser IIFE, zero external runtime or build dependencies, keeping `README.md`'s *"Node 20 or newer. Zero npm packages. Zero build step."* intact).
- All preview component styles are embedded inside the JS file and injected into a **Shadow DOM** root — there is NO separate `.css` or `.map` file.
- Copied automatically into every target repo by `install-senju.sh` (which copies every `skills/*` directory).
- Exports `window.GrillOpenUIPreview` in browsers (and attaches to `globalThis.GrillOpenUIPreview` so `smoke.mjs` can load it via `vm.runInNewContext` in plain Node with zero npm dependencies):
  ```js
  globalThis.GrillOpenUIPreview = {
    // Pure parser/AST seam (zero DOM required — testable directly in Node).
    // Returns { ok: boolean, partial: boolean, ast: Node|null, warnings: string[], error: string|null }.
    parse(code) { ... },

    // Renders OpenUI Lang `code` into `containerEl` using theme ("light" | "dark").
    // Returns:
    //   Clean:   { ok: true,  partial: false, warnings: [],       error: null, unmount: () => void }
    //   Partial: { ok: true,  partial: true,  warnings: string[], error: null, unmount: () => void }
    //   Failed:  { ok: false, partial: false, warnings: string[], error: string, unmount: () => void }
    mount(containerEl, { code, theme }) { ... }
  };
  ```

### 3.2 Supported OpenUI Lang Grammar
`parse(code)` supports both OpenUI's line-oriented assignment form and bare root expression form:
- **Comments:** `// ...` to end of line.
- **Statements:** Zero or more identifier assignments `name = Expr` (separated by newlines or semicolons), followed by (or including) a root expression. If assignments exist and `root` is defined, `root` is the rendered root; otherwise the last top-level expression/assignment is the root. Identifier references resolve in **two passes** across all assignments (so top-down `root = Stack([hdr, body])` followed by `hdr = Header(...)` works naturally). An unresolved identifier or reference cycle records a warning in `warnings[]`, sets `partial: true`, and renders a safe placeholder node (never crashing or infinite-looping).
- **Expressions:**
  - Component call: `ComponentName(arg1, arg2, propName=expr, ...)` (supports multiline calls, trailing commas).
  - Literals: double-quoted or single-quoted strings (with `\"`, `\'`, `\\`, `\n`, `\t` escapes), numbers, booleans (`true`/`false`), `null`.
  - Variables/placeholders: `$identifier` (rendered as clean sample badge/placeholder text, e.g., `$sessions` → `sessions`).
  - Arrays: `[expr, ...]`.
  - Objects: `{ key: expr, ... }`.
- **Error Recovery (`partial: true`):**
  - If a syntax error occurs partway through (e.g., an unclosed paren/bracket at EOF or one malformed statement among valid ones), the parser records a warning in `warnings[]`, auto-closes open structures where possible, and returns `{ ok: true, partial: true, ast, warnings, error: null }` if a usable root node was recovered.
  - If input is empty or no root component node can be parsed, returns `{ ok: false, partial: false, ast: null, warnings, error }`.

### 3.3 Core Component Catalog & Interactive Behavior
Each component accepts both intuitive positional arguments and named props; container components (`Stack`, `Row`, `Grid`, `Card`) normalize array children, single child nodes, or variadic positional children identically:
- **Layout:** `SplitLayout(sidebar, main)`, `Stack(children, gap)`, `Row(children, gap)`, `Grid(children, cols)`, `Card(title, children)`, `CommandShell(placeholder, panels)`
- **Navigation & Switching (locally interactive inside the preview!):**
  - `Header(title, subtitle|badge, actions)` — 2nd positional arg is rendered as `badge` if it is a component node (e.g., `Badge(...)`), otherwise as `subtitle` text; `actions` accepts a single node or array.
  - `NavList(items, active)` — `items` accepts strings or `{ label, badge }` objects; `active` matches either a 0-based numeric index or an item label string (default `0`); clicking an item switches active highlight.
  - `Tabs(tabs)` — `tabs` accepts an array of `Tab(label, content|children)` nodes, `{ label|title, content|children }` objects, or plain string labels; clicking a tab switches the visible tab panel.
- **Data & Metrics:** `MetricRow(items)`, `Stat(label, value, delta)`, `DataTable(cols, rows, sortable)` (clicking a column header toggles sort when `sortable=true`), `Badge(text, tone)`, `Alert(title, body, tone)`, `Text(content)`, `EmptyState(title, body, action)`
- **Inputs & Actions:** `Form(fields, submitLabel)`, `Input(label, placeholder, value)` / `CommandInput(placeholder)`, `Select(label, options)`, `Button(label, variant)` (clicking displays non-blocking local feedback state inside the preview)
- **Unknown Components:** Any unrecognized component name `FooBar(...)` renders a clean titled structural wireframe box displaying `FooBar`, its scalar props, and its child components recursively (never crashes).

### 3.4 Security & CSS Isolation Contract
- **Shadow DOM Isolation:** `mount(containerEl, ...)` attaches (or reuses) a Shadow DOM root (`containerEl.shadowRoot || containerEl.attachShadow({ mode: "open" })`), clears its children, injects a scoped `<style>` block parameterized by `theme` (`"light"` or `"dark"`), and mounts the rendered tree inside the shadow root. `page.html`'s bare element rules cannot leak in, and preview styles cannot leak out.
- **Strict XSS Safety:** The renderer MUST construct all DOM nodes exclusively via `document.createElement` and `textContent` / safe attributes (`type`, `placeholder`, `role`, `aria-*`). It MUST NEVER use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, or `new Function`. Any URL-like prop (`href`, `src`) starting with `javascript:` or `data:` (case-insensitive, trimmed) MUST be ignored/stripped.
- **Clean Unmount:** `unmount()` removes all children from the shadow root and releases any local listeners.

---

## 4. Card UI UX, Lifecycle & Fallback (`skills/grill-with-ui/page.html`)

### 4.1 Persistent Preview Host & Modal DOM Architecture
To prevent `renderMain()`'s `innerHTML` replacement from wiping live preview state or leaking `unmount()` on every 1-second `/state` poll tick:
- Inside `<main id="main">`, split the DOM into three persistent child containers created once at boot:
  1. `<div id="main-head"></div>` (question header, meta, body — updated by `renderMain()`, including the `!q` empty state so `main.innerHTML` is never overwritten).
  2. `<div id="preview-region" hidden></div>` (persistent preview shell: variant toggle bar, header controls, warning banner, `<div id="preview-host"></div>`, and collapsible raw source `<pre>` — updated surgically without clobbering `#preview-host` unless the mount key changes).
  3. `<div id="main-body"></div>` (options and custom answer — updated by `renderMain()`; discussion thread stays in `<aside id="aside">`).
- Mount the **Fullscreen Expand Modal** (`<div id="preview-modal" role="dialog" aria-modal="true" hidden>`) as a direct child of `<body>` outside `#desk` / `<main>` with `position: fixed; inset: 0;` and explicit `#preview-modal[hidden] { display: none; }` so `body`'s CSS grid layout is unaffected and `render()` calls never destroy an open modal.
- Track active mount handles (`inlineMount` and `modalMount`) with a mount key `previewLoaderState + "\0" + q.id + "\0" + activeKey + "\0" + variant.code + "\0" + effectiveTheme`. Re-mount ONLY when the key changes, always calling `prev.unmount()` before re-mounting or hiding `#preview-region`.

### 4.2 Decoupled A/B/C Preview Panel & Controls
When the active question `q` has `q.preview && q.preview.format === "openui"`:
- **Active Variant State:** `activePreviewByQ[q.id]` defaults to `q.preview.defaultVariant || q.preview.variants[0].k`. If a subsequent `patch` removes that key from `q.preview.variants`, fall back automatically to `q.preview.defaultVariant || q.preview.variants[0].k`.
- **Variant Toggle Bar:** One `<button role="tab">` per variant inside a `[role="tablist"]`: displays `Option <k> · <label>` when `v.label` is a non-empty string, or `Option <k>` when `v.label` is omitted/empty. Bind `←` / `→` wrap-around keyboard navigation directly on each `[role="tablist"]` (checking `e.target.closest('[role="tab"]')` so Shadow DOM inputs inside `#preview-host` are never hijacked), moving focus to the newly selected tab within that same tablist.
- **Header Controls:**
  - **"Pick Option `<k>`"** button: enabled only when `q.options` contains an option with `o.k === activeKey`. Clicking it calls `selectOptionByKey(activeKey)` (refactored out of `selectOption(opt)` so both `.opt` clicks and the Pick button share the exact same key-based staging logic). Displays `"Selected ✓"` state whenever `(staged[q.id] && staged[q.id].option === activeKey) || (!staged[q.id] && q.answer && q.answer.option === activeKey)`.
  - **"Source"** button: toggles visibility of the raw `OpenUI Lang` `<pre>` block for the active variant.
  - **"Expand"** button: opens `#preview-modal` displaying the same variant toggle bar, live rendered preview, **"Pick Option `<k>`"** button (keeping the modal open so the user sees `"Selected ✓"` update immediately), and Close button (`Esc` or backdrop click closes the modal, calls `modalMount.unmount()`, and returns focus to the `"Expand"` button; opening focuses the modal's active tab or Close button). If a `/state` poll deletes `q.preview` while the modal is open, close and unmount the modal cleanly.
- **Decoupled Selection Rule:**
  - Clicking a preview tab updates `activePreviewByQ[q.id]` ONLY — it NEVER stages or overwrites `staged[q.id]`.
  - Clicking a lettered option row in `#main-body` calls `selectOptionByKey(o.k)` AND, if `q.preview.variants` contains `o.k`, sets `activePreviewByQ[q.id] = o.k` so the preview tracks the selected option.

### 4.3 Theme Sync & Lazy Script Loader State Machine
- **Theme Resolution:** Add `resolveEffectiveTheme()`: returns `"dark"` or `"light"` directly when `document.documentElement.getAttribute("data-theme")` is `"dark"` or `"light"`, or resolves `"system"` via `window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"`. Call `syncPreview()` inside `applyTheme()` and on `window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncPreview)`.
- **Lazy Script Loader State Machine:** Track `previewLoaderState` ∈ `"idle" | "loading" | "ready" | "failed"`:
  - Only when a question with `preview.format === "openui"` is present and `previewLoaderState === "idle"`, set `"loading"` and inject one `<script src="/assets/openui-preview.bundle.js">`.
  - While `"loading"`, show a dedicated non-blocking loading indicator element (outside `#preview-host`'s shadow root, hidden once `"ready"` or `"failed"`) reading `"Loading OpenUI preview..."` (never flashing the error banner).
  - On `onload`: set `"ready"` (or `"failed"` if `window.GrillOpenUIPreview` is missing) and call `syncPreview()` using the *current* active question/variant (ignoring stale state from before the load completed).
  - On `onerror`: set `"failed"` (cached — subsequent `1s` poll ticks MUST NOT re-request the missing script) and call `syncPreview()`.
- **Graceful Fallback:**
  - When `previewLoaderState === "failed"`, or `mount()` throws or returns `{ ok: false }`: hide `#preview-host` (unmounting any previous mount), show a non-blocking warning banner (`"Preview renderer unavailable"` or `"Preview syntax error: <error>"`), and auto-expand the raw `OpenUI Lang` source `<pre>`.
  - When `mount()` returns `{ ok: true, partial: true, warnings }`: keep the partially recovered preview visible AND show a non-blocking warning banner (`"Partial preview: <warnings[0]>"`) with the collapsible raw source tab available.
  - Never throw unhandled exceptions or block answering/sending.

---

## 5. Skill & Workflow Wiring

1. **New skill: `skills/ui-ux-standards/SKILL.md`** (plus local `.agents/skills/ui-ux-standards`, `.cursor/skills/ui-ux-standards`, `.claude/skills/ui-ux-standards` symlinks so `./install-senju.sh check` passes)
   - Concise, stack-agnostic UI/UX standards rubric with an explicit **Hard Failures vs. Non-Blocking Polish** split:
     - **Hard Failures (fix in single `code-review` pass):**
       1. Missing interactive state coverage (silent dead buttons/clicks, unhandled loading/error/empty states on async or list views).
       2. Unreadable contrast or broken theme tokens (hardcoded dark/light collisions that make text illegible in light or dark mode).
       3. Broken keyboard/focus accessibility (unfocusable interactive controls, focus traps, or missing `Esc`/close paths on modals).
       4. Severe overflow/clipping (primary controls unreachable or horizontal page overflow on narrow viewports).
     - **Non-Blocking Polish (file as `review-followup`):**
       1. Visual hierarchy & spacing refinements, density tuning, micro-copy polish, and secondary responsive ergonomics.
2. **`skills/grill-with-ui/SKILL.md`**
   - Document the `preview: { format: "openui", defaultVariant, variants }` schema, the supported OpenUI Lang quick reference, lazy-loaded zero-dependency asset behavior, and decoupled A/B/C toggle + fallback contract.
3. **`skills/grill-with-docs/SKILL.md`**
   - Instruct agents to attach `preview.format = "openui"` with 2–3 structurally different variants whenever a frontier question involves screen layout, navigation, or interaction flows.
   - Instruct agents to capture approved layout decisions into a **UI Surface Contract** section inside the written spec (referencing `skills/ui-ux-standards/SKILL.md`).
4. **`skills/grill-with-senju/SKILL.md`**
   - Update **Touchpoint 1** and the **Pre-Goldfish Handoff Gate (Buildable Spec Check)** to capture approved OpenUI Preview layout decisions into the spec's **UI Surface Contract** + reference `skills/ui-ux-standards/SKILL.md`.
   - Clarify that OpenUI Preview is the default for greenfield/structural UI exploration in Touchpoint 1 (superseding `skills/prototype/UI.md` Sub-shape B during design), while `skills/prototype/UI.md` Sub-shape A remains preferred when tweaking an existing styled page with real app data.
5. **`skills/code-review/SKILL.md`**
   - In Step 3 (*Identify the standards sources*), trigger `skills/ui-ux-standards/SKILL.md` whenever the diff touches user-facing UI files (`.html`, `.css`, `.scss`, `.jsx`, `.tsx`, `.vue`, `.svelte`, `.qml`, `.ui`, or `page.html`).
   - In Step 4 (*Spawn both sub-agents in parallel* — Standards sub-agent prompt), paste its Hard Failures / Non-Blocking Polish summary so Hard Failures are fixed in the single pass and Non-Blocking Polish items are filed as `review-followup`.
6. **Inventory Docs (`README.md`, `skills/README.md`):**
   - Update skill inventory counts and list `ui-ux-standards` cleanly.

---

## 6. Verification & Testing Surface

1. **Automated Smoke Tests (`smoke.mjs`):**
   - Valid `preview` patch succeeds via CLI (`{"ok":true,...}`) and is returned by `GET /state`.
   - Invalid `preview` patches exit `2` (non-object `preview`, bad `format`, empty `variants`, non-object variant, missing `k`, duplicate `k`, missing/blank `code`, non-string `label`, unknown `defaultVariant`).
   - Null-deleting `"preview": null` removes `preview` cleanly.
   - `GET /assets/openui-preview.bundle.js` returns `200` with `application/javascript`.
   - Invalid/traversal asset paths (`GET /assets/..` sent via raw `node:http` request so WHATWG `fetch()` doesn't normalize dot-segments, `GET /assets/..%2Fserver.mjs`, `GET /assets/missing.js`, `GET /assets/not-js.txt`) return `400` or `404` (never `200` or `500`).
   - Pure-Node `vm.runInNewContext` test loading `skills/grill-with-ui/assets/openui-preview.bundle.js` and verifying `GrillOpenUIPreview.parse(...)` on: valid OpenUI Lang (assignments + nested calls), unknown component names, partial recovery (`partial: true, warnings.length > 0`), and total failure (`ok: false, error != null`) without throwing.
2. **Install & Repo Integrity Checks:**
   - `bash install-senju.sh --into /tmp/senju-dry-check` succeeds, copies `skills/ui-ux-standards/SKILL.md`, and copies `skills/grill-with-ui/assets/openui-preview.bundle.js` (verified with `test -f`).
   - `bash install-senju.sh check` passes cleanly in this repo (all local symlinks + `smoke.mjs`).
