-- What was recorded at a dealer, whoever recorded it · tests 92
-- (20270103100000_account_history.sql).

begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id
    from memberships m join users u on u.id = m.user_id
   where u.email like '%@gmxgroup.com';
grant select on _who to authenticated;

insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9200000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T92 of Deon', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP'),
  ('d9200000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'T92 of TJ', 'DEALER', 'Albany', 'NY',
   'b0000000-0000-0000-0000-000000000001', (select id from _who where who = 'tj'), 'EXISTING_RELATIONSHIP');
insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at, what_happened) values
  ('a9200000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'DEALER_VISIT', 'd9200000-0000-0000-0000-000000000001',
   (select id from _who where who = 'bianca'), now() - interval '2 days', 'by Bianca'),
  ('a9200000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'PHONE_CALL', 'd9200000-0000-0000-0000-000000000001',
   (select id from _who where who = 'deon'), now() - interval '40 days', 'by Deon'),
  ('a9200000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'DEALER_VISIT', 'd9200000-0000-0000-0000-000000000002',
   (select id from _who where who = 'tj'), now() - interval '3 days', 'by TJ'),
  ('a9200000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'DEALER_VISIT', 'd9200000-0000-0000-0000-000000000002',
   (select id from _who where who = 'deon'), now() - interval '1 day', 'Deon passed by');

create function pg_temp.said() returns text language sql as $$
  select coalesce(string_agg(h.what_happened, ', ' order by h.occurred_at desc), '')
    from public.account_history() h where h.account_id::text like 'd9200000%' $$;

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is(pg_temp.said(), 'Deon passed by, by Bianca, by Deon', 'a rep reads what anybody recorded at his dealer, and his own work elsewhere');
select is((select by_name from account_history(null, 'd9200000-0000-0000-0000-000000000001') where not mine), 
  (select full_name from users where email = 'bianca@gmxgroup.com'), 'with who recorded it');
select is((select count(*) from account_history(now() - interval '7 days', 'd9200000-0000-0000-0000-000000000001')), 1::bigint, 'since a day, at one account');
select is((select count(*) from account_history(null, 'd9200000-0000-0000-0000-000000000002')), 1::bigint,
  'having visited a colleague''s dealer does not open what its rep wrote there');
select is((select count(*) from activities where id = 'a9200000-0000-0000-0000-000000000001'), 0::bigint,
  'the table itself still gives a rep only their own work');
with u as (update activities set what_happened = 'x' where id = 'a9200000-0000-0000-0000-000000000001' returning 1)
  select is((select count(*) from u), 0::bigint, 'and somebody else''s record is not the rep''s to change');
reset role;

select tests.set_claims('eric@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is(pg_temp.said(), 'Deon passed by, by TJ', 'support reads the dealers of the rep they support');
reset role;

select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is(pg_temp.said(), '', 'another rep reads none of it');
reset role;

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is(pg_temp.said(), 'Deon passed by, by Bianca, by TJ, by Deon', 'an admin reads everything');
reset role;

-- The cards of a dealer make it the rep's as well.
insert into account_openings (org_id, account_id, owner_id, started_at)
values ('11111111-1111-1111-1111-111111111111', 'd9200000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), now());
select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from account_history(null, 'd9200000-0000-0000-0000-000000000002')), 2::bigint, 'whoever has the cards reads the dealer''s history');
reset role;

select is((select count(*) from memberships m join organizations o on o.id = m.org_id where o.slug <> 'gmx-us' and m.status = 'active') > 0, true, 'there is another organisation to try');
select tests.set_claims((select u.email from memberships m join users u on u.id = m.user_id join organizations o on o.id = m.org_id
                          where o.slug <> 'gmx-us' and m.status = 'active' order by u.email limit 1),
                        (select o.slug from memberships m join organizations o on o.id = m.org_id join users u on u.id = m.user_id
                          where o.slug <> 'gmx-us' and m.status = 'active' order by u.email limit 1));
set local role authenticated;
select is(pg_temp.said(), '', 'another organisation reads nothing');
reset role;

select is(has_function_privilege('anon', 'public.account_history(timestamptz, uuid)', 'execute'), false, 'nobody signed out calls it');
select is(has_function_privilege('authenticated', 'private.own_account_ids()', 'execute'), false, 'the helper is not called by itself');

select * from finish();
rollback;
