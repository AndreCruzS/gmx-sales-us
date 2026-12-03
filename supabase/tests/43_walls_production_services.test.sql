-- Display Walls · tests 43 (20261203140000_wall_production_services.sql).
--
-- Inside Production, the two services the warehouse may run on a wall's
-- pieces, named and graded as the orders system grades them on an order:
-- Milling and Painting, each not required / pending / in progress / completed,
-- done in-house or by a third party.
--
-- People: Gabriela (module admin), Kelcy (Design, not Warehouse), TJ (not in
-- the module). Walls: a1 open, a3 finished, a4 in the other org.

begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

delete from wall_services where wall_id = 'fb000000-0000-0000-0000-0000000000a1';
delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'service_changed';

select has_table('public', 'wall_services', 'the services have their table');

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select is(
  wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'services', '[]'::jsonb,
  'a wall starts with nothing said about its services');
select lives_ok(
  $$ select wall_service_set('fb000000-0000-0000-0000-0000000000a1', 'milling', '{"status": "in_progress"}') $$,
  'milling is under way');
select is(
  (select array[status, coalesce(provider, '-')] from wall_services
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and service = 'milling'),
  array['in_progress', '-'], 'the status is kept, and who does it is not said yet');
select is(
  (select array[params ->> 'service', params #>> '{fields,status,to}', step_no::text] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'service_changed'),
  array['milling', 'in_progress', '7'], 'the history has the line, on the Production step');
select lives_ok(
  $$ select wall_service_set('fb000000-0000-0000-0000-0000000000a1', 'milling', '{"status": "in_progress"}') $$,
  'saying the same again is taken');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'service_changed'),
  1::bigint, 'and writes nothing');
select lives_ok(
  $$ select wall_service_set('fb000000-0000-0000-0000-0000000000a1', 'painting',
       '{"status": "pending", "provider": "third_party", "provider_name": "  Coral Coatings "}') $$,
  'painting waits, at an outside shop');
select is(
  (select array[status, provider, provider_name] from wall_services
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and service = 'painting'),
  array['pending', 'third_party', 'Coral Coatings'], 'with the shop''s name, trimmed');
select lives_ok(
  $$ select wall_service_set('fb000000-0000-0000-0000-0000000000a1', 'painting', '{"provider": "internal"}') $$,
  'brought in-house');
select is(
  (select provider_name from wall_services
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and service = 'painting'),
  null, 'an in-house service names no shop');
select is(
  (select jsonb_array_length(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'services')),
  2, 'the wall comes back with both');
select throws_ok(
  $$ select wall_service_set('fb000000-0000-0000-0000-0000000000a1', 'sanding', '{"status": "pending"}') $$,
  '23514', null, 'an unknown service is refused');
select throws_ok(
  $$ select wall_service_set('fb000000-0000-0000-0000-0000000000a1', 'milling', '{"status": "almost"}') $$,
  '23514', null, 'an unknown status is refused');
select throws_ok(
  $$ select wall_service_set('fb000000-0000-0000-0000-0000000000a1', 'milling', '{"colour": "red"}') $$,
  '23514', null, 'an unknown field is refused');
select throws_ok(
  $$ select wall_service_set('fb000000-0000-0000-0000-0000000000a3', 'milling', '{"status": "pending"}') $$,
  '23514', null, 'a finished wall takes no change');
select throws_ok(
  $$ select wall_service_set('fb000000-0000-0000-0000-0000000000a4', 'milling', '{"status": "pending"}') $$,
  '42501', null, 'another organisation''s wall is not there');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_service_set('fb000000-0000-0000-0000-0000000000a1', 'milling', '{"status": "completed"}') $$,
  '42501', null, 'Design does not grade the warehouse''s work');
select throws_ok(
  $$ insert into wall_services (org_id, wall_id, service, status) values
       ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000a2', 'milling', 'pending') $$,
  '42501', null, 'and no client writes the table by hand');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((select count(*) from wall_services), 0::bigint, 'outside the module, nothing');

reset role;
select tests.clear_auth();
select * from finish();
rollback;
