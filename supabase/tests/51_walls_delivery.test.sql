-- Display Walls · tests 51 (20261205140000_wall_delivery.sql).
--
-- Shipping & Delivery keeps where the pallet goes and how it travels: one row
-- a wall, written field by field by the Logistics team (or a module admin),
-- every change a line in the history. The distributor is a BRANCH picked from
-- a list; that list is names only, and is handed only to who may write the
-- step — a person who sees nothing else of Maximo Channel gets a name list,
-- no figures.
--
-- People: Gabriela (module admin, Logistics), Kelcy (wall-only, Design), TJ
-- (rep, not in the module). Walls: a1 open, a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- A branch of this organisation, and how it should read. Written down here,
-- before anybody signs in: a person who sees only Display Walls cannot read
-- the branches' table itself.
create temp table _b (k text primary key, id uuid, label text);
grant select on _b to authenticated;
insert into _b
select 'mine', b.id, a.name || ' · ' || b.name || coalesce(', ' || b.city, '')
  from distributor_branches b join accounts a on a.id = b.distributor_id
 where b.org_id = '11111111-1111-1111-1111-111111111111' order by b.name limit 1;
insert into distributor_branches (id, org_id, distributor_id, name, city, state)
select 'bb000000-0000-0000-0000-0000000000f2', '22222222-2222-2222-2222-222222222222', a.id, 'Other Branch', 'Reno', 'NV'
  from accounts a where a.org_id = '22222222-2222-2222-2222-222222222222' limit 1;

delete from wall_deliveries where wall_id = 'fb000000-0000-0000-0000-0000000000a1';
delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'delivery_changed';

-- ── Writing it, field by field ───────────────────────────────────────────────

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'delivery'),
  'null'::jsonb, 'nothing is said of a delivery until somebody says it');
select lives_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a1',
       '{"recipient": " Ganahl Anaheim ", "street": "1220 E Ball Rd", "city": "Anaheim", "state": "CA", "zip": "92805"}') $$,
  'Logistics writes where the pallet goes');
select is(
  (select array[recipient, street, city, state, zip] from wall_deliveries
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  array['Ganahl Anaheim', '1220 E Ball Rd', 'Anaheim', 'CA', '92805'], 'it is kept, trimmed');
select is(
  (select params -> 'fields' -> 'recipient' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'delivery_changed'),
  '{"from": null, "to": "Ganahl Anaheim"}'::jsonb, 'the history says what changed, from what to what');
select is(
  (select array[step_no, (select count(*)::int from jsonb_object_keys(params -> 'fields'))] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'delivery_changed'),
  array[8, 5], 'on the Shipping step, all five fields in one line');
select lives_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a1',
       '{"recipient": "Ganahl Anaheim", "zip": "92805"}') $$,
  'saying the same again is taken');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'delivery_changed'),
  1::bigint, 'and writes nothing');
select lives_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a1',
       '{"contact_name": "Rosa", "contact_phone": "714 555 0101", "contact_email": "rosa@yard.test",
         "receiving_hours": "Mon-Fri 7-15", "carrier": "Estes", "bol_number": "B-77",
         "tracking_number": "T-9", "shipped_on": "2026-12-10", "delivery_on": "2026-12-15",
         "instructions": "Call an hour before."}') $$,
  'the contact, the freight and its dates go in too');
select is(
  (select array[contact_name, contact_phone, contact_email, receiving_hours, carrier, bol_number,
                tracking_number, shipped_on::text, delivery_on::text, instructions]
     from wall_deliveries where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  array['Rosa', '714 555 0101', 'rosa@yard.test', 'Mon-Fri 7-15', 'Estes', 'B-77', 'T-9',
        '2026-12-10', '2026-12-15', 'Call an hour before.'],
  'every one of them');
select lives_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a1', '{"bol_number": "  ", "shipped_on": ""}') $$,
  'a field emptied is cleared');
select is(
  (select coalesce(bol_number, '-') || '/' || coalesce(shipped_on::text, '-') || '/' || carrier
     from wall_deliveries where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  '-/-/Estes', 'and the others stay');
select throws_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a1', '{"shipped_on": "next week"}') $$,
  '23514', null, 'a day that is not a day is refused');
select throws_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a1', '{"pallets": 3}') $$,
  '23514', null, 'and so is a field that does not exist');

-- ── The distributor's branch ─────────────────────────────────────────────────

select cmp_ok(
  (select count(*) from wall_distributor_branches()), '>', 0::bigint,
  'who writes the step is handed the branches to pick from');
select is(
  (select count(*) from wall_distributor_branches() where id = 'bb000000-0000-0000-0000-0000000000f2'),
  0::bigint, 'never another organisation''s');
select is(
  (select label from wall_distributor_branches() where id = (select id from _b where k = 'mine')),
  (select label from _b where k = 'mine'),
  'each as "distributor · branch, city"');
select is(
  (select count(*) from distributor_branches), 0::bigint,
  'the table itself stays closed to a person who sees only Display Walls');
select lives_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a1',
       jsonb_build_object('distributor_branch_id', (select id from _b where k = 'mine'))) $$,
  'a branch is picked');
select is(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'delivery' ->> 'distributor'),
  (select label from wall_distributor_branches() where id = (select id from _b where k = 'mine')),
  'and the wall comes back with its name');
select is(
  (select params -> 'fields' -> 'distributor' ->> 'to' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'delivery_changed'
    order by seq desc limit 1),
  (select label from wall_distributor_branches() where id = (select id from _b where k = 'mine')),
  'the history names it, not its id');
select throws_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a1',
       '{"distributor_branch_id": "bb000000-0000-0000-0000-0000000000f2"}') $$,
  '23514', null, 'another organisation''s branch is refused');
select lives_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a1', '{"distributor_branch_id": null}') $$,
  'the branch is taken off again');
select is(
  (select distributor_branch_id from wall_deliveries where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  null, 'and is gone');
select ok(
  (select (wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'delivery')
     ?& array['recipient', 'street', 'city', 'state', 'zip', 'contact_name', 'contact_phone',
              'contact_email', 'receiving_hours', 'carrier', 'bol_number', 'tracking_number',
              'shipped_on', 'delivery_on', 'instructions', 'distributor_branch_id', 'distributor',
              'updated_by', 'updated_at']),
  'the wall comes back with the whole delivery');

-- ── Who does none of it ──────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a1', '{"carrier": "Mine"}') $$,
  '42501', null, 'another team does not write the delivery');
select is(
  (select count(*) from wall_distributor_branches()), 0::bigint,
  'and is handed no list of branches');
select is(
  (select carrier from wall_deliveries where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  'Estes', 'but reads the delivery');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((select count(*) from wall_deliveries), 0::bigint, 'a rep who is not in the module reads no delivery');
select throws_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a1', '{"carrier": "Mine"}') $$,
  '42501', null, 'and writes none');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_delivery_set('fb000000-0000-0000-0000-0000000000a3', '{"carrier": "Late"}') $$,
  '23514', null, 'a finished wall takes no delivery');

reset role;
select tests.clear_auth();
select is(
  has_function_privilege('anon', 'public.wall_delivery_set(uuid, jsonb)', 'execute')
    or has_function_privilege('anon', 'public.wall_distributor_branches()', 'execute'),
  false, 'a visitor who is not signed in calls neither');
select is(
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'wall_deliveries' and cmd <> 'SELECT'),
  0::bigint, 'and the table takes no write from a client');

select * from finish();
rollback;
