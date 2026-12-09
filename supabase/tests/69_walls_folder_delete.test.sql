-- Display Walls · tests 69 (20261213100000_wall_folder_delete.sql).
--
-- REMOVING A FOLDER REMOVES WHAT IS IN IT (Alex Mattos, 9 Dec 2026, the day
-- folders went live: he removed a folder he had added to the wrong drawer and
-- its five pictures stayed behind, to be removed one by one). The folder, the
-- folders inside it and every document in them go together, after the screen
-- has asked. Whoever may remove each of those files may remove the folder:
-- the drawer's people and admins any, anybody else only a folder holding
-- nothing but what they added themselves.
--
-- People: Alex and Gabriela (module admins), Kelcy (wall-only, Design), David
-- (wall-only, Installation), TJ (rep, not in the module), the other
-- organisation's admin. Walls: a1 open, a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

create temp table _f (k text primary key, id uuid);
grant select, insert on _f to authenticated;
create temp table _p (k text primary key, paths text[]);
grant select, insert on _p to authenticated;

delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1'
   and (kind like 'file\_%' or kind like 'folder\_%');

insert into storage.objects (bucket_id, name)
select 'walls', '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/' || v.id || '/original.png'
from (values
  ('fd690000-0000-0000-0000-000000000001'), ('fd690000-0000-0000-0000-000000000002'),
  ('fd690000-0000-0000-0000-000000000003'), ('fd690000-0000-0000-0000-000000000004'),
  ('fd690000-0000-0000-0000-000000000005'), ('fd690000-0000-0000-0000-000000000006'),
  ('fd690000-0000-0000-0000-000000000007')
) as v(id);

insert into wall_folders (id, org_id, wall_id, kind, name)
values ('fd690000-0000-0000-0000-0000000000a3', '11111111-1111-1111-1111-111111111111',
        'fb000000-0000-0000-0000-0000000000a3', 'rendering', 'Kept');

-- Renderings: Lobby ( View 1, Option A ( View 2 with two versions ) ), and View 4 at the top.
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
insert into _f select 'lobby', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, 'Lobby');
insert into _f select 'a', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering',
  (select id from _f where k = 'lobby'), 'Option A');
insert into _f select 'empty', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, 'Empty');
select wall_file_add('fd690000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'View 1.png', 'image/png', 10, 'png', false, null, null, null, (select id from _f where k = 'lobby'));
select wall_file_add('fd690000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'View 2.png', 'image/png', 10, 'png', false, null, null, null, (select id from _f where k = 'a'));
select wall_file_add('fd690000-0000-0000-0000-000000000003', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'View 2 rev.png', 'image/png', 10, 'png', false, null, null, 'fd690000-0000-0000-0000-000000000002');
select wall_file_add('fd690000-0000-0000-0000-000000000004', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'View 4.png', 'image/png', 10, 'png', false, null, null);

-- ── Who may ──────────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_folder_delete((select id from _f where k = 'lobby')) $$,
  '42501', null, 'another team removes no folder of the drawer');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_folder_delete((select id from _f where k = 'lobby')) $$,
  '42501', null, 'nor does a rep who is not in the module');

reset role;
select tests.authenticate_as('alex@acme.test', 'acme-test');
select throws_ok(
  $$ select wall_folder_delete((select id from _f where k = 'lobby')) $$,
  '42501', null, 'nor the other organisation''s admin');

reset role;
select is(
  (select count(*) from wall_files where wall_id = 'fb000000-0000-0000-0000-0000000000a1'
     and id::text like 'fd690000-%'),
  4::bigint, 'and nothing went');

-- ── The folder and everything in it ──────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ insert into _p select 'lobby', wall_folder_delete((select id from _f where k = 'lobby')) $$,
  'the drawer''s people remove a folder with what is in it');
reset role;
select is(
  (select count(*) from wall_folders where id in (select id from _f where k in ('lobby', 'a'))),
  0::bigint, 'the folder is gone, and the folder inside it');
select is(
  (select count(*) from wall_files where id in
    ('fd690000-0000-0000-0000-000000000001', 'fd690000-0000-0000-0000-000000000002',
     'fd690000-0000-0000-0000-000000000003')),
  0::bigint, 'with every document in them, every version');
select is(
  (select count(*) from wall_documents where id in
    ('fd690000-0000-0000-0000-000000000001', 'fd690000-0000-0000-0000-000000000002')),
  0::bigint, 'and nothing is left of the documents');
select is(
  (select count(*) from wall_files where id = 'fd690000-0000-0000-0000-000000000004'),
  1::bigint, 'a document outside the folder stays');
select is(
  (select count(*) from wall_folders where id = (select id from _f where k = 'empty')),
  1::bigint, 'and so does another folder');
select is(
  (select array(select unnest(paths) order by 1) from _p where k = 'lobby'),
  array[
    '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/fd690000-0000-0000-0000-000000000001/original.png',
    '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/fd690000-0000-0000-0000-000000000002/original.png',
    '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/fd690000-0000-0000-0000-000000000003/original.png'],
  'what it hands back is every stored object to take out of the bucket');
