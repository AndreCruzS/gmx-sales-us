-- Display Walls · tests 47 (20261205100000_wall_initial_and_final.sql).
--
-- Step 3 has TWO drawers of renderings: the initial ones and the final ones.
-- A rendering goes into either; one that was settled on is MOVED to the final
-- drawer whole — every version with it — and back if that was a mistake. Only
-- an initial drawer and its final one trade documents, only the step's team
-- (or an admin of the module) moves one, and the history says it. Marketing
-- has the same two drawers and the same rule.
--
-- People: Alex (module admin), Kelcy (wall-only, Design), David (wall-only,
-- Installation), TJ (rep, not in the module), the other organisation's admin.
-- Walls: a1 open, a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind like 'file\_%';

-- What "the browser uploaded": r1 a final rendering; r2 an initial one, r3 and
-- r4 its later versions; r5 David's attempt; r6 a drawing; r7 a marketing
-- sheet; r8 a final one.
insert into storage.objects (bucket_id, name)
select 'walls', '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/' || v.id || '/original.png'
from (values
  ('fd470000-0000-0000-0000-000000000001'), ('fd470000-0000-0000-0000-000000000002'),
  ('fd470000-0000-0000-0000-000000000003'), ('fd470000-0000-0000-0000-000000000004'),
  ('fd470000-0000-0000-0000-000000000005'), ('fd470000-0000-0000-0000-000000000006'),
  ('fd470000-0000-0000-0000-000000000007'), ('fd470000-0000-0000-0000-000000000008')
) as v(id);

-- A rendering on the FINISHED wall.
insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, file_name, mime_type, size_bytes)
values ('fd470000-0000-0000-0000-0000000000a3', '11111111-1111-1111-1111-111111111111',
        'fb000000-0000-0000-0000-0000000000a3', 'rendering',
        'fd470000-0000-0000-0000-0000000000a3', 'done47/original.png', 'done.png', 'image/png', 10);

-- ── The final drawer takes documents like the initial one ────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-0000000000a1',
       'final_rendering', null, 'Approved.png', 'image/png', 9000000, 'png', false, null, null) $$,
  'Design adds a final rendering');
select is(
  (select array[step_no::text, params ->> 'kind'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_added'
      and params ->> 'name' = 'Approved.png'),
  array['3', 'final_rendering'], 'the history has it on step 3, in its drawer');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000005', 'fb000000-0000-0000-0000-0000000000a1',
       'final_rendering', null, 'Mine.png', 'image/png', 10, 'png', false, null, null) $$,
  '42501', null, 'another team does not');

-- ── A rendering moves, whole ─────────────────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select wall_file_add('fd470000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'Lobby.png', 'image/png', 9000000, 'png', false, null, null);
select wall_file_add('fd470000-0000-0000-0000-000000000003', 'fb000000-0000-0000-0000-0000000000a1',
  'rendering', null, 'Lobby rev.png', 'image/png', 9100000, 'png', false, null, null,
  'fd470000-0000-0000-0000-000000000002');

select lives_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'final_rendering') $$,
  'Design moves an initial rendering to the final ones');
select is(
  (select array_agg(kind order by version_no) from wall_files
    where doc_id = 'fd470000-0000-0000-0000-000000000002'),
  array['final_rendering', 'final_rendering'], 'every version goes with it, named by any one of them');
select is(
  (select array_agg(version_no order by version_no) from wall_files
    where doc_id = 'fd470000-0000-0000-0000-000000000002'),
  array[1, 2], 'and keeps its number');
