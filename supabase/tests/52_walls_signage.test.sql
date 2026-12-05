-- Display Walls · tests 52 (20261205150000_wall_signage.sql).
--
-- Plaques & Signage keeps the wall's PIECES: one row a sign, with where it
-- goes in the store, its rendering, its type, its size, what it says and where
-- it stands on its way. The step's team (or a module admin) adds, edits and
-- removes them; every change is a line in the history. An artwork can be put
-- ON a piece: it stays a document of the Artwork drawer, tied to that piece,
-- its later versions with it, and goes back to the drawer when the piece is
-- removed — a file is never lost with a row.
--
-- People: Gabriela (module admin), Kelcy (wall-only, Design — put on the
-- Signage team for this test), David (wall-only, Installation), TJ (rep, not
-- in the module). Walls: a1 open, a2 open, a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(53);

create temp table _i (k text primary key, id uuid);
grant select, insert on _i to authenticated;
create temp table _t (k text primary key, id uuid);
grant select on _t to authenticated;

insert into wall_member_teams (org_id, wall_member_id, team_id)
select wm.org_id, wm.id, t.id
from wall_members wm
join wall_teams t on t.org_id = wm.org_id and t.key = 'marketing_production'
where wm.membership_id = 'c0000000-0000-0000-0000-000000000022';

delete from wall_signage_items where wall_id in
  ('fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a2');
delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind like 'signage\_%';

insert into storage.objects (bucket_id, name)
select 'walls', '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/' || v.id || '/original.png'
from (values
  ('fd520000-0000-0000-0000-000000000001'), ('fd520000-0000-0000-0000-000000000002'),
  ('fd520000-0000-0000-0000-000000000003')
) as v(id);

-- ── The types ────────────────────────────────────────────────────────────────

select is(
  (select array_agg(name order by sort) from wall_signage_types
    where org_id = '11111111-1111-1111-1111-111111111111'),
  array['Metal Plaque', 'New Cutout Sign', 'Credit Card Material Sign', 'Header / Banner',
        'Floor Sticker', 'QR / Spec Sign'],
  'the organisation has the six kinds of piece');
select is(
  (select count(*) from wall_signage_types where org_id = '22222222-2222-2222-2222-222222222222'),
  6::bigint, 'and so has the other organisation');
insert into _t select 'plaque', id from wall_signage_types
 where org_id = '11111111-1111-1111-1111-111111111111' and name = 'Metal Plaque';
insert into _t select 'sticker', id from wall_signage_types
 where org_id = '11111111-1111-1111-1111-111111111111' and name = 'Floor Sticker';
insert into _t select 'theirs', id from wall_signage_types
 where org_id = '22222222-2222-2222-2222-222222222222' and name = 'Metal Plaque';

-- ── Pieces ───────────────────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'signage'),
  '[]'::jsonb, 'a wall starts with no piece');
select lives_ok(
  $$ insert into _i select 'one', wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null,
       jsonb_build_object('store_label', ' Decking aisle ', 'type_id', (select id from _t where k = 'plaque'),
                          'width_in', 240, 'height_in', '14.9375', 'render_no', 'R-1',
                          'content', 'MAXIMO Thermo Ash')) $$,
  'the Signage team adds a piece');
select is(
  (select array[position::text, store_label, render_no, content, arrival] from wall_signage_items
    where id = (select id from _i where k = 'one')),
  array['1', 'Decking aisle', 'R-1', 'MAXIMO Thermo Ash', 'in_production'],
  'it is kept, trimmed, first in the list and in production');
select is(
  (select array[width_in::text, height_in::text]
     from wall_signage_items where id = (select id from _i where k = 'one')),
  array['240.00', '14.94'],
  'its size is two measures, wide and high, in inches to two decimals, as a surface''s are');
