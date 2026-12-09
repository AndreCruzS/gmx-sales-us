# Display Walls — the flow as the team works it (meeting of 8 December)

**Date:** 2026-12-08
**Source:** the meeting of 2026-12-08 15:57 WET (Andre, Gabriela Sousa, Alex
Mattos), walked step by step on the live module. Notes and transcript: Google
Doc `1ZHxM7T6C_gsV8znwTculMaUjJIXYJ3crH1_8OPtHFgM`. Andre's answers of the same
day in the chat settled what the meeting left open.
**Builds on:** the module as it is live (`/walls`, migrations through
`20261208200000_wall_add_yard_and_delete.sql`), the mailer
(`src/lib/mail/smtp.ts`), the branded layout (`src/lib/mail/template.ts`) and
the shipping alert (`src/lib/walls/alerts.ts`, `src/app/api/walls/shipping-alert`).

## Why

The module was drawn from the prototype and from our reading of the process:
a sales rep asks for a wall, nine teams take it in turn. The team that runs it
said on 8 December how it really goes:

- A display wall is a **sample coordinated by whoever asks for it**, not a
  sale. The dealer's rep has nothing to do with it; the person who puts the
  project in is the one everybody goes back to. Sales reps (Bianca, Deonn,
  João) never placed one.
- Work is given to **people**, not to teams: "Alex has it", "it is with Gabi".
  Today only a step's team or an admin may touch a step, and nobody but the
  three admins and one marketing person is on anything.
- People should be **told by e-mail** when something is theirs, so the module
  gets fed without Gabriela chasing on WhatsApp.
- The first two steps are one moment (whoever asks already has the photos and
  the measures), the dealer's yes or no on the renderings is a step of its own
  with rounds, and Installation happens months later or never under their eye.

## Who is who (the transcript calls three people "Gabi")

- **Gabriela Sousa** — production and shipping, in Miami. Module admin.
- **Alex Mattos** — architecture and design. Module admin.
- **Gabriela Fleitas** — works with Giovan, asks for most walls: the typical
  project owner. Not in the module yet.
- **Gabriela Traya** — marketing; orders plaques and signs from Juan at the
  print shop. In the module, on one team, not an admin.
- **Thiago** issues the BOL and knows the freight. **Jorge** installs in California.

## Goals

1. A project has a **project owner** chosen when it is started; the sales rep
   is gone from every screen and every e-mail.
2. The store's **point of contact** (name, phone, e-mail, address) is written
   when the project is started.
3. A step is **with one or more people**, and being with a step gives the
   right to work it.
4. Giving a step to somebody is **confirmed, and the confirmation sends the
   e-mail**; nobody is told twice. When a step starts, its people are told.
5. The list of projects can be **ordered** and narrowed to "with me".
6. Steps 6 to 9 hold what Gabriela needs to stop working from WhatsApp and
   spreadsheets: the print order, production notes, freight cost, a tracking
   link, the shipment e-mail to the owner, a project that can be finished
   before it is installed.
7. The steps become: 1 General & Intake (with the surfaces), 2 Design &
   Rendering, 3 **Dealer Approval** (new, with rounds), 4 to 9 as they are.
   Marketing's steps show what was approved.
8. The 23 projects already in production come through the change with nothing
   lost and their history still true.

## Non-goals

- Publishing a finished project to the Dealer Portal (agreed for later: a
  button and a bridge, after talking to Ana).
- Reports and galleries (agreed for later; galleries only after 20 or more
  complete projects and after Gabriela asks the salespeople what they show).
