-- Who wrote each comment · tests 98 (20270110100000_account_comments.sql).

begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id, u.full_name from memberships m join users u on u.id = m.user_id where u.email like '%@gmxgroup.com';
grant select on _who to authenticated;
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9800000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T98 of Deon', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP');
insert into account_notes (org_id, account_id, author_id, body) values
  ('11111111-1111-1111-1111-111111111111', 'd9800000-0000-0000-0000-000000000001', (select id from _who where who = 'bianca'), 'From the office'),
  ('11111111-1111-1111-1111-111111111111', 'd9800000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), 'From the rep');

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select by_name from account_comments('d9800000-0000-0000-0000-000000000001') where body = 'From the office'),
          (select full_name from _who where who = 'bianca'), 'a rep reads who in the office wrote it');
select is((select mine from account_comments('d9800000-0000-0000-0000-000000000001') where body = 'From the office'), false, 'and that it is not theirs');
select is((select mine from account_comments('d9800000-0000-0000-0000-000000000001') where body = 'From the rep'), true, 'and which is');
reset role;

select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from account_comments('d9800000-0000-0000-0000-000000000001')), 0::bigint, 'a colleague reads none');
reset role;
select is(has_function_privilege('anon', 'public.account_comments(uuid)', 'EXECUTE'), false, 'nor somebody who is not signed in');

select * from finish();
rollback;
