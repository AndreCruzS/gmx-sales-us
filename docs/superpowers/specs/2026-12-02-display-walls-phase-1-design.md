# Display Walls, phase 1 — design

**Date:** 2026-12-02
**Functional spec:** Claude Doc "Display Wall Projects — analysis and rebuild spec"
(https://claude.ai/artifact/R8W2dAxjQacdAGTL27CECH), sections 2b–8 and 11.
**Decided by Andre, 2026-12-02:** Display Walls is a module inside Maximo
Channel; phase 1 ships alone; the layout shown in chat is accepted and "easy to
change later".

## Intent

Gabriela Sousa and Alex Mattos track each in-store display wall from the day a
rep identifies the location until it is installed. Their Apps Script prototype
is open to anyone with the link, keeps two status systems that drift apart, and
records no durations. Phase 1 puts the walls behind real logins with ONE status
— the step a wall is on — and measures every step from the click that closes it.

## Goals

- A wall belongs to a Maximo Channel account; nobody types a dealer, branch, rep
  or region.
- Eight workflow steps per wall. A team closes its own step; the next opens by
  itself; start and finish are stamped by the database.
- Only a module admin (Gabriela, Alex) skips a step (with a reason), reopens
  one, starts one out of order, sets priority, archives, or finishes a wall.
- A complete, never-truncated history with the person on every line.
- A person whose only role is Display Walls reaches nothing else in Maximo
  Channel — refused by the database, not just hidden.

## Non-goals (later phases)

Areas and measurements, files, take-off, signage, shipping, installation data
(phase 2). Kanban, TV board, gallery, metrics, admin screens, CSV export
(phase 3). Account page, debrief trigger, connector tools (phase 4). Chat with
translation, Drive import, vision (phase 5). No cost or money data, ever.

## Anti-goals

- A second status system beside the steps.
- A date or a name typed by hand where the system knows it.
- Logic tied to a step's NAME: steps are referenced by number/id.
- A wall-only login that can read sales, orders or accounts.

## Approaches considered

1. **A role family in `membership_role`** (`wall_display_admin`,
   `wall_display_member` + team attribute), as the brief suggests. Rejected:
   `memberships.role` holds one value per person, and a rep must stay a rep AND
   sit on the Sales team of the module.
2. **Module tables beside the membership** — `wall_teams`, `wall_members`
   (membership + admin flag), `wall_member_teams` — plus ONE new role value,
   `wall`, for people who have nothing but the module. **Chosen.** Teams are
   rows, so Gabriela and Alex can edit them and step definitions can point at
   them; a person can sit on several teams.
3. **Wall-only people outside `memberships`.** Rejected: every "who did it" in
   this schema is a `memberships(id)`, and the JWT org claim is derived from it.

How the wall-only refusal works: `private.is_active_member()` (97 policy uses)
answers false for role `wall`; a pgTAP sweep signs in as a wall-only person and
asserts zero rows in every table and view outside the module.

## Decisions

- **Reads and writes go through database functions** (`wall_*` RPCs, SECURITY
  DEFINER, each checking the caller). Tables carry SELECT policies for module
  members only and no client write policy, except comments. The same pattern as
  `pk_board_*`. A step change and its event are one transaction; the app cannot
  skip the log.
- **Account data reaches the module only through those functions** — name,
  city, state, parent, region, rep — never the `accounts` row itself.
- **Events are a key plus params** (`step_completed {step_no, days}`), rendered
  on the client. Never a sentence in the database.
- **Module access = a row in `wall_members`.** Every member reads every wall of
  the org. Writing is by team (own step) or admin.
- **Wall code** `DW-024` from a sequence; the prototype's label is kept in
  `legacy_label`.
- **SLA days** start at 14 for every step — the prototype's own fallback —
  until Gabriela and Alex set theirs.
- **The module is online-only.** The offline layer stays the rep's day.
- **Shell:** `Display Walls` joins the desk's bar for module members; a
  wall-only person sees only that. Inside, a sidebar (Projects, Priority) on the
  desk and a two-tab bar on the phone. `/walls/*` is the only place a wall-only
  session may go (JWT claim `wall_only`, read by the route gate).

## Workflow rules

| Action | Who | From | Effect |
|---|---|---|---|
| complete | step's team, or admin | in_progress | finished_at = now; next pending step starts |
| skip | admin, reason required | pending, in_progress | status skipped; next pending step starts |
| reopen | admin | completed, skipped | back to in_progress; a finished wall is no longer finished |
| start | admin | pending | in_progress out of order |
| assign | step's team, or admin | any | assignee set (a module member) |
| finish wall | admin | every step completed or skipped | completed_at, completed_by |
| create wall | Sales team, or admin | — | 8 steps; step 1 in progress |
| edit general fields | Sales team, or admin | — | one event per changed field |
| priority, archive | admin | — | — |

A wall's current step is its lowest step in progress; with none, its lowest
pending step. Overdue = days in the current step above its SLA, or the target
deadline passed, while the wall is neither finished nor archived.

## Left to the builder

Component structure, class names, the exact wording of event lines, how the
list is filtered on the client.

## Blocked on Andre

- The Projects sheet export and the Drive folder: the import of the 21 walls is
  the last task and waits for them.
- The list of people with e-mail and team, including installers and the
  printer.
