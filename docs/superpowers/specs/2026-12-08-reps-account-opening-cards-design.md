# Reps — the account-opening cards (Bianca's SOP after a PK)

**Date:** 2026-12-08
**Builds on:** the 4 Dec 2026 meeting (Bianca, João, Andre), Bianca's Google
Doc "SOP — After a PK Session", the Gmail sync (`src/lib/email/`,
`/api/email/sync`, every 15 minutes), the tasks (`next_actions`,
`next_action_subtasks`), the Display Walls step pattern
(`wall_step_definitions`, `wall_steps`, `wall_*` functions) and the quotes
scoreboard (`src/components/quote-scoreboard.tsx`).
**Mockup leadership approved (7 Dec):**
https://claude.ai/artifact/9EdTUZqJmCTpdyzDNYgJHx — a phone view for the rep
and a desk board for Bianca and João. The mockup decides the look; this
document decides the behaviour. Where they differ, this document wins and the
difference is listed under "Calls made here".
**Decided by Andre:** cards with checkboxes and progress (7 Dec); the cards are
dynamic, the system marks items itself from e-mail and the other records
(7 Dec); no approval queue, the system marks and the rep unticks what is wrong
(7 Dec); a checklist of its own, not Tasks reused, not computed on read (8 Dec).

## Why

After a product-knowledge session (PK) at a dealer, Bianca's SOP asks the rep
for a fixed set of things within 24 hours and the days after: identify the
decision maker and the "legend", e-mail both, e-mail the distributor where the
account stands, register the dealer in marketing's portal. Today none of that
is visible. Leadership cannot tell which dealer had a PK and then nothing, and
"no account should lack these steps" (Bianca).

The Reps page had grown into layers nobody asked for. On 4 Dec leadership
decided it is rebuilt: only "Quotes on the platform" stays, and the SOP becomes
cards with a checklist inside, in phases, with progress (their references:
Trello and the Display Walls stepper).

The rep should not have to report work the system can already see. An e-mail
sent from the rep's mailbox is in the system 15 minutes later. So the cards
tick themselves where the record proves the step, and say where the tick came
from.

## Words

- **Opening** — the one-off set of steps a dealer account goes through after
  its first PK ("abertura de conta"). Never "onboarding" in the UI: Bianca
  dislikes the word.
- **Card** — a group of steps: Dealer, Distributor, Marketing.
- **Item** — one checkbox inside a card.
- **Legend** — the dealer's champion. It is `contacts.is_champion`.
- **Maintenance** — everything after the opening ("manutenção da conta"). It
  never ends. Only its first rule is built here (the next step).

## Goals

1. `/reps` shows, per rep, one column per dealer being opened, with the three
   cards, their checkboxes, and progress per card, per dealer and per rep.
2. A rep sees their own dealers on a phone and ticks a box with one tap.
3. Items the records can prove are ticked by the system, each with a visible
   origin ("Auto · Gmail, Dec 2, 3:10 PM").
4. A rep corrects a wrong tick by unticking it. The correction is kept and the
   system does not repeat it.
5. Items with a deadline are tasks, linked both ways: finishing one finishes
   the other.
6. An opened dealer always has a dated next step, or the board says it has
   none ("Never leave a PK without a next step").
7. "Quotes on the platform" stays on `/reps` exactly as it is.
8. Every tick, untick and near miss is logged, so that the reading rules can be
   calibrated on real cases from TJ (Anthony Peca) and Eric.

## Non-goals

- The maintenance phase beyond the next-step rule (quotes, samples, PK with
  builders, promises, the 30-days-without-e-mail alert, system suggestions).
  It gets its own design once the opening is in use.
- Writing or sending e-mails from the app. Bianca's templates do not exist yet;
  the rep writes from Gmail.
- Any integration with marketing's dealer portal (Ana). It is external.
- Crediting orders to a rep.
- The side asks of the meeting: owner on the account page, one typeface, the
  California line on the map, notices outside the rep's territory. Separate
  small changes, not part of this build.
- A screen to edit the checklist. The wording lives in a table and is changed
  by migration until somebody needs a screen.

## Anti-goals — it has failed if any of these is true

- A list of things waiting for somebody's approval appears anywhere.
- A rep unticks an item and the system ticks it again from the same evidence.
- An automatic tick has no visible origin, or a person's tick is shown as
  automatic.
