-- Display Walls · tests 50 (20261205130000_wall_takeoff.sql).
--
-- Step 5 keeps the take-off's STATUS (revising, approved) and its APPROVAL
-- LINES: a short list somebody signs. A wall gets its lines from the
-- organisation's defaults when the Take-Off step first starts, once. The
-- step's team (or an admin) says the status and edits the list; a line is
-- ticked by the person named on it or by an admin, and taken back by who
-- ticked it or by an admin; going back to Revising clears every tick. Every
-- one of those is a line in the history.
--
-- People: Gabriela (module admin), Kelcy (wall-only, Design — put on the
-- Take-Off team for this test), Deon (rep, module Sales team), David
-- (wall-only, Installation), TJ (rep, not in the module).

begin;
create extension if not exists pgtap with schema extensions;
select plan(52);

create temp table _w (k text primary key, id uuid);
grant select, insert on _w to authenticated;
create temp table _l (k text primary key, id uuid);
grant select, insert on _l to authenticated;

-- Nobody in the seed is on the Take-Off team; Kelcy is, for this test.
insert into wall_member_teams (org_id, wall_member_id, team_id)
select wm.org_id, wm.id, t.id
from wall_members wm
join wall_teams t on t.org_id = wm.org_id and t.key = 'technical_ops'
where wm.membership_id = 'c0000000-0000-0000-0000-000000000022';

-- ── The defaults, and when a wall gets its lines ─────────────────────────────

select is(
  (select array_agg(action || ' / ' || label order by position) from wall_takeoff_line_defaults
    where org_id = '11111111-1111-1111-1111-111111111111'),
  array['Approved by / Architecture', 'Approved by / Operations', 'Approved by / Leadership',
        'Sent to Produce by / Marketing'],
  'the organisation has its four default lines, in order');
select is(
  (select count(*) from wall_takeoff_line_defaults
    where org_id = '22222222-2222-2222-2222-222222222222'),
  4::bigint, 'and so has the other organisation');

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _w select 'a', wall_create('d0000000-0000-0000-0000-000000000001');
select is(
  (select wall_detail((select id from _w where k = 'a')) -> 'takeoff'),
  '{"status": "revising", "status_at": null, "status_by": null, "status_note": null, "lines": []}'::jsonb,
  'a new wall has a take-off being revised, with no line yet');

select wall_step_action((select id from _w where k = 'a'), 5, 'start');
select is(
  (select array_agg(action || ' / ' || label order by position) from wall_takeoff_lines
    where wall_id = (select id from _w where k = 'a')),
  array['Approved by / Architecture', 'Approved by / Operations', 'Approved by / Leadership',
        'Sent to Produce by / Marketing'],
  'when the Take-Off step starts, the wall gets the default lines');
select is(
  (select count(*) from wall_takeoff_lines
    where wall_id = (select id from _w where k = 'a') and checked_at is not null),
  0::bigint, 'none of them ticked');
insert into _l
select 'l' || position, id from wall_takeoff_lines where wall_id = (select id from _w where k = 'a');

select wall_step_action((select id from _w where k = 'a'), 5, 'skip', 'testing');
select wall_step_action((select id from _w where k = 'a'), 5, 'reopen');
select is(
  (select count(*) from wall_takeoff_lines where wall_id = (select id from _w where k = 'a')),
  4::bigint, 'a step that starts again does not get the lines twice');

-- ── The status ───────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_takeoff_status((select id from _w where k = 'a'), 'approved') $$,
  'the Take-Off team says the take-off is approved');
select is(
  (select array[takeoff_status, takeoff_status_by::text] from walls where id = (select id from _w where k = 'a')),
  array['approved', 'c0000000-0000-0000-0000-000000000022'], 'the wall says so, with who said it');
select is(
  (select array[step_no::text, params ->> 'from', params ->> 'to'] from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'takeoff_status_set'),
  array['5', 'revising', 'approved'], 'the history has it on step 5');
select lives_ok(
  $$ select wall_takeoff_status((select id from _w where k = 'a'), 'approved') $$,
  'saying the same again is taken');
