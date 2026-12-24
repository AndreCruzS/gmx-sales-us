# Display Walls Print Orders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Step 6 lists the project's print orders, with their pieces, where each stands, and a price only its team sees.

**Architecture:** Two tables written only by functions; `wall_detail` hands them to the page and withholds the price. The words and the state live in one pure file, `src/lib/walls/orders.ts`.

**Tech Stack:** Supabase (Postgres, pgTAP), Next.js 16, vitest.

**Spec:** docs/superpowers/specs/2026-12-24-display-walls-print-orders-design.md

## Global Constraints

- UI copy in English; words in the text face, figures in `--font-fig`; no native `<select>`.
- Never `supabase db push`, never `db reset`. Production by hand, only with Andre's word, after he has seen it.
- Price never in `wall_events.params`, never in `wall_detail` for somebody who may not write step 6.

## Review Focus

- A project deleted with sent orders: the delete goes through.
- A checklist opened again after orders were sent: an ordered piece cannot change or go; new pieces go to a new order.
- A draft order follows its piece's quantity until it is sent; then it is frozen.
- The same piece in a second order (it came broken): sending puts it back in production, arriving marks it arrived.
- A finished project takes no edit of its orders.

### Task 1: the database
Files: `supabase/migrations/20261231100000_wall_orders.sql`, `supabase/tests/87_walls_print_orders.test.sql`; tests 39 and 65 say orders instead of the two fields.
Produces: `wall_orders_make(p_wall_id) → int`, `wall_order_save(p_wall_id, p_order_id, p_patch) → uuid`, `wall_order_arrived(p_order_id, p_on) → void`, `wall_order_remove(p_order_id) → void`; `wall_detail.orders`, `wall_detail.sees_price`.
- [ ] tests first, fail, migration, pass, commit

### Task 2: the words
Files: `src/lib/walls/orders.ts` + tests; `types.ts`, `data.ts`, `steps.ts`, `events.ts`, `step-mail.ts` and its route.
Produces: `orderCode`, `orderState`, `orderPieces`, `ordersMissing(code, orders)`, `ordersHanded(code, orders)`, `itemsOfOrder`.
- [ ] tests first, fail, code, pass, commit

### Task 3: the screen
Files: `src/components/walls/wall-orders.tsx` (replaces `wall-print-order.tsx`), `wall-plaque-order.tsx`, `wall-piece-sheet.tsx`, `wall-project.tsx`, `wall-step-panel.tsx`, `globals.css`.
- [ ] build, run locally as Gabriela and as an outsider, look at desk and phone, commit

### Task 4: the two projects that have orders
File: `supabase/oneoff/2026-12-24-orders-from-marketing-sheet.sql`, rehearsed in production with nothing kept. PR, pictures to Andre, his word, then publish.
