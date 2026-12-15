-- Display Walls · tests 80 (20261224100000_wall_file_comment_marks.sql).
--
-- THE PEN (15 Dec 2026): a comment on a rendering may carry a drawing, lines
-- and short texts; with one it needs no words; a shape that is not a drawing
-- is refused. People and walls as in 79.

begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, file_name, mime_type, size_bytes)
values
  ('fd800000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   'fb000000-0000-0000-0000-0000000000a1', 'rendering',
   'fd800000-0000-0000-0000-000000000001', 't80a/original.png', 'OPT1.png', 'image/png', 10);

select tests.authenticate_as('david@installer.test', 'gmx-us');
select lives_ok(
  $$ select wall_file_comment_add('fd800000-0000-0000-0000-000000000001', '',
       '[{"kind":"line","points":[[0.1,0.2],[0.3,0.2]],"extra":1},{"kind":"text","at":[0.2,0.18],"text":" 96 in "}]') $$,
  'a drawing needs no words');
select is(
  (select marks from wall_file_comments where file_id = 'fd800000-0000-0000-0000-000000000001'),
  '[{"kind":"line","points":[[0.1,0.2],[0.3,0.2]]},{"kind":"text","at":[0.2,0.18],"text":"96 in"}]'::jsonb,
  'it is kept as lines and texts, and nothing else that was sent');
reset role;
select is(
  (select params ->> 'did' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' order by seq desc limit 1),
  'drew', 'the history says somebody drew');

select tests.authenticate_as('david@installer.test', 'gmx-us');
select lives_ok(
  $$ select wall_file_comment_edit((select id from wall_file_comments where marks is not null), 'The counter') $$,
  'words are added to it later');
select lives_ok(
  $$ select wall_file_comment_edit((select id from wall_file_comments where marks is not null), ' ') $$,
  'and taken away again: the drawing speaks for it');
select is(
  (select array[body, jsonb_array_length(marks)::text] from wall_file_comments where marks is not null),
  array['', '2'], 'changing the words leaves the drawing as it was');

select lives_ok(
  $$ select wall_file_comment_add('fd800000-0000-0000-0000-000000000001', 'no drawing') $$,
  'a page opened before today still adds its comment');
select lives_ok(
  $$ select wall_file_comment_add('fd800000-0000-0000-0000-000000000001', 'an empty one', '[]') $$,
  'an empty drawing is no drawing');
select is(
  (select count(*) from wall_file_comments where marks is null
      and file_id = 'fd800000-0000-0000-0000-000000000001'), 2::bigint, 'and neither keeps one');
select throws_ok(
  $$ select wall_file_comment_add('fd800000-0000-0000-0000-000000000001', '', '[]') $$,
  '23514', 'A comment needs words', 'nothing drawn and nothing said is refused');
select throws_ok(
  $$ select wall_file_comment_add('fd800000-0000-0000-0000-000000000001', 'x', '[{"kind":"line","points":[[0.1,1.2]]}]') $$,
  '23514', 'That is not a drawing', 'a point outside the picture is refused');
select throws_ok(
  $$ select wall_file_comment_add('fd800000-0000-0000-0000-000000000001', 'x', '[{"kind":"line","points":[["a",0.2]]}]') $$,
  '23514', 'That is not a drawing', 'so is one that is not numbers');
select throws_ok(
  $$ select wall_file_comment_add('fd800000-0000-0000-0000-000000000001', 'x', '[{"kind":"circle"}, 3]') $$,
  '23514', 'That is not a drawing', 'and a shape nobody knows');
select throws_ok(
  $$ select wall_file_comment_add('fd800000-0000-0000-0000-000000000001', 'x',
       jsonb_build_array(jsonb_build_object('kind', 'text', 'at', '[0.1,0.1]'::jsonb, 'text', repeat('a', 31)))) $$,
  '23514', 'A text on the picture has one to thirty characters', 'a long text belongs in the comment');
select throws_ok(
  $$ select wall_file_comment_add('fd800000-0000-0000-0000-000000000001', 'x',
       (select jsonb_agg('{"kind":"line","points":[[0.1,0.1]]}'::jsonb) from generate_series(1, 201))) $$,
  '23514', 'There is too much on this drawing', 'a drawing has an end');
reset role;

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((select count(*) from wall_file_comments), 0::bigint, 'somebody outside the module sees no drawing');
reset role;

select * from finish();
rollback;