- The body of an e-mail is copied into the checklist tables, the log, or a
  page. (Bodies stay in the sync's own storage and nowhere else.)
- A rep sees another rep's dealers, or an e-mail read from another mailbox
  shows as evidence to somebody who may not see that thread.
- A task and its item disagree (one done, the other open).
- The page reads e-mail or calls a model when it is opened.
- "Quotes on the platform" changes.

## Approaches

1. **A checklist of its own (chosen).** New tables hold the template and each
   dealer's items, with who ticked, when, and the evidence. A reader ticks
   items after each sync. Most database work, and the only one that carries an
   origin per tick and a stored correction.
2. **Tasks reused.** A card is a task, an item a subtask. Cheapest. Subtasks
   carry no origin or evidence, a change to the SOP means rewriting tasks
   already created, and Bianca dislikes the Tasks format.
3. **Computed on read.** Nothing stored; ticks are derived when the page
   opens. A rep cannot untick, and reading e-mail with a model on every open
   is slow and costly.

Andre chose 1 on 8 Dec.

## The checklist, version 1

Wording is ours, taken from the SOP, for Bianca to correct. Keys are stable;
labels can change.

| Card | Key | Label | How it gets ticked |
|---|---|---|---|
| Dealer | `decision_maker` | Decision maker identified | Rule: a contact of the dealer has `influence_level = 'DECISION_MAKER'` |
| Dealer | `legend` | Legend identified | Rule: a contact of the dealer has `is_champion` |
| Dealer | `mail_decision_maker` | Email the decision maker: the 4 steps of the program | Slice 1: the rep. Slice 2: e-mail reader |
| Dealer | `mail_legend` | Email the legend: visit, PK with builders, projects | Slice 1: the rep. Slice 2: e-mail reader |
| Distributor | `mail_distributor` | Email the distributor's rep and manager: where the account stands | Slice 1: the rep. Slice 2: e-mail reader |
| Distributor | `mail_distributor_next` | Next steps written in that email | Slice 1: the rep. Slice 2: e-mail reader, same message |
| Marketing | `portal_registered` | Registered in the dealer portal | The rep, always |
| Marketing | `marketing_presented` | Marketing tools presented, or support turned on | The rep, always |

The Dealer card's two e-mails are due 24 hours after the PK (the SOP's SLA).
The other items have no deadline unless somebody sets one.

After the three cards, a fourth block, **Next step**, is not an item. It reads
the tasks: the dealer has a next step when an open `next_actions` row
(`completed_at is null`) exists for the account with `due_date` today or
later **and no `opening_item_id`**. The opening's own tasks do not count: the
block asks what happens after them. Any kind of task counts. Otherwise it shows "No next
step" in the warning colour with "Add a next step", which opens the existing
task form with the account filled in.

A dealer is **Opening** until its eight items are ticked, then **Opened**.
`opened_at` is stamped then and cleared if an item is unticked.

## Data

All tables carry `org_id`, timestamps and the `set_updated_at` trigger, like
the rest of the schema. Names can be adjusted by the builder; the shapes and
rules cannot.

**`opening_step_definitions`** — the template, one row per item per org.
`key`, `card` (`DEALER` | `DISTRIBUTOR` | `MARKETING`), `position`, `label`,
`rule` (`CONTACT_DECISION_MAKER` | `CONTACT_LEGEND` | `EMAIL` | `PERSON`),
`due_hours` (24 for the two Dealer e-mails, else null), `reader_hint` (text
the e-mail reader is given to recognise this step; Bianca's templates go here
when they exist), `active`. Seeded for the GMX org with the table above.

**`account_openings`** — one per dealer account (`unique (org_id,
account_id)`). `pk_activity_id` (the PK that started it, null when started by
hand), `started_at` (the PK's `occurred_at`, or now), `owner_id` (a
membership, **nullable**: null means no rep yet), `opened_at`.

**`account_opening_items`** — one per opening per definition (`unique
(opening_id, step_key)`), created with the opening. `done_at`, `origin`
(`AUTO` | `PERSON`), `done_by` (membership, null when `AUTO`),
`evidence_kind` (`EMAIL` | `CONTACT` | `TASK`), `evidence_ref` (the
`email_messages`, `contacts` or `next_actions` id), `evidence_label` (the
short text shown under the item, built when ticked: "Gmail, Dec 2, 3:10 PM",
"contact Amby Espinal, Branch Manager"), `due_at`.

