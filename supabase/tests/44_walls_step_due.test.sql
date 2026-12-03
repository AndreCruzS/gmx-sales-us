-- Display Walls · tests 44 (20261203150000_wall_step_due.sql).
--
-- A step's own deadline. Andre, 3 Dec: Production needs a deadline of its own,
-- "e não só ele mas praticamente todos que entram em produção (render etc.)
-- precisam indicar quando vão fazer a entrega". So any open step can carry the
-- date its team promises to deliver by — said by that team, kept in the
-- history, and read by the board to tell a late step from one on time.
--
-- People: Gabriela (module admin), Kelcy (Design: step 3), David
-- (Installation), TJ (not in the module). Walls: a1 open on step 3, a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

update wall_steps set due_date = null where wall_id = 'fb000000-0000-0000-0000-0000000000a1';
delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'step_due_set';

select has_column('public', 'wall_steps', 'due_date', 'a step can carry its own date');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_due('fb000000-0000-0000-0000-0000000000a1', 3, current_date + 5) $$,
  'the step''s team says when it will deliver');
select is(
  (select due_date from wall_steps
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and step_no = 3),
  current_date + 5, 'and the date is kept on the step');
select is(
  (select array[params ->> 'from', params ->> 'to', step_no::text] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'step_due_set'),
  array[null, (current_date + 5)::text, '3'], 'the history has it, on that step');
select lives_ok(
  $$ select wall_step_due('fb000000-0000-0000-0000-0000000000a1', 3, current_date + 5) $$,
  'saying the same date again is taken');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'step_due_set'),
  1::bigint, 'and writes nothing');
select throws_ok(
  $$ select wall_step_due('fb000000-0000-0000-0000-0000000000a1', 7, current_date + 9) $$,
  '42501', null, 'Design does not promise for the Warehouse');
select is(
  (select current_step_due from wall_board() where id = 'fb000000-0000-0000-0000-0000000000a1'),
  current_date + 5, 'the board carries the current step''s date');
select is(
  (select (s ->> 'due')::date from wall_board() b, jsonb_array_elements(b.steps) s
    where b.id = 'fb000000-0000-0000-0000-0000000000a1' and (s ->> 'no')::int = 3),
  current_date + 5, 'and each step''s own');
select is(
  (select (s ->> 'due_date')::date
     from jsonb_array_elements(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'steps') s
    where (s ->> 'step_no')::int = 3),
  current_date + 5, 'the wall''s detail carries it too');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_due('fb000000-0000-0000-0000-0000000000a1', 7, current_date + 20) $$,
  'an admin sets any step''s date, ahead of its turn too');
select lives_ok(
  $$ select wall_step_due('fb000000-0000-0000-0000-0000000000a1', 3, current_date + 8) $$,
  'a date is moved');
select is(
  (select array[params ->> 'from', params ->> 'to'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'step_due_set' and step_no = 3
    order by seq desc limit 1),
  array[(current_date + 5)::text, (current_date + 8)::text], 'and the history says from when to when');
select lives_ok(
  $$ select wall_step_due('fb000000-0000-0000-0000-0000000000a1', 7, null) $$,
  'a date is taken back');
select is(
  (select due_date from wall_steps
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and step_no = 7),
  null, 'and the step has none again');
select throws_ok(
  $$ select wall_step_due('fb000000-0000-0000-0000-0000000000a1', 2, current_date + 1) $$,
  '23514', null, 'a step already closed takes no date');
select throws_ok(
  $$ select wall_step_due('fb000000-0000-0000-0000-0000000000a3', 9, current_date + 1) $$,
  '23514', null, 'nor does a finished wall');
select throws_ok(
  $$ select wall_step_due('fb000000-0000-0000-0000-0000000000a1', 42, current_date + 1) $$,
  '23514', null, 'nor a step the wall does not have');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_due('fb000000-0000-0000-0000-0000000000a1', 3, current_date + 1) $$,
  '42501', null, 'outside the module, no date');

reset role;
select tests.clear_auth();
select * from finish();
rollback;
