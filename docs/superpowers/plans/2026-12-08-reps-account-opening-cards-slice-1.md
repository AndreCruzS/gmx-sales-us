# Reps — account-opening cards, slice 1 (by hand and by rule) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/reps` shows, per rep, one column per dealer being opened after a PK, with three checklist cards, progress, linked tasks and a next-step block; items are ticked by a person or by two contact rules; "Quotes on the platform" stays.

**Architecture:** Four module tables (`opening_step_definitions`, `account_openings`, `account_opening_items`, `account_opening_events`) with closed write policies; every write and the board read go through `opening_*` SECURITY DEFINER functions, the Display Walls pattern. Openings start from a trigger on `activities`, rules run from triggers on `contacts`, and a pair of triggers keeps an item and its linked `next_actions` row done or open together. The page is a thin client over one board function plus pure view-model functions tested with vitest.

**Tech Stack:** Postgres + pgTAP (`npm run db:test`), Next.js app router, supabase-js, vitest (`npm test`), eslint (`npm run lint`).

**Spec:** `docs/superpowers/specs/2026-12-08-reps-account-opening-cards-design.md`. This plan is its slice 1. Slice 2 (the e-mail reader) gets its own plan; nothing here reads e-mail or calls a model. Mockup for the look: https://claude.ai/artifact/9EdTUZqJmCTpdyzDNYgJHx (the spec wins where they differ: no locked cards, "Everyone" and "No rep yet" exist).

## Global Constraints

- Worktree `.superpowers/wt-reps-sop`, branch `reps-sop-cards`. Commits are local; no push and no PR until Andre asks. Production is never touched by this plan.
- Never `supabase db push`, never `supabase db reset`. Apply locally with `npx supabase migration up --local`. After the last migration, `npm run db:types`.
- Every public table: `org_id`, `created_at`, `updated_at`, the `set_updated_at` trigger, RLS enabled (tests 01 and 02 enforce this; extend their lists as the Display Walls migrations did).
- Every `opening_*` function: `security definer`, `set search_path = ''`, `revoke all … from public`, `grant execute … to authenticated`. Refuse with `42501` (not allowed) or `23514` (rule broken). No client INSERT/UPDATE/DELETE policy on the four tables.
- A view created or replaced restates `with (security_invoker = true)`.
- PostgREST caps a query at 1,000 rows: page with `fetchAllPages` (`src/lib/supabase/page.ts`) where a table read can exceed it.
- "Only reps own openings": an owner is a membership with `role = 'rep'` and `status = 'active'`, or null.
- An item is identified by its `step_key`, never by position or label.
- No e-mail text is stored in these tables. No approval queue, no third state: an item is open or done.
- UI copy in English. Never the word "onboarding". Words in `--font-text`, figures and eyebrows in `--font-fig`; rules not boxes where the app does so; radii 3px / 999px; `--signal` (yellow) never as text; selectors are words with the yellow stroke; every dropdown is `ChipSelect`, never a native `<select>`.
- Checkboxes are real `<input type="checkbox">` inside a `<label>` row at least 44px tall.
- Phone first: build and verify the rep view at 390px before the desk board.
- `QuoteScoreboard` (`src/components/quote-scoreboard.tsx`) and the data it is given are not changed.

## Review Focus

1. Two PKs recorded at the same dealer at the same moment (voice and the agent): one opening exists, and neither `activities` insert fails.
2. A PK recorded in an org with no step definitions, or at an account that is not a `DEALER`: the insert succeeds and no opening is made.
3. A rep unticks the automatic "Decision maker identified", then edits that same contact's job title: the item stays open. A second contact flagged as decision maker ticks it.
4. A linked task is finished on `/tasks` by an admin: the item is ticked with the admin's name as a person's tick. The task is set to Eliminate instead: the item stays open and no longer shows a task.
5. A double tap, or a tick from a stale page, on an item already in that state: `opening_item_set` returns the item and writes no second event and no second task change.
6. A contact is moved to another account (`account_id` changes): rules run for both accounts; an automatic tick whose only evidence left goes away.
7. The page is offline (`useOffline().status`): checkboxes are disabled with one line saying so; nothing is queued.

---

