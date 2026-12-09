-- Display Walls · tests 66 (20261210100000_wall_flow.sql).
--
-- THE FLOW AS THE TEAM WORKS IT (meeting of 8 Dec 2026):
--
-- · Step 1 holds the surfaces; step 2 is Design & Rendering; step 3 is new:
--   DEALER APPROVAL.
-- · Step 2 is not "marked complete": it is SENT FOR APPROVAL, which needs a
--   rendering and records a ROUND — what was sent, at which version.
-- · Step 3 closes by the dealer's answer. "Changes requested" needs the
--   dealer's words, closes the round with them and opens step 2 again by rule.
-- · The projects that existed come through one conversion with nothing lost.
--
-- People: Gabriela and Alex (module admins), Kelcy (Design), Deon (Sales: the
-- team of step 1 and of Dealer Approval), David (Installation), Bianca (in the
-- module, on no team).

begin;
create extension if not exists pgtap with schema extensions;
select plan(117);

create temp table _w (k text primary key, id uuid);
grant select, insert on _w to authenticated;
create or replace function pg_temp.w(text) returns uuid language sql as $$ select id from _w where k = $1 $$;
create or replace function pg_temp.status(p_wall uuid, p_step int) returns text language sql as $$
  select status::text from public.wall_steps where wall_id = p_wall and step_no = p_step $$;
create or replace function pg_temp.three(p_wall uuid) returns text language sql as $$
  select string_agg(case status::text when 'completed' then 'C' when 'skipped' then 'S'
                                       when 'in_progress' then 'I' else '-' end, '' order by step_no)
    from public.wall_steps where wall_id = p_wall and step_no <= 3 $$;
-- What "the browser uploaded" for a wall of gmx-us.
create or replace function pg_temp.obj(p_wall uuid, variadic p_ids uuid[]) returns void language sql as $$
  insert into storage.objects (bucket_id, name)
  select 'walls', '11111111-1111-1111-1111-111111111111/' || p_wall || '/' || i || '/original.png'
    from unnest(p_ids) i $$;
create or replace function pg_temp.add(p_wall uuid, p_id uuid, p_kind text, p_name text, p_replaces uuid default null)
returns uuid language sql as $$
  select public.wall_file_add(p_id, p_wall, p_kind, null, p_name, 'image/png', 1000, 'png', false, null, null, p_replaces) $$;
create or replace function pg_temp.round(p_wall uuid, p_no int) returns public.wall_approval_rounds language sql as $$
  select * from public.wall_approval_rounds where wall_id = p_wall and round_no = p_no $$;

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _w select k, wall_create('d0000000-0000-0000-0000-000000000001')
  from unnest(array['a', 'b', 'c', 'd']) k;
-- A project whose owner is somebody else: Deon.
insert into _w values ('o', wall_create('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000004'));
reset role;

select pg_temp.obj(pg_temp.w('a'),
  'fd660000-0000-0000-0000-000000000001', 'fd660000-0000-0000-0000-000000000002',
  'fd660000-0000-0000-0000-000000000003', 'fd660000-0000-0000-0000-000000000004',
  'fd660000-0000-0000-0000-000000000005', 'fd660000-0000-0000-0000-000000000006',
  'fd660000-0000-0000-0000-000000000007', 'fd660000-0000-0000-0000-000000000008');
select pg_temp.obj(pg_temp.w('b'), 'fd660000-0000-0000-0000-0000000000b1');
select pg_temp.obj(pg_temp.w('c'), 'fd660000-0000-0000-0000-0000000000c1');

-- ── The nine steps ───────────────────────────────────────────────────────────

select is(
  (select array_agg(d.step_no || ':' || d.key || '/' || t.key order by d.step_no)
     from wall_step_definitions d join wall_teams t on t.id = d.team_id
    where d.org_id = '11111111-1111-1111-1111-111111111111'),
  array['1:general/sales', '2:renderings/design', '3:approval/sales',
        '4:marketing/marketing', '5:takeoff/technical_ops', '6:signage/marketing_production',
        '7:production/warehouse', '8:shipping/logistics', '9:installation/installation'],
  'the nine steps: the surfaces are step 1''s, Design & Rendering is 2, Dealer Approval is 3');
select is(
  (select array_agg(name order by step_no) from wall_step_definitions
    where org_id = '11111111-1111-1111-1111-111111111111' and step_no <= 3),
  array['General & Intake', 'Design & Rendering', 'Dealer Approval'], 'named as the team names them');
select is(
  (select count(*) from wall_teams
    where org_id = '11111111-1111-1111-1111-111111111111' and key = 'architecture'),
  0::bigint, 'the Architecture team is retired');

insert into organizations (id, name, slug)
values ('33333333-3333-3333-3333-333333333333', 'Fresh Org', 'fresh-org-test');
select is(
  (select array_agg(d.step_no || ':' || d.key || '/' || t.key order by d.step_no)
     from wall_step_definitions d join wall_teams t on t.id = d.team_id
    where d.org_id = '33333333-3333-3333-3333-333333333333'),
  (select array_agg(d.step_no || ':' || d.key || '/' || t.key order by d.step_no)
     from wall_step_definitions d join wall_teams t on t.id = d.team_id
    where d.org_id = '11111111-1111-1111-1111-111111111111'),
  'a new organisation is set up with the same nine');
select is(
  (select array_agg(key order by sort) from wall_teams where org_id = '33333333-3333-3333-3333-333333333333'),
  array['sales', 'design', 'marketing', 'technical_ops', 'marketing_production',
        'warehouse', 'logistics', 'installation'],
  'and eight teams');