select is(
  (select count(*) from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'takeoff_status_set'),
  1::bigint, 'and writes nothing');
select throws_ok(
  $$ select wall_takeoff_status((select id from _w where k = 'a'), 'final') $$,
  '23514', null, 'a status that is not one of the two is refused');

-- ── Ticking ──────────────────────────────────────────────────────────────────

select throws_ok(
  $$ select wall_takeoff_tick((select id from _l where k = 'l2'), true) $$,
  '42501', null, 'the team does not tick a line that is not theirs to sign');
select lives_ok(
  $$ select wall_takeoff_line_save((select id from _w where k = 'a'), (select id from _l where k = 'l2'),
       '{"member_id": "c0000000-0000-0000-0000-000000000004"}') $$,
  'the team names who signs a line');
select is(
  (select params -> 'fields' from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'takeoff_line_changed'),
  '{"member_id": {"from": null, "to": "c0000000-0000-0000-0000-000000000004"}}'::jsonb,
  'the history says who was named');
select throws_ok(
  $$ select wall_takeoff_line_save((select id from _w where k = 'a'), (select id from _l where k = 'l3'),
       '{"member_id": "c0000000-0000-0000-0000-000000000003"}') $$,
  '23514', null, 'somebody who is not in Display Walls cannot be named');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_takeoff_tick((select id from _l where k = 'l1'), true) $$,
  'an admin ticks a line that names nobody');
select is(
  (select checked_by from wall_takeoff_lines where id = (select id from _l where k = 'l1')),
  'c0000000-0000-0000-0000-000000000020'::uuid, 'the tick is hers');
select isnt(
  (select checked_at from wall_takeoff_lines where id = (select id from _l where k = 'l1')),
  null, 'with its moment');
select is(
  (select array[step_no::text, params ->> 'action', params ->> 'label'] from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'takeoff_ticked'),
  array['5', 'Approved by', 'Architecture'], 'the history says which line');
select lives_ok(
  $$ select wall_takeoff_tick((select id from _l where k = 'l1'), true) $$,
  'ticking it again is taken');
select is(
  (select count(*) from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'takeoff_ticked'),
  1::bigint, 'and writes nothing');

reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_takeoff_tick((select id from _l where k = 'l2'), true) $$,
  'the person named on a line ticks it, whatever his team');
select is(
  (select checked_by from wall_takeoff_lines where id = (select id from _l where k = 'l2')),
  'c0000000-0000-0000-0000-000000000004'::uuid, 'the tick is his');
select throws_ok(
  $$ select wall_takeoff_tick((select id from _l where k = 'l3'), true) $$,
  '42501', null, 'he does not tick somebody else''s line');
select throws_ok(
  $$ select wall_takeoff_tick((select id from _l where k = 'l1'), false) $$,
  '42501', null, 'nor take back a tick that is not his');
select lives_ok(
  $$ select wall_takeoff_tick((select id from _l where k = 'l2'), false) $$,
  'he takes back his own');
select is(
  (select coalesce(checked_at::text, '-') || '/' || coalesce(checked_by::text, '-')
     from wall_takeoff_lines where id = (select id from _l where k = 'l2')),
  '-/-', 'the line is unticked again');
select is(
  (select params ->> 'by' from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'takeoff_unticked'),
  'c0000000-0000-0000-0000-000000000004', 'and the history says whose tick it was');
select wall_takeoff_tick((select id from _l where k = 'l2'), true);

-- ── Back to Revising: the approvals are stale ────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_takeoff_status((select id from _w where k = 'a'), 'revising') $$,
  'the team sets the take-off back to Revising');
select is(
  (select count(*) from wall_takeoff_lines
    where wall_id = (select id from _w where k = 'a') and (checked_at is not null or checked_by is not null)),
  0::bigint, 'every tick is cleared');
select is(
  (select params -> 'cleared' from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'takeoff_status_set'
      and params ->> 'to' = 'revising'),
  '[{"label": "Architecture", "by": "c0000000-0000-0000-0000-000000000020"},
    {"label": "Operations", "by": "c0000000-0000-0000-0000-000000000004"}]'::jsonb,
  'and the history names whose approvals went');

