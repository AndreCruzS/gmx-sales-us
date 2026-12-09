-- Display Walls · tests 67 (20261211100000_wall_folders.sql).
--
-- A DRAWER HAS FOLDERS. A folder belongs to one project and one drawer and
-- sits at the top of the drawer or inside another folder of it. A DOCUMENT is
-- in one folder or at the top, every version with it. Whoever may add to a
-- drawer may make, rename, move and remove its folders; removing a folder
-- never removes what is in it. A folder handed over from a computer is made
-- level by level and merged into one that is already there.
--
-- Also here: the document drawers take the working formats (a .dwg, a .psd),
-- stored as they are, with no preview.
--
-- People: Alex and Gabriela (module admins), Kelcy (wall-only, Design: the
-- drawings and the renderings are hers), David (wall-only, Installation),
-- TJ (rep, not in the module), the other organisation's admin.
-- Walls: a1 open, a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(104);

create temp table _f (k text primary key, id uuid);
grant select, insert on _f to authenticated;

delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1'
   and (kind like 'file\_%' or kind like 'folder\_%' or kind = 'filed');

-- What "the browser uploaded".
insert into storage.objects (bucket_id, name)
select 'walls', '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/' || v.id || '/original.' || v.ext
from (values
  ('fd670000-0000-0000-0000-000000000001', 'png'), ('fd670000-0000-0000-0000-000000000002', 'png'),
  ('fd670000-0000-0000-0000-000000000003', 'png'), ('fd670000-0000-0000-0000-000000000004', 'png'),
  ('fd670000-0000-0000-0000-000000000005', 'png'), ('fd670000-0000-0000-0000-000000000006', 'png'),
  ('fd670000-0000-0000-0000-000000000007', 'png'), ('fd670000-0000-0000-0000-000000000008', 'png'),
  ('fd670000-0000-0000-0000-000000000009', 'png'), ('fd670000-0000-0000-0000-00000000000a', 'png'),
  ('fd670000-0000-0000-0000-00000000000b', 'dwg'), ('fd670000-0000-0000-0000-00000000000c', 'exe'),
  ('fd670000-0000-0000-0000-00000000000d', 'psd'), ('fd670000-0000-0000-0000-00000000000e', 'png')
) as v(id, ext);

-- A folder on the FINISHED wall, as if made before it was finished.
insert into wall_folders (id, org_id, wall_id, kind, name)
values ('fd670000-0000-0000-0000-0000000000a3', '11111111-1111-1111-1111-111111111111',
        'fb000000-0000-0000-0000-0000000000a3', 'rendering', 'Kept');

-- ── Making a folder ──────────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ insert into _f select 'lobby', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, '  Lobby  ') $$,
  'whoever may add to a drawer makes a folder in it');
select is(
  (select array[name, kind, coalesce(parent_id::text, 'top')] from wall_folders where id = (select id from _f where k = 'lobby')),
  array['Lobby', 'rendering', 'top'], 'at the top of the drawer, its name trimmed');
select is(
  (select created_by from wall_folders where id = (select id from _f where k = 'lobby')),
  (select (wall_me() ->> 'membership_id')::uuid), 'and it says who made it');
select lives_ok(
  $$ insert into _f select 'a', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       (select id from _f where k = 'lobby'), 'Option A') $$,
  'a folder goes inside another');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, 'LOBBY') $$,
  '23514', 'Two folders here cannot have the same name', 'two folders side by side cannot share a name, whatever the capitals');
select lives_ok(
  $$ insert into _f select 'a2', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, 'Option A') $$,
  'the same name one level away is another folder');
select lives_ok(
  $$ insert into _f select 'dlobby', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'drawing', null, 'Lobby') $$,
  'and so is the same name in another drawer');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, '   ') $$,
  '23514', null, 'a folder needs a name');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, 'a/b') $$,
  '23514', null, 'with no slash in it');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, 'a\b') $$,
  '23514', null, 'nor a backslash');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, '..') $$,
  '23514', null, 'nor two dots for a name');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, repeat('x', 81)) $$,
  '23514', null, 'nor more than eighty characters');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       (select id from _f where k = 'dlobby'), 'Stray') $$,
  '23514', 'That folder is in another drawer', 'a folder is made inside a folder of its own drawer');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'surface_photo', null, 'North wall') $$,
  '23514', null, 'the photos of a surface have no folders');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'final_rendering', null, 'Old') $$,
  '23514', null, 'nor has a drawer that does not exist');