select is(
  (select array[step_no::text, params ->> 'label', params ->> 'type'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signage_added'),
  array['6', 'Decking aisle', 'Metal Plaque'], 'the history has it on step 6, by its label and its type');
select lives_ok(
  $$ insert into _i select 'two', wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null, '{}') $$,
  'a piece can be added empty and filled after');
select is(
  (select position from wall_signage_items where id = (select id from _i where k = 'two')),
  2, 'it goes last');

select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       jsonb_build_object('arrival', 'arrived', 'type_id', (select id from _t where k = 'sticker'))) $$,
  'the team says a piece arrived, and corrects its type');
select is(
  (select params -> 'fields' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signage_changed'),
  '{"arrival": {"from": "in_production", "to": "arrived"},
    "type": {"from": "Metal Plaque", "to": "Floor Sticker"}}'::jsonb,
  'the history says what changed, the type by its name');
select is(
  (select params ->> 'label' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signage_changed'),
  'Decking aisle', 'and which piece');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"arrival": "arrived", "width_in": "240.0", "height_in": 14.94}') $$,
  'saving the same values is taken');
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signage_changed'),
  1::bigint, 'and writes nothing');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"render_no": " ", "type_id": null}') $$,
  'a field emptied is cleared');
select is(
  (select coalesce(render_no, '-') || '/' || coalesce(type_id::text, '-') || '/' || store_label
     from wall_signage_items where id = (select id from _i where k = 'one')),
  '-/-/Decking aisle', 'and the others stay');
select lives_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"width_in": 234.5, "height_in": null}') $$,
  'the size is corrected');
select is(
  (select array[width_in::text, coalesce(height_in::text, '-')]
     from wall_signage_items where id = (select id from _i where k = 'one')),
  array['234.50', '-'],
  'a measure emptied is cleared, the other stays');
select is(
  (select params -> 'fields' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signage_changed'
    order by seq desc limit 1),
  '{"width_in": {"from": 240, "to": 234.5}, "height_in": {"from": 14.94, "to": null}}'::jsonb,
  'the history has each measure, from what to what');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"width_in": 0}') $$,
  '23514', null, 'a measure of zero is refused');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"width_in": "20ft x 1ft"}') $$,
  '23514', null, 'a measure that is not a number is refused');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"height_in": -3}') $$,
  '23514', null, 'and so is one below zero');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"size": "20ft x 1ft"}') $$,
  '23514', null, 'the size is not taken as one text any more');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"arrival": "lost"}') $$,
  '23514', null, 'an arrival that is not one of the five is refused');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       jsonb_build_object('type_id', (select id from _t where k = 'theirs'))) $$,
  '23514', null, 'another organisation''s type is refused');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"price": 12}') $$,
  '23514', null, 'and so is a field that does not exist');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a2', (select id from _i where k = 'one'),
       '{"width_in": 12}') $$,
  '23514', null, 'a piece is edited on its own wall only');
select ok(
  (select (wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'signage' -> 0)
     ?& array['id', 'position', 'store_label', 'render_no', 'type_id', 'type', 'width_in', 'height_in', 'content',
              'arrival', 'created_by', 'created_at']),
  'the wall comes back with its pieces');

-- ── The artwork of a piece ───────────────────────────────────────────────────

select wall_file_add('fd520000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-0000000000a1',
  'signage_art', null, 'Decking plaque.png', 'image/png', 10, 'png', false, null, null);
select is(
  (select signage_item_id from wall_files where id = 'fd520000-0000-0000-0000-000000000001'),
  null, 'an artwork goes into the drawer, on no piece');
select lives_ok(
  $$ select wall_signage_file_link('fd520000-0000-0000-0000-000000000001', (select id from _i where k = 'one')) $$,
  'the team puts it on a piece');
select is(
  (select signage_item_id from wall_files where id = 'fd520000-0000-0000-0000-000000000001'),
  (select id from _i where k = 'one'), 'it is that piece''s');
select is(
  (select wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'files'
          @> jsonb_build_array(jsonb_build_object('id', 'fd520000-0000-0000-0000-000000000001',
               'signage_item_id', (select id from _i where k = 'one')))),
  true, 'and the wall''s documents say so');
select wall_file_add('fd520000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-0000000000a1',
  'signage_art', null, 'Decking plaque rev.png', 'image/png', 10, 'png', false, null, null,
  'fd520000-0000-0000-0000-000000000001');