-- ── The list itself ──────────────────────────────────────────────────────────

select lives_ok(
  $$ insert into _l select 'new', wall_takeoff_line_save((select id from _w where k = 'a'), null,
       '{"action": " Checked by ", "label": " Warehouse "}') $$,
  'the team adds a line');
select is(
  (select array[position::text, action, label] from wall_takeoff_lines where id = (select id from _l where k = 'new')),
  array['5', 'Checked by', 'Warehouse'], 'it goes last, trimmed');
select is(
  (select array[params ->> 'action', params ->> 'label'] from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'takeoff_line_added'),
  array['Checked by', 'Warehouse'], 'with its line in the history');
select throws_ok(
  $$ select wall_takeoff_line_save((select id from _w where k = 'a'), null, '{"action": "Seen by", "label": "  "}') $$,
  '23514', null, 'a line needs to say who');
select throws_ok(
  $$ select wall_takeoff_line_save((select id from _w where k = 'a'), null, '{"label": "X", "colour": "red"}') $$,
  '23514', null, 'and takes no field that does not exist');
select lives_ok(
  $$ select wall_takeoff_line_save((select id from _w where k = 'a'), (select id from _l where k = 'new'),
       '{"action": "Checked by", "label": "Warehouse"}') $$,
  'saving the same values is taken');
select is(
  (select count(*) from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'takeoff_line_changed'),
  1::bigint, 'and writes nothing');
select lives_ok(
  $$ select wall_takeoff_line_remove((select id from _l where k = 'l4')) $$,
  'the team removes a line');
select is(
  (select array_agg(label order by position) from wall_takeoff_lines
    where wall_id = (select id from _w where k = 'a')),
  array['Architecture', 'Operations', 'Leadership', 'Warehouse'], 'it is gone, the others stay in order');
select is(
  (select params ->> 'label' from wall_events
    where wall_id = (select id from _w where k = 'a') and kind = 'takeoff_line_removed'),
  'Marketing', 'and the history says which');

select ok(
  (select (wall_detail((select id from _w where k = 'a')) -> 'takeoff' -> 'lines' -> 0)
     ?& array['id', 'position', 'action', 'label', 'member_id', 'checked_at', 'checked_by', 'checked_name']),
  'the wall comes back with its lines');

-- ── Who does none of it ──────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_takeoff_status((select id from _w where k = 'a'), 'approved') $$,
  '42501', null, 'another team does not say the status');
select throws_ok(
  $$ select wall_takeoff_line_save((select id from _w where k = 'a'), null, '{"action": "A", "label": "B"}') $$,
  '42501', null, 'adds no line');
select throws_ok(
  $$ select wall_takeoff_line_remove((select id from _l where k = 'l1')) $$,
  '42501', null, 'and removes none');
select is(
  (select count(*) from wall_takeoff_lines where wall_id = (select id from _w where k = 'a')),
  4::bigint, 'but reads them');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((select count(*) from wall_takeoff_lines), 0::bigint, 'a rep who is not in the module reads no line');
select throws_ok(
  $$ select wall_takeoff_tick((select id from _l where k = 'l1'), true) $$,
  '42501', null, 'and ticks none');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_takeoff_status('fb000000-0000-0000-0000-0000000000a3', 'approved') $$,
  '23514', null, 'a finished wall takes no status');

reset role;
select tests.clear_auth();
select is(
  has_function_privilege('anon', 'public.wall_takeoff_status(uuid, text)', 'execute')
    or has_function_privilege('anon', 'public.wall_takeoff_tick(uuid, boolean)', 'execute')
    or has_function_privilege('anon', 'public.wall_takeoff_line_save(uuid, uuid, jsonb)', 'execute')
    or has_function_privilege('anon', 'public.wall_takeoff_line_remove(uuid)', 'execute'),
  false, 'a visitor who is not signed in calls none of them');
select is(
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename in ('wall_takeoff_lines', 'wall_takeoff_line_defaults')
      and cmd <> 'SELECT'),
  0::bigint, 'and no table takes a write from a client');

select * from finish();
rollback;
