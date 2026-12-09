-- Display Walls · tests 40 (20261202140000_display_walls_reads.sql).
--
-- What the screens read. A wall-only person cannot read an account, a user or
-- a territory (tests 38), so the module hands her exactly the few facts a wall
-- needs — the yard's name and town, its banner, its region, who the people are
-- — through functions that check she is in the module, and nothing more.
--
-- Uses the four seeded walls (fb…a1 on step 3, a2 on step 5, a3 finished, a4
-- in the other org).

begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

create temp table _w (k text primary key, id uuid);
grant select, insert on _w to authenticated;

-- David left the installer (suspended) and never had a name on file.
update memberships set status = 'suspended' where id = 'c0000000-0000-0000-0000-000000000023';
update users set full_name = null where id = 'a0000000-0000-0000-0000-000000000023';

-- ── wall_me ──────────────────────────────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(wall_me() ->> 'member', 'true', 'Gabriela is in the module');
select is(wall_me() ->> 'admin', 'true', 'and runs it');
select is(wall_me() ->> 'wall_only', 'true', 'and has nothing else');
select is(wall_me() ->> 'membership_id', 'c0000000-0000-0000-0000-000000000020', 'her membership');
select ok(
  wall_me() -> 'team_ids' ? (select id::text from wall_teams where key = 'logistics'),
  'she is on logistics');
insert into _w select 'arch', wall_create('d0000000-0000-0000-0000-000000000111');
select wall_update((select id from _w where k = 'arch'), '{"archived": true}');

reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select is(
  (wall_me() ->> 'member') || '/' || (wall_me() ->> 'admin') || '/' || (wall_me() ->> 'wall_only'),
  'true/false/false', 'Deon is in the module, runs nothing, and is a rep besides');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(wall_me() ->> 'member', 'false', 'TJ is not in the module');
select throws_ok($$ select * from wall_board() $$, '42501', null, 'so he gets no board');
select throws_ok(
  $$ select wall_detail('fb000000-0000-0000-0000-0000000000a1') $$,
  '42501', null, 'no wall');
select throws_ok($$ select * from wall_people() $$, '42501', null, 'and no people');

-- ── wall_board ───────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select count(*) from wall_board() where id in (
     'fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a2',
     'fb000000-0000-0000-0000-0000000000a3', 'fb000000-0000-0000-0000-0000000000a4')),
  3::bigint, 'the board has the org''s walls and not the other org''s');
select is(
  (select account_name || ' / ' || parent_name || ' / ' || region || ' / ' || account_city
     from wall_board() where id = 'fb000000-0000-0000-0000-0000000000a1'),
  'Ganahl Anaheim / Ganahl Lumber / Southern California / Anaheim',
  'a wall reads its yard, banner, region and town from the account');
select is(
  (select current_step_no from wall_board() where id = 'fb000000-0000-0000-0000-0000000000a1'),
  2, 'the current step is the one in progress');
select is(
  (select current_people from wall_board() where id = 'fb000000-0000-0000-0000-0000000000a1'),
  '["c0000000-0000-0000-0000-000000000022"]'::jsonb, 'with who has it');
select isnt(
  (select current_step_started_at from wall_board() where id = 'fb000000-0000-0000-0000-0000000000a1'),
  null, 'and since when');
select is(
  (select string_agg(s ->> 'status', ',' order by (s ->> 'no')::int)
     from wall_board() b, jsonb_array_elements(b.steps) s
    where b.id = 'fb000000-0000-0000-0000-0000000000a2'),
  'completed,completed,completed,skipped,in_progress,pending,pending,pending,pending',
  'the nine steps ride along, in order');
select is(
  (select current_step_no from wall_board() where id = 'fb000000-0000-0000-0000-0000000000a3'),
  null, 'a finished wall has no current step');
select isnt(
  (select completed_at from wall_board() where id = 'fb000000-0000-0000-0000-0000000000a3'),
  null, 'and says when it was finished');
