# Maximo Rebrand — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Land the Maximo Wood identity once for the whole app — fonts, token values, base pieces, brand name and logo — so every screen shifts together and the per-screen redraws (a later plan) start from the right ground.

**Architecture:** The 1,197 `var()` uses keep their token NAMES; `:root` VALUES change. What leadership validated (map, customer colours, Action items status cells) is first pinned to literal values on its own tokens so the swap cannot reach it. Base classes (`.card`, `.row`, `.fig`, `.t-*`, controls, nav) are restated in the editorial grammar. A vitest "token contract" reads `globals.css` and guards palette, pins and contrast.

**Tech Stack:** Next.js App Router, `next/font/google` (Anybody, IBM Plex Sans, IBM Plex Mono), plain CSS in `src/app/globals.css`, vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-maximo-rebrand-design.md`

## Global Constraints

- Branch `maximo-rebrand`. Never push to `main` (a push deploys production).
- Palette: ink `#2B2A2A`, graphite `#3F3E3E`, muted `#6B6862`, signal `#F6CA21`, terra `#B4471F`, terra-deep `#9E3D1A` (text on clay), clay `#FBEEE8`, sand `#E4E1DB`, paper `#FFFFFF`.
- Radii: `3px` (tags, notes, inputs) and `999px` (clickable). Cards: `0`.
- No shadows except on floating layers (sheets, popovers, menus, toasts, drawers).
- Signal yellow is never a text colour and never an area fill outside the Action items board.
- Phone: no text under 12px; inputs stay 16px.
- Frozen, value-for-value: `--cat-1..8`, `--cat-rest`, `--map-*`, the map's ramp, `--pk-*-fill/ink`, `--pk-band-*`.
- No control is removed. No query, route, permission or copy changes except "Commercial OS" → "Maximo Sales".
- Dark scheme: switched off during the rebrand (`color-scheme: light`, dark blocks removed); re-derived in a later step from git history.

## Review Focus

1. Anybody fails to load (offline first visit) → figures must still read wide and bold from the fallback stack, no layout jump that hides a number.
2. A seven-figure dollar value in the wide display face on a 375px phone → clamps down, never overflows its tile.
3. A device set to dark mode → the app renders the light identity whole, not half-inverted.
4. Text on a signal or clay fill → always ink / terra-deep; contrast ≥ 4.5:1 (token contract test).
5. A frozen colour that used to reference a semantic token (`--pk-working-fill: var(--warn)`) → still renders its old value after the swap (token contract test).

---

### Task 1: Token contract test + pin what stays

**Files:**
- Create: `src/app/__tests__/tokens.test.ts`
- Modify: `src/app/globals.css` (the `--pk-*` block ~6737, `--cat-*` ~643, `--map-*` ~109, map section 4127–4502)

**Interfaces:**
- Produces: `rootTokens(css: string): Record<string,string>` (first light `:root` declarations merged in file order, test-local helper) and `contrast(a: string, b: string): number`.

- [ ] **Step 1: Write the failing test** — `tokens.test.ts` reads `src/app/globals.css` and asserts:
  - frozen: `--pk-waiting-fill #3d6aa8`, `--pk-working-fill #e2952f`, `--pk-working-ink #3a2508`, `--pk-stuck-fill #b1502e`, `--pk-stuck-ink #fbfcfc`, `--pk-done-fill #2c6e6b`, `--pk-done-ink #ffffff`, `--pk-not-started-fill #d5d9da`, `--pk-not-started-ink #46515b`, `--pk-band-1 #2c6e6b`, `--pk-band-2 #a2456e`, `--pk-band-3 #3d6aa8`; `--cat-1..8` = `#2a78d6 #eb6834 #1baf7a #eda100 #e87ba4 #008300 #4a3aa7 #e34948`, `--cat-rest #8a9299`; `--map-ground #ffffff`, `--map-line #fbfcfc`, `--map-paper #e2e7ea`, `--map-covered #d6dde2`;
  - none of the frozen tokens' values contains `var(`.
- [ ] **Step 2: Run** `npx vitest run src/app/__tests__/tokens.test.ts` — FAIL (pk tokens are `var(--warn)` etc.).
- [ ] **Step 3: Pin** the `--pk-*` tokens to the literals above; in the map section (4127–4502) and `sales-map.tsx`, replace each semantic colour that paints the map itself (not its frame text) with a new literal token `--map-pin`, `--map-pin-quiet`, `--map-count` carrying today's computed value.
- [ ] **Step 4: Run** the test — PASS.
- [ ] **Step 5: Commit** `test(css): token contract; pin the map and Action items colours`.

