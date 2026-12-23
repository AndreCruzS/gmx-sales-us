-- Display Walls · tests 85 (20261229100000_wall_sign_checklist.sql).
--
-- THE SIGN CHECKLIST is the list of sign pieces: a piece says what plaque it
-- is, Marketing's team writes it as Signage's does, what the take-off says is
-- written in one go, and the list LOCKS when the last line is signed — only
-- where a piece stands on its way still changes — until a signature is taken
-- back. A project signed with no sign listed is not locked.
--
-- People: Gabriela (module admin), Kelcy (wall-only, Design — put on the
-- Marketing team for this test), David (wall-only, Installation).
-- Walls: a1 open, a2 open.

begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

create temp table _i (k text primary key, id uuid);
grant select, insert on _i to authenticated;
create temp table _l (k text primary key, id uuid);
grant select, insert on _l to authenticated;
create temp table _me as
  select m.id from memberships m join auth.users u on u.id = m.user_id
   where u.email = 'gabriela.sousa@gmxgroup.com' and m.org_id = '11111111-1111-1111-1111-111111111111';
grant select on _me to authenticated;

insert into wall_member_teams (org_id, wall_member_id, team_id)
select wm.org_id, wm.id, t.id
from wall_members wm
join wall_teams t on t.org_id = wm.org_id and t.key = 'marketing'
where wm.membership_id = 'c0000000-0000-0000-0000-000000000022';

delete from wall_signage_items where wall_id in
  ('fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a2');
delete from wall_takeoff_lines where wall_id in
  ('fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a2');
update walls set signs_locked_at = null, signs_locked_by = null
 where id in ('fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a2');
delete from wall_events
 where wall_id in ('fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a2')
   and (kind like 'signage\_%' or kind like 'signs\_%');

-- ── A piece says what plaque it is, and Marketing writes it ──────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ insert into _i select 'p1', wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null,
       jsonb_build_object('plaque_species', ' Ayous ', 'plaque_profile', 'T&G V-Joint - Nickel Gap',
                          'plaque_coating', 'Ebony', 'plaque_texture', 'None')) $$,
  'somebody on Marketing''s team adds a plaque');
select is(
  (select array[plaque_species, plaque_profile, plaque_coating, plaque_texture, quantity::text, source,
                needs_check::text]
     from wall_signage_items where id = (select id from _i where k = 'p1')),
  array['Ayous', 'T&G V-Joint - Nickel Gap', 'Ebony', 'None', '1', 'hand', 'false'],
  'it is kept trimmed, one of it, written by hand, with nothing to check');
select is(
  (select params ->> 'label' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signage_added'),
  'Ayous · T&G V-Joint - Nickel Gap · Ebony',
  'the history names a plaque by what it is');
select is(
  (select array[i ->> 'plaque_species', i ->> 'plaque_coating', i ->> 'source', i ->> 'needs_check']
     from jsonb_array_elements(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'signage') i),
  array['Ayous', 'Ebony', 'hand', 'false'],
  'the project''s detail says what plaque it is');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'p1'),
       '{"plaque_coating": "Teak", "quantity": "2"}') $$,
  'and changes it');
select is(
  (select params -> 'fields' -> 'plaque_coating' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signage_changed'),
  '{"from": "Ebony", "to": "Teak"}'::jsonb,
  'the change of coating is in the history');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'p1'),
       '{"art_file_id": "fd000000-0000-0000-0000-0000000000ff"}') $$,
  '23514', null, 'a file that is not on this wall is refused as its artwork');

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null, '{"content": "x"}') $$,
  '42501', null, 'somebody on neither team adds no piece');
select throws_ok(
  $$ select wall_signs_read('fb000000-0000-0000-0000-0000000000a1', '[{"content": "x"}]') $$,
  '42501', null, 'and reads no take-off in');

-- ── What the take-off says, in one go ────────────────────────────────────────

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  wall_signs_read('fb000000-0000-0000-0000-0000000000a1', $j$[
    {"plaque_species": "Scandinavian", "plaque_profile": "T&G V-Joint - Nickel Gap", "plaque_coating": "Oak",
     "plaque_texture": "None", "said": "Scandinavian Oak T&G Nickel Gap", "needs_check": true},
    {"plaque_species": "Ayous", "plaque_coating": "Ebony", "said": "Ayous Ebony Fluted", "needs_check": true},
    {"content": "Maximo Welcome Plate", "width_in": "72", "height_in": 19, "quantity": 2,
     "said": "Maximo Welcome Plate 6' x 1' 7\" 2 Pcs"}
  ]$j$::jsonb, 'Golden State - Take Off.pdf'),
  3, 'three signs are read from the take-off');
