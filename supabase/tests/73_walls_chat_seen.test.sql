-- Display Walls · tests 73 (20261217100000_wall_chat_seen.sql).
--
-- WHO HAS SEEN THE CHAT (Andre, 11 Dec 2026): the module's people are told
-- how far the others have read a project's chat, never their own line, and
-- nobody outside the module or the org is told anything.

begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

delete from wall_chat_messages;
delete from wall_chat_reads;

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_chat_send('fb000000-0000-0000-0000-0000000000a1', 'the render is up') $$,
  'Alex writes');
select is(
  (select count(*) from wall_chat_seen('fb000000-0000-0000-0000-0000000000a1')), 0::bigint,
  'nobody else has read it yet, and his own reading is not listed');
reset role;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_chat_mark_read('fb000000-0000-0000-0000-0000000000a1') $$, 'Kelcy opens the chat');
select is(
  (select array_agg(membership_id) from wall_chat_seen('fb000000-0000-0000-0000-0000000000a1')),
  array['c0000000-0000-0000-0000-000000000021']::uuid[],
  'she is told of Alex''s reading, not of her own');
reset role;

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select ok(
  (select last_read_at > (select created_at from wall_chat_messages where body = 'the render is up')
     from wall_chat_seen('fb000000-0000-0000-0000-0000000000a1')
    where membership_id = 'c0000000-0000-0000-0000-000000000022'),
  'Alex is told Kelcy has read past his message');
select is(
  (select count(*) from wall_chat_seen('fb000000-0000-0000-0000-0000000000a2')), 0::bigint,
  'another project''s chat has its own readers');
select throws_ok(
  $$ select * from wall_chat_seen('fb000000-0000-0000-0000-0000000000a4') $$,
  '23514', 'No such project', 'another organisation''s project is not there');
reset role;

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select * from wall_chat_seen('fb000000-0000-0000-0000-0000000000a1') $$,
  '42501', 'You are not in Display Walls', 'somebody outside the module is told nothing');
reset role;

select * from finish();
rollback;