- A project name. The code `DW-0xx` is the registration number and stays.
- Generating the BOL or shipping labels (Thiago's, outside the module).
- Filling the steps from an uploaded take-off file.
- Reminders or any mail sent on a schedule. Mentions in comments still notify nobody.
- Changing how teams are managed on `/walls/people`.
- Writing the point of contact into Accounts' contacts.

## Anti-goals — it has failed if any of these is true

- Somebody who is not an admin, not on the step's team and not with the step
  changes that step.
- An e-mail goes that the page did not announce before the click that sends
  it, or the same person is told twice that the same step of the same project
  is theirs.
- An e-mail address reaches a browser.
- A sales rep who is not the project owner receives a project's e-mails.
- A project loses a file, a surface, a measure, a comment or a history line in
  the reorganisation of the steps, or a history line written before it now
  says something that did not happen.
- A step cannot be completed because of a rule nobody decided. (Decided: the
  two print-order fields on step 6; and there must be a rendering to send for
  approval.)
- What the dealer asked to change is lost when the renderings come back.
- A finished project looks installed when nobody said it was.

## Approaches

**How rights follow the work.** (a) Keep rights by team and put each person on
the right teams: more control, but Gabriela would have to keep teams true for
every hand-over, and "Alex passes it to somebody" needs an admin. (b) Rights
by team **and** by being with the step: the person given a step can work it,
teams stay as they are. (c) Drop teams. **Picked (Andre, 8 Dec): (b).**

**The dealer's answer.** (a) Today's field on the renderings step (not sent,
sent, approved, changes requested). (b) A step of its own between Design &
Rendering and Marketing, where a "no" sends the work back and each round is
kept. **Picked in the meeting: (b).**

**How it ships.** (a) Everything in one release before the end-to-end test.
(b) Three deliveries, each usable alone: People, End of the line, Flow.
(c) Two: what does not touch the step structure, then the structure.
**Picked (Andre, 8 Dec): (b), in that order** — the Flow delivery is the only
one that rewrites existing projects, so it goes last.

---

# Delivery 1 — People

## Project owner, and the sales rep leaves

- **New project** gains **Project owner**: one person of the module (active
  Display Walls members), a `ChipSelect`, preset to whoever is creating. A
  project is never started without one. The **Sales rep** field is removed.
- The owner is the first person **with step 1**.
- On the project page step 1 keeps the Project owner field (it exists today,
  empty on all 23 projects); the Sales rep field is removed.
- The list: the line under the dealer reads `DW-004 · Display Wall #004 ·
  Texas · <owner>`; the filter "Every rep" becomes **"Every owner"**.
- Changing the owner later is confirmed like giving a step (below): the new
  owner is told by e-mail and, while step 1 is open, is put with it. The
  previous owner is not taken off the step.
- `walls.sales_rep_id` stays in the database, untouched and unshown. Nothing
  reads it any more (the shipping alert's recipients change in Delivery 2;
  until then it is dropped from them here).
- Existing projects: the owner is set to the creator where the creator is
  known (today only DW-024); the rest read "Nobody" until somebody says.

### Who may start a project (a finding the meeting did not see)

The meeting expects the owner to put her own project in ("a Gabi coloca").
Today a person whose only role is Display Walls, even on step 1's team, finds
no account in the search and cannot add a yard: both lean on what the person
may see in Maximo Channel, which is nothing. So:

- Anybody **on step 1's team** (called Sales today) or an admin starts a
  project, as now, and for them the account search covers **every account of
  the organisation** (name, town, state, banner, region: what the search
  already returns, nothing more of the account).
- The same people may **add a yard** (today: admins and reps on that team).
- Gabriela puts the people who ask for walls on that team from `/walls/people`.

## Point of contact

- New on the project: contact **name, phone, e-mail**, and the **store's
  address** (street, city, state, ZIP). This is the store where the wall will
  stand and the person there to talk to.
- Asked in **New project**, under the account, in a group "Point of contact at
  the store". When the account is picked, the address fields start from the
  account's own (`address`, `city`, `state`) and can be changed. None is
  required to start the project.
- Shown and editable in step 1 by whoever may edit step 1.
- The shipping address stays in step 8 and may differ (shipped to Hardwoods,
  who install). Delivery 2 lets step 8 start from the store's.

## With: several people, the right to work the step, the confirmation

- A step is **with zero or more people**. Anybody active in the module can be
  with a step. The one existing assignment in production carries over.
- **Rights.** A person with a step may do, on that step of that project, what
  the step's team may do today: change its fields, add and remove documents in
  its drawers, set its delivery date, complete it, and change who it is with.
  Checked in the database on every write, as the team rule is today (the rule
  becomes: admin, or on the step's team, or with the step). Still admin only:
  skip, reopen, start a step out of turn, finish, archive, delete, priority.
- **Choosing.** "With" opens a list of people with ticks. Nothing is saved
  while ticking. **Confirm** shows who will be told by e-mail and who was
  already told, then saves and sends in one act. Cancel leaves it as it was.
- **Who is told.** Each person newly with the step, once per person per step
  per project — ever, even if taken off and put back. Never the person doing
  the confirming. Taking somebody off tells nobody.
- **If the mail fails** the people are still with the step; the page says who
  was not told and why, and the next confirmation of that step sends what is
  owed.
- **When a step starts** (the one before was completed or skipped, or an admin
  started it), the people with it are told it is their turn. With nobody on
  it, the step's team is told; with nobody there either, nobody is, and the
  page says the step has no one. The person whose own act started it is not told.
- Both e-mails use the app's layout: the project (code, dealer, town), the
  step, who gave it or what was just completed, the deadline when there is
  one, one button to the project. The owner's e-mail says she is the owner.
- Every e-mail sent leaves a line in the project's history (to whom, by whom).
- Addresses are read on the server only, as the shipping alert does.
- **What counts as confirming.** Giving a step (and changing the owner) has
  its own confirmation, described above. A "your turn" e-mail is sent by the
  click that completes, skips or starts a step: before that click the step
  says in a line who will be told, as the shipping step does today, and the
  click is the confirmation. No second dialog.

## Steps starting, and Start now

- Parallel steps are real (several imported projects have two or three open)
  and stay possible.
- **The next step starts by itself.** Today a step starts only when no other
  is open, so with two open nothing follows a completion. New rule: when step
  N is completed or skipped, look at the first step after N that is **not
  closed**. It starts if it is waiting **and no step before it is still
  open**; otherwise nothing starts. So with 4 and 5 open, 6 starts when both
  are closed, in whichever order; a step 2 reopened on a project standing at
  step 6 starts nothing when it is completed again; and an admin skipping a
  step further on starts nothing while the work is still behind it. (The last
  clause was added while building: without it, skipping step 4 with step 3
  open started step 5.)
- **Start now** stays, admin only, as a quiet action beside "Skip…" instead of
  a main button. It is the way to open a step out of turn.

## The list: order, and "with me"

- **Sort by** (a `ChipSelect` beside the filters), remembered per browser:

  | Option | Order |
  |---|---|
  | Priority first (default) | today's: priority, then longest on its step |
  | Newest number | highest `DW` code first |
  | Oldest number | lowest `DW` code first (the order they arrived) |
  | Last change | most recent movement first |
  | Deadline | nearest target deadline first; none last |
  | Dealer A–Z | by the yard's name |
  | Longest on the step | most days on the current step first |

  Finished projects stay last in every order. Outside "Priority first" the
  priority no longer lifts a project, but its Priority tag still shows.
- **Last change** is the latest of the project's history lines and its
  comments (comments leave no history line today), carried by the board read.
- **With me**: a toggle that keeps the projects where the signed-in person is
  with any open step.
- The **With** column shows the current step's people: the first name, and
  "+1" when there are more.

## Small corrections that ride along

- Take-off: the "Add a line" button is back to the size of the others.
- Step 6: **Render number** leaves the form and the read-only view (no piece
  in production uses it; the column stays).
- Step 8: the field reads **PRO Tracking Number**, on the page and in the mail.

---

# Delivery 2 — End of the line

## Step 6, Plaques & Signage

- **Print order**, at the top of the step: **Order number** (the print shop's
  own, the one Juan answers to) and **Expected delivery** (a date). An
  optional drawer "Print order" takes the order's document.
- Expected delivery is **not** the step's own "Deliver by". Step 6 is done
  when the order is placed; the expected delivery is the later day the print
  shop says the pieces reach Miami, and it matters to Production. It is a date
  of its own and does not feed the overdue flag.
- **Required to complete the step:** both fields. The button says what is
  missing and the database refuses too. This is the module's only required
  field (with the rendering in Delivery 3).
- The e-mail that tells Production its step started carries the order number
  and the expected delivery.
- **Size is one field**, typed as the team writes it: `20 x 30`, `20x30`,
  `20" x 30"`, `9ft x 2ft`. It is read into width and height (each by the
  measure reader the surfaces use), said back as "20 in × 30 in", and kept as
  the two numbers. What cannot be read as two measures is refused with a
  sentence, never guessed. A piece may have no size.
- **Print the pieces**: a printable sheet of the project's pieces (picture,
  type, where, size, quantity, comment, arrival) headed by the project and the
  print order, for checking boxes as they reach Miami.

## Step 7, Production

- **Notes**, the first thing in the step: free text for what happened (where
  the wall wood came from, what left Miami, what the store provides). No
  mention needed. Milling and Painting stay as they are.

## Step 8, Shipping & Delivery

- **Freight cost** (dollars) beside the carrier. Shown on the page, not in the e-mail.
- **Tracking link** (a web address). On the page it is a link; in the e-mail
  it is the button "Track the shipment".
- **Use the store's address**: while nothing is written of where it ships,
  one button copies the point of contact (name, phone, e-mail, address) into
  the ship-to fields, to be changed if it goes elsewhere.
- **The shipment e-mail** (exists today, sent when the step is completed):
  - goes to the **project owner** and whoever is with Installation; the sales
    rep is no longer told;
  - says what the shipping page says: where it goes and to whom, carrier, BOL
    number, PRO Tracking Number, date shipped, delivery date, special
    instructions, and the tracking button;
  - shows the pallet photos and attaches the BOL from the step's drawer (the
    light copies; when it would pass 15 MB the largest are left out and named).
  Gabriela will forward one of her own e-mails; the wording follows it when it
  arrives and does not wait for it.
