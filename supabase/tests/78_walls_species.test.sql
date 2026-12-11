-- Display Walls · tests 78 (20261222100000_wall_species.sql).
--
-- THE SPECIES OF A PROJECT (11 Dec 2026): tags said on step 1 that Design &
-- Rendering works from and may correct. Each change is a line of the history.
--
-- People: Deon (Sales: step 1's team), Kelcy (Design: step 2's), David
-- (Installation), Alex of the other organisation.

begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create temp table _w (id uuid);
grant select, insert on _w to authenticated;
create or replace function pg_temp.w() returns uuid language sql as $$ select id from _w $$;

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
insert into _w select wall_create('d0000000-0000-0000-0000-000000000001');
select is((select species from walls where id = pg_temp.w()), '{}'::text[], 'a project starts with no species');
select is(
  wall_species_set(pg_temp.w(), array['  Thermo  Ayous ', 'Cumaru', 'thermo ayous', '', 'Ipe']),
  array['Thermo Ayous', 'Cumaru', 'Ipe'],
  'step 1 says them: trimmed, a name once whatever its letters, in the order given');
reset role;
select is(
  (select array[step_no::text, params -> 'added' ->> 0, jsonb_array_length(params -> 'added')::text,
                jsonb_array_length(params -> 'removed')::text]
     from wall_events where wall_id = pg_temp.w() and kind = 'species_set'),
  array['1', 'Thermo Ayous', '3', '0'], 'the history has it on step 1, with what was added');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is(
  wall_species_set(pg_temp.w(), array['Thermo Ayous', 'Garapa', 'Ipe']),
  array['Thermo Ayous', 'Garapa', 'Ipe'], 'Design & Rendering corrects them');
reset role;
select is(
  (select array[params -> 'added' ->> 0, params -> 'removed' ->> 0, actor_id::text]
     from wall_events where wall_id = pg_temp.w() and kind = 'species_set' order by seq desc limit 1),
  array['Garapa', 'Cumaru', 'c0000000-0000-0000-0000-000000000022'],
  'and the history says what came in and what went out, and who');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select wall_species_set(pg_temp.w(), array['ipe', 'THERMO AYOUS', 'Garapa']);
reset role;
select is(
  (select count(*) from wall_events where wall_id = pg_temp.w() and kind = 'species_set'),
  2::bigint, 'the same names again leave no line');
select is(
  (select species from walls where id = pg_temp.w()), array['Thermo Ayous', 'Garapa', 'Ipe'],
  'and change nothing');

select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_species_set(pg_temp.w(), array['Oak']) $$,
  '42501', 'The species are said by step 1 and by Design & Rendering', 'another step''s person does not change them');
select is(
  (select species from walls where id = pg_temp.w()), array['Thermo Ayous', 'Garapa', 'Ipe'],
  'but reads them, as every member does');
update walls set species = array['Oak'] where id = pg_temp.w();
reset role;
select is(
  (select species from walls where id = pg_temp.w()), array['Thermo Ayous', 'Garapa', 'Ipe'],
  'nor by hand: a row written directly is not written');

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_species_set(pg_temp.w(), array[repeat('a', 41)]) $$,
  '23514', 'A species'' name has forty characters at most', 'a name is a name, not a paragraph');
select throws_ok(
  $$ select wall_species_set(pg_temp.w(), (select array_agg('S' || n) from generate_series(1, 21) n)) $$,
  '23514', 'A project names twenty species at most', 'twenty at most');
select is(wall_species_set(pg_temp.w(), null), '{}'::text[], 'all of them can be taken out');
reset role;

select tests.authenticate_as('alex@acme.test', 'acme-test');
select throws_ok(
  $$ select wall_species_set(pg_temp.w(), array['Oak']) $$, '42501', null, 'another organisation changes nothing');
reset role;

select * from finish();
rollback;
