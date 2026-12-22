-- Display Walls · tests 83 (20261227100000_wall_takeoff_before_marketing.sql).
--
-- TAKE-OFF COMES BEFORE MARKETING (22 Dec 2026): 4 · Take-Off, 5 · Marketing.
-- A call that names a step by number also says its key; a page left open from
-- before the two traded numbers is refused, with a word to reload.
-- People: Gabriela (module admin).

begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

create or replace function pg_temp.n(p_key text) returns int language sql as $$
  select step_no from public.wall_step_definitions
   where org_id = '11111111-1111-1111-1111-111111111111' and key = p_key $$;
create or replace function pg_temp.status(p_wall uuid, p_no int) returns text language sql as $$
  select status::text from public.wall_steps where wall_id = p_wall and step_no = p_no $$;
create temp table _w (k text primary key, id uuid);
grant all on _w to authenticated;

select is(array[pg_temp.n('approval'), pg_temp.n('takeoff'), pg_temp.n('marketing'), pg_temp.n('signage')],
  array[3, 4, 5, 6], 'after Dealer Approval comes the Take-Off, then Marketing');

-- ── The order a project walks ───────────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _w select 'a', wall_create('d0000000-0000-0000-0000-000000000001');
select wall_step_action((select id from _w where k = 'a'), 1, 'complete');
select wall_step_action((select id from _w where k = 'a'), 3, 'skip', 'No dealer to ask');
select wall_step_action((select id from _w where k = 'a'), 2, 'complete');
select is(pg_temp.status((select id from _w where k = 'a'), 4) || '/' || pg_temp.status((select id from _w where k = 'a'), 5),
  'in_progress/pending', 'the Take-Off starts by itself, Marketing waits');
select is(
  (select count(*) from wall_takeoff_lines where wall_id = (select id from _w where k = 'a')),
  4::bigint, 'and the take-off gets its lines');
select wall_step_action((select id from _w where k = 'a'), 4, 'complete', null, 'takeoff');
select is(pg_temp.status((select id from _w where k = 'a'), 5), 'in_progress', 'closing it starts Marketing');

-- ── The key a page says ─────────────────────────────────────────────────────

select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 5, 'complete', null, 'takeoff') $$,
  '55000', 'The steps changed order. Reload the page and try again.',
  'a page that believes 5 is the Take-Off does not complete Marketing');
select throws_ok(
  $$ select wall_step_people_set((select id from _w where k = 'a'), 5,
       array['c0000000-0000-0000-0000-000000000001']::uuid[], 'takeoff') $$,
  '55000', null, 'nor gives it to somebody');
select throws_ok(
  $$ select wall_step_due((select id from _w where k = 'a'), 5, current_date + 3, 'takeoff') $$,
  '55000', null, 'nor says its day');
select throws_ok(
  $$ select wall_step_note_add((select id from _w where k = 'a'), 5, 'For the take-off', 'takeoff') $$,
  '55000', null, 'nor leaves a note on it');
select is(pg_temp.status((select id from _w where k = 'a'), 5), 'in_progress', 'the step stands as it was');
select lives_ok(
  $$ select wall_step_note_add((select id from _w where k = 'a'), 5, 'For Marketing', 'marketing') $$,
  'the right key is taken');
select lives_ok(
  $$ select wall_step_note_add((select id from _w where k = 'a'), 6, 'No key said') $$,
  'a step that never moved needs no key');
reset role;

-- ── Where the steps moved, a call that says no key ──────────────────────────

select is(
  (select count(*) from private.wall_steps_moved),
  0::bigint, 'a database that starts in the new order has moved nothing');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_due((select id from _w where k = 'a'), 5, current_date + 2) $$,
  'so here a call that says no key is taken on any step');
reset role;
insert into private.wall_steps_moved (org_id, key)
values ('11111111-1111-1111-1111-111111111111', 'marketing'),
       ('11111111-1111-1111-1111-111111111111', 'takeoff');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 5, 'complete') $$,
  '55000', 'The steps changed order. Reload the page and try again.',
  'a page from before the move says no key, and is refused on a step that moved');
select throws_ok(
  $$ select wall_step_note_set((select id from _w where k = 'a'), 4, 'An old box') $$,
  '55000', null, 'its old note box too');
select lives_ok(
  $$ select wall_step_due((select id from _w where k = 'a'), 6, current_date + 3) $$,
  'not on a step that stayed where it was');
select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 5, 'complete', null, 'marketing') $$,
  'and the page that says the key goes on');
reset role;

select * from finish();
rollback;