- Completing step 8 starts Installation. Its people get **one** e-mail, the
  shipment e-mail, which already says Installation comes next and with whom;
  they are not also sent "your turn".

## Step 9, Installation, and finishing

- Installation is **optional**: an admin may **Finish project** once every
  other step is completed or skipped, whatever Installation's state.
- A finished project is locked as today **except Installation**: its date,
  crew, photos, notes and people stay open, and it can be completed later
  without reopening the project.
- **Notes** on Installation ("the store installed it", "Jorge in January").
- A project finished with Installation still open says so wherever it says
  "Finished": **"Finished · installation open"**.
- Skip stays for admins; it is no longer the way to close a project.

---

# Delivery 3 — Flow

## The nine steps

| No | Key | Name | Team | What is on it |
|---|---|---|---|---|
| 1 | `general` | General & Intake | step 1's team (Sales) | owner, point of contact, request, **surfaces with their photos, measures and notes**, "Before installation" photos |
| 2 | `renderings` | Design & Rendering | Design | **technical drawings & sketches first**, then renderings; "Send for approval" |
| 3 | `approval` | Dealer Approval | step 1's team | the renderings sent, the dealer's answer |
| 4–9 | unchanged | unchanged | unchanged | unchanged, plus what Delivery 2 added |

- The Architecture team had the old step 2. Its people (none today) move to
  Design so nobody loses a right; the team is retired when empty.
