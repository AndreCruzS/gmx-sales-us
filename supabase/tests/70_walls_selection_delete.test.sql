-- Display Walls · tests 70 (20261214100000_wall_selection_delete.sql).
--
-- REMOVING WHAT IS TICKED (Andre, 9 Dec 2026: "acrescenta o remove no select").
-- In a drawer's Select mode the documents and folders that are ticked are
-- removed together: every version of each document, and a ticked folder with
-- the folders and documents in it. Alex had removed five pictures one by one.
--
--   * Whoever may remove each of the files may remove the selection (the
--     drawer's people and admins any; anybody else only what they added).
--   * ONLY WHAT THE SCREEN SHOWED: the call says how many documents and
--     folders go in all. If what is ticked is not that by now — something was
--     added, or one of them is gone — nothing is removed.
--   * Everything ticked must be of the drawer named: a document of another
--     drawer, on a surface or on a sign piece is never removed this way.
--
-- People: Alex and Gabriela (module admins), Kelcy (wall-only, Design), David
-- (wall-only, Installation), TJ (rep, not in the module), the other
-- organisation's admin. Walls: a1 open, a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

create temp table _f (k text primary key, id uuid);
grant select, insert on _f to authenticated;
create temp table _p (k text primary key, paths text[]);
grant select, insert on _p to authenticated;

delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1'
   and (kind like 'file\_%' or kind like 'folder\_%' or kind = 'selection_removed');

insert into storage.objects (bucket_id, name)
select 'walls', '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/' || v.id || '/original.png'
from (values
  ('fd700000-0000-0000-0000-000000000001'), ('fd700000-0000-0000-0000-000000000002'),
  ('fd700000-0000-0000-0000-000000000003'), ('fd700000-0000-0000-0000-000000000004'),
  ('fd700000-0000-0000-0000-000000000005'), ('fd700000-0000-0000-0000-000000000006'),
  ('fd700000-0000-0000-0000-000000000007'), ('fd700000-0000-0000-0000-000000000008'),
  ('fd700000-0000-0000-0000-000000000009'), ('fd700000-0000-0000-0000-00000000000a')
) as v(id);

-- A rendering on the FINISHED wall.
insert into wall_documents (id, org_id, wall_id, last_version)
values ('fd700000-0000-0000-0000-0000000000a3', '11111111-1111-1111-1111-111111111111',
        'fb000000-0000-0000-0000-0000000000a3', 1);
insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, file_name, mime_type, size_bytes)
values ('fd700000-0000-0000-0000-0000000000a3', '11111111-1111-1111-1111-111111111111',
        'fb000000-0000-0000-0000-0000000000a3', 'rendering',
        'fd700000-0000-0000-0000-0000000000a3', 'done70/original.png', 'Done.png', 'image/png', 10);

-- Renderings, as Kelcy leaves them:
--   at the top: One, Two (two versions), Three
--   F ( In F ) > G ( In G )        H ( In H )
-- and a drawing in the drawings' drawer.
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
insert into _f select 'f', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, 'F');
insert into _f select 'g', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering',
  (select id from _f where k = 'f'), 'G');
insert into _f select 'h', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'rendering', null, 'H');
insert into _f select 'dfolder', wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'drawing', null, 'Plans');
select wall_file_add('fd700000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'One.png', 'image/png', 10, 'png', false, null, null);
select wall_file_add('fd700000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'Two.png', 'image/png', 10, 'png', false, null, null);
select wall_file_add('fd700000-0000-0000-0000-000000000003', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'Two rev.png', 'image/png', 10, 'png', false, null, null, 'fd700000-0000-0000-0000-000000000002');
select wall_file_add('fd700000-0000-0000-0000-000000000004', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'Three.png', 'image/png', 10, 'png', false, null, null);
select wall_file_add('fd700000-0000-0000-0000-000000000005', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'In F.png', 'image/png', 10, 'png', false, null, null, null, (select id from _f where k = 'f'));
select wall_file_add('fd700000-0000-0000-0000-000000000006', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'In G.png', 'image/png', 10, 'png', false, null, null, null, (select id from _f where k = 'g'));
select wall_file_add('fd700000-0000-0000-0000-000000000007', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'In H.png', 'image/png', 10, 'png', false, null, null, null, (select id from _f where k = 'h'));
select wall_file_add('fd700000-0000-0000-0000-000000000008', 'fb000000-0000-0000-0000-0000000000a1',
  'drawing', null, 'Plan.png', 'image/png', 10, 'png', false, null, null);

-- ── Who may ──────────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       array['fd700000-0000-0000-0000-000000000001']::uuid[], '{}'::uuid[], 1, 0) $$,
  '42501', null, 'another team removes nothing ticked in the drawer');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       array['fd700000-0000-0000-0000-000000000001']::uuid[], '{}'::uuid[], 1, 0) $$,
  '42501', null, 'nor does a rep who is not in the module');

