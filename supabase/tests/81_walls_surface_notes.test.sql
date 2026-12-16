-- Display Walls · tests 81 (20261225100000_wall_surface_notes_signed.sql).
--
-- A SURFACE'S SITE NOTES ARE SIGNED: a list on each surface, as a step's.
-- People: Alex (module admin), Kelcy (Design, no hand on step 1), TJ (rep, not
-- in the module). Wall a1 is open.

begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

delete from wall_step_notes;
delete from wall_events where kind = 'step_note_set';
insert into wall_surfaces (id, org_id, wall_id, position, name, kind)
values ('5f000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'fb000000-0000-0000-0000-0000000000a1', 901, 'Endcap test', 'custom');

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_surface_note_add('5f000000-0000-0000-0000-000000000001', '  86 in wide.  ') $$,
  'whoever has step 1 adds a site note');
select lives_ok(
  $$ select wall_surface_note_add('5f000000-0000-0000-0000-000000000001', 'Outlet on the left.') $$,
  'and another');
reset role;
select is(
  (select array_agg(body || '/' || author_id order by body) from wall_step_notes
    where surface_id = '5f000000-0000-0000-0000-000000000001'),
  array['86 in wide./c0000000-0000-0000-0000-000000000021', 'Outlet on the left./c0000000-0000-0000-0000-000000000021'],
  'both stay, trimmed and signed by the session');
select is(
  (select distinct d.key from wall_step_notes n
     join wall_step_definitions d on d.org_id = n.org_id and d.step_no = n.step_no),
  'general', 'they belong to step 1');
select is(
  (select distinct params ->> 'surface' from wall_events where kind = 'step_note_set'),
  'Endcap test', 'the history says which surface');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_surface_note_add('5f000000-0000-0000-0000-000000000001', 'mine') $$,
  '42501', 'This step is with somebody else', 'somebody step 1 is not with adds none');
select is((select count(*) from wall_step_notes), 2::bigint, 'but reads them');
select throws_ok(
  $$ select wall_step_note_edit((select id from wall_step_notes where body like '86%'), 'x') $$,
  '42501', 'Only who wrote a note changes it', 'and does not change them');
reset role;

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_surface_note_add('5f000000-0000-0000-0000-000000000001', '  ') $$,
  '23514', 'A note needs words', 'an empty note is refused');
select lives_ok(
  $$ select wall_step_note_edit((select id from wall_step_notes where body like '86%'), '87 in wide.') $$,
  'its author changes it');
reset role;

-- One brought over, with nobody's name.
update wall_step_notes set author_id = null where body = 'Outlet on the left.';
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_note_remove((select id from wall_step_notes where author_id is null)) $$,
  '42501', 'This step is with somebody else', 'an unsigned note is not anybody''s to remove');
reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_note_edit((select id from wall_step_notes where author_id is null), 'Outlet on the right.') $$,
  'whoever has the step changes it');
reset role;
select is(
  (select author_id from wall_step_notes where body = 'Outlet on the right.'),
  'c0000000-0000-0000-0000-000000000021'::uuid, 'and signs it');

-- A page still open from before saves the whole box.
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select wall_surface_save('fb000000-0000-0000-0000-0000000000a1', '5f000000-0000-0000-0000-000000000001', '{"notes": "From an old page"}');
select wall_surface_save('fb000000-0000-0000-0000-0000000000a1', '5f000000-0000-0000-0000-000000000001', '{"notes": "From an old page, longer"}');
select wall_surface_save('fb000000-0000-0000-0000-0000000000a1', '5f000000-0000-0000-0000-000000000001', '{"notes": ""}');
reset role;
select is(
  (select array_agg(body order by body) from wall_step_notes where surface_id = '5f000000-0000-0000-0000-000000000001'),
  array['87 in wide.', 'From an old page, longer', 'Outlet on the right.'],
  'it becomes one signed note, changed in place, and emptying the box removes nothing');

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((select count(*) from wall_step_notes), 0::bigint, 'somebody outside the module reads none');
select throws_ok(
  $$ select wall_surface_note_add('5f000000-0000-0000-0000-000000000001', 'hello') $$,
  null, null, 'and adds none');
reset role;

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select wall_surface_remove('5f000000-0000-0000-0000-000000000001');
reset role;
select is(
  (select count(*) from wall_step_notes where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  0::bigint, 'removing the surface removes its notes');

select * from finish();
rollback;