select is(
  (select array_agg(array[step_no::text, params ->> 'kind', params ->> 'name', coalesce(params ->> 'path', 'top')]
            order by params ->> 'name', coalesce(params ->> 'path', 'top'))
     from wall_events where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'folder_created'
      and params ->> 'kind' = 'rendering'),
  array[array['2', 'rendering', 'Lobby', 'top'], array['2', 'rendering', 'Option A', 'Lobby'],
        array['2', 'rendering', 'Option A', 'top']],
  'the history has each folder made, on the drawer''s step, and where');

-- ── Who may ──────────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, 'Mine') $$,
  '42501', null, 'another team makes no folder in the drawer');
select lives_ok(
  $$ insert into _f select 'misc', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'additional', null, 'Misc') $$,
  'the additional documents are every member''s, and so are their folders');
select is(
  (select count(*) from wall_folders where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  5::bigint, 'a member of the module reads the folders');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'additional', null, 'Rep') $$,
  '42501', null, 'a rep who is not in the module makes none');
select is((select count(*) from wall_folders), 0::bigint, 'and reads none');

reset role;
select tests.authenticate_as('alex@acme.test', 'acme-test');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'additional', null, 'Theirs') $$,
  '42501', null, 'nor does the other organisation''s admin');
select is((select count(*) from wall_folders), 0::bigint, 'who reads none either');

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a3', 'rendering', null, 'Late') $$,
  '23514', null, 'a finished wall''s drawers take no folder');
select throws_ok(
  $$ select wall_folder_rename('fd670000-0000-0000-0000-0000000000a3', 'Renamed') $$,
  '23514', null, 'nor a new name for one they have');
select throws_ok(
  $$ select wall_folder_remove('fd670000-0000-0000-0000-0000000000a3') $$,
  '23514', null, 'nor lose one');
select lives_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a3', 'completed_photo', null, 'Opening day') $$,
  'Installation''s drawers are still organised after the wall is finished');

-- ── A document in a folder ───────────────────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_add('fd670000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'View 1.png', 'image/png', 10, 'png', false, null, null, null,
       (select id from _f where k = 'a')) $$,
  'a file is added into a folder');
select is(
  (select folder_id from wall_documents where id = 'fd670000-0000-0000-0000-000000000001'),
  (select id from _f where k = 'a'), 'the document says which');
select is(
  (select params ->> 'path' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_added'
      and params ->> 'name' = 'View 1.png'),
  'Lobby / Option A', 'and the history says where it went');
select lives_ok(
  $$ select wall_file_add('fd670000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'View 2.png', 'image/png', 10, 'png', false, null, null) $$,
  'a client that knows nothing of folders still adds a file');
select is(
  (select folder_id from wall_documents where id = 'fd670000-0000-0000-0000-000000000002'),
  null::uuid, 'which lands at the top of the drawer');
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'wall_file_add'),
  1::bigint, 'there is one way to add a file, not two to choose between');
select throws_ok(
  $$ select wall_file_add('fd670000-0000-0000-0000-000000000003', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'Stray.png', 'image/png', 10, 'png', false, null, null, null,
       (select id from _f where k = 'dlobby')) $$,
  '23514', 'That folder is in another drawer', 'a file goes into a folder of its own drawer');
select lives_ok(
  $$ select wall_file_add('fd670000-0000-0000-0000-000000000003', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'View 1 rev.png', 'image/png', 10, 'png', false, null, null,
       'fd670000-0000-0000-0000-000000000001', (select id from _f where k = 'a2')) $$,
  'a new version is added');
select is(
  (select folder_id from wall_documents where id = 'fd670000-0000-0000-0000-000000000001'),
  (select id from _f where k = 'a'), 'and the document stays where it is, whatever the call named');