reset role;
select tests.authenticate_as('alex@acme.test', 'acme-test');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       array['fd700000-0000-0000-0000-000000000001']::uuid[], '{}'::uuid[], 1, 0) $$,
  '42501', null, 'nor the other organisation''s admin');

-- ── Only what the screen showed, and only of this drawer ─────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering', '{}'::uuid[], '{}'::uuid[], 0, 0) $$,
  '23514', 'Nothing is ticked', 'nothing ticked removes nothing');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering', '{}'::uuid[],
       array[(select id from _f where k = 'f')], 1, 2) $$,
  '23514', 'What is ticked changed since the page was read: look at it again',
  'a ticked folder holding more documents than the screen showed is not removed');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering', '{}'::uuid[],
       array[(select id from _f where k = 'f')], 2, 1) $$,
  '23514', 'What is ticked changed since the page was read: look at it again',
  'nor one holding more folders');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       array['fd700000-0000-0000-0000-000000000001', 'fd700000-0000-0000-0000-0000000000ff']::uuid[], '{}'::uuid[], 2, 0) $$,
  '23514', 'What is ticked changed since the page was read: look at it again',
  'a ticked document that is gone stops the whole removal');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       array['fd700000-0000-0000-0000-000000000001', 'fd700000-0000-0000-0000-000000000008']::uuid[], '{}'::uuid[], 2, 0) $$,
  '23514', 'What is ticked changed since the page was read: look at it again',
  'a document of another drawer is not removed as a rendering');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering', '{}'::uuid[],
       array[(select id from _f where k = 'dfolder')], 0, 1) $$,
  '23514', 'What is ticked changed since the page was read: look at it again',
  'nor a folder of another drawer');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       array['fd700000-0000-0000-0000-0000000000a3']::uuid[], '{}'::uuid[], 1, 0) $$,
  '23514', 'What is ticked changed since the page was read: look at it again',
  'nor a document of another project');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       array['fd700000-0000-0000-0000-000000000001']::uuid[], '{}'::uuid[], null, null) $$,
  '23514', null, 'and a call that says nothing of what it saw removes nothing');
reset role;
select is(
  (select count(*) from wall_files where wall_id = 'fb000000-0000-0000-0000-0000000000a1'
     and id::text like 'fd700000-%'),
  8::bigint, 'after all that, every file is still there');
select is(
  (select count(*) from wall_folders where id in (select id from _f)),
  4::bigint, 'and every folder');

-- ── Documents and a folder, together ─────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ insert into _p select 'sel', wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       array['fd700000-0000-0000-0000-000000000001', 'fd700000-0000-0000-0000-000000000002']::uuid[],
       array[(select id from _f where k = 'f')], 4, 2) $$,
  'the drawer''s people remove what is ticked: two documents and a folder');
reset role;
select is(
  (select array_agg(id::text order by id) from wall_files
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and id::text like 'fd700000-%'),
  array['fd700000-0000-0000-0000-000000000004', 'fd700000-0000-0000-0000-000000000007',
        'fd700000-0000-0000-0000-000000000008'],
  'the ticked documents go with every version, the folder with what is in it at any depth; the rest stays');
select is(
  (select array_agg(name order by name) from wall_folders where id in (select id from _f)),
  array['H', 'Plans'], 'the ticked folder and the one inside it are gone; the others stay');
select is(
  (select count(*) from wall_documents where id in
    ('fd700000-0000-0000-0000-000000000001', 'fd700000-0000-0000-0000-000000000002',
     'fd700000-0000-0000-0000-000000000005', 'fd700000-0000-0000-0000-000000000006')),
  0::bigint, 'nothing is left of the documents');
select is(
  (select folder_id from wall_documents where id = 'fd700000-0000-0000-0000-000000000007'),
  (select id from _f where k = 'h'), 'a document in a folder that was not ticked is still in it');
select is(
  (select cardinality(paths) from _p where k = 'sel'), 5,
  'what it hands back is every stored object: one a version');
select is(
  (select array[step_no::text, params ->> 'kind', params ->> 'docs', params ->> 'folders',
                coalesce(params ->> 'path', 'top')]
     from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'selection_removed'),
  array['2', 'rendering', '4', '2', 'top'], 'one line in the history says how much went, and from where');
