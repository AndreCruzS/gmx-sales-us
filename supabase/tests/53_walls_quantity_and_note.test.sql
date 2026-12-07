-- Display Walls · tests 53 (20261207100000_wall_quantity_and_takeoff_note.sql).
--
-- Two things the prototype kept in free text and the module had no place for:
--
--   HOW MANY of a sign piece are made. A piece has a QUANTITY, a whole number
--   from 1, one unless somebody says otherwise.
--
--   A WORD ON WHERE THE TAKE-OFF STANDS ("approved by the client"). The four
--   approval lines are the house's teams; the note is where anything else
--   about the status is said. It belongs to the status it was written under:
--   a take-off that changes status loses it.
--
-- People: Gabriela (module admin), Kelcy (wall-only, Design — put on the
-- Take-Off and the Signage teams for this test), David (wall-only,
-- Installation), TJ (rep, not in the module). Walls: a1 open, a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

create temp table _i (k text primary key, id uuid);
grant select, insert on _i to authenticated;

insert into wall_member_teams (org_id, wall_member_id, team_id)
select wm.org_id, wm.id, t.id
from wall_members wm
join wall_teams t on t.org_id = wm.org_id and t.key in ('technical_ops', 'marketing_production')
where wm.membership_id = 'c0000000-0000-0000-0000-000000000022'
on conflict do nothing;

delete from wall_signage_items where wall_id = 'fb000000-0000-0000-0000-0000000000a1';
delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1'
   and (kind like 'signage\_%' or kind like 'takeoff\_%');
update walls set takeoff_status = 'revising', takeoff_status_at = null, takeoff_status_by = null,
                 takeoff_status_note = null
 where id = 'fb000000-0000-0000-0000-0000000000a1';

-- ── How many of a piece ──────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ insert into _i select 'one', wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null,
       '{"store_label": "Species plaques"}') $$,
  'the Signage team adds a piece');
select is(
  (select quantity from wall_signage_items where id = (select id from _i where k = 'one')),
  1, 'a piece is one of, unless somebody says otherwise');
select is(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'signage' -> 0 -> 'quantity'),
  '1'::jsonb, 'and the wall says so');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"quantity": 12}') $$,
  'the team says there are twelve of it');
select is(
  (select quantity from wall_signage_items where id = (select id from _i where k = 'one')),
  12, 'and twelve it is');
select is(
  (select params -> 'fields' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signage_changed'),
  '{"quantity": {"from": 1, "to": 12}}'::jsonb, 'the history says from how many to how many');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"quantity": " 12 "}') $$,
  'the same quantity, typed, is taken');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signage_changed'),
  1::bigint, 'and writes nothing');
select lives_ok(
  $$ insert into _i select 'two', wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null,
       '{"quantity": "3"}') $$,
  'a piece can be added with its quantity');
select is(
  (select quantity from wall_signage_items where id = (select id from _i where k = 'two')),
  3, 'and keeps it');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"quantity": 0}') $$,
  '23514', null, 'none of a piece is refused');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"quantity": 2.5}') $$,
  '23514', null, 'and so is half a piece');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"quantity": "a dozen"}') $$,
  '23514', null, 'and a quantity that is not a number');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"quantity": 10000}') $$,
  '23514', null, 'and ten thousand of it');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"quantity": null}') $$,
  'a quantity emptied is taken');
select is(
  (select quantity from wall_signage_items where id = (select id from _i where k = 'one')),
  1, 'and the piece is one of again');

-- ── A word on where the take-off stands ──────────────────────────────────────

select ok(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'takeoff') ? 'status_note'
    and (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'takeoff' -> 'status_note') = 'null'::jsonb,
  'a take-off starts with no note');
select wall_takeoff_status('fb000000-0000-0000-0000-0000000000a1', 'approved');
select lives_ok(
  $$ select wall_takeoff_note('fb000000-0000-0000-0000-0000000000a1', '  Approved by the client  ') $$,
  'the Take-Off team writes a word on the approval');
select is(
  (select takeoff_status_note from walls where id = 'fb000000-0000-0000-0000-0000000000a1'),
  'Approved by the client', 'it is kept, trimmed');
select is(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'takeoff' ->> 'status_note'),
  'Approved by the client', 'and the wall says it');
select is(
  (select array[step_no::text, params ->> 'note', params ->> 'status'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'takeoff_note_set'),
  array['5', 'Approved by the client', 'approved'],
  'the history has it on step 5, with the status it was written under');
select lives_ok(
  $$ select wall_takeoff_note('fb000000-0000-0000-0000-0000000000a1', 'Approved by the client') $$,
  'the same note again is taken');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'takeoff_note_set'),
  1::bigint, 'and writes nothing');
select throws_ok(
  format($$ select wall_takeoff_note('fb000000-0000-0000-0000-0000000000a1', %L) $$, repeat('x', 501)),
  '23514', null, 'a note longer than five hundred characters is refused');
select lives_ok(
  $$ select wall_takeoff_note('fb000000-0000-0000-0000-0000000000a1', '   ') $$,
  'a note emptied is taken');
select is(
  (select takeoff_status_note from walls where id = 'fb000000-0000-0000-0000-0000000000a1'),
  null, 'and the take-off has none');
select is(
  (select params -> 'note' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'takeoff_note_set'
    order by seq desc limit 1),
  'null'::jsonb, 'the history says it was cleared');

select wall_takeoff_note('fb000000-0000-0000-0000-0000000000a1', 'Approved by the client');
select wall_takeoff_status('fb000000-0000-0000-0000-0000000000a1', 'revising');
select is(
  (select takeoff_status_note from walls where id = 'fb000000-0000-0000-0000-0000000000a1'),
  null, 'a take-off that goes back to Revising loses the word written on its approval');
select is(
  (select params ->> 'note' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'takeoff_status_set'
    order by seq desc limit 1),
  'Approved by the client', 'and the history keeps what it said');
select lives_ok(
  $$ select wall_takeoff_note('fb000000-0000-0000-0000-0000000000a1', 'Waiting for the store''s measures') $$,
  'a take-off being revised takes a note too');

-- ── Who may ──────────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_takeoff_note('fb000000-0000-0000-0000-0000000000a1', 'Mine') $$,
  '42501', null, 'somebody of another team does not write the note');
select is(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'takeoff' ->> 'status_note'),
  'Waiting for the store''s measures', 'but reads it');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"quantity": 2}') $$,
  '42501', null, 'nor says how many of a piece');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_takeoff_note('fb000000-0000-0000-0000-0000000000a1', 'Mine') $$,
  '42501', null, 'a rep who is not in the module writes no note');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_takeoff_note('fb000000-0000-0000-0000-0000000000a1', 'Approved by the client, by e-mail') $$,
  'a module admin writes it');
select throws_ok(
  $$ select wall_takeoff_note('fb000000-0000-0000-0000-0000000000a3', 'Late') $$,
  '23514', null, 'a finished wall takes no note');

reset role;
select tests.clear_auth();
select is(
  has_function_privilege('anon', 'public.wall_takeoff_note(uuid, text)', 'execute'),
  false, 'a visitor who is not signed in does not call it');

select * from finish();
rollback;
