# Maximo Wood key visual across GMX Sales — design

Date: 2026-11-28 · Owner: Andre · Status: awaiting approval

## Intent

Leadership said in the last meeting that no product other than Maximo moves
through this app: it is Maximo's sales tool and must look like the same brand.
The whole application takes the identity of Maximo's "Northeast Pipeline"
report (analysis PDF: Drive `Northeast_Pipeline_Identidade_Visual.pdf`).
Andre: change everything, locally, with care, make it beautiful, publish after.

## Goals

- Every screen reads as Maximo Wood: an editorial printed report on the web.
  White paper, near-black ink, thin rules, one yellow highlighter, terracotta
  for what slips. Data aesthetics, not marketing.
- Nothing a user can do today is lost. Every validated control stays.
- Phone screens (reps) stay comfortable in a truck; desktop screens (admins)
  stay dense.

## Non-goals

- No change to data, queries, permissions, routes, navigation order or copy
  (except the product name, see Open question 1).
- The map keeps its geometry, interactions and legend structure. Only its
  colours move to the new palette.
- Tasks keep their structure (bands, priority order, columns, Eisenhower
  matrix). Only type, colour and rules change.
- The agent connector, service worker logic and e-mail/calendar text are out.

## Anti-goals

- "Maximo colours on another product's skeleton": floating rounded cards on a
  grey ground with new paint. That is approach A, rejected.
- Yellow everywhere. It works at ~1% of elements; as a fill for areas or as
  text (1.6:1 on white) it fails.
- Tiny type on phones. The PDF itself flags 11px as too small.

## Approaches considered

- **A. Paint only** — swap tokens (colour, font, radius). Hours of work, but
  the card skeleton stays and it does not deliver "looks Maximo". Rejected.
- **B. Foundation, then screen by screen** — chosen by Andre 2026-11-28. New
  tokens, fonts and base pieces land once for the whole app; then each screen
  is redrawn in the editorial grammar and approved by Andre locally before the
  next; one publish at the end. App stays usable throughout.
- **C. Rewrite the CSS from scratch** — cleanest result, but `globals.css` is
  8,589 lines of validated mobile/map/table fixes; high breakage risk for no
  visible gain over B. Rejected.

## The identity (from the PDF)

Tokens:

```
--ink #2B2A2A      text, names, values (14.3:1 on white)
--graphite #3F3E3E titles, active control, strong rule
--muted #6B6862    secondary text, table heads (5.6:1)
--signal #F6CA21   highlighter only: main KPI, hot stage, act-now
--terra #B4471F    alerts, late, lost (5.4:1 on white)
--clay #FBEEE8     fill behind terra text
--sand #E4E1DB     row rules, neutral pills, chips
paper #FFFFFF      the page
```

Type: **Anybody** (variable, wdth axis) 700–750 at 110–125% width for page
titles and key figures; **IBM Plex Sans** for reading; **IBM Plex Mono** for
everything that is data or metadata (dates, values, status, eyebrows, table
heads; eyebrows uppercase +0.08em).

Shape: two radii only — 3px (tags, notes, inputs) and 999px (anything
clickable: chips, buttons). No cards, no shadows, no gradients. A 2px graphite
rule opens a block; 1px sand rules separate rows. Main KPI gets the
highlighter: `box-shadow: inset 0 -0.32em 0 var(--signal)`.

## How the current system maps (decisions)

Current tokens live in `:root` of `src/app/globals.css` (1,197 `var()` uses,
68 literal hexes outside `:root`, 35 shadows, 89 literal radii, 17 literal
font sizes). The existing token NAMES stay (so the 1,197 uses keep working);
their VALUES change, and new tokens are added for the new roles.

| Today | Becomes |
|---|---|
| `--surface-page` concrete grey | paper `#FFFFFF` |
| `--surface-card` near-white | paper; a "card" is a block opened by a 2px graphite rule, no radius, no shadow |
| `--surface-sunken`, `--rule` | sand |
| ink primary / secondary / muted | ink / graphite / muted |
| teal `--accent*`, `--success*` ("done, verified, on plan") | graphite. Done is a neutral state: graphite check / graphite fill. There is no green in this brand. *(my call)* |
| amber `--warn*` ("act now") | signal yellow with ink text (9.1:1) |
| clay `--danger*` | terra on clay. Text on clay uses the darker `#9E3D1A` the PDF recommends; terra on white stays `#B4471F`. *(my call)* |
| `--fill-ink` solid button | graphite pill, white text |
| `--r-control`, `--r-cta` | 999px; `--r-card` → 0; new `--r-tag: 3px` |
| `--shadow-1/2` | none. Exception: things that float OVER the page (sheets, popovers, menus, toasts) keep one soft shadow plus a 2px graphite top rule, or they cannot be told from the page. *(my call)* |
| Inter (`--font-inter`, `--font-fig`) | `--font-text` Plex Sans, `--font-data` Plex Mono, `--font-display` Anybody, loaded with `next/font/google` (self-hosted, cached by the service worker; fallbacks: system sans / `ui-monospace` / a wide system sans) |
| "mono only in `.paste-box`" rule (Andre, Aug) | superseded: Plex Mono carries data and metadata, as the identity says. Flagged to Andre 11-28. |
| map ramp (`--cat-1` teal mixed into `--map-ground`) | sand → graphite ramp on paper; quiet/blind markers terra; selection outlined in signal. Geometry untouched. *(my call, shown to Andre on the Sales screen)* |

