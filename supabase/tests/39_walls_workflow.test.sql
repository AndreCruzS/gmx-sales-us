-- Display Walls · tests 39 (20261202130000_display_walls_functions.sql).
--
-- The workflow, rule by rule: who starts a wall, who closes a step, what opens
-- next, what only a module admin may do, and that every change leaves a line
-- in the history with the person on it.
--
-- People: Deon (rep, module Sales team), Kelcy (wall-only, Design), David
-- (wall-only, Installation), Alex and Gabriela (module admins), TJ (rep, not
-- in the module).

begin;
create extension if not exists pgtap with schema extensions;
select plan(72);

create temp table _w (k text primary key, id uuid);
grant select, insert on _w to authenticated;

-- ── Starting a wall ──────────────────────────────────────────────────────────

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
insert into _w select 'a', wall_create('d0000000-0000-0000-0000-000000000001');
select is(
  (select count(*) from wall_steps where wall_id = (select id from _w where k = 'a')),
  9::bigint, 'a new wall has its nine steps');
select is(
  (select array_agg(status::text order by step_no) from wall_steps
    where wall_id = (select id from _w where k = 'a')),
  array['in_progress', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending'],
  'step 1 is in progress, the rest wait');
select isnt(
  (select started_at from wall_steps
    where wall_id = (select id from _w where k = 'a') and step_no = 1),
  null, 'step 1 has its start stamped');
select is(
  (select array_agg(kind order by seq) from wall_events
    where wall_id = (select id from _w where k = 'a')),
  array['wall_created', 'step_started'], 'creation and the first start are in the history, in order');
select is(
  (select sales_rep_id from walls where id = (select id from _w where k = 'a')),
  'c0000000-0000-0000-0000-000000000004'::uuid, 'the rep defaults to the account''s owner');
select is(
  (select created_by from walls where id = (select id from _w where k = 'a')),
  'c0000000-0000-0000-0000-000000000004'::uuid, 'the wall remembers who started it');
select lives_ok(
  $$ select wall_create('d0000000-0000-0000-0000-000000000003') $$,
  'on step 1''s team, a rep starts a wall on any account of the organisation (8 Dec)');
select throws_ok(
  $$ select wall_create('d0000000-0000-0000-0000-000000000001', p_priority => true) $$,
  '42501', null, 'a rep cannot start a wall as a priority');
select throws_ok(
  $$ select wall_create('d2000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'nor on another org''s account');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_create('d0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'the design team does not start walls');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _w select 'b', wall_create('d0000000-0000-0000-0000-000000000003');
select isnt((select id from _w where k = 'b'), null, 'a module admin starts a wall on any account of the org');

-- ── Closing steps ────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 1, 'complete') $$,
  'Sales closes its own step');
select is(
  (select array_agg(status::text order by step_no) from wall_steps
    where wall_id = (select id from _w where k = 'a') and step_no <= 3),
  array['completed', 'in_progress', 'pending'], 'and the next step opens by itself');
select is(
  (select finished_by from wall_steps
    where wall_id = (select id from _w where k = 'a') and step_no = 1),
  'c0000000-0000-0000-0000-000000000004'::uuid, 'the step remembers who closed it');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 2, 'complete') $$,
  '42501', null, 'Sales cannot close Design''s step');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 1, 'complete') $$,
  '23514', null, 'a second click on a closed step is refused');

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 5, 'complete') $$,
  '23514', null, 'a step that has not started cannot be completed');
-- Step 2 is SENT FOR APPROVAL while the dealer has not answered (the flow of 8
-- Dec; file 66 has the sending and the rounds). With no dealer to ask, an
-- admin skips Dealer Approval and step 2 is completed as any step.
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 2, 'complete') $$,
  '23514', 'Send the renderings for approval instead',
  'step 2 is not marked complete while Dealer Approval is open');
select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 3, 'skip', 'No dealer to ask') $$,
  'an admin skips Dealer Approval');
select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 2, 'complete') $$,
  'and step 2 is then closed like any step');
select ok(
  (select params ? 'days' from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'step_completed' and step_no = 2),
  'the completion records how long the step took');

-- ── Skipping: an admin's call, with a reason ─────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 4, 'skip', 'no marketing') $$,
  '42501', null, 'a team member cannot skip a step');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 5, 'skip') $$,
  '23514', null, 'a skip needs a reason');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 5, 'skip', '   ') $$,
  '23514', null, 'and a blank one is not a reason');
select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 5, 'skip', 'No take-off for this wall') $$,
  'an admin skips a step that has not started yet');
select is(
  (select array_agg(status::text order by step_no) from wall_steps
    where wall_id = (select id from _w where k = 'a') and step_no between 4 and 6),
  array['in_progress', 'skipped', 'pending'], 'skipping ahead starts nothing while a step is in progress');