- New organisations are set up with these nine.

## Step 2 — Design & Rendering

- Two drawers: **Technical drawings & sketches** (from the old step 2; empty
  in production) and **Renderings**. The split into Initial and Final
  renderings (Gabriela, 4 Dec) gives way to the rounds below; every file stays
  in Renderings. Marketing's Initial and Final drawers do not change.
- The step is not "marked complete": it is **sent for approval**. That needs
  at least one rendering. Sending records the round: which documents, at which
  version, when, by whom. Step 2 closes, step 3 starts, its people are told.

## Step 3 — Dealer Approval

- With the project owner by default (she talks to the dealer).
- Shows the round's renderings and the technical drawings, to open and download.
- **Approved by the dealer**: the round is approved (when, by whom), the step
  closes, the next one starts.
- **Changes requested**: needs the dealer's words. The round is closed with
  them, step 3 goes back to waiting, **step 2 reopens by this rule** (no admin
  needed), its people are e-mailed the dealer's words, and the request stands
  at the top of step 2. New versions (V2, as documents already version) or new
  files go up and are sent again: round 2.
- Steps 2 and 3 both show the rounds: number, sent, answer, date, words.
- An admin may still skip step 3 (no dealer to ask).
- A rendering added after the approval is not "approved"; the page says how
  many were added since (as it does today).
