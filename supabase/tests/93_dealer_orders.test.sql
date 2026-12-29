-- The dealer's own orders and stock checks · tests 93
-- (20270104100000_dealer_orders.sql).

begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id from memberships m join users u on u.id = m.user_id where u.email like '%@gmxgroup.com';
grant select on _who to authenticated;
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9300000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T93 of Deon', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP');

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select lives_ok($$ insert into dealer_orders (id, org_id, account_id, ordered_on, kind, lf, distributor_id) values
  ('e9300000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'd9300000-0000-0000-0000-000000000001', current_date - 3, 'STOCK', 1200,
   'd0000000-0000-0000-0000-000000000005') $$, 'a rep writes down an order of his dealer');
select is((select created_by from dealer_orders where id = 'e9300000-0000-0000-0000-000000000001'), (select id from _who where who = 'deon'), 'in his own name');
select throws_ok($$ insert into dealer_orders (org_id, account_id, ordered_on, kind) values
  ('11111111-1111-1111-1111-111111111111', 'd9300000-0000-0000-0000-000000000001', current_date + 5, 'STOCK') $$, '23514', 'That day has not come yet', 'not for a day to come');
select throws_ok($$ insert into dealer_orders (org_id, account_id, ordered_on, kind) values
  ('11111111-1111-1111-1111-111111111111', 'd9300000-0000-0000-0000-000000000001', current_date, 'OTHER') $$, '23514', null, 'stock or project, nothing else');
select throws_ok($$ insert into dealer_orders (org_id, account_id, ordered_on, kind) values
  ('11111111-1111-1111-1111-111111111111', 'd0000000-0000-0000-0000-000000000005', current_date, 'STOCK') $$, '23514', 'Only a dealer has orders here', 'a distributor''s orders are not here');
select throws_ok($$ insert into dealer_orders (org_id, account_id, ordered_on, kind, distributor_id) values
  ('11111111-1111-1111-1111-111111111111', 'd9300000-0000-0000-0000-000000000001', current_date, 'STOCK', 'd9300000-0000-0000-0000-000000000001') $$, '23514', 'That is not a distributor', 'bought through a distributor');
select throws_ok($$ insert into dealer_orders (org_id, account_id, ordered_on, kind, created_by) values
  ('11111111-1111-1111-1111-111111111111', 'd9300000-0000-0000-0000-000000000001', current_date, 'STOCK', (select id from _who where who = 'bianca')) $$, '42501', null, 'never in somebody else''s name');
select throws_ok($$ insert into dealer_stock_checks (org_id, account_id, checked_on, outcome) values
  ('11111111-1111-1111-1111-111111111111', 'd9300000-0000-0000-0000-000000000001', current_date, 'NOT_MOVING') $$, '23514', null, 'not moving needs a plan');
select lives_ok($$ insert into dealer_stock_checks (org_id, account_id, checked_on, outcome, reorder_on) values
  ('11111111-1111-1111-1111-111111111111', 'd9300000-0000-0000-0000-000000000001', current_date, 'SELLING', current_date + 20) $$, 'selling, with the day of the next order');
select throws_ok($$ insert into dealer_stock_checks (org_id, account_id, checked_on, outcome, reorder_on, note) values
  ('11111111-1111-1111-1111-111111111111', 'd9300000-0000-0000-0000-000000000001', current_date, 'NOT_MOVING', current_date + 20, 'x') $$, '23514', null, 'what does not move has no reorder day');
reset role;

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
select lives_ok($$ insert into dealer_orders (id, org_id, account_id, ordered_on, kind) values
  ('e9300000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'd9300000-0000-0000-0000-000000000001', current_date - 40, 'PROJECT') $$, 'an admin writes one down on a rep''s dealer');
reset role;

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from dealer_orders where account_id = 'd9300000-0000-0000-0000-000000000001'), 2::bigint, 'and the rep reads it');
with u as (update dealer_orders set lf = 1 where id = 'e9300000-0000-0000-0000-000000000002' returning 1) select is((select count(*) from u), 0::bigint, 'but does not change it');
with u as (delete from dealer_orders where id = 'e9300000-0000-0000-0000-000000000001' returning 1) select is((select count(*) from u), 1::bigint, 'his own he can take back');
reset role;

select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from dealer_orders) + (select count(*) from dealer_stock_checks), 0::bigint, 'a colleague reads none');
select throws_ok($$ insert into dealer_orders (org_id, account_id, ordered_on, kind) values
  ('11111111-1111-1111-1111-111111111111', 'd9300000-0000-0000-0000-000000000001', current_date, 'STOCK') $$, '42501', 'That account is with somebody else', 'nor writes on a dealer of somebody else');
reset role;

-- ── Until when the files speak ───────────────────────────────────────────────
delete from sell_through_uploads where org_id = '11111111-1111-1111-1111-111111111111';
insert into sell_through_uploads (org_id, distributor_id, period, period_kind, detail) values
  ('11111111-1111-1111-1111-111111111111', 'd0000000-0000-0000-0000-000000000005', '2026-08-01', 'MONTH', 'dealer'),
  ('11111111-1111-1111-1111-111111111111', 'd0000000-0000-0000-0000-000000000005', '2026-09-01', 'MONTH', 'branch'),
  ('11111111-1111-1111-1111-111111111111', 'd0000000-0000-0000-0000-000000000005', '2026-10-01', 'YTD', 'dealer');
select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select last_period from dealer_file_coverage() where distributor_id = 'd0000000-0000-0000-0000-000000000005'), '2026-08-01'::date,
  'a file without its dealers, or of the whole year, says nothing of a month');
reset role;

select is(has_function_privilege('anon', 'public.dealer_file_coverage()', 'execute'), false, 'nobody signed out calls it');
select is(has_table_privilege('anon', 'public.dealer_orders', 'select'), false, 'nor reads the orders');
select is((select count(*) from pg_class where oid in ('public.dealer_orders'::regclass, 'public.dealer_stock_checks'::regclass) and relrowsecurity), 2::bigint, 'both are guarded');
select is((select count(*) from pg_policies where schemaname = 'public' and tablename in ('dealer_orders', 'dealer_stock_checks')), 8::bigint, 'with a rule for each way in');

select * from finish();
rollback;