### Task 1: Tables, template seed and read policies

**Files:**
- Create: `supabase/migrations/20261208100000_account_openings.sql`
- Test: `supabase/tests/56_openings_schema.test.sql`
- Modify: `supabase/tests/01_schema.test.sql`, `supabase/tests/02_leakage.test.sql` (add the four tables to their lists)

**Interfaces — Produces:**
- `opening_step_definitions(id uuid pk, org_id, key text, card text check in ('DEALER','DISTRIBUTOR','MARKETING'), position int, label text non-blank, rule text check in ('CONTACT_DECISION_MAKER','CONTACT_LEGEND','EMAIL','PERSON'), due_hours int null check > 0, reader_hint text null, active boolean default true, unique (org_id, key))`.
- `account_openings(id uuid pk, org_id, account_id → accounts, pk_activity_id → activities null, started_at timestamptz not null, owner_id → memberships null, opened_at timestamptz null, created_by → memberships null, unique (org_id, account_id))`.
- `account_opening_items(id uuid pk, org_id, opening_id → account_openings on delete cascade, step_key text, done_at timestamptz null, origin text null check in ('AUTO','PERSON'), done_by → memberships null, evidence_kind text null check in ('EMAIL','CONTACT','TASK'), evidence_ref uuid null, evidence_label text null, due_at timestamptz null, unique (opening_id, step_key), check ((done_at is null) = (origin is null)), check (origin is distinct from 'AUTO' or done_by is null))`.
- `account_opening_events(id uuid pk, org_id, item_id → account_opening_items on delete cascade, action text check in ('MARK','UNMARK','SEEN'), origin text null, by → memberships null, evidence_kind text null, evidence_ref uuid null, confidence numeric(3,2) null, reason text null, at timestamptz default now())`.
- `next_actions.opening_item_id uuid null references account_opening_items on delete set null`, unique index where not null.
- `private.opening_can_manage() returns boolean`: the caller's active membership has role `admin` or `manager`.
- `private.opening_is_rep(p_membership uuid) returns boolean`.
- Seed for every existing org, in this order (position 1–8), keys/cards/labels/rules exactly as the spec's "The checklist, version 1" table; `due_hours = 24` on `mail_decision_maker` and `mail_legend`, null elsewhere. Slice 1 seeds the four mail items with rule `EMAIL` (nothing reads it yet, so a person ticks them).
- SELECT policies: `account_openings` — same org and (`owner_id in (select private.visible_membership_ids())` or (`owner_id is null` and `private.opening_can_manage()`)); items and events — through their opening; definitions — same org.

- [ ] **Step 1: Write the failing test** `56_openings_schema.test.sql` (header and `tests.authenticate_as` usage as in `55_walls_access_links.test.sql`; people are in the header of `supabase/seed.sql`). Assertions:
  - the four tables exist, have RLS on, and have no INSERT/UPDATE/DELETE policy for `authenticated`;
  - `gmx-us` has exactly 8 active definitions; keys in position order are `decision_maker, legend, mail_decision_maker, mail_legend, mail_distributor, mail_distributor_next, portal_registered, marketing_presented`;
  - `due_hours` is 24 for exactly `mail_decision_maker` and `mail_legend`;
  - an item with `done_at` set and `origin` null is refused (`23514`); an `AUTO` item with `done_by` set is refused;
  - a second opening for the same account is refused (`23505`);
  - a rep, signed in, cannot `insert into account_openings` (`42501`);
  - with one opening owned by TJ and one with no owner inserted as the table owner: TJ selects 1 row, Deon 0, Bianca 2, João 2, Riley (other org) 0.
- [ ] **Step 2:** `npx supabase migration up --local && npm run db:test` → test 56 fails (relation does not exist).
- [ ] **Step 3:** Write the migration.
- [ ] **Step 4:** `npx supabase migration up --local && npm run db:test` → all green, 01 and 02 included.
- [ ] **Step 5:** Commit `feat(openings): tables, the checklist template and who may read`.

### Task 2: Starting an opening and who owns it

**Files:**
- Create: `supabase/migrations/20261208110000_opening_start.sql`
- Test: `supabase/tests/57_openings_start.test.sql`

