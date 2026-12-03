-- Display Walls · tests 37 (20261202100000_wall_role.sql, 20261202110000_display_walls.sql).
--
-- 1. The module's tables, helpers, teams and steps exist.
-- 2. A module member READS the org's walls and writes nothing but a comment,
--    which is always signed by them.
-- 3. A Maximo Channel member with no module row reads none of it.
--
-- The walls probed here are made inside this transaction, so the counts hold
-- on a clean seed and on a local database that already has walls.

begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

select has_table('public', 'wall_teams', 'wall_teams exists');
select has_table('public', 'wall_members', 'wall_members exists');
select has_table('public', 'wall_member_teams', 'wall_member_teams exists');
select has_table('public', 'wall_step_definitions', 'wall_step_definitions exists');
select has_table('public', 'walls', 'walls exists');
select has_table('public', 'wall_steps', 'wall_steps exists');
select has_table('public', 'wall_events', 'wall_events exists');
select has_table('public', 'wall_comments', 'wall_comments exists');

select has_function('private', 'wall_member_id', 'wall_member_id exists');
select has_function('private', 'is_wall_member', 'is_wall_member exists');
select has_function('private', 'is_wall_admin', 'is_wall_admin exists');
select has_function('private', 'on_wall_team', 'on_wall_team exists');
select has_function('private', 'next_wall_code', 'next_wall_code exists');

select ok('wall' = any (enum_range(null::membership_role)::text[]), 'the wall role exists');
select enum_has_labels('public', 'wall_step_status',
  array['pending', 'in_progress', 'completed', 'skipped'], 'the four step statuses');

select is(
  (select count(*) from wall_teams where org_id = '11111111-1111-1111-1111-111111111111'),
  9::bigint, 'nine teams: the eight of 2 Dec, and Warehouse');
select is(
  (select array_agg(key order by step_no) from wall_step_definitions
    where org_id = '11111111-1111-1111-1111-111111111111'),
  array['general', 'measurements', 'renderings', 'marketing', 'takeoff', 'signage',
        'production', 'shipping', 'installation'],
  'nine steps: the eight decided on 2 Dec, and Production between signage and shipping (Gabi, 3 Dec)');
select is(
  (select array_agg(step_no order by step_no) from wall_step_definitions
    where org_id = '11111111-1111-1111-1111-111111111111'),
  array[1, 2, 3, 4, 5, 6, 7, 8, 9], 'numbered one to nine, with no gap');
select is(
  (select t.key from wall_step_definitions d join wall_teams t on t.id = d.team_id
    where d.org_id = '11111111-1111-1111-1111-111111111111' and d.key = 'shipping'),
  'logistics', 'shipping belongs to logistics');
select is(
  (select t.key || '/' || d.name from wall_step_definitions d join wall_teams t on t.id = d.team_id
    where d.org_id = '11111111-1111-1111-1111-111111111111' and d.step_no = 7),
  'warehouse/Production', 'step 7 is Production, and it is the Warehouse''s (Andre, 3 Dec), not Marketing''s');
select is(
  (select array_agg(key order by sort) from wall_teams
    where org_id = '11111111-1111-1111-1111-111111111111'),
  array['sales', 'architecture', 'design', 'marketing', 'technical_ops', 'marketing_production',
        'warehouse', 'logistics', 'installation'],
  'the teams read in the order of the work');
select is(
  (select count(*) from wall_step_definitions
    where org_id = '11111111-1111-1111-1111-111111111111' and sla_days = 14),
  9::bigint, 'every step starts with the prototype''s 14 days');

-- Fixture: two walls in gmx-us, one in acme-test.
insert into walls (id, org_id, account_id) values
  ('fb000000-0000-0000-0000-0000000000e1', '11111111-1111-1111-1111-111111111111',
   'd0000000-0000-0000-0000-000000000001'),
  ('fb000000-0000-0000-0000-0000000000e2', '11111111-1111-1111-1111-111111111111',
   'd0000000-0000-0000-0000-000000000003'),
  ('fb000000-0000-0000-0000-0000000000e3', '22222222-2222-2222-2222-222222222222',
   'd2000000-0000-0000-0000-000000000001');
insert into wall_steps (org_id, wall_id, step_no, status, started_at) values
  ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000e1', 1,
   'in_progress', now());

select matches(
  (select code from walls where id = 'fb000000-0000-0000-0000-0000000000e1'),
  '^DW-\d{3,}$', 'a wall gets a generated code');
select isnt(
  (select code from walls where id = 'fb000000-0000-0000-0000-0000000000e1'),
  (select code from walls where id = 'fb000000-0000-0000-0000-0000000000e2'),
  'two walls never share a code');
