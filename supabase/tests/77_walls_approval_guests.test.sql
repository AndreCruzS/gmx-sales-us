-- Display Walls · tests 77 (20261221100000_wall_approval_guests.sql).
--
-- THE APPROVAL PAGE AND WHO IS INVITED TO IT (11 Dec 2026): whoever has
-- Design & Rendering or Dealer Approval invites people to a project's approval
-- page, to answer or only to see. A guest has no session: the server enters
-- with the link's hash. A guest's answer is the round's answer, signed.
--
-- People: Gabriela (module admin), Kelcy (Design: step 2), Deon (Sales: the
-- team of Dealer Approval), David (Installation), Alex of the other organisation.

begin;
create extension if not exists pgtap with schema extensions;
select plan(52);

create temp table _w (k text primary key, id uuid);
grant select, insert on _w to authenticated, service_role;
create or replace function pg_temp.w() returns uuid language sql as $$ select id from _w where k = 'a' $$;
create or replace function pg_temp.three() returns text language sql as $$
  select string_agg(case status::text when 'completed' then 'C' when 'skipped' then 'S'
                                       when 'in_progress' then 'I' else '-' end, '' order by step_no)
    from public.wall_steps where wall_id = pg_temp.w() and step_no <= 4 $$;
create or replace function pg_temp.add(p_id uuid, p_kind text, p_name text) returns uuid language sql as $$
  select public.wall_file_add(p_id, pg_temp.w(), p_kind, null, p_name, 'image/png', 1000, 'png', false, null, null, null) $$;
create or replace function pg_temp.h(text) returns text language sql as $$ select encode(extensions.digest($1, 'sha256'), 'hex') $$;
create or replace function pg_temp.guest(p_email text) returns public.wall_approval_guests language sql security definer as $$
  select * from public.wall_approval_guests where wall_id = pg_temp.w() and email = p_email $$;

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _w values ('a', wall_create('d0000000-0000-0000-0000-000000000001'));
select wall_step_action(pg_temp.w(), 1, 'complete');
reset role;
insert into storage.objects (bucket_id, name)
select 'walls', '11111111-1111-1111-1111-111111111111/' || pg_temp.w() || '/' || i || '/original.png'
  from unnest(array['fd770000-0000-0000-0000-000000000001', 'fd770000-0000-0000-0000-000000000002',
                    'fd770000-0000-0000-0000-000000000003']::uuid[]) i;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select pg_temp.add('fd770000-0000-0000-0000-000000000001', 'rendering', 'Front wall.png');
select pg_temp.add('fd770000-0000-0000-0000-000000000002', 'drawing', 'Plan.png');
reset role;

-- ── Who invites ──────────────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_approval_guest_save(pg_temp.w(), '  Dana Whitfield ', ' Dana@Northgate.Example ', 'approver') $$,
  'whoever has Design & Rendering invites somebody to answer');
reset role;
select is(
  (select array[(pg_temp.guest('dana@northgate.example')).name, (pg_temp.guest('dana@northgate.example')).role,
                (pg_temp.guest('dana@northgate.example')).invited_by::text]),
  array['Dana Whitfield', 'approver', 'c0000000-0000-0000-0000-000000000022'],
  'kept trimmed, the address in small letters, with who invited');

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_approval_guest_save(pg_temp.w(), 'Marcus Lee', 'marcus@northgate.example', 'viewer') $$,
  'the team of Dealer Approval invites somebody who only sees');
reset role;

select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_approval_guest_save(pg_temp.w(), 'Nobody', 'nobody@example.com', 'viewer') $$,
  '42501', null, 'somebody with neither step invites nobody');
select is(
  (select count(*) from wall_approval_guests), 0::bigint,
  'the table is closed: nobody reads a row of it directly');
select is(
  (select array[(wall_approval_guests(pg_temp.w()) ->> 'can_manage'),
                jsonb_array_length(wall_approval_guests(pg_temp.w()) -> 'guests')::text]),
  array['false', '2'], 'but every member of the module sees who is invited');
select ok(
  not (wall_approval_guests(pg_temp.w()) -> 'guests' -> 0) ? 'token_hash',
  'never the link');
reset role;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_approval_guest_save(pg_temp.w(), 'X', 'not an address', 'viewer') $$,
  '23514', 'That is not an e-mail address', 'an address is an address');
select throws_ok(
  $$ select wall_approval_guest_save(pg_temp.w(), 'X', 'x@example.com', 'owner') $$,
  '23514', 'A person answers or only sees', 'there are two roles');
select throws_ok(
  $$ select wall_approval_guest_save(pg_temp.w(), '  ', 'x@example.com', 'viewer') $$,
  '23514', 'Give the person''s name', 'a guest has a name');
select lives_ok(
  $$ select wall_approval_guest_save(pg_temp.w(), 'Marcus A. Lee', 'MARCUS@northgate.example', 'viewer') $$,
  'the same address again changes the person');
