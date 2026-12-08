# Display Walls, Delivery 1 — People: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A project has an owner and a point of contact, a step is with several people who may work it, giving a step is confirmed and e-mailed once, and the list can be ordered and narrowed to "with me".

**Architecture:** One new table (`wall_step_people`) replaces `wall_steps.assignee_id`. The rights rule "admin, or on the step's team, or with the step" lives in two private helpers; the sixteen write functions that call `private.wall_can_write_key(org, key)` learn the project through a transaction-local setting written by `private.wall_for_write`, so they are not rewritten. E-mails are sent by one server route that reads as the caller and uses the server key only for addresses and for the record of who was told, as the shipping alert does.

**Tech Stack:** Postgres (security-definer RPCs, pgTAP), Next.js 16 App Router, vitest, the module's mailer and template.

**Spec:** `docs/superpowers/specs/2026-12-08-display-walls-flow-after-meeting-design.md` (section "Delivery 1 — People").

## Global Constraints

- UI copy in English. Words in the text face, figures in `--font-fig`. Every dropdown is `ChipSelect`, never a native `<select>`.
- Rep and invitee views are phone first: New project and step 1 must work at 390 px.
- No e-mail address reaches a browser. Addresses are read in the route with the server key.
- A table closed to clients is RLS on with no policy and **no revoke** (test `02_leakage` reads every table).
- Migration timestamps: `20261208210000` and `20261208220000`. Never `supabase db reset`, never `db push`. Migrations are applied to the local database by hand, in a transaction that also writes `supabase_migrations.schema_migrations`.
- The judge is the clean scratch stack (`ci-clean`), not the shared local database.
- Still admin only: skip, reopen, start out of turn, finish, archive, delete, priority.
- `walls.sales_rep_id` stays in the table, filled as today, shown and read nowhere.
- No real e-mail is sent in this plan without Andre's yes for that send.

## Review Focus

1. A person with step 3 of project A calls a write on step 3 of project B: refused. (Task 1: `pg: with one project is not with another`.)
2. A person taken off a step loses the right at once, and put back is not e-mailed again. (Task 1 and Task 4.)
3. Two steps open, one completed: nothing starts unless the next unclosed step is waiting. (Task 1: the four `advance` cases.)
4. The mail route called twice for the same confirmation sends once. (Task 4: `owedGiven` after `told`.)
5. A project started by a Display-Walls-only person on step 1's team, on an account she could not see in Maximo Channel. (Task 2.)

---

### Task 1: People on a step, and the right that comes with it (database)

**Files:**
- Create: `supabase/migrations/20261208210000_wall_step_people.sql`
- Create: `supabase/tests/63_walls_step_people.test.sql`
- Modify: `supabase/tests/39_walls_workflow.test.sql`, `48_walls_start_takes.test.sql`, `40_walls_read.test.sql`, `46_walls_admins_read.test.sql`, `50_walls_takeoff.test.sql` (they use `wall_step_assign` and `assignee_id`), `supabase/seed.sql` (3 uses)

**Interfaces — Produces:**
- `public.wall_step_people (id, org_id, wall_id → walls on delete cascade, step_no int, membership_id → memberships, added_by, added_at, removed_at, told_at, created_at, updated_at, unique (wall_id, step_no, membership_id))`. A row stays when the person is taken off (`removed_at`), so `told_at` is remembered. RLS on, select for the organisation's module members, no client write.
- `private.wall_with_step(p_wall uuid, p_step_no int) returns boolean` — the caller has a row with `removed_at is null`.
- `private.wall_step_mine(p_wall uuid, p_step_no int) returns boolean` — admin, or on the step's team, or with the step.
- `private.wall_for_write(p_wall)` also does `set_config('walls.wall', id, true)`; `private.wall_can_write_key(p_org, p_key)` adds "or with the step of that key on the project in `walls.wall`".
- `public.wall_step_people_set(p_wall_id uuid, p_step_no int, p_people uuid[]) returns void` — right: `wall_step_mine`; the project open; every person an active module member of the organisation (`23514` otherwise); adds, takes off, one history line `step_people_set` with `{added, removed}` only when something changed. `public.wall_step_assign` is dropped.
- `private.wall_advance(p_wall uuid, p_after int default 0)` — the first step after `p_after` that is not closed starts if it is waiting; nothing if it is in progress. All callers pass the step just closed; `wall_create` passes 0.
- `public.wall_step_action`: complete needs `wall_step_mine`; start (admin) puts the starter with the step when nobody is, already told.
- `public.wall_step_due`: `wall_step_mine`.
- `public.wall_distributor_branches()`: also for somebody with a shipping step.
- `public.wall_detail`: each step carries `people: [{id, told}]` (people with it, oldest first) in place of `assignee_id`.
- Data: each `assignee_id` becomes a row with `told_at = now()`; then the column is dropped.