### Task 2: Fonts and palette

**Files:** Modify `src/app/layout.tsx`, `src/app/globals.css:24-175`; extend `tokens.test.ts`.

**Interfaces:**
- Produces (CSS custom properties, used by every later task): `--ink --graphite --muted --signal --terra --terra-deep --clay --sand --paper`, `--font-text --font-data --font-display`, `--r-tag: 3px`, `--r-control: 999px`, `--r-cta: 999px`, `--r-card: 0`, `--rule-strong: 2px solid var(--graphite)`, `--hl: inset 0 -0.32em 0 var(--signal)`, `--shadow-float`, `--shadow-1: none`, `--shadow-2: none`.

- [ ] **Step 1: Extend the test** — palette tokens equal the Global Constraints values; legacy names resolve (one hop) to: `--surface-page`/`--surface-card` paper, `--surface-sunken`/`--rule` sand, `--ink-primary` ink, `--ink-secondary` graphite, `--ink-muted` muted, `--accent*`/`--success-ink`/`--fill-ink`/`--data-1` graphite, `--on-accent`/`--on-ink` paper, `--surface-accent`/`--success-tint` sand, `--warn` signal, `--on-warn`/`--warn-ink` ink, `--warn-tint` `#FDF3CC`, `--danger` terra, `--danger-tint` clay; contrast ≥ 4.5 for ink/paper, graphite/paper, muted/paper, terra/paper, terra-deep/clay, ink/signal, ink/sand, paper/graphite; no `prefers-color-scheme: dark` left in the file.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Fonts** in `layout.tsx`: `Anybody({ subsets:["latin"], axes:["wdth"], variable:"--font-anybody", display:"swap" })`, `IBM_Plex_Sans({ weight:["400","500","600","700"], variable:"--font-plex-sans" })`, `IBM_Plex_Mono({ weight:["400","500","600"], variable:"--font-plex-mono" })`; drop Inter; body font `var(--font-text)`; `themeColor "#3F3E3E"`. In CSS: `--font-text: var(--font-plex-sans), ui-sans-serif, system-ui, sans-serif`; `--font-data: var(--font-plex-mono), ui-monospace, Consolas, monospace`; `--font-display: var(--font-anybody), "Arial Black", "Segoe UI", sans-serif`; `--font-fig` and `--font-mono` alias `--font-data`; `--font-inter` alias `--font-text`.
- [ ] **Step 4: Palette** — rewrite the first `:root` to the mapping in Step 1 with a new header comment naming the spec; delete the three dark blocks (main, cat, pk); `:root { color-scheme: light; }`.
- [ ] **Step 5: Run** test — PASS; `npx tsc --noEmit` clean.
- [ ] **Step 6: Commit** `feat(brand): Maximo fonts and palette on the existing tokens`.

### Task 3: Type roles and the display face

**Files:** Modify `src/app/globals.css:177-297` and the type ramp in `:root`.

- [ ] **Step 1:** Ramp: `--text-2xs 11px`, `--text-xs 11.5px`, `--text-sm 12.5px`, `--text-md 13.5px`, `--text-base 15px`, `--text-lg 16px`, `--text-title 19px`; new `--text-kpi: clamp(22px, 5.6vw, 34px)`, `--text-page: clamp(26px, 4vw, 44px)`. Under `@media (max-width: 899px)`: `--text-2xs: 12px; --text-xs: 12px`.
- [ ] **Step 2:** `.t-meta`, `.fig-sm`, `.fig-md`, `.fig-lg`, every eyebrow class (`.sales-eyebrow` and its kin, found by `grep -n "text-transform: uppercase"`) → `font-family: var(--font-data)`; eyebrows weight 600, `letter-spacing: 0.08em`, colour muted. `.fig-xl` and the KPI tile values (`.qs-tiles`, `.rw-tiles`, home tiles) → `font-family: var(--font-display); font-weight: 700; font-stretch: 110%; font-size: var(--text-kpi)`. New `.t-page` (display 750, stretch 125%, `--text-page`, graphite) and `.hl { box-shadow: var(--hl); }`.
- [ ] **Step 3:** Rewrite the two long comments ("WHICH FACE, AND WHY", "Figures") to state the new rule: display for the brand and key figures, Sans for words, Mono for data and metadata.
- [ ] **Step 4:** Fold the 17 literal `font-size: Npx` (non-glyph) onto the ramp.
- [ ] **Step 5: Verify** at `/reps` 1440px and 390px (screenshot): figures wide, eyebrows mono caps, no overflow with `$1,234,567`. Commit `feat(brand): type roles — Anybody figures, Plex Sans words, Plex Mono data`.