Yellow discipline *(my call, follows the PDF's own warning)*: signal is for the
ONE main figure of a screen, hot stages, and the act-now control (record FAB,
"Log & continue"). Context notes go on sand, not yellow.

Type floor *(my call)*: desktop follows the report (11px mono eyebrows and
pills). On phones nothing goes under 12px and inputs stay 16px (iOS zoom
floor). The 7-step type ramp is kept as a ramp; sizes are re-set to the
report's scale (44/34 display, 15, 13.5, 12.5, 11.5, 11) with the phone floor.

Dark mode *(my call)*: light is built first. At the end a dark ramp is derived
in the same language (warm near-black paper, sand rules darkened, signal
unchanged) rather than removing dark mode.

State grammar once teal is gone *(my call, from the builder check)*: three
things used to be told apart by colour and must now be told apart by form.
- **Press me**: pill with a 1.5px graphite border (the report's button);
  the one primary action of a view is a graphite-filled pill.
- **Selected** (chip, tab, segment): graphite fill, white text.
- **Done / verified / on plan**: never a fill. A check glyph and muted text
  (a done row recedes). "On plan" is plain ink.
- **Movement**: up is ink with ▲, down is terra with ▼. Terra is the only
  directional colour.

Service worker *(my call)*: `next/font` files live under `/_next/static/media`
and are cached on first fetch like every other static asset, so a phone that
has opened the app once online has the fonts offline. The only `sw.js` change
allowed is the cache version bump at publish.

Kept exactly as leadership validated them (Andre, 2026-11-28): **the map**
(its colours and ramp, `--map-*`, `--cat-1..8` — Bianca's eight customer
colours wherever they appear: `team-sales.tsx`, `agenda-calendar.tsx`,
`sales-map.tsx`, `sell-through.ts`) and **the Action items board** (its five
full-cell status fills and progress fill). These keep their current VALUES via
their own tokens, decoupled from the tokens that change; only the type faces
and the frame around them (rules, heads, chips) follow the new identity. This
overrides the map-ramp row in the table above.

Name and logo (Andre, 2026-11-28): the product is **"Sales"** for now, under
the Maximo brand — "Maximo Sales" in title, manifest, login and nav; the
calendar strings that say "Commercial OS" change with it. Logos from
maximowood.com: the black MAXIMO wordmark (`/logos/MAXIMO_NO_TAGLINE_LOGO_BLACK.svg`)
for nav and login, the yellow MW monogram (`/logos/MAXIMO_MW_LOGO_YELLOW.svg`)
for the app icon on a graphite ground. Both files are PNGs wrapped in SVG;
copies sit in the session scratchpad. The builder may redraw them as true
vector paths (they are simple geometric shapes) for crisp rendering.

## Order of work

0. Branch `maximo-rebrand` off the current worktree head. Nothing is pushed to
   `main` until Andre says publish.
1. **Foundation**: fonts in `layout.tsx`; token values; base pieces — block
   rule, table, phase pill, note, filter chip, button, input, eyebrow, KPI
   tile with highlighter, top nav and phone tab bar; remove card
   shadows/radii app-wide. Literal hexes, radii and font sizes outside
   `:root` are moved onto tokens.
2. **Screens, one at a time, each approved by Andre in the local browser**
   (desktop for admin, phone width for rep): Reps → Sales (map) → Tasks →
   Dealers → Accounts (+ account page) → rep phone screens (Home, Routine,
   Say it, My work, Visits/PK, Quotes, Record) → Sell-through, Settings,
   Login, Weekly, Review.
3. Dark ramp. Theme colour, manifest, icon.
4. Full check, then publish in one push.

## Verification

- Per screen: screenshots at 1440px and at phone width via the local dev
  server (seed admin and seed rep), real clicks on popovers/sheets
  (the a11y tree hides clipping), before Andre looks.
- Contrast: every text pair ≥ 4.5:1, measured, as today.
- `tsc`, lint, full test suite (incl. `MCP_IT=1`) green before publish. No
  test should change except snapshot/class-name ones.
- A removal of any control is flagged to Andre before it happens.

## Left to the builder

Exact spacing, the per-screen grid, which existing class becomes which base
piece, how literal values are folded into tokens, the order within step 1.

## Open questions for Andre

None blocking. A full-page screenshot of the reference report
(maximoreports.netlify.app/northeast, behind a Google login) would help
beyond the PDF.
