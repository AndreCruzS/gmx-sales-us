-- Display Walls · tests 72 (20261216100000_wall_chat.sql).
--
-- A CHAT FOR EACH PROJECT (Alex Mattos and Gabriela, 10 Dec 2026). Every
-- member of the module reads and writes every project's chat; a message is
-- signed and clocked by the database, may call people and carry reactions;
-- what each person has read is kept per project.
--
-- People: Alex and Gabriela (module admins), Kelcy and David (wall-only),
-- Bianca and Deon (in the module), TJ (rep, not in the module), the other
-- organisation's admin. Walls: a1 and a2 open, a3 finished, a4 the other
-- organisation's.

begin;
create extension if not exists pgtap with schema extensions;
select plan(42);

delete from wall_chat_messages;
delete from wall_chat_reads;

-- ── Saying something ─────────────────────────────────────────────────────────

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_chat_send('fb000000-0000-0000-0000-0000000000a1', '  @Kelcy the render is up  ',
       array['c0000000-0000-0000-0000-000000000022',   -- Kelcy: in the module
             'c0000000-0000-0000-0000-000000000022',   -- twice
             'c0000000-0000-0000-0000-000000000021',   -- himself
             'c0000000-0000-0000-0000-000000000003',   -- TJ: not in the module
             'c0000000-0000-0000-0000-000000000006']::uuid[]) $$,   -- the other organisation
  'a member of the module says something in a project');
reset role;
select is(
  (select array[body, author_id::text, org_id::text] from wall_chat_messages
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  array['@Kelcy the render is up', 'c0000000-0000-0000-0000-000000000021',
        '11111111-1111-1111-1111-111111111111'],
  'it is kept trimmed, signed by the session, in its org');
select is(
  (select mentions from wall_chat_messages where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  array['c0000000-0000-0000-0000-000000000022']::uuid[],
  'only people of the module are called: once each, never oneself, nobody outside');
select ok(
  (select last_read_at is not null from wall_chat_reads
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1'
      and membership_id = 'c0000000-0000-0000-0000-000000000021'),
  'whoever writes has read the chat');

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_chat_send('fb000000-0000-0000-0000-0000000000a1', '   ') $$,
  '23514', 'A message needs words', 'an empty message is refused');
select throws_ok(
  $$ select wall_chat_send('fb000000-0000-0000-0000-0000000000a1', repeat('a', 4001)) $$,
  '23514', 'A message has four thousand characters at most', 'so is one too long');
select throws_ok(
  $$ select wall_chat_send('fb000000-0000-0000-0000-0000000000a4', 'hello') $$,
  '23514', 'No such project', 'another organisation''s project is not there');
select lives_ok(
  $$ select wall_chat_send('fb000000-0000-0000-0000-0000000000a3', 'thanks all') $$,
  'a finished project still takes talk');
reset role;

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_chat_send('fb000000-0000-0000-0000-0000000000a1', 'hello') $$,
  '42501', 'You are not in Display Walls', 'somebody outside the module does not write');
select is(
  (select count(*) from wall_chat_messages), 0::bigint, 'and reads nothing');
reset role;

select tests.authenticate_as('alex@acme.test', 'acme-test');
select is(
  (select count(*) from wall_chat_messages), 0::bigint, 'the other organisation reads nothing');
select throws_ok(
  $$ select wall_chat_send('fb000000-0000-0000-0000-0000000000a1', 'hello') $$,
  '23514', 'No such project', 'and writes nothing in ours (its admin is in ITS module, not in our projects)');
reset role;

-- ── Nothing is written straight to the tables ────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select count(*) from wall_chat_messages), 2::bigint, 'a member reads every project''s chat');
select throws_ok(
  $$ insert into wall_chat_messages (org_id, wall_id, author_id, body)
     values ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000a1',
             'c0000000-0000-0000-0000-000000000021', 'signed as Alex') $$,
  '42501', null, 'a message is not inserted by hand');
select lives_ok(
  $$ update wall_chat_messages set body = 'changed' $$, 'an update by hand passes');
select lives_ok(
  $$ delete from wall_chat_messages $$, 'and a delete');
select lives_ok(
  $$ update wall_chat_reads set last_read_at = now() - interval '1 year' $$,
  'and an update of what was read');
reset role;
select is(
  (select array[count(*)::text, count(*) filter (where body = 'changed')::text] from wall_chat_messages),
  array['2', '0'], 'but nothing was changed or removed');

-- ── What is new for me ───────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select array[unread, mentions] from wall_chat_unread()
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  array[1, 1], 'Kelcy has one unread in the project, and it calls her');
select is(
  (select array[unread, mentions] from wall_chat_unread()
    where wall_id = 'fb000000-0000-0000-0000-0000000000a3'),
  array[1, 0], 'one in the finished project, calling nobody');
