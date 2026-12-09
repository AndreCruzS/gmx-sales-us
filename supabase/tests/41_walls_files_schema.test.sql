-- Display Walls · tests 41 (20261203100000_wall_files_and_surfaces.sql).
--
-- The two tables phase 2 starts with — a wall's surfaces and its documents —
-- and the private bucket the documents live in. Nothing here is written by a
-- client: the tables are read by the module's members and written by wall_*
-- functions only (tests 42).
--
-- People: Kelcy (wall-only, Design), TJ (rep, not in the module).

begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

select has_table('public', 'wall_surfaces', 'surfaces have their table');
select has_table('public', 'wall_files', 'documents have their table');
select has_function('private', 'wall_file_step_key', array['text'], 'a kind knows its step');
select has_function('private', 'wall_step_no', array['uuid', 'text'], 'a step key knows its number');

select is(private.wall_file_step_key('surface_photo'), 'general', 'surface photos belong to step 1 (the flow of 8 Dec)');
select is(private.wall_file_step_key('completed_photo'), 'installation', 'the finished display belongs to installation');
select is(private.wall_file_step_key('additional'), null, 'additional documents belong to no step');
select is(
  private.wall_step_no('11111111-1111-1111-1111-111111111111', 'renderings'), 2,
  'Design & Rendering is step 2 here');

-- The rules the tables keep by themselves.
select throws_ok(
  $$ insert into wall_surfaces (org_id, wall_id, position, name, kind, width_in) values
       ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000a1',
        1, 'Main Wall', 'wall', 0) $$,
  '23514', null, 'a measure is nothing or more than zero');
select throws_ok(
  $$ insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, file_name, mime_type, size_bytes)
     values ('fc000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
             'fb000000-0000-0000-0000-0000000000a1', 'surface_photo',
             'fc000000-0000-0000-0000-000000000001', 'x/y/z/original.jpg', 'a.jpg', 'image/jpeg', 10) $$,
  '23514', null, 'a surface photo names its surface');
insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, file_name, mime_type, size_bytes)
values ('fc000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
        'fb000000-0000-0000-0000-0000000000a1', 'rendering',
        'fc000000-0000-0000-0000-000000000002', 'x/y/2/original.png', 'r.png', 'image/png', 10);
select throws_ok(
  $$ insert into wall_files (id, org_id, wall_id, kind, doc_id, version_no, storage_path, file_name, mime_type, size_bytes)
     values ('fc000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
             'fb000000-0000-0000-0000-0000000000a1', 'rendering',
             'fc000000-0000-0000-0000-000000000002', 1, 'x/y/3/original.png', 'r2.png', 'image/png', 10) $$,
  '23505', null, 'two versions of a document never share a number');
select throws_ok(
  $$ insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, file_name, mime_type, size_bytes)
     values ('fc000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111',
             'fb000000-0000-0000-0000-0000000000a1', 'selfie',
             'fc000000-0000-0000-0000-000000000004', 'x/y/4/original.png', 's.png', 'image/png', 10) $$,
  '23514', null, 'a document goes in a known drawer');

-- The bucket.
select is(
  (select public from storage.buckets where id = 'walls'), false, 'the bucket is private');
select is(
  (select file_size_limit from storage.buckets where id = 'walls'), 52428800::bigint,
  'and takes 50 MB a file');
select ok(
  (select allowed_mime_types @> array['image/heic', 'application/pdf', 'text/csv']
     from storage.buckets where id = 'walls'),
  'photos from a phone, PDFs and spreadsheets are let in');

-- Kelcy: a member reads, and writes nothing by hand.
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select count(*) from wall_files where id = 'fc000000-0000-0000-0000-000000000002'),
  1::bigint, 'a member reads the wall''s documents');
select lives_ok($$ select count(*) from wall_surfaces $$, 'and its surfaces');
select throws_ok(
  $$ insert into wall_surfaces (org_id, wall_id, position, name, kind) values
       ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000a1',
        1, 'Mine', 'wall') $$,
  '42501', null, 'a client cannot insert a surface');
select throws_ok(
  $$ insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, file_name, mime_type, size_bytes)
     values ('fc000000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111',
             'fb000000-0000-0000-0000-0000000000a1', 'rendering',
             'fc000000-0000-0000-0000-000000000005', 'x/y/5/original.png', 'f.png', 'image/png', 10) $$,
  '42501', null, 'nor register a document');

-- TJ: in the organisation, not in the module.
reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((select count(*) from wall_files), 0::bigint, 'outside the module, no document');
select is((select count(*) from wall_surfaces), 0::bigint, 'and no surface');

select * from finish();
rollback;
