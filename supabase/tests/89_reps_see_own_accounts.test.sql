-- A rep sees the dealers that are theirs · tests 89
-- (20270102100000_reps_see_own_accounts.sql).
--
-- 1. Two reps of one region no longer read each other's dealers.
-- 2. Work on a dealer (cards, a quote, an open task) keeps it readable.
-- 3. Distributors stay readable by everybody.
-- 4. The new-dealer form learns that a dealer exists, and nothing else.
-- 5. Only an admin gives an account to somebody; its cards go along.
--
-- deon = SoCal, owner of Ganahl Anaheim (d…0001). Anthony is moved into SoCal
-- here, so the only thing between him and Deon's book is the rule.

begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

update memberships set territory_id = 'b0000000-0000-0000-0000-000000000002'
 where user_id = (select id from users where email = 'anthony@gmxgroup.com');
create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id
    from memberships m join users u on u.id = m.user_id
   where u.email like '%@gmxgroup.com';
grant select on _who to authenticated;

insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d8900000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T89 Quoted Lumber', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP'),
  ('d8900000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'T89 Task Lumber', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP'),
  ('d8900000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'T89 Cards Lumber', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP'),
  ('d8900000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'T89 O''Neil Lumber', 'DEALER', 'San Diego', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP');
insert into contacts (org_id, account_id, name) values
  ('11111111-1111-1111-1111-111111111111', 'd8900000-0000-0000-0000-000000000001', 'T89 Buyer');

-- ── 1. Same region, not his ──────────────────────────────────────────────────
select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;

select is((select count(*) from accounts where account_type <> 'DISTRIBUTOR'
             and owner_id <> (select id from _who where who = 'anthony')), 0::bigint,
  'a rep sees none of the dealers of a peer in the same region');
select is((select count(*) from contacts where name = 'T89 Buyer'), 0::bigint,
  'nor the people of those dealers');
select throws_ok($$ select opening_start('d8900000-0000-0000-0000-000000000003') $$, '42501', null,
  'nor starts the cards of one');
select cmp_ok((select count(*) from accounts where account_type = 'DISTRIBUTOR'), '>=', 3::bigint,
  'the distributors still read for every rep');

update accounts set owner_id = (select id from _who where who = 'anthony')
 where id = 'd8900000-0000-0000-0000-000000000001';
reset role;
select is((select owner_id from accounts where id = 'd8900000-0000-0000-0000-000000000001'),
  (select id from _who where who = 'deon'), 'and a peer cannot take one over by writing');

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from accounts where name like 'T89 %'), 4::bigint, 'its owner sees all of them');
reset role;

-- ── 2. Work on a dealer opens it ─────────────────────────────────────────────
insert into opportunities (org_id, name, primary_account_id, territory_id, owner_id, product, stage, lead_source)
values ('11111111-1111-1111-1111-111111111111', 'T89 quote', 'd8900000-0000-0000-0000-000000000001',
        'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'anthony'), 'T89', 'IDENTIFIED', 'EXISTING_RELATIONSHIP');
insert into next_actions (id, org_id, action, owner_id, due_date, account_id)
values ('a8900000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T89 call',
        (select id from _who where who = 'anthony'), current_date + 1, 'd8900000-0000-0000-0000-000000000002');

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
create temp table _open as
  select opening_start('d8900000-0000-0000-0000-000000000003', (select id from _who where who = 'anthony')) as id;
reset role;

select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select string_agg(name, ', ' order by name) from accounts where name like 'T89 %'),
  'T89 Cards Lumber, T89 Quoted Lumber, T89 Task Lumber', 'cards, a quote or an open task open that dealer, and only that one');
select is((select count(*) from contacts where name = 'T89 Buyer'), 1::bigint, 'with its people');
update accounts set name = 'T89 Renamed' where id = 'd8900000-0000-0000-0000-000000000001';
reset role;
select is((select name from accounts where id = 'd8900000-0000-0000-0000-000000000001'), 'T89 Quoted Lumber',
  'reading it does not make it his to edit');

update next_actions set completed_at = now() where id = 'a8900000-0000-0000-0000-000000000001';
select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from accounts where name = 'T89 Task Lumber'), 1::bigint,
  'a task just done still opens the dealer');
select lives_ok($$ insert into contacts (org_id, account_id, name) values
  ('11111111-1111-1111-1111-111111111111', 'd8900000-0000-0000-0000-000000000002', 'T89 Met at the visit') $$,
  'so the people met on that visit can be saved after it is closed');
reset role;
update next_actions set completed_at = now() - interval '91 days' where id = 'a8900000-0000-0000-0000-000000000001';
select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from accounts where name = 'T89 Task Lumber'), 0::bigint, 'three months later it does not');
reset role;
insert into activities (org_id, activity_type, primary_account_id, owner_id, occurred_at) values
  ('11111111-1111-1111-1111-111111111111', 'DEALER_VISIT', 'd8900000-0000-0000-0000-000000000002',
   (select id from _who where who = 'anthony'), now() - interval '20 days');
select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from accounts where name = 'T89 Task Lumber'), 1::bigint, 'a visit of theirs opens it too');

