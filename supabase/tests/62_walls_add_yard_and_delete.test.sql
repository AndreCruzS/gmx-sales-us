-- Display Walls · tests 56 (20261208200000_wall_add_yard_and_delete.sql).
--
-- THE YARD THAT IS NOT IN ACCOUNTS YET. A project is still started on an
-- account; whoever starts it may now add the yard there and then, when the
-- search does not find it. A name already in Accounts, however it was typed,
-- is that account and no second one. The new account is a dealer, placed in
-- its region by its address and given to that region's owner (to the person
-- themself, when they already keep accounts in the app).
--
-- A PROJECT DELETED FOR GOOD. A module admin deletes a project by its code:
-- its steps, files, comments and history go with it, the bucket's paths are
-- handed back to be emptied, a line says who deleted what, and the number is
-- never given again.
--
-- People: Gabriela (module admin, wall-only), Kelcy (wall-only, Design), Deon
-- (rep, on the Sales team), Bianca (the organisation's admin, not the
-- module's), TJ (a rep outside the module).

begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

create temp table _k (k text primary key, v text);
grant select, insert on _k to authenticated, service_role;
create or replace function pg_temp.k(text) returns text language sql as $$ select v from _k where k = $1 $$;
create or replace function pg_temp.who(text) returns uuid language sql as $$
  select m.id from public.memberships m join public.users u on u.id = m.user_id
   where u.email = $1 and m.org_id = '11111111-1111-1111-1111-111111111111' $$;

-- A region of its own, so what the seed holds elsewhere changes nothing here:
-- Hawaii, placed by state, where TJ keeps two accounts and Bianca one.
insert into territories (id, org_id, name) values
  ('fd000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Islands'),
  ('fd000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Far Islands');
insert into territory_states (org_id, state, territory_id) values
  ('11111111-1111-1111-1111-111111111111', 'HI', 'fd000000-0000-0000-0000-000000000001');
insert into accounts (org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('11111111-1111-1111-1111-111111111111', 'Island Yard One', 'DEALER', 'Honolulu', 'HI',
   'fd000000-0000-0000-0000-000000000001', pg_temp.who('tj@gmxgroup.com'), 'EXISTING_RELATIONSHIP'),
  ('11111111-1111-1111-1111-111111111111', 'Island Yard Two', 'DEALER', 'Honolulu', 'HI',
   'fd000000-0000-0000-0000-000000000001', pg_temp.who('tj@gmxgroup.com'), 'EXISTING_RELATIONSHIP'),
  ('11111111-1111-1111-1111-111111111111', 'Island Yard Three', 'DEALER', 'Honolulu', 'HI',
   'fd000000-0000-0000-0000-000000000001', pg_temp.who('bianca@gmxgroup.com'), 'EXISTING_RELATIONSHIP');
insert into _k select 'accounts', count(*)::text from accounts;
insert into _k values
  ('tj', pg_temp.who('tj@gmxgroup.com')::text), ('bianca', pg_temp.who('bianca@gmxgroup.com')::text),
  ('deon', pg_temp.who('deon@gmxgroup.com')::text), ('gabriela', pg_temp.who('gabriela.sousa@gmxgroup.com')::text);

-- ── Who may add a yard ───────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_account_add('Aloha Lumber Hilo', 'Hilo', 'HI') $$,
  '42501', null, 'somebody who does not start projects adds no yard');
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_account_add('Aloha Lumber Hilo', 'Hilo', 'HI') $$,
  '42501', null, 'nor does the organisation''s admin from here, who is not the module''s');
reset role;
select ok(not has_function_privilege('anon', 'public.wall_account_add(text, text, text)', 'execute'),
  'nobody signed out calls it');

-- ── What a yard needs ────────────────────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_account_add(' A ', 'Hilo', 'HI') $$,
  '23514', null, 'a name of one letter is not a name');
select throws_ok(
  $$ select wall_account_add('Aloha Lumber Hilo', '  ', 'HI') $$,
  '23514', null, 'the town is asked for');
select throws_ok(
  $$ select wall_account_add('Aloha Lumber Hilo', 'Hilo', 'ZZ') $$,
  '23514', null, 'and a state that is one');

-- ── A module admin adds it ───────────────────────────────────────────────────

insert into _k select 'aloha', wall_account_add('  Aloha   Lumber Hilo ', ' Hilo ', 'hi')::text;
select is(
  (select array[j ->> 'status', j ->> 'name', j ->> 'city', j ->> 'state', j ->> 'region', j ->> 'parent_name']
     from (select pg_temp.k('aloha')::jsonb as j) x),
  array['created', 'Aloha Lumber Hilo', 'Hilo', 'HI', 'Islands', null],
  'the yard is created, tidied, and comes back as a search would give it');
reset role;
select is(
  (select array[a.account_type::text, a.city, a.state, a.territory_id::text, a.owner_id::text, a.lead_source::text]
     from accounts a where a.id = (pg_temp.k('aloha')::jsonb ->> 'id')::uuid),
  array['DEALER', 'Hilo', 'HI', 'fd000000-0000-0000-0000-000000000001',
        pg_temp.k('tj'), 'EXISTING_RELATIONSHIP'],
  'a dealer, in its state''s region, given to whoever keeps most of that region');
