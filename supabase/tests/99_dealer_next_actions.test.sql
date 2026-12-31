-- What is owed to a dealer, whoever has it · tests 99 (20270111100000_dealer_next_actions.sql).

begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id, u.full_name from memberships m join users u on u.id = m.user_id where u.email like '%@gmxgroup.com';
grant select on _who to authenticated;
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9900000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T99 of Deon', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP');
insert into next_actions (id, org_id, action, owner_id, due_date, account_id, completed_at) values
  ('e9900000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Of the office', (select id from _who where who = 'bianca'), current_date - 5, 'd9900000-0000-0000-0000-000000000001', null),
  ('e9900000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Of the rep', (select id from _who where who = 'deon'), current_date + 5, 'd9900000-0000-0000-0000-000000000001', null),
  ('e9900000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'Done long ago', (select id from _who where who = 'bianca'), current_date - 400, 'd9900000-0000-0000-0000-000000000001', now() - interval '390 days');

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from next_actions where account_id = 'd9900000-0000-0000-0000-000000000001'), 1::bigint, 'his own work is still only his own');
select is((select count(*) from dealer_next_actions('d9900000-0000-0000-0000-000000000001', now() - interval '1 year')), 2::bigint, 'and at his dealer he reads what the office has too');
select is((select owner_name from dealer_next_actions('d9900000-0000-0000-0000-000000000001') where id = 'e9900000-0000-0000-0000-000000000001'),
          (select full_name from _who where who = 'bianca'), 'with whom it is');
select is((select may_write or mine from dealer_next_actions('d9900000-0000-0000-0000-000000000001') where id = 'e9900000-0000-0000-0000-000000000001'), false, 'and that it is not his to check off');
select is((select may_write and mine from dealer_next_actions('d9900000-0000-0000-0000-000000000001') where id = 'e9900000-0000-0000-0000-000000000002'), true, 'his is');
with u as (update next_actions set completed_at = now() where id = 'e9900000-0000-0000-0000-000000000001' returning 1) select is((select count(*) from u), 0::bigint, 'nor does the table let him');
reset role;

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from dealer_next_actions('d9900000-0000-0000-0000-000000000001') where may_write), 3::bigint, 'an admin reads and may write all of it');
select is((select count(*) from dealer_next_actions('d9900000-0000-0000-0000-000000000001') where mine), 2::bigint, 'and knows which are hers');
reset role;

select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from dealer_next_actions('d9900000-0000-0000-0000-000000000001')), 0::bigint, 'a colleague reads none');
reset role;
select is(has_function_privilege('anon', 'public.dealer_next_actions(uuid, timestamptz)', 'EXECUTE'), false, 'nor somebody who is not signed in');

select * from finish();
rollback;
