---
version: "1.0"
name: "Grill with Senju — Card UI Visual System"
description: "Valdorian Tactile Editorial workbench with 4 curated OKLCH palettes, bespoke local .webp craft assets, and zero external CDN dependencies."
archetype: "Valdorian Tactile Editorial"
colors:
  canvas: "oklch(0.16 0.012 65)"
  surface: "oklch(0.205 0.014 65)"
  ink: "oklch(0.93 0.014 78)"
  inkMuted: "oklch(0.73 0.016 74)"
  border: "oklch(0.31 0.016 68)"
  accent: "oklch(0.69 0.145 45)"
  danger: "oklch(0.68 0.17 28)"
typography:
  fonts:
    display: "Iowan Old Style, Charter, Georgia, serif"
    body: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif"
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, Liberation Mono, monospace"
  sizes:
    h1: "1.375rem"
    h2: "1.75rem"
    body: "0.9375rem"
    caption: "0.75rem"
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "36px"
registries: []
---

# DESIGN.md — Grill with Senju Card UI

## 1. Visual Theme & Atmosphere

- **Archetype:** **Valdorian Tactile Editorial** — a warm, physically crafted design-review workbench that feels like an unmistakable sibling to Valdorian Desk and First Principles, standing clearly apart from stock `grill-with-ui`.
- **Density Dial:** **Balanced Daily Workbench + Adaptive Split-Pane** — spacious 3-pane desktop layout (`>= 1080px`) that collapses gracefully into drawer-backed rails below `1080px` so narrow internal harness browser panes (`640–960px`) stay uncluttered.
- **Polarity & Multi-Palette Switcher:** Persisted in `localStorage` under `grill-senju-palette` (plus existing `grill-senju-theme` for `system` / `light` / `dark` mode on `senju-editorial`) via a compact header swatch switcher offering **4 curated OKLCH palettes** (all public-safe, trademark-free names):
  1. **`senju-editorial` (Default)** — Follows `grill-senju-theme` (`system` / `light` / `dark`): warm obsidian dark / archival parchment light, terracotta & burnished brass accents.
  2. **`imperial-slate`** — Ceremonial dark workbench (OpenUI polarity `"dark"`): gunmetal & blackened bronze, burnished gold & crimson wax-seal accents.
  3. **`archival-ivory`** — Calm daylight studio (OpenUI polarity `"light"`): sunlit cotton paper, deep espresso-sepia ink, cobalt & muted sage accents.
  4. **`phosphor-foundry`** — High-focus cockpit dark (OpenUI polarity `"dark"`): obsidian luminance ladder, precision emerald & amber telemetry accents.

## 2. Color Palette & Roles

Every palette defines the full semantic custom-property set on `:root` / `:root[data-palette="..."]` meeting WCAG AA (`>= 4.5:1` body/label text, `>= 3:1` UI borders, badges, and interactive controls):

