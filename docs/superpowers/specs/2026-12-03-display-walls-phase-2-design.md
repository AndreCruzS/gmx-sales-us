# Display Walls, phase 2 — each step's own fields and documents

**Date:** 2026-12-03
**Builds on:** `2026-12-02-display-walls-phase-1-design.md` (the eight steps, the
teams, the `wall_*` functions, the wall-only login). Read that first.
**Reference:** the Apps Script prototype "Display Wall Projects" (all seven tabs
read on 2026-12-03) and its sheet (21 live walls, exported the same day).
**Decided by Andre, 2026-12-03:** keep the eight steps exactly as they are
("como a Gabi nos pediu e como temos agora, está ótimo"); what is missing is
that "hoje todos são iguais no nosso e não devem ser" — every step shows the
same panel. He confirmed the map below, the two additions, "warn, never block",
and the four take-off approval lines with one "ok".

**Added 2026-12-03, asked by Gabi (Gabriela):** a NINTH step, **Production**
(key `production`, team Marketing / Production), between Plaques & Signage and
Shipping & Delivery: "as peças estão sendo produzidas pelo nosso time, pintando
ou cortando… só pra marcar o step que acho que seria o mais demorado, só pra
gente controlar." It has no field and no document: it is there to be timed.
Wherever this document says "step 7" and "step 8" it means Shipping & Delivery
and Installation, BY KEY; their numbers are now 8 and 9. Migration
`20261203130000_wall_production_step.sql`. Also asked the same day, not designed
yet: an alert to the people involved when the shipping step is completed
(notifications are a non-goal below; this would lift that for one event).