select is(
  (select count(*) from wall_chat_reads), 0::bigint, 'she sees no one else''s reading');
reset role;

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select is(
  (select count(*) from wall_chat_unread()), 0::bigint, 'what I wrote myself is not unread for me');
reset role;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select wall_chat_mark_read('fb000000-0000-0000-0000-0000000000a1')),
  (select created_at from wall_members where membership_id = 'c0000000-0000-0000-0000-000000000022'),
  'she opens the chat: until now she had read nothing since she joined');
select ok(
  (select wall_chat_mark_read('fb000000-0000-0000-0000-0000000000a1')
          > (select created_at from wall_chat_messages where body = '@Kelcy the render is up')),
  'opening it again says where her reading stood: after the message');
select is(
  (select count(*) from wall_chat_unread() where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  0::bigint, 'and the project has nothing new for her');
select throws_ok(
  $$ select wall_chat_mark_read('fb000000-0000-0000-0000-0000000000a4') $$,
  '23514', 'No such project', 'another organisation''s project cannot be marked');
select lives_ok(
  $$ select wall_chat_send('fb000000-0000-0000-0000-0000000000a1', 'on it') $$, 'she answers');
reset role;

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select is(
  (select array[unread, mentions] from wall_chat_unread()
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  array[1, 0], 'her answer is new for Alex');
reset role;

-- Somebody who joins the module later does not inherit the old talk.
update wall_members set created_at = now() + interval '1 hour'
 where membership_id = 'c0000000-0000-0000-0000-000000000023';
select tests.authenticate_as('david@installer.test', 'gmx-us');
select is(
  (select count(*) from wall_chat_unread()), 0::bigint,
  'what was said before somebody joined is not unread for them');
reset role;
update wall_members set created_at = now() - interval '30 days'
 where membership_id = 'c0000000-0000-0000-0000-000000000023';
select tests.authenticate_as('david@installer.test', 'gmx-us');
select is(
  (select sum(unread)::int from wall_chat_unread()), 3,
  'what was said since they joined is');
reset role;

-- An archived project is left out of the counts.
update walls set archived_at = now() where id = 'fb000000-0000-0000-0000-0000000000a3';
select tests.authenticate_as('david@installer.test', 'gmx-us');
select is(
  (select sum(unread)::int from wall_chat_unread()), 2, 'an archived project is not counted');
reset role;
update walls set archived_at = null where id = 'fb000000-0000-0000-0000-0000000000a3';

-- ── Reactions ────────────────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_chat_react((select id from wall_chat_messages where body = '@Kelcy the render is up'), '👍') $$,
  'a member reacts');
reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_chat_react((select id from wall_chat_messages where body = '@Kelcy the render is up'), '👍') $$,
  'another does too');
reset role;
select is(
  (select reactions from wall_chat_messages where body = '@Kelcy the render is up'),
  '{"👍": ["c0000000-0000-0000-0000-000000000022", "c0000000-0000-0000-0000-000000000020"]}'::jsonb,
  'both are kept under the emoji');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_chat_react((select id from wall_chat_messages where body = '@Kelcy the render is up'), '👍') $$,
  'pressing it again');
reset role;
select is(
  (select reactions from wall_chat_messages where body = '@Kelcy the render is up'),
  '{"👍": ["c0000000-0000-0000-0000-000000000020"]}'::jsonb, 'takes mine back and leaves hers');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(
  (select (wall_chat_react((select id from wall_chat_messages where body = '@Kelcy the render is up'), '👍')).reactions),
  '{}'::jsonb, 'an emoji nobody holds leaves no key');
select throws_ok(
  $$ select wall_chat_react((select id from wall_chat_messages where body = '@Kelcy the render is up'), '💩') $$,
  '23514', 'Not one of the reactions', 'only the six reactions are taken');
reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_chat_react('00000000-0000-0000-0000-000000000000', '👍') $$,
  '42501', 'You are not in Display Walls', 'somebody outside the module does not react');
reset role;

-- ── Live, and gone with the project ──────────────────────────────────────────

select is(
  (select count(*) from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'wall_chat_messages'),
  1::bigint, 'the messages are sent live');
select is(
  (select count(*) from pg_policies
    where schemaname = 'realtime' and tablename = 'messages'
      and policyname in ('wall_chat_typing_read', 'wall_chat_typing_write')),
  2::bigint, '"is typing" has its private topic: heard and written to, nothing more');

delete from walls where id = 'fb000000-0000-0000-0000-0000000000a3';
select is(
  (select count(*) from wall_chat_messages where wall_id = 'fb000000-0000-0000-0000-0000000000a3')
  + (select count(*) from wall_chat_reads where wall_id = 'fb000000-0000-0000-0000-0000000000a3'),
  0::bigint, 'a project that is deleted takes its chat with it');

select * from finish();
rollback;
