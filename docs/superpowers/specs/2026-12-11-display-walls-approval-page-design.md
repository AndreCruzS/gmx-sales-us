# Display Walls: the approval page of a project, and who is invited to it

Date: 2026-12-11. Asked by Andre; the Skylev Studio session described how its client review pages,
invitations and alerts work, as the model (its answer is summarised under "Prior art").

## Intent

Today "Send for approval" (step 2, Design & Rendering) freezes the renderings into a round, and the
dealer sees them outside Maximo (an e-mail somebody writes by hand). The dealer's answer comes back
outside too, and somebody on the team records it on step 3 (Dealer Approval).

Andre wants the sending to invite the people who are to see the renderings, to a page of the
project made for that: the approval page. The page also lives inside the platform, per project, for
the team. Andre chose (11 Dec, "vou na tua sugestão") that the invited person ANSWERS ON THE PAGE:
approve, or ask for changes in their own words; that records the round's answer and moves the
project as the hand-recorded answer does today.

## Goals

1. On "Send for approval" the sender says who is invited: the project's point of contact is offered
   first, others are added by name and e-mail. Each is either somebody who ANSWERS (the dealer) or
   somebody who only SEES (anyone who should have visibility).
2. Each invited person gets an e-mail with their own link. The link is enough: no account, no
   password, no code.
3. The approval page shows the project, the round waiting for an answer with its renderings at the
   version sent and the technical drawings sent with them, to look at and download, and the earlier
   rounds with what was answered.
4. Somebody who answers presses "Approve" or "Request changes" (the words are required). It is
   recorded as the round's answer, signed with their name: approved closes Dealer Approval and
   starts the next step; changes reopens Design & Rendering and tells its people, exactly as today.
5. Inside the platform the project has the same page for the team, and the list of who is invited:
   their role, when they were invited, when they last opened the page, with "Send again" and
   "Remove".
6. The team can still record the dealer's answer by hand (the dealer who answers by phone).

## Non-goals (this delivery)

- No comment or pin on an individual rendering, no per-rendering decision: one answer per round, as
  the rounds work today. (Studio has per-piece decisions; here a round is approved whole.)
- No chat with the dealer, no access for a guest to anything else of the project (steps, files,
  comments, chat, history).
- No digest of alerts: there is one event that matters (the answer) and it is told at once.
- Guests do not invite other people.

## Anti-goals

- A link that shows anything beyond the rounds of its one project, or keeps working after the
  person was removed.
- An answer recorded with nobody's name on it, or a guest's answer indistinguishable in the history
  from one recorded by the team.
- An outsider's browser reaching the app's own routes or the database directly.
- Sending an e-mail to an address nobody chose in that send (each send lists who is told).

## Prior art: Skylev Studio (from its session, 11 Dec)

Frozen pieces with versions; per-piece decisions and flat comments; invitation by e-mail; access by
typing the e-mail and a 6-digit code, then a 60-day cookie; no view-only level (its author would
decide that up front if building again); e-mail only, the invitation at once and the rest in
digests; outsiders served only through server routes that check access on every request; one JSON
document per review (its author would use real tables). Andre's standing decisions there: the page
is display and approval only, the reviewer never reaches the app's routes, house branding.

## Approaches

- **A. A personal link per invited person (picked).** The e-mail carries a link with a long random
  token; the database keeps only its hash, as the module's invitations already do
  (`link-token.ts`). Least friction for a store manager, each answer is signed by whose link it
  was, removal kills the link at once. The cost: whoever is forwarded the e-mail can open it and,
  if it is an answering link, answer as that person. Accepted because what it guards is a set of
  renderings the dealer is meant to circulate, and the history shows whose link answered.
- **B. Studio's way: one page address, e-mail plus a 6-digit code, a cookie.** Stronger proof of
  who is there, and nothing useful in a forwarded link. More to build (codes, throttling, cookie)
  and one more e-mail round trip for a dealer on each device. Worth moving to if a link is ever
  misused; the guest table below would not change.