select is(
  (pg_temp.k('aloha')::jsonb ->> 'owner_id'), pg_temp.k('tj'),
  'and the answer names that owner, who becomes the project''s rep');
select matches(
  (select a.source_detail from accounts a where a.id = (pg_temp.k('aloha')::jsonb ->> 'id')::uuid),
  '^Added from Display Walls by Gabriela Sousa on \d{4}-\d{2}-\d{2}$',
  'the account says where it came from');

-- ── A name already there is that account ─────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _k select 'again', wall_account_add('aloha lumber, HILO', 'Somewhere Else', 'NY')::text;
select is(
  (select array[j ->> 'status', j ->> 'id', j ->> 'city', j ->> 'state']
     from (select pg_temp.k('again')::jsonb as j) x),
  array['existing', pg_temp.k('aloha')::jsonb ->> 'id', 'Hilo', 'HI'],
  'the same name typed another way is the account already there, as it is');
reset role;
select is((select count(*) from accounts), pg_temp.k('accounts')::bigint + 1, 'and no second account was made');

-- ── Placed by town where the state is placed town by town ────────────────────

insert into territory_cities (org_id, state, city, territory_id) values
  ('11111111-1111-1111-1111-111111111111', 'HI', 'Kona', 'fd000000-0000-0000-0000-000000000002');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _k select 'kona', wall_account_add('Kona Yard Kona', 'kona', 'HI')::text;
insert into _k select 'maui', wall_account_add('Maui Yard Lahaina', 'Lahaina', 'HI')::text;
select is((pg_temp.k('kona')::jsonb ->> 'region'), 'Far Islands', 'a town on the map lands in its own region');
select is((pg_temp.k('maui')::jsonb -> 'region'), 'null'::jsonb,
  'a town that is not on it lands in none: nothing is guessed');
select is((pg_temp.k('maui')::jsonb ->> 'owner_id'), pg_temp.k('bianca'),
  'and stays with the house: the admin who keeps the most accounts');

-- ── The project starts on it ─────────────────────────────────────────────────

select ok(
  exists (select 1 from wall_account_search('aloha') s where s.id = (pg_temp.k('aloha')::jsonb ->> 'id')::uuid),
  'the search finds the new yard from now on');
insert into _k select 'wall_new', wall_create((pg_temp.k('aloha')::jsonb ->> 'id')::uuid)::text;
reset role;
select is(
  (select array[w.account_id::text, w.sales_rep_id::text] from walls w where w.id = pg_temp.k('wall_new')::uuid),
  array[pg_temp.k('aloha')::jsonb ->> 'id', pg_temp.k('tj')],
  'a project starts on it; the account''s keeper is still written down, unseen');

-- ── A rep on the Sales team: as the app's own form does ──────────────────────

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
insert into _k select 'reno', wall_account_add('Deon Yard Reno', 'Reno', 'NV')::text;
select is(
  (select array[j ->> 'status', j ->> 'owner_id'] from (select pg_temp.k('reno')::jsonb as j) x),
  array['created', pg_temp.k('deon')],
  'a rep who starts projects adds a yard, and keeps it, as in Accounts');
select lives_ok(
  $$ select wall_create((pg_temp.k('reno')::jsonb ->> 'id')::uuid) $$,
  'and starts the project on it');
select is(
  (select wall_account_add('Island Yard One', 'Honolulu', 'HI') ->> 'status'),
  'existing', 'a yard another rep keeps is that account for him too: step 1''s team starts on any (8 Dec)');
reset role;

-- ── Deleting: who, and how sure ──────────────────────────────────────────────

-- A project of this test's own on the seed's Ganahl Anaheim, with a document
-- of three objects and a comment beside its history.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _k select 'del', wall_create('d0000000-0000-0000-0000-000000000001')::text;
reset role;
insert into wall_documents (id, org_id, wall_id) values
  ('fc000000-0000-0000-0000-0000000000d1', '11111111-1111-1111-1111-111111111111', pg_temp.k('del')::uuid);
insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, view_path, thumb_path,
                        file_name, mime_type, size_bytes)
values ('fc000000-0000-0000-0000-0000000000d1', '11111111-1111-1111-1111-111111111111',
        pg_temp.k('del')::uuid, 'rendering', 'fc000000-0000-0000-0000-0000000000d1',
        'o/w/d1/original.png', 'o/w/d1/view.jpg', 'o/w/d1/thumb.jpg', 'r.png', 'image/png', 10);
insert into wall_comments (org_id, wall_id, author_id, body) values
  ('11111111-1111-1111-1111-111111111111', pg_temp.k('del')::uuid, pg_temp.k('gabriela')::uuid, 'A test, to be deleted.');
insert into _k select 'code', code from walls where id = pg_temp.k('del')::uuid;
insert into _k select 'events', count(*)::text from wall_events where wall_id = pg_temp.k('del')::uuid;