- [ ] **Step 1:** write `63_walls_step_people.test.sql` (own fixtures, as file 62 does). Cases: set by admin, by team, by a person with the step, refused for an outsider (`42501`); a non-member in the list (`23514`); taking off keeps the row and `told_at`; `with one project is not with another` on `wall_surface_save`, `wall_file_add`, `wall_delivery_set`, `wall_signage_save`, `wall_takeoff_note`, `wall_service_set`, `wall_installation_set`; a person with step N completes N and cannot skip, reopen or start; taken off, the write is refused; advance: (a) 4 open, 5 waiting, complete 4 → 5 starts; (b) 4 and 5 open, complete 4 → 6 stays waiting; (c) then complete 5 → 6 starts; (d) step 2 reopened with 6 open, complete 2 → 7 stays waiting; `wall_detail` people and told; the migrated assignee.
- [ ] **Step 2:** run it on the local database. Expected: FAIL, `wall_step_people` does not exist.
- [ ] **Step 3:** write the migration; apply it locally.
- [ ] **Step 4:** run file 63. Expected: PASS. Update the five older files and the seed; run each. Expected: PASS.
- [ ] **Step 5:** `select proname from pg_proc … where prosrc like '%assignee_id%'` on the local database. Expected: no row.
- [ ] **Step 6:** commit.

### Task 2: Owner, point of contact, who may start, what the list reads (database)

**Files:**
- Create: `supabase/migrations/20261208220000_wall_owner_and_contact.sql`
- Create: `supabase/tests/64_walls_owner_and_contact.test.sql`
- Modify: `supabase/tests/62_walls_add_yard_and_delete.test.sql`, `39_walls_workflow.test.sql` (the `wall_create` signature, the sales-rep assertions)

**Interfaces — Consumes:** Task 1's helpers. **Produces:**
- `walls` gains `contact_name, contact_phone, contact_email, store_street, store_city, store_state, store_zip` (text, null).
- `public.wall_create(p_account_id uuid, p_owner_id uuid default null, p_priority boolean default false, p_target_deadline date default null, p_display_type text default null, p_contact jsonb default null) returns uuid` (the old signature is dropped). Owner = `coalesce(p_owner_id, caller)`, an active module member (`23514`). Any account of the organisation for an admin or step 1's team. The owner is put with step 1: told already when she is the caller, owed otherwise. `sales_rep_id` = the account's owner, as before.
- `public.wall_update`: `sales_rep_id` no longer accepted; the seven contact keys accepted; right = admin or `wall_step_mine(wall, 1)`; `owner_id` must be an active module member; a changed owner is put with step 1 while it is open.
- `public.wall_account_search`: every account of the organisation for admin and step 1's team. `public.wall_account_add`: admin or step 1's team, whatever the role; a name already in Accounts is always "existing".
- `public.wall_board` (dropped and recreated): `sales_rep_id` and `current_assignee_id` leave; `owner_id uuid`, `current_people jsonb` (ids with the current step), `with_me boolean` (the caller is with any step not closed), `last_change_at timestamptz` (latest of the history and the comments, else `created_at`) join.
- `public.wall_detail`: the wall carries the seven contact fields; `sales_rep_id` leaves.
- Data: `owner_id = created_by` where the owner is empty and the creator is an active module member.

