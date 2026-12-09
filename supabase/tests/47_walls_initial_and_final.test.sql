-- Display Walls · tests 47 (20261205100000_wall_initial_and_final.sql, as
-- 20261210100000_wall_flow.sql left it).
--
-- Marketing has TWO drawers: the initial material and the final one. A sheet
-- goes into either; one that was settled on is MOVED to the final drawer whole
-- — every version with it — and back if that was a mistake. Only an initial
-- drawer and its final one trade documents, only the step's people (or an
-- admin of the module) move one, and the history says it.
--
-- Renderings HAD the same two drawers (Gabriela, 4 Dec). Since the flow of
-- 8 Dec they have one: what the dealer was shown, and what was approved, is
-- said by the rounds of Dealer Approval (file 66), not by a drawer.
--
-- People: Alex and Gabriela (module admins), Kelcy (wall-only, Design; here
-- put with the Marketing step of the wall), David (wall-only, Installation),
-- TJ (rep, not in the module), the other organisation's admin.
-- Walls: a1 open, a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind like 'file\_%';

-- What "the browser uploaded": m1 a final sheet; m2 an initial one, m3 and m4
-- its later versions; m5 David's attempt; r6 a rendering; m7 another sheet.
insert into storage.objects (bucket_id, name)
select 'walls', '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/' || v.id || '/original.png'
from (values
  ('fd470000-0000-0000-0000-000000000001'), ('fd470000-0000-0000-0000-000000000002'),
  ('fd470000-0000-0000-0000-000000000003'), ('fd470000-0000-0000-0000-000000000004'),
  ('fd470000-0000-0000-0000-000000000005'), ('fd470000-0000-0000-0000-000000000006'),
  ('fd470000-0000-0000-0000-000000000007'), ('fd470000-0000-0000-0000-000000000008')
) as v(id);

-- A marketing sheet on the FINISHED wall.
insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, file_name, mime_type, size_bytes)
values ('fd470000-0000-0000-0000-0000000000a3', '11111111-1111-1111-1111-111111111111',
        'fb000000-0000-0000-0000-0000000000a3', 'marketing',
        'fd470000-0000-0000-0000-0000000000a3', 'done47/original.png', 'done.png', 'image/png', 10);

-- Kelcy is given the Marketing step of the wall: its drawers are hers to write.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_people_set('fb000000-0000-0000-0000-0000000000a1', 4,
  array['c0000000-0000-0000-0000-000000000022']::uuid[]);
reset role;

-- ── The final drawer takes documents like the initial one ────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-0000000000a1',
       'final_marketing', null, 'Print ready.png', 'image/png', 9000000, 'png', false, null, null) $$,
  'whoever has the Marketing step adds a final sheet');
select is(
  (select array[step_no::text, params ->> 'kind'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_added'
      and params ->> 'name' = 'Print ready.png'),
  array['4', 'final_marketing'], 'the history has it on step 4, in its drawer');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000005', 'fb000000-0000-0000-0000-0000000000a1',
       'final_marketing', null, 'Mine.png', 'image/png', 10, 'png', false, null, null) $$,
  '42501', null, 'another team does not');

-- ── A sheet moves, whole ─────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select wall_file_add('fd470000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-0000000000a1',
  'marketing', null, 'Brochure.png', 'image/png', 9000000, 'png', false, null, null);
select wall_file_add('fd470000-0000-0000-0000-000000000003', 'fb000000-0000-0000-0000-0000000000a1',
  'marketing', null, 'Brochure rev.png', 'image/png', 9100000, 'png', false, null, null,
  'fd470000-0000-0000-0000-000000000002');

select lives_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'final_marketing') $$,
  'the step''s people move an initial sheet to the final ones');
select is(
  (select array_agg(kind order by version_no) from wall_files
    where doc_id = 'fd470000-0000-0000-0000-000000000002'),
  array['final_marketing', 'final_marketing'], 'every version goes with it, named by any one of them');
select is(
  (select array_agg(version_no order by version_no) from wall_files
    where doc_id = 'fd470000-0000-0000-0000-000000000002'),
  array[1, 2], 'and keeps its number');