select is(
  (select count(*) from wall_board() where id = (select id from _w where k = 'arch')),
  0::bigint, 'an archived wall is off the board');
select is(
  (select count(*) from wall_board(true) where id = (select id from _w where k = 'arch')),
  1::bigint, 'unless asked for');

-- ── wall_detail ──────────────────────────────────────────────────────────────

select is(
  wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'wall' ->> 'account_name',
  'Ganahl Anaheim', 'the detail names the yard');
select is(
  jsonb_array_length(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'steps'),
  9, 'and carries the nine steps');
select is(
  wall_detail('fb000000-0000-0000-0000-0000000000a2') -> 'steps' -> 3 ->> 'skip_reason',
  'No marketing material for this wall', 'with the reason a step was skipped');
select is(
  wall_detail('fb000000-0000-0000-0000-0000000000a4'), null,
  'another org''s wall is simply not there');

-- ── wall_people ──────────────────────────────────────────────────────────────

select is(
  (select is_member::text || '/' || is_admin::text || '/' || role from wall_people()
    where membership_id = 'c0000000-0000-0000-0000-000000000020'),
  'true/true/wall', 'the people list knows Gabriela runs the module');
select ok(
  (select team_ids @> array[(select id from wall_teams where key = 'sales')] from wall_people()
    where membership_id = 'c0000000-0000-0000-0000-000000000004'),
  'and that Deon, a rep, is on its Sales team');
select is(
  (select is_member from wall_people() where membership_id = 'c0000000-0000-0000-0000-000000000003'),
  false, 'a rep outside the module is listed (he can be a wall''s rep) but is not a member');
select is(
  (select count(*) from wall_people() where membership_id = 'c0000000-0000-0000-0000-000000000007'),
  0::bigint, 'nobody from another org');
-- Review (2026-12-03): somebody who left is still the person on old history
-- lines, so he stays in the list, marked; and a person with no name on file is
-- named after the mailbox, here, so no e-mail has to travel.
select is(
  (select active from wall_people() where membership_id = 'c0000000-0000-0000-0000-000000000023'),
  false, 'a suspended member is still listed, marked as not active');
select is(
  (select full_name from wall_people() where membership_id = 'c0000000-0000-0000-0000-000000000023'),
  'David', 'a person with no name on file is named after the mailbox');
select is(
  (select active from wall_people() where membership_id = 'c0000000-0000-0000-0000-000000000020'),
  true, 'an active member is marked active');

-- ── wall_account_search ──────────────────────────────────────────────────────

select throws_ok(
  $$ select * from wall_account_search('ganahl') $$,
  '42501', null, 'Design does not start walls, so it does not search accounts');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select cmp_ok(
  (select count(*) from wall_account_search('buffalo')), '>', 0::bigint,
  'an admin finds any account of the org');
select is(
  (select count(*) from wall_account_search('acme')), 0::bigint, 'and none of another org');

reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select cmp_ok(
  (select count(*) from wall_account_search('ganahl')), '>', 0::bigint,
  'a rep on the Sales team finds his own accounts');
select cmp_ok(
  (select count(*) from wall_account_search('buffalo')), '>', 0::bigint,
  'and somebody else''s: step 1''s team starts a wall on any account of the org (8 Dec)');
select is(
  (select count(*) from wall_account_search('acme')), 0::bigint, 'still none of another org');

reset role;
select tests.clear_auth();
select is(
  pg_get_function_result('public.wall_account_search(text)'::regprocedure),
  'TABLE(id uuid, name text, city text, state text, parent_name text, region text, owner_id uuid, address text)',
  'the search hands out a name and a place (its street too, since 8 Dec) — no lead source, no strategy, no money');

select is(
  pg_get_function_result('public.wall_people()'::regprocedure),
  'TABLE(membership_id uuid, full_name text, role text, active boolean, is_member boolean, is_admin boolean, team_ids uuid[])',
  'the people list carries names, not e-mail addresses');

select * from finish();
rollback;
