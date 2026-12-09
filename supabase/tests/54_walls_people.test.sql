-- Display Walls · tests 54 (20261207110000_wall_people.sql).
--
-- An admin of the module keeps its people herself: she INVITES somebody by
-- e-mail, with the teams they are on and whether they are an admin too; she
-- changes those afterwards; she takes somebody out.
--
-- Somebody who already has a login is in at once. Somebody who has none gets
-- an INVITATION, which becomes their place in the module the first time they
-- sign in WITH GOOGLE at that address. A person who comes in through an
-- invitation has the role `wall`: Display Walls and nothing else of Maximo
-- Channel (tests 38).
--
-- An invitation is handed only to a login that PROVES the address is its own.
-- A sign-up by password proves nothing (the project confirms any address
-- unseen), so it takes up no invitation — not even once Google is linked to
-- that account, because whoever set the password could still walk in.
--
-- The module is never left without an admin, and nobody takes themself out.
--
-- People: Gabriela and Alex M. (module admins, role wall), Kelcy (wall, Design),
-- David (wall, Installation), Deon (rep, module Sales team), Bianca (admin of
-- Maximo Channel, in the module with no team), TJ (rep, not in the module),
-- João (manager, not in the module), Alex of the other organisation.

begin;
create extension if not exists pgtap with schema extensions;
select plan(67);

create temp table _t (k text primary key, id uuid);
grant select on _t to authenticated;
insert into _t select key, id from wall_teams where org_id = '11111111-1111-1111-1111-111111111111';
insert into _t select 'theirs', id from wall_teams
 where org_id = '22222222-2222-2222-2222-222222222222' and key = 'design';
create temp table _r (k text primary key, v jsonb);
grant select, insert on _r to authenticated;
create temp table _m (k text primary key, id uuid);
grant select on _m to authenticated;

delete from wall_invitations;
delete from wall_people_log;

-- ── Who may ──────────────────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok($$ select wall_roster() $$, '42501', null,
  'somebody of the module who is not an admin does not read the roster');
select throws_ok(
  $$ select wall_invite('someone@example.com', 'Some One', '{}', false) $$,
  '42501', null, 'nor invites');
select throws_ok(
  $$ select wall_member_set('c0000000-0000-0000-0000-000000000022', '{}', true) $$,
  '42501', null, 'nor makes herself an admin');
select is((select count(*) from wall_invitations), 0::bigint, 'and reads no invitation');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_invite('someone@example.com', 'Some One', '{}', false) $$,
  '42501', null, 'a rep who is not in the module invites nobody');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok($$ insert into _r select 'start', wall_roster() $$, 'an admin of the module reads the roster');
select is(
  (select jsonb_agg(p ->> 'email' order by p ->> 'email') from _r, jsonb_array_elements(v -> 'people') p where k = 'start'),
  '["alexm@maximowood.com", "bianca@gmxgroup.com", "david@installer.test", "deon@gmxgroup.com",
    "gabriela.sousa@gmxgroup.com", "kelcy@maximowood.com"]'::jsonb,
  'it has the six people of the module, by the address they sign in with');
select is(
  (select array[jsonb_array_length(v -> 'teams'), jsonb_array_length(v -> 'invitations')] from _r where k = 'start'),
  array[8, 0], 'the eight teams, and no invitation yet');
select is(
  (select p -> 'you' from _r, jsonb_array_elements(v -> 'people') p
    where k = 'start' and p ->> 'email' = 'gabriela.sousa@gmxgroup.com'),
  'true'::jsonb, 'and says which of them she is');

-- ── Somebody with no login: an invitation ────────────────────────────────────

select is(
  (select wall_invite('  New.Person@Example.com ', ' New Person ',
            array[(select id from _t where k = 'design')], false) ->> 'status'),
  'invited', 'somebody with no login is invited');