- This replaces the "Dealer response" block and its four-state field.

## What Marketing's steps see

At the top of steps 4, 5 and 6, read-only, with download (one and all):
**the approved renderings** and **the technical drawings**. Step 6 also shows
**the take-off's files and its status**. Where a project has no approved round
(brought over, or step 3 skipped) the newest renderings are shown and said to
be not approved in the module.

## A word before completing (owed since the first design)

Completing a step that lacks what it usually has asks first, naming what is
missing, and lets the person go on. It never blocks beyond the two rules
above. What each step usually has is one list in the code, readable in one place.

## Bringing the existing projects over

One conversion, rehearsed on production with nothing kept, then applied. The
old step rows are kept aside so it can be put back.

- **New step 1** from old 1 and 2: closed when both were closed (skipped only
  if both were); otherwise in progress if either had started; otherwise
  waiting. It keeps the earliest start, the later finish and both steps' people.
- **New step 2** is old step 3 as it stood.
- **New step 3**:
  - dealer response "approved" (2 projects): completed at that date by that
    person, with an approved round holding the renderings there were; step 2
    is closed if it was not;
  - "sent": a round open, step 2 closed, step 3 in progress;
  - "changes requested": a closed round without words, step 2 in progress;
  - otherwise completed and marked "brought over" where the old renderings
    step was already closed, waiting where it was not.
- Surfaces, surface photos and "Before installation" photos now belong to step
  1; drawings to step 2; nothing is copied or renamed in storage.
- **History stays true**: a line written before the change still names the
  step as it was called then ("Surfaces & Measurements completed"). Each
  project gets one line saying the steps were reorganised on that day.
- Steps 4 to 9 keep their numbers, so nothing else moves.

---

## Decided by Andre (8 Dec), as he said them

- "PRO Tracking Number" are the words for the field.
- Steps can be in progress at the same time; Start now stays as a quiet admin action.
- Whoever is in With has the right to change the step where they are.
- With can hold more than one person, always closed by the confirmation that
  sends the e-mail; whoever already received it is not sent it again.
- The list needs an order: by registration number, by date of change, "and
  others you can think of".
- Three deliveries: People, End of the line, Flow.

## Calls made here, for Andre to check

1. People on step 1's team search every account and may add a yard (needed for
   an owner to put her own project in).
2. After a completion, the next step that is not closed starts if it is
   waiting and nothing before it is open; otherwise nothing starts.
3. Owner changes are confirmed and e-mailed like a step.
4. A started step with nobody on it tells the step's team.
5. Freight cost is not in the shipment e-mail.
6. Size on a sign piece is one typed field read into two measures (the earlier
   rule was two measure fields; Andre said in the meeting the system converts).
7. "Before installation" photos move to step 1; Architecture folds into Design;
   Dealer Approval belongs to step 1's team.
