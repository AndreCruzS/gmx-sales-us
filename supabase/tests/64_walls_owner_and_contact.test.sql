-- Display Walls · tests 64 (20261208210000_wall_people_flow.sql).
--
-- A PROJECT HAS AN OWNER, NOT A SALES REP. A display wall is a sample that
-- whoever asks for it coordinates; the dealer's rep has no part in it. The
-- owner is chosen when the project is started (the person starting it, unless
-- another is named), is somebody of the module, and is the first person with
-- step 1.
--
-- WHOEVER ASKS FOR WALLS STARTS HER OWN. Step 1's team finds every account of
-- the organisation and may add a yard, whatever the person may see in the
-- rest of Maximo Channel — which, for somebody who is only in Display Walls,
-- is nothing.
--
-- THE STORE'S POINT OF CONTACT is written with the project: a name, a phone,
-- an e-mail and the store's address.
--
-- People: Gabriela (module admin), Kelcy (only in Display Walls; put on step
-- 1's team here), David (only in Display Walls, Installation), Deon (a rep on
-- step 1's team), Bianca (in the module, on no team), TJ and …03 (outside it).

begin;
create extension if not exists pgtap with schema extensions;
select plan(42);

create temp table _w (k text primary key, id uuid);
grant select, insert on _w to authenticated;
create temp table _k (k text primary key, v text);
grant select, insert on _k to authenticated;
create or replace function pg_temp.w(text) returns uuid language sql as $$ select id from _w where k = $1 $$;
create or replace function pg_temp.k(text) returns text language sql as $$ select v from _k where k = $1 $$;
create or replace function pg_temp.people(p_wall uuid, p_step int) returns text language sql as $$
  select coalesce(string_agg(right(membership_id::text, 2) || ':' || (told_at is not null)::text, ' '
                             order by membership_id::text), '')
    from public.wall_step_people
   where wall_id = p_wall and step_no = p_step and removed_at is null $$;

-- A region of its own, kept by TJ: nothing Kelcy could see in Maximo Channel.
insert into territories (id, org_id, name) values
  ('fe000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Atolls');
insert into territory_states (org_id, state, territory_id) values
  ('11111111-1111-1111-1111-111111111111', 'HI', 'fe000000-0000-0000-0000-000000000001');
insert into accounts (id, org_id, name, account_type, address, city, state, territory_id, owner_id, lead_source)
select v.id, '11111111-1111-1111-1111-111111111111', v.name, 'DEALER', v.address, 'Hilo', 'HI',
       'fe000000-0000-0000-0000-000000000001', m.id, 'EXISTING_RELATIONSHIP'
  from (values ('fe000000-0000-0000-0000-0000000000a1'::uuid, 'Atoll Yard One', '9 Harbor Rd'),
               ('fe000000-0000-0000-0000-0000000000a2'::uuid, 'Atoll Yard Two', null)) v(id, name, address),
       public.memberships m join public.users u on u.id = m.user_id
 where u.email = 'tj@gmxgroup.com' and m.org_id = '11111111-1111-1111-1111-111111111111';
insert into _k select 'tj', m.id::text from public.memberships m join public.users u on u.id = m.user_id
 where u.email = 'tj@gmxgroup.com' and m.org_id = '11111111-1111-1111-1111-111111111111';
insert into _k select 'accounts', count(*)::text from accounts;

-- Kelcy asks for walls: Gabriela puts her on step 1's team.
insert into wall_member_teams (org_id, wall_member_id, team_id)
select '11111111-1111-1111-1111-111111111111', 'fa000000-0000-0000-0000-000000000022', d.team_id
  from wall_step_definitions d
 where d.org_id = '11111111-1111-1111-1111-111111111111' and d.step_no = 1;

-- ── Whoever asks for walls starts her own ────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select string_agg(name, ', ' order by name) from wall_account_search('Atoll Yard')),
  'Atoll Yard One, Atoll Yard Two',
  'on step 1''s team, somebody who is only in Display Walls finds accounts she keeps none of');
select is(
  (select string_agg(coalesce(address, 'none'), ', ' order by name) from wall_account_search('Atoll Yard')),
  '9 Harbor Rd, none', 'with the account''s own street, for the store''s address to start from');
insert into _k select 'kona', wall_account_add('Atoll Lumber Kona', 'Kona', 'hi')::text;
select is(
  (select array[j ->> 'status', j ->> 'name', j ->> 'region', j ->> 'owner_id']
     from (select pg_temp.k('kona')::jsonb as j) x),
  array['created', 'Atoll Lumber Kona', 'Atolls', pg_temp.k('tj')],
  'and adds a yard, which goes to the region''s keeper since she keeps no accounts');
select is(
  (select j ->> 'status' || '/' || (j ->> 'id') from (select wall_account_add('ATOLL yard, one', 'x', 'HI') as j) x),
  'existing/fe000000-0000-0000-0000-0000000000a1',
  'a name already in Accounts is that account, though she could not see it before');
