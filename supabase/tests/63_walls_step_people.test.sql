-- Display Walls · tests 63 (20261208210000_wall_people_flow.sql).
--
-- A STEP IS WITH PEOPLE, AND BEING WITH IT IS THE RIGHT TO WORK IT. The team
-- that runs the module gives work to persons ("Alex has it"), several at a
-- time, and whoever has a step may write it, complete it and pass it on —
-- on that step of that project and nowhere else. Skipping, reopening and
-- starting out of turn stay with the module's admins.
--
-- THE NEXT STEP STARTS BY ITSELF, even with another one open: the first step
-- after the one closed that is not closed starts if it is waiting, and
-- nothing starts if it is already open.
--
-- People: Gabriela (module admin), Kelcy (Design, step 2's team), David
-- (Installation), Bianca (in the module, on no team), Deon (Sales), and
-- membership …03, who is not in the module.

begin;
create extension if not exists pgtap with schema extensions;
select plan(66);

create temp table _w (k text primary key, id uuid);
grant select, insert on _w to authenticated;
create or replace function pg_temp.w(text) returns uuid language sql as $$ select id from _w where k = $1 $$;
create or replace function pg_temp.people(p_wall uuid, p_step int) returns text language sql as $$
  select coalesce(string_agg(right(membership_id::text, 2), ',' order by membership_id::text), '')
    from public.wall_step_people
   where wall_id = p_wall and step_no = p_step and removed_at is null $$;
create or replace function pg_temp.status(p_wall uuid, p_step int) returns text language sql as $$
  select status::text from public.wall_steps where wall_id = p_wall and step_no = p_step $$;

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _w select 'a', wall_create('d0000000-0000-0000-0000-000000000001');
insert into _w select 'b', wall_create('d0000000-0000-0000-0000-000000000001');
insert into _w select 'c', wall_create('d0000000-0000-0000-0000-000000000001');
reset role;
-- What "the browser uploaded" for project a: a drawing and a rendering.
insert into storage.objects (bucket_id, name)
select 'walls', '11111111-1111-1111-1111-111111111111/' || pg_temp.w('a') || '/' || v || '/original.png'
  from unnest(array['fd630000-0000-0000-0000-000000000001', 'fd630000-0000-0000-0000-000000000002']) v;

-- ── Giving a step ────────────────────────────────────────────────────────────

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_people_set(pg_temp.w('a'), 5, array['c0000000-0000-0000-0000-000000000001']::uuid[]) $$,
  '42501', null, 'somebody on no team and with no step gives a step to nobody, herself included');
reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_people_set(pg_temp.w('a'), 4, array['c0000000-0000-0000-0000-000000000001']::uuid[]) $$,
  '42501', null, 'and somebody outside the module does not get that far');
reset role;

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_people_set(pg_temp.w('a'), 4, array['c0000000-0000-0000-0000-000000000001',
       'c0000000-0000-0000-0000-000000000023', 'c0000000-0000-0000-0000-000000000023']::uuid[]) $$,
  'an admin gives step 4 to Bianca and David');
select is(pg_temp.people(pg_temp.w('a'), 4), '01,23', 'both are with it, each once');
select is(
  (select jsonb_array_length(params -> 'added') || '/' || jsonb_array_length(params -> 'removed')
     from wall_events where wall_id = pg_temp.w('a') and step_no = 4 and kind = 'step_people_set'),
  '2/0', 'the history says who was put on it');
select wall_step_people_set(pg_temp.w('a'), 4, array['c0000000-0000-0000-0000-000000000023',
  'c0000000-0000-0000-0000-000000000001']::uuid[]);
select is(
  (select count(*) from wall_events where wall_id = pg_temp.w('a') and kind = 'step_people_set'),
  1::bigint, 'the same people again is nothing, and leaves no line');
select throws_ok(
  $$ select wall_step_people_set(pg_temp.w('a'), 4, array['c0000000-0000-0000-0000-000000000003']::uuid[]) $$,
  '23514', null, 'everybody on a step is in the module');
select throws_ok(
  $$ select wall_step_people_set(pg_temp.w('a'), 12, array['c0000000-0000-0000-0000-000000000001']::uuid[]) $$,
  '23514', null, 'and the step exists');
select throws_ok(
  $$ select wall_step_people_set('fb000000-0000-0000-0000-0000000000a3', 8,
       array['c0000000-0000-0000-0000-000000000023']::uuid[]) $$,
  '23514', null, 'a finished project takes nobody new');
-- She puts herself on step 7: nobody e-mails themself, so she is told already.
select wall_step_people_set(pg_temp.w('a'), 7, array['c0000000-0000-0000-0000-000000000020',
  'c0000000-0000-0000-0000-000000000022']::uuid[]);
