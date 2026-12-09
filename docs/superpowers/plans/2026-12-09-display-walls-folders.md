# Display Walls — folders in the drawers: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A drawer keeps folders: one handed over arrives with its names, people make, rename, move and remove folders in the module, a drawer is walked like a small explorer, and what is downloaded has the same folders. The document drawers also take the working formats, download only.

**Architecture:** Folders are rows (`wall_folders`: project, drawer, parent, name). A DOCUMENT says which folder it is in, on its one row of `wall_documents`, so every version is there with it. Every write goes through a security-definer function holding the same right and lock as adding a file. On the screens the tree is worked out from `detail.folders` + `detail.files` by pure functions (`src/lib/walls/folders.ts`); a drawer keeps which folder is open in its own state.

**Tech Stack:** Postgres (pgTAP), Next.js 16, vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-display-walls-folders-design.md`

## Global Constraints

- Everything in the plans of Deliveries 1 to 3 still holds: copy in English, `ChipSelect` only (no native `<select>`), words in the text face and figures in `--font-fig`, a table has RLS, never `db reset` or `db push`, the clean scratch stack is the judge, nothing applied to production or merged without Andre's word.
- Branch `walls-folders`, cut from `walls-flow-steps` (PR #20). Migration `20261211100000_wall_folders.sql`, test file `67_walls_folders.test.sql`.
- Additive: an older client (12 arguments to `wall_file_add`, no folders) keeps working.
- A drawer with no folder looks as it does today, plus "New folder".
- Names: 1–80 characters trimmed, no `/`, `\`, control characters, not `.`/`..`; unique among siblings ignoring case. Depth: 10.
- Working formats (Andre, 9 Dec, "do we have a solution for the working files?"): `dwg dxf skp ai psd eps indd docx pptx zip`, in the document drawers only, stored and served as `application/octet-stream`, no preview, 50 MB as now.

## Decisions the spec left to the builder

1. The folder is kept on `wall_documents.folder_id` (one row a document), not on each version row.
2. `wall_folder_ensure` (a folder handed over) writes no history line: each file's own line says its path.
3. A move that changes nothing (everything already there) writes nothing and is not an error.
4. The open folder does not survive a reload.
5. The zip is still built in the browser's memory; the 2 GB check stays.
6. Path separator shown to people: ` › ` in the path line and headings, ` / ` inside a sentence or a file's name in a list and in the e-mail.

## Review Focus

1. A folder moved into itself or into one under it; a move that would pass ten levels; a move onto a sibling of the same name in other capitals. (Task 1.)
2. Somebody of another step's team organising a drawer; anybody organising a finished project's drawer (Installation's excepted); the other organisation. (Task 1.)
3. Removing a folder whose contents would clash with a name one level up. (Task 1.)
4. A folder from disk merged into one already there, with a file name already there and a file the drawer does not take. (Task 2: `planFolderUpload`.)
5. Two documents of the same name in two folders, and in the same folder, in one zip. (Task 2: `zipPaths`.)

---

### Task 1: The database

**Files:** Create `supabase/migrations/20261211100000_wall_folders.sql`, `supabase/tests/67_walls_folders.test.sql`.

**Produces:**
- `public.wall_folders (id, org_id, wall_id, kind, parent_id, name, created_by, created_at, updated_at)`; unique `(wall_id, kind, coalesce(parent_id, zero), lower(name))`; RLS select for module members; deleted with its project.
- `public.wall_documents.folder_id uuid references wall_folders on delete set null`.
- `private.wall_folder_path(uuid) returns text` (names from the top, joined by ` / `; null for null), `private.wall_folder_depth(uuid) returns int`, `private.wall_folder_name(text) returns text` (trimmed, or raises `23514`).
- `public.wall_folder_create(p_wall_id uuid, p_kind text, p_parent_id uuid, p_name text) returns uuid` — history `folder_created {kind, name, path}`.
- `public.wall_folder_ensure(p_wall_id uuid, p_kind text, p_parent_id uuid, p_path text[]) returns uuid` — makes what is missing, returns the last; no history.
- `public.wall_folder_rename(p_folder_id uuid, p_name text) returns void` — `folder_renamed {kind, from, to, path}`.
- `public.wall_folder_move(p_wall_id uuid, p_kind text, p_doc_ids uuid[], p_folder_ids uuid[], p_to uuid) returns int` (how many changed place) — `filed {kind, docs, folders, name, to}`.
- `public.wall_folder_remove(p_folder_id uuid) returns void` — contents go up one level; `folder_removed {kind, name, path, docs, folders}`.
- `public.wall_file_add(…, p_folder_id uuid default null)` replacing the 12-argument one; `file_added` gains `path`; an `application/octet-stream` file must carry one of the working extensions and not go into a photo drawer.
- `public.wall_file_move` and `public.wall_signage_file_link` clear the folder. `private.wall_renderings_sent` adds `path`. `public.wall_detail` adds `folders` and each file's `folder_id`.
- The bucket takes `application/octet-stream`.
- Errors: `42501` for a right, `23514` for a rule, sentences: "Two folders here cannot have the same name", "A folder cannot go into itself", "Folders go ten levels deep at most", "That folder is in another drawer", "A photo of a surface is in no folder".

- [ ] Write file 67 (rights, lock, names, depth, ensure/merge, rename, move incl. Review Focus 1–3, remove, add into a folder, version stays, Marketing move, piece link, round snapshot path, detail, working formats, grants). Run on the local database inside a rolled-back transaction with the migration: FAIL first without it.
- [ ] Write the migration; run 67 over it: PASS. Apply to the local database by hand. Run files 37–66 on the clean scratch stack. Commit.

### Task 2: What the screens work out

**Files:** Create `src/lib/walls/folders.ts` + test. Modify `types.ts`, `files.ts`, `zip.ts`, `data.ts`, `events.ts`, `step-mail.ts`, `approval.ts`, `src/lib/database.types.ts`; tests beside each.

**Produces:**
- `WallFolder { id, kind, parent_id, name, created_by, created_at }`; `WallDetail.folders`; `WallFile.folder_id`; `WallRoundFile.path?`.
- `folders.ts`: `childFolders(folders, kind, parentId)`, `folderTrail(folders, id): WallFolder[]`, `folderPath(folders, id, sep?)`, `docsIn(docs, folderId)`, `countUnder(folders, docs, id)`, `subtreeIds(folders, id)`, `folderChoices(folders, kind, moving: string[])` (indented, with the ones a move may not go to marked), `folderNameError(name, siblings)`, `groupByFolder(docs, folders)` (for the read-only lists), `planFolderUpload(files, kind)` → `{ take: { file, path: string[] }[]; skipped: string[]; tooDeep: number | null }`, `zipPaths(docs, folders, rootId)`.
- `files.ts`: `WORK_EXTS`, `ACCEPT` with them on the document drawers, `contentTypeOf` giving `application/octet-stream` for them, `pickUploads` taking them by extension.
- `zip.ts`: `zipNames` accepts paths (`a/b/name.ext`), cleaning each part and numbering within a folder.
- `data.ts`: `createWallFolder`, `ensureWallFolders`, `renameWallFolder`, `moveToWallFolder`, `removeWallFolder`; `uploadWallFile({ folderId })`.
- `events.ts`: the five lines; `step-mail.ts`: `renderingsHanded` says the path.

- [ ] Tests first, then the code. `npx vitest run`, `npx tsc --noEmit`. Commit.

### Task 3: The screens

**Files:** Create `src/components/walls/wall-explorer.tsx` (the walked drawer), `wall-folder-pick.tsx` ("Move to…"), `wall-file-list.tsx` (the list view). Modify `wall-files.tsx`, `wall-upload.tsx`, `wall-file-grid.tsx`, `wall-document.tsx`, `wall-download-all.tsx`, `wall-approval.tsx`, `wall-project.tsx`, `src/app/globals.css`.

- The drawer: path line, folder tiles (name, count, "more": Rename, Move to…, Download, Remove), documents, the two upload buttons and "New folder" acting on the open place, "Select" (Move to…, Download), grid | list.
- Dragging a tile onto a folder or onto a name in the path line (computer only).
- The document's own view: "Move to…" when the drawer has folders; before/after among the open folder's documents.
- Read-only lists grouped by folder; rounds say the path.
- [ ] `tsc`, lint, build; in the browser at 1280 and 390 on the local stack with mail off. Commit.

### Task 4: The whole

- [ ] Clean scratch stack: every pgTAP file. `vitest`, `tsc`, `eslint .`, `next build`.
- [ ] Whole-branch review by a fresh reviewer; fixes test-first.
- [ ] Push, pull request (base `walls-flow-steps`), checks.