insert into _w select 'k', wall_create('fe000000-0000-0000-0000-0000000000a1');
reset role;
select is((select count(*) from accounts), pg_temp.k('accounts')::bigint + 1, 'one account was made, not two');
select is(
  (select owner_id::text || '/' || created_by::text from walls where id = pg_temp.w('k')),
  'c0000000-0000-0000-0000-000000000022/c0000000-0000-0000-0000-000000000022',
  'she starts the project and, naming nobody, is its owner');
select is(pg_temp.people(pg_temp.w('k'), 1), '22:true',
  'the owner is with step 1, and is not owed an e-mail about her own project');
select is(
  (select sales_rep_id::text from walls where id = pg_temp.w('k')), pg_temp.k('tj'),
  'the account''s keeper is still written down, for nobody to see');

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_create('fe000000-0000-0000-0000-0000000000a1') $$,
  '42501', null, 'somebody in the module but not on step 1''s team still starts nothing');
select throws_ok(
  $$ select * from wall_account_search('Atoll') $$,
  '42501', null, 'and searches no accounts');
reset role;

-- ── The owner and the point of contact, when the project is started ──────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _w select 'g', wall_create('fe000000-0000-0000-0000-0000000000a2',
  'c0000000-0000-0000-0000-000000000004', false, null, 'Wall',
  '{"contact_name": "  Sam Hill ", "contact_phone": "808 555 0100", "contact_email": "sam@atoll.test",
    "store_street": "12 Front St", "store_city": "Hilo", "store_state": "HI", "store_zip": "96720"}');
select throws_ok(
  $$ select wall_create('fe000000-0000-0000-0000-0000000000a2', 'c0000000-0000-0000-0000-000000000003') $$,
  '23514', null, 'the owner is somebody of the module');
select throws_ok(
  $$ select wall_create('fe000000-0000-0000-0000-0000000000a2', null, false, null, null,
       '{"contact_fax": "none"}') $$,
  '23514', null, 'and the point of contact has the fields it has');
reset role;
select is(
  (select array[owner_id::text, contact_name, contact_phone, contact_email,
                store_street, store_city, store_state, store_zip]
     from walls where id = pg_temp.w('g')),
  array['c0000000-0000-0000-0000-000000000004', 'Sam Hill', '808 555 0100', 'sam@atoll.test',
        '12 Front St', 'Hilo', 'HI', '96720'],
  'an admin starts a project for Deon, with the store''s contact and address, tidied');
select is(pg_temp.people(pg_temp.w('g'), 1), '04:false',
  'Deon is with step 1 and is owed the e-mail that says so');
select ok(not has_function_privilege('anon',
  'public.wall_create(uuid, uuid, boolean, date, text, jsonb)', 'execute'), 'nobody signed out starts a project');

-- ── The general fields are step 1's ──────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_people_set(pg_temp.w('g'), 1, array['c0000000-0000-0000-0000-000000000004',
  'c0000000-0000-0000-0000-000000000023']::uuid[]);
select wall_step_people_set(pg_temp.w('g'), 3, array['c0000000-0000-0000-0000-000000000001']::uuid[]);
reset role;

select tests.authenticate_as('david@installer.test', 'gmx-us');
select lives_ok(
  $$ select wall_update(pg_temp.w('g'), '{"contact_phone": " 808 555 0199 ", "store_zip": ""}') $$,
  'somebody with step 1 corrects the point of contact');
select throws_ok(
  $$ select wall_update(pg_temp.w('k'), '{"contact_phone": "808 555 0199"}') $$,
  '42501', null, 'not on a project where he is not with it');
reset role;
select is(
  (select contact_phone || '/' || coalesce(store_zip, 'none') from walls where id = pg_temp.w('g')),
  '808 555 0199/none', 'what he wrote is kept tidy, and an emptied field is empty');
select is(
  (select count(*) from wall_events where wall_id = pg_temp.w('g') and kind = 'field_changed'
      and params ->> 'field' in ('contact_phone', 'store_zip')),
  2::bigint, 'each change is in the history');

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_update(pg_temp.w('g'), '{"contact_name": "Me"}') $$,
  '42501', null, 'somebody with step 3 does not write step 1''s fields');
reset role;

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_update(pg_temp.w('g'), '{"sales_rep_id": "c0000000-0000-0000-0000-000000000004"}') $$,
  '23514', null, 'a project has no sales rep to change any more');

-- ── Changing the owner ───────────────────────────────────────────────────────

select throws_ok(
  $$ select wall_update(pg_temp.w('g'), '{"owner_id": "c0000000-0000-0000-0000-000000000003"}') $$,
  '23514', null, 'a new owner is somebody of the module too');
select lives_ok(
  $$ select wall_update(pg_temp.w('g'), '{"owner_id": "c0000000-0000-0000-0000-000000000022"}') $$,
  'an admin hands the project to Kelcy');