reset role;
select is(
  (select string_agg(right(membership_id::text, 2) || ':' || (told_at is not null)::text, ' ' order by membership_id::text)
     from wall_step_people where wall_id = pg_temp.w('a') and step_no = 7),
  '20:true 22:false', 'who puts herself on a step is told already; the other is owed the e-mail');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_people_set(pg_temp.w('a'), 2, array['c0000000-0000-0000-0000-000000000022']::uuid[]) $$,
  'the step''s team gives its own step');
select throws_ok(
  $$ select wall_step_people_set(pg_temp.w('a'), 3, array['c0000000-0000-0000-0000-000000000022']::uuid[]) $$,
  '42501', null, 'and not another team''s');
reset role;

-- Bianca is with step 4: she passes it on, as Alex would when he has no time.
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_people_set(pg_temp.w('a'), 4, array['c0000000-0000-0000-0000-000000000001',
       'c0000000-0000-0000-0000-000000000023', 'c0000000-0000-0000-0000-000000000022']::uuid[]) $$,
  'somebody with the step adds a person to it');
reset role;

-- Taken off and put back: the row stays, so what was told is remembered.
update wall_step_people set told_at = now()
 where wall_id = pg_temp.w('a') and step_no = 4 and membership_id = 'c0000000-0000-0000-0000-000000000023';
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_people_set(pg_temp.w('a'), 4, array['c0000000-0000-0000-0000-000000000001',
  'c0000000-0000-0000-0000-000000000022']::uuid[]);
select is(pg_temp.people(pg_temp.w('a'), 4), '01,22', 'David is taken off');
select is(
  wall_detail(pg_temp.w('a')) -> 'steps' -> 3 -> 'told_before',
  '["c0000000-0000-0000-0000-000000000023"]'::jsonb,
  'and the project remembers he was told, for the day he is put back');
select wall_step_people_set(pg_temp.w('a'), 4, array['c0000000-0000-0000-0000-000000000001',
  'c0000000-0000-0000-0000-000000000022', 'c0000000-0000-0000-0000-000000000023']::uuid[]);
reset role;
select is(
  (select (removed_at is null)::text || '/' || (told_at is not null)::text from wall_step_people
    where wall_id = pg_temp.w('a') and step_no = 4 and membership_id = 'c0000000-0000-0000-0000-000000000023'),
  'true/true', 'put back, he is with it again and is still somebody who was told');
select is(
  (select count(*) from wall_step_people where wall_id = pg_temp.w('a') and step_no = 4),
  3::bigint, 'in the one row he always had');

-- ── The right to work the step: this step, this project ──────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_people_set(pg_temp.w('a'), s, array['c0000000-0000-0000-0000-000000000001']::uuid[])
  from unnest(array[2, 3, 6, 8, 9]) s;
select wall_step_people_set(pg_temp.w('a'), 7, array['c0000000-0000-0000-0000-000000000001',
  'c0000000-0000-0000-0000-000000000020']::uuid[]);
select wall_step_action(pg_temp.w('a'), 4, 'start');
select wall_step_action(pg_temp.w('b'), 4, 'start');
-- Dealer Approval is started out of turn on both, so its answer can be tried.
select wall_step_action(pg_temp.w('a'), 3, 'start');
select wall_step_action(pg_temp.w('b'), 3, 'start');
reset role;

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_add('fd630000-0000-0000-0000-000000000001', pg_temp.w('a'), 'drawing', null,
       'plan.png', 'image/png', 10, 'png', false, null, null) $$,
  'with step 2, she adds a technical drawing');
select throws_ok(
  $$ select wall_file_add('fd630000-0000-0000-0000-000000000003', pg_temp.w('b'), 'drawing', null,
       'plan.png', 'image/png', 10, 'png', false, null, null) $$,
  '42501', null, 'not on a project where she is with nothing');
select throws_ok($$ select wall_surface_save(pg_temp.w('a'), null, '{"name": "Main wall"}') $$,
  '42501', null, 'and no surface: the surfaces are step 1''s, which she is not with');
select wall_file_add('fd630000-0000-0000-0000-000000000002', pg_temp.w('a'), 'rendering', null,
  'lobby.png', 'image/png', 10, 'png', false, null, null);
select lives_ok($$ select wall_approval_answer(pg_temp.w('a'), 'approved', null) $$,
  'with step 3, she records the dealer''s answer');
select throws_ok($$ select wall_approval_answer(pg_temp.w('b'), 'approved', null) $$,
  '42501', null, 'not on the other project');
