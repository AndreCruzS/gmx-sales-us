-- Display Walls · tests 82 (20261226100000_wall_notes_every_step.sql).
--
-- EVERY STEP KEEPS ITS NOTES THE SAME WAY: steps 1, 7, 8 and 9 take signed
-- notes as the others do, and the three old boxes, saved by a page still open
-- from before, become signed notes.
-- People: Alex (module admin), Kelcy (Design, no hand on these steps).

begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

delete from wall_step_notes;
create or replace function pg_temp.n(p_key text) returns int language sql as $$
  select step_no from public.wall_step_definitions
   where org_id = '11111111-1111-1111-1111-111111111111' and key = p_key $$;
create or replace function pg_temp.notes(p_key text) returns text[] language sql as $$
  select array_agg(body order by body) from public.wall_step_notes
   where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and step_no = pg_temp.n(p_key) $$;
update walls set request_notes = null, production_notes = null
 where id = 'fb000000-0000-0000-0000-0000000000a1';
delete from wall_installations where wall_id = 'fb000000-0000-0000-0000-0000000000a1';

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  format($$ select wall_step_note_add('fb000000-0000-0000-0000-0000000000a1', %s, 'Note of %s') $$, pg_temp.n(k), k),
  k || ' takes a signed note')
  from unnest(array['general', 'production', 'shipping', 'installation']) k;
reset role;
select is((select count(distinct step_no) from wall_step_notes
            where author_id = 'c0000000-0000-0000-0000-000000000021'), 4::bigint, 'one on each, signed');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  format($$ select wall_step_note_add('fb000000-0000-0000-0000-0000000000a1', %s, 'mine') $$, pg_temp.n('general')),
  '42501', 'This step is with somebody else', 'not from somebody the step is not with');
select is((select count(*) from wall_step_notes), 4::bigint, 'who reads them all');
reset role;

-- A page still open from before saves the whole box.
delete from wall_step_notes;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select wall_update('fb000000-0000-0000-0000-0000000000a1', '{"request_notes": "Two walls"}');
select wall_update('fb000000-0000-0000-0000-0000000000a1', '{"request_notes": "Two walls, oak"}');
select wall_update('fb000000-0000-0000-0000-0000000000a1', '{"request_notes": ""}');
select wall_update('fb000000-0000-0000-0000-0000000000a1', '{"next_action": "Call the store"}');
select wall_production_note('fb000000-0000-0000-0000-0000000000a1', 'From Houston');
select wall_production_note('fb000000-0000-0000-0000-0000000000a1', 'From Miami');
select wall_production_note('fb000000-0000-0000-0000-0000000000a1', '');
select wall_installation_set('fb000000-0000-0000-0000-0000000000a1', '{"notes": "Jorge"}');
select wall_installation_set('fb000000-0000-0000-0000-0000000000a1', '{"notes": "Jorge in January"}');
select wall_installation_set('fb000000-0000-0000-0000-0000000000a1', '{"installed_by": "Jorge"}');
reset role;
select is(pg_temp.notes('general'), array['Two walls, oak'],
  'Request notes become one signed note, changed in place; emptying the box removes nothing');
select is(pg_temp.notes('production'), array['From Miami'], 'Production''s too');
select is(pg_temp.notes('installation'), array['Jorge in January'], 'and Installation''s, which its other fields leave alone');
select is((select array_agg(distinct author_id) from wall_step_notes),
  array['c0000000-0000-0000-0000-000000000021'::uuid], 'all signed by the session');

-- Somebody else's note is never written over by an old box.
update wall_step_notes set author_id = null;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select wall_installation_set('fb000000-0000-0000-0000-0000000000a1', '{"notes": "David in February"}');
select throws_ok(
  format($$ select wall_update('fb000000-0000-0000-0000-0000000000a1', jsonb_build_object('request_notes', %L)) $$, repeat('x', 4001)),
  '23514', 'A note has four thousand characters at most', 'a note too long is refused');
reset role;
select is(pg_temp.notes('installation'), array['David in February', 'Jorge in January'],
  'an old box adds to a note that is not its writer''s');
select ok(not has_function_privilege('authenticated', 'private.wall_step_note_put(uuid,uuid,text,text,text)', 'execute'),
  'and the helper is nobody''s to call');

select * from finish();
rollback;