- [ ] **Step 1:** write file 64: a Display-Walls-only person on step 1's team finds an account outside her view, adds a yard, starts a project with herself as owner and with step 1; owner defaults to the caller; a non-member owner refused; contact written at creation and by `wall_update`; a person with step 1 edits the general fields, a person with step 3 does not; owner change puts the new owner with step 1 untold; board: `owner_id`, `current_people`, `with_me` for two callers, `last_change_at` moved by a comment.
- [ ] **Step 2:** run. Expected: FAIL, `wall_create(uuid, uuid, …)` does not exist.
- [ ] **Step 3:** write the migration; apply locally.
- [ ] **Step 4:** run 64, 62, 39. Expected: PASS.
- [ ] **Step 5:** commit.

### Task 3: What the screens work out (library)

**Files:**
- Modify: `src/lib/walls/types.ts`, `logic.ts`, `steps.ts`, `files.ts`, `data.ts`, `events.ts`, `alerts.ts`, `src/lib/database.types.ts`
- Create: `src/lib/walls/with.ts`, `src/lib/walls/__tests__/with.test.ts`
- Modify tests: `__tests__/logic.test.ts`, `steps.test.ts`, `files.test.ts`, `alerts.test.ts`, `events.test.ts`

**Interfaces — Produces:**
- `WallStep.people: { id: string; told: boolean }[]` (no `assignee_id`); `WallBoardRow`: `owner_id`, `current_people: string[]`, `with_me`, `last_change_at` (no `sales_rep_id`, no `current_assignee_id`); `WallInfo`: the seven contact fields (no `sales_rep_id`); `WallAccess.stepNos?: number[]`.
- `with.ts`: `accessOnWall(access, steps): WallAccess` (fills `stepNos`); `mineStep(access, def): boolean`; `peopleLabel(ids, people): string` ("Alex Mattos", "Alex Mattos +1", "" for none); `withChange(before: string[], after: string[]): { added: string[]; removed: string[] }`; `owedGiven(step, me): string[]` (with it, not told, not me); `confirmLines(change, step, me, people): { told: string[]; already: string[]; off: string[] }`.
- `logic.ts`: `stepActions`, `canEditGeneral` and `steps.ts` `canWriteStep`, `files.ts` add and remove rights use `mineStep`. `WallFilter.repId` becomes `ownerId`, plus `withMe`. `type WallSort = "priority" | "newest" | "oldest" | "changed" | "deadline" | "dealer" | "onStep"`; `sortWalls(rows, now, sort = "priority")`; finished last in every order; the code compared by its number.
- `data.ts`: `setStepPeople(wallId, stepNo, ids)`, `createWall({accountId, ownerId, priority, targetDeadline, displayType, contact})`, `sendStepMail(wallId, stepNo, kind)`; `assignStep` leaves.
- `alerts.ts`: `shippingAlertRecipients(wall, steps, defs)` = the owner and the people with Installation.
- `events.ts`: words for `step_people_set`, `step_given_mail`, `step_turn_mail`, `owner_mail`; old `step_assigned` lines still read.

- [ ] **Step 1:** write `with.test.ts` and the new cases in `logic.test.ts` (each sort order on six rows including two finished and a tie; `withMe`; `mineStep` by team, by step, neither; a person with step 3 gets "complete" and "assign" and not "skip").
- [ ] **Step 2:** `npx vitest run src/lib/walls`. Expected: FAIL (missing exports).
- [ ] **Step 3:** implement. **Step 4:** `npx vitest run` and `npx tsc --noEmit` (the components will not compile yet: expected errors only in `src/components/walls` and `src/app/walls`).
- [ ] **Step 5:** commit.

### Task 4: The e-mails

**Files:**
- Create: `src/lib/walls/step-mail.ts`, `src/lib/walls/__tests__/step-mail.test.ts`, `src/app/api/walls/step-mail/route.ts`

