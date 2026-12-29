-- Account opening cards · tests 56: the tables, the template and who may read.
--
-- People: TJ and Deon (reps), Bianca (admin), João (manager) of gmx-us; Riley
-- (rep of the other organisation). Fixtures are made here, inside the
-- transaction; the template for gmx-us is the one the migration seeded.

begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

create temp table _k (k text primary key, v text);
grant select, insert on _k to authenticated;

insert into _k
select 'tj', m.id::text from memberships m join users u on u.id = m.user_id
 where u.email = 'tj@gmxgroup.com' and m.org_id = '11111111-1111-1111-1111-111111111111';
insert into _k
select 'acc' || n, id::text
  from (select id, row_number() over (order by id) n from accounts
         where org_id = '11111111-1111-1111-1111-111111111111') a
 where n <= 2;

-- ── The four tables ──────────────────────────────────────────────────────────

select is(
  (select count(*)::int from pg_tables
    where schemaname = 'public' and rowsecurity
      and tablename in ('opening_step_definitions', 'account_openings',
                        'account_opening_items', 'account_opening_events')),
  4, 'the four tables exist and have RLS on');

select is(
  (select count(*)::int from pg_policies
    where schemaname = 'public'
      and tablename in ('opening_step_definitions', 'account_openings',
                        'account_opening_items', 'account_opening_events')
      and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')),
  0, 'none of them has a client INSERT, UPDATE or DELETE policy');

select has_column('public', 'next_actions', 'opening_item_id', 'a task can point at an item');

-- ── The template ─────────────────────────────────────────────────────────────

select is(
  (select count(*)::int from opening_step_definitions
    where org_id = '11111111-1111-1111-1111-111111111111' and active),
  8, 'gmx-us has exactly 8 active definitions');

select is(
  (select array_agg(key order by position) from opening_step_definitions
    where org_id = '11111111-1111-1111-1111-111111111111'),
  array['decision_maker', 'legend', 'mail_decision_maker', 'mail_legend',
        'mail_distributor', 'mail_distributor_next', 'portal_registered',
        'marketing_presented'],
  'the keys, in position order');

select is(
  (select array_agg(key order by position) from opening_step_definitions
    where org_id = '11111111-1111-1111-1111-111111111111' and due_business_days = 1),
  array['decision_maker', 'legend', 'mail_decision_maker', 'mail_legend'],
  'the four Dealer checks are due the next business day');

select is(
  (select count(*)::int from opening_step_definitions
    where org_id = '11111111-1111-1111-1111-111111111111' and due_hours is null and due_business_days is null),
  4, 'the other four carry no deadline');

select is(
  (select array_agg(card || ':' || rule order by position) from opening_step_definitions
    where org_id = '11111111-1111-1111-1111-111111111111'),
  array['DEALER:CONTACT_DECISION_MAKER', 'DEALER:CONTACT_LEGEND', 'DEALER:EMAIL', 'DEALER:EMAIL',
        'DISTRIBUTOR:EMAIL', 'DISTRIBUTOR:EMAIL', 'MARKETING:PERSON', 'MARKETING:PERSON'],
  'cards and rules as the checklist says');

select is(
  (select label from opening_step_definitions
    where org_id = '11111111-1111-1111-1111-111111111111' and key = 'mail_decision_maker'),
  'Email the decision maker: the 4 steps of the program', 'the labels are the checklist''s');

-- A new organisation gets the checklist the moment it is made.
insert into organizations (id, name, slug)
values ('e5600000-0000-0000-0000-0000000000ff', 'T56 New Client', 't56-new-client');
select is(
  (select row(count(*) filter (where active), array_agg(key order by position))::text
     from opening_step_definitions
    where org_id = 'e5600000-0000-0000-0000-0000000000ff'),
  row(8::bigint, array['decision_maker', 'legend', 'mail_decision_maker', 'mail_legend',
                       'mail_distributor', 'mail_distributor_next', 'portal_registered',
                       'marketing_presented'])::text,
  'a new organisation gets exactly the 8 active definitions, keys in order');

select throws_ok(
  $$ insert into opening_step_definitions (org_id, key, card, position, label, rule)
     values ('11111111-1111-1111-1111-111111111111', 'blank', 'DEALER', 9, '  ', 'PERSON') $$,
  '23514', null, 'a blank label is refused');

-- ── Rules on the rows ────────────────────────────────────────────────────────

insert into account_openings (id, org_id, account_id, started_at, owner_id)
values ('c0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        (select v::uuid from _k where k = 'acc1'), now(), (select v::uuid from _k where k = 'tj'));
insert into account_openings (id, org_id, account_id, started_at, owner_id)
values ('c0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
        (select v::uuid from _k where k = 'acc2'), now(), null);

select throws_ok(
  $$ insert into account_openings (org_id, account_id, started_at)
     values ('11111111-1111-1111-1111-111111111111',
             (select v::uuid from _k where k = 'acc1'), now()) $$,
  '23505', null, 'a second opening for the same account is refused');

select throws_ok(
  $$ insert into account_opening_items (org_id, opening_id, step_key, done_at)
     values ('11111111-1111-1111-1111-111111111111',
             'c0000000-0000-0000-0000-000000000001', 'legend', now()) $$,
  '23514', null, 'an item done with no origin is refused');

select throws_ok(
  $$ insert into account_opening_items (org_id, opening_id, step_key, done_at, origin, done_by)
     values ('11111111-1111-1111-1111-111111111111',
             'c0000000-0000-0000-0000-000000000001', 'legend', now(), 'AUTO',
             (select v::uuid from _k where k = 'tj')) $$,
  '23514', null, 'an AUTO item with somebody who did it is refused');

select lives_ok(
  $$ insert into account_opening_items (org_id, opening_id, step_key, done_at, origin, done_by)
     values ('11111111-1111-1111-1111-111111111111',
             'c0000000-0000-0000-0000-000000000001', 'legend', now(), 'PERSON',
             (select v::uuid from _k where k = 'tj')) $$,
  'a PERSON item with who did it is fine');

-- ── Who may write, who may read ──────────────────────────────────────────────

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ insert into account_openings (org_id, account_id, started_at)
     values ('11111111-1111-1111-1111-111111111111',
             (select v::uuid from _k where k = 'acc2'), now()) $$,
  '42501', null, 'a rep cannot insert an opening');
select is((select count(*)::int from account_openings
            where id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002')),
          1, 'TJ reads the opening that is his and not the one nobody owns');

reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select is((select count(*)::int from account_openings
            where id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002')),
          0, 'Deon reads neither');

reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select is((select count(*)::int from account_openings
            where id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002')),
          2, 'Bianca (admin) reads both');

reset role;
select tests.authenticate_as('joao@gmxgroup.com', 'gmx-us');
select is((select count(*)::int from account_openings
            where id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002')),
          2, 'João (manager) reads both');

reset role;
select tests.authenticate_as('riley@acme.test', 'acme-test');
select is((select count(*)::int from account_openings
            where id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002')),
          0, 'Riley, of the other organisation, reads none');

select * from finish();
rollback;