reset role;
select is(
  (select array[count(*)::text, max(name)] from wall_approval_guests
    where wall_id = pg_temp.w() and email = 'marcus@northgate.example'),
  array['1', 'Marcus A. Lee'], 'one row per address per project');

select tests.authenticate_as('alex@acme.test', 'acme-test');
select throws_ok(
  $$ select wall_approval_guests(pg_temp.w()) $$, '42501', null, 'another organisation sees nobody');
select throws_ok(
  $$ select wall_approval_guest_save(pg_temp.w(), 'Spy', 'spy@example.com', 'approver') $$,
  '42501', null, 'and invites nobody');
select throws_ok(
  $$ select wall_approval_view(pg_temp.w()) $$, '42501', null, 'nor opens the page');
reset role;

-- ── The link ─────────────────────────────────────────────────────────────────

select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_approval_guest_link((pg_temp.guest('dana@northgate.example')).id, pg_temp.h('dana-1')) $$,
  '42501', null, 'a link is made only by who may invite');
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_approval_guest_link((pg_temp.guest('dana@northgate.example')).id, 'dana-1') $$,
  '23514', 'A link is kept as its sha-256', 'the database is never handed the link itself');
select is(
  wall_approval_guest_link((pg_temp.guest('dana@northgate.example')).id, pg_temp.h('dana-1')) ->> 'email',
  'dana@northgate.example', 'the link is kept and the address answered');
select wall_approval_guest_link((pg_temp.guest('marcus@northgate.example')).id, pg_temp.h('marcus-1'));
select throws_ok(
  $$ select wall_approval_guest_peek(pg_temp.h('dana-1')) $$,
  '42501', null, 'a signed-in person does not enter by a link');
reset role;
select tests.clear_auth();
set role anon;
select throws_ok(
  $$ select wall_approval_guest_peek(pg_temp.h('dana-1')) $$,
  '42501', null, 'nor a stranger''s browser: only the server');
select throws_ok(
  $$ select wall_approval_guest_answer(pg_temp.h('dana-1'), 'approved', null) $$,
  '42501', null, 'the same for the answer');
reset role;

-- ── The page, before anything was sent ───────────────────────────────────────

select tests.clear_auth();
set role service_role;
select is(
  (select array[p -> 'guest' ->> 'name', p -> 'guest' ->> 'role', p ->> 'open',
                jsonb_array_length(p -> 'rounds')::text, p -> 'wall' ->> 'code' is not null]::text[]
     from wall_approval_guest_peek(pg_temp.h('dana-1')) p),
  array['Dana Whitfield', 'approver', 'false', '0', 'true'],
  'the link says who holds it and shows the project: nothing sent, nothing to answer');
select is(wall_approval_guest_peek(pg_temp.h('nobody')), null, 'an unknown link opens nothing');
select throws_ok(
  $$ select wall_approval_guest_answer(pg_temp.h('dana-1'), 'approved', null) $$,
  '23514', 'Only a step in progress takes the dealer''s answer',
  'a guest''s answer never starts Dealer Approval by itself');
reset role;
select ok((pg_temp.guest('dana@northgate.example')).last_seen_at is not null, 'opening the page is written down');

-- ── A round, and the guest's answer ──────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(wall_approval_send(pg_temp.w()), 1, 'Design sends round 1');
reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select is(
  (select array[p ->> 'can_record', (p -> 'rounds' -> 0 ? 'drawings')::text] from wall_approval_view(pg_temp.w()) p),
  array['true', 'false'],
  'whoever has Dealer Approval records the answer from the page; a round shows renderings, never the drawings');
reset role;

select tests.clear_auth();
set role service_role;
select is(
  (select array[p ->> 'open', p -> 'rounds' -> 0 ->> 'sent_name' is not null,
                jsonb_array_length(p -> 'rounds' -> 0 -> 'files')::text, (p ? 'can_record')::text]::text[]
     from wall_approval_guest_peek(pg_temp.h('dana-1')) p),
  array['true', 'true', '1', 'false'], 'now the page has the round and the answer is open');
select throws_ok(
  $$ select wall_approval_guest_answer(pg_temp.h('marcus-1'), 'approved', null) $$,
  '42501', 'This link is to see, not to answer', 'somebody who only sees does not answer');
select throws_ok(
  $$ select wall_approval_guest_answer(pg_temp.h('dana-1'), 'changes', '  ') $$,
  '23514', 'Say what the dealer asked to change', 'changes need words');
select is(
  wall_approval_guest_answer(pg_temp.h('dana-1'), 'changes', ' Counter facing the entrance ') ->> 'round',
  '1', 'the guest asks for changes on round 1');
reset role;
select is(
  (select array[answer, words, answered_name, coalesce(answered_by::text, '(nobody of the module)'),
                (answered_guest = (pg_temp.guest('dana@northgate.example')).id)::text]
     from wall_approval_rounds where wall_id = pg_temp.w() and round_no = 1),
  array['changes', 'Counter facing the entrance', 'Dana Whitfield', '(nobody of the module)', 'true'],
  'the round is answered in the guest''s name, with their words');
