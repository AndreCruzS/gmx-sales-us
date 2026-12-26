# Display Walls step 6: the printer's quote, kept private and read

Approved by Andre on 26 Dec 2026, on a mockup of five moments.

## Why

A quote's number, day and price are typed from a PDF, and there is no place for the PDF: the Print order drawer is read by the whole module, outsiders included, and a quote shows its price.

## What the printer's papers are

- Two papers of the same printer: "Quotation 14316" (text) and "Invoice 83345" (number as text, amounts as drawings).
- The price Marketing keeps is the TOTAL, tax included.
- The pickup day is often wrong: 14317, 14318, 14319, 83348 and 83349 (five of the eight seen) print a pickup BEFORE their own date.
- One paper may cover two orders. 83345 names PO 226081 (metal, 69.16) and PO 814714 (black, 626.58); with 7% tax they are the 74.00 and 670.44 of Marketing's sheet.

## What it does

- An order that was sent has "Add the quote's PDF". The PDF goes to a private place, is read, and what was read is shown to be checked. NOTHING is saved until somebody presses Save. Cancel takes the PDF back.
- A pickup day before the paper's own date, or before the day the order was sent, is left empty and says why.
- A total that is not subtotal + shipping + postage + tax is left empty and says why.
- "It also covers another order": the project's sent orders are ticked, each with its own price; the page says how much of the total is left to say. When the paper names each PO's lines, each PO's part (its lines and its share of the rest) is shown, and put on the order of its kind when only one can be meant.
- When the paper cannot be read, the same form opens empty and the PDF is still kept.
- Saved: "Open the quote" and "Replace the PDF" on every order it covers. Typing by hand stays as it was.
- Only who sees a price (step 6's team, who is with the step, the module's admins) reads the PDF or can tell that there is one. The history says the number and the day, as it did.
- An order emptied of number, day and price lets go of its PDF.

## Approaches

1. **One reader for both papers** (chosen): the vision model the app uses for business cards, checked by arithmetic and by a person. The PDF passes through the same AI service; about a cent a paper. Tested on 83345, 83348 and 83349: everything right in every reading that was answered.
2. Read the text papers in the browser, type the others: free, half the papers.
3. The private place alone: everything is still typed.

## How

- `wall_quotes` (one PDF, one or more orders) and `wall_orders.quote_id`; bucket `wall-quotes` (PDF, 10 MB), its objects at `<org>/<wall>/<uuid>.pdf`, policies on `private.wall_sees_price`.
- `wall_quote_save` writes the paper and its orders in one go, each order through `wall_order_save`, so its rules and its history are the same.
- `POST /api/walls/quote-read` downloads the PDF with the caller's own session, so storage decides who may, and answers what is printed. It writes nothing.
- `lib/walls/quote.ts` holds the checks and the parts by PO, with tests.
- A PDF that was replaced is kept, pointed at by no order.

## Not in this delivery

Matching a paper to an order by its PO (it is dropped on the order itself); a list of orders across projects.