select is(
  (select count(*) from pg_constraint
    where contype = 'f' and confrelid = 'public.walls'::regclass and confdeltype <> 'c'),
  0::bigint, 'everything that hangs on a project goes with it');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_delete(pg_temp.k('del')::uuid, pg_temp.k('code')) $$,
  '42501', null, 'somebody on a team deletes no project');
reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_delete(pg_temp.k('del')::uuid, pg_temp.k('code')) $$,
  '42501', null, 'nor the rep whose project it is');
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_delete(pg_temp.k('del')::uuid, pg_temp.k('code')) $$,
  '42501', null, 'nor the organisation''s admin, who is not the module''s');
reset role;
select ok(not has_function_privilege('anon', 'public.wall_delete(uuid, text)', 'execute'),
  'nobody signed out calls it');

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_delete(pg_temp.k('del')::uuid, 'DW-000') $$,
  '23514', null, 'the admin who types another code deletes nothing');
select throws_ok(
  $$ select wall_delete(pg_temp.k('del')::uuid, '') $$,
  '23514', null, 'nor the one who types none');
select throws_ok(
  $$ select wall_delete('fb000000-0000-0000-0000-0000000000a4', 'DW-000') $$,
  '42501', null, 'another organisation''s project is not there to delete');

-- ── Deleted for good ─────────────────────────────────────────────────────────

insert into _k select 'paths', array_to_string(
  array(select unnest(wall_delete(pg_temp.k('del')::uuid, '  ' || lower(pg_temp.k('code')) || ' ')) order by 1), '|');
select is(pg_temp.k('paths'), 'o/w/d1/original.png|o/w/d1/thumb.jpg|o/w/d1/view.jpg',
  'the admin who types its code deletes it, and is handed the objects to take out of the bucket');
select is((select count(*) from wall_board(true) b where b.id = pg_temp.k('del')::uuid), 0::bigint,
  'the board has it no more, archived or not');
select is((select count(*) from wall_deletions), 0::bigint, 'the admin reads no line of the deletions in the table');
reset role;
select is(
  (select array[
     (select count(*) from walls where id = pg_temp.k('del')::uuid),
     (select count(*) from wall_steps where wall_id = pg_temp.k('del')::uuid),
     (select count(*) from wall_events where wall_id = pg_temp.k('del')::uuid),
     (select count(*) from wall_comments where wall_id = pg_temp.k('del')::uuid),
     (select count(*) from wall_files where wall_id = pg_temp.k('del')::uuid),
     (select count(*) from wall_documents where wall_id = pg_temp.k('del')::uuid)]),
  array[0, 0, 0, 0, 0, 0]::bigint[],
  'the project, its steps, history, comments and documents are gone');
select ok(not private.wall_object_in_use('o/w/d1/original.png'), 'so its objects are free to be removed');
select is(
  (select array[d.wall_id::text, d.code, d.account_name, d.account_id::text, d.deleted_by::text,
                d.counts ->> 'documents', d.counts ->> 'comments', d.counts ->> 'events',
                array_length(d.paths, 1)::text]
     from wall_deletions d),
  array[pg_temp.k('del'), pg_temp.k('code'), 'Ganahl Anaheim',
        'd0000000-0000-0000-0000-000000000001', pg_temp.k('gabriela'),
        '1', '1', pg_temp.k('events'), '3'],
  'one line says what was deleted, by whom, and what it held');
select is(
  (select count(*) from accounts where id = 'd0000000-0000-0000-0000-000000000001'), 1::bigint,
  'the account it stood on is untouched');

-- ── The number is never given again; any project can go ──────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _k select 'wall_next', wall_create('d0000000-0000-0000-0000-000000000001')::text;
select isnt(
  (select b.code from wall_board(true) b where b.id = pg_temp.k('wall_next')::uuid), pg_temp.k('code'),
  'the next project takes a new number, not the deleted one');
select lives_ok(
  $$ select wall_delete('fb000000-0000-0000-0000-0000000000a3',
       (select b.code from wall_board(true) b where b.id = 'fb000000-0000-0000-0000-0000000000a3')) $$,
  'a finished project is deleted the same way');
select lives_ok(
  $$ select wall_update(pg_temp.k('wall_next')::uuid, '{"archived": true}'::jsonb) $$,
  'a project is archived');
select lives_ok(
  $$ select wall_delete(pg_temp.k('wall_next')::uuid,
       (select b.code from wall_board(true) b where b.id = pg_temp.k('wall_next')::uuid)) $$,
  'and an archived one too');
select throws_ok(
  $$ select wall_delete(pg_temp.k('wall_next')::uuid, 'DW-000') $$,
  '42501', null, 'what is gone is not deleted twice');
reset role;
select is((select count(*) from wall_deletions), 3::bigint, 'each one left its line');
select is(
  (select count(*) from wall_deletions d where d.deleted_at > now() - interval '1 minute'
      and d.org_id = '11111111-1111-1111-1111-111111111111'),
  3::bigint, 'dated and in its organisation');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.wall_deletions'::regclass)
  and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'wall_deletions'),
  'the deletions are closed to every reader but the database''s own functions');

select * from finish();
rollback;