select is(pg_temp.three(), 'CI--', 'Design & Rendering is open again and Dealer Approval waits');
select is(
  (select array[params ->> 'guest', params ->> 'words', coalesce(actor_id::text, '(none)')] from wall_events
    where wall_id = pg_temp.w() and kind = 'approval_changes'),
  array['Dana Whitfield', 'Counter facing the entrance', '(none)'],
  'the history says a guest answered, by name');

select tests.clear_auth();
set role service_role;
select throws_ok(
  $$ select wall_approval_guest_answer(pg_temp.h('dana-1'), 'approved', null) $$,
  '23514', null, 'a second answer to the same round is refused');
select is(
  (wall_step_audience(pg_temp.w(), 2) -> 'ids') ? 'c0000000-0000-0000-0000-000000000022',
  true, 'the server learns who to tell: Design & Rendering''s people or team');
reset role;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(wall_approval_send(pg_temp.w()), 2, 'round 2 goes out');
reset role;
-- Rendering by rendering (the dealer approves image by image).
select tests.clear_auth();
set role service_role;
select throws_ok(
  $$ select wall_approval_guest_answer(pg_temp.h('dana-1'), 'approved', null,
       '[{"file_id": "fd770000-0000-0000-0000-000000000002", "decision": "approved"}]') $$,
  '23514', 'A decision is approved or changes, on a rendering of this round',
  'a decision is only about a rendering the round sent');
select throws_ok(
  $$ select wall_approval_guest_answer(pg_temp.h('dana-1'), 'approved', null,
       '[{"file_id": "fd770000-0000-0000-0000-000000000001", "decision": "maybe"}]') $$,
  '23514', null, 'and is approved or changes');
select throws_ok(
  $$ select wall_approval_guest_answer(pg_temp.h('dana-1'), 'approved', null,
       '[{"file_id": "fd770000-0000-0000-0000-000000000001", "decision": "changes", "note": "Darker"}]') $$,
  '23514', 'A round with a rendering to change is not approved',
  'a round with a rendering to change is not approved');
select is(
  wall_approval_guest_answer(pg_temp.h('dana-1'), 'approved', 'Front wall.png (approved): Love it',
    '[{"file_id": "fd770000-0000-0000-0000-000000000001", "decision": "approved", "note": " Love it "}]') ->> 'round',
  '2', 'the guest approves round 2, rendering by rendering');
reset role;
select is(
  (select decisions from wall_approval_rounds where wall_id = pg_temp.w() and round_no = 2),
  '[{"file_id": "fd770000-0000-0000-0000-000000000001", "decision": "approved", "note": "Love it"}]'::jsonb,
  'the round keeps what was said of each rendering');
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_approval_answer_each(pg_temp.w(), 'approved', null, '[]') $$,
  '42501', 'This step is with somebody else', 'on the team, only whoever has Dealer Approval answers so');
reset role;
select is(pg_temp.three(), 'CCCI', 'Dealer Approval is closed and the next step starts');
select is(
  (select array[answer, answered_name] from wall_approval_rounds where wall_id = pg_temp.w() and round_no = 2),
  array['approved', 'Dana Whitfield'], 'approved, signed');

select tests.authenticate_as('david@installer.test', 'gmx-us');
select is(
  (select array[p -> 'rounds' -> 1 ->> 'answered_name', p -> 'rounds' -> 1 ->> 'answered_by_guest', p ->> 'open',
                p ->> 'can_record']
     from wall_approval_view(pg_temp.w()) p),
  array['Dana Whitfield', 'true', 'false', 'false'], 'the team opens the same page, and sees who answered');
select is(
  wall_approval_guests(pg_temp.w()) -> 'rounds' -> 0 ->> 'answered_name', 'Dana Whitfield',
  'and the rounds on its screens carry the guest''s name');
reset role;

-- ── Removing ─────────────────────────────────────────────────────────────────

select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_approval_guest_remove((pg_temp.guest('dana@northgate.example')).id) $$,
  '42501', null, 'only who may invite removes');
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_approval_guest_remove((pg_temp.guest('dana@northgate.example')).id) $$, 'Design removes the guest');
reset role;
select tests.clear_auth();
set role service_role;
select is(wall_approval_guest_peek(pg_temp.h('dana-1')), null, 'the link dies at once');
reset role;
select is(
  (select array[(removed_at is not null)::text, (token_hash is null)::text, name] from wall_approval_guests
    where wall_id = pg_temp.w() and email = 'dana@northgate.example'),
  array['true', 'true', 'Dana Whitfield'], 'the row stays, for the answers it signed');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select wall_approval_guest_save(pg_temp.w(), 'Dana Whitfield', 'dana@northgate.example', 'approver');
reset role;
select is(
  (select array[(removed_at is null)::text, (token_hash is null)::text] from wall_approval_guests
    where wall_id = pg_temp.w() and email = 'dana@northgate.example'),
  array['true', 'true'], 'invited again, the person is back and needs a fresh link');

select * from finish();
rollback;
