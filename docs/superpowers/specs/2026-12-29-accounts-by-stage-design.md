# Accounts, read by stage

**Asked by** Bianca (meeting of 2026-12-29, 00:48): the page shows only who supplies whom and "não serve para nada". She wants it closer to the Display Walls list, saying which stage each account is in, and her reps to see the accounts that looked like taking off and stopped. Andre approved the drawing the same day ("Segue").

## What it is
- `/accounts` is the book of dealers, one line each: name and place, stage (Connect, Develop, Retain), rep, last movement, days quiet. The quietest first; dealers with nothing recorded come last and have a figure of their own.
- The figures on top (All, Connect, Develop, Retain, Nothing recorded) are the quickest filter. Then rep, region, tier, order and search.
- Distributors, and the few accounts that are neither, have their own tab with today's list. Contacts stays the third tab. The "Quiet" and "No captain" filters go.
- A rep reads the same page with their own accounts and no Rep column. The tier is for admins only, as on Dealers.

## Rules
- Stage, movement and "stopped" come from `lib/openings` (the rep's Home and the agent use the same), so the pages cannot disagree.
- With no signal the page falls back to the names saved on the device, and says so.

## Approaches weighed
- **A list like Display Walls** (chosen): what she pointed at; 174 dealers can be sorted and compared.
- Three columns by stage: 95 dealers in one column say little, and the days quiet are lost.
- Dropping the page, since the rep's Home has the stages: admins have no Home of dealers, and Home shows what to do, not the whole book.

## Not now
- The account's own page. It needs work too, separately.