-- ── A folder handed over ─────────────────────────────────────────────────────

select lives_ok(
  $$ insert into _f select 'night', wall_folder_ensure('fb000000-0000-0000-0000-0000000000a1', 'rendering', null,
       array['Lobby', 'Option B', 'Night']) $$,
  'the folders of a path are made');
select is(
  (select count(*) from wall_folders
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'rendering' and lower(name) = 'lobby'),
  1::bigint, 'the one that was there is used, not made twice');
reset role;
select is(
  private.wall_folder_path((select id from _f where k = 'night')),
  'Lobby / Option B / Night', 'and the last one is where the files go');
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  wall_folder_ensure('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, array['LOBBY', ' option b ', 'night']),
  (select id from _f where k = 'night'), 'the same path again, in other capitals, is the same folder');
select is(
  wall_folder_ensure('fb000000-0000-0000-0000-0000000000a1', 'rendering', (select id from _f where k = 'lobby'),
    array['Option B']),
  (select parent_id from wall_folders where id = (select id from _f where k = 'night')),
  'a path may start inside a folder');
select is(
  wall_folder_ensure('fb000000-0000-0000-0000-0000000000a1', 'rendering', (select id from _f where k = 'lobby'), '{}'),
  (select id from _f where k = 'lobby'), 'a path with nothing in it is where it started');
select throws_ok(
  $$ select wall_folder_ensure('fb000000-0000-0000-0000-0000000000a1', 'rendering', null,
       array['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']) $$,
  '23514', 'Folders go ten levels deep at most', 'a path deeper than ten is refused');
select is(
  (select count(*) from wall_folders
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'rendering' and name = '1'),
  0::bigint, 'and none of it is made');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'folder_created'
      and params ->> 'name' in ('Option B', 'Night')),
  0::bigint, 'a folder handed over writes no line of its own: its files say where they went');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_folder_ensure('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, array['Mine']) $$,
  '42501', null, 'another team hands no folder over');

-- ── A new name ───────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
insert into _f select 'b', parent_id from wall_folders where id = (select id from _f where k = 'night');
select throws_ok(
  $$ select wall_folder_rename((select id from _f where k = 'b'), 'option a') $$,
  '23514', 'Two folders here cannot have the same name', 'a folder is not renamed onto the one beside it');
select lives_ok(
  $$ select wall_folder_rename((select id from _f where k = 'b'), ' Option Bee ') $$,
  'it takes a new name');
select lives_ok(
  $$ select wall_folder_rename((select id from _f where k = 'b'), 'OPTION BEE') $$,
  'and its own name in other capitals');
select is(
  (select array[params ->> 'from', params ->> 'to', params ->> 'path'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'folder_renamed'
      and params ->> 'to' = 'Option Bee'),
  array['Option B', 'Option Bee', 'Lobby'], 'the history says the old name, the new one and where');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_folder_rename((select id from _f where k = 'b'), 'Mine') $$,
  '42501', null, 'another team renames nothing');

-- ── Moving ───────────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering',
    array['fd670000-0000-0000-0000-000000000002']::uuid[], '{}'::uuid[], (select id from _f where k = 'night')),
  1, 'a document is moved into a folder');
select is(
  (select folder_id from wall_documents where id = 'fd670000-0000-0000-0000-000000000002'),
  (select id from _f where k = 'night'), 'and is there');
select is(
  (select array[params ->> 'docs', params ->> 'folders', params ->> 'name', params ->> 'to'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'filed'
      and params ->> 'folders' = '0'),
  array['1', '0', 'View 2.png', 'Lobby / OPTION BEE / Night'], 'one line says what moved and where to');
select is(
  wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering',
    array['fd670000-0000-0000-0000-000000000002']::uuid[], '{}'::uuid[], (select id from _f where k = 'night')),
  0, 'moved to where it already is, nothing changes');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'filed'),
  1::bigint, 'and nothing is written');
select throws_ok(
  $$ select wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering', '{}'::uuid[],
       array[(select id from _f where k = 'lobby')], (select id from _f where k = 'night')) $$,
  '23514', 'A folder cannot go into itself', 'a folder does not go into one under it');
