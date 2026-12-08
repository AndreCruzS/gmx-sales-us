-- Display Walls · tests 49 (20261205120000_wall_step_fields.sql).
--
-- Three steps stop being a status and a clock: step 1 keeps the REQUEST NOTES,
-- step 3 the DEALER'S RESPONSE to the renderings, Installation its DATE and
-- who installed. Each is written by the step's team (or a module admin), on an
-- open wall, and every change is a line in the history with the person.
--
-- People: Deon (rep, module Sales team), Kelcy (wall-only, Design), David
-- (wall-only, Installation), TJ (rep, not in the module). Walls: a1 open,
-- a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1'
   and kind in ('field_changed', 'rendering_status_set', 'installation_changed');
delete from wall_installations where wall_id = 'fb000000-0000-0000-0000-0000000000a1';
update walls set request_notes = null, rendering_status = 'not_sent',
       rendering_status_at = null, rendering_status_by = null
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

-- ── Step 3: the dealer's response ────────────────────────────────────────────

select is(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'wall' ->> 'rendering_status'),
  'not_sent', 'a wall starts with nothing sent to the dealer');
select lives_ok(
  $$ select wall_rendering_status('fb000000-0000-0000-0000-0000000000a1', 'sent') $$,
  'Design says the renderings went to the dealer');
select is(
  (select rendering_status from walls where id = 'fb000000-0000-0000-0000-0000000000a1'),
  'sent', 'the wall says so');
select is(
  (select rendering_status_by from walls where id = 'fb000000-0000-0000-0000-0000000000a1'),
  (select (wall_me() ->> 'membership_id')::uuid), 'with who said it');
select isnt(
  (select rendering_status_at from walls where id = 'fb000000-0000-0000-0000-0000000000a1'),
  null, 'and when');
select is(
  (select array[step_no::text, params ->> 'from', params ->> 'to'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'rendering_status_set'),
  array['3', 'not_sent', 'sent'], 'the history has it on step 3, from what to what');
select lives_ok(
  $$ select wall_rendering_status('fb000000-0000-0000-0000-0000000000a1', 'sent') $$,
  'saying the same again is taken');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'rendering_status_set'),
  1::bigint, 'and writes nothing');
select lives_ok(
  $$ select wall_rendering_status('fb000000-0000-0000-0000-0000000000a1', 'approved') $$,
  'the dealer approved');
select throws_ok(
  $$ select wall_rendering_status('fb000000-0000-0000-0000-0000000000a1', 'loved') $$,
  '23514', null, 'a response that is not one of the four is refused');
select throws_ok(
  $$ select wall_rendering_status('fb000000-0000-0000-0000-0000000000a1', null) $$,
  '23514', null, 'and so is none at all');
select ok(
  (select (wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'wall')
     ?& array['rendering_status', 'rendering_status_at', 'rendering_status_by']),
  'the wall comes back with the response, its moment and its person');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_rendering_status('fb000000-0000-0000-0000-0000000000a1', 'sent') $$,
  '42501', null, 'another team does not answer for the dealer');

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
  $$ select wall_rendering_status('fb000000-0000-0000-0000-0000000000a1', 'sent') $$,
  '42501', null, 'a rep who is not in the module answers nothing');
select is((select count(*) from wall_installations), 0::bigint, 'and reads no installation');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_rendering_status('fb000000-0000-0000-0000-0000000000a3', 'sent') $$,
  '23514', null, 'a finished wall takes no response');
select lives_ok(
  $$ select wall_installation_set('fb000000-0000-0000-0000-0000000000a3', '{"installed_by": "Late"}') $$,
  'but Installation is still said on it: it happens when it happens (9 Dec)');

reset role;
select tests.clear_auth();
select is(
  has_function_privilege('anon', 'public.wall_rendering_status(uuid, text)', 'execute')
    or has_function_privilege('anon', 'public.wall_installation_set(uuid, jsonb)', 'execute'),
  false, 'a visitor who is not signed in calls neither');

select * from finish();
rollback;