### Task 4: Surfaces, shape and controls

**Files:** Modify `src/app/globals.css` (Surfaces 298+, Controls 2461+, sheets 2969+, add menu 3078+, drawer 7271+, and every `box-shadow` / literal `border-radius`).

- [ ] **Step 1:** `.card`: `background: transparent; border: 0; border-top: var(--rule-strong); border-radius: 0; box-shadow: none`. `.row`: transparent, no border/radius/shadow, `border-bottom: 1px solid var(--sand)`; `.list { gap: 0 }`. `.row-lead`: sand, `--r-tag`.
- [ ] **Step 2:** Classify all 35 `box-shadow` uses: floating layers (sheet, popover, menu, toast, drawer, FAB) → `var(--shadow-float)` + `border-top: var(--rule-strong)` where they are panels; focus rings stay; everything else → none.
- [ ] **Step 3:** Literal radii: clickable → `var(--r-control)`; tags/pills/notes/inputs/tiles → `var(--r-tag)`; containers → 0; circles (`50%`) and the frozen PK cells/map stay.
- [ ] **Step 4:** Controls: default button = paper pill, `1.5px solid var(--graphite)`, Plex Sans 500; primary = graphite fill, paper text; act-now (record FAB, "Log & continue") = signal fill, ink text; chip = pill, sand border, selected graphite fill/paper text; input = `--r-tag`, sand border, graphite on focus, 16px; state pill = Plex Mono 500, padding `4px 7px`, `--r-tag` (hot: signal/ink; neutral: sand/ink; lost/late: clay/terra-deep); note = sand fill, Plex Sans 600; done state = check + muted text, no fill; movement up ink ▲, down terra ▼.
- [ ] **Step 5:** Fold the 68 literal hexes outside `:root` onto tokens, except frozen map/PK/cat values.
- [ ] **Step 6: Verify** by screenshot: `/reps`, `/tasks`, `/dealers`, `/home` (phone), one open sheet, one open menu (real click). Run `tokens.test.ts`. Commit `feat(brand): rules instead of cards; two radii; pill controls`.

### Task 5: Name, logo, chrome

**Files:**
- Create: `src/components/maximo-logo.tsx`, `public/icon.svg` (replace), `public/icons/*` (regenerate if PNGs exist)
- Modify: `src/components/nav-bar.tsx`, `src/components/tab-bar.tsx`, `src/app/login/page.tsx`, `src/app/layout.tsx`, `src/app/manifest.ts`, `src/lib/calendar/mirror-sync.ts:108`, `src/lib/calendar/team-sync.ts:81`, nav/tab CSS (2822+, 2967+)

**Interfaces:**
- Produces: `MaximoWordmark({ height?: number }): JSX.Element` and `MaximoMonogram({ size?: number }): JSX.Element` — inline SVG paths redrawn from the reference PNGs in the scratchpad (`maximo-logos/`), `fill="currentColor"`, `aria-label="Maximo"`.

- [ ] **Step 1:** Draw both marks as vector paths; compare against the reference PNGs side by side in the browser.
- [ ] **Step 2:** Every "Commercial OS" → "Maximo Sales" (7 places: `grep -rn "Commercial OS" src`). Update any test asserting the old string.
- [ ] **Step 3:** Nav bar: paper ground, `border-bottom: var(--rule-strong)`, wordmark (18px high) + "SALES" eyebrow in Plex Mono; current tab = graphite pill. Tab bar: paper, 1px sand top rule, current item ink with a 2px graphite top mark, labels ≥ 12px. Login: wordmark, "Sales" in display face, pill button.
- [ ] **Step 4:** Icon: yellow MW monogram on graphite `#3F3E3E`; manifest `theme_color`/`background_color` graphite/paper.
- [ ] **Step 5: Verify** desktop nav, phone tab bar, login by screenshot; `npx vitest run`, `npx tsc --noEmit`, `npm run lint`. Commit `feat(brand): Maximo Sales — name, wordmark, icon, nav`.

### Task 6: Sweep

- [ ] **Step 1:** Screenshot every route at 1440px (admin) and 390px (rep): `/home /reps /tasks /dealers /accounts /accounts/[id] /my-work /routine /say /visits/pk /quotes /sell-through /settings /weekly /review /login`. List what is broken (overflow, invisible text, lost affordance) — fix only breakage; redraws belong to the per-screen plan.
- [ ] **Step 2:** Confirm by eye that the map and the Action items board cells are pixel-identical in colour to production.
- [ ] **Step 3:** Full suite `MCP_IT=1 npx vitest run`, tsc, lint. Commit. Hand the local URL to Andre.