reset role;
select is(pg_temp.people(pg_temp.w('g'), 1), '04:false 22:false 23:false',
  'Kelcy joins step 1, owed her e-mail; Deon is not taken off');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_action(pg_temp.w('g'), 1, 'complete');
select wall_update(pg_temp.w('g'), '{"owner_id": "c0000000-0000-0000-0000-000000000001"}');
reset role;
select is(pg_temp.people(pg_temp.w('g'), 1), '04:false 22:false 23:false',
  'once step 1 is closed a new owner is not put on it');
select is((select owner_id::text from walls where id = pg_temp.w('g')),
  'c0000000-0000-0000-0000-000000000001', 'but is the owner');

-- ── What the list reads ──────────────────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_people_set(pg_temp.w('g'), 2, array['c0000000-0000-0000-0000-000000000020',
  'c0000000-0000-0000-0000-000000000023']::uuid[]);
-- Kelcy owned the project for a moment and so joined Dealer Approval (the flow
-- of 8 Dec: the owner talks to the dealer). It is given to the owner alone.
select wall_step_people_set(pg_temp.w('g'), 3, array['c0000000-0000-0000-0000-000000000001']::uuid[]);
select is(
  (select owner_id::text from wall_board() where id = pg_temp.w('g')),
  'c0000000-0000-0000-0000-000000000001', 'the list carries the owner');
select is(
  (select (select string_agg(right(p, 2), ',' order by p) from jsonb_array_elements_text(current_people) p)
     from wall_board() where id = pg_temp.w('g')),
  '20,23', 'and everybody with the step the project stands on');
select is(
  (select jsonb_array_length(current_people) from wall_board() where id = pg_temp.w('k')),
  1, 'one person where there is one');
select is(
  (select string_agg(right(id::text, 4) || ':' || with_me::text, ' ' order by code) from wall_board()
    where id in (pg_temp.w('k'), pg_temp.w('g'))),
  right(pg_temp.w('k')::text, 4) || ':false ' || right(pg_temp.w('g')::text, 4) || ':true',
  'for Gabriela, "with me" is the project where she is with an open step');
select throws_ok($$ select sales_rep_id from wall_board() $$, '42703', null, 'the list has no sales rep');
select throws_ok($$ select current_assignee_id from wall_board() $$, '42703', null, 'nor a single assignee');
reset role;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select string_agg(right(id::text, 4) || ':' || with_me::text, ' ' order by code) from wall_board()
    where id in (pg_temp.w('k'), pg_temp.w('g'))),
  right(pg_temp.w('k')::text, 4) || ':true ' || right(pg_temp.w('g')::text, 4) || ':false',
  'for Kelcy it is her own; a step that is closed does not count');
reset role;

-- The last change: the newest of the history and the comments.
update wall_events set created_at = now() - interval '2 days' where wall_id = pg_temp.w('k');
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select last_change_at from wall_board() where id = pg_temp.w('k')),
  now() - interval '2 days', 'a project last moved when its history last did');
insert into wall_comments (org_id, wall_id, author_id, body)
values ('11111111-1111-1111-1111-111111111111', pg_temp.w('k'), 'c0000000-0000-0000-0000-000000000022', 'Any news?');
select is(
  (select last_change_at from wall_board() where id = pg_temp.w('k')),
  now(), 'or when somebody last wrote a comment on it');

-- ── What the page reads ──────────────────────────────────────────────────────

select is(
  (select array[w ->> 'contact_name', w ->> 'contact_email', w ->> 'store_street', w ->> 'store_city',
                w ->> 'store_state', w ->> 'owner_id']
     from (select wall_detail(pg_temp.w('g')) -> 'wall' as w) x),
  array['Sam Hill', 'sam@atoll.test', '12 Front St', 'Hilo', 'HI', 'c0000000-0000-0000-0000-000000000001'],
  'the project says its point of contact and its owner');
select ok(not (wall_detail(pg_temp.w('g')) -> 'wall' ? 'sales_rep_id'), 'and no sales rep');
select is(wall_detail(pg_temp.w('g')) -> 'wall' ->> 'account_address', null,
  'the account''s own address is still there to start from: none on this one');
select is(wall_detail(pg_temp.w('k')) -> 'wall' ->> 'account_address', '9 Harbor Rd',
  'and the one it has on the other');
reset role;

-- ── Rights that did not move ─────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_update(pg_temp.w('k'), '{"priority": true}') $$,
  '42501', null, 'priority is still the admins''');
select throws_ok(
  $$ select wall_create('fe000000-0000-0000-0000-0000000000a1', null, true) $$,
  '42501', null, 'at creation too');
select throws_ok(
  $$ select wall_create('dddddddd-0000-0000-0000-000000000099') $$,
  '42501', null, 'an account that is not there is not found');
reset role;

select tests.clear_auth();
select * from finish();
rollback;