**`account_opening_events`** — append-only log, the sample for calibration.
`item_id`, `action` (`MARK` | `UNMARK` | `SEEN`), `origin`, `by`,
`evidence_kind`, `evidence_ref`, `confidence` (0–1, reader only), `reason`
(the reader's one-line reason, never e-mail text), `at`. `SEEN` is a message
the reader looked at and did not tick with.

**`next_actions.opening_item_id`** — nullable FK to `account_opening_items`,
unique where not null. This is the link between a task and an item.

### Who an opening belongs to

In order: the account's owner when that member is an active `rep`; else the
member who logged the PK when they are an active `rep`; else nobody
(`owner_id` null). Only reps own openings, because only reps' mailboxes are
read and only reps have a word on the Reps row.

An opening with no rep sits under **"No rep yet"**, a word at the end of the
reps row that only admins and managers see, with a count. From there an admin
gives it to a rep ("Give to…", a `ChipSelect` of reps). Admins can also move
an opening from one rep to another. This is deliberate: accounts are not
assigned one by one (Bianca's territory map leaves most with an admin), the
cards must still land on the person doing the work, and an admin's task list
must not fill with other people's 24-hour e-mails.

Tasks follow the owner: none are created while there is no rep; they are
created when a rep is given the opening (still due at start + 24 h, so
possibly already late); moving the opening moves its open linked tasks.
Reassigning a task on `/tasks` does not move the opening.

### When an opening starts

- A `PK_TRAINING` activity is recorded with a `DEALER` as primary account and
  that dealer has no opening: one is created. This must hold for every path
  that records a PK (the app, voice, the agent connector, imports), so it
  lives in the database, not in a page.
- A later PK at the same dealer does **not** start another opening. The
  opening happens once per dealer.
- "Start the cards" starts one by hand for a dealer that has none (a PK that
  predates this or was never recorded). A rep can do it for any dealer they
  can see (`private.can_see_account`) and becomes the owner. An admin or
  manager can do it for any dealer and picks the rep.
- Backfill at release: dealers with a `PK_TRAINING` in the 90 days before the
  migration get an opening, `started_at` = that PK, owner by the rule above
  (so most land under "No rep yet", without tasks). Their Dealer e-mails will
  show late; that is true and intended.

### Access

Table policies stay closed, as with `wall_*` and `pk_board_*`: reads and
writes go through security-definer functions that apply the rule themselves.

- A rep reads and ticks the openings they own.
- A manager reads those of the members they can see
  (`private.visible_membership_ids()`); an admin reads all. Both can tick and
  reassign.
- A support member reads the openings of the reps they support, and ticks,
  unticks and dates their items; never an opening with no rep, and they do not
  start cards or move dealers (Andre, 2026-12-08: Eric acts for the reps).
- Evidence that points at an e-mail shows its label (date and time) to
  everybody who can see the opening. Opening the thread itself stays under
  `private.can_see_thread`.

## Ticking

Two states only: open and done. An item is ticked by exactly one of:

**A person.** Tap the box. `origin = PERSON`, `done_by` = them, label
"Anthony · Dec 8". Any open item can be ticked, in any card.

**A rule** (`CONTACT_DECISION_MAKER`, `CONTACT_LEGEND`). Evaluated in the
database when the opening is created and whenever a contact of that account
is inserted or changes `influence_level`, `is_champion` or `account_id`. The
first matching contact becomes the evidence. If the contact later stops
matching and no other does, an `AUTO` tick made from it is removed; a
`PERSON` tick is left alone.

**The e-mail reader** (slice 2, below).

**A linked task being completed** (`evidence_kind = TASK`, `origin = PERSON`,
`done_by` = who completed it).

### Unticking

Anybody who may tick may untick. The item goes back to open, an `UNMARK`
event is logged with the evidence that was rejected, and that
(item, evidence_ref) pair is never used again by a rule or the reader. A
different contact or a different message can still tick it. Unticking an item
reopens its linked task.

### Order

The cards are shown in SOP order and the first unfinished one is the
highlighted "Now" card. Nothing is locked: the reader ticks whatever the
record proves, and a rep who registered the dealer in the portal first can
say so.

## Tasks

- When an opening has a rep, each open item with `due_hours` gets a task:
  owner = that rep, account = the dealer, `due_date`/`due_time` = start + 24 h
  in the owner's time zone (`next_actions.time_zone`), `activity_id` = the PK, `opening_item_id` = the item, action = the item's
  label. These tasks flow through the existing deadline-urgency rules and show
  on `/tasks`, the rep's Home and the agenda like any other.
- An item without a deadline gets a task when somebody sets a date on it from
  the card. Same link.
- **Invariant, enforced in the database:** an item and its linked task are
  done together and reopened together, whichever side is touched and by
  whatever path (card, `/tasks`, agent, voice). "Done" for a task means
  `progress = 'DONE'`. Deleting the task, or closing it without doing it
  (priority `ELIMINATE`, which stamps `completed_at` without `DONE`), leaves
  the item open and drops the link: the e-mail was not sent, and the card
  keeps saying so.
- The card shows the task under an open item: "Task · due today, 10 PM", in
  the warning colour when late ("Task · 2 days late").
- Backfilled openings get these tasks too, already late.

## The e-mail reader (slice 2)

**When.** At the end of each mailbox pass in `/api/email/sync`. Never on page
load. A failure in the reader must not fail the sync; it is logged and the
work is picked up on the next pass.

**What is left to read** is worked out from a tracker of its own, not from
"what this pass stored": a row per (item, message) the reader has judged.
Each pass, for every open `EMAIL` item of the mailbox's owner, the reader
takes the owner's stored `OUTBOUND` messages sent after the opening's
`started_at` that have no tracker row for that item. This is what makes the
late cases work without a queue: the contact flagged after the e-mail was
sent, the opening started after the e-mail, the reader switched on weeks
later, an item unticked where an older message qualifies. Do not use
`email_threads.last_extracted_at`: it is per thread and reserved for another
extraction. Bound the work per pass (newest first, a fixed cap) so a backlog
cannot exhaust the route's 300 seconds.

**What it looks at.** Only `OUTBOUND` messages from a rep who owns at least
one opening with an open `EMAIL` item, sent after that opening's
`started_at`. Admin mailboxes are never synced, so openings owned by an admin
are ticked by hand.

**Candidates, by rule, before any model.**

- `mail_decision_maker` / `mail_legend`: the message's `to_addrs` include the
  e-mail of the dealer's decision-maker contact / legend contact. One message
  to both can tick both.
- `mail_distributor` / `mail_distributor_next`: the recipients include a
  contact of a distributor (or of one of its branches, `contacts.branch_id`)
  of a `DISTRIBUTOR` account. Work from the message's own `to_addrs` and
  `cc_addrs`, never from `email_threads.matched_account_id` (it is whichever
  contact matched first and is overwritten by later messages). The dealer has
  to be worked out: the candidates are the sender's openings with an open
  Distributor item whose dealer that distributor supplies, by
  `account_relationships` (`SUPPLIES` / `PURCHASES_FROM`) or by the
  distributor's files (`sell_through_rows`, as the Dealers page does). A
  dealer being opened often has neither link yet; then every opening of the
  sender with an open Distributor item is a candidate and the model picks the
  dealer by name, or none.

A message with no candidate is not sent to a model.

**The model.** For each message with candidates, one structured call through
the AI Gateway (same pattern as `/api/pk/suggest-priority`, model named in one
constant with an env override). Input: subject, body text (read back from
the sync's stored body through `body_ref`; `EmailStore` can write a body but
not read one yet, so this slice adds the read), the candidate items with their label and `reader_hint`,
and the candidate dealers by name. Output, per candidate item: `matches`
(boolean), `confidence` (0–1), `dealer_account_id` (for distributor mail),
`reason` (one line, about the message, not quoting it). For
`mail_distributor_next`: whether concrete next steps are written.

**Deciding.** Tick when `matches` and `confidence >= 0.8` (one constant, env
override), origin `AUTO`, evidence the message. Otherwise leave the item open
and log `SEEN` with the confidence and reason. The threshold and the hints
are what gets tuned from the log once TJ and Eric have real mail through it.

**Limits to state in the UI, not hide.** The sync only stores mail to people
who are contacts with an e-mail address. If the decision maker has no e-mail
on file, the system cannot see that e-mail and the item stays for the rep to
tick. A rep who has not granted Gmail access ticks by hand.

## Pages

Brand, type and spacing follow the app's tokens (`globals.css`) and the
mockup. Words in the text face, figures and eyebrows in `--font-fig`. Every
dropdown is `ChipSelect`; selectors are words with the yellow stroke, no
pills. Checkboxes are real `<input type="checkbox">` with a 44 px row.

### `/reps` for an admin or manager (desktop first)

1. Header, then a row of words: "Everyone", each rep, and "No rep yet" (with
   its count, hidden when zero). The chosen one carries the yellow stroke.
   Default: "Everyone", as today.
   Under "Everyone" the cards area is a summary, one row per rep: name,
   progress bar and percentage, dealers opening / opened / late; a row opens
   that rep. Under a rep, items 2 and 3 below. Under "No rep yet", the same
   board with "Give to…" on each column and no task lines.
2. The rep's overall progress: percentage, bar, "n of m checks", and how many
   dealers are opening, opened, and late.
3. The board: one column per dealer, late first, then by `started_at`,
   opened dealers last. A column has the dealer's name (link to the account),
   "PK Dec 4", its progress bar, the three cards, and the Next step block.
   Each card: title, "2/4", bar, a status word (Done / Now / Later, or the
   lateness: "2 days past the 24 hours", "Due in 6 hours"), then the items.
   Under a ticked item, its origin; under an open one, its task if it has
   one. Columns scroll sideways when they do not fit.
4. One line of legend: "Auto = read from e-mail and contacts · untick it if
   it is wrong".
5. "Quotes on the platform", unchanged: the whole team under "Everyone",
   the chosen rep otherwise, nothing under "No rep yet".

Everything else now on `/reps` goes: the work board, the three sell-through
tiles, the agenda calendar, the promise list, the quote list, the rollout
timeline. Components left without a user are deleted; ones used elsewhere stay.

### `/reps` for a rep (phone first)

"My dealers": the rep's dealers as a row of words, the chosen dealer's
progress, its three cards stacked, the Next step block, the legend line, then
"Quotes on the platform" for themselves. The desktop width shows the same
board as an admin sees, for themselves only.

### Empty and edge states

- A rep with no openings: one sentence saying the cards appear after a PK at
  a dealer, and "Start the cards" to pick a dealer by hand.
- An opening owned by a member whose mail is not read: the legend line says
  ticks are by hand for this person.
- Decision maker: no screen sets `influence_level` today (the legend already
  has one). The contact form and the contact row gain a "Decision maker"
  control next to the legend one, so the first two items can be satisfied
  where contacts are edited. A dealer has at most one legend (the existing
  unique index `contacts_one_champion_per_account`); it may have several
  decision makers, and the e-mail to any of them ticks the item.

## Slices

1. **Cards by hand and by rule.** Tables, functions, backfill, the two contact
   rules, the task link, the Next step block, both views of `/reps`, the
   removal of the old sections, the decision-maker control, the agent
   connector's read of an opening. The six non-contact items are ticked by
   the rep. Shippable alone; TJ and Eric start here.
2. **The e-mail reader.** The pass after sync, the model call, the threshold,
   `SEEN` logging. Turned on per org by one setting, so it can be switched
   off without a deploy.

Each slice is its own PR, with pgTAP tests for the rules and access, and unit
tests for the reader's candidate logic on fixtures (the sync core's pattern).

## Calls made here (Andre: check these)

- **Only reps own openings.** The account's owner if a rep, else whoever
  logged the PK if a rep, else "No rep yet" until an admin gives it to one.
  Consequence: on day one TJ and Eric see only what the rule or an admin puts
  on them, and the backfill mostly fills "No rep yet".
- "Everyone" stays as the admin's landing view, with a per-rep summary where
  the board would be. The mockup showed one rep only.
- The opening happens once per dealer; later PKs do not restart it.
- A rep can start the cards for any dealer they can see, and becomes owner.
- A support member ticks and dates the cards of the reps they support (Andre,
  2026-12-08); starting cards and moving dealers stay with reps, admins and
  managers.
- The opening's own tasks do not count as the next step.
- A task closed without being done (eliminated or deleted) leaves its item
  open and unlinks.
- The reader goes back over stored mail whenever an item is open, so the
  order in which things were recorded does not matter.
- Cards are not locked (the mockup locked later cards). Order is shown, not
  enforced, because the system ticks out of order.
- The 24-hour deadline applies to the two Dealer e-mails only.
- Deadline items become tasks automatically; the rest only when dated.
- Marketing's two items are always ticked by a person.
- Backfill reaches 90 days back.
- Confidence threshold starts at 0.8.
- The agenda (Google Calendar) is not an input in version 1: no item needs it.
  The mockup's legend line mentions it; the real one does not.

## Left to the builder

- Table, function and file names; whether rules run as triggers or as one
  function the triggers call.
- How the board is fetched (one function returning the nested shape is the
  Display Walls precedent).
- Component split, and how the phone and desk views share code.
- The exact prompt, within the inputs and outputs above.
- Which removed components are orphaned.

## Waiting on Bianca (does not block slice 1)

- Her corrections to the eight labels.
- The e-mail templates, which become `reader_hint`.
- Which dealers are TJ's and Eric's, if the owner rule above does not already
  put the right cards on them.