select throws_ok(
  $$ select wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering', '{}'::uuid[],
       array[(select id from _f where k = 'lobby')], (select id from _f where k = 'lobby')) $$,
  '23514', 'A folder cannot go into itself', 'nor into itself');
select throws_ok(
  $$ select wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering', '{}'::uuid[],
       array[(select id from _f where k = 'a')], null) $$,
  '23514', 'Two folders here cannot have the same name', 'nor to a place that has a folder of its name');
select throws_ok(
  $$ select wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       array['fd670000-0000-0000-0000-000000000002']::uuid[], '{}'::uuid[], (select id from _f where k = 'dlobby')) $$,
  '23514', 'That folder is in another drawer', 'nothing is moved to a folder of another drawer');
select throws_ok(
  $$ select wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'drawing',
       array['fd670000-0000-0000-0000-000000000002']::uuid[], '{}'::uuid[], (select id from _f where k = 'dlobby')) $$,
  '23514', null, 'nor a document out of its drawer');
select throws_ok(
  $$ select wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering', '{}'::uuid[],
       array[(select id from _f where k = 'dlobby')], (select id from _f where k = 'lobby')) $$,
  '23514', null, 'nor a folder out of its drawer');

-- Nine levels: L1 … L9. "Lobby" is three levels tall (Lobby, OPTION BEE, Night).
select lives_ok(
  $$ insert into _f select 'l9', wall_folder_ensure('fb000000-0000-0000-0000-0000000000a1', 'rendering', null,
       array['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9']) $$,
  'nine levels are made');
select throws_ok(
  $$ select wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering', '{}'::uuid[],
       array[(select id from _f where k = 'lobby')], (select id from _f where k = 'l9')) $$,
  '23514', 'Folders go ten levels deep at most', 'a move that would pass ten levels is refused');
select is(
  wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering',
    array['fd670000-0000-0000-0000-000000000001']::uuid[],
    array[(select id from _f where k = 'night')], (select id from _f where k = 'l9')),
  2, 'a folder and a document move together, as deep as the tenth level');
reset role;
select is(
  private.wall_folder_path((select id from _f where k = 'night')),
  'L1 / L2 / L3 / L4 / L5 / L6 / L7 / L8 / L9 / Night', 'the folder is where it was put');
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select folder_id from wall_documents where id = 'fd670000-0000-0000-0000-000000000002'),
  (select id from _f where k = 'night'), 'what was in it went with it');
select is(
  (select array[params ->> 'docs', params ->> 'folders', coalesce(params ->> 'name', 'several')] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'filed'
      and params ->> 'folders' = '1'),
  array['1', '1', 'several'], 'and the line counts both');
select is(
  wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering',
    array['fd670000-0000-0000-0000-000000000001']::uuid[], '{}'::uuid[], null),
  1, 'a document moves back to the top of the drawer');
select is(
  (select folder_id from wall_documents where id = 'fd670000-0000-0000-0000-000000000001'),
  null::uuid, 'where it is in no folder');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       array['fd670000-0000-0000-0000-000000000001']::uuid[], '{}'::uuid[], (select id from _f where k = 'lobby')) $$,
  '42501', null, 'another team moves nothing');

-- ── Taking a folder away ─────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
-- Lobby holds: Option A (empty), OPTION BEE (empty). Put a document in Lobby and one in OPTION BEE.
select wall_file_add('fd670000-0000-0000-0000-000000000004', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'In lobby.png', 'image/png', 10, 'png', false, null, null, null,
  (select id from _f where k = 'lobby'));
select wall_file_add('fd670000-0000-0000-0000-000000000005', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'In bee.png', 'image/png', 10, 'png', false, null, null, null,
  (select id from _f where k = 'b'));
select throws_ok(
  $$ select wall_folder_remove((select id from _f where k = 'lobby')) $$,
  '23514', 'Two folders here cannot have the same name',
  'a folder is not taken away when what is in it would clash one level up');