8. Sending for approval needs a rendering.
9. The conversion rules above, and that old history keeps the old step names.
10. Only the two print-order fields block step 6; everything else warns.
11. A "your turn" e-mail needs no dialog: the step says beforehand who will be
    told and the completing click sends it. Only giving a step has a dialog.
12. The print shop's expected delivery is a date of its own, not the step's
    "Deliver by".
13. Installation's people get the shipment e-mail alone, not a second one.
14. (Built.) A project keeps an owner once it has one: the owner can be
    changed, not emptied.
15. (Built.) Somebody taken out of the module is taken off every step.
16. (Built.) The "step is with you" e-mail can be asked for by any member who
    sees the project: who is owed is read from the database, so nobody who is
    not owed can be told, and whoever passes a step on and leaves it can still
    have the newcomer told.
17. (Built.) The account search also returns the account's street, for the
    store's address to start from; the project page already shows it.
18. (Built, Delivery 3.) While Dealer Approval is not closed, step 2 is closed
    only by "Send for approval"; once the dealer answered, or an admin skipped
    the asking (no dealer to ask), step 2 is completed like any step.
19. (Built.) An answer recorded when no round waits (an admin started or
    reopened step 3) records a round on the spot from the renderings there
    are; with no rendering it is refused and an admin may skip.
20. (Built.) An approval stands only while nothing after it reopened the
    question: after a later "changes requested", or with a newer round still
    waiting, Marketing's steps say the approval was opened again and show the
    newest renderings as not approved.
21. (Built.) "Added since" on Marketing's steps counts every rendering that is
    not as the approved round sent it, whenever it was uploaded.
22. (Built.) Skipping Dealer Approval with a round waiting marks that round
    "No answer: the step was skipped".
23. (Built.) The owner is put with Dealer Approval when the project is
    started, and when an owner is named while that step is not closed; her
    "the project is yours" e-mail says so and counts as telling her.
24. (Built.) Whoever may write step 1 writes every surface: the split between
    Architecture's surfaces and Sales' own went with the old step 2.
25. (Built.) The conversion: a renderings step that had been SKIPPED leaves
    Dealer Approval skipped for the same reason; a dealer response marked
    before its renderings were uploaded (production's DW-013, by a minute)
    brings the renderings there are into its round; an approved project whose
    renderings step was still open (DW-017) gets its next step started, as
    the rule would have done — nobody is e-mailed for that one, so Marketing
    is told by hand; the line "the steps were reorganised" does not count as
    a project's last change.
26. (Open, for Andre.) "Send for approval" asks first when the project has no
    technical drawing. Production has none today, so it asks every time until
    the team starts uploading them; say if that word should go.

## Rolling out

- Each delivery is its own pull request, checked on a clean database, its
  migration rehearsed on production (dry run) and applied by hand, as the
  module's releases have been.
- **The first real e-mail of each new kind** (step given, step started, owner,
  renderings sent, changes requested, the new shipment e-mail) goes to an
  address Andre names before anybody else receives one. This is a procedure,
  not a switch in the product: before the release, each kind is sent once from
  the local build through the real mailbox, on local data whose only recipient
  is that address, each send on Andre's yes. Nothing is built to redirect mail.
- Left in production by the meeting, to clear before Delivery 1: the account
  "Hardwoods TESTE" (Miami, FL) and DW-024 on it. Gabriela deletes the
  project; the account is removed by hand on Andre's word.

## Left to the builder

- How "with a step" is stored and how the write rule learns the project (the
  team check is called in about thirty places without it).
- Where the record of who was told lives, as long as it survives a step being
  reopened and a person being taken off and put back.
- How a round remembers its documents and versions.
- How photos and the BOL travel in the shipment e-mail within the size limit.
- How old history lines keep their old step names.
- The print sheet's layout, within the module's two typefaces rule.
- Screen layout of New project and step 1 at phone width (the module's people
  work on phones on site).