select is(
  (select array[private.wall_file_step_key('surface_photo'), private.wall_file_step_key('before_photo'),
                private.wall_file_step_key('drawing'), private.wall_file_step_key('rendering'),
                coalesce(private.wall_file_step_key('final_rendering'), '(none)')]),
  array['general', 'general', 'renderings', 'renderings', '(none)'],
  'the drawers follow: photos to step 1, drawings to step 2, no drawer of final renderings');
select is(
  (select array[coalesce(private.wall_file_move_target('rendering'), '(none)'),
                private.wall_file_move_target('marketing')]),
  array['(none)', 'final_marketing'], 'only Marketing still moves a document between two drawers');

-- ── The surfaces are step 1's ────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_surface_save(pg_temp.w('a'), null, '{"name": "Wall", "kind": "wall"}') $$,
  '42501', null, 'Design does not add a surface: it is step 1''s now');
reset role;

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_surface_save(pg_temp.w('a'), null, '{"name": "Wall", "kind": "wall"}') $$,
  'step 1''s team adds a surface');
select is(
  (select step_no from wall_events where wall_id = pg_temp.w('a') and kind = 'surface_added'),
  1, 'and the history has it on step 1');
reset role;

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_people_set(pg_temp.w('a'), 1,
  array['c0000000-0000-0000-0000-000000000020', 'c0000000-0000-0000-0000-000000000001']::uuid[]);
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_surface_save(pg_temp.w('a'),
       (select id from wall_surfaces where wall_id = pg_temp.w('a')), '{"width_in": 115}') $$,
  'whoever is with step 1 measures a surface somebody else added');
select lives_ok(
  $$ select wall_file_add('fd660000-0000-0000-0000-000000000007', pg_temp.w('a'), 'surface_photo',
       (select id from wall_surfaces where wall_id = pg_temp.w('a')),
       'wall.png', 'image/png', 1000, 'png', false, null, null) $$,
  'and adds its photo');
select throws_ok(
  $$ select pg_temp.add(pg_temp.w('a'), 'fd660000-0000-0000-0000-000000000008', 'drawing', 'plan.png') $$,
  '42501', null, 'but not a technical drawing: that drawer is step 2''s');
reset role;
select is(
  (select step_no from wall_events where wall_id = pg_temp.w('a') and kind = 'file_added'
      and params ->> 'kind' = 'surface_photo'),
  1, 'a surface photo is a line of step 1');

-- ── Step 2 is sent for approval ──────────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_action(pg_temp.w('a'), 1, 'complete');
reset role;
select is(pg_temp.three(pg_temp.w('a')), 'CI-', 'step 1 completed starts Design & Rendering');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select pg_temp.add(pg_temp.w('a'), 'fd660000-0000-0000-0000-000000000008', 'drawing', 'plan.png') $$,
  'Design adds a technical drawing');
select throws_ok(
  $$ select wall_step_action(pg_temp.w('a'), 2, 'complete') $$,
  '23514', 'Send the renderings for approval instead',
  'step 2 is not marked complete while the dealer has not answered');
select throws_ok(
  $$ select wall_approval_send(pg_temp.w('a')) $$,
  '23514', 'There is no rendering to send yet', 'nothing is sent without a rendering');
select throws_ok(
  $$ select pg_temp.add(pg_temp.w('a'), 'fd660000-0000-0000-0000-000000000006', 'final_rendering', 'old.png') $$,
  '23514', null, 'there is no drawer of final renderings to add to');

select pg_temp.add(pg_temp.w('a'), 'fd660000-0000-0000-0000-000000000001', 'rendering', 'Lobby.png');
select pg_temp.add(pg_temp.w('a'), 'fd660000-0000-0000-0000-000000000002', 'rendering', 'Lobby v2.png',
                   'fd660000-0000-0000-0000-000000000001');
select pg_temp.add(pg_temp.w('a'), 'fd660000-0000-0000-0000-000000000003', 'rendering', 'Counter.png');
reset role;

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_approval_send(pg_temp.w('a')) $$,
  '42501', null, 'somebody who has no part in step 2 does not send its renderings');
reset role;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(wall_approval_send(pg_temp.w('a')), 1, 'Design sends them: round 1');
reset role;

select is(pg_temp.three(pg_temp.w('a')), 'CCI', 'step 2 is closed and Dealer Approval starts');
select is(
  (select array[(pg_temp.round(pg_temp.w('a'), 1)).sent_by::text,
                coalesce((pg_temp.round(pg_temp.w('a'), 1)).answer, '(waiting)')]),
  array['c0000000-0000-0000-0000-000000000022', '(waiting)'], 'the round says who sent it, and waits');
select is(
  (select array_agg((f ->> 'file_name') || ' v' || (f ->> 'version_no') order by f ->> 'file_name')
     from jsonb_array_elements((pg_temp.round(pg_temp.w('a'), 1)).files) f),
  array['Counter.png v1', 'Lobby v2.png v2'],
  'and what was sent: each rendering at its newest version, the drawing not among them');
select is(
  (select array_agg((f ->> 'file_id') order by f ->> 'file_name')
     from jsonb_array_elements((pg_temp.round(pg_temp.w('a'), 1)).files) f),
  array['fd660000-0000-0000-0000-000000000003', 'fd660000-0000-0000-0000-000000000002'],
  'by the very file');
select is(
  (select array[step_no::text, params ->> 'round', params ->> 'files'] from wall_events
    where wall_id = pg_temp.w('a') and kind = 'approval_sent'),
  array['2', '1', '2'], 'the history says it on step 2');
select is(
  (select count(*) from wall_events
    where wall_id = pg_temp.w('a') and kind = 'step_started' and step_no = 3 and params ->> 'auto' = 'true'),
  1::bigint, 'and that Dealer Approval started by itself');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_approval_send(pg_temp.w('a')) $$,
  '23514', null, 'a step that is closed sends nothing again');

-- ── Step 3 closes by the dealer's answer ─────────────────────────────────────