-- ── 3. Nobody opens a peer's dealer by putting work on it ────────────────────
select throws_ok($$ insert into next_actions (org_id, action, owner_id, due_date, account_id) values
  ('11111111-1111-1111-1111-111111111111', 'T89 key', (select id from _who where who = 'anthony'), current_date, 'd8900000-0000-0000-0000-000000000004') $$,
  '42501', 'That account is with somebody else', 'not with a to-do');
select throws_ok($$ insert into opportunities (org_id, name, primary_account_id, territory_id, owner_id, product, stage, lead_source) values
  ('11111111-1111-1111-1111-111111111111', 'T89 key', 'd8900000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000002',
   (select id from _who where who = 'anthony'), 'x', 'IDENTIFIED', 'EXISTING_RELATIONSHIP') $$, '42501', null, 'nor with a quote');
select throws_ok($$ insert into activities (org_id, activity_type, primary_account_id, owner_id, what_happened) values
  ('11111111-1111-1111-1111-111111111111', 'DEALER_VISIT', 'd8900000-0000-0000-0000-000000000004', (select id from _who where who = 'anthony'), 'x') $$,
  '42501', null, 'nor with a visit');
select throws_ok($$ update next_actions set account_id = 'd8900000-0000-0000-0000-000000000004' where id = 'a8900000-0000-0000-0000-000000000001' $$,
  '42501', null, 'nor by moving a to-do there');
select lives_ok($$ insert into next_actions (org_id, action, owner_id, due_date, account_id) values
  ('11111111-1111-1111-1111-111111111111', 'T89 call Boise', (select id from _who where who = 'anthony'), current_date, 'd0000000-0000-0000-0000-000000000005') $$,
  'a distributor of any region is everybody''s to work with');

-- ── 4. Already here? ─────────────────────────────────────────────────────────
select results_eq(
  $$ select name, rep_name is not null, mine from account_already_here('t89 oneil  LUMBER', 'San Diego', 'CA') $$,
  $$ values ('T89 O''Neil Lumber'::text, true, false) $$,
  'the same name, however it is typed, is found with who has it');
select is((select count(*) from account_already_here('T89 O''Neil Lumber San Diego')), 1::bigint,
  'also with the city inside the name');
select is((select count(*) from account_already_here('T89 O''Neil')), 0::bigint, 'a part of a name finds nothing');
select is((select count(*) from account_already_here('')), 0::bigint, 'an empty name finds nothing');
select is((select count(*) from account_already_here('T89 O''Neil Lumber', 'Fresno')), 0::bigint,
  'the same name in another city is another dealer');
select is((select count(*) from account_already_here('T89 O''Neil Lumber', null, 'TX')), 0::bigint,
  'and so is the same name in another state');
select is((select count(*) from account_already_here('Acme Dealer Central')), 0::bigint,
  'another organisation''s dealer is never named');

-- ── 5. Who has it ────────────────────────────────────────────────────────────
select throws_ok($$ select account_give_to('d8900000-0000-0000-0000-000000000001', (select id from _who where who = 'anthony')) $$,
  '42501', null, 'a rep does not give himself an account');
reset role;
select tests.set_claims('joao@gmxgroup.com', 'gmx-us');
set local role authenticated;
select throws_ok($$ select account_give_to('d8900000-0000-0000-0000-000000000001', (select id from _who where who = 'anthony')) $$,
  '42501', null, 'nor does a manager');
reset role;

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
select lives_ok($$ select account_give_to('d8900000-0000-0000-0000-000000000004', (select id from _who where who = 'anthony')) $$,
  'an admin gives a dealer with no cards');
select throws_ok($$ select account_give_to('d8900000-0000-0000-0000-000000000004', (select id from _who where who = 'eric')) $$,
  '23514', null, 'not to a support member');
select throws_ok($$ select account_give_to('d2000000-0000-0000-0000-000000000001', (select id from _who where who = 'anthony')) $$,
  '42501', null, 'and not another organisation''s account');
select lives_ok($$ select account_give_to('d8900000-0000-0000-0000-000000000003', (select id from _who where who = 'jason')) $$,
  'an admin gives a dealer that has its cards');
reset role;
select is((select o.owner_id from account_openings o where o.account_id = 'd8900000-0000-0000-0000-000000000003'),
  (select id from _who where who = 'jason'), 'the cards go to the same rep');
select is((select count(*) from next_actions n join account_opening_items i on i.id = n.opening_item_id
            where i.opening_id = (select id from _open) and n.owner_id <> (select id from _who where who = 'jason')), 0::bigint,
  'with their open tasks');

select tests.set_claims('jason@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from accounts where name = 'T89 Cards Lumber'), 1::bigint, 'and he now sees the dealer');
reset role;

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
select account_give_to('d8900000-0000-0000-0000-000000000003', (select id from _who where who = 'bianca'));
reset role;
select is((select o.owner_id from account_openings o where o.account_id = 'd8900000-0000-0000-0000-000000000003'), null::uuid,
  'given to an admin, the cards wait under "No rep yet"');
select is((select count(*) from next_actions n join account_opening_items i on i.id = n.opening_item_id
            where i.opening_id = (select id from _open) and n.owner_id <> (select id from _who where who = 'bianca')), 0::bigint,
  'and their open tasks are the admin''s');

select tests.clear_auth();
select * from finish();
rollback;
