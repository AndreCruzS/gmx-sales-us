# Display Walls — the invitation by e-mail, and the link that lets a person in

**Date:** 2026-12-07
**Builds on:** `20261207110000_wall_people.sql` and `/walls/people` (live the same
day: the module's admin invites by e-mail, sets teams, takes people out), the
mailer (`src/lib/mail/smtp.ts`, reads `EMAIL_*`) and the branded layout
(`src/lib/mail/template.ts`, PR #10).
**Decided by Andre, 2026-12-07:** the invitation is e-mailed, and of the two
ways a person could get in he chose "2": **the link in the e-mail is the way
in** — a single-use link that expires, opening a page where the person
continues with Google or sets a password.

## Why

Today an invitation is a row and a paragraph the admin copies into a message of
her own. The person gets in only by signing in with Google at the invited
address. That rule exists because production's sign-in service lets anybody
sign up with any address and a password and confirms it unseen, so a confirmed
address proves nothing and only Google's word was trusted.

Two things follow that the admin cannot fix herself, and would bring to us:

- somebody whose address is not a Google account (an installer, a printer on
  Outlook) cannot get in at all;
- nobody is told they were invited unless she writes to them.

Mail works now. A link that only the mailbox receives is itself the proof that
the person owns the address — stronger than "confirmed", and it does not need
Google.

## Goals

1. Inviting somebody on `/walls/people` sends them an e-mail, in the app's own
   layout, with one button.
2. The button's link lets the owner of that mailbox in, whatever their mail
   provider: they continue with Google **or** set a password.
3. The admin sees what happened to each invitation (e-mailed, could not be
   e-mailed and why, link expired, taken up) and can send it again.
4. Somebody who already had a login and is added at once is told so by e-mail.
5. Somebody who forgot their password is let back in by the admin, with the
   same kind of link — not by us.

## Non-goals

- Inviting people into Maximo Channel's own roles (rep, manager, admin). An
  invitation still gives the role `wall` and nothing else.
- Reminders, or any mail sent on a schedule.
- A "forgot my password" link on the login page. (Goal 5 covers the need
  through the admin; a self-service one is a different door and is not built.)
- Changing how existing people sign in.

## Anti-goals — it has failed if any of these is true

- Somebody who does not control the invited mailbox gets in.
- A link works twice, works after it expired, or works after the admin took
  the invitation back or sent a newer one.
- The link, or anything that can rebuild it, is stored in the database or
  shown on a page. (An admin who could copy the link could become the invitee.)
- Opening the link — which mail scanners do on their own — spends it.
- A sign-in is ever refused because something about an invitation went wrong.
- An invitation is lost because the e-mail could not be sent.

## Constraints

- The service key stays on the server (a route), as in the shipping alert.
- No e-mail address reaches a browser in this module except to who keeps the
  people (the roster) and to the invited person on their own link's page.
- The app is online-only here; nothing of this is cached for offline.
- Copy in English. Words in the text face, figures and dates in the data face.
  No native `<select>`. Phone first for the page the invited person sees (they
  will open it from a phone's mail app); the People page stays as it is.
- Production's database takes migrations by hand before the merge; the pull
  request runs first, for the clean database.
- The first real e-mail of each new kind goes to an address Andre names.

## Approaches considered

**A. A link of our own (chosen).** The route makes 32 random bytes, puts them in
the link, and keeps only their SHA-256. A public page reads what the link is
for; a button on it asks the server to take it up. We decide the expiry, the
single use, what replaces what, and the e-mail is ours from top to bottom.

**B. The sign-in service's own invitation** (`auth.admin.generateLink`, mailed in
our layout). Less code for the link itself, but: the login is created when the
admin invites, not when the person accepts; the link's life is the service's
one-time-code setting (hours, one value for every kind of link) rather than
days; the link is spent by a GET, so a mail scanner that pre-opens it leaves
the person with a dead link; and "set a password or use Google" still needs a
page and a route of ours. It moves the code, it does not remove it.

**C. Stay with Google only and just e-mail the news.** The smallest, and what
Andre ruled out: it leaves the non-Google people outside.

A is chosen: it is the only one where every anti-goal above is in our hands.

## The design

### 1. What the admin does (People page)

Nothing new to learn. She fills the same form and presses Invite.

- **Nobody has that address:** the invitation is saved as today, a link is
  made, the e-mail goes. The page says "Invitation e-mailed to kelly@…". If
  the mail server refuses, the invitation is still saved and the page says
  "Invited, but the e-mail did not go: *the server's reason*", with **Send
  again**.
- **Somebody with a login is added at once** (as today: one of the
  organisation's people, or somebody Google vouches for): an e-mail tells them
  ("Gabriela Sousa added you to Display Walls", button **Open Display Walls**,
  no link to take up). A refusal is said the same way; they are in regardless.
  A rep who is added stays a rep and gains the Display Walls tab beside his
  own: every project to read, and the work of the teams he is put on.
- **The address has a login made with a password, and it is nobody's** (no
  membership in any organisation). Today this is REFUSED ("cannot be invited
  until that login is cleared"), because a password proves nothing. That
  refusal goes: it is invited like a new address, and the link is the proof.
- Each line under "Invited, not signed in yet" says where it stands, in one
  quiet line: "e-mailed 7 Dec · link good until 14 Dec", "link expired 14 Dec",
  or "the e-mail did not go: …". Its actions: **Send again** (a new link; the
  old one stops working that moment) and **Take back** (as today; the link
  dies with it).
- Each wall-only person in "In Display Walls" gets, inside Edit, **Send a
  sign-in link**: an e-mail with a link of the same kind, for somebody who
  forgot their password or wants to move to Google. It changes nothing until
  the person presses the button on the page it opens.
- "Copy the words" stays for an open invitation: signing in with Google at the
  invited address still takes the invitation up, as it does today, and the
  words say that. **The link is never shown or copied**: it travels by e-mail
  only.

### 2. The link

- 32 bytes from the server's secure random source, base64url, in the path:
  `https://sales.gmxgroup.com/invite/<token>`. Only `sha256(token)` is kept.
- Kept in a table of its own, `wall_access_links`: organisation, the address
  it is for, the hash, `expires_at`, `used_at`, who made it, and what it is
  for — an **invitation** (points at the `wall_invitations` row) or a
  **sign-in** (points at a membership). Row security on, no policy: functions
  only, like the other people tables.
- **Good for 7 days.** One live link a target: making a new one ends the
  others. Taking an invitation back, or taking the person out of the module,
  ends theirs.
- **Used once**: `used_at` is set in the same transaction that lets the person
  in. A used, expired, replaced or unknown link all read the same on the
  page — "This link no longer works. Ask whoever invited you to send it
  again." — so the page tells a stranger nothing about who was invited.

### 3. What the invited person sees — `/invite/<token>`

Reachable signed out (the gate lets `/invite/` through; today everything but
`/login` is sent to login). Designed for a phone.

- Opening it **spends nothing**. It shows: who invited them, "Display Walls on
  Maximo Channel", the address the invitation is for, their teams, until when
  the link is good.
- Two ways on, side by side: **Continue with Google** and **Set a password**
  (one field, with show/hide; at least 10 characters; the sign-in service's own
  refusal is shown as it says it).
- For a sign-in link the page says "Welcome back" and offers the same two.
- If the browser is already signed in as somebody else, it says so and offers
  to sign out first; it does not take the link up for the wrong person.

### 4. Taking the link up (server routes, with the service key)

**The login behind the address.** Both ways on start by making sure there is
one login for the address that belongs to the mailbox's owner and to nobody
else. The link is the proof, so this may be done before the link is spent:

- **No login** → one is made, with the address already confirmed.
- **A login that is nobody's** (no membership in any organisation: somebody
  may have signed up with this address to wait for the invitation) → it is
  DELETED and a fresh one made. Replacing its password would not be enough:
  a login can also carry sessions, a second sign-in method linked by hand, a
  pending change of address, a second factor, a name of its holder's choosing.
  Deleting clears all of it in one call, and is safe exactly because nothing
  refers to a person except memberships and this one has none.
- **A login with a membership in another organisation** → left as it is. The
  person is real somewhere and signs in as they always do; the page offers no
  password field, only "Sign in to accept".
- **A sign-in link** (a wall-only person of this organisation) → the login is
  kept; see "Set a password" below.

**Set a password** — one request. The login is made sure of as above; its
password becomes the one typed; then, in one database transaction (a function
only the service role may call): the membership with the role `wall` — or, for
a sign-in link, the one that exists — the place in the module with the
invitation's teams and key, the invitation closed, **the link spent**, a line in
`wall_people_log` (`joined` with `via: link`, or `signed_in_by_link`). For a
sign-in link every other session of that login is ended in the same
transaction. The page then signs the person in with the password and sends them
to `/walls`.

**Continue with Google** — two steps, and the link is spent only at the end,
so somebody whose address turns out not to be a Google account loses nothing:

1. The press asks the server to make sure of the login (as above, with no
   password anybody knows) and to remember this link for ten minutes in a
   cookie the page's scripts cannot read. Nothing is spent.
2. The browser goes to Google and comes back to the link's page. (If the
   sign-in service sends them to the site's front page instead — it does that
   when a return address is not on its list — the gate sees the cookie and
   sends them on to the link's page.)
3. Back on the page, signed in:
   - as the invited address → the server takes the link up for that login (the
     same transaction as above) and they land on `/walls`;
   - as **another** address → "You are signed in as other@…. This invitation
     is for k…@…", with a way to sign out. The link is not spent.
4. Somebody who gave up at Google is back on the page with the link intact and
   can set a password instead.

The trigger that takes an invitation up at a first Google sign-in (today's
way in) stays as it is, with its rule that a login carrying a password takes
nothing. The link is a second, separate door with its own proof, and does not
go through that rule.

**What is still true for an old holder.** A token issued to them before the
login was deleted carries no organisation and reads nothing; it dies within
the hour.

### To verify on production before the build leans on it

These are facts of the sign-in service's settings and permissions that are not
in the repository. Each is checked first; the design names what changes if it
is not as assumed.

1. **Google ties to a login the server made.** Signing in with Google at an
   address whose login was created by the server must land in THAT login (the
   service links them because Google vouches for the same address). If it made
   a second login instead, step 3 would compare addresses and take the link up
   for the one Google returned.
2. **Where Google may return to.** Whether `/invite/…` is on the service's
   list of return addresses. If not, the cookie in step 2 carries them; Andre
   may add the address to the list to make it direct.
3. **Ending a login's sessions.** There is no call for it by id; it is done in
   the database. Whether the database's owner may do that on the hosted
   project is checked; if not, a sign-in link replaces the password and the
   old sessions run out on their own (an hour), and the page says so.
4. **Deleting a login** with the service key clears its identities and
   factors. Tried on a throwaway address.

### 5. The e-mails (layout of PR #10)

**Invitation** — subject "Gabriela Sousa invited you to Display Walls".
Eyebrow "Invitation"; title "Display Walls"; lead "Gabriela Sousa invited you
to Display Walls on Maximo Channel, where Maximo Wood's display projects are
run."; a block "Your place" with the address they sign in with, their teams,
and "Admin" when they are one; the button **Accept the invitation**; the
signature says the link works once and until which day, that nothing happens
until the button on the page is pressed, and that a reply goes to the person
who invited them. Beside the subject: "Accept by 14 Dec 2026".

**Added** — subject "Gabriela Sousa added you to Display Walls". Same page,
the block shows their teams, the button is **Open Display Walls**.

**Sign-in link** — subject "Your sign-in link for Display Walls". Lead
"Gabriela Sousa sent you a link to sign in again."; the button **Sign in**;
the same signature about the link.

From the shared mailbox; replies go to the admin who pressed the button. Each
also in words alone.

### 6. What is recorded

- On the invitation: when it was last e-mailed, and the server's reason when
  the last try failed.
- `wall_people_log` gains kinds: `invitation_emailed`, `email_failed`,
  `link_sent`, `signed_in_by_link`; `joined` says whether it was by link or by
  Google.

## Calls I made (say if any is wrong)

- **A password-only login that is nobody's is deleted** when its mailbox's
  owner takes the link up, rather than repaired. (Found by the design's
  review: repairing leaves doors a password change does not close.)
- **Google spends the link only on the way back**, never before.
- **7 days** for a link. Long enough for somebody who reads mail weekly, short
  enough that a forgotten message is not a standing key.
- The link is **never copyable** by the admin. If mail to somebody cannot be
  delivered at all, the Google way still exists, and so do we.
- **10 characters** minimum for a password, no composition rules.
- Sign-in links only for **wall-only** people. A rep's login belongs to Maximo
  Channel; the module's admin does not reset it.
- An admin of Maximo Channel may do everything the module's admin may, as on
  the People page today.

## For Andre to decide (none blocks the build)

1. **Closing public sign-up.** Once the link exists, nobody needs to create a
   login by themself. Turning "Allow new users to sign up" off in the sign-in
   service closes the hole at its source (nobody can pre-register an address).
   Cost: signing in with Google *before* accepting would stop working for a
   brand-new person, so "Copy the words" would go and the link would be the
   only way in. I recommend it, after trying it once on a test address.
2. **The addresses for the first real e-mails.** Andre named
   andre.cruz@gmxgroup.com. That address is a rep with a Google login, so it
   tests the "added at once" e-mail. The link needs an address with no login:
   proposed andre.cruz+walls@gmxgroup.com (the same inbox, a new person to the
   app; it can only set a password, which is the route that most needs a real
   test).

## Left to the builder

- The shape of the routes and whether inviting and mailing are one call or two.
- The exact words of the page and the e-mails beyond what is fixed above.
- How the page is laid out, within the app's language and the rules above.
- Names of columns and functions.