select is(
  (select params ->> 'reason' from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'step_skipped' and step_no = 5),
  'No take-off for this wall', 'the history keeps the reason');
select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 4, 'complete') $$,
  'step 4 is closed');
select is(
  (select array_agg(status::text order by step_no) from wall_steps
    where wall_id = (select id from _w where k = 'a') and step_no between 5 and 7),
  array['skipped', 'in_progress', 'pending'], 'the next PENDING step opens, not the skipped one');

-- ── Reopening and starting out of order ──────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 5, 'reopen') $$,
  '42501', null, 'a team member cannot reopen a step');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 8, 'start') $$,
  '42501', null, 'nor start one out of order');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 6, 'reopen') $$,
  '23514', null, 'a step in progress has nothing to reopen');
select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 5, 'reopen') $$,
  'an admin reopens the skipped step');
select is(
  (select status::text || '/' || coalesce(skip_reason, '-') || '/' || coalesce(finished_at::text, '-')
     from wall_steps where wall_id = (select id from _w where k = 'a') and step_no = 5),
  'in_progress/-/-', 'reopened: in progress, reason and finish cleared');
select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 8, 'start') $$,
  'an admin starts a step out of order');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 8, 'dance') $$,
  '23514', null, 'an unknown action is refused');

-- ── Finishing the wall ───────────────────────────────────────────────────────

select throws_ok(
  $$ select wall_finish((select id from _w where k = 'a')) $$,
  '23514', null, 'a wall with open steps cannot be finished');
select wall_step_action((select id from _w where k = 'a'), 5, 'complete');
-- Step 6 is not completed without its print orders quoted: said here, tested in files 65 and 87.
select wall_order_save((select id from _w where k = 'a'), null,
  '{"kind": "metal", "sent_on": "2026-12-10", "quote_no": "1523", "ready_on": "2026-12-20"}');
select wall_step_action((select id from _w where k = 'a'), 6, 'complete');
select is(
  (select status::text from wall_steps
    where wall_id = (select id from _w where k = 'a') and step_no = 7),
  'in_progress', 'the next step opens though step 8, started by hand further on, is open too (8 Dec)');
select wall_step_action((select id from _w where k = 'a'), 8, 'complete');
select is(
  (select status::text from wall_steps
    where wall_id = (select id from _w where k = 'a') and step_no = 7),
  'in_progress', 'and completing step 8 leaves it open');
select wall_step_action((select id from _w where k = 'a'), 7, 'complete');
select is(
  (select status::text from wall_steps
    where wall_id = (select id from _w where k = 'a') and step_no = 9),
  'in_progress', 'with everything before it closed, installation (step 9 now) opens');
select wall_step_action((select id from _w where k = 'a'), 9, 'complete');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_finish((select id from _w where k = 'a')) $$,
  '42501', null, 'only a module admin finishes a wall');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_finish((select id from _w where k = 'a')) $$, 'an admin finishes the wall');
select is(
  (select completed_by from walls where id = (select id from _w where k = 'a')),
  'c0000000-0000-0000-0000-000000000020'::uuid, 'the wall remembers who finished it');
select throws_ok(
  $$ select wall_finish((select id from _w where k = 'a')) $$,
  '23514', null, 'a finished wall is not finished twice');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 2, 'skip', 'late') $$,
  '23514', null, 'a finished wall takes no skip');
select lives_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 8, 'reopen') $$,
  'an admin reopens a step of a finished wall');
select is(
  (select completed_at from walls where id = (select id from _w where k = 'a')),
  null, 'which un-finishes the wall');
select is(
  (select count(*) from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'wall_reopened'),
  1::bigint, 'and says so in the history');

-- ── General fields, priority, archive ────────────────────────────────────────

reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_update((select id from _w where k = 'a'),
                        '{"next_action": "Call the yard manager", "target_deadline": "2027-01-15"}') $$,
  'Sales edits the general fields');
select is(
  (select array_agg(params ->> 'field' order by params ->> 'field') from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'field_changed'),
  array['next_action', 'target_deadline'], 'one history line per changed field');
select wall_update((select id from _w where k = 'a'), '{"next_action": "Call the yard manager"}');
select is(
  (select count(*) from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'field_changed'),
  2::bigint, 'saving the same value writes nothing');
select throws_ok(
  $$ select wall_update((select id from _w where k = 'a'), '{"priority": true}') $$,
  '42501', null, 'Sales cannot set priority');
select throws_ok(
  $$ select wall_update((select id from _w where k = 'a'), '{"code": "DW-999"}') $$,
  '23514', null, 'a field outside the list is refused');
