-- Display Walls · tests 42 (20261203110000_wall_files_functions.sql).
--
-- Surfaces and documents, rule by rule: who adds a surface and who edits whose,
-- that a document is registered only once its object is in the bucket and only
-- under its own wall, that a new version sits beside the old one and never on
-- top of it, and that every change leaves its line in the history.
--
-- People: Alex (module admin, Architecture), Deon (rep, module Sales team),
-- Kelcy (wall-only, Design), David (wall-only, Installation), TJ (rep, not in
-- the module). Walls: a1 open, a2 open, a3 finished, a4 in the other org.

begin;
create extension if not exists pgtap with schema extensions;
select plan(74);

create temp table _s (k text primary key, id uuid);
grant select, insert on _s to authenticated;

-- A clean slate: a development database may already hold surfaces and
-- documents on the seed walls (somebody tried the screens). Rolled back below.
delete from wall_files where wall_id in ('fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a2');
delete from wall_surfaces where wall_id in ('fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a2');
delete from wall_events
 where wall_id in ('fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a2')
   and (kind like 'surface\_%' or kind like 'file\_%');

-- What "the browser uploaded" looks like: the objects, put there by hand.
-- f1 a drawing; f2 under ANOTHER wall's folder; f3 a rendering with both
-- copies; f4 claims copies but has no thumbnail; f5 a PDF; f6, f7 photos;
-- f9, fa, fd later versions of f3; fb a file on wall a2; fc David's attempt.
insert into storage.objects (bucket_id, name)
select 'walls', '11111111-1111-1111-1111-111111111111/' || v.path
from (values
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000001/original.jpg'),
  ('fb000000-0000-0000-0000-0000000000a2/fd000000-0000-0000-0000-000000000002/original.jpg'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000003/original.png'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000003/view.jpg'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000003/thumb.jpg'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000004/original.png'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000004/view.jpg'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000005/original.pdf'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000006/original.jpg'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000007/original.jpg'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000009/original.png'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-00000000000a/original.png'),
  ('fb000000-0000-0000-0000-0000000000a2/fd000000-0000-0000-0000-00000000000b/original.png'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-00000000000c/original.png'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-00000000000d/original.png'),
  ('fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-00000000000e/original.png')
) as v(path);

-- A surface and a document on the FINISHED wall, to try the edits against.
insert into wall_surfaces (id, org_id, wall_id, position, name, kind) values
  ('fe000000-0000-0000-0000-0000000000a3', '11111111-1111-1111-1111-111111111111',
   'fb000000-0000-0000-0000-0000000000a3', 1, 'Old Wall', 'wall');
insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, file_name, mime_type, size_bytes)
values ('fd000000-0000-0000-0000-0000000000a3', '11111111-1111-1111-1111-111111111111',
        'fb000000-0000-0000-0000-0000000000a3', 'additional',
        'fd000000-0000-0000-0000-0000000000a3', 'done/original.pdf', 'done.pdf', 'application/pdf', 10);

-- ── Surfaces ─────────────────────────────────────────────────────────────────

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
insert into _s select 'main', wall_surface_save(
  'fb000000-0000-0000-0000-0000000000a1', null,
  '{"name": "Main Wall", "kind": "wall", "width_in": 115, "height_in": 108}');
select is(
  (select array[name, kind, width_in::text, height_in::text, position::text] from wall_surfaces
    where id = (select id from _s where k = 'main')),
  array['Main Wall', 'wall', '115.00', '108.00', '1'], 'Architecture adds a surface with its measures');
select is(
  (select created_by from wall_surfaces where id = (select id from _s where k = 'main')),
  'c0000000-0000-0000-0000-000000000021'::uuid, 'the surface remembers who added it');
select is(
  (select array[count(*)::int, max(step_no)] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'surface_added'),
  array[1, 1], 'and the history has the line, on step 1 (the surfaces are its own since 8 Dec)');
select lives_ok(
  $$ select wall_surface_save('fb000000-0000-0000-0000-0000000000a1',
       (select id from _s where k = 'main'), '{"width_in": 115, "name": "Main Wall"}') $$,
  'saving the same values is taken');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'surface_changed'),
  0::bigint, 'and writes nothing in the history');
select lives_ok(
  $$ select wall_surface_save('fb000000-0000-0000-0000-0000000000a1',
       (select id from _s where k = 'main'), '{"width_in": 120, "height_in": 108}') $$,
  'a measure is corrected');
select is(
  (select params -> 'fields' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'surface_changed'),
  '{"width_in": {"from": 115, "to": 120}}'::jsonb, 'the line carries only what changed, from and to');