select is(
  (select count(*) from wall_folders where id = (select id from _f where k = 'lobby')),
  1::bigint, 'it stays, with everything in it');
select lives_ok(
  $$ select wall_folder_remove((select id from _f where k = 'a2')) $$,
  'an empty folder goes');
select lives_ok(
  $$ select wall_folder_remove((select id from _f where k = 'lobby')) $$,
  'and now the one with things in it');
select is(
  (select folder_id from wall_documents where id = 'fd670000-0000-0000-0000-000000000004'),
  null::uuid, 'its document moved up, to the top of the drawer');
select is(
  (select array_agg(name order by name collate "C") from wall_folders
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'rendering' and parent_id is null),
  array['L1', 'OPTION BEE', 'Option A'], 'and so did its folders');
select is(
  (select folder_id from wall_documents where id = 'fd670000-0000-0000-0000-000000000005'),
  (select id from _f where k = 'b'), 'a document two levels down stays in its own folder');
select is(
  (select count(*) from wall_files where id in
    ('fd670000-0000-0000-0000-000000000004', 'fd670000-0000-0000-0000-000000000005')),
  2::bigint, 'no file was removed with the folder');
select is(
  (select array[params ->> 'name', params ->> 'docs', params ->> 'folders', coalesce(params ->> 'path', 'top')]
     from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'folder_removed'
      and params ->> 'name' = 'Lobby'),
  array['Lobby', '1', '2', 'top'], 'the history says what went and how much moved up');

-- A folder that holds a folder of ITS OWN name (the same folder handed over
-- twice, the second time from inside the first): the inner one takes its place.
insert into _f select 'twin', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'drawing', null, 'Twin');
insert into _f select 'twin2', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'drawing',
  (select id from _f where k = 'twin'), 'twin');
select lives_ok(
  $$ select wall_folder_remove((select id from _f where k = 'twin')) $$,
  'a folder holding a folder of its own name is taken away');
select is(
  (select array_agg(id) from wall_folders
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'drawing'
      and parent_id is null and lower(name) = 'twin'),
  array[(select id from _f where k = 'twin2')], 'and the one inside it takes its place');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_folder_remove((select id from _f where k = 'b')) $$,
  '42501', null, 'another team removes no folder');

-- ── The other ways a document changes place ──────────────────────────────────

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
insert into _f select 'mk', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'marketing', null, 'Brochures');
select wall_file_add('fd670000-0000-0000-0000-000000000006', 'fb000000-0000-0000-0000-0000000000a1',
  'marketing', null, 'Brochure.png', 'image/png', 10, 'png', false, null, null, null,
  (select id from _f where k = 'mk'));
select lives_ok(
  $$ select wall_file_move('fd670000-0000-0000-0000-000000000006', 'final_marketing') $$,
  'a sheet in a folder is moved to the final material');
select is(
  (select folder_id from wall_documents where id = 'fd670000-0000-0000-0000-000000000006'),
  null::uuid, 'and lands at the top of that drawer: its folder stays behind');

insert into _f select 'art', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'signage_art', null, 'Logos');
insert into _f select 'piece', wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null, '{}');
select wall_file_add('fd670000-0000-0000-0000-000000000007', 'fb000000-0000-0000-0000-0000000000a1',
  'signage_art', null, 'Logo.png', 'image/png', 10, 'png', false, null, null, null,
  (select id from _f where k = 'art'));
select lives_ok(
  $$ select wall_signage_file_link('fd670000-0000-0000-0000-000000000007', (select id from _f where k = 'piece')) $$,
  'an artwork in a folder is put on a piece');
select is(
  (select folder_id from wall_documents where id = 'fd670000-0000-0000-0000-000000000007'),
  null::uuid, 'and leaves the folder: it is shown on its piece');

-- ── What a round of approval keeps, and what the page is handed ──────────────