select throws_ok(
  $$ select wall_update((select id from _w where k = 'a'),
                        '{"sales_rep_id": "c0000000-0000-0000-0000-000000000007"}') $$,
  '23514', null, 'a project has no sales rep to change any more');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_update((select id from _w where k = 'a'), '{"next_action": "x"}') $$,
  '42501', null, 'Design cannot edit the general fields');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_update((select id from _w where k = 'a'), '{"priority": true}');
select is(
  (select priority from walls where id = (select id from _w where k = 'a')),
  true, 'an admin sets priority');
select wall_update((select id from _w where k = 'a'), '{"archived": true}');
select isnt(
  (select archived_at from walls where id = (select id from _w where k = 'a')),
  null, 'an admin archives');
select throws_ok(
  $$ select wall_step_action((select id from _w where k = 'a'), 8, 'complete') $$,
  '23514', null, 'an archived wall takes no step action');
select throws_ok(
  $$ select wall_update((select id from _w where k = 'a'),
                        '{"archived": true, "next_action": "slipped in"}') $$,
  '23514', null, 'an archived wall takes no field edit, even beside the archive key');
select throws_ok(
  $$ select wall_update((select id from _w where k = 'a'),
                        '{"archived": false, "priority": false}') $$,
  '23514', null, 'restoring is the one thing an archived wall takes, and alone');
select wall_update((select id from _w where k = 'a'), '{"archived": false}');
select is(
  (select array_agg(kind order by seq) from wall_events
    where wall_id = (select id from _w where k = 'a')
      and kind in ('priority_set', 'wall_archived', 'wall_unarchived')),
  array['priority_set', 'wall_archived', 'wall_unarchived'], 'priority and archive are in the history');

-- ── A finished wall is closed; a reopened step starts its clock again ────────
-- (review, 2026-12-03; on the seeded walls: a3 is finished, a2 has old steps)

select throws_ok(
  $$ select wall_update('fb000000-0000-0000-0000-0000000000a3', '{"next_action": "too late"}') $$,
  '23514', null, 'a finished wall takes no field edit');
select throws_ok(
  $$ select wall_step_people_set('fb000000-0000-0000-0000-0000000000a3', 8,
                                 array['c0000000-0000-0000-0000-000000000023']::uuid[]) $$,
  '23514', null, 'nor anybody new on a step');
select lives_ok(
  $$ select wall_update('fb000000-0000-0000-0000-0000000000a3', '{"archived": true}') $$,
  'but it can be archived');
select wall_step_action('fb000000-0000-0000-0000-0000000000a2', 1, 'reopen');
select cmp_ok(
  (select started_at from wall_steps
    where wall_id = 'fb000000-0000-0000-0000-0000000000a2' and step_no = 1),
  '>', now() - interval '1 minute', 'a reopened step starts its clock again');
select wall_step_action('fb000000-0000-0000-0000-0000000000a2', 1, 'complete');
select cmp_ok(
  (select (params ->> 'days')::numeric from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a2' and step_no = 1
      and kind = 'step_completed' order by seq desc limit 1),
  '<', 1::numeric, 'so its second pass is not charged the first one again');

-- ── Assigning ────────────────────────────────────────────────────────────────

select throws_ok(
  $$ select wall_step_people_set((select id from _w where k = 'b'), 1,
                                 array['c0000000-0000-0000-0000-000000000003']::uuid[]) $$,
  '23514', null, 'whoever is given a step must be in the module');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select wall_step_people_set((select id from _w where k = 'b'), 2,
                            array['c0000000-0000-0000-0000-000000000022']::uuid[]);
select is(
  (select membership_id from wall_step_people
    where wall_id = (select id from _w where k = 'b') and step_no = 2 and removed_at is null),
  'c0000000-0000-0000-0000-000000000022'::uuid, 'a team member takes her team''s step');
select throws_ok(
  $$ select wall_step_people_set((select id from _w where k = 'b'), 3,
                                 array['c0000000-0000-0000-0000-000000000022']::uuid[]) $$,
  '42501', null, 'but not another team''s');

-- ── Everything is signed; nobody outside gets in ─────────────────────────────

select is(
  (select count(*) from wall_events
    where wall_id in (select id from _w) and actor_id is null),
  0::bigint, 'every history line carries the person');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_action('fb000000-0000-0000-0000-0000000000a1', 3, 'complete') $$,
  '42501', null, 'a Maximo Channel member outside the module changes nothing');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_action('fb000000-0000-0000-0000-0000000000a4', 1, 'complete') $$,
  '42501', null, 'and an admin has no say over another org''s wall');

reset role;
select tests.clear_auth();
select * from finish();
rollback;
