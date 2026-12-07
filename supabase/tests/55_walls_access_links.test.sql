-- Display Walls · tests 55 (20261207120000_wall_access_links.sql).
--
-- An invitation is e-mailed with a LINK, and the link lets the owner of the
-- mailbox in. The database keeps only the hash of a link. A link is good for
-- seven days and is used once; a newer one ends the older; taking the
-- invitation back, or the person out, ends theirs. Opening a link (peek)
-- spends nothing; taking it up lets the person in and spends it together, and
-- only for the login it was mailed to. The person's side is the server's own
-- key only. A sign-in link does the same for a wall-only person who forgot
-- their password, and signs out whoever held the old one.
--
-- People: Gabriela (module admin), Kelcy (wall-only, Design), Deon (rep, in the
-- module), David (wall-only, Installation), Riley (the other organisation).

begin;
create extension if not exists pgtap with schema extensions;
select plan(50);

create temp table _k (k text primary key, v text);
grant select, insert on _k to authenticated, service_role;
insert into _k values
  ('h1', encode(sha256('token one'::bytea), 'hex')), ('h2', encode(sha256('token two'::bytea), 'hex')),
  ('h3', encode(sha256('token three'::bytea), 'hex')), ('h4', encode(sha256('token four'::bytea), 'hex')),
  ('h5', encode(sha256('token five'::bytea), 'hex')), ('h6', encode(sha256('token six'::bytea), 'hex')),
  ('h7', encode(sha256('token seven'::bytea), 'hex')), ('h8', encode(sha256('token eight'::bytea), 'hex'));
create or replace function pg_temp.h(text) returns text language sql as $$ select v from _k where k = $1 $$;
insert into _k select 'design', id::text from wall_teams
 where org_id = '11111111-1111-1111-1111-111111111111' and key = 'design';

delete from wall_invitations;
delete from wall_people_log;

-- ── The admin makes a link ───────────────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _k select 'inv', wall_invite('link.new@example.com', 'Link New',
  array[(select v::uuid from _k where k = 'design')], false) ->> 'invitation_id';
insert into _k select 'issued', wall_link_issue('invitation', pg_temp.h('inv')::uuid, pg_temp.h('h1'))::text;
select is(
  (select array[j ->> 'kind', j ->> 'email', j ->> 'full_name', j ->> 'sender', j -> 'teams' ->> 0]
     from (select v::jsonb as j from _k where k = 'issued') x),
  array['invitation', 'link.new@example.com', 'Link New', 'Gabriela Sousa', 'Design / Rendering'],
  'the admin makes a link for an invitation and gets the words for the e-mail');
select ok(
  (select (v::jsonb ->> 'expires_at')::timestamptz between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour'
     from _k where k = 'issued'),
  'good for seven days');
select throws_ok(
  $$ select wall_link_issue('invitation', pg_temp.h('inv')::uuid, 'not a hash') $$,
  '23514', null, 'something that is not the hash of a link is refused');
select throws_ok(
  $$ select wall_link_issue('invitation', gen_random_uuid(), pg_temp.h('h8')) $$,
  '23514', null, 'and so is a link for an invitation that is not open');
select is((select count(*) from wall_access_links), 0::bigint, 'the admin reads no link in the table');
select lives_ok(
  $$ select wall_link_mailed((select (v::jsonb ->> 'link_id')::uuid from _k where k = 'issued'), null) $$,
  'the admin says the e-mail went');
select ok(
  (select i -> 'emailed_at' <> 'null'::jsonb and i -> 'email_error' = 'null'::jsonb and i -> 'link_expires_at' <> 'null'::jsonb
     from jsonb_array_elements(wall_roster() -> 'invitations') i where i ->> 'email' = 'link.new@example.com'),
  'the roster says it was e-mailed and until when its link is good');
insert into _k select 'issued2', wall_link_issue('invitation', pg_temp.h('inv')::uuid, pg_temp.h('h2'))::text;
select lives_ok(
  $$ select wall_link_mailed((select (v::jsonb ->> 'link_id')::uuid from _k where k = 'issued2'), 'Mailbox unavailable') $$,
  'and, of the next one, that the mail server refused');
