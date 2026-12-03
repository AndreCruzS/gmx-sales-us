# Display Walls, phase 2a — documents and Surfaces & Measurements — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A wall can hold documents in a private bucket, filed by step, shown as thumbnails and kept in versions, and step 2 has its own section: surfaces with three measures each and their photos.

**Architecture:** Two module tables (`wall_surfaces`, `wall_files`) written only through `wall_*` SECURITY DEFINER functions that log an event in the same transaction, as phase 1. Files go from the browser straight into the private bucket `walls`; the function then registers the file and builds the path itself. Images get a light copy and a thumbnail made in the browser. A row of `wall_files` is one version of a document (`doc_id`, `version_no`); lists show the newest. `wall_detail` hands surfaces and files back with the wall.

**Tech Stack:** Postgres + pgTAP (`npm run db:test`), Supabase Storage, Next.js 16 app router, supabase-js, vitest (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-03-display-walls-phase-2-design.md` — this plan is its "Order of building" items 0 and 1. Items 2–8 get their own plans. Phase 1's spec and plan (`2026-12-02-…`) hold the conventions this one follows.

## Global Constraints

- Never `supabase db push`; never `supabase db reset`. Apply locally with `npx supabase migration up --local`. Production is not touched by this plan.
- Commits are local, on branch `display-walls` (Andre said to commit on 2026-12-03); no push unless he asks again.
- Every public table: `org_id`, `created_at`, `updated_at`, the `set_updated_at` trigger, RLS enabled (tests 01, 02). So NO global lookup table: the kind → step-key map is a function.
- Every `wall_*` function: `security definer`, `set search_path = ''`; refuses with `42501` (not allowed) or `23514` (rule broken). Tables: SELECT for module members of the org, no client write policy.
- A step's data is tied to the step **key** (`measurements`), never its number or name.
- Events are `kind` + `params`; no sentence is stored. A removal is always an event.
- No file passes through a Next.js route. Supabase image transformation (`/render/image`, `transform:`) is never used.
- A finished or archived wall takes no edit (`23514`), as `wall_update` does.
- UI copy in English; words in `--font-text`, figures and eyebrows in `--font-fig`; rules, not cards; radii 3px / 999px; `--signal` never as text; no native `<select>` for a filter.
- Files under `src/components/walls` and `src/lib/walls` that already conform are kept at `prettier --print-width 110`; do not reformat a file that does not conform.
- Measures are stored in inches, `numeric(7,2)`.

## Review Focus

1. The same file registered twice (a retry after a slow network): the second `wall_file_add` with the same id is refused with a clear message and writes no second event.
2. A path forged for another wall or organisation: the function never takes a path; an object uploaded under another wall's folder cannot be registered here.
3. The upload reached the bucket but the registration failed: the browser removes the two objects, and the storage policy lets a member delete ONLY objects no `wall_files` row points at.
4. A 30 MB PNG or a HEIC the browser cannot decode: stored without a light copy and shown as a named tile; nothing throws.
5. A Sales person removing their own surface after Architecture added photos to it: refused; the surface and the photos stay.
6. A new version aimed at a file of another wall, or into another drawer: refused; and two versions added at the same moment get two different numbers, never the same one.

---

### Task 1: Tables, the kind map and the bucket

**Files:**
- Create: `supabase/migrations/20261203100000_wall_files_and_surfaces.sql`
- Test: `supabase/tests/41_walls_files_schema.test.sql`

**Interfaces — Produces:**
- `wall_surfaces(id uuid pk, org_id, wall_id → walls on delete cascade, position int not null, name text non-blank, kind text check in ('wall','counter','facade','custom'), width_in numeric(7,2), height_in numeric(7,2), depth_in numeric(7,2) — each null or > 0, notes text, created_by → memberships, created_at, updated_at)`.
- `wall_files(id uuid pk, org_id, wall_id → walls on delete cascade, kind text, surface_id → wall_surfaces on delete cascade null, doc_id uuid not null, version_no int not null default 1 check > 0, unique (doc_id, version_no), storage_path text not null unique, view_path text null, thumb_path text null, file_name text non-blank, mime_type text not null, size_bytes bigint > 0, width_px int null, height_px int null, created_by → memberships, created_at, updated_at)`; check `kind in ('surface_photo','drawing','rendering','before_photo','marketing','takeoff','signage_art','shipping','during_photo','completed_photo','additional')`; check `(kind = 'surface_photo') = (surface_id is not null)`.
- `private.wall_file_step_key(p_kind text) returns text` immutable: `surface_photo, drawing → 'measurements'`; `rendering, before_photo → 'renderings'`; `marketing → 'marketing'`; `takeoff → 'takeoff'`; `signage_art → 'signage'`; `shipping → 'shipping'`; `during_photo, completed_photo → 'installation'`; `additional → null`.
- `private.wall_step_no(p_org uuid, p_key text) returns int` (from `wall_step_definitions`).
- RLS on both tables: `for select` `org_id = jwt_org_id() and is_wall_member()`. No write policy.
- Bucket `walls`: `public = false`, `file_size_limit = 52428800`, `allowed_mime_types = {image/jpeg, image/png, image/webp, image/heic, image/heif, application/pdf, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel, text/csv}`.
- Storage policies on `storage.objects` for `bucket_id = 'walls'`, to `authenticated`, each requiring `private.is_wall_member()` and `(storage.foldername(name))[1] = private.jwt_org_id()::text`: `select`; `insert`; `delete` only when `not exists (select 1 from public.wall_files f where f.storage_path = name or f.view_path = name or f.thumb_path = name)`. No `update`.

- [ ] **Step 1:** Write `41_walls_files_schema.test.sql`: `has_table` ×2; `has_function` ×2; `wall_file_step_key('surface_photo') = 'measurements'`, `('completed_photo') = 'installation'`, `('additional') is null`; `wall_step_no(gmx-us, 'measurements') = 2`; as Kelcy: `select count(*) from wall_surfaces` runs (0), `insert into wall_surfaces` → 42501, `insert into wall_files` → 42501; as TJ (no module row): both tables 0 rows; a surface with `width_in = 0` is refused (23514); a `surface_photo` file with no `surface_id` is refused (23514); two rows with the same `doc_id` and `version_no` are refused (23505); bucket `walls` exists, is private, limit 52428800.
- [ ] **Step 2:** `npm run db:test`. Expected: 41 fails (relation "wall_surfaces" does not exist).
- [ ] **Step 3:** Write the migration; `npx supabase migration up --local`.
- [ ] **Step 4:** `npm run db:test`. Expected: every file passes, 01, 02 and 38 included (38 sweeps what a wall-only login sees outside the module; the new tables are inside it).
- [ ] **Step 5:** Commit `feat(walls): tables and bucket for a wall's documents and surfaces`.

### Task 2: The functions and the wall's detail

**Files:**
- Create: `supabase/migrations/20261203110000_wall_files_functions.sql`
- Test: `supabase/tests/42_walls_surfaces_files.test.sql`

**Interfaces — Consumes:** `private.wall_for_write(uuid) returns walls`, `private.wall_log(wall, step_no, kind, params)`, `private.is_wall_admin()`, `private.on_wall_team(team_id)`, `private.wall_step_team(org, step_no)`, `private.active_membership_id()`, Task 1.

**Interfaces — Produces:**
- `private.wall_can_write_key(p_org uuid, p_key text) returns boolean`: admin, or on the team of the step with that key.
- `private.wall_open_for_write(p_wall uuid) returns walls`: `wall_for_write`, then `23514 'A finished or archived wall takes no edit'`.
- `public.wall_surface_save(p_wall_id uuid, p_surface_id uuid, p_patch jsonb) returns uuid`. `p_surface_id` null creates (position = max + 1; `kind` defaults `'custom'`; `name` required). Patch keys: `name, kind, width_in, height_in, depth_in, notes` (a key present with JSON null clears the field). Allowed: `wall_can_write_key('measurements')`; or on the Sales team (`'general'`) when creating, or when the surface's `created_by` is the caller. Events (step_no = `wall_step_no(org,'measurements')`): `surface_added {surface_id, name}`; `surface_changed {surface_id, name, fields: {<key>: {from, to}}}` only for keys whose value changed, and none when nothing changed.
- `public.wall_surface_remove(p_surface_id uuid) returns text[]` — the storage paths (original and view) of its photos, for the caller to delete. Allowed: `measurements` writers; or Sales when the surface AND every photo on it were created by the caller. Event `surface_removed {name, photos: <count>}`.
- `public.wall_file_add(p_id uuid, p_wall_id uuid, p_kind text, p_surface_id uuid, p_file_name text, p_mime_type text, p_size_bytes bigint, p_ext text, p_has_view boolean, p_width_px int, p_height_px int, p_replaces_id uuid default null) returns uuid`. Builds `storage_path = org/wall/id/original.<ext>` and, when `p_has_view`, `view_path = org/wall/id/view.jpg` AND `thumb_path = org/wall/id/thumb.jpg` (the two copies come together); `p_ext` must match `^[a-z0-9]{1,5}$`. Refuses `23514 'Upload the file first'` when `storage.objects` has no row `(bucket_id 'walls', name = storage_path)` (and the view and thumbnail ones when claimed); `23514 'That file is already on the wall'` when `p_id` exists. A `surface_id` must belong to the same wall. Allowed: `additional` → any module member; otherwise `wall_can_write_key(wall_file_step_key(kind))`; `surface_photo` also the Sales team. Event `file_added {file_id, kind, name}` with the kind's step. **A new version:** with `p_replaces_id` (any version of the document), the new row takes that file's `doc_id` and `surface_id`, and `version_no = max + 1` for the document (its rows locked `for update` first); the file must be on `p_wall_id` (`23514 'That file is not on this wall'`) and `p_kind` must be its kind (`23514 'A new version stays in the same drawer'`); the event is `file_versioned {file_id, kind, name, version}` instead. Without it, `doc_id = p_id` and `version_no = 1`.
- `public.wall_file_remove(p_file_id uuid) returns text[]` — its paths. Removes that ONE version. Allowed: writers of the kind's step; or the file's `created_by`. Event `file_removed {kind, name, version, others}` (`others` = versions of the document still there).
- `public.wall_detail(p_wall_id)` gains `'surfaces'` (ordered by position: `id, position, name, kind, width_in, height_in, depth_in, notes, created_by, created_at`) and `'files'` (every version, ordered by `created_at`: `id, doc_id, version_no, kind, surface_id, file_name, mime_type, size_bytes, storage_path, view_path, thumb_path, width_px, height_px, created_by, created_at`). Everything it returned before is unchanged.
- `grant execute … to authenticated` on the four public functions.

- [ ] **Step 1:** Write `42_walls_surfaces_files.test.sql` against the seed walls (`fb…a1` Ganahl Anaheim, open). Simulate an upload by inserting the `storage.objects` row as the superuser. Cases: Alex (architecture, admin) adds a surface `{name:'Main Wall', kind:'wall', width_in:115, height_in:108}` → 1 row, event `surface_added`; saving the same values again → no event; changing `width_in` to 120 → event `surface_changed` whose `fields` has only `width_in` `{from:115,to:120}`; Deon (Sales) adds a surface → allowed, edits Alex's → 42501, edits his own → allowed; Kelcy (design) adds a surface → 42501; `wall_file_add` with no object in storage → 23514 "Upload the file first"; with the object → row, path `org/wall/id/original.jpg`, event `file_added`; the same id again → 23514 and still one event (Review Focus 1); with `p_has_view` and only `view.jpg` in storage → 23514 (the thumbnail is missing); an object placed under ANOTHER wall's folder with this id → 23514 (Review Focus 2); `p_ext = '../x'` → 23514; Kelcy adds a `rendering` → allowed, a `takeoff` → 42501; David (installation) adds `additional` → allowed; Deon adds a `surface_photo` to his surface → allowed; Alex adds a photo to Deon's surface, then Deon removes that surface → 42501 and both rows remain (Review Focus 5); Alex removes it → returns 2 paths ×(original[,view]), rows gone, event `surface_removed {photos: 2}`; `wall_file_remove` by a stranger to the step → 42501, by the uploader → paths returned, event `file_removed`; **versions:** Kelcy adds a rendering, then a second file with `p_replaces_id` = the first → `version_no` 2, same `doc_id`, event `file_versioned {version: 2}`, and the first row is still there with its own path; a third aimed at version 1 again → `version_no` 3; a version with `p_kind = 'takeoff'` → 23514; a version aimed at a file of another wall → 23514 (Review Focus 6); David (installation) adds a version of the rendering → 42501; removing version 3 → rows 1 and 2 remain and the event carries `version: 3, others: 2`; the next version added is 3 again only if 3 was the newest — it is `max + 1`, so after removing 2 (keeping 1 and 3) the next is 4; on the finished wall (`fb…a3`) every one of the four functions → 23514; TJ (not in the module) → 42501; `wall_detail` returns `surfaces` and `files` arrays with the keys above; as a member, `delete from storage.objects` where a `wall_files` row points at the name deletes 0 rows, and deletes 1 when no row does (Review Focus 3).
- [ ] **Step 2:** `npm run db:test`. Expected: 42 fails (function public.wall_surface_save does not exist).
- [ ] **Step 3:** Write the migration; `npx supabase migration up --local`; `npm run db:types`.
- [ ] **Step 4:** `npm run db:test`. Expected: all pass. `npx tsc --noEmit`. Expected: no error.
- [ ] **Step 5:** Commit `feat(walls): surfaces and documents are written through functions, each change an event`.

### Task 3: The client's own rules — measures, kinds, events

**Files:**
- Create: `src/lib/walls/measure.ts`, `src/lib/walls/files.ts`, `src/lib/walls/__tests__/measure.test.ts`, `src/lib/walls/__tests__/files.test.ts`
- Modify: `src/lib/walls/types.ts`, `src/lib/walls/events.ts`, `src/lib/walls/__tests__/events.test.ts`

**Interfaces — Produces:**
- `types.ts`: `WallSurface { id; position; name; kind: "wall"|"counter"|"facade"|"custom"; width_in: number|null; height_in: number|null; depth_in: number|null; notes: string|null; created_by: string|null; created_at: string }`, `WallFileKind` (the eleven), `WallFile { id; doc_id: string; version_no: number; kind; surface_id: string|null; file_name; mime_type; size_bytes: number; storage_path; view_path: string|null; thumb_path: string|null; width_px: number|null; height_px: number|null; created_by: string|null; created_at: string }`; `WallDetail` gains `surfaces: WallSurface[]`, `files: WallFile[]`.
- `measure.ts`: `parseMeasure(text: string): number | null` — inches from what people type; `formatMeasure(inches: number | null): string`.
- `files.ts`: `FILE_KINDS: Record<WallFileKind, { stepKey: string | null; label: string; images: boolean }>` (labels: "Surface photos", "Technical drawings & sketches", "Proposed renderings", "Before installation", "Marketing material", "Take-off files", "Artwork", "Pallet photos & BOL", "During installation", "Completed display", "Additional documents"; `images` true for the photo kinds and artwork); `ACCEPT: Record<WallFileKind, string>` (image kinds: `image/jpeg,image/png,image/webp,image/heic,image/heif`; the others add `application/pdf` and the three spreadsheet types); `MAX_BYTES = 52_428_800`; `extOf(fileName: string, mime: string): string`; `storagePaths(orgId, wallId, fileId, ext, hasView): { original: string; view: string | null; thumb: string | null }`; `WallDocument { docId: string; current: WallFile; versions: WallFile[] }` and `documents(files: WallFile[]): WallDocument[]` (one per `doc_id`, `versions` newest first, `current` the highest `version_no`, documents in the order their FIRST version was added); `isImage(mime: string): boolean`; `canWriteKind(access: WallAccess, defs: WallStepDef[], kind: WallFileKind): boolean`; `filesByStep(files: WallFile[], defs: WallStepDef[]): { stepNo: number | null; kind: WallFileKind; docs: WallDocument[] }[]` (steps in order, kinds in `FILE_KINDS` order, `additional` last, empty groups left out); `sizeLabel(bytes: number): string`.
- `events.ts`: lines for `surface_added`, `surface_changed`, `surface_removed`, `file_added`, `file_versioned`, `file_removed`.

- [ ] **Step 1:** Write the failing tests.

```ts
// measure.test.ts
expect(parseMeasure("115")).toBe(115);
expect(parseMeasure(" 115.5 ")).toBe(115.5);
expect(parseMeasure("115\"")).toBe(115);
expect(parseMeasure("9'")).toBe(108);
expect(parseMeasure("9' 7\"")).toBe(115);
expect(parseMeasure("9ft 7.5in")).toBe(115.5);
expect(parseMeasure("7 ft")).toBe(84);
expect(parseMeasure("")).toBeNull();
expect(parseMeasure("0")).toBeNull();
expect(parseMeasure("-3")).toBeNull();
expect(parseMeasure("wide")).toBeNull();
expect(parseMeasure("100000")).toBeNull(); // over numeric(7,2)
expect(formatMeasure(115)).toBe("115″ · 9′ 7″");
expect(formatMeasure(42)).toBe("42″ · 3′ 6″");
expect(formatMeasure(108)).toBe("108″ · 9′");
expect(formatMeasure(11.5)).toBe("11.5″");
expect(formatMeasure(null)).toBe("—");

// files.test.ts
expect(extOf("IMG_6399.HEIC", "image/heic")).toBe("heic");
expect(extOf("Take Off Final.pdf", "application/pdf")).toBe("pdf");
expect(extOf("no-extension", "image/jpeg")).toBe("jpg");
expect(extOf("weird.name.with.dots.PNG", "image/png")).toBe("png");
expect(storagePaths("o", "w", "f", "png", true)).toEqual({ original: "o/w/f/original.png", view: "o/w/f/view.jpg", thumb: "o/w/f/thumb.jpg" });
expect(storagePaths("o", "w", "f", "pdf", false)).toEqual({ original: "o/w/f/original.pdf", view: null, thumb: null });
expect(sizeLabel(149091)).toBe("146 KB");
expect(sizeLabel(29_500_000)).toBe("28.1 MB");
// canWriteKind: an admin writes every kind; a Design member writes "rendering" and "additional",
// not "takeoff"; a Sales member writes "surface_photo" and not "drawing"; a non-member writes none.
// filesByStep: [rendering, surface_photo, additional, drawing] →
//   step 2 surface_photo, step 2 drawing, step 3 rendering, null additional.
// events: "Alex Mattos added the surface “Main Wall”";
//   "Alex Mattos changed “Main Wall”: width 115″ → 120″" (one clause per changed field, measures through formatMeasure's inches part);
//   "Alex Mattos removed the surface “Main Wall” and its 2 photos"; "…removed the surface “Main Wall”" when photos is 0;
//   "Alex Mattos added “IMG_5894.jpeg” to Surface photos"; "Alex Mattos removed “IMG_5894.jpeg” from Surface photos";
//   "Kelcy Design added version 2 of “Main wall.png” in Proposed renderings";
//   "Kelcy Design removed version 2 of “Main wall.png” from Proposed renderings" (when version > 1 or others > 0).
// documents: versions 1 and 2 of A and a lone B → [A (current v2, versions [v2, v1]), B]; removing v2 from the input makes v1 current.
```

- [ ] **Step 2:** `npx vitest run src/lib/walls`. Expected: the new tests fail (functions not defined).
- [ ] **Step 3:** Implement `measure.ts`, `files.ts`, the types and the five event lines.
- [ ] **Step 4:** `npm test`; `npx tsc --noEmit`; `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit `feat(walls): measures in inches, document kinds, and their lines in the history`.

### Task 4: Uploading — the light copy and the register

**Files:**
- Create: `src/lib/walls/image.ts`, `src/lib/walls/__tests__/image.test.ts`
- Modify: `src/lib/walls/data.ts`, `package.json` (one HEIC decoder, loaded only when a HEIC arrives)

**Interfaces — Consumes:** Task 2's functions, Task 3's `extOf`, `storagePaths`, `isImage`, `MAX_BYTES`.

**Interfaces — Produces:**
- `image.ts`: `viewSize(width: number, height: number, max = 1600): { width: number; height: number }` (never enlarges; whole pixels); `THUMB_MAX = 480`; `makeCopies(file: File): Promise<{ view: Blob; thumb: Blob; pixelWidth: number; pixelHeight: number } | null>` — two JPEGs, the light copy (quality 0.82) at `viewSize(w, h)` and the thumbnail (quality 0.8) at `viewSize(w, h, THUMB_MAX)`; `null` when the browser cannot decode the file, a HEIC included when the decoder fails. Never throws.
- `data.ts`:
  - `saveSurface(wallId: string, surfaceId: string | null, patch: Partial<Pick<WallSurface, "name"|"kind"|"width_in"|"height_in"|"depth_in"|"notes">>): Promise<string>`
  - `removeSurface(surfaceId: string): Promise<void>` (calls the function, then removes the returned paths from the bucket)
  - `uploadWallFile(input: { orgId: string; wallId: string; kind: WallFileKind; surfaceId?: string | null; file: File; replacesId?: string | null }): Promise<string>` — refuses over `MAX_BYTES` before any network call ("That file is over 50 MB"); makes the two copies for images; uploads original (and both copies) with `upsert: false`; calls `wall_file_add`; when that fails, removes what it uploaded and rethrows.
  - `removeWallFile(fileId: string): Promise<void>`
  - `signedUrl(path: string): Promise<string>` (one hour)

- [ ] **Step 1:** Write the failing test.

```ts
expect(viewSize(4032, 3024)).toEqual({ width: 1600, height: 1200 });
expect(viewSize(3024, 4032)).toEqual({ width: 1200, height: 1600 });
expect(viewSize(800, 600)).toEqual({ width: 800, height: 600 });
expect(viewSize(8000, 500)).toEqual({ width: 1600, height: 100 });
expect(viewSize(1601, 1)).toEqual({ width: 1600, height: 1 });
expect(viewSize(4032, 3024, 480)).toEqual({ width: 480, height: 360 });
```

- [ ] **Step 2:** `npx vitest run src/lib/walls/__tests__/image.test.ts`. Expected: FAIL (viewSize is not defined).
- [ ] **Step 3:** Implement `image.ts` (`createImageBitmap` → canvas → `toBlob`; the HEIC decoder behind a dynamic `import()`), then the five `data.ts` functions.
- [ ] **Step 4:** `npm test`; `npx tsc --noEmit`; `npm run lint`; `npm run build`. Expected: all pass, and the HEIC decoder is not in the walls page's first-load chunk.
- [ ] **Step 5:** Commit `feat(walls): a document goes from the browser to the bucket, photos with a light copy`.

### Task 5: Step 2 on the wall's page — surfaces, measures, photos, drawings

**Files:**
- Create: `src/components/walls/wall-upload.tsx`, `src/components/walls/wall-file-grid.tsx`, `src/components/walls/wall-document.tsx`, `src/components/walls/wall-surfaces.tsx`
- Modify: `src/components/walls/wall-project.tsx` (the step whose key is `measurements` shows `WallSurfaces`; the "not in this version" note stays for the other keys), `src/components/walls/wall-step-panel.tsx` if the note lives there, `src/app/globals.css`

**Interfaces — Consumes:** Tasks 3 and 4; `useWallShell()` for `access`, `defs`, `people`.

**Interfaces — Produces:**
- `<WallUpload kind surfaceId? wallId label onDone />`: one button ("Add photos" for image kinds, "Add files" otherwise), `multiple`, `accept` from `ACCEPT[kind]`; each chosen file is uploaded in turn and listed with its state (uploading, done, the error's own words); a failure of one does not stop the next; `onDone()` after the batch.
- `<WallFileGrid docs canWrite onChanged />`: one cell per DOCUMENT, showing its current version: an image as its thumbnail (signed URL), anything else and an image without copies as a tile with name and `sizeLabel`; a document with more than one version carries its number ("v3") as a figure; a tap opens the document.
- `<WallDocument doc canWrite onClose onChanged />`: a `<dialog>` over the page. An image shows its light copy; anything else its tile. Under it: the name, "Open the original" (new tab, signed URL), and the versions, newest first, each a row with its number, who added it, when and its size; a row opens that version, and for who may remove it carries "Remove" (asks once, by name and number). For who may write the drawer: "Add a new version" (one file, same `accept`), which uploads with `replacesId` and leaves the dialog on the new version. Escape and a tap outside close it.
- `<WallSurfaces wall surfaces files onChanged />`: the section for step 2.

What the section shows, top to bottom: the surfaces in order, each with its name, kind, Width / Height / Depth, notes, its photos and "Add photos"; then "Add a surface" as four words (Wall, Counter, Facade, Custom) — the first three create a surface with that name and kind, Custom asks the name; then "Technical drawings & sketches" with its files and "Add files". A measure field takes what `parseMeasure` reads, saves on blur, shows `formatMeasure` beside it, and marks an unreadable entry in the alert colour without saving it. Who cannot write sees the same section with no control. With no surface: "No surface yet." and, for who can write, the four words.

- [ ] **Step 1:** Build the three components and wire the section in.
- [ ] **Step 2:** `npm test`; `npx tsc --noEmit`; `npm run lint`. Expected: all pass.
- [ ] **Step 3:** In the browser at 390 px and at 1440 px, on Ganahl Anaheim (`/walls/fb000000-0000-0000-0000-0000000000a1`): as Alex (architecture) add "Main Wall", type `9' 7"` in Width → shows `115″ · 9′ 7″` after blur and after reload; type `wide` → marked, nothing saved; add two JPEGs and one HEIC as photos → three thumbnails (each request is the `thumb.jpg`, not the light copy); add a PDF to drawings → a tile; open a photo → the light copy; add a new version of the PDF → the tile says v2, the dialog lists v2 and v1 and each opens its own file; remove one photo → gone, and the history has the five lines; as Kelcy (design) the section has no control; as Deon (Sales) "Add a surface" and "Add photos" are there, the measures of Alex's surface are read-only. Check with a real click and a screenshot that a sheet or a file list is not clipped.
- [ ] **Step 4:** Commit `feat(walls): step 2 has its own section — surfaces, three measures, photos and drawings`.

### Task 6: The wall's Files view

**Files:**
- Create: `src/components/walls/wall-files.tsx`
- Modify: `src/components/walls/wall-project.tsx`, `src/app/globals.css`

**Interfaces — Consumes:** `filesByStep`, `FILE_KINDS`, `canWriteKind`, `WallFileGrid`, `WallUpload`.

**Interfaces — Produces:** `<WallFiles wall files onChanged />` and, in the wall's header actions, a word "Files" with the count that switches the page's main panel between the step and this view (`aria-pressed`), the rail staying where it is.

The view lists, step by step in order, each kind that has files (step number and name as the heading, the kind's label under it) with its grid, then "Additional documents" with its grid and, for any member, "Add files". With nothing at all: "No document yet." Each group whose step the reader may write also carries its upload button, so a rendering can be added from here before step 3's own section exists.

- [ ] **Step 1:** Build the view and the switch.
- [ ] **Step 2:** `npm test`; `npx tsc --noEmit`; `npm run lint`; `npm run build`. Expected: all pass.
- [ ] **Step 3:** In the browser, both widths: the count matches the files; as David (installation) add an additional document and a completed-display photo, and see no button under Proposed renderings; as Kelcy add a 20 MB PNG as a rendering → its thumbnail, then a second PNG as its new version → one cell, "v2", both reachable; the count in "Files" is documents, not versions; choose a file over 50 MB → "That file is over 50 MB", nothing uploaded; open a PDF → opens in a new tab.
- [ ] **Step 4:** Commit `feat(walls): every document of a wall in one view, grouped by step`.

### Task 7: The whole thing, checked

- [ ] **Step 1:** `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run db:test`. Expected: all pass; report any failure by name, including one this plan did not cause.
- [ ] **Step 2:** Confirm in the bucket (local Studio or `select name from storage.objects where bucket_id = 'walls'`) that every object has a `wall_files` row and the reverse, old versions included.
- [ ] **Step 3:** Update `docs/superpowers/specs/2026-12-03-display-walls-phase-2-design.md` only if something built differs from it, saying what and why.
