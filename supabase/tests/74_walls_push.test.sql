-- Display Walls · tests 74 (20261218100000_wall_push.sql).
--
-- A NOTIFICATION ON THE DEVICE (Andre, 11 Dec 2026). A person of the module
-- turns notifications on for a device; its address is theirs alone to read
-- and to stop. Nobody outside the module keeps one.

begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

delete from wall_push_subscriptions;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_push_subscribe('https://push.example/kelcy-laptop', repeat('k', 87), repeat('a', 22), 'Chrome on Windows') $$,
  'a member of the module turns notifications on for a device');
select lives_ok(
  $$ select wall_push_subscribe('https://push.example/kelcy-phone', repeat('k', 87), repeat('a', 22)) $$,
  'and for a second one');
select is(
  (select count(*) from wall_push_subscriptions), 2::bigint, 'she reads her own devices');
select lives_ok(
  $$ select wall_push_subscribe('https://push.example/kelcy-laptop', repeat('n', 87), repeat('b', 22), 'Chrome') $$,
  'the same device again is taken');
reset role;
select is(
  (select array[count(*)::text, max(p256dh) filter (where endpoint like '%laptop')] from wall_push_subscriptions),
  array['2', repeat('n', 87)], 'as the same row, with its new keys');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_push_subscribe('http://push.example/plain', repeat('k', 87), repeat('a', 22)) $$,
  '23514', 'That is not a device we can notify', 'an address that is not https is refused');
select throws_ok(
  $$ select wall_push_subscribe('https://push.example/x', 'short', repeat('a', 22)) $$,
  '23514', 'That is not a device we can notify', 'so are keys that cannot be keys');
select throws_ok(
  $$ insert into wall_push_subscriptions (org_id, membership_id, endpoint, p256dh, auth)
     values ('11111111-1111-1111-1111-111111111111', 'c0000000-0000-0000-0000-000000000021',
             'https://push.example/alex-by-hand', repeat('k', 87), repeat('a', 22)) $$,
  '42501', null, 'a device is not added by hand, for oneself or for another');
reset role;

-- Another person: sees none of hers, cannot stop hers, and the device that
-- signs in as him becomes his.
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select is(
  (select count(*) from wall_push_subscriptions), 0::bigint, 'another member reads none of her devices');
select lives_ok(
  $$ select wall_push_unsubscribe('https://push.example/kelcy-phone') $$, 'stopping somebody else''s device passes');
select lives_ok(
  $$ select wall_push_subscribe('https://push.example/kelcy-laptop', repeat('x', 87), repeat('c', 22)) $$,
  'the laptop signs in as Alex and turns notifications on');
reset role;
select is(
  (select array_agg(right(endpoint, 6) || ':' || right(membership_id::text, 2) order by endpoint)
     from wall_push_subscriptions),
  array['laptop:21', '-phone:22'], 'her phone is still hers (nothing was stopped), and the laptop is now his');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_push_unsubscribe('https://push.example/kelcy-phone') $$, 'she turns her phone off');
reset role;

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_push_subscribe('https://push.example/tj', repeat('k', 87), repeat('a', 22)) $$,
  '42501', 'You are not in Display Walls', 'somebody outside the module keeps no device');
reset role;

select * from finish();
rollback;