-- Review (2026-12-03): lpad() TRUNCATES, so wall 1000 would have been DW-100.
select is(private.wall_code(7), 'DW-007', 'a code is padded to three figures');
select is(private.wall_code(1000), 'DW-1000', 'and grows past them instead of being cut');
select ok(has_function_privilege('service_role', 'private.next_wall_code()', 'execute'),
  'the import (service role) can mint a code');
select throws_ok(
  $$ insert into wall_steps (org_id, wall_id, step_no, status) values
       ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000e1', 2, 'skipped') $$,
  '23514', null, 'a skipped step needs a reason');

-- Kelcy: a wall-only member on the design team.
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select ok((select private.is_wall_member()), 'Kelcy is a module member');
select ok(not (select private.is_wall_admin()), 'Kelcy is not a module admin');
select ok(
  (select private.on_wall_team((select id from wall_teams where key = 'design'))),
  'Kelcy is on design');
select ok(
  not (select private.on_wall_team((select id from wall_teams where key = 'sales'))),
  'Kelcy is not on sales');
select is(
  (select count(*) from walls where id in (
     'fb000000-0000-0000-0000-0000000000e1', 'fb000000-0000-0000-0000-0000000000e2',
     'fb000000-0000-0000-0000-0000000000e3')),
  2::bigint, 'a member reads the org''s walls and not the other org''s');
select throws_ok(
  $$ insert into walls (org_id, account_id) values
       ('11111111-1111-1111-1111-111111111111', 'd0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'a client cannot insert a wall');
update wall_steps set status = 'completed'
 where wall_id = 'fb000000-0000-0000-0000-0000000000e1';
select is(
  (select status::text from wall_steps
    where wall_id = 'fb000000-0000-0000-0000-0000000000e1' and step_no = 1),
  'in_progress', 'a client cannot update a step');
select throws_ok(
  $$ insert into wall_events (org_id, wall_id, kind) values
       ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000e1', 'forged') $$,
  '42501', null, 'a client cannot write an event');

-- A comment is the one thing a member writes directly, and it is signed.
insert into wall_comments (id, org_id, wall_id, author_id, body, created_at) values
  ('fc000000-0000-0000-0000-0000000000e1', '11111111-1111-1111-1111-111111111111',
   'fb000000-0000-0000-0000-0000000000e1', 'c0000000-0000-0000-0000-000000000001',
   'Waiting on the counter measurements', '2020-01-01 00:00+00');
select is(
  (select author_id from wall_comments where id = 'fc000000-0000-0000-0000-0000000000e1'),
  'c0000000-0000-0000-0000-000000000022'::uuid, 'the author is the signed-in member, whatever was sent');
select cmp_ok(
  (select created_at from wall_comments where id = 'fc000000-0000-0000-0000-0000000000e1'),
  '>', now() - interval '1 minute', 'a comment cannot be back-dated');
select throws_ok(
  $$ insert into wall_comments (org_id, wall_id, author_id, body) values
       ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000e1',
        'c0000000-0000-0000-0000-000000000022', '   ') $$,
  '23514', null, 'a blank comment is refused');
select throws_ok(
  $$ insert into wall_comments (org_id, wall_id, author_id, body) values
       ('22222222-2222-2222-2222-222222222222', 'fb000000-0000-0000-0000-0000000000e3',
        'c0000000-0000-0000-0000-000000000022', 'Other org') $$,
  '42501', null, 'a comment on another org''s wall is refused');
update wall_comments set body = 'Edited' where id = 'fc000000-0000-0000-0000-0000000000e1';
delete from wall_comments where id = 'fc000000-0000-0000-0000-0000000000e1';
select is(
  (select body from wall_comments where id = 'fc000000-0000-0000-0000-0000000000e1'),
  'Waiting on the counter measurements', 'a comment is neither edited nor deleted');

-- Gabriela: a module admin.
reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select ok((select private.is_wall_admin()), 'Gabriela is a module admin');

-- TJ: a rep with no module row.
reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select ok(not (select private.is_wall_member()), 'TJ is not a module member');
select is((select count(*) from walls), 0::bigint, 'a non-member reads no wall');
select is((select count(*) from wall_teams), 0::bigint, 'a non-member reads no team');
select is((select count(*) from wall_comments), 0::bigint, 'a non-member reads no comment');
select throws_ok(
  $$ insert into wall_comments (org_id, wall_id, author_id, body) values
       ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000e1',
        'c0000000-0000-0000-0000-000000000003', 'Let me in') $$,
  '42501', null, 'a non-member cannot comment');

reset role;
select tests.clear_auth();
select * from finish();
rollback;