**Interfaces — Produces:**
- `givenMail({ wall, stepNo, stepName, giver, owner, deadline, link })`, `turnMail({ wall, stepNo, stepName, closedName, by, link })` → `{ subject, text, html }` in the app's layout.
- `turnOwed(events, stepNo, me, now): boolean` — the step's latest `step_started` is the caller's, under ten minutes old, with no `step_turn_mail` after it. `ownerOwed(events, wall, me, now): boolean` likewise for `wall_created` or the last `field_changed` of `owner_id`.
- `POST /api/walls/step-mail` `{ wallId, stepNo?, kind: "given" | "turn" | "owner" }` → `{ sent: string[] (names), failed?: string, nobody?: true }`. Reads the project, the caller and the history as the caller; refuses a caller who may not work the step. "given": `owedGiven`. "turn": the people with the step, else the step's team, never the caller; not sent for Installation when Shipping's completion started it. "owner": the owner, unless she is the caller; it also marks her told on step 1. After sending: `told_at` and one history line, with the server key.

- [ ] **Step 1:** tests for the two mails (subject, the owner sentence, the button's link, no address in the body) and for `turnOwed`, `ownerOwed`. **Step 2:** run, FAIL. **Step 3:** implement mails and route. **Step 4:** run, PASS; `tsc` clean for these files.
- [ ] **Step 5:** commit.

### Task 5: New project and step 1

**Files:** Modify `src/app/walls/new/page.tsx`, `src/components/walls/wall-general.tsx`, `src/app/globals.css`

- New project: Sales rep out; **Project owner** (`ChipSelect`, active module members, preset to the caller, no "nobody"); group "Point of contact at the store": Name, Phone, E-mail, Street, City, State, ZIP, the address preset from the account when it is picked; under the owner, when she is not the caller: "<name> will be told by e-mail". After creating: `sendStepMail(id, 1, "owner")`.
- Step 1: Sales rep out; the contact group, saved field by field as the others; changing the owner opens a confirmation naming who is told, then saves and sends.
- [ ] Build, `tsc`, lint; commit.

### Task 6: With, the confirmation, Start now

**Files:** Modify `src/components/walls/wall-step-panel.tsx`, `wall-project.tsx`, `wall-shipping-alert.tsx`, `src/app/globals.css`; Create `src/components/walls/wall-with.tsx`

- `WallWith`: the people with the step as words; "Change" opens the list with ticks; Confirm shows `confirmLines` (told, already told, taken off), then `setStepPeople` and `sendStepMail(…, "given")`; what was not sent is said.
- Before the completing click the step says who is told when the next one starts; after complete, skip or start, `sendStepMail(…, "turn")` for the step that started.
- Start now: a quiet action beside "Skip…", admin only.
- `wall-project.tsx` passes `accessOnWall(access, steps)` down.
- [ ] Build, `tsc`, lint; commit.

### Task 7: The list

**Files:** Modify `src/components/walls/wall-list.tsx`, `src/app/globals.css`

- "Every owner" in place of "Every rep"; **With me** toggle; **Sort by** `ChipSelect` (seven orders), kept in `localStorage` under `dw-sort` inside try/catch; the With column shows `peopleLabel`; the line under the dealer ends with the owner.
- [ ] Build, `tsc`, lint; commit.

### Task 8: Small corrections, then the whole

**Files:** Modify `src/components/walls/wall-takeoff.tsx` (the "Add a line" button), `wall-signage.tsx` and `src/lib/walls/signage.ts` (Render number out), `src/lib/walls/delivery.ts` and `alerts.ts` ("PRO Tracking Number")

- [ ] `npx vitest run`, `npx tsc --noEmit`, `npx eslint .`: all clean.
- [ ] Clean scratch stack: every pgTAP file passes.
- [ ] In the browser, locally, at 1280 and 390 px: start a project as a Display-Walls-only person on step 1's team; give step 2 to two people and confirm; as one of them, write and complete the step; as an outsider, see no button; the list's seven orders and "With me".
- [ ] Push, open the pull request, wait for its checks.