select throws_ok(
  $$ select wall_approval_answer(pg_temp.w('a'), 'approved', null) $$,
  '42501', null, 'Design does not answer for the dealer');
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_approval_answer(pg_temp.w('a'), 'approved', null) $$,
  '42501', null, 'nor does somebody with no part in step 3');
reset role;

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_action(pg_temp.w('a'), 3, 'complete') $$,
  '23514', 'Say what the dealer answered instead', 'Dealer Approval is not marked complete either');
reset role;

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_approval_answer(pg_temp.w('a'), 'maybe', null) $$,
  '23514', null, 'an answer is approved or changes');
select throws_ok(
  $$ select wall_approval_answer(pg_temp.w('a'), 'changes', null) $$,
  '23514', 'Say what the dealer asked to change', 'changes need the dealer''s words');
select throws_ok(
  $$ select wall_approval_answer(pg_temp.w('a'), 'changes', '   ') $$,
  '23514', 'Say what the dealer asked to change', 'blanks are not words');
select lives_ok(
  $$ select wall_approval_answer(pg_temp.w('a'), 'changes', '  Darker wood on the counter ') $$,
  'step 3''s team says the dealer asked for changes');
reset role;

select is(
  (select array[(pg_temp.round(pg_temp.w('a'), 1)).answer, (pg_temp.round(pg_temp.w('a'), 1)).words,
                (pg_temp.round(pg_temp.w('a'), 1)).answered_by::text]),
  array['changes', 'Darker wood on the counter', 'c0000000-0000-0000-0000-000000000004'],
  'the round is closed with the dealer''s words, tidied, and who recorded them');
select is(pg_temp.three(pg_temp.w('a')), 'CI-', 'step 2 is open again by rule and step 3 waits');
select is(
  (select array[started_at is null, finished_at is null] from wall_steps
    where wall_id = pg_temp.w('a') and step_no = 3),
  array[true, true], 'step 3 waits as a step that never started');
select is(
  (select finished_at is null and finished_by is null from wall_steps
    where wall_id = pg_temp.w('a') and step_no = 2),
  true, 'step 2 is in progress, not finished by anybody');
select is(
  (select array[step_no::text, params ->> 'round', params ->> 'words'] from wall_events
    where wall_id = pg_temp.w('a') and kind = 'approval_changes'),
  array['3', '1', 'Darker wood on the counter'], 'the history keeps the request');
select is(
  (select array[step_no::text, params ->> 'auto'] from wall_events
    where wall_id = pg_temp.w('a') and kind = 'step_reopened'),
  array['2', 'true'], 'and says step 2 was opened again by the rule, not by an admin');

-- What was sent stays said, whatever happens to the files afterwards.
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select wall_file_remove('fd660000-0000-0000-0000-000000000003');
select pg_temp.add(pg_temp.w('a'), 'fd660000-0000-0000-0000-000000000004', 'rendering', 'Lobby v3.png',
                   'fd660000-0000-0000-0000-000000000002');
reset role;
select is(
  (select array_agg((f ->> 'file_name') || ' v' || (f ->> 'version_no') order by f ->> 'file_name')
     from jsonb_array_elements((pg_temp.round(pg_temp.w('a'), 1)).files) f),
  array['Counter.png v1', 'Lobby v2.png v2'],
  'round 1 still says what was sent: the rendering removed since, and the version of that day');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(wall_approval_send(pg_temp.w('a')), 2, 'the new version goes out: round 2');
reset role;
select is(
  (select array_agg((f ->> 'file_name') || ' v' || (f ->> 'version_no'))
     from jsonb_array_elements((pg_temp.round(pg_temp.w('a'), 2)).files) f),
  array['Lobby v3.png v3'], 'holding what there is now');
select is(pg_temp.three(pg_temp.w('a')), 'CCI', 'and Dealer Approval starts again');

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select wall_approval_answer(pg_temp.w('a'), 'changes', 'Logo bigger');
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select pg_temp.add(pg_temp.w('a'), 'fd660000-0000-0000-0000-000000000005', 'rendering', 'Lobby v4.png',
                   'fd660000-0000-0000-0000-000000000004');
select is(wall_approval_send(pg_temp.w('a')), 3, 'round 3');
reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_approval_answer(pg_temp.w('a'), 'approved', null) $$,
  'the dealer approves');
reset role;

select is(
  (select array_agg(coalesce(answer, '?') || ':' || coalesce(words, '') order by round_no)
     from wall_approval_rounds where wall_id = pg_temp.w('a')),
  array['changes:Darker wood on the counter', 'changes:Logo bigger', 'approved:'],
  'three rounds, each with its answer and its words');
select is(
  (select array[status::text, finished_by::text] from wall_steps
    where wall_id = pg_temp.w('a') and step_no = 3),
  array['completed', 'c0000000-0000-0000-0000-000000000004'], 'Dealer Approval is completed by who said so');
select is(pg_temp.status(pg_temp.w('a'), 4), 'in_progress', 'and Marketing starts');
select is(
  (select array[step_no::text, params ->> 'round'] from wall_events
    where wall_id = pg_temp.w('a') and kind = 'approval_approved'),
  array['3', '3'], 'the history says which round was approved');

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_approval_answer(pg_temp.w('a'), 'approved', null) $$,
  '23514', null, 'a step that is closed takes no second answer');
reset role;

-- Once the dealer has answered, step 2 is a step like any other.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_action(pg_temp.w('a'), 2, 'reopen');
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_approval_send(pg_temp.w('a')) $$,
  '23514', null, 'nothing is sent to a Dealer Approval that is closed');
select lives_ok(
  $$ select wall_step_action(pg_temp.w('a'), 2, 'complete') $$,
  'step 2, reopened after the approval, is completed as any step');