select lives_ok(
  $$ select wall_surface_save('fb000000-0000-0000-0000-0000000000a1',
       (select id from _s where k = 'main'), '{"depth_in": null, "notes": "  "}') $$,
  'clearing what is already empty is nothing');
select throws_ok(
  $$ select wall_surface_save('fb000000-0000-0000-0000-0000000000a1', null, '{"name": "  "}') $$,
  '23514', null, 'a surface needs a name');
select throws_ok(
  $$ select wall_surface_save('fb000000-0000-0000-0000-0000000000a1', null,
       '{"name": "X", "colour": "red"}') $$,
  '23514', null, 'an unknown field is refused');
select throws_ok(
  $$ select wall_surface_save('fb000000-0000-0000-0000-0000000000a4', null, '{"name": "X"}') $$,
  '42501', null, 'another organisation''s wall is not there');
insert into _s select 'other', wall_surface_save(
  'fb000000-0000-0000-0000-0000000000a2', null, '{"name": "Elsewhere", "kind": "wall"}');

reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
insert into _s select 'counter', wall_surface_save(
  'fb000000-0000-0000-0000-0000000000a1', null, '{"name": "Counter", "kind": "counter"}');
select is(
  (select position from wall_surfaces where id = (select id from _s where k = 'counter')),
  2, 'Sales adds a surface too, and it goes after the last');
-- Whoever may write step 1 writes every surface of the project: the split
-- between Architecture's surfaces and Sales' own went with the old step 2.
select lives_ok(
  $$ select wall_surface_save('fb000000-0000-0000-0000-0000000000a1',
       (select id from _s where k = 'main'), '{"notes": "Checked on site"}') $$,
  'step 1''s team writes a surface somebody else added');
select lives_ok(
  $$ select wall_surface_save('fb000000-0000-0000-0000-0000000000a1',
       (select id from _s where k = 'counter'), '{"width_in": 42.5}') $$,
  'and its own');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_surface_save('fb000000-0000-0000-0000-0000000000a1', null, '{"name": "Mine"}') $$,
  '42501', null, 'Design adds no surface');

-- ── Documents ────────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-0000000000ff', 'fb000000-0000-0000-0000-0000000000a1',
       'drawing', null, 'plan.pdf', 'application/pdf', 1000, 'pdf', false, null, null) $$,
  '23514', 'Upload the file first', 'a document with no object in the bucket is not registered');
select lives_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-0000000000a1',
       'drawing', null, 'sketch.jpg', 'image/jpeg', 149091, 'jpg', false, null, null) $$,
  'with the object there, it is');
select is(
  (select array[storage_path, coalesce(view_path, '-'), doc_id::text, version_no::text] from wall_files
    where id = 'fd000000-0000-0000-0000-000000000001'),
  array['11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000001/original.jpg',
        '-', 'fd000000-0000-0000-0000-000000000001', '1'],
  'the path is built here, and the document is its own first version');
select is(
  (select array[params ->> 'name', params ->> 'kind', step_no::text] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_added'),
  array['sketch.jpg', 'drawing', '2'], 'the history names the file and its drawer');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-0000000000a1',
       'drawing', null, 'sketch.jpg', 'image/jpeg', 149091, 'jpg', false, null, null) $$,
  '23514', 'That file is already on the wall', 'the same file is not registered twice');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_added'),
  1::bigint, 'and the retry leaves no second line');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-0000000000a1',
       'drawing', null, 'forged.jpg', 'image/jpeg', 10, 'jpg', false, null, null) $$,
  '23514', 'Upload the file first', 'an object under another wall''s folder is not this wall''s');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-0000000000a1',
       'drawing', null, 'x.jpg', 'image/jpeg', 10, '../x', false, null, null) $$,
  '23514', null, 'an extension is a few letters, nothing else');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000006', 'fb000000-0000-0000-0000-0000000000a1',
       'surface_photo', null, 'p.jpg', 'image/jpeg', 10, 'jpg', false, null, null) $$,
  '23514', null, 'a surface photo names its surface');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000006', 'fb000000-0000-0000-0000-0000000000a1',
       'surface_photo', (select id from _s where k = 'other'), 'p.jpg', 'image/jpeg', 10, 'jpg', false, null, null) $$,
  '23514', null, 'and a surface of this wall');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000004', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'r.png', 'image/png', 10, 'png', true, 4000, 3000) $$,
  '23514', 'Upload the file first', 'copies that were claimed must both be there');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000003', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'Main wall.png', 'image/png', 9000000, 'png', true, 4000, 3000) $$,
  'Design adds a rendering');
