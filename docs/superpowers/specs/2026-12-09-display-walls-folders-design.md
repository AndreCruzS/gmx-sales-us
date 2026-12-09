# Display Walls — folders in the drawers

**Date:** 2026-12-09
**Source:** Andre, in the chat, 9 December: "when a folder comes in we cannot
simply take the files and list them; the folders must stay organised, each
with its name, so people can work with them like a mini explorer", and then:
"let them create folders and organise the files in folders inside the system
too".
**Builds on:** the module after Delivery 3 (branch `walls-flow-steps`, PR #20):
the drawers of `src/lib/walls/files.ts`, the upload of
`src/components/walls/wall-upload.tsx`, the grid of `wall-file-grid.tsx`,
"Download all" (`wall-download-all.tsx`, `zip.ts`), and `wall_files` with its
functions (`wall_file_add`, `wall_file_remove`, `wall_file_move`).

## Why

Since 5 December a drawer takes a whole folder: every file in it and in the
folders inside it goes up, and they land side by side. The comment in the code
says it in so many words: "the drawer itself has no folders". That was a call
made here, and it is wrong. The people who make the files (Design with its
renderings, Marketing with its sheets) keep them in folders by room, by option,
by round; the names of those folders are part of the work. Flattened, forty
files called `View 1.png` to `View 8.png` five times over say nothing.

And the organising does not end on the computer: files arrive one at a time
over weeks, so people need to make a folder in the module and put things in it.

Production today (read 9 Dec): 138 documents in all, the fullest drawer holds
11. So nothing is hurting yet; this is for the projects that are coming, and
nothing that exists needs converting.

## Goals

- A folder handed over arrives as a folder: its name, and the folders inside
  it with theirs.
- In the module, whoever may add to a drawer may make a folder, name it again,
  move documents and folders into and out of it, and take a folder away.
- A drawer is walked like a small explorer: where am I, folders first, then
  the documents; one tap in, one tap back.
- What comes out matches what is seen: a folder, a selection or a whole drawer
  downloads as one zip with the same folders inside.
- It works on a phone for everything but handing over a folder from disk (a
  phone has none to hand over).

## Non-goals

- Folders across drawers. A drawer belongs to a step and to the people of that
  step; a folder lives inside ONE drawer and nothing moves between drawers
  (Marketing's initial/final pair keeps its own move, as today).
- Folders for the photos of a surface (they are shown on their surface) and
  for the artwork put on a sign piece (shown on its piece).
- Putting back the folders of what was already uploaded flat: where each file
  sat was never kept.
- Search inside a drawer, sharing a folder with somebody outside, syncing with
  Google Drive.
- Dropping files from the desktop onto the page. There is no drop zone today;
  the two buttons stay the way in.

## Anti-goals — it has failed if any of these is true

- A document is out of sight because it is in a folder: the drawer's number,
  a step's "what is missing" word, the rounds of approval and what Marketing's
  steps show must count and show every document at any depth.
- ~~Taking a folder away takes a document away.~~ Reversed the same day by the
  person who uses it: see "Take a folder away" below.
- Somebody who may not add to a drawer can rearrange it, or a finished
  project's drawers can be rearranged.
- A zip that opens with different folders than the screen showed.
- The grid the team already uses looks different on a drawer with no folder.

## Approaches

**A. Folders are rows.** A table of folders (wall, drawer, parent, name) and
each document says which folder it is in. Naming a folder again or moving it
touches one row; a folder exists with nothing in it. Costs a few rules the
database must hold: no two folders with the same name side by side, no folder
inside itself, a limit on depth.

**B. A path written on each file** ("Lobby/Option A"), plus a second list for
folders that are empty. Reads simply, but naming a folder again rewrites every
row under it, and "which folders exist" has two answers that can disagree.

**C. A path on each file and nothing else.** A folder exists while something is
in it. Ruled out by "let them create folders": a new folder is empty.

**Chosen: A.** Andre spoke of what people do, not of how it is kept, so this
call is made here: organising is naming and moving, and A makes both one small
change that cannot half-happen.

## What a folder is

- A folder belongs to one project and one drawer, and sits at the top of the
  drawer or inside another folder of the same drawer.
- Every drawer has folders except Surface photos. A photo of a surface and an
  artwork that is on a sign piece are in no folder; an artwork put on a piece
  leaves the folder it was in.
- A document is in one folder or at the top of its drawer, and all its
  versions are there with it: a new version never changes where the document
  is.
- **Names.** 1 to 80 characters after trimming; no `/`, no `\`, no control
  characters; not `.` or `..`. Two folders side by side cannot have the same
  name, whatever the capitals. Two DOCUMENTS with the same name in one folder
  are allowed, as they are today in a drawer.
- **Depth.** Ten levels. A folder from disk that goes deeper is refused before
  anything goes up, and the sentence says how deep it goes and what the limit
  is.
- **Order.** Folders first, by name ("2" before "10"); then the documents in
  the order each first arrived, as today.

## Handing over a folder

"Add a folder" stays where it is, on a computer only.

- The folder chosen becomes a folder in the place being looked at (the top of
  the drawer, or the folder that is open), and the folders inside it become
  folders inside it, with their names.
- If a folder of that name is already there, the two are **merged**: what
  comes in goes into the one that exists, level by level. A file whose name is
  already in that folder arrives as another document beside it. It does not
  become a new version by itself: a new version is still made from the
  document, on purpose.
- Only folders that receive a file are made (with the folders above them). A
  folder that held nothing the drawer takes is not made.
- What the drawer does not take is still said by name, now with the folder it
  was in ("Left out: Lobby/Plan.dwg, …"). See "Kinds of file" below.
- Files go up one at a time as today, each into its folder; one that fails
  does not stop the next and its reason stays on screen. If every file of a
  folder fails, the folder stays, empty: it is in sight and one tap removes it.
- "Add files" (and "Add photos") puts the files in the place being looked at.

## Organising

All of this is for whoever may add to the drawer, on a project and step that
is not locked (the same right and the same lock as "Add files").

- **New folder** in the place being looked at. A name is asked for; the folder
  appears, empty.
- **Rename** a folder.
- **Move** documents and folders to another place in the same drawer: the top,
  or any folder. Two ways:
  - "Move to…", which opens the drawer's folders as an indented list to pick
    from. This is the way on a phone and with the keyboard.
  - on a computer, dragging onto a folder or onto a name in the path line.
  A folder cannot go into itself or into a folder under it. If the place
  already has a folder of that name the move is refused and says so (no silent
  merge when moving; merging is only for what comes from disk).
- **Select.** A drawer has a "Select" mode: tick documents and folders, then
  "Move to…" or "Download". Leaving the mode clears the ticks. A single
  document can also be moved from its own view, beside Download.
- **Take a folder away.** It goes WITH everything in it: the folders inside
  it and every document in them. (First built the other way — its contents
  moved up one level — and corrected on 9 Dec by Alex Mattos, the day it went
  live: he removed a folder handed to the wrong drawer and its five pictures
  stayed behind to be removed one by one, which read to him as the files being
  duplicated.) An empty folder goes at once. One with something in it asks
  first: "Remove the folder ‘Option A’ and everything in it? The 12 documents
  and 2 folders in it are removed for good and cannot be brought back. To keep
  something, move it out first." Whoever may remove each of the files may
  remove the folder: the drawer's people and admins any folder, anybody else
  only one holding nothing but what they added. One line in the history, with
  the names of what went.
- Removing a document is unchanged: from the document, one at a time, by whoever
  may (its own always, any by the drawer's people).

## Walking a drawer

A drawer with no folder looks exactly as it does today, plus one quiet "New
folder" beside the upload buttons for whoever may add. "Select" and the choice
between grid and list appear only once the drawer has a folder.

With folders:

```
RENDERINGS  14                                        Select · Download all
Renderings › Lobby › Option A
┌──────────┐ ┌──────────┐ ┌──────┐ ┌──────┐ ┌──────┐
│ ▢ Day    │ │ ▢ Night  │ │ img  │ │ img  │ │ PDF  │
│ 4        │ │ 2        │ │      │ │   v2 │ │      │
└──────────┘ └──────────┘ └──────┘ └──────┘ └──────┘
[Add files] [Add a folder] [New folder]
```

- **The path line** shows only when the drawer has a folder. Each name in it
  is a way back; the first is the drawer.
- **A folder** is a tile with its name and how many documents it holds, at any
  depth. One tap opens it. Its own actions (Rename, Move to…, Remove,
  Download folder) are on the path line of the folder that is OPEN, not behind
  a control on the tile: no floating menu to be cut off on a phone, at the
  cost of one tap to open the folder first (a call made while building).
- **The drawer's number** stays the count of every document in the drawer, at
  any depth. "Download all" stays the whole drawer.
- **Two ways of seeing**, chosen per person and remembered in the browser:
  the grid (today's, the default) and a list: name, kind of file, size,
  version, who added it and when; folders first. The list is what makes names
  readable when a folder holds forty pictures; the grid stays for looking.
- **A document's own view** goes to the one before and after among the
  documents of the folder that is open.
- Which folder is open is the page's own memory: coming back to the project
  opens every drawer at its top.
- **Phone (390).** The same. The path line scrolls sideways if it is long;
  "Add a folder" is not shown; moving is by "Move to…".

## Coming out

- "Download all" on a drawer, "Download" on a folder, and "Download" on a
  selection each give one zip. Inside, the folders are the ones on screen;
  for a folder, the zip opens on that folder's contents and is named after it.
- Each document goes as its current version, under its own name; names that
  come twice in one folder are numbered as today; what a Windows name cannot
  hold is taken out of folder names the same way as out of file names.
- Empty folders are not in the zip.
- The 2 GB limit for one download stays and is checked on what was asked for.
- One document needs no zip, as today.

## Everywhere else a document shows

- The read-only lists (what was sent for approval, the approved renderings and
  drawings on Marketing's steps, the take-off's files on step 6) are not
  walked: they are for looking and taking away. Their documents are shown in
  one pass, GROUPED under the folder each is in, the folder's path as a small
  heading ("Lobby › Option A"); documents at the top of the drawer come first,
  with no heading. A list with no document in a folder looks as it does today.
  Their "Download all" gives the same folders inside the zip.
- A round of approval also keeps WHERE each rendering was when it was sent.
  The round's list of names and the e-mail that tells the next person say it
  ("Lobby / Option A / View 1.png"). Moving a rendering afterwards changes
  nothing about what was sent or approved; a round's files are grouped by the
  folders as they were sent. Rounds recorded before this have no folder to
  say and read as they do now.
- Moving a sheet between Marketing's initial and final drawers puts it at the
  TOP of the drawer it goes to; its folder stays behind. The history line says
  the drawer, as today.
- A surface's "Add a folder" and a sign piece's keep doing what they do today:
  the files land side by side on that surface or piece.
- "Files", the list of every drawer of a project, shows each drawer as it is
  under its step, folders included.
- The word before completing a step counts documents wherever they are.

## History

One line for each thing a person did, on the drawer's step:

- "created the folder ‘Option A’ in Renderings › Lobby"
- "renamed the folder ‘Opt A’ to ‘Option A’ in Renderings"
- "moved 6 documents and 1 folder to Renderings › Lobby" (one line a move,
  however many were ticked; a single document is named)
- "removed the folder ‘Old’ from Renderings; its 3 documents moved up"
- A file added to a folder says so: "added ‘View 1.png’ to Renderings › Lobby".

A folder handed over still writes one line a file, as today. These lines count
as a change for the list's "last change".

## Kinds of file — built in (Andre, 9 Dec: "do we have a solution for the working files?")

The bucket takes pictures (JPEG, PNG, WebP, HEIC), PDF, Excel and CSV, and
nothing else; a drawer of photos takes pictures only. So a folder from Design
holding `.dwg`, `.skp`, `.ai` or `.psd` arrives without them, and the screen
names what was left out. With folders that gap shows more: the folder in the
module is not the folder on the disk.

**Built into this delivery**, to be taken out before publishing if Andre says
no: the working formats (`.dwg .dxf .skp .ai .psd .eps .indd
.docx .pptx .zip`) go into the document drawers as files with no preview: a
tile with the extension and the name, Download only, 50 MB each as now. The
guard becomes the list of extensions, held by the database, because a browser
gives those files no type.

## What changes underneath

- A new table of folders (organisation, project, drawer, parent, name, who,
  when), readable by members of the module like the files are; written only
  through functions.
- `wall_files` gains the folder a document is in; every version of a document
  carries the same one. Removing a folder's row never removes a file's.
- `wall_file_add` takes the folder as one more, optional, argument. An older
  client that does not send it keeps working and its files land at the top, so
  **the migration can go in before the deploy**. The function with the old
  list of arguments is dropped in the same migration and replaced, not kept
  beside the new one: two of them would make an older client's call ambiguous.
- What a round keeps of each file gains the path it was at
  (`wall_approval_send`, and an answer recorded with no round waiting).
- A file's folder is always a folder of its own project and drawer: the
  database holds that, and the Marketing move clears the folder.
- New functions: make a folder; make the folders of a path if they are not
  there and say which is the last (for a folder handed over); rename; move a
  set of documents and folders; remove a folder. Each checks the same right
  and the same lock as adding a file, and that everything named is in the same
  project and drawer.
- `wall_detail` hands the folders over with the files.
- Tying an artwork to a sign piece clears its folder.
- Deleting a project takes its folders with it.

## Calls made here, for Andre to check

1. Folders live inside one drawer; nothing moves between drawers.
2. No folders on a surface's photos or on a piece's artwork.
3. A folder that comes in with the name of one already there is merged into
   it; a file with a name already there arrives as a second document, never as
   a new version by itself.
4. A folder that held nothing the drawer takes is not made.
5. ~~Taking a folder away never removes what is in it.~~ It removes what is in
   it, after a question that says how much (Alex, 9 Dec).
6. Whoever may add to a drawer may organise it (make, rename, move, remove a
   folder). No separate right.
7. A "Select" mode for moving or downloading several at once. Removing stays
   one at a time.
8. A list view beside the grid, remembered per person in the browser. The grid
   stays the default and unchanged where there is no folder.
9. Ten levels deep at most; names up to 80 characters.
10. Moving onto a place that has a folder of the same name is refused, not
    merged.
11. The read-only lists are not walked: their documents are grouped under a
    heading with the folder's path, and their zip carries the folders.
14. A round of approval keeps where each rendering was when it was sent, and
    says it in its list and in the e-mail.
15. A sheet moved between Marketing's two drawers lands at the top of the
    other one.
16. "Select" and the grid/list choice show only on a drawer that has a folder.
17. In "Additional documents" every member of the module may add today, so
    every member may organise its folders too (only admins remove other
    people's files there, and that does not change).
12. Dropping from the desktop onto the page is left out.
13. What was already uploaded stays at the top of its drawer.

## Rolling out

Additive: a new table, a new column that may be empty, one function with one
more optional argument. No existing project changes. It is a fourth delivery
on top of the three that wait (PRs #17, #19, #20): its migration is applied by
hand with the others' rules (rehearsed on production with nothing kept, then
applied, then the deploy).

## Left to the builder

- Table, column and function names; how the depth and "not inside itself"
  rules are held (trigger or inside the functions).
- The look of a folder tile, the "more" control, the picker of "Move to…" and
  the list view, inside the module's existing styles (words in the text face,
  figures in `--font-fig`, no native `<select>`).
- How dragging is done, as long as "Move to…" does everything dragging does.
- Whether the open folder survives a reload of the page.
- How the zip is built for many files (today it is built in the browser's
  memory).