reset role;

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select is(
  (select jsonb_array_length(wall_detail(pg_temp.w('a')) -> 'rounds')), 3,
  'the project''s read carries its rounds');
select is(
  (select array_agg(r ->> 'round_no' order by ord)
     from jsonb_array_elements(wall_detail(pg_temp.w('a')) -> 'rounds') with ordinality as x(r, ord)),
  array['1', '2', '3'], 'oldest first');
select is(
  (select (wall_detail(pg_temp.w('a')) -> 'rounds' -> 0) ?& array['round_no', 'sent_at', 'sent_by', 'files',
     'answer', 'answered_at', 'answered_by', 'words', 'brought_over']),
  true, 'each with what the page shows');
select is(
  (select (wall_detail(pg_temp.w('a')) -> 'wall') ? 'rendering_status'), false,
  'and no longer the four-state dealer response');
reset role;

-- ── An answer with no round waiting ──────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_action(pg_temp.w('b'), 1, 'complete');
select wall_step_action(pg_temp.w('b'), 3, 'start');
reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_approval_answer(pg_temp.w('b'), 'approved', null) $$,
  '23514', 'There is no rendering to answer for', 'with no rendering there is nothing to approve');
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select pg_temp.add(pg_temp.w('b'), 'fd660000-0000-0000-0000-0000000000b1', 'rendering', 'Front.png');
reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_approval_answer(pg_temp.w('b'), 'approved', 'By phone, Tuesday') $$,
  'an answer to a step started out of turn is taken');
reset role;
select is(
  (select array[r.round_no::text, r.answer, r.sent_by::text, jsonb_array_length(r.files)::text, r.words]
     from wall_approval_rounds r where r.wall_id = pg_temp.w('b')),
  array['1', 'approved', 'c0000000-0000-0000-0000-000000000004', '1', 'By phone, Tuesday'],
  'the round is recorded on the spot, from the renderings there are; an approval may carry a word');
select is(pg_temp.three(pg_temp.w('b')), 'CIC', 'step 2 stays open');
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_action(pg_temp.w('b'), 2, 'complete') $$,
  'and is completed plainly: the dealer already answered');
reset role;

-- ── Sent again before an answer ──────────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_action(pg_temp.w('c'), 1, 'complete');
select pg_temp.add(pg_temp.w('c'), 'fd660000-0000-0000-0000-0000000000c1', 'rendering', 'Side.png');
select wall_approval_send(pg_temp.w('c'));
select wall_step_action(pg_temp.w('c'), 2, 'reopen');
select is(wall_approval_send(pg_temp.w('c')), 2, 'sent again before the dealer answered: round 2');
reset role;
select is(
  (select array_agg(coalesce(answer, '(waiting)') order by round_no)
     from wall_approval_rounds where wall_id = pg_temp.w('c')),
  array['replaced', '(waiting)'], 'the round it replaces says so; one round waits');
select is(pg_temp.three(pg_temp.w('c')), 'CCI', 'Dealer Approval is still in progress');

-- Skipped with a round waiting: nobody will answer that round, and it says so.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_action(pg_temp.w('c'), 3, 'skip', 'The dealer left it to us');
reset role;
select is(
  (select array_agg(coalesce(answer, '(waiting)') order by round_no)
     from wall_approval_rounds where wall_id = pg_temp.w('c')),
  array['replaced', 'withdrawn'], 'skipping Dealer Approval withdraws the round that waited');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_action(pg_temp.w('c'), 3, 'reopen');
select wall_approval_answer(pg_temp.w('c'), 'approved', null);
reset role;
select is(
  (select array_agg(coalesce(answer, '(waiting)') order by round_no)
     from wall_approval_rounds where wall_id = pg_temp.w('c')),
  array['replaced', 'withdrawn', 'approved'],
  'reopened and answered, the answer is a round of its own, not the one that was withdrawn');

-- ── No dealer to ask ─────────────────────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_action(pg_temp.w('d'), 1, 'complete');
select lives_ok(
  $$ select wall_step_action(pg_temp.w('d'), 3, 'skip', 'The store has no say in it') $$,
  'an admin skips Dealer Approval');
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_action(pg_temp.w('d'), 2, 'complete') $$,
  'and step 2 is then completed with nothing sent, and no rendering asked for');
reset role;
select is(pg_temp.three(pg_temp.w('d')) || pg_temp.status(pg_temp.w('d'), 4), 'CCSin_progress',
  'Marketing starts');

-- ── A finished project ───────────────────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_approval_send('fb000000-0000-0000-0000-0000000000a3') $$,
  '23514', null, 'a finished project sends nothing');
select throws_ok(
  $$ select wall_approval_answer('fb000000-0000-0000-0000-0000000000a3', 'approved', null) $$,
  '23514', null, 'and takes no answer');
reset role;

-- ── The owner is with Dealer Approval ────────────────────────────────────────

select is(
  (select array_agg(step_no || ':' || (told_at is not null) order by step_no) from wall_step_people
    where wall_id = pg_temp.w('o') and membership_id = 'c0000000-0000-0000-0000-000000000004'
      and removed_at is null),
  array['1:false', '3:false'],
  'a project''s owner is with step 1 and with Dealer Approval, owed the word when somebody else started it');
select is(
  (select array_agg(step_no || ':' || (told_at is not null) order by step_no) from wall_step_people
    where wall_id = pg_temp.w('d') and membership_id = 'c0000000-0000-0000-0000-000000000020'
      and removed_at is null),
  array['1:true', '3:true'], 'and owed nothing when she started it herself');

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_update(pg_temp.w('o'), '{"owner_id": "c0000000-0000-0000-0000-000000000001"}');
select wall_update(pg_temp.w('a'), '{"owner_id": "c0000000-0000-0000-0000-000000000001"}');
reset role;
select is(
  (select array_agg(step_no order by step_no) from wall_step_people
    where wall_id = pg_temp.w('o') and membership_id = 'c0000000-0000-0000-0000-000000000001'
      and removed_at is null),
  array[1, 3], 'a new owner joins both while they are open');