select is(
  (select array[right(view_path, 8), right(thumb_path, 9), width_px::text] from wall_files
    where id = 'fd000000-0000-0000-0000-000000000003'),
  array['view.jpg', 'thumb.jpg', '4000'], 'with its light copy, its thumbnail and its size in pixels');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000005', 'fb000000-0000-0000-0000-0000000000a1',
       'takeoff', null, 'takeoff.pdf', 'application/pdf', 10, 'pdf', false, null, null) $$,
  '42501', null, 'and no take-off');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select lives_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000005', 'fb000000-0000-0000-0000-0000000000a1',
       'additional', null, 'notes.pdf', 'application/pdf', 10, 'pdf', false, null, null) $$,
  'any member adds an additional document');
select is(
  (select step_no from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_added'
      and params ->> 'name' = 'notes.pdf'),
  null, 'which belongs to no step');

-- ── Versions ─────────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000009', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'Main wall rev.png', 'image/png', 9500000, 'png', false, null, null,
       'fd000000-0000-0000-0000-000000000003') $$,
  'a rendering receives a new version');
select is(
  (select array[doc_id::text, version_no::text] from wall_files
    where id = 'fd000000-0000-0000-0000-000000000009'),
  array['fd000000-0000-0000-0000-000000000003', '2'], 'it is version 2 of the same document');
select is(
  (select storage_path from wall_files where id = 'fd000000-0000-0000-0000-000000000003'),
  '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000003/original.png',
  'and version 1 is still there, with its own file');
select is(
  (select params from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_versioned'),
  '{"file_id": "fd000000-0000-0000-0000-000000000009", "kind": "rendering", "name": "Main wall rev.png", "version": 2}'::jsonb,
  'the history says which version');
select lives_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-00000000000a', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'Main wall rev2.png', 'image/png', 9600000, 'png', false, null, null,
       'fd000000-0000-0000-0000-000000000003') $$,
  'aimed at an older version, it still goes on top');
select is(
  (select version_no from wall_files where id = 'fd000000-0000-0000-0000-00000000000a'), 3,
  'as version 3');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-00000000000c', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'mine.png', 'image/png', 10, 'png', false, null, null,
       'fd000000-0000-0000-0000-000000000003') $$,
  '42501', null, 'who cannot add to the drawer cannot add a version');
select throws_ok(
  $$ select wall_file_remove('fd000000-0000-0000-0000-000000000003') $$,
  '42501', null, 'nor remove what is in it');

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-00000000000c', 'fb000000-0000-0000-0000-0000000000a1',
       'drawing', null, 'mine.png', 'image/png', 10, 'png', false, null, null,
       'fd000000-0000-0000-0000-000000000003') $$,
  '23514', 'A new version stays in the same drawer', 'a version does not change drawer');
select lives_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-00000000000b', 'fb000000-0000-0000-0000-0000000000a2',
       'rendering', null, 'other wall.png', 'image/png', 10, 'png', false, null, null) $$,
  'a rendering on another wall');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-00000000000c', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'mine.png', 'image/png', 10, 'png', false, null, null,
       'fd000000-0000-0000-0000-00000000000b') $$,
  '23514', 'That file is not on this wall', 'cannot be given a version from here');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select wall_file_remove('fd000000-0000-0000-0000-000000000009')),
  array['11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000009/original.png'],
  'removing a version hands back its objects');
select is(
  (select array_agg(version_no order by version_no) from wall_files
    where doc_id = 'fd000000-0000-0000-0000-000000000003'),
  array[1, 3], 'the other versions stay, with their numbers');
select is(
  (select params from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_removed'),
  '{"kind": "rendering", "name": "Main wall rev.png", "version": 2, "others": 2}'::jsonb,
  'the history names the version that left');
select lives_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-00000000000d', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'Main wall final.png', 'image/png', 10, 'png', false, null, null,
       'fd000000-0000-0000-0000-00000000000a') $$,
  'another version after that');
select is(
  (select version_no from wall_files where id = 'fd000000-0000-0000-0000-00000000000d'), 4,
  'takes a number never used before');
-- Review (2026-12-03): max + 1 handed the number of a removed NEWEST version
-- out again, so "v4" in the history meant two different files.
select lives_ok(
  $$ select wall_file_remove('fd000000-0000-0000-0000-00000000000d') $$,
  'the newest version is removed');
select lives_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-00000000000e', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'Main wall final b.png', 'image/png', 10, 'png', false, null, null,
       'fd000000-0000-0000-0000-000000000003') $$,
  'and another one added');
select is(
  (select version_no from wall_files where id = 'fd000000-0000-0000-0000-00000000000e'), 5,
  'its number is not the removed one''s: a number is never used twice');
select is(
  (select last_version from wall_documents where id = 'fd000000-0000-0000-0000-000000000003'), 5,
  'the document remembers the highest number it has given out');

-- ── A surface, its photos, and who may take them away ────────────────────────

reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000006', 'fb000000-0000-0000-0000-0000000000a1',
       'surface_photo', (select id from _s where k = 'counter'), 'IMG_1.jpg', 'image/jpeg', 10, 'jpg', false, null, null) $$,
  'Sales adds a photo to its surface');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-00000000000c', 'fb000000-0000-0000-0000-0000000000a1',
       'drawing', null, 'd.png', 'image/png', 10, 'png', false, null, null) $$,
  '42501', null, 'and no technical drawing: that drawer is Design''s');

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-000000000007', 'fb000000-0000-0000-0000-0000000000a1',
       'surface_photo', (select id from _s where k = 'counter'), 'IMG_2.jpg', 'image/jpeg', 10, 'jpg', false, null, null) $$,
  'an admin adds one to the same surface');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_surface_remove((select id from _s where k = 'counter')) $$,
  '42501', null, 'somebody with no part in step 1 removes no surface');
reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select is(
  (select count(*) from wall_files where surface_id = (select id from _s where k = 'counter')),
  2::bigint, 'the surface and both photos stay');
select is(
  (select wall_file_remove('fd000000-0000-0000-0000-000000000006')),
  array['11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000006/original.jpg'],
  'the uploader removes their own photo');
select is(
  (select count(*) from wall_documents where id = 'fd000000-0000-0000-0000-000000000006'),
  0::bigint, 'a document with no version left is gone altogether');
select throws_ok(
  $$ select wall_file_remove('fd000000-0000-0000-0000-000000000006') $$,
  '42501', null, 'and cannot be removed a second time');

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select is(
  (select wall_surface_remove((select id from _s where k = 'counter'))),
  array['11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000007/original.jpg'],
  'whoever may write step 1 removes the surface and gets its photos'' objects back');
select is(
  (select count(*) from wall_files where id = 'fd000000-0000-0000-0000-000000000007'),
  0::bigint, 'the photo''s row went with it');
select is(
  (select params from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'surface_removed'),
  '{"name": "Counter", "photos": 1}'::jsonb, 'and the history says what left');

-- ── A finished wall, a stranger, and the wall read back ──────────────────────

select throws_ok(
  $$ select wall_surface_save('fb000000-0000-0000-0000-0000000000a3', null, '{"name": "Late"}') $$,
  '23514', null, 'a finished wall takes no new surface');
select throws_ok(
  $$ select wall_surface_remove('fe000000-0000-0000-0000-0000000000a3') $$,
  '23514', null, 'loses none');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-00000000000c', 'fb000000-0000-0000-0000-0000000000a3',
       'additional', null, 'late.png', 'image/png', 10, 'png', false, null, null) $$,
  '23514', null, 'takes no new document');
select throws_ok(
  $$ select wall_file_remove('fd000000-0000-0000-0000-0000000000a3') $$,
  '23514', null, 'and loses none');

select ok(
  (select (wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'surfaces' -> 0)
     ?& array['id', 'position', 'name', 'kind', 'width_in', 'height_in', 'depth_in', 'notes',
              'created_by', 'created_at']),
  'the wall comes back with its surfaces');
select ok(
  (select (wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'files' -> 0)
     ?& array['id', 'doc_id', 'version_no', 'kind', 'surface_id', 'file_name', 'mime_type',
              'size_bytes', 'storage_path', 'view_path', 'thumb_path', 'width_px', 'height_px',
              'created_by', 'created_at']),
  'and its documents, every version');
select is(
  (select jsonb_array_length(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'files')),
  5, 'the drawing, three versions of the rendering and the additional document');
select ok(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') ?& array['wall', 'steps']),
  'with everything it carried before');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_surface_save('fb000000-0000-0000-0000-0000000000a1', null, '{"name": "X"}') $$,
  '42501', null, 'outside the module, no surface');
select throws_ok(
  $$ select wall_file_add('fd000000-0000-0000-0000-00000000000c', 'fb000000-0000-0000-0000-0000000000a1',
       'additional', null, 'x.png', 'image/png', 10, 'png', false, null, null) $$,
  '42501', null, 'and no document');

-- ── The bucket keeps what a document points at ───────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
set local storage.allow_delete_query = 'true';
with d as (
  delete from storage.objects
   where bucket_id = 'walls'
     and name = '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000003/original.png'
  returning 1)
select is((select count(*) from d), 0::bigint, 'a member cannot delete the object of a registered document');
with d as (
  delete from storage.objects
   where bucket_id = 'walls'
     and name = '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/fd000000-0000-0000-0000-000000000009/original.png'
  returning 1)
select is((select count(*) from d), 1::bigint, 'and can delete the object of a version that was removed');

reset role;
select tests.clear_auth();
select * from finish();
rollback;