select is(
  (select array[step_no::text, params ->> 'name', params ->> 'from', params ->> 'to',
                params ->> 'doc_id'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_moved'),
  array['3', 'Lobby rev.png', 'rendering', 'final_rendering', 'fd470000-0000-0000-0000-000000000002'],
  'the history says what moved, from where to where, by the name it has now');
select is(
  (select actor_id from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_moved'),
  (select (wall_me() ->> 'membership_id')::uuid), 'and who moved it');
select is(
  (select kind from wall_files where id = 'fd470000-0000-0000-0000-000000000001'),
  'final_rendering', 'the other documents stay where they were');

select throws_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000004', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'Lobby rev2.png', 'image/png', 9200000, 'png', false, null, null,
       'fd470000-0000-0000-0000-000000000003') $$,
  '23514', null, 'its next version no longer goes into the drawer it left');
select lives_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000004', 'fb000000-0000-0000-0000-0000000000a1',
       'final_rendering', null, 'Lobby rev2.png', 'image/png', 9200000, 'png', false, null, null,
       'fd470000-0000-0000-0000-000000000003') $$,
  'it goes into the one it is in');
select is(
  (select version_no from wall_files where id = 'fd470000-0000-0000-0000-000000000004'), 3,
  'as version 3');

select lives_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000004', 'rendering') $$,
  'and it moves back');
select is(
  (select array_agg(distinct kind) from wall_files where doc_id = 'fd470000-0000-0000-0000-000000000002'),
  array['rendering'], 'all three versions');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_moved'),
  2::bigint, 'with a second line in the history');

-- ── Only those two drawers trade documents ───────────────────────────────────

select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'rendering') $$,
  '23514', null, 'a document is not moved to the drawer it is in');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'takeoff') $$,
  '23514', null, 'a rendering does not become a take-off file');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'nowhere') $$,
  '23514', null, 'nor goes to a drawer that does not exist');

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select wall_file_add('fd470000-0000-0000-0000-000000000006', 'fb000000-0000-0000-0000-0000000000a1',
  'drawing', null, 'Plan.png', 'image/png', 10, 'png', false, null, null);
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000006', 'final_rendering') $$,
  '23514', null, 'a drawing does not become a rendering, even for an admin');
select lives_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'final_rendering') $$,
  'an admin of the module moves a rendering');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-0000000000a3', 'final_rendering') $$,
  '23514', null, 'a finished wall keeps its documents where they are');

-- ── Marketing has the same two drawers ───────────────────────────────────────

select lives_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000007', 'fb000000-0000-0000-0000-0000000000a1',
       'marketing', null, 'Brochure.png', 'image/png', 10, 'png', false, null, null) $$,
  'a marketing sheet goes into the initial material');
select lives_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000008', 'fb000000-0000-0000-0000-0000000000a1',
       'final_marketing', null, 'Print ready.png', 'image/png', 10, 'png', false, null, null) $$,
  'and one into the final material');
select is(
  (select step_no from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_added'
      and params ->> 'name' = 'Print ready.png'),
  4, 'on the Marketing step');
select lives_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000007', 'final_marketing') $$,
  'the initial sheet moves to the final material');
select is(
  (select array[step_no::text, params ->> 'from', params ->> 'to'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_moved'
      and params ->> 'name' = 'Brochure.png'),
  array['4', 'marketing', 'final_marketing'], 'with its line, on step 4');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000007', 'final_rendering') $$,
  '23514', null, 'a marketing sheet does not become a rendering');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'final_marketing') $$,
  '23514', null, 'nor a rendering a marketing sheet');

-- ── Only the step's team moves one ───────────────────────────────────────────

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'rendering') $$,
  '42501', null, 'another team moves nothing');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'rendering') $$,
  '42501', null, 'nor does a rep who is not in the module');

reset role;
select tests.authenticate_as('alex@acme.test', 'acme-test');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'rendering') $$,
  '42501', null, 'nor the other organisation''s admin');

reset role;
select tests.clear_auth();
select is(
  (select array_agg(distinct kind) from wall_files where doc_id = 'fd470000-0000-0000-0000-000000000002'),
  array['final_rendering'], 'after all that, it is where the admin left it');
select is(
  has_function_privilege('anon', 'public.wall_file_move(uuid, text)', 'execute'),
  false, 'a visitor who is not signed in cannot call it');
select is(
  has_function_privilege('authenticated', 'public.wall_file_move(uuid, text)', 'execute'),
  true, 'a signed-in person can');

select * from finish();
rollback;