select lives_ok($$ select wall_takeoff_note(pg_temp.w('a'), 'Approved by the client') $$,
  'with step 4, she writes the take-off''s note');
select throws_ok($$ select wall_takeoff_note(pg_temp.w('b'), 'Approved by the client') $$,
  '42501', null, 'not on the other project');
select lives_ok($$ select wall_signage_save(pg_temp.w('a'), null, '{}') $$,
  'with step 6, she adds a sign piece');
select throws_ok($$ select wall_signage_save(pg_temp.w('b'), null, '{}') $$,
  '42501', null, 'not on the other project');
select lives_ok($$ select wall_service_set(pg_temp.w('a'), 'milling', '{"status": "in_progress"}') $$,
  'with step 7, she says milling is under way');
select throws_ok($$ select wall_service_set(pg_temp.w('b'), 'milling', '{"status": "in_progress"}') $$,
  '42501', null, 'not on the other project');
select lives_ok($$ select wall_delivery_set(pg_temp.w('a'), '{"carrier": "Estes"}') $$,
  'with step 8, she writes the carrier');
select throws_ok($$ select wall_delivery_set(pg_temp.w('b'), '{"carrier": "Estes"}') $$,
  '42501', null, 'not on the other project');
select lives_ok($$ select wall_installation_set(pg_temp.w('a'), '{"installed_by": "Crew A"}') $$,
  'with step 9, she names the crew');
select throws_ok($$ select wall_installation_set(pg_temp.w('b'), '{"installed_by": "Crew A"}') $$,
  '42501', null, 'not on the other project');
select lives_ok($$ select wall_step_due(pg_temp.w('a'), 4, current_date + 3) $$,
  'she says the day her step delivers');
select throws_ok($$ select wall_step_due(pg_temp.w('b'), 4, current_date + 3) $$,
  '42501', null, 'not on the other project');
select throws_ok($$ select wall_step_due(pg_temp.w('a'), 5, current_date + 3) $$,
  '42501', null, 'nor for a step of the same project she is not with');
select throws_ok($$ select wall_update(pg_temp.w('a'), '{"next_action": "mine?"}') $$,
  '42501', null, 'step 1''s fields are not hers either');
select isnt_empty($$ select 1 from wall_distributor_branches() $$,
  'with a shipping step, she is offered the distributors'' branches');

-- Completing is hers; skipping, reopening and starting out of turn are not.
select throws_ok($$ select wall_step_action(pg_temp.w('a'), 4, 'skip', 'no take-off') $$,
  '42501', null, 'she does not skip her step');
select throws_ok($$ select wall_step_action(pg_temp.w('a'), 6, 'start') $$,
  '42501', null, 'nor start one out of turn');
select lives_ok($$ select wall_step_action(pg_temp.w('a'), 4, 'complete') $$,
  'she completes the step she is with');
select throws_ok($$ select wall_step_action(pg_temp.w('a'), 4, 'reopen') $$,
  '42501', null, 'and does not reopen it');
select throws_ok($$ select wall_step_action(pg_temp.w('b'), 4, 'complete') $$,
  '42501', null, 'the same step of another project is not hers to complete');
reset role;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is_empty($$ select 1 from wall_distributor_branches() $$,
  'somebody with no shipping step is offered no branches');
reset role;

-- Taken off, the right goes with it.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_people_set(pg_temp.w('a'), 8, array[]::uuid[]);
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select throws_ok($$ select wall_delivery_set(pg_temp.w('a'), '{"carrier": "Saia"}') $$,
  '42501', null, 'taken off step 8, she writes it no more');
reset role;

-- ── The next step starts by itself ───────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(pg_temp.status(pg_temp.w('c'), 1), 'in_progress', 'a new project opens on its first step');
select wall_step_action(pg_temp.w('c'), 1, 'complete');
select is(pg_temp.status(pg_temp.w('c'), 2), 'in_progress', 'completing a step starts the next');
-- Steps 2 and 3 close by their own acts since the flow of 8 Dec (file 66): here
-- there is no dealer to ask, so step 2 is completed like any step, and the
-- rule is walked on the steps after them.
select wall_step_action(pg_temp.w('c'), 3, 'skip', 'No dealer to ask');
select wall_step_action(pg_temp.w('c'), 2, 'complete');
select wall_step_action(pg_temp.w('c'), 5, 'start');
select wall_step_action(pg_temp.w('c'), 4, 'complete');
select is(pg_temp.status(pg_temp.w('c'), 6), 'pending',
  'with 4 and 5 open, completing 4 starts nothing: the next unclosed step is already open');
