-- Display Walls · tests 79 (20261223100000_wall_file_comments.sql).
--
-- COMMENTS ON A RENDERING (15 Dec 2026): any member of the module says
-- something of one picture; only its author changes or removes it; a finished
-- project takes none; nobody outside the module reads them.
--
-- People: Alex (module admin), Kelcy (Design), David (Installation), TJ (rep,
-- not in the module). Walls: a1 open, a4 the other organisation's.

begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, file_name, mime_type, size_bytes)
values
  ('fd790000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   'fb000000-0000-0000-0000-0000000000a1', 'rendering',
   'fd790000-0000-0000-0000-000000000001', 't79a/original.png', 'OPT1.png', 'image/png', 10),
  ('fd790000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
   'fb000000-0000-0000-0000-0000000000a1', 'drawing',
   'fd790000-0000-0000-0000-000000000002', 't79b/original.png', 'Plan.png', 'image/png', 10);

-- ── Saying something ─────────────────────────────────────────────────────────

select tests.authenticate_as('david@installer.test', 'gmx-us');
select lives_ok(
  $$ select wall_file_comment_add('fd790000-0000-0000-0000-000000000001', E'  Signs on this wall, please.\n ') $$,
  'any member comments a rendering, whoever the step is with');
reset role;
select is(
  (select array[body, wall_id::text, (edited_at is null)::text] from wall_file_comments
    where file_id = 'fd790000-0000-0000-0000-000000000001'),
  array['Signs on this wall, please.', 'fb000000-0000-0000-0000-0000000000a1', 'true'],
  'it is kept trimmed, on its file and its project, not edited');
select is(
  (select array[kind::text, params ->> 'did', params ->> 'file'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' order by seq desc limit 1),
  array['file_comment', 'added', 'OPT1.png'], 'the history says which picture, not the words');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_comment_add('fd790000-0000-0000-0000-000000000001', 'The counter is 96 inches.') $$,
  'a second person adds another');
select is(
  (select count(*) from wall_file_comments), 2::bigint, 'and reads both');
select is(
  (select author_id from wall_file_comments where body like 'The counter%'),
  'c0000000-0000-0000-0000-000000000022'::uuid, 'signed by the session');
select throws_ok(
  $$ select wall_file_comment_add('fd790000-0000-0000-0000-000000000001', E' \n ') $$,
  '23514', 'A comment needs words', 'an empty comment is refused');
select throws_ok(
  $$ select wall_file_comment_add('fd790000-0000-0000-0000-000000000001', repeat('a', 4001)) $$,
  '23514', 'A comment has four thousand characters at most', 'so is one too long');
select throws_ok(
  $$ select wall_file_comment_add('fd790000-0000-0000-0000-000000000002', 'on a drawing') $$,
  '23514', 'Comments are kept on renderings', 'another kind of file takes none');
select throws_ok(
  $$ select wall_file_comment_add('fd790000-0000-0000-0000-0000000000ff', 'nowhere') $$,
  '23514', 'No such file', 'nor does a file that is not there');
select throws_ok(
  $$ insert into wall_file_comments (org_id, wall_id, file_id, author_id, body)
     values ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000a1',
             'fd790000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000021', 'signed as Alex') $$,
  '42501', null, 'a comment is not inserted by hand');

-- ── Changing and removing: the author, nobody else ───────────────────────────

select lives_ok(
  $$ select wall_file_comment_edit((select id from wall_file_comments where body like 'The counter%'), 'The counter is 98 inches.') $$,
  'its author changes it');
select is(
  (select array[body, (edited_at is not null)::text] from wall_file_comments where body like 'The counter%'),
  array['The counter is 98 inches.', 'true'], 'the words are the new ones and it says it was edited');
select throws_ok(
  $$ select wall_file_comment_edit((select id from wall_file_comments where body like 'The counter%'), ' ') $$,
  '23514', 'A comment needs words', 'it is not changed into nothing');
reset role;

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_file_comment_edit((select id from wall_file_comments where body like 'The counter%'), 'by the admin') $$,
  '42501', 'Only who wrote a comment changes it', 'an admin of the module does not change somebody else''s');
select throws_ok(
  $$ select wall_file_comment_remove((select id from wall_file_comments where body like 'The counter%')) $$,
  '42501', 'Only who wrote a comment changes it', 'nor removes it');
reset role;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_comment_remove((select id from wall_file_comments where body like 'The counter%')) $$,
  'its author removes it');
select is(
  (select array_agg(body) from wall_file_comments), array['Signs on this wall, please.'], 'the other one stays');
reset role;

-- ── Somebody outside, a finished project, a removed version ──────────────────

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(
  (select count(*) from wall_file_comments), 0::bigint, 'somebody outside the module reads none');
select throws_ok(
  $$ select wall_file_comment_add('fd790000-0000-0000-0000-000000000001', 'hello') $$,
  '42501', 'You are not in Display Walls', 'and adds none');
reset role;
select is(
  has_function_privilege('anon', 'public.wall_file_comment_add(uuid, text, jsonb)', 'execute'), false,
  'nobody without a session calls it');

update walls set completed_at = now(), completed_by = 'c0000000-0000-0000-0000-000000000021'
 where id = 'fb000000-0000-0000-0000-0000000000a1';
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_file_comment_add('fd790000-0000-0000-0000-000000000001', 'after the end') $$,
  '23514', 'A finished or archived wall takes no edit', 'a finished project takes no comment');
select throws_ok(
  $$ select wall_file_comment_edit((select id from wall_file_comments limit 1), 'after the end') $$,
  '23514', 'A finished or archived wall takes no edit', 'nor a change to one');
reset role;

delete from wall_files where id = 'fd790000-0000-0000-0000-000000000001';
select is(
  (select count(*) from wall_file_comments where file_id = 'fd790000-0000-0000-0000-000000000001'),
  0::bigint, 'a removed version takes what was said of it along');

select * from finish();
rollback;
