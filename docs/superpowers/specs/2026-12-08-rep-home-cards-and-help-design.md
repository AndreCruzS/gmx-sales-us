# Rep home = the cards, and a help page — design

Date: 2026-12-08 · Asked by Andre · Follows `2026-12-08-reps-account-opening-cards-design.md`

## Intent

The account-opening cards are the rep's job after a PK, so they are what a rep
sees on opening the app. A rep who does not know what a card asks for reads it
in the app, in Bianca's words, without asking anyone.

## What changes

1. **Home (`/`) by role**
   - rep, support: the cards screen (what `/reps` shows them today: heading,
     dealers, cards, next step, "Quotes on the platform").
   - admin, manager: unchanged (the team home).
   - wall-only: unchanged (never reaches `/`).
2. **Today (`/today`)**: the rep's present Home (the day: search, visits,
   routine, action items, open quotes), moved whole. Nothing in it is removed
   or redrawn. The Home tab stays lit on `/today`.
3. **Two links in the head of the cards screen**, words with the yellow stroke,
   44px tall: `Today` (rep and support only, on `/`) and `How this works`
   (everyone, on `/` and on `/reps`).
4. **Help (`/help`)**: one static page, phone first, copy below. Any signed-in
   member of the app may read it. A back link returns to where the person
   came from (`/` for rep and support, `/reps` for the desk).

## Who sees what

No new read path and no new policy. The cards screen calls the same
`opening_board` / `opening_summary` functions as `/reps`:

- a rep gets their own dealers and nothing else, no names row;
- a support member gets the names of the reps they support and their boards,
  and may tick, untick and set dates there; no "Everyone" for people outside
  their support, no "No rep yet";
- "Give to…" and "No rep yet" stay with admin and manager, on `/reps`.

A test must prove that a rep's Home asks for no other rep's board and renders
no names row.

## Approaches

- **A. Home renders the cards screen; the day moves to `/today`** (chosen by
  Andre). One shared screen component used by `/` and `/reps`.
- B. Cards on top of the day on one page: nothing moves, but on a phone the day
  ends up four screens down and the page loads both.
- C. Cards only, day removed: drops a screen leadership validated.

## Constraints

- The cards need the network. The old Home worked with no signal; that screen
  is now `/today`, and the `Today` link must work offline. With no signal, Home
  shows the cards' own offline line and the `Today` link.
- UI copy in English; never the word "onboarding"; words in `--font-text`,
  figures and eyebrows in `--font-fig`; no native select; tokens from
  `globals.css`.
- `/reps` keeps working for every role exactly as today.
- Links that today point a rep to `/` meaning "the day" (the back link on
  `/my-work`) point to `/today`.

## Left to the builder

File names, how the shared screen is extracted from `src/app/reps/page.tsx`,
the layout of the help page inside the existing type scale.

## Help page copy (to be corrected by Bianca)

Title: **After a PK**
Lead: A PK session is just the beginning. After every PK the work has three
parts: the dealer, the distributor and marketing. Each part is a card. Every
dealer you gave a PK to gets the three cards.

**1 · Dealer — within 24 hours of the PK**

At the PK, identify two people:

- **The decision maker**: the owner, GM, branch manager or sales manager. The
  person who is in charge of purchasing, or can influence it. If they were not
  at the PK, ask our distribution partner who we need to convince.
- **The legend**: the person who will take the lead and drive Maximo sales.
  The one we want and need pushing for it.

Then send two e-mails:

- **To the decision maker**: reinforce the 4 steps of the Maximo program:
  everyday product, display, stock, product champion.
- **To the legend**: keep the relationship going. Schedule a visit, schedule a
  PK with their builders, keep in touch, ask about future projects.

**2 · Distributor — at the end of the week, or after a blitz**

E-mail the distributor's sales rep and their manager. For each dealer you
visited, say where the account stands and what the next steps are.

**3 · Marketing**

- Register the dealer in the dealer portal.
- Once the dealer says yes to the program, turn on marketing support. If they
  need more before they order, schedule a meeting to present our marketing
  tools.

**The rule**

Never leave a PK without a next step. When the three cards are done, the app
asks you for one, with a date.

**How the cards work**

- Tick a step when it is done. Your name and the day stay beside it.
- **Auto** means the app ticked it for you: a contact marked Decision maker
  ticks the first step, a contact marked Champion ticks the legend. If it is
  wrong, untick it; the app will not tick it again for the same reason.
- The two e-mails to the dealer are due 24 hours after the PK. They also show
  in your Tasks; done in one place is done in the other.
- "Set a date" moves a step that has to wait.
- A dealer is **Opened** when every step is ticked.

Not in the page yet, waiting on Bianca: the e-mail templates, and her two notes
on the SOP (copy the distributor on the dealer e-mails; add Eric to the e-mails).
