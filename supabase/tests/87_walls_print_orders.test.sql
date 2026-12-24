-- Display Walls · tests 87 (20261231100000_wall_orders.sql).
--
-- THE PRINT ORDERS: a signed checklist becomes one order of metal plaques and
-- one of black signs; an order follows its pieces until it is sent and is
-- frozen from there; it awaits its quote, is quoted, arrives and marks its
-- pieces; what came broken is ordered again. The price is read by step 6's
-- people and by nobody else, history included.
--
-- People: Gabriela (module admin), Kelcy (wall-only, Design), Bianca (in the
-- module, on no team). Walls: a1 open.

begin;
create extension if not exists pgtap with schema extensions;
select plan(53);

create temp table _i (k text primary key, id uuid);
grant select, insert on _i to authenticated;
create or replace function pg_temp.i(text) returns uuid language sql as $$ select id from _i where k = $1 $$;
create or replace function pg_temp.ord(p_no int) returns jsonb language sql as $$
  select o from jsonb_array_elements(public.wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'orders') o
   where (o ->> 'order_no')::int = p_no $$;
create or replace function pg_temp.arr(text) returns text language sql as $$
  select arrival from public.wall_signage_items where id = pg_temp.i($1) $$;

delete from wall_orders where wall_id = 'fb000000-0000-0000-0000-0000000000a1';
delete from wall_signage_items where wall_id = 'fb000000-0000-0000-0000-0000000000a1';
delete from wall_takeoff_lines where wall_id = 'fb000000-0000-0000-0000-0000000000a1';
delete from wall_events where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind like 'order%';
update walls set signs_locked_at = null, signs_locked_by = null where id = 'fb000000-0000-0000-0000-0000000000a1';

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _i values
  ('p1', wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null,
     '{"plaque_species": "Ayous", "plaque_profile": "Shiplap", "quantity": "2"}')),
  ('p2', wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null,
     '{"plaque_species": "Ash", "plaque_profile": "Shiplap"}')),
  ('b1', wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null,
     '{"content": "MAXIMO THERMO", "width_in": "36", "height_in": "12", "quantity": "3"}'));

-- ── From the signed checklist ────────────────────────────────────────────────
select throws_ok(
  $$ select wall_orders_make('fb000000-0000-0000-0000-0000000000a1') $$,
  '55006', null, 'a checklist that is not signed orders nothing');
reset role;
update walls set signs_locked_at = now() where id = 'fb000000-0000-0000-0000-0000000000a1';
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_orders_make('fb000000-0000-0000-0000-0000000000a1') $$,
  '42501', null, 'somebody with no part in step 6 makes no order');
reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(wall_orders_make('fb000000-0000-0000-0000-0000000000a1'), 3, 'the three pieces go to orders');
select is(pg_temp.ord(1) ->> 'kind', 'metal', 'the metal plaques in one');
select is(pg_temp.ord(2) ->> 'kind', 'black', 'the black signs in another');
select is((select sum((x ->> 'quantity')::int) from jsonb_array_elements(pg_temp.ord(1) -> 'items') x),
  3::bigint, 'each with how many');
select throws_ok(
  $$ select wall_orders_make('fb000000-0000-0000-0000-0000000000a1') $$,
  '23514', null, 'and with every piece in an order there is nothing to make');
select is((select params -> 'orders' -> 0 ->> 'pieces' from wall_events
            where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'orders_made'),
  '3', 'the history says how many pieces');
insert into _i select 'o' || (o ->> 'order_no'), (o ->> 'id')::uuid
  from jsonb_array_elements(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'orders') o;

-- ── Until it is sent it follows its pieces ───────────────────────────────────
reset role;
update walls set signs_locked_at = null where id = 'fb000000-0000-0000-0000-0000000000a1';
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('p1'), '{"quantity": "4"}');
select is(pg_temp.ord(1) -> 'items' -> 0 ->> 'quantity', '4', 'a quantity changed before sending is the order''s too');
select throws_ok(
  $$ select wall_order_arrived(pg_temp.i('o1'), '2026-12-18') $$,
  '23514', null, 'what was not sent does not arrive');
select throws_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('o1'), '{"quote_no": "14316"}') $$,
  '23514', null, 'nor is it quoted');

-- ── Sent: frozen, and awaiting its quote ─────────────────────────────────────
select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('p2'), '{"arrival": "not_arrived"}');
select lives_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('o1'), '{"sent_on": "2026-12-10"}') $$,
  'it is sent');
select is(pg_temp.arr('p2'), 'in_production', 'and its pieces are in production');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('p1'), '{"quantity": "5"}') $$,
  '55006', null, 'a piece that was sent is not changed, though the checklist is open');
select throws_ok(
  $$ select wall_signage_remove(pg_temp.i('p1')) $$,
  '55006', null, 'nor removed');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('p1'), '{"store_label": "Aisle 4"}') $$,
  'its label still changes');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('b1'), '{"quantity": "2"}') $$,
  'and a piece whose order was not sent changes');
select throws_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('o1'), '{"items": []}') $$,
  '55006', null, 'what is in it does not change');
select throws_ok(
  $$ select wall_order_remove(pg_temp.i('o1')) $$, '55006', null, 'and it is not removed');
select throws_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('o1'), '{"ready_on": "2026-12-09"}') $$,
  '23514', null, 'it is not ready before it was sent');
select throws_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('o1'), '{"ready_on": "2026-13-41"}') $$,
  '23514', null, 'a day that is not one is refused');