select wall_step_action(pg_temp.w('c'), 5, 'complete');
select is(pg_temp.status(pg_temp.w('c'), 6), 'in_progress', 'completing 5 then starts 6');
select wall_step_action(pg_temp.w('c'), 1, 'reopen');
select wall_step_action(pg_temp.w('c'), 1, 'complete');
select is(pg_temp.status(pg_temp.w('c'), 7), 'pending',
  'a step reopened behind an open one starts nothing when it is completed again');
select wall_step_action(pg_temp.w('c'), 8, 'start');
select wall_step_action(pg_temp.w('c'), 6, 'skip', 'This wall has no signage');
select is(pg_temp.status(pg_temp.w('c'), 7), 'in_progress', 'skipping starts the next one that waits');
select wall_step_action(pg_temp.w('c'), 7, 'complete');
select is(pg_temp.status(pg_temp.w('c'), 9), 'pending', 'and 7 completed with 8 open starts nothing');
select wall_step_action(pg_temp.w('c'), 7, 'reopen');
select wall_step_action(pg_temp.w('c'), 8, 'skip', 'Picked up at the warehouse');
select is(pg_temp.status(pg_temp.w('c'), 9), 'pending',
  'skipping a step further on starts nothing while an earlier one is open');
select wall_step_action(pg_temp.w('c'), 7, 'complete');
select is(pg_temp.status(pg_temp.w('c'), 9), 'in_progress',
  'and the step after it starts once everything before is closed');
select is(
  (select params ->> 'auto' from wall_events
    where wall_id = pg_temp.w('c') and step_no = 7 and kind = 'step_started'),
  'true', 'a step that starts by itself says so in the history');

-- ── What the page reads ──────────────────────────────────────────────────────

select is(
  (select jsonb_agg(p ->> 'told' order by p ->> 'id')
     from jsonb_array_elements(wall_detail(pg_temp.w('a')) -> 'steps' -> 6 -> 'people') p),
  '["false", "true"]'::jsonb, 'the project says who is with step 7 and whether each was told: Bianca not yet, Gabriela herself');
select is(
  (select jsonb_array_length(wall_detail(pg_temp.w('a')) -> 'steps' -> 4 -> 'people')),
  0, 'and nobody where there is nobody');
select ok(not (wall_detail(pg_temp.w('a')) -> 'steps' -> 0 ? 'assignee_id'),
  'the single assignee is gone from what the page reads');
reset role;

-- ── The table is the functions' ──────────────────────────────────────────────

select hasnt_column('public', 'wall_steps', 'assignee_id', 'a step no longer has one assignee');
select hasnt_function('public', 'wall_step_assign', 'nor a function that names one');
select ok(not has_function_privilege('anon', 'public.wall_step_people_set(uuid, int, uuid[], text)', 'execute'),
  'nobody signed out gives a step');
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ insert into wall_step_people (org_id, wall_id, step_no, membership_id)
     values ('11111111-1111-1111-1111-111111111111', pg_temp.w('b'), 4, 'c0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'nobody puts themself on a step by writing the table');
select isnt_empty($$ select 1 from wall_step_people where wall_id = pg_temp.w('a') $$,
  'a member of the module reads who is with what');
reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is_empty($$ select 1 from wall_step_people $$, 'somebody outside it reads nothing');
reset role;

-- Somebody who is no longer active stays where they were until taken off: they
-- are no reason to refuse the others, and are given nothing new.
update memberships set status = 'suspended' where id = 'c0000000-0000-0000-0000-000000000023';
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_people_set(pg_temp.w('a'), 4, array['c0000000-0000-0000-0000-000000000001',
       'c0000000-0000-0000-0000-000000000022', 'c0000000-0000-0000-0000-000000000023',
       'c0000000-0000-0000-0000-000000000020']::uuid[]) $$,
  'with somebody on the step who has since left, another person is still added');
select throws_ok(
  $$ select wall_step_people_set(pg_temp.w('a'), 6, array['c0000000-0000-0000-0000-000000000001',
       'c0000000-0000-0000-0000-000000000023']::uuid[]) $$,
  '23514', null, 'but who left is given no new step');
reset role;
update memberships set status = 'active' where id = 'c0000000-0000-0000-0000-000000000023';

-- Somebody taken out of the module is taken off every step.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_member_remove('c0000000-0000-0000-0000-000000000023');
reset role;
select is(
  (select count(*) filter (where removed_at is null) || '/' || count(*) from wall_step_people
    where membership_id = 'c0000000-0000-0000-0000-000000000023' and wall_id = pg_temp.w('a')),
  '0/1', 'David, taken out of the module, is with no step any more');

select tests.clear_auth();
select * from finish();
rollback;
