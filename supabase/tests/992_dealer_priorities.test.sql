-- What each dealer is waiting for · tests 992 (20270113100000_dealer_priorities.sql).

begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id, u.full_name from memberships m join users u on u.id = m.user_id where u.email like '%@gmxgroup.com';
grant select on _who to authenticated;
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9b00000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T992 of Deon', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP');
insert into next_actions (org_id, action, owner_id, due_date, account_id, created_via, priority) values
  ('11111111-1111-1111-1111-111111111111', 'Office, late', (select id from _who where who = 'bianca'), date '2027-01-01', 'd9b00000-0000-0000-0000-000000000001', null, null),
  ('11111111-1111-1111-1111-111111111111', 'Rep, late', (select id from _who where who = 'deon'), date '2027-01-05', 'd9b00000-0000-0000-0000-000000000001', null, null),
  ('11111111-1111-1111-1111-111111111111', 'Today', (select id from _who where who = 'deon'), date '2027-01-10', 'd9b00000-0000-0000-0000-000000000001', null, null),
  ('11111111-1111-1111-1111-111111111111', 'Dropped', (select id from _who where who = 'deon'), date '2026-12-01', 'd9b00000-0000-0000-0000-000000000001', null, 'ELIMINATE'),
  ('11111111-1111-1111-1111-111111111111', 'A Connect step', (select id from _who where who = 'deon'), date '2026-12-01', 'd9b00000-0000-0000-0000-000000000001', 'opening', null);
create temp view _p as select * from public.dealer_priorities(date '2027-01-10') where account_id = 'd9b00000-0000-0000-0000-000000000001';
alter view _p set (security_invoker = true);
grant select on _p to authenticated;

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select late from _p), 2, 'the late ones, his and the office''s; not today''s, the dropped nor the program''s');
select is((select since from _p), date '2027-01-01', 'since the oldest');
select is((select holders from _p), array[(select full_name from _who where who = 'bianca')], 'and with whom, but himself');
select is((select samples_since from _p), null, 'no samples are out');
insert into dealer_step_marks (org_id, account_id, step_key) values
  ('11111111-1111-1111-1111-111111111111', 'd9b00000-0000-0000-0000-000000000001', 'sample_delivered'),
  ('11111111-1111-1111-1111-111111111111', 'd9b00000-0000-0000-0000-000000000001', 'display_agreed');
select isnt((select samples_since from _p), null, 'samples that arrived wait for an answer');
select isnt((select display_since from _p), null, 'and a display agreed on is not up');
reset role;
insert into activities (org_id, activity_type, primary_account_id, owner_id, occurred_at) values
  ('11111111-1111-1111-1111-111111111111', 'SAMPLE_FOLLOWUP', 'd9b00000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), now() + interval '1 minute');

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select samples_since from _p), null, 'until somebody asks');
reset role;

select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from _p), 0::bigint, 'a colleague reads nothing of it');
reset role;
select is(has_function_privilege('anon', 'public.dealer_priorities(date)', 'EXECUTE'), false, 'nor somebody who is not signed in');

select * from finish();
rollback;