reset role;  -- the tables themselves are read as their owner: no client reads them
select is(
  (select array[email, full_name, invited_by::text, is_admin::text] from wall_invitations),
  array['new.person@example.com', 'New Person', 'c0000000-0000-0000-0000-000000000020', 'false'],
  'the invitation keeps the address in small letters, the name, and who invited');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(
  (select wall_invite('new.person@example.com', 'New Person',
            array[(select id from _t where k = 'design'), (select id from _t where k = 'marketing')], false) ->> 'status'),
  'invited', 'inviting the same address again is taken');
reset role;  -- the tables themselves are read as their owner: no client reads them
select is(
  (select array[count(*)::int, max(cardinality(team_ids))] from wall_invitations),
  array[1, 2], 'and changes the one invitation, never makes a second');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(
  (select jsonb_array_length(wall_roster() -> 'invitations')), 1, 'the roster shows it');
select throws_ok(
  $$ select wall_invite('not an address', 'No One', '{}', false) $$,
  '23514', null, 'something that is not an e-mail address is refused');
select throws_ok(
  $$ select wall_invite('other@example.com', 'Other', array[(select id from _t where k = 'theirs')], false) $$,
  '23514', null, 'and so is another organisation''s team');

-- She signs in with Google, which vouches for the address.
reset role;
select tests.clear_auth();
insert into auth.users (id, email, email_confirmed_at)
values ('e5400000-0000-0000-0000-000000000001', 'new.person@example.com', now());
insert into auth.identities (provider_id, user_id, provider, identity_data)
values ('g-new', 'e5400000-0000-0000-0000-000000000001', 'google',
        '{"sub": "g-new", "email": "new.person@example.com", "email_verified": true}');
select is(
  (select array[m.role::text, m.status::text, o.slug] from memberships m
     join organizations o on o.id = m.org_id
    where m.user_id = 'e5400000-0000-0000-0000-000000000001'),
  array['wall', 'active', 'gmx-us'],
  'the first sign-in with that address makes her a wall-only person of the organisation');
select is(
  (select array_agg(t.key order by t.key) from wall_member_teams mt
     join wall_teams t on t.id = mt.team_id
     join wall_members wm on wm.id = mt.wall_member_id
     join memberships m on m.id = wm.membership_id
    where m.user_id = 'e5400000-0000-0000-0000-000000000001'),
  array['design', 'marketing'], 'in the module, on the teams she was invited to');
select is(
  (select full_name from users where id = 'e5400000-0000-0000-0000-000000000001'),
  'New Person', 'by the name she was invited under, when Google gave none');
select ok(
  (select accepted_at is not null and membership_id is not null from wall_invitations
    where email = 'new.person@example.com'),
  'the invitation is closed, and says who it became');
select is(
  (select custom_access_token_hook(jsonb_build_object(
            'user_id', 'e5400000-0000-0000-0000-000000000001', 'claims', '{}'::jsonb)) -> 'claims'),
  '{"org_id": "11111111-1111-1111-1111-111111111111", "wall_only": true}'::jsonb,
  'and her session opens inside Display Walls');
insert into _m select 'taken_up', id from wall_invitations where email = 'new.person@example.com';

-- Whatever order the sign-in service writes things in: here Google's word is
-- not there when the identity is made, and is by the time she is signed in.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(
  (select wall_invite('late@example.com', 'Late Comer', '{}', true) ->> 'status'),
  'invited', 'somebody is invited as an admin of the module');
reset role;
select tests.clear_auth();
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('e5400000-0000-0000-0000-000000000002', 'late@example.com', now(), '{"full_name": "L. Comer"}');
insert into auth.identities (provider_id, user_id, provider, identity_data)
values ('g-late', 'e5400000-0000-0000-0000-000000000002', 'google',
        '{"sub": "g-late", "email": "late@example.com", "email_verified": false}');
select is(
  (select count(*) from memberships where user_id = 'e5400000-0000-0000-0000-000000000002'),
  0::bigint, 'an address Google does not vouch for takes no invitation');
update auth.identities set identity_data = identity_data || '{"email_verified": true}'
 where provider_id = 'g-late';
