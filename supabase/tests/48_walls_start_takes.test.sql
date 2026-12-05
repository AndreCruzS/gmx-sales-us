-- Display Walls · tests 48 (20261205110000_wall_start_takes.sql).
--
-- Whoever starts a step by hand has it: "Start now" puts the person's name on
-- the step (Gabriela, 2026-12-04, expected to see it there). Only when nobody
-- has the step yet — a step already given to somebody stays with them. A step
-- that starts by itself, because the one before it was closed, is still
-- nobody's until somebody is given it.

begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create temp table _w (k text primary key, id uuid);
grant select, insert on _w to authenticated;

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _w select 'a', wall_create('d0000000-0000-0000-0000-000000000001');

select is(
  (select assignee_id from wall_steps where wall_id = (select id from _w where k = 'a') and step_no = 1),
  null, 'the step a new wall opens on is nobody''s');

select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 3, 'start') $$,
  'an admin starts step 3 by hand');
select is(
  (select assignee_id from wall_steps where wall_id = (select id from _w where k = 'a') and step_no = 3),
  (select (wall_me() ->> 'membership_id')::uuid), 'and has it');
select is(
  (select params from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'step_started' and step_no = 3),
  '{"auto": false, "took": true}'::jsonb, 'the history says she took it');
select is(
  (select count(*) from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'step_assigned'),
  0::bigint, 'in that one line, not two');

-- A step somebody already has stays with them.
select wall_step_assign((select id from _w where k = 'a'), 5, 'c0000000-0000-0000-0000-000000000021');
select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 5, 'start') $$,
  'she starts a step that was given to Alex');
select is(
  (select assignee_id from wall_steps where wall_id = (select id from _w where k = 'a') and step_no = 5),
  'c0000000-0000-0000-0000-000000000021'::uuid, 'it stays with Alex');
select is(
  (select params from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'step_started' and step_no = 5),
  '{"auto": false}'::jsonb, 'and the history does not say she took it');

-- A step that starts by itself is nobody's.
insert into _w select 'b', wall_create('d0000000-0000-0000-0000-000000000001');
select wall_step_action((select id from _w where k = 'b'), 1, 'complete');
select is(
  (select status::text || '/' || coalesce(assignee_id::text, 'nobody') from wall_steps
    where wall_id = (select id from _w where k = 'b') and step_no = 2),
  'in_progress/nobody', 'the step that opens by itself waits for somebody to be given it');

reset role;
select tests.clear_auth();
select * from finish();
rollback;
