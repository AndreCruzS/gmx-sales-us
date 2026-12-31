-- Comments on a dealer: notes of the account · tests 96.

begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id from memberships m join users u on u.id = m.user_id where u.email like '%@gmxgroup.com';
grant select on _who to authenticated;
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9600000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T96 of Deon', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP');

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select lives_ok($$ insert into account_notes (id, org_id, account_id, author_id, body) values
  ('e9600000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'd9600000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), 'They order at the end of the month') $$, 'a rep comments on his dealer');
reset role;

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select body from account_notes where account_id = 'd9600000-0000-0000-0000-000000000001'), 'They order at the end of the month', 'the office reads it');
reset role;

select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from account_notes where account_id = 'd9600000-0000-0000-0000-000000000001'), 0::bigint, 'a colleague does not');
select throws_ok($$ insert into account_notes (org_id, account_id, author_id, body) values
  ('11111111-1111-1111-1111-111111111111', 'd9600000-0000-0000-0000-000000000001', (select id from _who where who = 'anthony'), 'x') $$, '42501', null, 'nor writes one');
reset role;
select hasnt_column('public', 'account_notes', 'card', 'a comment is of no card');

select * from finish();
rollback;