select is(
  (select array[step_no::text, params ->> 'kind', params ->> 'name', params ->> 'docs', params ->> 'folders',
                coalesce(params ->> 'path', 'top')]
     from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'folder_deleted'),
  array['2', 'rendering', 'Lobby', '2', '1', 'top'],
  'one line in the history says the folder, and how much went with it');
select is(
  (select array(select jsonb_array_elements_text(params -> 'names') order by 1) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'folder_deleted'),
  array['View 1.png', 'View 2 rev.png'], 'and keeps the documents'' names, as they stood');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_removed'),
  0::bigint, 'not a line for each file');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  wall_folder_delete((select id from _f where k = 'empty')), '{}'::text[],
  'an empty folder goes, with nothing to take out of the bucket');
select throws_ok(
  $$ select wall_folder_delete((select id from _f where k = 'empty')) $$,
  '42501', null, 'and is not removed twice');

-- ── A folder holding what others added ───────────────────────────────────────

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
insert into _f select 'mine', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'additional', null, 'Mine');
insert into _f select 'shared', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'additional', null, 'Shared');
select wall_file_add('fd690000-0000-0000-0000-000000000005', 'fb000000-0000-0000-0000-0000000000a1',
  'additional', null, 'My note.png', 'image/png', 10, 'png', false, null, null, null, (select id from _f where k = 'mine'));
select wall_file_add('fd690000-0000-0000-0000-000000000006', 'fb000000-0000-0000-0000-0000000000a1',
  'additional', null, 'My other.png', 'image/png', 10, 'png', false, null, null, null, (select id from _f where k = 'shared'));
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select wall_file_add('fd690000-0000-0000-0000-000000000007', 'fb000000-0000-0000-0000-0000000000a1',
  'additional', null, 'Hers.png', 'image/png', 10, 'png', false, null, null, null, (select id from _f where k = 'shared'));

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_folder_delete((select id from _f where k = 'shared')) $$,
  '42501', 'This folder holds files that others added: only the drawer''s team or an admin removes it',
  'a folder holding somebody else''s file is not removed by a member with no hand in the drawer');
select is(
  (select count(*) from wall_files where id in
    ('fd690000-0000-0000-0000-000000000006', 'fd690000-0000-0000-0000-000000000007')),
  2::bigint, 'and both files are still there');
select lives_ok(
  $$ select wall_folder_delete((select id from _f where k = 'mine')) $$,
  'a folder holding only what the member added goes');
select is(
  (select count(*) from wall_files where id = 'fd690000-0000-0000-0000-000000000005'),
  0::bigint, 'with the member''s own file');

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_folder_delete((select id from _f where k = 'shared')) $$,
  'an admin of the module removes the folder others filled');
select is(
  (select count(*) from wall_files where id in
    ('fd690000-0000-0000-0000-000000000006', 'fd690000-0000-0000-0000-000000000007')),
  0::bigint, 'and both files go');

-- ── A finished wall; the older way stays for a screen not yet reloaded ──────

select throws_ok(
  $$ select wall_folder_delete('fd690000-0000-0000-0000-0000000000a3') $$,
  '23514', null, 'a finished wall loses no folder');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
insert into _f select 'old', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, 'Old way');
select wall_folder_move('fb000000-0000-0000-0000-0000000000a1', 'rendering',
  array['fd690000-0000-0000-0000-000000000004']::uuid[], '{}'::uuid[], (select id from _f where k = 'old'));
select lives_ok(
  $$ select wall_folder_remove((select id from _f where k = 'old')) $$,
  'a screen from before this still takes a folder away its own way');
select is(
  (select count(*) from wall_files where id = 'fd690000-0000-0000-0000-000000000004'),
  1::bigint, 'which keeps what was in it, as that screen said it would');

-- ── Who may call what ────────────────────────────────────────────────────────

reset role;
select tests.clear_auth();
select is(
  has_function_privilege('anon', 'public.wall_folder_delete(uuid)', 'execute'),
  false, 'a visitor who is not signed in cannot call it');
select is(
  has_function_privilege('authenticated', 'public.wall_folder_delete(uuid)', 'execute'),
  true, 'a signed-in person can');
select is(
  (select prosecdef from pg_proc where oid = 'public.wall_folder_delete(uuid)'::regprocedure),
  true, 'it runs with the database''s own hand, checking the caller itself');
select is(
  (select count(*) from wall_documents d
    where d.wall_id = 'fb000000-0000-0000-0000-0000000000a1'
      and not exists (select 1 from wall_files f where f.doc_id = d.id)),
  0::bigint, 'no document is left without a file');
select is(
  (select count(*) from wall_documents d
    where d.folder_id is not null and not exists (select 1 from wall_folders f where f.id = d.folder_id)),
  0::bigint, 'and none points at a folder that is gone');
select is(
  (select count(*) from wall_folders f
    where f.parent_id is not null and not exists (select 1 from wall_folders p where p.id = f.parent_id)),
  0::bigint, 'nor does any folder');

select * from finish();
rollback;
