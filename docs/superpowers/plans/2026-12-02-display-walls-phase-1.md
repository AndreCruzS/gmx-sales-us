# Display Walls, phase 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Display Walls as a module of Maximo Channel: walls tied to accounts, eight gated steps with stamped times, a full history, and wall-only logins that reach nothing else.

**Architecture:** Module tables beside `memberships` (`wall_teams`, `wall_members`, `wall_member_teams`, `wall_step_definitions`, `walls`, `wall_steps`, `wall_events`, `wall_comments`). Tables are read-only to module members through RLS; every write and every read that touches account data goes through `wall_*` SECURITY DEFINER functions. A new `membership_role` value `wall` is refused by `private.is_active_member()`. The UI is client components under `/walls`, online-only, reading through supabase-js.

**Tech Stack:** Postgres + pgTAP (`npm run db:test`), Next.js 16 app router, supabase-js, vitest (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-02-display-walls-phase-1-design.md` (and the Claude Doc it names).

## Global Constraints

- Never `supabase db push`; never `supabase db reset` (the local database holds data that is not in the seed). Apply locally with `npx supabase migration up --local`.
- Production is not touched by this plan. No push to `main` without Andre asking.
- Every public table: `org_id`, `created_at`, `updated_at`, the `set_updated_at` trigger, RLS enabled (tests 01, 02).
- Every `wall_*` function: `security definer`, `set search_path = ''`, refuses with errcode `42501` (not allowed) or `23514` (rule broken).
- UI copy in English. Words in the text face, figures and eyebrows in `--font-fig`; rules, not cards; radii 3px / 999px; `--signal` never as text.
- No step logic keyed on a step's name: `step_no` only.
- Events are `kind` + `params`; no sentence is stored.
- The seed never gains a password literal: new auth users copy `encrypted_password` from an existing seed user.

## Review Focus

1. A wall-only person calling an EXISTING function or view (`pk_board_items`, `dashboard_*`, `routine_items`) gets nothing.
2. Two people closing the same step at once: the second is refused, one event is written.
3. A step skipped while still pending, then the step before it completes: the next PENDING step starts, not the skipped one.
4. Reopening a step of a finished wall un-finishes the wall.
5. A rep on the Sales team creating a wall for an account outside their territory is refused; an admin is not.

---

### Task 1: The `wall` role and the module's tables

**Files:**
- Create: `supabase/migrations/20261202100000_wall_role.sql`, `supabase/migrations/20261202110000_display_walls.sql`
- Modify: `supabase/seed.sql` (fixtures), plus a one-off `scratchpad/seed-walls.sql` to add the same fixtures to the running local database
- Test: `supabase/tests/37_walls_schema.test.sql`

**Interfaces — Produces:**
- `alter type membership_role add value 'wall'`
- `create type wall_step_status as enum ('pending','in_progress','completed','skipped')`
- Tables (all with `id uuid pk`, `org_id`, `created_at`, `updated_at`):
  - `wall_teams(key text, name text, sort int)` unique `(org_id, key)`; keys `sales, architecture, design, marketing, technical_ops, marketing_production, logistics, installation`
  - `wall_members(membership_id uuid unique → memberships, is_admin boolean default false)`
  - `wall_member_teams(wall_member_id → wall_members on delete cascade, team_id → wall_teams)` unique pair
  - `wall_step_definitions(step_no int, key text, name text, team_id → wall_teams, sla_days int default 14)` unique `(org_id, step_no)`
  - `walls(code text default private.next_wall_code(), legacy_label text, legacy_id text, account_id → accounts not null, sales_rep_id → memberships, owner_id → memberships, display_type text, priority boolean default false, target_deadline date, next_action text, archived_at, archived_by, completed_at, completed_by, created_by)` unique `(org_id, code)`
  - `wall_steps(wall_id → walls on delete cascade, step_no int, status wall_step_status default 'pending', assignee_id, started_at, finished_at, finished_by, skip_reason text)` unique `(wall_id, step_no)`; check: skipped ⇒ non-blank `skip_reason`
  - `wall_events(wall_id → walls on delete cascade, step_no int null, kind text, params jsonb default '{}', actor_id → memberships null)`
  - `wall_comments(wall_id → walls on delete cascade, author_id → memberships, body text non-blank)`
- `private.wall_member_id() uuid`, `private.is_wall_member() boolean`, `private.is_wall_admin() boolean`, `private.on_wall_team(p_team_id uuid) boolean`, `private.next_wall_code() text` (`'DW-' || lpad(nextval('wall_code_seq')::text, 3, '0')`)
- RLS: `for select` on every `wall_*` table: `org_id = jwt_org_id() and is_wall_member()`. `wall_comments` also `for insert` with the same check, and a BEFORE INSERT trigger stamping `author_id`/`created_at` from the session when there is one (the `next_action_notes` pattern). No other client write policy.
- Seeds in the migration, for every organization: 8 teams, 8 step definitions — 1 General & Intake/sales, 2 Walls & Measurements/architecture, 3 Photos & Renderings/design, 4 Marketing/marketing, 5 Take-Off/technical_ops, 6 Plaques & Signage/marketing_production, 7 Shipping & Delivery/logistics, 8 Installation/installation.
- Fixtures (seed.sql and local): users `gabriela@gmxgroup.com` (role wall, module admin, logistics), `alexm@maximowood.com` (wall, admin, architecture), `kelcy@maximowood.com` (wall, design), `david@installer.test` (wall, installation); `bianca@gmxgroup.com` module member with no team; `deon@gmxgroup.com` module member on sales. Three walls in gmx-us (one priority at step 3; one at step 5 with step 4 skipped and an old start; one finished) and one in acme-test.

- [ ] **Step 1:** Write `37_walls_schema.test.sql`: `has_table` ×8; `has_function` for the five helpers; 8 teams and 8 step definitions for gmx-us; `enum_has_labels('wall_step_status', …)`; as Kelcy: reads `walls` (3), cannot `insert into walls` (42501), cannot `update wall_steps` (0 rows changed), inserts a comment claiming Bianca as author → `author_id` is Kelcy's; as TJ (no module row): `walls` = 0, comment insert refused; a skipped step without a reason is refused (23514); two walls get different codes.
- [ ] **Step 2:** Run `npm run db:test`. Expected: 37 fails (relation "walls" does not exist).
- [ ] **Step 3:** Write the two migrations; `npx supabase migration up --local`; apply the fixtures.
- [ ] **Step 4:** Run `npm run db:test`. Expected: 37 passes; 01 and 02 still pass.
- [ ] **Step 5:** Commit.

### Task 2: A wall-only person reaches nothing else

**Files:**
- Create: `supabase/migrations/20261202120000_wall_only_isolation.sql`
- Modify: `supabase/tests/06_auth_hook.test.sql` (plan count + 2), `src/lib/mcp/access.ts`, every `from("memberships")` list that offers people as owners/assignees
- Test: `supabase/tests/38_wall_only_sees_nothing.test.sql`, `src/lib/mcp/__tests__/` (access)

**Interfaces — Consumes:** role `wall`, fixtures of Task 1.
**Produces:**
- `private.is_active_member()` false for role `wall`.
- `memberships_select`: a person always reads their OWN row; the rest unchanged.
- `custom_access_token_hook` adds claim `wall_only: true` when the active org's membership role is `wall`.
- `hasActiveMembership()` refuses role `wall`.

- [ ] **Step 1:** Write test 38: as `kelcy@maximowood.com`, loop every public base table and view from `information_schema` (as test 02 does), store `count(*)`; assert the set of non-`wall_%` relations with rows is exactly `users` (1), `memberships` (1), `organizations` (≤1). Then call `pk_board_items`, `pk_board_visits`, `pk_dealer_names`, `pk_member_names` with their real signatures and assert zero rows. Add to 06: the hook stamps `wall_only` for Kelcy and not for TJ.
- [ ] **Step 2:** Run. Expected: 38 fails listing the open relations.
- [ ] **Step 3:** Write the migration. For every relation test 38 still reports, add `and (select private.is_active_member())` to its select policy (or the equivalent guard inside the function/view) in the same migration.
- [ ] **Step 4:** Run `npm run db:test`. Expected: 38, 06 pass; nothing else regresses.
- [ ] **Step 5:** `hasActiveMembership` adds `.neq("role", "wall")` with a unit test; grep `from("memberships")` and add the same filter wherever the result is a list of people to own, assign or rank work (not where it resolves the caller's own row). `npm test`, `npx tsc --noEmit`.
- [ ] **Step 6:** Commit.

### Task 3: Workflow functions

**Files:**
- Create: `supabase/migrations/20261202130000_display_walls_functions.sql`
- Test: `supabase/tests/39_walls_workflow.test.sql`

**Interfaces — Produces** (all `public`, granted to `authenticated`):
- `wall_create(p_account_id uuid, p_sales_rep_id uuid default null, p_priority boolean default false, p_target_deadline date default null, p_display_type text default null) returns uuid`
- `wall_step_action(p_wall_id uuid, p_step_no int, p_action text, p_reason text default null) returns void` — `p_action` ∈ `complete | skip | reopen | start`
- `wall_step_assign(p_wall_id uuid, p_step_no int, p_assignee_id uuid) returns void`
- `wall_finish(p_wall_id uuid) returns void`
- `wall_update(p_wall_id uuid, p_patch jsonb) returns void` — keys `sales_rep_id, owner_id, display_type, target_deadline, next_action` (Sales team or admin) and `priority, archived` (admin)
- Event kinds and params: `wall_created {}`, `step_started {auto}`, `step_completed {days}`, `step_skipped {reason}`, `step_reopened {}`, `step_assigned {assignee_id}`, `wall_completed {}`, `wall_reopened {}`, `wall_archived {}`, `wall_unarchived {}`, `priority_set {value}`, `field_changed {field, from, to}`
- Rules: the table in the spec. After any close, if no step is in progress the lowest pending step starts (`step_started {auto: true}`). Step rows are locked `for update` before the check. Archived wall: every action but `archived: false` is refused. Finished wall: only `reopen` and `archived`.

- [ ] **Step 1:** Write test 39, one block per rule: Deon (sales) creates a wall on his own account → 8 steps, step 1 in progress with `started_at`, events `wall_created` + `step_started`; Deon on an account he cannot see → 42501; Gabriela (admin) on the same account → ok; Kelcy (design) creating → 42501. Deon completes 1 → 2 in progress; Deon completes 2 → 42501; Alex (architecture) completes 2 → 3 in progress, `step_completed.days` present. Completing a pending step → 23514. Kelcy skips 3 → 42501; Gabriela skips 4 without reason → 23514; with reason → 4 skipped while 3 still in progress; Kelcy completes 3 → 5 starts (not 4). Gabriela reopens 4 → in progress, `skip_reason` null. `wall_finish` by Kelcy → 42501; by Gabriela with open steps → 23514; after closing all → `completed_at` set; reopen 8 → `completed_at` null and `wall_reopened`. `wall_update`: Deon sets `next_action` → one `field_changed`; Deon sets `priority` → 42501; Gabriela archives → step action refused 23514. Assign: Kelcy assigns herself to 3; assigns to 2 → 42501; a non-member assignee → 23514. Every event row carries the actor.
- [ ] **Step 2:** Run. Expected: fails (function wall_create does not exist).
- [ ] **Step 3:** Write the migration.
- [ ] **Step 4:** Run `npm run db:test`. Expected: 39 passes.
- [ ] **Step 5:** Commit.

### Task 4: Read functions

**Files:**
- Modify: `supabase/migrations/20261202130000_display_walls_functions.sql` is closed; create `supabase/migrations/20261202140000_display_walls_reads.sql`
- Modify: `src/lib/database.types.ts` (`npm run db:types`)
- Test: `supabase/tests/40_walls_read.test.sql`

**Interfaces — Produces:**
- `wall_me() returns jsonb` → `{member, admin, wall_only, membership_id, team_ids}`; `member: false` for anyone without a module row.
- `wall_people() returns table(membership_id uuid, full_name text, email text, role text, is_member boolean, is_admin boolean, team_ids uuid[])` — active members of the org; module members only.
- `wall_board(p_include_archived boolean default false) returns table(id uuid, code text, legacy_label text, priority boolean, archived_at timestamptz, completed_at timestamptz, target_deadline date, created_at timestamptz, account_id uuid, account_name text, account_city text, account_state text, parent_name text, region text, sales_rep_id uuid, current_step_no int, current_step_started_at timestamptz, current_assignee_id uuid, steps jsonb)` — `steps` is `[{no, status}]` in order.
- `wall_detail(p_wall_id uuid) returns jsonb` → `{wall: {…board fields, next_action, display_type, owner_id, account_address, created_by}, steps: [{step_no, status, assignee_id, started_at, finished_at, finished_by, skip_reason}]}`; null when not visible.
- `wall_account_search(p_q text) returns table(id uuid, name text, city text, state text, parent_name text, region text, owner_id uuid)` — at most 20; admin: the org; Sales team: accounts they can see; others: 42501.

- [ ] **Step 1:** Write test 40: `wall_me` for Gabriela, Kelcy, Deon, TJ; `wall_board()` as Kelcy returns the three seeded walls with account names and the right `current_step_no`; as TJ → 42501; the acme wall never appears; archived only with the flag; `wall_detail` of an acme wall as Kelcy → null; `wall_people` as TJ → 42501; `wall_account_search('lumber')` as Gabriela returns rows, as Deon only his, as Kelcy → 42501; no returned column carries `lead_source`, `owner` e-mail of non-members beyond name, or any money field (assert the function's column list).
- [ ] **Step 2:** Run. Expected: fails.
- [ ] **Step 3:** Write the migration; `npm run db:types`.
- [ ] **Step 4:** `npm run db:test`. Expected: 37–40 pass.
- [ ] **Step 5:** Commit.

### Task 5: Module logic in TypeScript

**Files:**
- Create: `src/lib/walls/types.ts`, `src/lib/walls/logic.ts`, `src/lib/walls/events.ts`, `src/lib/walls/data.ts`
- Test: `src/lib/walls/__tests__/logic.test.ts`, `src/lib/walls/__tests__/events.test.ts`

**Interfaces — Produces:**
- `types.ts`: `WallBoardRow`, `WallDetail`, `WallStep`, `WallStepDef`, `WallTeam`, `WallPerson`, `WallAccess`, `WallEvent`, `WallComment`, `StepStatus`.
- `logic.ts`: `daysInStep(row, now): number | null`; `isOverdue(row, defs, now): boolean`; `wallState(row): "done" | "archived" | "ready" | "open"`; `kpis(rows, defs, now): {total, priority, inProgress, done, overdue}`; `filterWalls(rows, {region, dealer, repId, stepNo, q, priorityOnly}): WallBoardRow[]`; `sortWalls(rows)` (priority first, then longest in step); `stepActions(step, def, access, wall): ("complete"|"skip"|"reopen"|"start"|"assign")[]`.
- `events.ts`: `renderWallEvent(e, ctx: {people, defs}): string` — e.g. `"Alex Mattos completed 2 · Walls & Measurements (5 days)"`; unknown kind → the kind with underscores as spaces.
- `data.ts`: thin wrappers over the RPCs and the two direct selects (`wall_events`, `wall_comments`), each throwing on error.

- [ ] **Step 1:** Write the tests: `kpis` partitions a fixture (done + inProgress = total − archived); `isOverdue` true past SLA, true past deadline, false when finished; `stepActions` for a team member, an outsider, an admin, on pending/in-progress/completed/skipped, on a finished and an archived wall; `filterWalls` by each key and by `q` over name, code, legacy label; `renderWallEvent` for each of the 12 kinds and an unknown one.
- [ ] **Step 2:** `npx vitest run src/lib/walls`. Expected: fails (module not found).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: pass. `npx tsc --noEmit` clean.
- [ ] **Step 5:** Commit.

### Task 6: The shell

**Files:**
- Modify: `src/lib/supabase/gate.ts`, `src/middleware.ts`, `src/components/tab-bar.tsx`, `src/components/nav-bar.tsx`, `src/components/offline-provider.tsx` (only if a wall-only profile breaks it), `src/app/globals.css`
- Create: `src/lib/walls/use-wall-access.ts`, `src/app/walls/layout.tsx`, `src/components/walls/wall-sidebar.tsx`
- Test: the gate's existing test file (add cases), `src/lib/supabase/__tests__/claims.test.ts`

**Interfaces — Produces:**
- `gate({…, wallOnly: boolean})`: a signed-in wall-only request outside `/walls` (and not a file with an extension) → `{kind: "redirect", pathname: "/walls"}`; from `/login` → `/walls`.
- `jwtClaim(token: string | undefined, name: string): unknown` (base64url payload, never throws).
- `useWallAccess(): WallAccess | null` (one `wall_me` call per session).
- Bar: role `wall` → brand + `Display Walls` only; module members of other roles → `Display Walls` after `Accounts` on the desk, and a `Display Walls` link in the avatar menu on the phone.
- `/walls/*` counts as a root screen in the nav bar (no 920px cap, no back arrow).

- [ ] **Step 1:** Add gate cases (wall-only at `/`, `/accounts/x`, `/api/voice/process`, `/login`, `/walls/abc`, `/icon.svg`; a rep at `/walls`) and claim cases (valid, malformed, missing).
- [ ] **Step 2:** `npx vitest run src/lib/supabase`. Expected: new cases fail.
- [ ] **Step 3:** Implement gate, claim, middleware, hook, bar, nav bar, layout, sidebar, CSS.
- [ ] **Step 4:** `npm test`, `npx tsc --noEmit`, `npm run lint`. Expected: green.
- [ ] **Step 5:** Commit.

### Task 7: Projects list and New wall

**Files:**
- Create: `src/app/walls/page.tsx`, `src/app/walls/priority/page.tsx`, `src/app/walls/new/page.tsx`, `src/components/walls/wall-list.tsx`, `src/components/walls/wall-rail.tsx`
- Modify: `src/app/globals.css`

**Interfaces — Consumes:** Task 4 RPCs through `data.ts`; Task 5 logic.

- [ ] **Step 1:** Build the list: KPI line, filters (region, dealer, rep, step, archived, search), rows (name, code, region, mini rail, current step, team, days, overdue mark, priority mark), `+ New wall` for Sales team and admins. Priority page = the same list with `priorityOnly`.
- [ ] **Step 2:** Build New wall: account search (`wall_account_search`), rep (defaults to the account's owner), deadline, display type, priority (admins); on save → `/walls/{id}`.
- [ ] **Step 3:** Verify in the browser at 1440px and 390px as Gabriela, Kelcy and Deon: list loads the seeded walls, filters work, a wall is created. Screenshot each.
- [ ] **Step 4:** `npm test`, `npx tsc --noEmit`, `npm run lint`. Commit.

### Task 8: Project page

**Files:**
- Create: `src/app/walls/[id]/page.tsx`, `src/components/walls/wall-project.tsx`, `wall-step-panel.tsx`, `wall-general.tsx`, `wall-comments.tsx`, `wall-history.tsx`
- Modify: `src/app/globals.css`

- [ ] **Step 1:** Header (name, code, parent, region, rep, deadline; Priority, Archive, Finish for admins), the rail as the page's menu (opens on the current step), the step panel with the actions `stepActions` allows (skip asks for the reason), General fields under step 1 with field-level saves, comments on the right, history below.
- [ ] **Step 2:** Verify in the browser, desk and phone: Kelcy completes step 3 and the next opens; Kelcy sees no action on step 5; Gabriela skips, reopens, finishes; the history shows each line with the person; a second tab completing the same step gets a readable refusal.
- [ ] **Step 3:** `npm test`, `npx tsc --noEmit`, `npm run lint`. Commit.

### Task 9: Import the 21 walls — BLOCKED

Waits for the Projects sheet export and Andre's go for production. Not part of this run.
