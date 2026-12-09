-- Display Walls · tests 48 (20261205110000_wall_start_takes.sql, as kept by
-- 20261208210000_wall_people_flow.sql).
--
-- Whoever starts a step by hand has it: "Start now" puts the person on the
-- step (Gabriela, 2026-12-04, expected to see her name there). Only when
-- nobody is with the step yet — a step already given to somebody stays with
-- them. A step that starts by itself, because the one before it was closed, is
-- still nobody's until somebody is given it. Since 8 December a step is with
-- people (wall_step_people), and a new project opens with its owner on step 1.

begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create temp table _w (k text primary key, id uuid);
grant select, insert on _w to authenticated;
create or replace function pg_temp.people(p_wall uuid, p_step int) returns text language sql as $$
  select coalesce(string_agg(right(membership_id::text, 2) || ':' || (told_at is not null)::text, ' '
                             order by membership_id::text), 'nobody')
    from public.wall_step_people
   where wall_id = p_wall and step_no = p_step and removed_at is null $$;

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _w select 'a', wall_create('d0000000-0000-0000-0000-000000000001');

select is(
  pg_temp.people((select id from _w where k = 'a'), 1),
  '20:true', 'the step a new wall opens on is with its owner, who started it');
select is(
  pg_temp.people((select id from _w where k = 'a'), 3),
  '20:true', 'and Dealer Approval, which the owner has from the start (the flow of 8 Dec)');
select is(
  pg_temp.people((select id from _w where k = 'a'), 4),
  'nobody', 'the others are nobody''s');

select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 4, 'start') $$,
  'an admin starts step 4 by hand');
select is(
  pg_temp.people((select id from _w where k = 'a'), 4),
  '20:true', 'and has it, with no e-mail owed to herself');
select is(
  (select params from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'step_started' and step_no = 4),
  '{"auto": false, "took": true}'::jsonb, 'the history says she took it');
select is(
  (select count(*) from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'step_people_set'),
  0::bigint, 'in that one line, not two');

-- A step somebody already has stays with them.
select wall_step_people_set((select id from _w where k = 'a'), 5,
                            array['c0000000-0000-0000-0000-000000000021']::uuid[]);
select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 5, 'start') $$,
  'she starts a step that was given to Alex');
select is(
  pg_temp.people((select id from _w where k = 'a'), 5),
  '21:false', 'it stays with Alex alone, who is still owed his e-mail');
select is(
  (select params from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'step_started' and step_no = 5),
  '{"auto": false}'::jsonb, 'and the history does not say she took it');

-- A step that starts by itself is nobody's.
insert into _w select 'b', wall_create('d0000000-0000-0000-0000-000000000001');
select wall_step_action((select id from _w where k = 'b'), 1, 'complete');
select is(
  (select status::text from wall_steps
    where wall_id = (select id from _w where k = 'b') and step_no = 2)
    || '/' || pg_temp.people((select id from _w where k = 'b'), 2),
  'in_progress/nobody', 'the step that opens by itself waits for somebody to be given it');

reset role;
select tests.clear_auth();
select * from finish();
rollback;
