-- Comments on a dealer's cards · tests 96 (20270107100000_card_comments.sql).

begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id from memberships m join users u on u.id = m.user_id where u.email like '%@gmxgroup.com';
grant select on _who to authenticated;
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9600000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T96 of Deon', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP');

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select lives_ok($$ insert into account_notes (id, org_id, account_id, author_id, body, card) values
  ('e9600000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'd9600000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), 'They order at the end of the month', 'order') $$, 'a rep comments on a card of his dealer');
select lives_ok($$ insert into account_notes (org_id, account_id, author_id, body) values
  ('11111111-1111-1111-1111-111111111111', 'd9600000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), 'A note') $$, 'a note is still a note of no card');
select throws_ok($$ insert into account_notes (org_id, account_id, author_id, body, card) values
  ('11111111-1111-1111-1111-111111111111', 'd9600000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), 'x', 'OPENING') $$, '23514', null, 'only a card there is');
reset role;

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select body from account_notes where account_id = 'd9600000-0000-0000-0000-000000000001' and card = 'order'), 'They order at the end of the month', 'the office reads it');
reset role;

select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from account_notes where account_id = 'd9600000-0000-0000-0000-000000000001'), 0::bigint, 'a colleague does not');
select throws_ok($$ insert into account_notes (org_id, account_id, author_id, body, card) values
  ('11111111-1111-1111-1111-111111111111', 'd9600000-0000-0000-0000-000000000001', (select id from _who where who = 'anthony'), 'x', 'visit') $$, '42501', null, 'nor writes one');
reset role;

select * from finish();
rollback;