select is(
  (select count(*) from wall_step_people
    where wall_id = pg_temp.w('a') and step_no = 3
      and membership_id = 'c0000000-0000-0000-0000-000000000001' and removed_at is null),
  0::bigint, 'and is not put on a Dealer Approval that is closed');

-- ── Who may touch what ───────────────────────────────────────────────────────

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ insert into wall_approval_rounds (org_id, wall_id, round_no)
     values ('11111111-1111-1111-1111-111111111111', pg_temp.w('a'), 9) $$,
  '42501', null, 'no client writes a round');
select is(
  (select count(*) from wall_approval_rounds where wall_id = pg_temp.w('a')), 3::bigint,
  'a member of the module reads them');
select is((select count(*) from wall_flow_backup), 0::bigint, 'nobody reads what was kept aside');
reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(
  (select count(*) from wall_approval_rounds), 0::bigint, 'somebody outside the module reads none');
reset role;
select ok(
  not has_function_privilege('anon', 'public.wall_approval_send(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.wall_approval_answer(uuid, text, text)', 'execute')
  and not has_function_privilege('authenticated', 'private.wall_flow_convert(uuid)', 'execute'),
  'nobody signed out sends or answers, and no client converts an organisation');
select ok(
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname = 'wall_rendering_status'),
  'the four-state dealer response is gone');

-- The line that says the steps were reorganised does not make a project "changed".
insert into wall_events (org_id, wall_id, kind, created_at)
values ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000a3',
        'steps_reorganised', now() + interval '1 day');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select ok(
  (select last_change_at < now() + interval '1 hour' from wall_board(false)
    where id = 'fb000000-0000-0000-0000-0000000000a3'),
  'the reorganisation is not a project''s last change');
reset role;

-- ── Bringing the existing projects over ──────────────────────────────────────
--
-- An organisation as every one stood before: the old nine, somebody on
-- Architecture, an invitation waiting for that team, and a project in each
-- state production holds (read 9 Dec) and a few it does not.

insert into organizations (id, name, slug)
values ('44444444-4444-4444-4444-444444444444', 'Old Org', 'old-org-test');
delete from wall_step_definitions where org_id = '44444444-4444-4444-4444-444444444444';
insert into wall_teams (org_id, key, name, sort)
values ('44444444-4444-4444-4444-444444444444', 'architecture', 'Architecture', 2);
insert into wall_step_definitions (org_id, step_no, key, name, team_id, sla_days)
select '44444444-4444-4444-4444-444444444444', v.step_no, v.key, v.name, t.id, v.sla
from (values
  (1, 'general',      'General & Intake',        'sales', 5),
  (2, 'measurements', 'Surfaces & Measurements', 'architecture', 14),
  (3, 'renderings',   'Photos & Renderings',     'design', 21),
  (4, 'marketing',    'Marketing',               'marketing', 14),
  (5, 'takeoff',      'Take-Off',                'technical_ops', 14),
  (6, 'signage',      'Plaques & Signage',       'marketing_production', 14),
  (7, 'production',   'Production',              'warehouse', 14),
  (8, 'shipping',     'Shipping & Delivery',     'logistics', 14),
  (9, 'installation', 'Installation',            'installation', 14)
) as v(step_no, key, name, team_key, sla)
join wall_teams t on t.org_id = '44444444-4444-4444-4444-444444444444' and t.key = v.team_key;

create temp table _x (k text primary key, id uuid, plan text, rs text);
insert into _x (k, id, plan, rs)
select v.k, ('fe660000-0000-0000-0000-0000000000' || lpad(v.n::text, 2, '0'))::uuid, v.plan, v.rs
from (values
  ('x1', 1, 'CCCI-----', 'not_sent'),            -- 8 in production
  ('x2', 2, 'CCI------', 'not_sent'),            -- 6
  ('x3', 3, 'I--------', 'not_sent'),            -- 4
  ('x4', 4, 'II-------', 'not_sent'),            -- 2
  ('x5', 5, 'CICI-----', 'not_sent'),            -- DW-006
  ('x6', 6, 'CCI------', 'approved'),            -- DW-017
  ('x7', 7, 'I-C------', 'sent'),                -- DW-013
  ('x8', 8, 'CCC------', 'changes_requested'),
  ('x9', 9, 'SS-------', 'not_sent'),
  ('xa', 10, 'CSI------', 'not_sent'),
  ('xb', 11, 'CCS------', 'not_sent')
) as v(k, n, plan, rs);
create or replace function pg_temp.x(text) returns uuid language sql as $$ select id from _x where k = $1 $$;

insert into walls (id, org_id, code, account_id, rendering_status, rendering_status_at, rendering_status_by, owner_id)
select x.id, '44444444-4444-4444-4444-444444444444', 'DW-9' || right(x.id::text, 2),
       'd0000000-0000-0000-0000-000000000001', x.rs,
       case when x.rs <> 'not_sent' then timestamptz '2026-12-07 12:00+00' end,
       case when x.rs <> 'not_sent' then 'c0000000-0000-0000-0000-000000000021'::uuid end,
       case when x.k in ('x2', 'x7') then 'c0000000-0000-0000-0000-000000000003'::uuid end
  from _x x;
