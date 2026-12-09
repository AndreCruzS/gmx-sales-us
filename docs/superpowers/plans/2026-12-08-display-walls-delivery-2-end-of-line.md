# Display Walls, Delivery 2 — End of the line: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Steps 6 to 9 hold what Gabriela works from today on WhatsApp and spreadsheets: the print order, production notes, the freight cost and a tracking link, the shipment e-mail as she writes it, and a project that can be finished before it is installed.

**Architecture:** One migration on top of Delivery 1's. Step-wide facts live on `walls` (as the take-off's status does), the delivery's on `wall_deliveries`, the installation's on `wall_installations`. A finished project stays writable for Installation alone through one new helper, `private.wall_open_for_key(wall, key)`, used by the few functions Installation needs. The shipment e-mail gains a second button, inline photos and an attachment through the mailer and the layout, not through a second mailer.

**Tech Stack:** Postgres (security-definer RPCs, pgTAP), Next.js 16, vitest, nodemailer.

**Spec:** `docs/superpowers/specs/2026-12-08-display-walls-flow-after-meeting-design.md` (section "Delivery 2 — End of the line").

## Global Constraints

- Everything in Delivery 1's plan still holds (copy in English, `ChipSelect` only, two typefaces, no address in a browser, a closed table has RLS and no revoke, never `db reset` or `db push`, the clean scratch stack is the judge, no real e-mail without Andre's yes).
- Branch `walls-flow-end-of-line`, cut from `walls-flow-people` (PR #17, not merged yet). Migration `20261209100000_wall_end_of_line.sql`.
- The only rule that blocks completing a step is step 6's: the print order's number and its expected delivery.
- The shipment e-mail's attachments stay under 15 MB in all; what is left out is named.
- Freight cost is shown on the page and is not in the e-mail.

## Review Focus

1. A finished project with Installation open: can anything but Installation be written (a delivery field, a sign piece, an additional document, the general fields)? (Task 1: the "finished" block of file 65.)
2. Step 6 completed with the print order half said. (Task 1.)
3. A size typed in a way people do type: `20x30`, `20 X 30`, `20" x 30"`, `9ft x 2ft`, `20 by 30`, `20`, `x 30`, `20 x`. (Task 2: `parseSize`.)
4. A tracking link that is not a web address, or is a `javascript:` one. (Task 1 and Task 2.)
5. The e-mail when the photos and the BOL pass 15 MB, and when the drawer is empty. (Task 2: `pickAttachments`.)

---

### Task 1: The database

**Files:** Create `supabase/migrations/20261209100000_wall_end_of_line.sql`, `supabase/tests/65_walls_end_of_line.test.sql`. Modify `supabase/tests/39_walls_workflow.test.sql` and others only where the new finishing rule contradicts them.

**Produces:**
- `walls`: `print_order_no text`, `print_expected_on date`, `production_notes text`. `wall_deliveries`: `freight_cost numeric(10,2)` (≥ 0), `tracking_url text` (http or https). `wall_installations`: `notes text`. `wall_files.kind` gains `print_order` (step `signage`).
- `public.wall_print_order_set(p_wall_id uuid, p_patch jsonb) returns void` — keys `print_order_no`, `print_expected_on`; right: the signage step's; history line `print_order_set` with `{fields}`.
- `public.wall_production_note(p_wall_id uuid, p_note text) returns void` — right: the production step's; history line `production_note_set`.
- `public.wall_step_action`: completing the `signage` step without both print-order fields is refused, `23514`, naming what is missing. Completing Installation is allowed on a finished project.
- `public.wall_delivery_set` takes `freight_cost` (an amount, `23514` otherwise) and `tracking_url` (`23514` unless it starts with `http://` or `https://`, 500 characters at most). `public.wall_installation_set` takes `notes`.
- `private.wall_open_for_key(p_wall uuid, p_key text) returns public.walls` — as `wall_open_for_write`, but a finished project is open for the key `installation`. Used by `wall_installation_set`, `wall_file_add`, `wall_file_remove`; `wall_step_people_set` lets Installation's people change on a finished project.
- `public.wall_finish`: every step closed **except Installation**, which may be waiting or in progress.
- `public.wall_detail`: the wall carries `print_order_no`, `print_expected_on`, `production_notes`; the delivery carries the two new fields (it is the whole row already); the installation carries `notes`.

- [ ] Write file 65 (own project per block): the print order's right, tidying and history; the completion rule (none, one, both); production note; delivery amount and link accepted and refused; installation notes; finishing with Installation waiting, in progress, and refused with another step open; on the finished project Installation's fields, a completed photo, its people and its completion are taken, and a delivery field, a sign piece, an additional document, a general field and a step-6 file are refused; reopening a step un-finishes it as before.
- [ ] Run: FAIL (`wall_print_order_set` does not exist). Write the migration, apply locally, run: PASS. Run files 39 to 64: PASS. Commit.

### Task 2: What the screens and the e-mail work out

**Files:** Modify `src/lib/walls/measure.ts`, `signage.ts`, `logic.ts`, `steps.ts`, `delivery.ts`, `alerts.ts`, `files.ts`, `types.ts`, `data.ts`, `events.ts`, `src/lib/mail/template.ts`, `src/lib/mail/smtp.ts`, `src/lib/database.types.ts`, `src/app/api/walls/shipping-alert/route.ts`; tests beside each.

**Produces:**
- `parseSize(text): { width_in: number; height_in: number } | null | "empty"` and `sizeLabel(w, h): string` ("20 in × 30 in").
- `printOrderMissing(wall): string | null` — the sentence the button shows ("Say the print order's number and its expected delivery first").
- `installationOpen(steps | row.steps, defs): boolean`; `canFinish` = admin, open, every step but Installation closed; `stepActions` and `canWriteStep` let Installation be worked on a finished project.
- `DELIVERY_FIELDS` gains `freight_cost` (kind `money`) and `tracking_url` (kind `link`); `storeAsDelivery(wall): Record<string, string | null>` — the point of contact as ship-to fields; `deliveryBlank(delivery): boolean`.
- `MailTemplateInput.cta2?: { label, href }` and `images?: { cid, alt }[]`; `MailMessage.attachments?: { filename, content: Buffer, contentType?, cid? }[]`.
- `pickAttachments(files: { name, bytes, image }[], cap = 15 MB): { keep: number[]; left: string[] }` — largest left out first.
- `shippingAlertMail` shows the tracking button when there is a link, the photos, and names what was left out.

- [ ] Tests first for each, then the code; `npx vitest run`, `npx tsc --noEmit` (screens may not compile yet). Commit.

### Task 3: The screens

**Files:** Modify `src/components/walls/wall-signage.tsx`, `wall-production.tsx`, `wall-delivery.tsx`, `wall-installation.tsx`, `wall-project.tsx`, `wall-list.tsx`, `wall-step-panel.tsx`, `src/app/globals.css`; Create `src/components/walls/wall-print-order.tsx`.

- Step 6: the Print order block first (Order number, Expected delivery, its drawer comes with the step's drawers); "Mark complete" disabled with the sentence while it is incomplete; Size as one field with its read-back; "Print the pieces".
- Step 7: Notes first. Step 8: Freight cost, Tracking link (a link once saved), "Use the store's address" while nothing is written of where it ships. Step 9: Notes.
- The project: "Finish project" once every step but Installation is closed; "Finished · installation open" in the head and in the list.
- [ ] Build, `tsc`, lint; in the browser at 1280 and 390; commit.

### Task 4: The whole

- [ ] Clean scratch stack: every pgTAP file passes. `vitest`, `tsc`, `eslint .`, `next build`. Push, pull request, checks.