**Interfaces — Consumes:** Task 1 tables and helpers.
**Produces:**
- `private.opening_owner_for(p_account_id uuid, p_activity_id uuid) returns uuid` — the account's `owner_id` if a rep; else the activity's `owner_id` if a rep; else null.
- `private.opening_create(p_org uuid, p_account_id uuid, p_activity_id uuid, p_started_at timestamptz, p_owner_id uuid, p_created_by uuid) returns uuid` — inserts the opening and one item per active definition (`due_at = p_started_at + due_hours`), `on conflict (org_id, account_id) do nothing`, returns the existing id on conflict; returns null and does nothing when the org has no active definitions. Tasks 3 and 4 add calls at its end (rules, then tasks), so write it to be replaced.
- Trigger `opening_on_pk` on `activities`, after insert or update of `activity_type, primary_account_id`: when `activity_type = 'PK_TRAINING'` and the primary account's `account_type = 'DEALER'`, call `opening_create(…, new.id, new.occurred_at, opening_owner_for(…), null)`. It must never raise.
- `public.opening_start(p_account_id uuid, p_owner_id uuid default null) returns uuid` — account must be a `DEALER` (`23514`) without an opening (`23514`, message "This dealer already has its cards"). A rep: needs `private.can_see_account` (`42501`), becomes owner, `p_owner_id` must be null or themselves. Admin/manager: `p_owner_id` null or a rep of the org (`23514`). `started_at = now()`, `pk_activity_id` null.
- `public.opening_assign(p_opening_id uuid, p_owner_id uuid) returns void` — admin/manager only (`42501`); `p_owner_id` must be a rep of the org (`23514`). Task 4 extends it to move tasks.
- Backfill at the end of the migration: for each `DEALER` with a `PK_TRAINING` whose `occurred_at >= now() - interval '90 days'` and no opening, `opening_create` from its **earliest** such PK.

- [ ] **Step 1: Write the failing test.** Assertions:
  - inserting a `PK_TRAINING` owned by TJ at a dealer owned by Bianca makes one opening, owner TJ, `started_at` = the PK's `occurred_at`, 8 items, `due_at` = `started_at + 24h` on the two mail items and null on the other six;
  - the same at a dealer owned by Deon (rep), PK logged by TJ: owner is Deon;
  - PK logged by Bianca at a dealer owned by Bianca: `owner_id is null`;
  - a second PK at the same dealer: still one opening, `started_at` unchanged, the insert succeeds *(Review Focus 1)*;
  - a `PK_TRAINING` at a `DISTRIBUTOR` account, and one in `acme-test` after deleting that org's definitions: insert succeeds, no opening *(Review Focus 2)*;
  - a `DEALER_VISIT` makes nothing;
  - `opening_start` as TJ on a dealer he can see: owner TJ; on one he cannot see: `42501`; on a dealer with an opening: `23514`; on a distributor: `23514`;
  - `opening_start(dealer, deon)` as Bianca: owner Deon; with Eric (support) as owner: `23514`;
  - `opening_assign` as TJ: `42501`; as João to Deon: owner is Deon; to Bianca: `23514`;
  - backfill: re-running the backfill statement creates nothing new (wrap it in a function `private.opening_backfill(p_days int)` so the test can call it).
- [ ] **Step 2:** run → fails. **Step 3:** write the migration. **Step 4:** run → green.
- [ ] **Step 5:** Commit `feat(openings): a PK at a dealer starts its cards; only reps own them`.

### Task 3: Ticking, unticking and the two contact rules

**Files:**
- Create: `supabase/migrations/20261208120000_opening_ticks.sql`
- Test: `supabase/tests/58_openings_ticks.test.sql`