select is(
  (select array(select jsonb_array_elements_text(params -> 'names') order by 1) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'selection_removed'),
  array['In F.png', 'In G.png', 'One.png', 'Two rev.png'], 'and keeps the names, as they stood');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind in ('file_removed', 'folder_deleted')),
  0::bigint, 'not a line for each');

-- One document, from inside a folder: the line says where.
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'rendering',
       array['fd700000-0000-0000-0000-000000000007']::uuid[], '{}'::uuid[], 1, 0) $$,
  'one ticked document inside a folder is removed');
reset role;
select is(
  (select array[params ->> 'docs', params ->> 'path', params -> 'names' ->> 0] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'selection_removed'
      and params ->> 'path' = 'H'),
  array['1', 'H', 'In H.png'], 'the history says the folder it was in');

-- ── What others added ────────────────────────────────────────────────────────

select tests.authenticate_as('david@installer.test', 'gmx-us');
select wall_file_add('fd700000-0000-0000-0000-000000000009', 'fb000000-0000-0000-0000-0000000000a1',
  'additional', null, 'His.png', 'image/png', 10, 'png', false, null, null);
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select wall_file_add('fd700000-0000-0000-0000-00000000000a', 'fb000000-0000-0000-0000-0000000000a1',
  'additional', null, 'Hers.png', 'image/png', 10, 'png', false, null, null);
reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'additional',
       array['fd700000-0000-0000-0000-000000000009', 'fd700000-0000-0000-0000-00000000000a']::uuid[], '{}'::uuid[], 2, 0) $$,
  '42501', 'Some of what is ticked was added by others: only the drawer''s team or an admin removes it',
  'a member with no hand in the drawer does not remove what somebody else added');
select lives_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'additional',
       array['fd700000-0000-0000-0000-000000000009']::uuid[], '{}'::uuid[], 1, 0) $$,
  'and removes what they added themselves');
reset role;
select is(
  (select array_agg(id::text order by id) from wall_files
    where id in ('fd700000-0000-0000-0000-000000000009', 'fd700000-0000-0000-0000-00000000000a')),
  array['fd700000-0000-0000-0000-00000000000a'], 'the other person''s file is still there');
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'additional',
       array['fd700000-0000-0000-0000-00000000000a']::uuid[], '{}'::uuid[], 1, 0) $$,
  'an admin of the module removes it');

-- ── A finished wall, and a drawer with no Select ─────────────────────────────

select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a3', 'rendering',
       array['fd700000-0000-0000-0000-0000000000a3']::uuid[], '{}'::uuid[], 1, 0) $$,
  '23514', null, 'a finished wall loses nothing this way');
select throws_ok(
  $$ select wall_selection_delete('fb000000-0000-0000-0000-0000000000a1', 'surface_photo',
       array['fd700000-0000-0000-0000-000000000004']::uuid[], '{}'::uuid[], 1, 0) $$,
  '23514', null, 'the photos of a surface are not removed this way');

-- ── Who may call what, and what is left ──────────────────────────────────────

reset role;
select tests.clear_auth();
select is(
  has_function_privilege('anon', 'public.wall_selection_delete(uuid, text, uuid[], uuid[], int, int)', 'execute'),
  false, 'a visitor who is not signed in cannot call it');
select is(
  has_function_privilege('authenticated', 'public.wall_selection_delete(uuid, text, uuid[], uuid[], int, int)', 'execute'),
  true, 'a signed-in person can');
select is(
  (select array_agg(id::text order by id) from wall_files
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and id::text like 'fd700000-%'),
  array['fd700000-0000-0000-0000-000000000004', 'fd700000-0000-0000-0000-000000000008'],
  'the rendering that was never ticked and the drawing are untouched');
select is(
  (select count(*) from wall_files where id = 'fd700000-0000-0000-0000-0000000000a3'),
  1::bigint, 'and so is the finished wall''s rendering');
select is(
  (select count(*) from wall_documents d
    where d.wall_id = 'fb000000-0000-0000-0000-0000000000a1'
      and not exists (select 1 from wall_files f where f.doc_id = d.id)),
  0::bigint, 'no document is left without a file');
select is(
  (select count(*) from wall_documents d
    where d.folder_id is not null and not exists (select 1 from wall_folders f where f.id = d.folder_id)),
  0::bigint, 'and none points at a folder that is gone');

select * from finish();
rollback;