select is(
  (select array_agg(array[position::text, coalesce(plaque_species, '-'), coalesce(content, '-'),
                          quantity::text, source, needs_check::text, coalesce(width_in::text, '-')]
                    order by position)
     from wall_signage_items
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and source = 'takeoff'),
  array[array['2', 'Scandinavian', '-', '1', 'takeoff', 'true', '-'],
        array['3', 'Ayous', '-', '1', 'takeoff', 'true', '-'],
        array['4', '-', 'Maximo Welcome Plate', '2', 'takeoff', 'false', '72.00']],
  'after the one already there: one of each unless the take-off says how many');
select is(
  (select ty.name from wall_signage_items i join wall_signage_types ty on ty.id = i.type_id
    where i.wall_id = 'fb000000-0000-0000-0000-0000000000a1' and i.position = 2),
  'Metal Plaque', 'a plaque read from the take-off is a Metal Plaque');
select is(
  (select array[params ->> 'count', params ->> 'plaques', params ->> 'signs', params ->> 'file']
     from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signs_read'),
  array['3', '2', '1', 'Golden State - Take Off.pdf'],
  'in one line of history');
select throws_ok(
  $$ select wall_signs_read('fb000000-0000-0000-0000-0000000000a1', '[]') $$,
  '23514', null, 'nothing read is refused');
select throws_ok(
  $$ select wall_signs_read('fb000000-0000-0000-0000-0000000000a1', '[{"content": "x", "quantity": "2 pcs"}]') $$,
  '23514', null, 'a quantity that is not a number is refused');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1',
       (select id from wall_signage_items where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and position = 3),
       '{"plaque_profile": "Profile #5 3/4", "needs_check": false}') $$,
  'a reading that was a guess is settled by whoever looks at it');

-- ── The lock ─────────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _l select 'l1', wall_takeoff_line_save('fb000000-0000-0000-0000-0000000000a1', null,
  '{"action": "Approved by", "label": "Architecture"}');
insert into _l select 'l2', wall_takeoff_line_save('fb000000-0000-0000-0000-0000000000a1', null,
  '{"action": "Sent to Produce by", "label": "Marketing"}');
select wall_takeoff_tick((select id from _l where k = 'l1'), true);
select is(
  (select signs_locked_at from walls where id = 'fb000000-0000-0000-0000-0000000000a1'),
  null, 'one signature of two locks nothing');
select wall_takeoff_tick((select id from _l where k = 'l2'), true);
select isnt(
  (select signs_locked_at from walls where id = 'fb000000-0000-0000-0000-0000000000a1'),
  null, 'the last signature locks the list');
select is(
  (select array[(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'wall' ->> 'signs_locked_at') is not null,
                (wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'wall' ->> 'signs_locked_by')
                  = (select id::text from _me)]),
  array[true, true], 'the project''s detail says it is locked, and by whose signature');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signs_locked'),
  1::bigint, 'and the history says so once');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null, '{"content": "One more"}') $$,
  '55006', null, 'a locked list takes no new sign');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'p1'),
       '{"quantity": 3}') $$,
  '55006', null, 'nor a change to one');
select throws_ok(
  $$ select wall_signage_remove((select id from _i where k = 'p1')) $$,
  '55006', null, 'nor a removal');
select throws_ok(
  $$ select wall_signs_read('fb000000-0000-0000-0000-0000000000a1', '[{"content": "x"}]') $$,
  '55006', null, 'nor a second reading of the take-off');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'p1'),
       '{"arrival": "arrived", "store_label": "Aisle 4"}') $$,
  'where a piece stands on its way still changes');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_takeoff_tick((select id from _l where k = 'l1'), false);
select is(
  (select signs_locked_at from walls where id = 'fb000000-0000-0000-0000-0000000000a1'),
  null, 'a signature taken back opens the list');
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'p1'),
       '{"quantity": 3}') $$,
  'and a sign changes again');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_takeoff_tick((select id from _l where k = 'l1'), true);
select wall_takeoff_status('fb000000-0000-0000-0000-0000000000a1',
  case when (select takeoff_status from walls where id = 'fb000000-0000-0000-0000-0000000000a1') = 'revising'
       then 'approved' else 'revising' end);
select wall_takeoff_status('fb000000-0000-0000-0000-0000000000a1', 'revising');
select is(
  (select array[(select signs_locked_at from walls where id = 'fb000000-0000-0000-0000-0000000000a1') is null,
                (select count(*) from wall_takeoff_lines
                  where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and checked_at is not null) = 0]),
  array[true, true], 'a take-off set back to Revising clears the signatures and opens the list');

-- A project signed with no sign listed is not locked: nothing was signed off.
insert into _l select 'b1', wall_takeoff_line_save('fb000000-0000-0000-0000-0000000000a2', null,
  '{"action": "Approved by", "label": "Architecture"}');
select wall_takeoff_tick((select id from _l where k = 'b1'), true);
select is(
  (select signs_locked_at from walls where id = 'fb000000-0000-0000-0000-0000000000a2'),
  null, 'a project signed with no sign listed is not locked');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a2', null, '{"content": "A sign"}') $$,
  'and still takes its pieces the old way');

select * from finish();
rollback;