select is(
  (select i ->> 'email_error' from jsonb_array_elements(wall_roster() -> 'invitations') i
    where i ->> 'email' = 'link.new@example.com'),
  'Mailbox unavailable', 'the roster says why it did not go');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_link_issue('invitation', pg_temp.h('inv')::uuid, pg_temp.h('h8')) $$,
  '42501', null, 'somebody who is not an admin makes no link');

-- ── Only the server's own key looks at a link or takes it up ─────────────────

reset role;
select tests.clear_auth();
select is(
  has_function_privilege('authenticated', 'public.wall_link_peek(text)', 'execute')
    or has_function_privilege('authenticated', 'public.wall_link_take(text, uuid, uuid)', 'execute')
    or has_function_privilege('anon', 'public.wall_link_peek(text)', 'execute')
    or has_function_privilege('anon', 'public.wall_link_take(text, uuid, uuid)', 'execute')
    or has_function_privilege('anon', 'public.wall_link_issue(text, uuid, text)', 'execute'),
  false, 'no visitor and no signed-in person looks at a link or takes one up');
select is(
  (select array[relrowsecurity::text, (select count(*) from pg_policies where tablename = 'wall_access_links')::text]
     from pg_class where oid = 'public.wall_access_links'::regclass),
  array['true', '0'], 'and the table is read and written by the functions only');
select is(
  (select count(*) from wall_access_links where token_hash !~ '^[0-9a-f]{64}$'),
  0::bigint, 'which keep the hash of a link, never the link');

set local role service_role;
select is(wall_link_peek(pg_temp.h('h1')), null, 'a link replaced by a newer one opens nothing');
select is(wall_link_peek(repeat('0', 64)), null, 'nor does one nobody made');
select is(
  (select array[j ->> 'kind', j ->> 'email', j ->> 'sender', j ->> 'login', j -> 'teams' ->> 0]
     from (select wall_link_peek(pg_temp.h('h2')) as j) x),
  array['invitation', 'link.new@example.com', 'Gabriela Sousa', 'none', 'Design / Rendering'],
  'the newest one says what it is for, and that the address has no login yet');
reset role;
select is(
  (select count(*) from wall_access_links
    where token_hash in (pg_temp.h('h1'), pg_temp.h('h2')) and used_at is not null), 0::bigint,
  'looking at a link spends nothing');
set local role service_role;

-- ── Taking it up ─────────────────────────────────────────────────────────────

reset role;
insert into auth.users (id, email, email_confirmed_at)
values ('e5500000-0000-0000-0000-000000000001', 'link.new@example.com', now()),
       ('e5500000-0000-0000-0000-000000000002', 'somebody.else@example.com', now());
set local role service_role;
select throws_ok(
  $$ select wall_link_take(pg_temp.h('h2'), 'e5500000-0000-0000-0000-000000000002') $$,
  '42501', null, 'a login with another address does not take the link up');
select is(
  (select wall_link_take(pg_temp.h('h2'), 'e5500000-0000-0000-0000-000000000001') ->> 'kind'),
  'invitation', 'the login the link was mailed to does');
reset role;
select is(
  (select array[m.role::text, m.status::text, wm.is_admin::text,
                (select string_agg(t.key, ',') from wall_member_teams mt join wall_teams t on t.id = mt.team_id
                  where mt.wall_member_id = wm.id)]
     from memberships m join wall_members wm on wm.membership_id = m.id
    where m.user_id = 'e5500000-0000-0000-0000-000000000001'),
  array['wall', 'active', 'false', 'design'],
  'she is a wall-only person of the organisation, in the module, on her teams');
select is(
  (select full_name from users where id = 'e5500000-0000-0000-0000-000000000001'),
  'Link New', 'under the name she was invited by');
select ok(
  (select accepted_at is not null from wall_invitations where email = 'link.new@example.com')
    and (select used_at is not null from wall_access_links where token_hash = pg_temp.h('h2')),
  'the invitation is closed and the link spent, together');