- **C. Give the dealer a Maximo account.** The dealer does not want one, and it would put an
  outsider inside the app's own routes. Dropped.

## The design

**Who.** `wall_approval_guests`, one row per invited person per project: name, e-mail (compared
in small letters, one row per e-mail per project), role `approver` or `viewer`, the hash of the
current link, who invited them and when, when the page was last opened, when they were removed.
Guests belong to the project, not to a round: the next round offers the same people, ticked.

**Sending.** "Send for approval" opens a step before sending: the renderings that will go (as
today), then "Who is invited". The point of contact of the project (name and e-mail from step 1) is
offered as an approver the first time; people are added with name, e-mail and role; each row has a
tick "tell now". Sending records the round as today, then a server route e-mails each ticked guest
their link (a fresh link each time: the old one stops working). A send with nobody ticked is
allowed and said plainly ("nobody outside was told"): the team may still carry the renderings
itself. Who may manage guests: whoever may send the round (step 2's people) or record its answer
(step 3's people), and the module's admins.

**The page, for a guest.** `/approval/<token>`, outside the sign-in gate like `/invite/<token>`,
not indexed. It is served by server routes that resolve the token on every request (hash → guest
not removed → project of the guest's org) with the server's own key; the guest's browser never
talks to the database. It shows: the brand, the project (dealer, store, code), the round waiting
with each rendering (image shown large, PDF with its pages, any other format as a file to
download) at the version sent, the technical drawings of that round, "Download all", and under
them the earlier rounds with their answers and words. Files are reached through short-lived signed
addresses made by the route, only for files in this project's rounds. An approver, while a round
waits: "Approve" and "Request changes" (a box for the words, required). After an answer, or for a
viewer, the page says where things stand. A removed or unknown link gets one plain page: "This
link no longer works. Ask whoever invited you."

**The answer.** `wall_approval_rounds` gains who answered when it was a guest
(`answered_guest`, with `answered_by` null). The route does what `wall_approval_answer` does
(the same function body, entered by the server on the guest's behalf, in one transaction): closes
step 3 or reopens step 2, writes the history line "<Name> (invited) approved round 2 on the
approval page" / "... asked for changes", and the existing e-mails follow (the step's people are
told of changes; the next step is told its turn). The project's owner is e-mailed the answer at
once. Two people answering at the same moment: the first wins, the second is told it was already
answered.

**Inside the platform.** Steps 2 and 3 of the project show an "Approval page" block: "Open the
approval page" (the same page, for a signed-in member, at `/walls/<id>/approval`, without answer
buttons: the team records by hand on step 3 as today), and the guests with role, invited, last
opened, "Send again" (a fresh link by e-mail) and "Remove" (the link dies at once; the row stays
for the history). A link is never shown on screen: it only travels by e-mail to its person.

**E-mails** (the shared mailbox and branded layout the module already uses): the invitation
("<Sender> sent you the renderings of <project> to approve / to see", round number, how many
files, one button); the answer to the project's owner. Nothing else is new.

## Settled after a builder read it (my calls unless marked)

- **Technical drawings are frozen with the round from now on.** A round froze only renderings and
  the team's screen showed the drawings as they stand today. The send now records the technical
  drawings too (each entry of `files` says its kind); a guest sees exactly what was sent, never a
  drawing added afterwards. Rounds sent before this have renderings only, and say so.
- **A round that waits while Dealer Approval has not started** (an earlier step is still open): the
  page shows the renderings and says the answer is not open yet; no buttons. The team's block says
  the same. A guest's answer never starts a step by itself.
- **A link has no date of death.** It dies when the person is removed, when a fresh link is sent
  to them, or with the project. On a finished or archived project the page is read-only.
  Somebody not ticked on a later send keeps the link they had, and sees the new round.
- From the code: the guest's route sends the changes, turn and owner e-mails itself (the existing
  step-mail route needs a signed-in caller); `wall_approval_answer` becomes one private body with
  two entries, member and guest; the sign-in gate opens `/approval/` and its routes as it does
  `/invite/`; the rounds handed to the screens carry the guest's name so the answer is never shown
  as nobody's; the point of contact may have no e-mail, and is then offered with the address
  to fill in.

## Constraints

- Mail is on in production; a test send to a real outside address needs Andre's yes each time.
- Migration by hand before the deploy, rehearsed first. pgTAP for every rule (who manages guests,
  one row per e-mail, removal, the guest answer and its effects, the org wall); unit tests for the
  page's working-out and the mails; a clean database judges.
- The page must work on a phone first (a store manager opens it from the e-mail), and on desktop.
- Copy in English. No native select. Class names prefixed and grepped (`dw-apv`).
- Verified in a browser as the sender, as a guest (answering and view-only, with a removed link),
  with the neighbours looked at: steps 2 and 3, the rounds, the step e-mails.

## Left to the builder

Table and function names beyond those given, route layout, how the PDF pages reuse the existing
reader, the exact wording of buttons and mails, whether the guest page reuses the team components
or has light ones of its own.

## As built (11 Dec, the builder's calls)

- The technical drawings of a round are kept in their own column (`wall_approval_rounds.drawings`),
  filled by a trigger on every new round, not inside `files`: everything that counts or lists a
  round's renderings keeps reading `files` unchanged.
- "Who is invited" is a block on step 2 (and step 3), not a separate screen before sending: while
  step 2 is in progress each invited person has a tick, and the line under "Send for approval" says
  before the click who gets a link. Andre saw this as a mockup first.
- The guests table has row level security and no policy (the project's way of closing a table);
  the guest's two functions and `wall_step_audience` are granted to the server's key only.
- A guest's answer writes the same history kinds as a member's, with `guest: <name>` in the
  parameters; the owner's e-mail is recorded as `guest_answer_mail`.
- The page a guest reads says the answer "is recorded in your name", not that somebody was told:
  an e-mail that fails never undoes an answer, so the page does not promise one.
- Not built: the PDF reader inside the page (a PDF shows its first page and opens whole in a new
  tab).

## Changed after Andre saw it running (11 Dec)

- **No technical drawings on the page.** "O cliente não precisa do desenho técnico, apenas o que o
  time colocar em renderings": a round shows its renderings and nothing else; the column and
  trigger that froze the drawings were taken out before anything was published.
- **The team's page has the buttons too.** "Uma página de approval sem botão de approve, achei
  complicado": whoever has Dealer Approval records the dealer's answer on the page with the same
  two buttons, and the same people are e-mailed as from the step.
- **A rendering opens large on the page**, with Close (also Escape, or a click beside the
  picture), previous and next, a comment for that rendering, and the round's two answers. Comments
  written on renderings go into the answer's words, each under its file's name, then the general
  words; an approval may carry comments. Still one answer per round, no new table.

## The dealer approves image by image (Andre, 11 Dec, after seeing the viewer)

Andre asked how a dealer would know to approve "por imagem, dentro da imagem", and chose it over
one answer for the round. So the earlier non-goal is reversed:

- In the large view each rendering is said to be **Approved** or **Needs changes** (a comment is
  required to ask for a change); saying it moves to the next rendering not yet looked at. Each
  thumbnail carries its mark; the page says "N of M reviewed" and has "Start reviewing / Continue".
- Nothing is sent until every rendering was looked at. Then ONE button sends the round's answer:
  all approved approves the round; one to change makes it a request for changes. "Approve all N
  renderings" is the shortcut while nothing is marked to change.
- The round keeps what was said of each rendering (`wall_approval_rounds.decisions`), checked by
  the database against the round's own files; the words the team reads are put together from the
  comments, each under its file's name. The team records the dealer's answer the same way
  (`wall_approval_answer_each`); `wall_approval_answer` is unchanged for the step's own buttons.
- A review in progress survives a reload of the tab (session storage), never another device.
