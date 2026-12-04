-- Display Walls · tests 46 (20261204100000_wall_admins_read.sql).
--
-- An ADMIN of Maximo Channel is in Display Walls without anyone adding them:
-- the menu shows it, and they read every project of their organisation. They
-- stand where a member with no team stands — they read, they may leave a
-- comment — and do none of the work: no step is theirs, they start no project.
-- Running the module stays with its own admins (wall_members.is_admin).
--
-- It is a rule, not a list: whoever becomes an admin next year has it too, and
-- nobody else gains anything (a manager, a rep, the other organisation).

begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- Bianca is an admin. The seed also lists her in the module; take that away,
-- so what is left is the rule alone.
delete from wall_members where membership_id = (
  select m.id from memberships m join users u on u.id = m.user_id
   where u.email = 'bianca@gmxgroup.com');

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select is(
  (wall_me() ->> 'member') || '/' || (wall_me() ->> 'admin') || '/' || (wall_me() ->> 'wall_only'),
  'true/false/false',
  'an admin of the app is in the module, does not run it, and keeps the rest of the app');
select is(wall_me() -> 'team_ids', '[]'::jsonb, 'on no team');
select is(
  (select count(*) from wall_board() where id in (
     'fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a2',
     'fb000000-0000-0000-0000-0000000000a3', 'fb000000-0000-0000-0000-0000000000a4')),
  3::bigint, 'she gets the board: her organisation''s projects, not the other one''s');
select isnt(
  wall_detail('fb000000-0000-0000-0000-0000000000a1'), null, 'a project opens for her');
select cmp_ok((select count(*) from wall_people()), '>', 0::bigint, 'with the names of the people on it');
select cmp_ok((select count(*) from walls), '>=', 3::bigint, 'the tables answer her too');
select is(
  (select count(*) from walls where org_id <> '11111111-1111-1111-1111-111111111111'),
  0::bigint, 'never with another organisation''s rows');
select cmp_ok((select count(*) from wall_steps), '>', 0::bigint, 'steps included');

-- She looks; she does not do the work.
select throws_ok(
  $$ select wall_step_action('fb000000-0000-0000-0000-0000000000a1', 3, 'complete', null) $$,
  '42501', null, 'she completes no step');
select throws_ok(
  $$ select wall_update('fb000000-0000-0000-0000-0000000000a1', '{"priority": false}') $$,
  '42501', null, 'changes no project');
select throws_ok(
  $$ select wall_create('d0000000-0000-0000-0000-000000000111') $$,
  '42501', null, 'and starts none');

-- A word from leadership on a project is welcome.
select lives_ok(
  $$ insert into wall_comments (org_id, wall_id, author_id, body)
     values ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000a1',
             (select (wall_me() ->> 'membership_id')::uuid), 'Looks good.') $$,
  'she may leave a comment');
select is(
  (select count(*) from wall_comments
    where body = 'Looks good.' and author_id = (select (wall_me() ->> 'membership_id')::uuid)),
  1::bigint, 'signed by her');

-- Nobody else gains anything.
reset role;
select tests.authenticate_as('joao@gmxgroup.com', 'gmx-us');
select is(wall_me() ->> 'member', 'false', 'a manager who was not added is not in the module');
select throws_ok($$ select * from wall_board() $$, '42501', null, 'and gets no board');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(wall_me() ->> 'member', 'false', 'nor is a rep who was not added');
select is((select count(*) from walls), 0::bigint, 'the tables stay closed to him');

-- The other organisation's admin has the same rule, over his own organisation.
reset role;
select tests.authenticate_as('alex@acme.test', 'acme-test');
select is(wall_me() ->> 'member', 'true', 'the other organisation''s admin is in ITS module');
select is(
  (select array_agg(id order by id) from wall_board() where id in (
     'fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a4')),
  array['fb000000-0000-0000-0000-0000000000a4'::uuid],
  'and reads its projects only');

reset role;
select tests.clear_auth();
select * from finish();
rollback;