select is(
  (select params ->> 'via' from wall_people_log where kind = 'joined' and email = 'link.new@example.com'),
  'link', 'and the log says she came in by the link');
set local role service_role;
select is(wall_link_peek(pg_temp.h('h2')), null, 'a link that was used opens nothing');
select throws_ok(
  $$ select wall_link_take(pg_temp.h('h2'), 'e5500000-0000-0000-0000-000000000001') $$,
  '23514', null, 'and is not taken up twice');

-- ── Seven days, and the invitation taken back ────────────────────────────────

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _k select 'inv2', wall_invite('link.late@example.com', 'Late', '{}', true) ->> 'invitation_id';
select wall_link_issue('invitation', pg_temp.h('inv2')::uuid, pg_temp.h('h3'));
reset role;
insert into auth.users (id, email, email_confirmed_at)
values ('e5500000-0000-0000-0000-000000000003', 'link.late@example.com', now());
update wall_access_links set expires_at = now() - interval '1 minute' where token_hash = pg_temp.h('h3');
set local role service_role;
select is(wall_link_peek(pg_temp.h('h3')), null, 'a link past its seven days opens nothing');
select throws_ok(
  $$ select wall_link_take(pg_temp.h('h3'), 'e5500000-0000-0000-0000-000000000003') $$,
  '23514', null, 'and lets nobody in');
reset role;
select is(
  (select count(*) from memberships where user_id = 'e5500000-0000-0000-0000-000000000003'),
  0::bigint, 'she is still nobody here');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_link_issue('invitation', pg_temp.h('inv2')::uuid, pg_temp.h('h4'));
reset role;
set local role service_role;
select is(
  (select wall_link_peek(pg_temp.h('h4')) ->> 'login'), 'nobody',
  'sent again, the new link opens — and says the address has a login that is nobody''s');
reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_invitation_cancel(pg_temp.h('inv2')::uuid);
reset role;
set local role service_role;
select is(wall_link_peek(pg_temp.h('h4')), null, 'an invitation taken back takes its link with it');
select throws_ok(
  $$ select wall_link_take(pg_temp.h('h4'), 'e5500000-0000-0000-0000-000000000003') $$,
  '23514', null, 'and it lets nobody in');

-- ── A login that proves nothing is invited, not refused ──────────────────────

reset role;
insert into auth.users (id, email, email_confirmed_at)
values ('e5500000-0000-0000-0000-000000000004', 'pw.only@example.com', now());
insert into auth.identities (provider_id, user_id, provider, identity_data)
values ('e5500000-0000-0000-0000-000000000004', 'e5500000-0000-0000-0000-000000000004', 'email',
        '{"sub": "e5500000-0000-0000-0000-000000000004", "email": "pw.only@example.com"}');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(
  (select wall_invite('pw.only@example.com', 'Password Only', '{}', false) ->> 'status'),
  'invited', 'an address whose login was made with a password is invited, where it used to be refused');
reset role;
select is(
  (select count(*) from memberships where user_id = 'e5500000-0000-0000-0000-000000000004'),
  0::bigint, 'and that login gets nothing until the link is taken up');

-- Somebody of another organisation: the login is real, and is left as it is.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _k select 'inv3', wall_invite('riley@acme.test', null, '{}', false) ->> 'invitation_id';
select wall_link_issue('invitation', pg_temp.h('inv3')::uuid, pg_temp.h('h5'));
reset role;
set local role service_role;
select is(
  (select wall_link_peek(pg_temp.h('h5')) ->> 'login'), 'member_elsewhere',
  'a link for somebody of another organisation says their login is somebody''s');

-- ── A sign-in link, for somebody who forgot their password ───────────────────

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_link_issue('sign_in', 'c0000000-0000-0000-0000-000000000004', pg_temp.h('h8')) $$,
  '23514', null, 'a rep''s login is not the module''s to reset: no sign-in link for him');
