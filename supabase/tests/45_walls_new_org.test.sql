-- Display Walls · tests 45 (20261203160000_wall_org_setup.sql).
--
-- The module's teams and steps used to be created once, for the organisations
-- that existed when the first migration ran. A database built from nothing has
-- none at that moment (the seed brings them later), and neither does an
-- organisation created next year. Now every organisation gets them when it is
-- created, and asking twice changes nothing.

begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into organizations (id, name, slug)
values ('33333333-3333-3333-3333-333333333333', 'Fresh Org', 'fresh-org-test');

select is(
  (select array_agg(key order by sort) from wall_teams
    where org_id = '33333333-3333-3333-3333-333333333333'),
  array['sales', 'architecture', 'design', 'marketing', 'technical_ops', 'marketing_production',
        'warehouse', 'logistics', 'installation'],
  'a new organisation gets the nine teams, in the order of the work');
select is(
  (select array_agg(d.step_no || ':' || d.key || '/' || t.key order by d.step_no)
     from wall_step_definitions d join wall_teams t on t.id = d.team_id
    where d.org_id = '33333333-3333-3333-3333-333333333333'),
  array['1:general/sales', '2:measurements/architecture', '3:renderings/design',
        '4:marketing/marketing', '5:takeoff/technical_ops', '6:signage/marketing_production',
        '7:production/warehouse', '8:shipping/logistics', '9:installation/installation'],
  'and the nine steps, each with its team');
select is(
  (select array_agg(name order by step_no) from wall_step_definitions
    where org_id = '33333333-3333-3333-3333-333333333333'),
  (select array_agg(name order by step_no) from wall_step_definitions
    where org_id = '11111111-1111-1111-1111-111111111111'),
  'named exactly as an organisation that was there from the start');
select is(
  (select array_agg(name order by sort) from wall_teams
    where org_id = '33333333-3333-3333-3333-333333333333'),
  (select array_agg(name order by sort) from wall_teams
    where org_id = '11111111-1111-1111-1111-111111111111'),
  'teams too');

select lives_ok(
  $$ select private.wall_setup_org('33333333-3333-3333-3333-333333333333') $$,
  'setting an organisation up twice is taken');
select is(
  (select array[(select count(*) from wall_teams where org_id = '33333333-3333-3333-3333-333333333333'),
                (select count(*) from wall_step_definitions where org_id = '33333333-3333-3333-3333-333333333333')]),
  array[9::bigint, 9::bigint], 'and adds nothing');
select is(
  (select array[(select count(*) from wall_teams where org_id = '11111111-1111-1111-1111-111111111111'),
                (select count(*) from wall_step_definitions where org_id = '11111111-1111-1111-1111-111111111111')]),
  array[9::bigint, 9::bigint], 'an organisation that already had them keeps exactly nine of each');
select ok(
  not has_function_privilege('authenticated', 'private.wall_setup_org(uuid)', 'execute'),
  'no client sets an organisation up');

select * from finish();
rollback;