update auth.users set last_sign_in_at = now() where id = 'e5400000-0000-0000-0000-000000000002';
select is(
  (select array[m.role::text, wm.is_admin::text] from memberships m
     join wall_members wm on wm.membership_id = m.id
    where m.user_id = 'e5400000-0000-0000-0000-000000000002'),
  array['wall', 'true'], 'once it does, the sign-in puts her in, an admin of the module');
select is(
  (select full_name from users where id = 'e5400000-0000-0000-0000-000000000002'),
  'L. Comer', 'under her own name, when she came with one');
insert into _m select 'late', id from memberships where user_id = 'e5400000-0000-0000-0000-000000000002';

-- A sign-in nobody invited stays outside.
insert into auth.users (id, email, email_confirmed_at)
values ('e5400000-0000-0000-0000-000000000003', 'orphan@example.com', now());
insert into auth.identities (provider_id, user_id, provider, identity_data)
values ('g-orphan', 'e5400000-0000-0000-0000-000000000003', 'google',
        '{"sub": "g-orphan", "email": "orphan@example.com", "email_verified": true}');
select is(
  (select count(*) from memberships where user_id = 'e5400000-0000-0000-0000-000000000003'),
  0::bigint, 'somebody nobody invited signs in to nothing');

-- ── A password proves nothing ────────────────────────────────────────────────
-- Anybody can sign up with any address and a password, and the project
-- confirms it unseen. That is not the person who was invited.

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_invite('victim@example.com', 'The Invited', array[(select id from _t where k = 'design')], true);
reset role;
select tests.clear_auth();
insert into auth.users (id, email, email_confirmed_at, last_sign_in_at)
values ('e5400000-0000-0000-0000-000000000005', 'victim@example.com', now(), null);
insert into auth.identities (provider_id, user_id, provider, identity_data)
values ('e5400000-0000-0000-0000-000000000005', 'e5400000-0000-0000-0000-000000000005', 'email',
        '{"sub": "e5400000-0000-0000-0000-000000000005", "email": "victim@example.com", "email_verified": true}');
update auth.users set last_sign_in_at = now() where id = 'e5400000-0000-0000-0000-000000000005';
select is(
  (select count(*) from memberships where user_id = 'e5400000-0000-0000-0000-000000000005'),
  0::bigint, 'somebody who signs up with the invited address and a password takes no invitation');
-- The invited person then signs in with Google, and it is linked to that account.
insert into auth.identities (provider_id, user_id, provider, identity_data)
values ('g-victim', 'e5400000-0000-0000-0000-000000000005', 'google',
        '{"sub": "g-victim", "email": "victim@example.com", "email_verified": true}');
update auth.users set last_sign_in_at = now() + interval '1 minute'
 where id = 'e5400000-0000-0000-0000-000000000005';
select is(
  (select count(*) from memberships where user_id = 'e5400000-0000-0000-0000-000000000005'),
  0::bigint, 'nor does that account once Google is linked to it: the password on it is somebody else''s way in');
select is(
  (select count(*) from wall_invitations where email = 'victim@example.com' and accepted_at is null),
  1::bigint, 'the invitation stays open, for the admin to see nobody came in');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(
  (select wall_invite('victim@example.com', 'The Invited', '{}', false) ->> 'status'),
  'invited', 'and inviting that address again makes an invitation, never a way in for that login (20261207120000)');
select lives_ok(
  $$ select wall_invitation_cancel((select (i ->> 'id')::uuid
         from jsonb_array_elements(wall_roster() -> 'invitations') i where i ->> 'email' = 'victim@example.com')) $$,
  'the admin takes that invitation back');
reset role;
select tests.clear_auth();

-- ── Somebody who already has a login: in at once ─────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(
  (select wall_invite('orphan@example.com', 'Orphan', array[(select id from _t where k = 'warehouse')], false) ->> 'status'),
  'added', 'somebody who signed in before being invited is in at once');
reset role;  -- the tables themselves are read as their owner: no client reads them
select is(
  (select array[m.role::text, m.status::text] from memberships m
    where m.user_id = 'e5400000-0000-0000-0000-000000000003'),
  array['wall', 'active'], 'as a wall-only person');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(
  (select wall_invite('TJ@gmxgroup.com', null, array[(select id from _t where k = 'sales')], false) ->> 'status'),
  'added', 'a rep of Maximo Channel is added to the module');