select throws_ok(
  $$ select wall_link_issue('sign_in', 'c0000000-0000-0000-0000-000000000002', pg_temp.h('h8')) $$,
  '23514', null, 'nor for somebody who is not in the module');
insert into _k select 'sign', wall_link_issue('sign_in', 'c0000000-0000-0000-0000-000000000022', pg_temp.h('h6'))::text;
select is(
  (select array[v::jsonb ->> 'kind', v::jsonb ->> 'email'] from _k where k = 'sign'),
  array['sign_in', 'kelcy@maximowood.com'], 'the admin makes one for a wall-only person');
select lives_ok(
  $$ select wall_link_mailed((select (v::jsonb ->> 'link_id')::uuid from _k where k = 'sign'), null) $$,
  'and says it went');
reset role;
insert into auth.sessions (id, user_id)
select v.id, m.user_id from memberships m,
       (values ('e5500000-0000-0000-0000-0000000000a1'::uuid), ('e5500000-0000-0000-0000-0000000000a2'::uuid)) as v(id)
 where m.id = 'c0000000-0000-0000-0000-000000000022';
set local role service_role;
select is(
  (select array[j ->> 'kind', j ->> 'login'] from (select wall_link_peek(pg_temp.h('h6')) as j) x),
  array['sign_in', 'member_here'], 'it says it is hers');
select throws_ok(
  $$ select wall_link_take(pg_temp.h('h6'), 'e5500000-0000-0000-0000-000000000001') $$,
  '42501', null, 'somebody else''s login does not take it up');
select lives_ok(
  $$ select wall_link_take(pg_temp.h('h6'),
       (select user_id from public.memberships where id = 'c0000000-0000-0000-0000-000000000022'),
       'e5500000-0000-0000-0000-0000000000a2') $$,
  'hers does');
reset role;
select is(
  (select array_agg(s.id::text) from auth.sessions s join memberships m on m.user_id = s.user_id
    where m.id = 'c0000000-0000-0000-0000-000000000022'),
  array['e5500000-0000-0000-0000-0000000000a2'],
  'and whoever else was signed in as her is signed out: only the session she took it up with stays');
select ok(
  (select used_at is not null from wall_access_links where token_hash = pg_temp.h('h6')),
  'the link is spent');

-- Taken out of the module: a link she was sent ends.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_link_issue('sign_in', 'c0000000-0000-0000-0000-000000000023', pg_temp.h('h7'));
select wall_member_remove('c0000000-0000-0000-0000-000000000023');
reset role;
set local role service_role;
select is(wall_link_peek(pg_temp.h('h7')), null, 'somebody taken out of the module has no link left');

-- ── Somebody added at once, and what is left behind ──────────────────────────

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(
  (select array[j ->> 'email', j ->> 'sender', j -> 'teams' ->> 0]
     from (select wall_added_mail('c0000000-0000-0000-0000-000000000004') as j) x),
  array['deon@gmxgroup.com', 'Gabriela Sousa', 'Sales'],
  'the admin gets the words for the e-mail to somebody who was added at once');
select lives_ok($$ select wall_added_mail('c0000000-0000-0000-0000-000000000004', '') $$, 'says it went');
select lives_ok($$ select wall_added_mail('c0000000-0000-0000-0000-000000000004', 'Refused') $$, 'or that it did not');
select throws_ok(
  $$ select wall_added_mail('c0000000-0000-0000-0000-000000000002') $$,
  '23514', null, 'there is nothing to write to somebody who is not in the module');
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_added_mail('c0000000-0000-0000-0000-000000000004') $$,
  '42501', null, 'and only an admin asks');
reset role;
select tests.clear_auth();
select is(
  (select array_agg(distinct kind order by kind) from wall_people_log
    where kind in ('invitation_emailed', 'added_emailed', 'email_failed', 'link_sent', 'signed_in_by_link')),
  array['added_emailed', 'email_failed', 'invitation_emailed', 'link_sent', 'signed_in_by_link'],
  'each of those left its line in the people log');

select * from finish();
rollback;