-- Step n started on 1 Dec + n days and, when closed, finished two days later.
insert into wall_steps (org_id, wall_id, step_no, status, started_at, finished_at, finished_by, skip_reason)
select '44444444-4444-4444-4444-444444444444', x.id, n,
       (case substr(x.plan, n, 1) when 'C' then 'completed' when 'S' then 'skipped'
                                  when 'I' then 'in_progress' else 'pending' end)::wall_step_status,
       case when substr(x.plan, n, 1) in ('C', 'I') then timestamptz '2026-12-01 12:00+00' + make_interval(days => n) end,
       case when substr(x.plan, n, 1) in ('C', 'S') then timestamptz '2026-12-03 12:00+00' + make_interval(days => n) end,
       case when substr(x.plan, n, 1) in ('C', 'S') then
         (array['c0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000021',
                'c0000000-0000-0000-0000-000000000022'])[least(n, 3)]::uuid end,
       case when substr(x.plan, n, 1) = 'S' then 'No need of step ' || n end
  from _x x, generate_series(1, 9) n;
update wall_steps set due_date = '2026-12-10' where wall_id = pg_temp.x('x2') and step_no = 1;
update wall_steps set due_date = '2026-12-15' where wall_id = pg_temp.x('x2') and step_no = 2;
update wall_steps set due_date = '2026-12-20' where wall_id = pg_temp.x('x2') and step_no = 3;

-- Who the old steps were with, on x2: Deon on 1 (told); Alex on 2 (never
-- told) and Deon on 2 too, taken off since but told; Kelcy on 3.
insert into wall_step_people (org_id, wall_id, step_no, membership_id, added_at, removed_at, told_at) values
  ('44444444-4444-4444-4444-444444444444', pg_temp.x('x2'), 1, 'c0000000-0000-0000-0000-000000000004',
   '2026-12-02 12:00+00', null, '2026-12-02 12:05+00'),
  ('44444444-4444-4444-4444-444444444444', pg_temp.x('x2'), 2, 'c0000000-0000-0000-0000-000000000021',
   '2026-12-03 12:00+00', null, null),
  ('44444444-4444-4444-4444-444444444444', pg_temp.x('x2'), 2, 'c0000000-0000-0000-0000-000000000004',
   '2026-12-01 12:00+00', '2026-12-04 12:00+00', '2026-12-01 12:05+00'),
  ('44444444-4444-4444-4444-444444444444', pg_temp.x('x2'), 3, 'c0000000-0000-0000-0000-000000000022',
   '2026-12-04 12:00+00', null, '2026-12-04 12:05+00');

insert into wall_events (org_id, wall_id, step_no, kind, params, actor_id, created_at) values
  ('44444444-4444-4444-4444-444444444444', pg_temp.x('x2'), 1, 'step_completed', '{"days": 2}',
   'c0000000-0000-0000-0000-000000000004', '2026-12-04 12:00+00'),
  ('44444444-4444-4444-4444-444444444444', pg_temp.x('x2'), 2, 'step_completed', '{"days": 2}',
   'c0000000-0000-0000-0000-000000000021', '2026-12-05 12:00+00'),
  ('44444444-4444-4444-4444-444444444444', pg_temp.x('x2'), 3, 'step_started', '{"auto": true}',
   null, '2026-12-05 12:00+00'),
  ('44444444-4444-4444-4444-444444444444', pg_temp.x('x2'), 4, 'step_due_set', '{}',
   null, '2026-12-05 12:00+00');

-- Renderings on x6 (approved on 7 Dec at noon): Lobby v1 and v2 before the
-- answer, Lobby v3 and a new Counter after it; one in the old final drawer.
insert into wall_files (id, org_id, wall_id, kind, doc_id, version_no, storage_path, file_name, mime_type, size_bytes, created_at) values
  ('fc660000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444', pg_temp.x('x6'), 'rendering',
   'fc660000-0000-0000-0000-000000000001', 1, 'x6/1.png', 'Lobby.png', 'image/png', 10, '2026-12-05 12:00+00'),
  ('fc660000-0000-0000-0000-000000000002', '44444444-4444-4444-4444-444444444444', pg_temp.x('x6'), 'rendering',
   'fc660000-0000-0000-0000-000000000001', 2, 'x6/2.png', 'Lobby v2.png', 'image/png', 10, '2026-12-06 12:00+00'),
  ('fc660000-0000-0000-0000-000000000003', '44444444-4444-4444-4444-444444444444', pg_temp.x('x6'), 'rendering',
   'fc660000-0000-0000-0000-000000000001', 3, 'x6/3.png', 'Lobby v3.png', 'image/png', 10, '2026-12-08 12:00+00'),
  ('fc660000-0000-0000-0000-000000000004', '44444444-4444-4444-4444-444444444444', pg_temp.x('x6'), 'final_rendering',
   'fc660000-0000-0000-0000-000000000004', 1, 'x6/4.png', 'Final.png', 'image/png', 10, '2026-12-06 13:00+00'),
  ('fc660000-0000-0000-0000-000000000005', '44444444-4444-4444-4444-444444444444', pg_temp.x('x6'), 'rendering',
   'fc660000-0000-0000-0000-000000000005', 1, 'x6/5.png', 'Counter.png', 'image/png', 10, '2026-12-08 13:00+00'),
  ('fc660000-0000-0000-0000-000000000006', '44444444-4444-4444-4444-444444444444', pg_temp.x('x7'), 'rendering',
   'fc660000-0000-0000-0000-000000000006', 1, 'x7/6.png', 'Sent.png', 'image/png', 10, '2026-12-06 12:00+00'),
  -- As production had it (DW-013): "sent" was marked a minute BEFORE the
  -- renderings were uploaded. x7 got one more after the mark; x8 got its only one.
  ('fc660000-0000-0000-0000-000000000007', '44444444-4444-4444-4444-444444444444', pg_temp.x('x7'), 'rendering',
   'fc660000-0000-0000-0000-000000000007', 1, 'x7/7.png', 'Sent later.png', 'image/png', 10, '2026-12-07 12:01+00'),
  ('fc660000-0000-0000-0000-000000000008', '44444444-4444-4444-4444-444444444444', pg_temp.x('x8'), 'rendering',
   'fc660000-0000-0000-0000-000000000008', 1, 'x8/8.png', 'Asked.png', 'image/png', 10, '2026-12-07 12:01+00');