select is(
  (select array[step_no::text, params ->> 'name', params ->> 'from', params ->> 'to',
                params ->> 'doc_id'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_moved'),
  array['4', 'Brochure rev.png', 'marketing', 'final_marketing', 'fd470000-0000-0000-0000-000000000002'],
  'the history says what moved, from where to where, by the name it has now');
select is(
  (select actor_id from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_moved'),
  (select (wall_me() ->> 'membership_id')::uuid), 'and who moved it');
select is(
  (select kind from wall_files where id = 'fd470000-0000-0000-0000-000000000001'),
  'final_marketing', 'the other documents stay where they were');

select throws_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000004', 'fb000000-0000-0000-0000-0000000000a1',
       'marketing', null, 'Brochure rev2.png', 'image/png', 9200000, 'png', false, null, null,
       'fd470000-0000-0000-0000-000000000003') $$,
  '23514', null, 'its next version no longer goes into the drawer it left');
select lives_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000004', 'fb000000-0000-0000-0000-0000000000a1',
       'final_marketing', null, 'Brochure rev2.png', 'image/png', 9200000, 'png', false, null, null,
       'fd470000-0000-0000-0000-000000000003') $$,
  'it goes into the one it is in');
select is(
  (select version_no from wall_files where id = 'fd470000-0000-0000-0000-000000000004'), 3,
  'as version 3');

select lives_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000004', 'marketing') $$,
  'and it moves back');
select is(
  (select array_agg(distinct kind) from wall_files where doc_id = 'fd470000-0000-0000-0000-000000000002'),
  array['marketing'], 'all three versions');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_moved'),
  2::bigint, 'with a second line in the history');

-- ── Only those two drawers trade documents ───────────────────────────────────

select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'marketing') $$,
  '23514', null, 'a document is not moved to the drawer it is in');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'takeoff') $$,
  '23514', null, 'a marketing sheet does not become a take-off file');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'nowhere') $$,
  '23514', null, 'nor goes to a drawer that does not exist');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'rendering') $$,
  '23514', null, 'nor becomes a rendering');

-- ── Renderings have one drawer ───────────────────────────────────────────────

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000006', 'fb000000-0000-0000-0000-0000000000a1',
       'rendering', null, 'Lobby.png', 'image/png', 10, 'png', false, null, null) $$,
  'a rendering goes into Renderings');
select is(
  (select step_no from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_added'
      and params ->> 'name' = 'Lobby.png'),
  2, 'on Design & Rendering, step 2');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000006', 'final_rendering') $$,
  '23514', null, 'and stays there: there is no drawer of final renderings, even for an admin');
select throws_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000008', 'fb000000-0000-0000-0000-0000000000a1',
       'final_rendering', null, 'Final.png', 'image/png', 10, 'png', false, null, null) $$,
  '23514', null, 'nor is one added to it');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000006', 'final_marketing') $$,
  '23514', null, 'a rendering does not become a marketing sheet');

-- ── An admin moves one too; a finished wall keeps its documents ──────────────

select lives_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'final_marketing') $$,
  'an admin of the module moves a sheet');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-0000000000a3', 'final_marketing') $$,
  '23514', null, 'a finished wall keeps its documents where they are');
select lives_ok(
  $$ select wall_file_add('fd470000-0000-0000-0000-000000000007', 'fb000000-0000-0000-0000-0000000000a1',
       'marketing', null, 'Flyer.png', 'image/png', 10, 'png', false, null, null) $$,
  'an admin adds a sheet to the initial material');

-- ── Only the step's people move one ──────────────────────────────────────────

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'marketing') $$,
  '42501', null, 'another team moves nothing');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'marketing') $$,
  '42501', null, 'nor does a rep who is not in the module');

reset role;
select tests.authenticate_as('alex@acme.test', 'acme-test');
select throws_ok(
  $$ select wall_file_move('fd470000-0000-0000-0000-000000000002', 'marketing') $$,
  '42501', null, 'nor the other organisation''s admin');

reset role;
select tests.clear_auth();
select is(
  (select array_agg(distinct kind) from wall_files where doc_id = 'fd470000-0000-0000-0000-000000000002'),
  array['final_marketing'], 'after all that, it is where the admin left it');
select is(
  (select count(*) from wall_files
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'final_rendering'),
  0::bigint, 'and no document sits in a drawer of final renderings');
select is(
  has_function_privilege('anon', 'public.wall_file_move(uuid, text)', 'execute'),
  false, 'a visitor who is not signed in cannot call it');
select is(
  has_function_privilege('authenticated', 'public.wall_file_move(uuid, text)', 'execute'),
  true, 'a signed-in person can');

select * from finish();
rollback;