**Built the same day:** a step's own deadline (`wall_steps.due_date`), Milling
and Painting inside Production (`wall_services`, the orders system's own keys
and statuses), and THE SHIPPING ALERT: when the shipping step is completed, an
e-mail goes to the project's sales rep, its owner and whoever has Installation,
from a shared Google Workspace mailbox over SMTP (`nodemailer`; Andre's choice).
It is sent by `POST /api/walls/shipping-alert`, once per completion, recorded as
a `shipping_alert` event, and can be sent again from the step when it did not
go. The mailbox and its app password are environment variables set by Andre
(`EMAIL_USER`, `EMAIL_PASS`, optional `EMAIL_FROM`, `EMAIL_HOST`,
`EMAIL_PORT`; renamed 2026-12-07 to the names Andre set); until they exist the route answers "Mail is not set
up yet" and nothing is sent. No address reaches the browser.

## Intent

A step in phase 1 is a status and a clock. The team doing the step still keeps
its real material — measures, renderings, the take-off, the sign list, the
freight data, the photos — in the prototype and in Drive. Phase 2 gives each
step the fields and the documents that step produces, so the wall's page is
where the work is and the prototype can be frozen.

## Goals

- Each of the eight steps has its own section on the wall's page, with the
  fields and documents of the table below and nothing else.
- Documents live in a private Supabase Storage bucket, uploaded straight from
  the browser, each filed under the step that produces it. One "Files" view
  shows every document of the wall.
- Surface measures are three numbers, not a sentence.
- Every change to a step's data is a line in the wall's history, with the
  person.
- Completing a step with something missing says what is missing and goes on.
- The 21 walls' step material is brought over from the prototype.

## The map (confirmed)

| Step (key, team) | Fields | Documents |
|---|---|---|
| 1 General & Intake (`general`, Sales) | what phase 1 has + **Request notes** (new, free text) | — |
| 2 Surfaces & Measurements (`measurements`, Architecture) | per surface: name, kind (Wall, Counter, Facade, custom), width, height, depth (inches; depth optional), site notes | surface photos (per surface); technical drawings & sketches |
| 3 Photos & Renderings (`renderings`, Design) | **Dealer response** (new): not sent, sent, approved, changes requested | proposed renderings; before-installation photos |
| 4 Marketing (`marketing`, Marketing) | — | marketing material (brochures, flyers, spec PDFs, print-ready files) |
| 5 Take-Off (`takeoff`, Technical / Ops) | status: Revising or Approved; approval lines | take-off files (PDF, images, Excel) |
| 6 Plaques & Signage (`signage`, Marketing / Production) | per piece: store/section label, render number, type, size, content & specs, arrival status | the artwork of each piece |
| 7 Shipping & Delivery (`shipping`, Logistics) | recipient, street, city, state, ZIP, contact name, phone, e-mail, receiving hours, carrier, BOL number, tracking number, date shipped, delivery date, special instructions, distributor | pallet photos, freight labels, signed BOL |
| 8 Installation (`installation`, Installation) | installation date, installed by | during-installation photos; completed-display photos |

Wall-level, outside the steps: comments and history (phase 1), plus
"additional documents".

What the prototype has and phase 2 drops: the "Google Drive folder link" fields
(files are in the bucket), the free-text "Quick Dimensions", the Distributor
field in the general data (never filled in 21 walls; it moves to step 7), the
hand-filled seven-row sign-off tracker and the second "pipeline stage".

## Non-goals

Gallery, kanban, TV board, metrics, admin screens for the lists (phase 3). A
link for the dealer to approve a rendering himself. Notifications. Previews or
thumbnails of PDFs. Sign sizes as numbers (they stay text: "20ft x 1ft
2,9375in"). Offline. Any cost or money data.

## Anti-goals

- A generic form builder, or a step's data hidden in a JSON column.
- Blocking a step from being completed because a field is empty.
- A date or a name typed by hand where the system knows it (who uploaded, who
  ticked an approval, when).
- A file that passes through a Vercel function (bodies over 4.5 MB are refused)
  or through Supabase's paid image transformations.
- A file or a surface removed without a line in the history.
- Logic tied to a step's name or number: a step's data is tied to the step
  **key**.

## Approaches considered

1. **One configurable form per step**: field definitions as rows, values in a
   `jsonb` on `wall_steps`, one generic files table. Cheapest to extend.
   Rejected: Andre asked for measures "que recebe números para guardar os dados
   corretamente"; take-off lines and sign pieces are rows with their own life
   (ticked, arrived), counted on the page; and JSON values cannot be checked or
   logged field by field by the database.
2. **Typed tables per kind of thing, written through `wall_*` functions.**
   **Chosen.** It is phase 1's pattern: the function checks the caller, writes
   the row and the event in one transaction. Repeating things get a table
   (surfaces, files, take-off lines, sign pieces); things a wall has one of get
   columns on a one-row table (delivery, installation) or on `walls` (request
   notes, dealer response, take-off status).
3. **Keep documents in Google Drive and store links.** Rejected by Andre
   ("vamos usar o bucket da supabase"); the prototype's Drive is 66 loose
   folders with repeated names, and a link is not behind our login.

## Decisions

### Data

- `walls` gains `request_notes`, `rendering_status` (`not_sent` default, `sent`,
  `approved`, `changes_requested`) with `rendering_status_at/by`, and
  `takeoff_status` (`revising` default, `approved`) with `takeoff_status_at/by`.
- `wall_surfaces`: wall, position, name, kind, `width_in`, `height_in`,
  `depth_in` (numeric, > 0, nullable), notes. A wall starts with NO surface
  (the prototype created an empty "Main Wall" on every wall, so "1 area
  measured" meant nothing).
- `wall_files`: one table for every document. `kind` says which drawer:
  `surface_photo`, `drawing`, `rendering`, `before_photo`, `marketing`,
  `takeoff`, `signage_art`, `shipping`, `during_photo`, `completed_photo`,
  `additional`. Optional `surface_id` / `signage_item_id`. Stores the original's
  path, the light copy's and the thumbnail's paths (images only), file name,
  type, size, pixel size, who and when. A fixed table in the database maps
  kind → step key. A row is ONE VERSION of a document: `doc_id` groups the
  versions of the same document and `version_no` orders them (see Documents).
- `wall_takeoff_lines`: wall, position, action ("Approved by", "Sent to Produce
  by"; editable text), label (the team or role as people call it:
  "Architecture", "Operations", "Leadership", "Marketing"), the member expected
  to sign (optional), `checked_at`, `checked_by`. A wall's lines are created
  from `wall_takeoff_line_defaults` (per organisation) when its Take-Off step
  first starts. Lines can be added, edited and removed on a wall. The seeded
  defaults, in this order (the prototype's four):
  1. "Approved by" · Architecture · Keicy
  2. "Approved by" · Operations · Alexandra
  3. "Approved by" · Leadership · Gabi Fleitas
  4. "Sent to Produce by" · Marketing · Gabi Traya

  The names are who signs today; a default carries the member only once that
  person has a login.
- **A tick belongs to the take-off as it stands** (my call). A tick can be
  undone by who made it or by an admin, and that is logged. Setting the status
  back from Approved to Revising clears every tick in the same transaction and
  the event names whose approvals were cleared: an approval of a take-off that
  is being redone is stale. Adding or removing a take-off file does not touch
  the ticks.
- `wall_signage_types` (per organisation; seeded: Metal Plaque, New Cutout Sign,
  Credit Card Material Sign, Header / Banner, Floor Sticker, QR / Spec Sign) and
  `wall_signage_items`: wall, position, store label, render number, type, size
  (text), content, arrival status (`in_production` default, `not_arrived`,
  `arrived`, `arrived_with_error`, `shipped_to_client`). "Arrived" is arrival
  AT THE MIAMI WAREHOUSE from the printer, which happens before step 7 ships
  the pallet; `shipped_to_client` is the piece leaving Miami.
- `wall_deliveries` (one row per wall): the step-7 fields. The distributor is a
  DISTRIBUTOR BRANCH (`distributor_branches`: "Hardwoods Inc · Stockton" is
  where Golden State's pallet went), picked from a list and handed back by name
  through the read function. The picker's function returns id and
  "distributor · branch, city" only, and only to who may write step 7 (the
  Logistics team and admins). That is a deliberate, narrow widening of what a
  wall-only person can read: a name list, no figures (my call).
- `wall_installations` (one row per wall): `installed_on`, `installed_by` (text:
  a crew or a company, not always a member).
- Dates in steps 7 and 8 (shipped, delivery, installation) ARE typed: they
  happen outside the system.

### Who writes

- A step's fields and documents: the step's team, or a module admin — phase 1's
  rule for completing a step.
- Exception: the Sales team may also add surfaces (with all their fields) and
  surface photos, and edit or remove ONLY the ones they added themselves
  (`created_by` on surfaces and files); Architecture and admins edit all. In
  the prototype the photos and the brief arrive with the request, before
  anything is measured (five of the five "Location identified" walls with
  photos). My call.
- Additional documents: any module member.
- A take-off line is ticked by the member named on it, or by an admin; the
  system stamps who and when. An admin ticking for somebody is recorded as the
  admin.
- A step's data stays editable after the step is completed (take-offs get
  revised, photos arrive late). A finished or archived wall takes no edit, as in
  phase 1.
- Every write is a `wall_*` function (SECURITY DEFINER) that logs an event.
  Tables get SELECT for module members and no client write policy.

### Documents

- Bucket `walls`, private, 50 MB per file, types: JPEG, PNG, WebP, HEIC/HEIF,
  PDF, XLSX/XLS/CSV. Path `{org_id}/{wall_id}/{file_id}/original.{ext}`,
  `…/view.jpg` and `…/thumb.jpg`. Storage policy: module members, own organisation's prefix.
  (Measured in the prototype: renderings average 9 MB and reach 30 MB; take-off
  PDFs reach 25 MB; about 24 MB per wall.)
- Upload: the browser puts the file in the bucket, then calls
  `wall_file_add`, which checks the caller, the kind and the wall, and logs the
  event. An upload that fails halfway leaves at worst an orphan object, never a
  row without a file.
- Images get a light copy made IN THE BROWSER before upload (longest side about
  1600 px, JPEG) and screens show that; the original is kept for Design. HEIC
  is converted in the browser for the light copy and kept as HEIC as the
  original. If the browser cannot decode a file, it is stored without a light
  copy and shown as a named tile. Supabase's image transformation is never
  called, so its decoder limits do not apply.
- Besides the light copy, an image gets a THUMBNAIL made in the browser
  (longest side about 480 px, JPEG, `…/thumb.jpg`). Grids show the thumbnail;
  opening a document shows the light copy; the original is one tap further.
  (Added 2026-12-03 with Andre's "thumbnail view": a grid of twenty light
  copies is several MB on a phone on site.) A PDF or a spreadsheet stays a
  named tile; a preview of a PDF is still a non-goal.
- A file is opened or downloaded through a signed URL made by the member's own
  session.
- **Versions** (Andre, 2026-12-03: "we also need to version a file when this
  is needed to get updated but keeping the other version reachable"). A
  document can receive a new version: the new file goes in beside the old one,
  takes the next number, and becomes the one every list shows. Nothing is
  overwritten: each version keeps its own objects in the bucket and stays
  reachable from the document, with who added it and when. My calls:
  - A new version stays in the same drawer (kind) and, for a surface photo, on
    the same surface. Who may add to the drawer may add a version.
  - Lists, counts and the gaps on completion count DOCUMENTS, not versions. A
    document with more than one version carries its number ("v3").
  - Versions are removed one at a time, by who may remove the file; removing
    the newest makes the one before it current. Numbers are never reused or
    shifted, so "v2" in the history always means the same file.
  - The history says "added version 3 of …"; a removal names the version.
  - Approvals (the dealer's response in step 3, the take-off lines in step 5)
    will record the version they were given on and say so when a newer one
    exists ("approved on v2 · v3 added since"). A new version does not clear
    an approval by itself. This lands with those steps' plans.
  - The prototype has no versions: everything imported is version 1.
- Removing a file: the function deletes the row and logs `file_removed` with the
  name; the object is removed after.

### Completing a step

- Never blocked. When the step has gaps, the confirmation lists them and the
  `step_completed` event carries them, so the history reads "completed Take-Off
  — not approved". The whole list (my call; one pure function, tested):

  | Step | A gap is |
  |---|---|
  | 1 | no request notes; no target deadline |
  | 2 | no surface; a surface without width or height; a surface without a photo |
  | 3 | no rendering; dealer response other than `approved` |
  | 4 | no marketing file |
  | 5 | no take-off file; status not `approved`; any line unticked |
  | 6 | no piece; a piece whose status is `in_production`, `not_arrived` or `arrived_with_error` |
  | 7 | no recipient or street; no carrier; neither BOL nor tracking number; no date shipped |
  | 8 | no installation date; no completed-display photo |

### Screens

- The step panel on the wall's page shows that step's section instead of the
  "not in this version" note. All eight sections live on the wall's page; none
  is an off-canvas (Andre: "não precisa ser um off-canvas"). A section is read
  by every member and edited by who may write it.
- A "Files" view on the wall's page lists every document grouped by step, and
  holds "additional documents".
- Upload is one button per drawer ("Add photos", "Add files"), several files at
  once; on a phone it opens the camera or the gallery.
- Step 6 shows its counters (pieces, arrived, not arrived, with an error); step
  5 shows status and how many lines are ticked.
- Phone first for steps 2 and 8 (photos are taken on site); desk first for 5, 6
  and 7.

### Bringing the prototype over

The one-off `supabase/oneoff/2026-12-03-import-display-walls.py` (walls and
step positions, already written) grows to carry: areas → surfaces (the free-text
dimensions go into the surface's notes untouched; nobody guesses a number),
files by the Drive ids in the sheet's JSON (never by folder name; duplicates
dropped), take-off status, lines and files, sign pieces, delivery,
installation. Copying the Drive files (about 165 files, 0.5 GB) needs Andre's
word before it runs.

- The export of 2026-12-03 is kept, git-ignored, at
  `.superpowers/walls-prototype-export/display-wall-projects-2026-12-03.xlsx`
  in the main checkout. Tab `Projects`, one row per wall; the columns the
  import reads and their JSON shapes:
  - `Measurements JSON`: `{areas: [{name, dimensions, notes, driveUrl, files: [FILE]}]}`
  - `Media JSON`: `{before|during|completed|drawings|renderings|marketingPdfs|takeoffs: {driveUrl, files: [FILE]}}`
    → kinds `before_photo`, `during_photo`, `completed_photo`, `drawing`,
    `rendering`, `marketing`, `takeoff`
  - `TakeOff JSON`: `{status: "Revising"|"Approved", files: [FILE], checklist: [{prefix, team, person, checked, date}], approvedBy, approvedDate}`
  - `SignageTable JSON`: `{items: [{storeLabel, renderNumber, plaqueType, size, content, miamiStatus, photoUrl, photoThumb}], plaqueTypes: [], miamiStatuses: []}`
  - `Delivery JSON`: `{recipient, street, city, state, zip, contactName, contactPhone, contactEmail, hours, carrier, bol, tracking, shipDate, estDelivery, instructions, palletFiles: [FILE], palletDriveUrl}`
  - `Installation JSON`: `{date, by}`
  - `FILE` = `{id (the Drive file id), name, url, thumbUrl, isImage, category, uploadedAt}`
- An imported tick keeps the prototype's person and date in the event's params
  and `checked_by` empty: nobody ticked it here.
- Files are fetched by this session through the Drive connector (the script
  cannot sign in to Drive), saved locally, then uploaded; the import makes the
  light copy itself, to the same size as the browser's, so imported photos are
  not left as named tiles. How the upload reaches the production bucket is
  settled when that task is planned, with Andre.

## Order of building

Each is usable on its own: (0) bucket, `wall_files`, the upload control, the
Files view; (1) step 2; (2) step 3; (3) step 5; (4) step 6; (5) step 7;
(6) step 8; (7) step 4, step 1's request notes, the gaps on completion;
(8) the import.

## Left to the builder

Component structure and class names; the wording of event lines and gap
notes; the library that decodes HEIC in the browser; the exact size and quality
of the light copy; whether a section saves on blur or with a button (phase 1
saves general fields on blur).

## Open, not blocking

- Logins for the four take-off approvers (Keicy, Alexandra, Gabi Fleitas, Gabi
  Traya). Until they exist a line carries only its label and an admin ticks it.
- Real SLA days per step. The prototype's sheet has days per STAGE (7, 10, 5, 7,
  10, 5, 10, 4, 7, 5, 14, 5); mapping them to the eight steps is Gabriela's call.
- The prototype's notes show broken accents in the export; check the sheet
  itself before importing text.