select throws_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('o1'), '{"price": "abc"}') $$,
  '23514', null, 'so is a price that is not one');
select throws_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('o1'), '{"colour": "red"}') $$,
  '23514', null, 'and a field there is not');

-- ── Quoted, and the price ────────────────────────────────────────────────────
select lives_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('o1'),
       '{"quote_no": " 14316 ", "ready_on": "2026-12-18", "price": "145.52"}') $$,
  'the quote is said');
select is(pg_temp.ord(1) ->> 'quote_no', '14316', 'its number tidied');
select is(pg_temp.ord(1) ->> 'price', '145.52', 'an admin reads the price');
select throws_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('o1'), '{"sent_on": null}') $$,
  '23514', null, 'an order with a quote was sent');
select is(
  (select count(*) from wall_events where wall_id = 'fb000000-0000-0000-0000-0000000000a1'
     and params::text like '%145%'), 0::bigint, 'the history never says how much');
select is(
  (select params -> 'fields' -> 'price' ->> 'said' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'order_changed'
      and params -> 'fields' ? 'price'), 'true', 'only that it was said');
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(pg_temp.ord(1) ->> 'quote_no', '14316', 'somebody else in the module reads the order');
select is(pg_temp.ord(1) ->> 'price', null, 'but not its price');
select is(wall_detail('fb000000-0000-0000-0000-0000000000a1') ->> 'sees_price', 'false', 'and is told so');
select is((select count(*) from wall_orders where wall_id = 'fb000000-0000-0000-0000-0000000000a1'), 0::bigint, 'nor does the table hand it');
select throws_ok($$ update wall_orders set price = 1 $$, '42501', null, 'and nobody writes the table');
select throws_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('o1'), '{"price": "1"}') $$,
  '42501', null, 'nor does Kelcy write one');
select throws_ok($$ select wall_order_arrived(pg_temp.i('o1'), '2026-12-18') $$, '42501', null, 'or say it arrived');
select throws_ok($$ select wall_order_remove(pg_temp.i('o2')) $$, '42501', null, 'or remove one');
reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_people_set('fb000000-0000-0000-0000-0000000000a1', 6, array['c0000000-0000-0000-0000-000000000001']::uuid[]);
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select is(pg_temp.ord(1) ->> 'price', '145.52', 'whoever step 6 is with reads it');
reset role;

-- ── It arrives, and what came broken is ordered again ────────────────────────
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok($$ select wall_order_arrived(pg_temp.i('o1'), '2026-12-01') $$,
  '23514', null, 'it does not arrive before it was sent');
select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('p2'), '{"arrival": "arrived_with_error"}');
select wall_order_arrived(pg_temp.i('o1'), '2026-12-18');
select is(pg_temp.arr('p1'), 'arrived', 'its pieces arrived with it');
select is(pg_temp.arr('p2'), 'arrived_with_error', 'the one marked with an error keeps that');
insert into _i values ('o3', wall_order_save('fb000000-0000-0000-0000-0000000000a1', null,
  jsonb_build_object('kind', 'metal', 'name', 'The broken one', 'sent_on', '2026-12-20',
    'items', jsonb_build_array(jsonb_build_object('id', pg_temp.i('p2'), 'quantity', 1)))));
select is(pg_temp.arr('p2'), 'in_production', 'ordered again, it is in production again');
select wall_order_arrived(pg_temp.i('o3'), '2026-12-23');
select is(pg_temp.arr('p2'), 'arrived', 'and arrives');
select wall_order_arrived(pg_temp.i('o3'), null);
select is(pg_temp.arr('p2') || '/' || pg_temp.arr('p1'), 'in_production/arrived',
  'said by mistake, it is taken back for that order alone');
select throws_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', null,
       '{"kind": "metal", "items": [{"id": "00000000-0000-0000-0000-000000000000"}]}') $$,
  '23514', null, 'a piece of another project is not ordered here');
select throws_ok(
  $$ select wall_order_save('fb000000-0000-0000-0000-0000000000a1', null, '{}') $$,
  '23514', null, 'an order says its kind');

-- ── A new piece after the orders went out ────────────────────────────────────
insert into _i values ('p3', wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null,
  '{"plaque_species": "Ipe", "plaque_profile": "S4S E4E"}'));
reset role;
update walls set signs_locked_at = now() where id = 'fb000000-0000-0000-0000-0000000000a1';
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(wall_orders_make('fb000000-0000-0000-0000-0000000000a1'), 1, 'a piece added later is the only one left');
select is(pg_temp.ord(4) -> 'items' -> 0 ->> 'id', pg_temp.i('p3')::text, 'and has an order of its own: the others were sent');
select lives_ok($$ select wall_order_remove((pg_temp.ord(4) ->> 'id')::uuid) $$, 'an order that was not sent is removed');
reset role;

-- ── The project itself still goes, orders and all ────────────────────────────
select lives_ok($$ delete from walls where id = 'fb000000-0000-0000-0000-0000000000a1' $$,
  'a project with orders sent can be deleted');
select ok(not exists (select 1 from wall_orders where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  'and its orders go with it');
select ok(to_regprocedure('public.wall_print_order_set(uuid, jsonb)') is null, 'the two old fields are not written any more');
select ok(not has_function_privilege('anon', 'public.wall_orders_make(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.wall_order_arrived(uuid, date)', 'execute')
      and not has_function_privilege('anon', 'public.wall_order_remove(uuid)', 'execute'),
  'nobody signed out touches an order');

select tests.clear_auth();
select * from finish();
rollback;