reset role;  -- the tables themselves are read as their owner: no client reads them
select is(
  (select array[m.role::text, wm.is_admin::text, (select count(*) from wall_member_teams mt where mt.wall_member_id = wm.id)::text]
     from memberships m join wall_members wm on wm.membership_id = m.id
    where m.id = 'c0000000-0000-0000-0000-000000000003'),
  array['rep', 'false', '1'], 'he stays a rep, now on the Sales team of the module');
select is((select count(*) from wall_invitations where accepted_at is null), 0::bigint,
  'and nobody who is in at once leaves an invitation open');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_invite('kelcy@maximowood.com', null, '{}', false) $$,
  '23505', null, 'somebody already in the module is not invited again');

-- ── Teams and the admin's key ────────────────────────────────────────────────

select lives_ok(
  $$ select wall_member_set('c0000000-0000-0000-0000-000000000022',
       array[(select id from _t where k = 'design'), (select id from _t where k = 'marketing')], false) $$,
  'the admin puts somebody on two teams');
reset role;  -- the tables themselves are read as their owner: no client reads them
select is(
  (select array_agg(t.key order by t.key) from wall_member_teams mt
     join wall_teams t on t.id = mt.team_id
    where mt.wall_member_id = 'fa000000-0000-0000-0000-000000000022'),
  array['design', 'marketing'], 'and those are her teams');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_member_set('c0000000-0000-0000-0000-000000000022',
       array[(select id from _t where k = 'design')], true) $$,
  'takes her off one and makes her an admin of the module');
reset role;  -- the tables themselves are read as their owner: no client reads them
select is(
  (select array[is_admin::text, (select count(*) from wall_member_teams mt where mt.wall_member_id = wm.id)::text]
     from wall_members wm where id = 'fa000000-0000-0000-0000-000000000022'),
  array['true', '1'], 'and so she is');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_member_set('c0000000-0000-0000-0000-000000000002', '{}', false) $$,
  '23514', null, 'somebody who is not in the module has no teams to set');
select throws_ok(
  $$ select wall_member_set('c0000000-0000-0000-0000-000000000006', '{}', false) $$,
  '23514', null, 'nor has somebody of another organisation');
select throws_ok(
  $$ select wall_member_set('c0000000-0000-0000-0000-000000000022',
       array[(select id from _t where k = 'theirs')], true) $$,
  '23514', null, 'another organisation''s team is refused');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok($$ select wall_roster() $$, 'the new admin reads the roster');
select lives_ok(
  $$ select wall_member_set('c0000000-0000-0000-0000-000000000021', '{}', false) $$,
  'and takes the key from another admin');
select lives_ok(
  $$ select wall_member_set('c0000000-0000-0000-0000-000000000020', '{}', false) $$,
  'and from another');
-- Late Comer is an admin too; take her key, and Kelcy is the last.
select wall_member_set((select id from _m where k = 'late'), '{}', false);
select throws_ok(
  $$ select wall_member_set('c0000000-0000-0000-0000-000000000022', '{}', false) $$,
  '23514', null, 'the last admin of the module does not give up the key');
select lives_ok(
  $$ select wall_member_set('c0000000-0000-0000-0000-000000000020', '{}', true) $$,
  'she hands it back to Gabriela');

-- ── Out of the module ────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_member_remove('c0000000-0000-0000-0000-000000000023') $$,
  'the admin takes a wall-only person out');
reset role;  -- the tables themselves are read as their owner: no client reads them
select is(
  (select array[m.status::text, (select count(*) from wall_members wm where wm.membership_id = m.id)::text]
     from memberships m where m.id = 'c0000000-0000-0000-0000-000000000023'),
  array['suspended', '0'], 'he is out of the module, and signs in to nothing');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_member_remove('c0000000-0000-0000-0000-000000000004') $$,
  'and a rep');
