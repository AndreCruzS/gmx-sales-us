-- Who has read a dealer's comments · tests 97 (20270109100000_dealer_comments_seen.sql).

begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id from memberships m join users u on u.id = m.user_id where u.email like '%@gmxgroup.com';
grant select on _who to authenticated;
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9700000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T97 of Deon', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP');
insert into account_notes (id, org_id, account_id, author_id, body, created_at) values
  ('e9700000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'd9700000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), 'Before there was a mark', '2026-12-01T12:00:00Z'),
  ('e9700000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'd9700000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), 'First', '2027-01-02T12:00:00Z'),
  ('e9700000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'd9700000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), 'Last', '2027-01-03T12:00:00Z');
create temp view _t97 as select * from public.dealer_comments() where account_id = 'd9700000-0000-0000-0000-000000000001';
grant select on _t97 to authenticated;
alter view _t97 set (security_invoker = true);

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select body from _t97), 'Last', 'an admin reads the last one');
select is((select total from _t97), 3, 'how many there are');
select is((select unread from _t97), 2, 'and how many are new, the old ones left out');
select isnt((select by_name from _t97), null, 'and who wrote it');
select lives_ok($$ select dealer_comments_seen('e9700000-0000-0000-0000-000000000002') $$, 'reads up to one');
select is((select unread from _t97), 1, 'the later one is still new');
select lives_ok($$ select dealer_comments_seen('e9700000-0000-0000-0000-000000000003') $$, 'reads the last');
select dealer_comments_seen('e9700000-0000-0000-0000-000000000001');
select is((select unread from _t97), 0, 'none is new, and an older one does not bring them back');
select throws_ok($$ insert into dealer_comment_reads (org_id, membership_id, account_id, seen_at) values
  ('11111111-1111-1111-1111-111111111111', (select id from _who where who = 'deon'), 'd9700000-0000-0000-0000-000000000001', now()) $$, '42501', null, 'nobody marks it for another');
reset role;

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select unread from _t97), 0, 'one''s own are never new');
select is((select mine from _t97), true, 'and are known as one''s own');
select is((select count(*) from dealer_comment_reads where account_id = 'd9700000-0000-0000-0000-000000000001'), 0::bigint, 'nor does one see who read them');
reset role;

select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from _t97), 0::bigint, 'a colleague reads none');
select throws_ok($$ select dealer_comments_seen('e9700000-0000-0000-0000-000000000003') $$, '42501', 'Not allowed', 'nor marks one');
reset role;

select * from finish();
rollback;
