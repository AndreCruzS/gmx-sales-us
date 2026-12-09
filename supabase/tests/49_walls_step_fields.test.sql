-- Display Walls · tests 49 (20261205120000_wall_step_fields.sql).
--
-- Steps stop being a status and a clock: step 1 keeps the REQUEST NOTES and
-- Installation its DATE and who installed. (The DEALER'S RESPONSE, a four-state
-- field of step 3 at first, became a step of its own with rounds on 8 Dec:
-- file 66.) Each is written by the step's team (or a module admin), on an
-- open wall, and every change is a line in the history with the person.
--
-- People: Deon (rep, module Sales team), Kelcy (wall-only, Design), David
-- (wall-only, Installation), TJ (rep, not in the module). Walls: a1 open,
-- a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1'
   and kind in ('field_changed', 'installation_changed');
delete from wall_installations where wall_id = 'fb000000-0000-0000-0000-0000000000a1';
update walls set request_notes = null
 where id = 'fb000000-0000-0000-0000-0000000000a1';

-- ── Step 1: the request notes ────────────────────────────────────────────────

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_update('fb000000-0000-0000-0000-0000000000a1',
       '{"request_notes": "  Two walls, white oak. Dealer wants it before the spring show.  "}') $$,
  'the Sales team writes what was asked for');
select is(
  (select request_notes from walls where id = 'fb000000-0000-0000-0000-0000000000a1'),
  'Two walls, white oak. Dealer wants it before the spring show.', 'it is kept, trimmed');
select is(
  (select array[params ->> 'field', params ->> 'to'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'field_changed'),
  array['request_notes', 'Two walls, white oak. Dealer wants it before the spring show.'],
  'the history has the change');
select is(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'wall' ->> 'request_notes'),
  'Two walls, white oak. Dealer wants it before the spring show.', 'and the wall comes back with it');
select lives_ok(
  $$ select wall_update('fb000000-0000-0000-0000-0000000000a1', '{"request_notes": ""}') $$,
  'emptied, the notes are cleared');
select is(
  (select request_notes from walls where id = 'fb000000-0000-0000-0000-0000000000a1'),
  null, 'to nothing');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_update('fb000000-0000-0000-0000-0000000000a1', '{"request_notes": "mine"}') $$,
  '42501', null, 'another team does not write the request notes');

-- ── The dealer's response is a step of its own now ───────────────────────────
-- (the flow of 8 Dec: Dealer Approval and its rounds; file 66 has them)

select ok(
  not ((wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'wall')
        ?| array['rendering_status', 'rendering_status_at', 'rendering_status_by']),
  'the wall no longer carries a four-state dealer response');
select is(
  jsonb_typeof(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'rounds'), 'array',
  'it carries the rounds of Dealer Approval instead');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');

-- ── Installation: the date and who installed ─────────────────────────────────

select is(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'installation'),
  'null'::jsonb, 'nothing is said of an installation until somebody says it');
select lives_ok(
  $$ select wall_installation_set('fb000000-0000-0000-0000-0000000000a1',
       '{"installed_on": "2026-12-12", "installed_by": " Crew A "}') $$,
  'the Installation team says the day and the crew');
select is(
  (select array[installed_on::text, installed_by] from wall_installations
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  array['2026-12-12', 'Crew A'], 'both are kept');
select is(
  (select params -> 'fields' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'installation_changed'),
  '{"installed_on": {"from": null, "to": "2026-12-12"}, "installed_by": {"from": null, "to": "Crew A"}}'::jsonb,
  'the history says what changed, field by field');
select is(
  (select step_no from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'installation_changed'),
  9, 'on the Installation step');
select lives_ok(
  $$ select wall_installation_set('fb000000-0000-0000-0000-0000000000a1',
       '{"installed_on": "2026-12-12", "installed_by": "Crew A"}') $$,
  'saying the same again is taken');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'installation_changed'),
  1::bigint, 'and writes nothing');
select lives_ok(
  $$ select wall_installation_set('fb000000-0000-0000-0000-0000000000a1', '{"installed_by": "  "}') $$,
  'one field alone is cleared');
select is(
  (select array[installed_on::text, coalesce(installed_by, '-')] from wall_installations
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  array['2026-12-12', '-'], 'and the other stays');
select is(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'installation' ->> 'installed_on'),
  '2026-12-12', 'the wall comes back with its installation');
select throws_ok(
  $$ select wall_installation_set('fb000000-0000-0000-0000-0000000000a1', '{"installed_on": "soon"}') $$,
  '23514', null, 'a day that is not a day is refused');
select throws_ok(
  $$ select wall_installation_set('fb000000-0000-0000-0000-0000000000a1', '{"crew_size": 4}') $$,
  '23514', null, 'and so is a field that does not exist');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_installation_set('fb000000-0000-0000-0000-0000000000a1', '{"installed_by": "Me"}') $$,
  '42501', null, 'another team does not write the installation');

-- ── Nobody outside, nothing on a finished wall ───────────────────────────────

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_installation_set('fb000000-0000-0000-0000-0000000000a1', '{"installed_by": "Me"}') $$,
  '42501', null, 'a rep who is not in the module says nothing of the installation');
select is((select count(*) from wall_installations), 0::bigint, 'and reads none');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_update('fb000000-0000-0000-0000-0000000000a3', '{"request_notes": "late"}') $$,
  '23514', null, 'a finished wall takes no request notes');
select lives_ok(
  $$ select wall_installation_set('fb000000-0000-0000-0000-0000000000a3', '{"installed_by": "Late"}') $$,
  'but Installation is still said on it: it happens when it happens (9 Dec)');

reset role;
select tests.clear_auth();
select is(
  has_function_privilege('anon', 'public.wall_installation_set(uuid, jsonb)', 'execute'),
  false, 'a visitor who is not signed in does not call it');

select * from finish();
rollback;