| Token Role | CSS Custom Property | `senju-editorial` (Dark) | `senju-editorial` (Light) | `imperial-slate` (Dark) | `archival-ivory` (Light) | `phosphor-foundry` (Dark) |
| --- | --- | --- | --- | --- | --- | --- |
| Canvas | `--bg` | `oklch(0.16 0.012 65)` | `oklch(0.96 0.012 82)` | `oklch(0.145 0.014 250)` | `oklch(0.968 0.012 85)` | `oklch(0.13 0.012 240)` |
| Elevated Surface | `--panel` | `oklch(0.205 0.014 65)` | `oklch(0.992 0.006 82)` | `oklch(0.19 0.016 248)` | `oklch(0.994 0.006 85)` | `oklch(0.175 0.014 240)` |
| Recessed Well | `--well` | `oklch(0.14 0.01 65)` | `oklch(0.935 0.014 80)` | `oklch(0.125 0.012 250)` | `oklch(0.94 0.015 82)` | `oklch(0.11 0.01 240)` |
| Hover Surface | `--hover` | `oklch(0.245 0.016 65)` | `oklch(0.92 0.014 80)` | `oklch(0.23 0.018 248)` | `oklch(0.925 0.015 82)` | `oklch(0.22 0.016 240)` |
| Primary Ink | `--ink` | `oklch(0.93 0.014 78)` | `oklch(0.19 0.015 68)` | `oklch(0.935 0.012 85)` | `oklch(0.21 0.02 58)` | `oklch(0.92 0.015 160)` |
| Secondary Ink | `--ink-2` | `oklch(0.73 0.016 74)` | `oklch(0.41 0.018 70)` | `oklch(0.74 0.015 245)` | `oklch(0.42 0.02 60)` | `oklch(0.73 0.018 165)` |
| Muted Ink | `--ink-3` | `oklch(0.60 0.015 72)` | `oklch(0.50 0.016 72)` | `oklch(0.61 0.014 245)` | `oklch(0.51 0.018 60)` | `oklch(0.60 0.016 170)` |
| Hairline Rule | `--rule` | `oklch(0.31 0.016 68)` | `oklch(0.86 0.015 78)` | `oklch(0.31 0.018 248)` | `oklch(0.855 0.016 80)` | `oklch(0.29 0.018 235)` |
| Primary Accent | `--accent` | `oklch(0.69 0.145 45)` | `oklch(0.49 0.14 34)` | `oklch(0.77 0.13 82)` | `oklch(0.49 0.14 252)` | `oklch(0.75 0.16 156)` |
| On-Fill Text | `--on-fill` | `oklch(0.16 0.012 65)` | `oklch(0.99 0.005 82)` | `oklch(0.145 0.014 250)` | `oklch(0.99 0.005 85)` | `oklch(0.13 0.012 240)` |
| Staged / Pending | `--stage` | `oklch(0.77 0.14 78)` | `oklch(0.55 0.14 68)` | `oklch(0.77 0.13 82)` | `oklch(0.54 0.14 68)` | `oklch(0.79 0.15 78)` |
| Confirmed / Live | `--ok` | `oklch(0.73 0.12 152)` | `oklch(0.44 0.11 150)` | `oklch(0.73 0.12 154)` | `oklch(0.46 0.09 152)` | `oklch(0.75 0.16 156)` |
| Careful / Danger | `--careful` | `oklch(0.68 0.17 28)` | `oklch(0.48 0.15 28)` | `oklch(0.66 0.18 22)` | `oklch(0.47 0.16 26)` | `oklch(0.69 0.17 28)` |
| Taste / Yours | `--taste` | `oklch(0.75 0.11 292)` | `oklch(0.45 0.12 292)` | `oklch(0.74 0.11 295)` | `oklch(0.45 0.12 288)` | `oklch(0.75 0.11 285)` |

Derived soft/line/chip tokens (`--accent-line`, `--ok-soft`, `--stage-soft`, `--stage-line`, `--careful-soft`, `--careful-line`, `--taste-soft`, `--taste-line`, `--warn-soft`, `--chip-g-*`, `--chip-x-*`, `--chip-p-*`) derive cleanly from the base tokens above via `color-mix(in oklch, ...)` with solid fallback rules so chip text always keeps `>= 4.5:1` contrast.

## 3. Typography Rules

- **Zero External CDN Leaks:** Uses privacy-clean system/local stacks only (zero Google Fonts or external stylesheet requests, keeping `grill-with-ui` 100% offline).
- **Display / Headings (`--serif`):** Editorial serif for session title, question titles (`h2`, `clamp(1.375rem, 2.2vw, 1.75rem)`, `line-height: 1.18`), option key letters, and glossary terms.
- **Body / Controls (`--sans`):** Crisp humanist system sans (`0.9375rem`, `line-height: 1.55`, prose `max-width: 66ch`).
- **Telemetry / Inline Code / Badges (`--mono`):** System monospace with `font-variant-numeric: tabular-nums` on round counters, staged counts, progress ratios, and inline `<code>` pills rendered by `md()`.

## 4. Component Stylings

- **Unlock Gate Card:** Centered craft card over a subtle `atelier-surface.webp` backdrop with `senju-crest.webp` emblem (`48x48px`), "Unlock Grill Session" heading (zero pre-auth session topic/intent metadata leaked before unlock), read-only `--copy` CLI hint, password-type unlock input, and explicit error feedback on invalid key.
- **Header Command Strip:** `senju-crest.webp` (`28x28px`) + session title + live **Agent Heartbeat Pill** (`#status`) + **Palette Swatch Picker** (`4` palettes + `System` / `Light` / `Dark` mode control for `senju-editorial`) + **Terms** popover button (`#terms-toggle`) + responsive drawer toggles (`< 1080px`).
- **Option Cards:** Semantic interactive controls (`<button>` / `<label>` wrapping `<input type="radio">` or `<input type="checkbox">`) with lettered keycap/checkbox column, Markdown-formatted option copy, Recommendation Spotlight badge, and fixed 4-column Rating Matrix (`UX`, `Correct`, `Risk`, `Cost`) with high-contrast semantic borders.
- **Action Controls & Focus Rings:** Every interactive control uses semantic `<button>` / `<input>` elements with `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`. Never remove focus outlines. Disabled buttons maintain readable `>= 4.5:1` contrast (use `--well` / `--ink-2` with `--rule` border rather than white-on-muted-gray).
- **Sticky Bottom Action Dock:** Persistent footer bar showing answered progress bar (animated via `transform: scaleX(...)`, never `width`), live staged-action counter pill, `⌘/Ctrl+Enter` hint, and primary **Send to Agent** button.