**Interfaces — Produces:**
- `private.opening_item_mark(p_item_id uuid, p_origin text, p_by uuid, p_kind text, p_ref uuid, p_label text) returns boolean` — no-op (false) if already done; sets the columns, logs `MARK`, stamps the opening's `opened_at` when all its items are done.
- `private.opening_item_unmark(p_item_id uuid, p_by uuid) returns boolean` — no-op if open; logs `UNMARK` carrying the evidence being rejected, clears the item, clears `opened_at`.
- `private.opening_evidence_rejected(p_item_id uuid, p_ref uuid) returns boolean` — an `UNMARK` event exists for that pair.
- `private.opening_apply_rules(p_account_id uuid) returns void` — for the account's opening, for `decision_maker` (contact with `influence_level = 'DECISION_MAKER'`) and `legend` (`is_champion`): if the item is open, mark `AUTO` from the first matching contact (oldest `created_at`) whose pair is not rejected, label `contact <name>, <job_title>` (name alone when no title); if the item is `AUTO` with `evidence_kind = 'CONTACT'` and its contact no longer matches, unmark it without logging a rejection (a system `UNMARK` with `by` null must not count as rejected: record it with `reason = 'rule'` and exclude that reason in `opening_evidence_rejected`), then try the next matching contact. A `PERSON` tick is never touched.
- Trigger on `contacts` after insert, delete, or update of `influence_level, is_champion, account_id, name, job_title`: `opening_apply_rules` for the new and the old `account_id`. A name or title change on the evidence contact refreshes `evidence_label` only.
- `opening_create` (replace): calls `opening_apply_rules` at its end.
- `public.opening_item_set(p_item_id uuid, p_done boolean) returns jsonb` — caller must own the opening or `opening_can_manage()` and see it (`42501`). Done → `opening_item_mark(…, 'PERSON', caller, null, null, null)`; open → `opening_item_unmark`. Returns `{id, step_key, done_at, origin, done_by, evidence_kind, evidence_label}`. Idempotent.

- [ ] **Step 1: Write the failing test.** Assertions:
  - an opening created at a dealer that already has a decision-maker contact and a legend: both items done, `origin = 'AUTO'`, `done_by` null, `evidence_kind = 'CONTACT'`, labels `contact Amby Espinal, Branch Manager` style; two `MARK` events;
  - flagging a contact as decision maker after creation ticks the item;
  - TJ unticks it: open, one `UNMARK` event with that contact as `evidence_ref`; updating that contact's `job_title` leaves it open; flagging a second contact ticks it from the second *(Review Focus 3)*;
  - un-flagging the evidence contact of an `AUTO` tick: item open; re-flagging the same contact ticks it again (a rule removal is not a rejection);
  - moving the evidence contact to another account: item open on the old dealer, ticked on the new one if it has an opening *(Review Focus 6)*;
  - TJ ticks `portal_registered`: `origin = 'PERSON'`, `done_by` = TJ; un-flagging contacts never touches it;
  - ticking an already-ticked item returns the item and adds no event *(Review Focus 5)*;
  - all 8 ticked → `opened_at` set; unticking one → `opened_at` null;
  - Deon calling `opening_item_set` on TJ's item: `42501`; João (manager) and Bianca: allowed; Riley: `42501`.
- [ ] **Step 2–4:** fail, implement, green.
- [ ] **Step 5:** Commit `feat(openings): a person ticks, the contacts tick, an untick is kept`.

### Task 4: Items and tasks, done together

**Files:**
- Create: `supabase/migrations/20261208130000_opening_tasks.sql`
- Test: `supabase/tests/59_openings_tasks.test.sql`

Read `supabase/migrations/20261103130000_pk_single_status.sql` first: `private.sync_next_action_progress` is the BEFORE trigger that ties `progress`, `completed_at` and `ELIMINATE`. The triggers here are AFTER triggers and read its result.