-- TJ (the owner of x2 and x7) on Architecture, and an invitation waiting for
-- Architecture and Marketing.
insert into wall_members (id, org_id, membership_id, is_admin)
select 'fa660000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444', m.id, false
  from memberships m join users u on u.id = m.user_id where u.email = 'tj@gmxgroup.com' limit 1;
insert into wall_member_teams (org_id, wall_member_id, team_id)
select '44444444-4444-4444-4444-444444444444', 'fa660000-0000-0000-0000-000000000001', t.id
  from wall_teams t where t.org_id = '44444444-4444-4444-4444-444444444444' and t.key = 'architecture';
insert into wall_invitations (id, org_id, email, team_ids, invited_by)
select 'fa660000-0000-0000-0000-000000000002', '44444444-4444-4444-4444-444444444444', 'new@example.test',
       array(select t.id from wall_teams t
              where t.org_id = '44444444-4444-4444-4444-444444444444' and t.key in ('architecture', 'marketing')),
       'c0000000-0000-0000-0000-000000000020';

create temp table _before as
select (select count(*) from wall_files where org_id = '44444444-4444-4444-4444-444444444444') as files,
       (select count(*) from wall_events where org_id = '44444444-4444-4444-4444-444444444444') as events,
       (select count(*) from wall_steps where org_id = '44444444-4444-4444-4444-444444444444') as steps;

select lives_ok(
  $$ select private.wall_flow_convert('44444444-4444-4444-4444-444444444444') $$,
  'an organisation with the old nine is brought over');

select is(
  (select array_agg(d.step_no || ':' || d.key || '/' || t.key || '/' || d.sla_days order by d.step_no)
     from wall_step_definitions d join wall_teams t on t.id = d.team_id
    where d.org_id = '44444444-4444-4444-4444-444444444444' and d.step_no <= 4),
  array['1:general/sales/5', '2:renderings/design/21', '3:approval/sales/14', '4:marketing/marketing/14'],
  'its steps are the new nine, each keeping the days it had');
select is(
  (select array_agg(x.k || '=' || pg_temp.three(x.id) order by x.k) from _x x),
  array['x1=CCC', 'x2=CI-', 'x3=I--', 'x4=I--', 'x5=ICC', 'x6=CCC', 'x7=ICI', 'x8=CI-', 'x9=S--',
        'xa=CI-', 'xb=CSS'],
  'every project stands where it stood, by the rules agreed');
select is(
  (select (select count(*) from wall_steps where org_id = '44444444-4444-4444-4444-444444444444')),
  (select steps from _before), 'no step row is lost or added: nine a project');

-- New step 1 is the old 1 and 2 together.
select is(
  (select array[started_at, finished_at]::text[] from wall_steps where wall_id = pg_temp.x('x1') and step_no = 1),
  array[timestamptz '2026-12-02 12:00+00', timestamptz '2026-12-05 12:00+00']::text[],
  'it keeps the earliest start and the later finish');
select is(
  (select finished_by from wall_steps where wall_id = pg_temp.x('x1') and step_no = 1),
  'c0000000-0000-0000-0000-000000000021'::uuid, 'finished by whoever closed the later of the two');
select is(
  (select array[status::text, skip_reason] from wall_steps where wall_id = pg_temp.x('x9') and step_no = 1),
  array['skipped', 'No need of step 1 · No need of step 2'], 'skipped only when both were, with both reasons');
select is(
  (select array[status::text, coalesce(skip_reason, '(none)'), (started_at is not null)::text]
     from wall_steps where wall_id = pg_temp.x('x5') and step_no = 1),
  array['in_progress', '(none)', 'true'], 'in progress when either was still open');
select is(
  (select array_agg(coalesce(due_date::text, '(none)') order by step_no) from wall_steps
    where wall_id = pg_temp.x('x2') and step_no <= 3),
  array['2026-12-15', '2026-12-20', '(none)'], 'the later of the two "deliver by"; step 2 keeps its own');

-- New step 2 is the old step 3 as it stood.
select is(
  (select array[started_at, finished_at]::text[] from wall_steps where wall_id = pg_temp.x('x1') and step_no = 2),
  array[timestamptz '2026-12-04 12:00+00', timestamptz '2026-12-06 12:00+00']::text[],
  'Design & Rendering is the old step 3, with its own times');

-- Dealer Approval.
select is(
  (select array[status::text, coalesce(finished_by::text, '(nobody)'), finished_at::text] from wall_steps
    where wall_id = pg_temp.x('x1') and step_no = 3),
  array['completed', '(nobody)', (timestamptz '2026-12-06 12:00+00')::text],
  'where the renderings were closed, Dealer Approval is closed with them, by nobody: brought over');
select is(
  (select count(*) from wall_approval_rounds where wall_id = pg_temp.x('x1')), 0::bigint,
  'with no round: nothing was approved in the module');
select is(
  (select array[status::text, skip_reason] from wall_steps where wall_id = pg_temp.x('xb') and step_no = 3),
  array['skipped', 'No need of step 3'], 'renderings that were skipped leave nothing to approve');

select is(
  (select array[r.round_no::text, r.answer, r.answered_at::text, r.answered_by::text, r.brought_over::text]
     from wall_approval_rounds r where r.wall_id = pg_temp.x('x6')),
  array['1', 'approved', (timestamptz '2026-12-07 12:00+00')::text,
        'c0000000-0000-0000-0000-000000000021', 'true'],
  'an approval recorded before is a round approved that day by that person');