select is(
  (select signage_item_id from wall_files where id = 'fd520000-0000-0000-0000-000000000002'),
  (select id from _i where k = 'one'), 'a new version of it stays on the piece');
select lives_ok(
  $$ select wall_signage_file_link('fd520000-0000-0000-0000-000000000002', (select id from _i where k = 'two')) $$,
  'named by any version, the artwork moves to another piece');
select is(
  (select count(*) from wall_files
    where doc_id = 'fd520000-0000-0000-0000-000000000001'
      and signage_item_id = (select id from _i where k = 'two')),
  2::bigint, 'both versions with it');
select wall_file_add('fd520000-0000-0000-0000-000000000003', 'fb000000-0000-0000-0000-0000000000a1',
  'additional', null, 'Notes.png', 'image/png', 10, 'png', false, null, null);
select throws_ok(
  $$ select wall_signage_file_link('fd520000-0000-0000-0000-000000000003', (select id from _i where k = 'one')) $$,
  '23514', null, 'a document that is not an artwork goes on no piece');
select lives_ok(
  $$ select wall_signage_file_link('fd520000-0000-0000-0000-000000000001', null) $$,
  'the artwork is taken off the piece');
select is(
  (select count(*) from wall_files
    where doc_id = 'fd520000-0000-0000-0000-000000000001' and signage_item_id is not null),
  0::bigint, 'and is back in the drawer');
select wall_signage_file_link('fd520000-0000-0000-0000-000000000001', (select id from _i where k = 'two'));

-- ── Removing a piece ─────────────────────────────────────────────────────────

select lives_ok(
  $$ select wall_signage_remove((select id from _i where k = 'two')) $$,
  'the team removes a piece');
select is(
  (select count(*) from wall_signage_items where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  1::bigint, 'it is gone');
select is(
  (select count(*) from wall_files
    where doc_id = 'fd520000-0000-0000-0000-000000000001' and signage_item_id is null),
  2::bigint, 'its artwork is not: both versions are back in the drawer');
select is(
  (select array[params ->> 'position', params ->> 'artwork'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'signage_removed'),
  array['2', '1'], 'the history says which piece went, and that it had one artwork');

-- ── Who does none of it ──────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', null, '{"store_label": "Mine"}') $$,
  '42501', null, 'another team adds no piece');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a1', (select id from _i where k = 'one'),
       '{"arrival": "arrived"}') $$,
  '42501', null, 'changes none');
select throws_ok(
  $$ select wall_signage_remove((select id from _i where k = 'one')) $$,
  '42501', null, 'removes none');
select throws_ok(
  $$ select wall_signage_file_link('fd520000-0000-0000-0000-000000000001', (select id from _i where k = 'one')) $$,
  '42501', null, 'and ties no artwork to one');
select is(
  (select count(*) from wall_signage_items where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  1::bigint, 'but reads them');
select cmp_ok((select count(*) from wall_signage_types), '=', 6::bigint, 'and the kinds of piece, of its own organisation');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((select count(*) from wall_signage_items), 0::bigint, 'a rep who is not in the module reads no piece');
select is((select count(*) from wall_signage_types), 0::bigint, 'nor the kinds');

reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_signage_save('fb000000-0000-0000-0000-0000000000a3', null, '{"store_label": "Late"}') $$,
  '23514', null, 'a finished wall takes no piece');

reset role;
select tests.clear_auth();
select is(
  has_function_privilege('anon', 'public.wall_signage_save(uuid, uuid, jsonb)', 'execute')
    or has_function_privilege('anon', 'public.wall_signage_remove(uuid)', 'execute')
    or has_function_privilege('anon', 'public.wall_signage_file_link(uuid, uuid)', 'execute'),
  false, 'a visitor who is not signed in calls none of them');
select is(
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename in ('wall_signage_items', 'wall_signage_types')
      and cmd <> 'SELECT'),
  0::bigint, 'and no table takes a write from a client');

select * from finish();
rollback;