**Interfaces — Produces:**
- `private.opening_tasks_ensure(p_opening_id uuid) returns void` — when the opening has an owner: for each open item with `due_at` and no linked task, insert a `next_actions` row: `owner_id` = the owner, `account_id` = the dealer, `activity_id` = `pk_activity_id`, `action` = the definition's label, `due_date`/`due_time` = `due_at` in the row's time zone, `opening_item_id` = the item, `created_via = 'opening'`, `important = true`, `source = 'MANUAL'`. For `time_zone`, `kind` and `item_type` follow what `src/app/api/voice/command/route.ts` writes for a follow-up booked by the server; if it derives the zone from the member, do the same in SQL, else `America/New_York`.
- `opening_create` and `opening_assign` (replace): call `opening_tasks_ensure`; `opening_assign` first sets `owner_id` of the opening's open linked tasks to the new owner.
- `opening_item_mark` / `opening_item_unmark` (replace): after changing the item, set the linked task `progress = 'DONE'` / `'NOT_STARTED'` when it is not already so.
- Trigger `opening_task_sync` on `next_actions`, after update, when `opening_item_id is not null`: `progress` became `DONE` → `opening_item_mark(item, 'PERSON', coalesce(private.active_membership_id(), new.owner_id), 'TASK', new.id, 'task done')` (no-op if done); `progress` left `DONE` → `opening_item_unmark` (no-op if open); `priority` became `ELIMINATE` with `progress <> 'DONE'` → set `opening_item_id = null`, item untouched.
- `public.opening_item_due(p_item_id uuid, p_due_date date, p_due_time time default null) returns uuid` — same access as `opening_item_set`; item must be open and its opening owned (`23514`); sets `due_at`, creates the linked task or moves its date; returns the task id.

- [ ] **Step 1: Write the failing test.** Assertions:
  - a PK by TJ: exactly 2 tasks linked to the two mail items, owner TJ, account the dealer, `activity_id` the PK, due 24h after the PK, `important`; the other six items have none;
  - an opening with no owner has 0 tasks; `opening_assign` to Deon creates the 2, due at the original `started_at + 24h`; assigning on to TJ moves both, creates none;
  - TJ ticks `mail_legend` on the card: its task has `progress = 'DONE'` and `completed_at` set; unticks: `NOT_STARTED`, `completed_at` null;
  - Bianca sets the `mail_decision_maker` task to `DONE` from the table: the item is done, `origin = 'PERSON'`, `done_by` = Bianca, `evidence_kind = 'TASK'`; she reopens it: item open *(Review Focus 4)*;
  - TJ sets the task `priority = 'ELIMINATE'`: item open, `opening_item_id` null on the task; ticking the item afterwards touches no task *(Review Focus 4)*;
  - deleting a linked task leaves the item as it was;
  - `opening_item_due` on `portal_registered` creates one linked task on that date; called again moves the date, creates none; on a done item: `23514`;
  - after any sequence above, no row has (item done, linked task `progress <> 'DONE'`) or the reverse: one closing query asserts 0.
- [ ] **Step 2–4:** fail, implement, green.
- [ ] **Step 5:** Commit `feat(openings): an item with a deadline is a task, and they move together`.

### Task 5: The reads

**Files:**
- Create: `supabase/migrations/20261208140000_opening_reads.sql`
- Test: `supabase/tests/60_openings_reads.test.sql`
- Modify: `src/lib/database.types.ts` (generated: `npm run db:types`)

**Interfaces — Produces:**
- `public.opening_board(p_owner_id uuid default null, p_unassigned boolean default false) returns jsonb` — an array, one object per opening:

```
{ opening_id, account_id, account_name, city, state, owner_id, pk_activity_id,
  started_at, opened_at,
  next_step: { id, action, due_date, due_time } | null,
  items: [ { id, step_key, card, position, label, rule, done_at, origin,
             done_by_name, evidence_kind, evidence_label, due_at,
             task: { id, due_date, due_time, time_zone } | null } ] }
```
  `account_name` as the app shows it (see `displayAccountName` in `src/lib/format.ts` for what it needs; return those fields if it needs more than `name`). `items` ordered by `position`. `task` only while the linked task is open. `next_step` = the open `next_actions` row for the account (`completed_at is null`, `due_date >= current_date`, `opening_item_id is null`) with the earliest due date. Access: a rep gets their own whatever is passed; a manager may pass a member in `private.visible_membership_ids()`; an admin any rep; `p_unassigned` needs `opening_can_manage()`; otherwise `42501`.
- `public.opening_summary() returns jsonb` — `{ reps: [ { membership_id, name, checks_done, checks_total, opening, opened, late } ], unassigned }`, reps the caller can see who own at least one opening; `late` = openings with an open item whose `due_at < now()`. A rep gets only their own row and `unassigned: 0`.
- `public.opening_for_account(p_account_id uuid) returns jsonb` — one board object or null; needs `private.can_see_account`.