select is(
  (select array_agg((f ->> 'file_name') order by f ->> 'file_name')
     from wall_approval_rounds r, jsonb_array_elements(r.files) f where r.wall_id = pg_temp.x('x6')),
  array['Final.png', 'Lobby v2.png'],
  'holding the renderings there were that day, at the version of that day');
select is(
  (select array[s2.status::text, s2.finished_at::text, s3.status::text, s3.finished_by::text]
     from wall_steps s2, wall_steps s3
    where s2.wall_id = pg_temp.x('x6') and s2.step_no = 2 and s3.wall_id = s2.wall_id and s3.step_no = 3),
  array['completed', (timestamptz '2026-12-07 12:00+00')::text, 'completed',
        'c0000000-0000-0000-0000-000000000021'],
  'both steps are closed at the answer');
select is(pg_temp.status(pg_temp.x('x6'), 4), 'in_progress',
  'and the step after them starts, as it would have');

select is(
  (select array[coalesce(r.answer, '(waiting)'), r.sent_by::text, jsonb_array_length(r.files)::text]
     from wall_approval_rounds r where r.wall_id = pg_temp.x('x7')),
  array['(waiting)', 'c0000000-0000-0000-0000-000000000021', '2'],
  'renderings that were sent wait for the answer in a round: the ones there are, whenever they were uploaded');
select is(
  (select array[coalesce(r.answer, '(waiting)'), coalesce(r.words, '(no words)')]
     from wall_approval_rounds r where r.wall_id = pg_temp.x('x8')),
  array['changes', '(no words)'],
  'changes that were requested are a closed round; the words were never written');
select is(
  (select array_agg(f ->> 'file_name')
     from wall_approval_rounds r, jsonb_array_elements(r.files) f where r.wall_id = pg_temp.x('x8')),
  array['Asked.png'],
  'a response marked before its renderings were uploaded holds the renderings there are, not none');
select is(
  (select finished_at is null and started_at is not null from wall_steps
    where wall_id = pg_temp.x('x8') and step_no = 2),
  true, 'and Design & Rendering is in progress for them');

-- People.
select is(
  (select array_agg(step_no || ':' || right(membership_id::text, 2) || ':' ||
                    (removed_at is null) || ':' || (told_at is not null)
                    order by step_no, membership_id)
     from wall_step_people where wall_id = pg_temp.x('x2')),
  array['1:04:true:true', '1:21:true:false', '2:22:true:true', '3:03:true:true'],
  'both old steps'' people are with step 1 (told once is told), Design keeps its own, the owner is with Dealer Approval — old news, so she is owed no e-mail for it');
select is(
  (select count(*) from wall_step_people where wall_id = pg_temp.x('x7') and step_no = 3
      and membership_id = 'c0000000-0000-0000-0000-000000000003' and removed_at is null),
  1::bigint, 'an owner is with a Dealer Approval that is in progress too');

-- History.
select is(
  (select array_agg(step_no || '=' || coalesce(params ->> 'step_label', '(as it reads)') order by step_no)
     from wall_events where wall_id = pg_temp.x('x2') and step_no is not null),
  array['1=(as it reads)', '2=2 · Surfaces & Measurements', '3=3 · Photos & Renderings', '4=(as it reads)'],
  'a line written before still names the step as it was called then');
select is(
  (select count(*) from wall_events
    where org_id = '44444444-4444-4444-4444-444444444444' and kind = 'steps_reorganised'),
  (select count(*) from _x), 'each project gets one line saying the steps were reorganised');
select is(
  (select count(*) from wall_events e
    where e.org_id = '44444444-4444-4444-4444-444444444444'
      and e.kind not in ('steps_reorganised')
      and not (e.kind = 'step_started' and e.wall_id = pg_temp.x('x6') and e.step_no = 4)),
  (select events from _before), 'and no line of history is lost');

-- Files.
select is(
  (select array[(select count(*) from wall_files where org_id = '44444444-4444-4444-4444-444444444444'),
                (select count(*) from wall_files where org_id = '44444444-4444-4444-4444-444444444444'
                    and kind = 'final_rendering')]),
  array[(select files from _before), 0::bigint],
  'no file is lost; the final renderings are renderings');

-- Architecture.
select is(
  (select array_agg(t.key) from wall_member_teams mt join wall_teams t on t.id = mt.team_id
    where mt.wall_member_id = 'fa660000-0000-0000-0000-000000000001'),
  array['design'], 'whoever was on Architecture is on Design');
select is(
  (select array_agg(t.key order by t.key) from wall_invitations i, unnest(i.team_ids) x
     join wall_teams t on t.id = x where i.id = 'fa660000-0000-0000-0000-000000000002'),
  array['design', 'marketing'], 'an invitation waiting for Architecture is for Design');
select is(
  (select count(*) from wall_teams
    where org_id = '44444444-4444-4444-4444-444444444444' and key = 'architecture'),
  0::bigint, 'and the team is gone');

-- What was there is kept aside.
select is(
  (select array_agg(what || ':' || n order by what) from (
     select what, count(*) n from wall_flow_backup
      where org_id = '44444444-4444-4444-4444-444444444444' group by what) b),
  array['definition:3', 'file:1', 'invitation:1', 'step:33', 'step_person:4', 'team:1', 'team_member:1'],
  'the old definitions, step rows, people, drawers and team are kept aside');

select lives_ok(
  $$ select private.wall_flow_convert('44444444-4444-4444-4444-444444444444') $$,
  'asked twice, it is taken');
select is(
  (select array[(select count(*) from wall_events
                  where org_id = '44444444-4444-4444-4444-444444444444' and kind = 'steps_reorganised'),
                (select count(*) from wall_approval_rounds
                  where org_id = '44444444-4444-4444-4444-444444444444')]),
  array[(select count(*) from _x), 3::bigint], 'and changes nothing');

select * from finish();
rollback;