## 5. Layout Principles

- **Desktop (`>= 1080px`):** 3-column CSS Grid (`248px` Rounds Rail | `minmax(0, 1fr)` Question Canvas | `296px` Discussion & Context Rail) inside a `100dvh` (`100vh` fallback) viewport shell with independent scroll containers.
- **Zero Nested Cards-in-Cards:** The Question Canvas renders directly on `--panel` with `1px` hairline dividers; only option rows, rating chips, and OpenUI Preview frames use bordered surfaces.
- **Bespoke Local Assets:** `skills/grill-with-ui/assets/senju-crest.webp` (`<= 50 KB`, alpha-transparent so it sits cleanly on both light and dark palettes) and `skills/grill-with-ui/assets/atelier-surface.webp` (`<= 100 KB`, subtle dark-neutral `background-size: cover` texture blended at low opacity) served locally via `/assets/` with clean CSS-only fallback via `addEventListener("error", ...)`.

## 6. Depth & Elevation

- **Luminance + Hairline Strategy:** Rely on tonal surface steps (`--well` -> `--bg` -> `--panel`) and crisp `1px solid var(--rule)` borders rather than heavy blurry drop shadows.
- **Overlays Only:** Subtle grounded elevation (`0 12px 32px oklch(0 0 0 / 0.24)`) is reserved strictly for floating overlays (Terms popover, Palette picker menu, Unlock Gate card, mobile drawers, and OpenUI fullscreen modal).

## 7. Do's and Don'ts

- **Locked Signature Design Spell:** Tactile option cards with crisp `:active` `1px` press detent (`transform: translateY(1px)`), subtle pulsing live-agent heartbeat beacon on the status pill, and smooth staged-count badge pulse in the bottom Action Dock — all disabled cleanly under `@media (prefers-reduced-motion: reduce)`.
- **Hard Anti-Pattern Bans:**
  - Zero generic SaaS purple-to-blue radial gradients.
  - Zero heavy blurry drop shadows on flat cards.
  - Zero nested cards-in-cards.
  - Zero external CDN font, icon, or image requests (100% offline loopback).
  - Zero layout-thrashing animations or `transition: all` (animate only `transform`, `opacity`, `border-color`, `background-color`).

## 8. Responsive Behavior

- **Wide (`>= 1080px`):** Full 3-pane workbench.
- **Medium / Internal Harness Pane (`640px–1079px`):** Left Rounds Rail and Right Discussion Rail collapse into accessible slide-over drawers (`role="dialog"`, `aria-modal="true"`) toggled from the Header Command Strip, giving the active Question Card full readable width.
- **Narrow (`320px–639px`):** Single-column stack, wrapping header controls, full-width option cards, compact sticky Action Dock, zero horizontal overflow. Uses `100dvh` with `100vh` fallback.

## 9. Agent Prompt Guide

- Read this `DESIGN.md` before editing `skills/grill-with-ui/page.html`.
- Keep `grill-with-ui` **zero-dependency** (plain Node 20+, single HTML file, zero npm packages, zero build step, zero external URLs).
- Implement all **4** curated OKLCH palettes (`senju-editorial`, `imperial-slate`, `archival-ivory`, `phosphor-foundry`) via `:root[data-palette="..."]` persisted in `localStorage` (`grill-senju-palette` + existing `grill-senju-theme`).
- Serve `senju-crest.webp` and `atelier-surface.webp` from `/assets/` with graceful CSS fallback bound via `addEventListener("error", ...)`.
- Enforce the Design Spell (`:active` `1px` detent, pulsing heartbeat beacon, staged-count badge pulse) with `@media (prefers-reduced-motion: reduce)` fallbacks.
- Preserve escape-first `md()` XSS safety (`https?://` only), semantic interactive controls, `>= 4.5:1` text contrast across all 4 palettes, and zero `smoke.mjs` static UI hygiene failures.
