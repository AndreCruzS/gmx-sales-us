# Display Walls: every print order in one list

Approved by Andre on 26 Dec 2026, on a drawing made with December's orders, in two deliveries.

## Why

Marketing follows the printer in a spreadsheet, because an order is seen only inside its project. On 26 Dec five December orders were past their day and nobody was told by the app. In the sheet, 3 of December's 12 orders belong to no project, and other months have postcards, brochures and sample boxes.

## Approaches

1. **Only the orders of projects**: small, but the sheet has to be kept for the rest.
2. **Everything at once**: replaces the sheet, but she waits longer to see anything.
3. **Two deliveries** (chosen): the list first, then the orders of no project.

## First delivery: the list

- `/walls/orders`, "Print orders". Reached by a button beside People on the projects list, and by a third tab on the phone. (The drawing showed the module's sidebar, which has been off since 4 Dec by Andre's choice: it stays off.)
- For step 6's team and the module's admins, because it shows prices. The database already answers `wall_orders` to those alone; no migration.
- Figures that filter: All, Not arrived, Past its day, Awaiting quote, Arrived. They count inside the month and the kind chosen. A month is the month the order was sent; the page opens on every month, so that what is late from last month is not hidden.
- One line an order: project, code, kind, pieces, its name; sent; quote number (opens the PDF when there is one); ready day and how far; price; "It arrived".
- What needs a hand comes first: past its day (oldest first), awaiting its quote, not sent, on its way, then what arrived (newest first).
- "It arrived" says today, and can be undone from the line that says so. Another day is said in the project.
- The project's name opens the project on step 6 (`?step=signage`).
- A finished project takes no edit: its order that never said it arrived is called "Project finished" and is not late. Archived projects are not listed.
- At the foot: how many orders are shown, what they add up to, how many have no price.
- "Rush" and "Send to" of the sheet are left out.

## Second delivery: orders of no project

"New order" on the same page: what it is, how many, sent on. From then on it lives like the others. It changes the table (an order without a project) and gets its own migration and tests.

## Data brought from the sheet

Three December orders that have a project and were missing: Delight Decking 697350 and 857471 (DW-018), Montana 196721 (DW-022). The sheet does not say the day an order arrived, so arrivals are not brought: Marketing presses "It arrived".
