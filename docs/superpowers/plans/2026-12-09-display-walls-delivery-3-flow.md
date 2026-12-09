# Display Walls, Delivery 3 — Flow: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The nine steps become the ones the team works: General & Intake holds the surfaces, Design & Rendering is sent for approval, Dealer Approval keeps the dealer's answer in rounds, Marketing's steps show what was approved, and the projects already in the module come through with nothing lost.

**Architecture:** One migration on top of Delivery 2's. Steps stay keyed (`general`, `renderings`, `approval`, …) and every rule goes by key, so the reorganisation is a change of definitions, of which key a drawer belongs to, and one conversion of the rows that exist. A round is a row of `wall_approval_rounds` holding a snapshot of what was sent. The old step rows are copied aside before anything moves. On the screens each step is still composed by its key in `wall-project.tsx`.

**Tech Stack:** Postgres (security-definer RPCs, pgTAP), Next.js 16, vitest, nodemailer.

**Spec:** `docs/superpowers/specs/2026-12-08-display-walls-flow-after-meeting-design.md` (section "Delivery 3 — Flow").

## Global Constraints

- Everything in the plans of Deliveries 1 and 2 still holds (copy in English, `ChipSelect` only, two typefaces, no address in a browser, a closed table has RLS and no revoke, never `db reset` or `db push`, the clean scratch stack is the judge, no real e-mail without Andre's yes, nothing applied to production without his word).
- Branch `walls-flow-steps`, cut from `walls-flow-end-of-line` (PR #19). Migration `20261210100000_wall_flow.sql`.
- Two rules block closing a step, and only two: step 6's print order (Delivery 2) and "there must be a rendering to send for approval". Everything else warns and lets the person go on.
- A history line written before the change still names the step as it was called then.
- Production today (read 9 Dec): 26 projects, one organisation, nobody on Architecture, no file in Final renderings or in Technical drawings, three projects with a dealer response (DW-013 sent, DW-017 and DW-024 approved).

## Decisions the spec left to the builder

1. **Old history.** Lines on the old steps 2 and 3 get `params.step_label` ("2 · Surfaces & Measurements", "3 · Photos & Renderings"); the renderer prefers it. Their `step_no` is left as written.
2. **Kept aside.** `wall_flow_backup (org_id, what, row jsonb)`: the old definitions, step rows, step people, the files that were Final renderings, Architecture's memberships. Closed (RLS, no policy).
3. **A round** = `wall_approval_rounds (wall_id, round_no, sent_at, sent_by, files jsonb, answer, answered_at, answered_by, words, brought_over)`; `files` is `[{file_id, doc_id, version_no, file_name}]` as sent. `answer`: null (waiting), `approved`, `changes`, `replaced` (sent again before an answer).
4. **Closing step 2.** While Dealer Approval is not closed, step 2 is closed by *Send for approval* (needs a rendering) and plain "complete" is refused. Once Dealer Approval is closed (approved, or skipped: no dealer to ask), step 2 is completed as any step.
5. **Closing step 3.** By the dealer's answer; plain "complete" is refused. An answer with no round waiting (an admin started or reopened the step) records a round on the spot from the renderings there are; with no rendering it is refused and an admin may skip.
6. **Changes requested.** Words required. The round closes with them, step 3 goes back to waiting, step 2 is in progress again (a `step_reopened` line marked `auto` if it was closed). Its people get one e-mail with the dealer's words, not a "your turn".
7. **The owner and step 3.** The owner is put with Dealer Approval when the project is started and when an owner is named while that step is not closed. The owner's e-mail says so and counts as telling her.
8. **Surfaces** are step 1's: whoever may write step 1 writes every surface (the Architecture/Sales split is gone with the step).
9. **Final renderings** become Renderings; the move between the two is gone. Marketing's pair stays.
10. **Architecture**: its people move to Design, pending invitations are rewritten, the team row goes when nothing points at it. New organisations get eight teams.
11. `wall_rendering_status` is dropped; `walls.rendering_status*` stay, unread.
12. **A converted project whose conversion closed an open step** (dealer response "approved" or "sent" with the renderings step still open) gets the usual "next step starts" rule applied once.

## Review Focus

1. A project in every combination production holds (table in Task 1) after the conversion: no step row lost, no person lost, files and surfaces untouched, history lines unchanged but for the frozen label. (Task 1, conversion block of file 66.)
2. Changes requested twice in a row, then approved: three rounds, the words of each kept, step 2 and 3 in the right state at each point. (Task 1.)
3. Somebody who is not with step 3, not on its team and not an admin answering for the dealer; somebody of step 2 answering. (Task 1.)
4. A rendering removed, or given a new version, after it was sent: the round still says what was sent. (Task 1 and Task 2: `roundDocs`.)
5. Marketing's steps on a project with no approved round, and on one approved and added to since. (Task 2: `approvedView`.)

---

### Task 1: The database

**Files:** Create `supabase/migrations/20261210100000_wall_flow.sql`, `supabase/tests/66_walls_flow.test.sql`. Modify `supabase/seed.sql` and the older test files where they name the old steps 2 and 3 (39, 40, 42, 44, 45, 47, 48, 49, 63, 64, 65 are the likely ones; the run decides).

**Produces:**
- Definitions per organisation: `1 general "General & Intake"` (step 1's team), `2 renderings "Design & Rendering"` (design), `3 approval "Dealer Approval"` (step 1's team), 4–9 as they are. `private.wall_setup_org` sets a new organisation up with these and eight teams.
- `private.wall_file_step_key`: `surface_photo`, `before_photo` → `general`; `drawing`, `rendering` → `renderings`; `final_rendering` → null (no drawer). `private.wall_file_move_target`: Marketing's pair only.
- `public.wall_approval_rounds` + select policy for module members.
- `public.wall_approval_send(p_wall_id uuid) returns int` (the round's number): right = step `renderings`' ; step in progress; a rendering exists (`23514` "There is no rendering to send yet"); a waiting round becomes `replaced`; step 2 completed; history `approval_sent {round, files}`; `wall_advance`.
- `public.wall_approval_answer(p_wall_id uuid, p_answer text, p_words text) returns void`: `approved` | `changes`; right = step `approval`'s; step in progress; rules 5 and 6 above; history `approval_approved {round}` / `approval_changes {round, words}`.
- `public.wall_step_action`: rules 4 and 5 (`23514`, sentences "Send the renderings for approval instead" / "Say what the dealer answered instead").
- `public.wall_create`, `public.wall_update`: rule 7. `public.wall_surface_save` / `_remove`: rule 8, lines on step `general`.
- `public.wall_detail`: `rounds` (oldest first, each with its fields); the wall no longer carries `rendering_status*`.
- The conversion, per organisation that still has `measurements`:

  | old 1 | old 2 | old 3 | response | new 1 | new 2 | new 3 |
  |---|---|---|---|---|---|---|
  | closed | closed | closed | none | closed | closed | completed (brought over) |
  | closed | closed | open | none | closed | open | waiting |
  | open | waiting | waiting | none | open | waiting | waiting |
  | open | open | waiting | none | open | waiting | waiting |
  | closed | open | closed | none | open | closed | completed (brought over) |
  | any | any | any | approved | by 1+2 | completed | completed, approved round |
  | any | any | any | sent | by 1+2 | completed | in progress, waiting round |
  | any | any | any | changes requested | by 1+2 | in progress | waiting, closed round |

  New 1: closed when both were (skipped only if both), in progress if either had started, else waiting; earliest start, later finish, both steps' people, the later "deliver by". One `steps_reorganised` line a project.

- [ ] Write file 66: the new definitions and a new organisation's; drawers' steps; send (right, no rendering, round recorded with versions, step states, replaced round); answer (rights, approved, changes without words refused, changes with words, three rounds, no round waiting, no rendering); plain complete refused on 2 and 3 and allowed on 2 once 3 is closed; owner with step 3; surfaces by step 1's people; a removed and a re-versioned rendering keep the round's snapshot; `wall_detail.rounds`.
- [ ] The conversion is tested by its function: the migration defines `private.wall_flow_convert(p_org uuid)`, the test builds an organisation with the OLD nine and one project per row of the table, calls it and checks every row, the people, the frozen labels, the backup.
- [ ] Run: FAIL. Write the migration, apply locally, run: PASS. Run files 37 to 65 and fix what named the old steps. Commit.

### Task 2: What the screens and the e-mails work out

**Files:** Create `src/lib/walls/approval.ts`, `usual.ts` and their tests. Modify `types.ts`, `files.ts`, `steps.ts`, `logic.ts`, `events.ts`, `step-mail.ts`, `with.ts`, `data.ts`, `src/lib/database.types.ts`, `src/app/api/walls/step-mail/route.ts`; tests beside each.

**Produces:**
- `WallRound`; `WallDetail.rounds`; `WallFileKind` without `final_rendering`; `WallInfo` without `rendering_status*`.
- `approval.ts`: `waitingRound(rounds)`, `lastRound(rounds)`, `changesStanding(rounds, steps, defs): WallRound | null` (the request that stands at the top of step 2), `roundDocs(round, files): { file: WallFile | null; name: string; version: number }[]`, `approvedView(rounds, files): { docs: WallDocument[]; approved: boolean; addedSince: number }`, `roundAnswerLabel(round)`.
- `logic.ts`: `closingAct(def, steps, defs): "complete" | "send" | "answer"`; `stepActions` unchanged in what it returns.
- `usual.ts`: `USUAL` (one list) and `missingUsual(key, detail): string[]`.
- `step-mail.ts`: `changesMail`, `changesOwed(events, me, now)`, `renderingsHanded(round)`; `givenMail` takes `also?: string`.
- Route: `kind: "changes"`; the "turn" e-mail of step `approval` carries what was sent; the owner's e-mail marks Dealer Approval told.
- `data.ts`: `sendForApproval(wallId)`, `answerApproval(wallId, answer, words?)`.
- `events.ts`: `approval_sent`, `approval_approved`, `approval_changes`, `changes_mail`, `steps_reorganised`; a line with `params.step_label` reads it.

- [ ] Tests first for each, then the code; `npx vitest run`, `npx tsc --noEmit` (screens may not compile yet). Commit.

### Task 3: The screens

**Files:** Create `src/components/walls/wall-approval.tsx` (rounds, the send block, the answer block), `wall-approved.tsx` (what Marketing's steps see). Modify `wall-project.tsx`, `wall-step-panel.tsx`, `wall-surfaces.tsx`, `wall-files.tsx`, `wall-takeoff.tsx` (only if the read-only block needs its status), `src/app/globals.css`. Delete `wall-dealer-response.tsx`.

- Step 1: the general fields, then Surfaces (each with its photos, measures, notes), then "Before installation".
- Step 2: the dealer's request on top while it stands; Technical drawings & sketches, then Renderings; the rounds; **Send for approval** in place of "Mark complete" while Dealer Approval is not closed, saying who will be told.
- Step 3: what was sent (open, download one and all) and the drawings; **Approved by the dealer** and **Changes requested…** (a field for the dealer's words, required), each saying beforehand who is told; the rounds.
- Steps 4, 5, 6: "Approved renderings" (or "Renderings, not approved in the module") and "Technical drawings", read-only with download; step 6 also the take-off's files and status.
- Completing a step that lacks what it usually has asks first, naming what is missing: "Complete anyway" / "Go back".
- [ ] Build, `tsc`, lint; in the browser at 1280 and 390 with mail off; commit.

### Task 4: The whole

- [ ] Clean scratch stack: every pgTAP file passes. `vitest`, `tsc`, `eslint .`, `next build`.
- [ ] Rehearse the conversion on production with nothing kept (DRY RUN ends in `raise exception`), reading back the table of states per project. Needs Deliveries 1 and 2 in production first; until then the rehearsal runs on a copy of production's step rows loaded into the scratch stack.
- [ ] Push, pull request (base `walls-flow-end-of-line`), checks.