reset role;  -- the tables themselves are read as their owner: no client reads them
select is(
  (select array[m.status::text, m.role::text, (select count(*) from wall_members wm where wm.membership_id = m.id)::text]
     from memberships m where m.id = 'c0000000-0000-0000-0000-000000000004'),
  array['active', 'rep', '0'], 'who is out of the module and a rep of Maximo Channel as before');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_member_remove('c0000000-0000-0000-0000-000000000020') $$,
  '23514', null, 'nobody takes themself out');
select throws_ok(
  $$ select wall_member_remove('c0000000-0000-0000-0000-000000000002') $$,
  '23514', null, 'and somebody who is not in the module is not taken out of it');
select is(
  (select wall_invite('david@installer.test', null, array[(select id from _t where k = 'installation')], false) ->> 'status'),
  'added', 'somebody taken out is invited back');
reset role;  -- the tables themselves are read as their owner: no client reads them
select is(
  (select array[m.status::text, (select count(*) from wall_members wm where wm.membership_id = m.id)::text]
     from memberships m where m.id = 'c0000000-0000-0000-0000-000000000023'),
  array['active', '1'], 'and is in again');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');

-- ── An invitation taken back ─────────────────────────────────────────────────

select wall_invite('typo@example.com', 'Typo', '{}', false);
select lives_ok(
  $$ select wall_invitation_cancel((select (i ->> 'id')::uuid
         from jsonb_array_elements(wall_roster() -> 'invitations') i where i ->> 'email' = 'typo@example.com')) $$,
  'an invitation is taken back');
select is(jsonb_array_length(wall_roster() -> 'invitations'), 0, 'and is gone from the roster');
select throws_ok(
  $$ select wall_invitation_cancel((select id from _m where k = 'taken_up')) $$,
  '23514', null, 'one that was already taken up is not');
reset role;
select tests.clear_auth();
insert into auth.users (id, email, email_confirmed_at)
values ('e5400000-0000-0000-0000-000000000004', 'typo@example.com', now());
insert into auth.identities (provider_id, user_id, provider, identity_data)
values ('g-typo', 'e5400000-0000-0000-0000-000000000004', 'google',
        '{"sub": "g-typo", "email": "typo@example.com", "email_verified": true}');
select is(
  (select count(*) from memberships where user_id = 'e5400000-0000-0000-0000-000000000004'),
  0::bigint, 'and whoever signs in with that address afterwards gets nothing');

-- ── An admin of Maximo Channel may too ───────────────────────────────────────

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok($$ select wall_roster() $$, 'an admin of Maximo Channel reads the roster');
select is(
  (select wall_invite('printer@example.com', 'The Printer', '{}', false) ->> 'status'),
  'invited', 'and invites');

-- ── What is left behind, and who may call ────────────────────────────────────

reset role;
select tests.clear_auth();
select is(
  (select array_agg(distinct kind order by kind) from wall_people_log),
  array['added', 'invitation_cancelled', 'invited', 'joined', 'removed', 'roles_set'],
  'every one of those left a line in the module''s people log');
select is(
  (select count(*) from wall_people_log where kind <> 'joined' and actor_id is null),
  0::bigint, 'each with who did it');
select is(
  has_function_privilege('anon', 'public.wall_invite(text, text, uuid[], boolean)', 'execute')
    or has_function_privilege('anon', 'public.wall_member_set(uuid, uuid[], boolean)', 'execute')
    or has_function_privilege('anon', 'public.wall_member_remove(uuid)', 'execute')
    or has_function_privilege('anon', 'public.wall_invitation_cancel(uuid)', 'execute')
    or has_function_privilege('anon', 'public.wall_roster()', 'execute')
    or has_function_privilege('authenticated', 'private.wall_invitation_accept(uuid, text)', 'execute'),
  false, 'a visitor who is not signed in calls none of them, and nobody calls the acceptance by hand');
select is(
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename in ('wall_invitations', 'wall_people_log')),
  0::bigint, 'and neither table is read or written by a client');

select * from finish();
rollback;
