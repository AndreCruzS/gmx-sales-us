-- Display Walls · tests 75 (20261219100000_wall_chat_unread_members.sql).
--
-- THE CHAT DOES NOT BOTHER WHOEVER IS NOT OF THE MODULE (Andre, 11 Dec 2026).
-- Bianca is an admin of the org; here she is given no place in Display Walls,
-- as in production: she reads every chat, is counted nothing as new and
-- cannot be called. TJ, a
-- rep outside the module, has nothing at all. Kelcy, of the module, is told.

begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

delete from wall_chat_messages;
delete from wall_chat_reads;
-- As in production: the org's admin oversees the module without being one of its people.
delete from wall_member_teams where wall_member_id in
  (select id from wall_members where membership_id = 'c0000000-0000-0000-0000-000000000001');
delete from wall_members where membership_id = 'c0000000-0000-0000-0000-000000000001';
update memberships set created_at = now() - interval '30 days'
 where id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000022');
update wall_members set created_at = now() - interval '30 days'
 where membership_id = 'c0000000-0000-0000-0000-000000000022';

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_chat_send('fb000000-0000-0000-0000-0000000000a1', 'for the team',
       array['c0000000-0000-0000-0000-000000000001',   -- Bianca: admin of the org, not of the module
             'c0000000-0000-0000-0000-000000000003',   -- TJ: a rep outside it
             'c0000000-0000-0000-0000-000000000022']::uuid[]) $$,  -- Kelcy: of the module
  'a message is sent, naming an org admin, a rep and a person of the module');
reset role;
select is(
  (select mentions from wall_chat_messages),
  array['c0000000-0000-0000-0000-000000000022']::uuid[],
  'only the person of the module is called');

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select is(
  (select count(*) from wall_chat_messages), 1::bigint, 'the org admin still reads the chat');
select is(
  (select count(*) from wall_chat_unread()), 0::bigint, 'but nothing is counted as new for her');
reset role;

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(
  (select count(*) from wall_chat_messages), 0::bigint, 'the rep outside the module reads nothing');
select is(
  (select count(*) from wall_chat_unread()), 0::bigint, 'and is counted nothing');
select throws_ok(
  $$ select wall_push_subscribe('https://push.example/tj', repeat('k', 87), repeat('a', 22)) $$,
  '42501', 'You are not in Display Walls', 'nor keeps a device to notify');
reset role;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select array[unread, mentions] from wall_chat_unread()), array[1, 1],
  'the person of the module is counted one new message, which calls her');
reset role;

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select is(
  (select count(*) from wall_chat_unread()), 0::bigint, 'and the writer nothing');
reset role;

select * from finish();
rollback;