- [ ] **Step 1: Write the failing test.** Assertions: the shape's keys; items in position order with `card` and `label` from the definition; `task` present for an open mail item and absent once ticked; `next_step` null when the only open tasks are the opening's own, set when a dated visit exists, null again when that visit is due yesterday; TJ passing Deon's id gets his own dealers only; Bianca with `p_unassigned` gets the ownerless ones and TJ gets `42501`; `opening_summary` counts for a fixture of 2 dealers (one late, one opened); Riley sees nothing of `gmx-us`.
- [ ] **Step 2–4:** fail, implement, green. Then `npm run db:types` and `npx tsc --noEmit` → clean.
- [ ] **Step 5:** Commit `feat(openings): the board, the summary and one dealer's cards`.

### Task 6: The view model

**Files:**
- Create: `src/lib/openings/types.ts`, `src/lib/openings/view.ts`
- Test: `src/lib/openings/__tests__/view.test.ts`

**Interfaces — Consumes:** the JSON of Task 5.
**Produces** (all pure; `now` is passed in, never read):
- `types.ts`: `BoardDealer`, `BoardItem`, `BoardTask`, `NextStep`, `SummaryRep`, `OpeningSummary` mirroring the JSON; `CardKey = 'DEALER' | 'DISTRIBUTOR' | 'MARKETING'`.
- `cardsOf(dealer: BoardDealer, now: Date): CardView[]` — three cards in SOP order; `CardView = { key, title, done, total, pct, status, late, current, items }`. `title` is `1 · Dealer`, `2 · Distributor`, `3 · Marketing`. `current` is true for the first card not complete. `status`: `Done` when complete; for the current card, the due label of its earliest open dated item if any, else `Now`; `Later` otherwise. `late` when that due item is past.
- `dueLabel(dueAt: string, now: Date): { text: string; late: boolean }` — future: `Due in 6 hours` (under 48h, rounded up, `Due in 1 hour`), `Due in 3 days` after; past: `5 hours past the 24 hours` (under 48h), `2 days past the 24 hours` after.
- `originLabel(item: BoardItem): string` — `AUTO` → `Auto · <evidence_label>`; `PERSON` → `<first name of done_by_name> · <formatDay(done_at)>` (`formatDay` from `src/lib/format.ts`); open → `''`.
- `taskLabel(task: BoardTask, now: Date): { text: string; late: boolean }` — `Task · due today, 10 PM`, `Task · due Dec 11`, `Task · 2 days late`, `Task · 1 day late`.
- `dealerProgress(dealer): { done, total, pct, state: 'Opening' | 'Opened' }`.
- `sortDealers(dealers, now): BoardDealer[]` — late first, then `started_at` ascending, opened last.
- `totals(dealers, now): { done, total, pct, opening, opened, late }`.

- [ ] **Step 1: Write the failing tests**, one `describe` per function, with these cases: a dealer 2/4, 0/2, 0/2 → statuses `[due label, 'Later', 'Later']`, `current` on the first; 4/4, 1/2, 0/2 → `['Done', 'Now', 'Later']`; 8/8 → all `Done`, state `Opened`, `pct` 100; a ticked item in a later card while the first is incomplete still counts (5 of 8 → 63%); `dueLabel` at +6h, +1h, +3d, −5h, −2d with the exact strings above; `originLabel` for `Auto · Gmail, Dec 2, 3:10 PM` and `Anthony · Nov 10`; `taskLabel` for the four strings; `sortDealers` on [opened, on time, late] → [late, on time, opened].
- [ ] **Step 2:** `npm test -- src/lib/openings` → fails. **Step 3:** implement. **Step 4:** green.
- [ ] **Step 5:** Commit `feat(openings): the cards' words and numbers, as pure functions`.

### Task 7: The card components and the data calls