reset role;
select is(
  (select jsonb_object_agg(x ->> 'file_name', coalesce(x ->> 'path', 'top'))
     from jsonb_array_elements(private.wall_renderings_sent('fb000000-0000-0000-0000-0000000000a1')) x
    where x ->> 'file_name' in ('In bee.png', 'In lobby.png')),
  '{"In bee.png": "OPTION BEE", "In lobby.png": "top"}'::jsonb,
  'what is sent for approval says where each rendering was');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select jsonb_array_length(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'folders')),
  (select count(*)::int from wall_folders where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  'the page is handed every folder of the wall');
select is(
  (select x ->> 'folder_id'
     from jsonb_array_elements(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'files') x
    where x ->> 'id' = 'fd670000-0000-0000-0000-000000000005'),
  (select id::text from _f where k = 'b'), 'and where each file is');
select ok(
  (select bool_and(x ? 'id' and x ? 'kind' and x ? 'parent_id' and x ? 'name')
     from jsonb_array_elements(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'folders') x),
  'each folder with its drawer, its parent and its name');

-- ── The working formats ──────────────────────────────────────────────────────

select lives_ok(
  $$ select wall_file_add('fd670000-0000-0000-0000-00000000000b', 'fb000000-0000-0000-0000-0000000000a1',
       'drawing', null, 'Plan.dwg', 'application/octet-stream', 9000000, 'dwg', false, null, null, null,
       (select id from _f where k = 'dlobby')) $$,
  'a drawing in its working format goes into a document drawer');
select throws_ok(
  $$ select wall_file_add('fd670000-0000-0000-0000-00000000000c', 'fb000000-0000-0000-0000-0000000000a1',
       'drawing', null, 'Setup.exe', 'application/octet-stream', 10, 'exe', false, null, null) $$,
  '23514', 'That kind of file is not accepted', 'a file that is none of the working formats does not');

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_file_add('fd670000-0000-0000-0000-00000000000d', 'fb000000-0000-0000-0000-0000000000a1',
       'before_photo', null, 'Wall.psd', 'application/octet-stream', 10, 'psd', false, null, null) $$,
  '23514', 'That drawer takes pictures only', 'a drawer of photos takes pictures only');
select lives_ok(
  $$ select wall_file_add('fd670000-0000-0000-0000-00000000000e', 'fb000000-0000-0000-0000-0000000000a1',
       'before_photo', null, 'Wall.png', 'image/png', 10, 'png', false, null, null) $$,
  'and still takes them');

reset role;
select ok(
  (select 'application/octet-stream' = any (allowed_mime_types) from storage.buckets where id = 'walls'),
  'the bucket takes a file with no type of its own');

-- ── A project deleted takes its folders ──────────────────────────────────────

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_delete('fb000000-0000-0000-0000-0000000000a1',
       (select code from walls where id = 'fb000000-0000-0000-0000-0000000000a1')) $$,
  'a project with folders is deleted');
reset role;
select is(
  (select count(*) from wall_folders where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  0::bigint, 'and its folders go with it');

-- ── Who may call what ────────────────────────────────────────────────────────

select tests.clear_auth();
select is(
  (select bool_or(has_function_privilege('anon', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('wall_folder_create', 'wall_folder_ensure', 'wall_folder_rename',
                        'wall_folder_move', 'wall_folder_remove', 'wall_folder_delete', 'wall_file_add')),
  false, 'a visitor who is not signed in calls none of it');
select is(
  (select bool_and(has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('wall_folder_create', 'wall_folder_ensure', 'wall_folder_rename',
                        'wall_folder_move', 'wall_folder_remove', 'wall_folder_delete', 'wall_file_add')),
  true, 'a signed-in person can');
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'wall\_folder\_%'),
  6::bigint, 'six functions write the folders (the sixth removes one with what is in it: file 69)');
select is(
  (select bool_or(has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname in ('wall_folder_path', 'wall_folder_depth', 'wall_folder_name',
                        'wall_folder_place', 'wall_drawer_open', 'wall_work_exts')),
  false, 'and what they rest on is called by nobody directly');
select is(
  (select relrowsecurity from pg_class where oid = 'public.wall_folders'::regclass),
  true, 'the table of folders is closed to anything but its policy');
select is(
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'wall_folders' and cmd <> 'SELECT'),
  0::bigint, 'which only reads');

select * from finish();
rollback;
