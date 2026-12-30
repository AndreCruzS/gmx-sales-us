-- Cancelling an event of the agenda · tests 95 (20270106100000_cancel_event.sql).

begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id from memberships m join users u on u.id = m.user_id where u.email like '%@gmxgroup.com';
grant select on _who to authenticated;
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9500000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T95 of Deon', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP');
insert into next_actions (id, org_id, action, owner_id, due_date, account_id, kind, objective, due_time, time_zone) values
  ('e9500000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Visit', (select id from _who where who = 'deon'), current_date + 3, 'd9500000-0000-0000-0000-000000000001', 'VISIT', 'COLLECT_QUOTE', null, null),
  ('e9500000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Call', (select id from _who where who = 'deon'), current_date + 3, 'd9500000-0000-0000-0000-000000000001', 'CALL', null, '10:00', 'America/Los_Angeles'),
  ('e9500000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'To-do', (select id from _who where who = 'deon'), current_date + 3, 'd9500000-0000-0000-0000-000000000001', 'OTHER', null, null, null),
  ('e9500000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'Reported', (select id from _who where who = 'deon'), current_date, 'd9500000-0000-0000-0000-000000000001', 'VISIT', 'COLLECT_QUOTE', null, null),
  ('e9500000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', 'Spoken of', (select id from _who where who = 'deon'), current_date, 'd9500000-0000-0000-0000-000000000001', 'VISIT', 'COLLECT_QUOTE', null, null);
insert into activities (org_id, activity_type, primary_account_id, owner_id, planned_action_id) values
  ('11111111-1111-1111-1111-111111111111', 'DEALER_VISIT', 'd9500000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), 'e9500000-0000-0000-0000-000000000004');
insert into voice_captures (id, org_id, owner_id, transcript, status, planned_action_id) values
  ('f9500000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', (select id from _who where who = 'deon'), 'x', 'DRAFTED', 'e9500000-0000-0000-0000-000000000005');

select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select throws_ok($$ select cancel_event('e9500000-0000-0000-0000-000000000001') $$, '42501', 'It is no longer on the agenda', 'not a colleague''s');
reset role;

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select lives_ok($$ select cancel_event('e9500000-0000-0000-0000-000000000001') $$, 'a rep cancels his visit');
select is((select count(*) from next_actions where id = 'e9500000-0000-0000-0000-000000000001'), 0::bigint, 'and it is gone');
select throws_ok($$ select cancel_event('e9500000-0000-0000-0000-000000000001') $$, '42501', 'It is no longer on the agenda', 'once');
select throws_ok($$ select cancel_event('e9500000-0000-0000-0000-000000000003') $$, '23514', 'Only a visit, a call or a meeting is cancelled', 'not a to-do');
select throws_ok($$ select cancel_event('e9500000-0000-0000-0000-000000000004') $$, '23514', 'It already happened, so it stays in the history', 'not one with its report');
select lives_ok($$ select cancel_event('e9500000-0000-0000-0000-000000000005') $$, 'one spoken of and not saved yet');
select is((select count(*) from voice_captures where id = 'f9500000-0000-0000-0000-000000000001' and planned_action_id is null), 1::bigint, 'what was said stays');
with d as (delete from next_actions where id = 'e9500000-0000-0000-0000-000000000003' returning 1) select is((select count(*) from d), 0::bigint, 'and nothing else is deleted by a rep');
reset role;

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
select lives_ok($$ select cancel_event('e9500000-0000-0000-0000-000000000002') $$, 'an admin cancels a rep''s call');
reset role;

insert into opportunities (id, org_id, name, primary_account_id, territory_id, owner_id, stage) values
  ('a9500000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T95', 'd9500000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'QUOTE');
insert into next_actions (id, org_id, action, owner_id, due_date, account_id, kind, objective, opportunity_id) values
  ('e9500000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', 'Quote visit', (select id from _who where who = 'deon'), current_date + 1, 'd9500000-0000-0000-0000-000000000001', 'VISIT', 'COLLECT_QUOTE', 'a9500000-0000-0000-0000-000000000001');
select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select throws_ok($$ select cancel_event('e9500000-0000-0000-0000-000000000006') $$, '23514', 'It is the only next step of an open quote. Book another one first', 'an open quote keeps a next step');
insert into next_actions (org_id, action, owner_id, due_date, account_id, opportunity_id) values
  ('11111111-1111-1111-1111-111111111111', 'Call about it', (select id from _who where who = 'deon'), current_date + 9, 'd9500000-0000-0000-0000-000000000001', 'a9500000-0000-0000-0000-000000000001');
select lives_ok($$ select cancel_event('e9500000-0000-0000-0000-000000000006') $$, 'with another one, it can go');
reset role;
select is(has_function_privilege('anon', 'public.cancel_event(uuid)', 'execute'), false, 'nobody signed out cancels');

select * from finish();
rollback;