**Files:**
- Create: `src/lib/openings/data.ts`, `src/components/openings/opening-card.tsx`, `opening-column.tsx`, `next-step-block.tsx`, `opening-board.tsx`, `opening-phone.tsx`, `opening-summary.tsx`, `start-cards.tsx`, `give-to.tsx`
- Test: `src/components/openings/__tests__/opening-card.test.tsx` (only if the repo already renders components under vitest — check `src/components/**/__tests__`; if it does not, this task's test is Task 9's browser pass and the view model's tests)

**Interfaces — Consumes:** Task 5 functions, Task 6 view model.
**Produces:**
- `data.ts`: `fetchBoard(supabase, { ownerId?: string; unassigned?: boolean }): Promise<BoardDealer[]>`, `fetchSummary(supabase): Promise<OpeningSummary>`, `setItem(supabase, itemId, done): Promise<void>`, `setDue(supabase, itemId, dueDate, dueTime?)`, `startCards(supabase, accountId, ownerId?)`, `assignOpening(supabase, openingId, ownerId)`; each throws an `Error` with the database's message.
- `<OpeningCard card={CardView} disabled onToggle={(itemId, done) => void} onSetDate? />` — title with the yellow stroke when `current`, `2/4` in the figure face, a 4px bar, the status word (warning colour when `late`), then one labelled checkbox row per item; under a ticked item `originLabel`, under an open one `taskLabel` if it has a task (warning colour when late). A ticked label is muted and struck through.
- `<OpeningColumn dealer now disabled onToggle footer? />` — dealer name linking to `/accounts/<id>`, `PK Dec 4` (`Started Dec 4` when `pk_activity_id` is null), progress bar and `n of 8 checks`, the three cards, `<NextStepBlock>`.
- `<NextStepBlock dealer />` — three states from the spec: not opened yet → `Asked for when the three cards are done.`; opened with a next step → its action and date; opened without → `No next step` in the warning colour and a link `Add a next step` to the existing new-task form with the account preset (find how `/tasks` or the account page opens it and reuse that route or component; do not build a form).
- `<OpeningBoard dealers now … />` — desk: columns side by side, horizontal scroll when they overflow, min column width 300px.
- `<OpeningPhone dealers now … />` — the dealers as a row of words (yellow stroke on the chosen), then the chosen dealer's column stacked.
- `<OpeningSummary summary onPick={(membershipId) => void} />` — one row per rep: name, bar, percentage, `3 opening · 1 opened · 1 late`.
- `<StartCards … />` — a dealer search (reuse the account search the app already has for picking an account; for an admin, also `ChipSelect` of reps) calling `startCards`.
- `<GiveTo openingId reps onDone />` — `ChipSelect` of reps calling `assignOpening`.
- Ticking is optimistic: flip locally, call `setItem`, reload the board on success, revert and show the message on failure. `disabled` true when `useOffline().status` is offline, with the line `You are offline. Ticks need a connection.` *(Review Focus 7)*.

- [ ] **Step 1:** Build `data.ts` and the components against the view model. Styling from `globals.css` tokens only; compare with the mockup at 390px and 1360px.
- [ ] **Step 2:** `npx tsc --noEmit && npm run lint` → clean. `grep -n "<select" src/components/openings` → nothing. `grep -n "font-mono" src/components/openings` → nothing.
- [ ] **Step 3:** Commit `feat(openings): the cards, the column, the board and the phone view`.

### Task 8: `/reps` rebuilt

**Files:**
- Modify: `src/app/reps/page.tsx` (rewrite; today 1,282 lines)
- Delete: components and lib files left without an importer (candidates: `src/components/rep-work-board.tsx`, `src/components/rollout-timeline.tsx`, `src/lib/desk-pack.ts`; confirm each with `grep -rn "<file stem>" src` before deleting, keep any still imported elsewhere)

**Interfaces — Consumes:** Task 7 components; `QuoteScoreboard` with exactly the props and data it gets today.

- [ ] **Step 1:** Before editing, note from the current file: how `reps` are loaded (`dashboard_rep_scorecard`), how the picked rep is held (`pick`, "Everyone"), which queries feed `QuoteScoreboard` (`deals`, `stageEvents`, win detail) and how a rep signed in is pinned to themselves (line ~413). Keep those; remove every other query, state and section (work board, the three sell-through tiles, agenda calendar, promise list, quote list, rollout timeline).
- [ ] **Step 2:** Rebuild the page:
  - admin/manager: header; a row of words `Everyone`, each rep, `No rep yet (n)` (hidden when 0), default `Everyone`; under `Everyone` → `<OpeningSummary>`; under a rep → the totals line (`63% · 15 of 24 checks · 2 opening · 1 opened · 1 late`) and `<OpeningBoard>`; under `No rep yet` → the board with `<GiveTo>` as each column's footer; the legend line `Auto = read from contacts · untick it if it is wrong` (slice 2 changes it to mention e-mail); then `QuoteScoreboard` — whole team under `Everyone`, the rep otherwise, not rendered under `No rep yet`.
  - rep: heading `My dealers`; below 768px `<OpeningPhone>`, above it `<OpeningBoard>`; the legend line; `QuoteScoreboard` for themselves.
  - empty: `Cards appear here after a PK at a dealer.` and `<StartCards>`.
  - `Start the cards` is also reachable when the board is not empty (a quiet link above the board).
- [ ] **Step 3:** `npx tsc --noEmit && npm run lint && npm test` → clean. `grep -rn "RepWorkBoard\|RolloutTimeline\|AgendaCalendar\|PromiseList\|QuoteList" src/app/reps` → nothing.
- [ ] **Step 4:** Commit `feat(reps): the page is the opening cards and Quotes on the platform`.

### Task 9: The decision-maker control, and the agent's read

**Files:**
- Modify: wherever a contact is created or edited with the legend control — start from `grep -rln "is_champion" src` (`src/app/accounts/[id]/page.tsx`, `src/app/accounts/new/page.tsx`, `src/app/contacts/page.tsx`, `src/lib/domain/schemas.ts`, `src/lib/offline/types.ts`, `src/lib/offline/supabase-backend.ts`, `src/lib/offline/local-store.dexie.ts`)
- Modify: `src/lib/mcp/tools/accounts.ts`
- Test: extend `src/lib/domain/__tests__/contact-list.test.ts` and the offline store test where they assert a contact's fields

**Interfaces — Produces:**
- Contact forms and rows gain `Decision maker`, the same control and placement as the legend's, writing `influence_level = 'DECISION_MAKER'` when on and null when turned off from that value (other values of `influence_level` are left alone unless the control is turned on). A row shows a `Decision maker` tag beside the existing champion tag.
- Agent tools `add_contact` / `update_contact`: optional `is_decision_maker: boolean`, mapped the same way; `get_account`'s contact line shows `(decision maker)`.
- `get_account` output gains a section from `opening_for_account`: `Opening: 5 of 8 checks` and one line per open item with its label and task due date, or `Opened on <date>`; nothing when the dealer has no opening.

- [ ] **Step 1:** Write the failing unit tests for the schema mapping (on → `DECISION_MAKER`; off from `DECISION_MAKER` → null; off from `HIGH` → `HIGH`).
- [ ] **Step 2:** Implement; `npm test && npx tsc --noEmit && npm run lint` → clean.
- [ ] **Step 3:** Commit `feat(contacts): mark the decision maker where the legend is marked; the agent reads a dealer's cards`.

### Task 10: The whole thing, seen working

- [ ] **Step 1:** `npm run db:test && npm test && npm run lint && npx tsc --noEmit && npm run build` → all pass. Record the counts.
- [ ] **Step 2:** Run the app against the local database. As TJ at 390px: record a PK at a dealer; the dealer appears under `My dealers` with 8 items and two tasks due in 24 hours; flag a contact as decision maker on the account page and see the item ticked `Auto · contact …`; untick it; tick `Registered in the dealer portal`; finish the legend task on `/tasks` and see the item ticked; tick the rest and see `Opened` and `No next step`; add a next step and see it shown.
- [ ] **Step 3:** As Bianca at 1360px: `Everyone` shows the summary and the team scoreboard; TJ's word shows his board; `No rep yet` shows a dealer whose PK she logged, and `Give to…` moves it to Deon with its two tasks.
- [ ] **Step 4:** Verify popovers and the board with a real click and a screenshot, not the accessibility snapshot (it lists clipped elements as visible). Compare both widths with the mockup; fix what differs for no reason.
- [ ] **Step 5:** Commit any fixes. Report to Andre with the screenshots and ask before pushing or opening the PR (PR first, never straight to main; the pgTAP job on GitHub is the only clean-database run).
