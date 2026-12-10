-- Display Walls · tests 71 (20261215100000_wall_step_notes.sql).
--
-- A STEP HAS NOTES (Alex Mattos, 10 Dec 2026). Design & Rendering had nowhere
-- to write an observation that stays, so he was writing them as comments —
-- which stay, and which nobody can change. Every step now keeps a note of its
-- own: written and changed by whoever has the step (its team, whoever is with
-- it, an admin of the module), with who changed it last and when.
--
-- People: Alex and Gabriela (module admins), Kelcy (wall-only, Design: step 2
-- is hers), David (wall-only, Installation), TJ (rep, not in the module), the
-- other organisation's admin. Walls: a1 open, a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'step_note_set';

-- ── Writing ──────────────────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_note_set('fb000000-0000-0000-0000-0000000000a1', 2, '  Dealer wants the darker cedar on the counter.  ') $$,
  'whoever has the step writes its note');
reset role;
select is(
  (select notes from wall_steps where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and step_no = 2),
  'Dealer wants the darker cedar on the counter.', 'it is kept, trimmed');
select is(
  (select notes_by from wall_steps where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and step_no = 2),
  'c0000000-0000-0000-0000-000000000022'::uuid, 'with who wrote it');
select ok(
  (select notes_at is not null from wall_steps where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and step_no = 2),
  'and when');
select is(
  (select array[step_no::text, params ->> 'had', params ->> 'has'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'step_note_set'),
  array['2', 'false', 'true'], 'the history says the step''s note was written');
select is(
  (select notes from wall_steps where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and step_no = 3),
  null::text, 'another step''s note is its own');

-- ── Changing it: the same text is not a change ───────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_note_set('fb000000-0000-0000-0000-0000000000a1', 2, 'Dealer wants the darker cedar on the counter.') $$,
  'the same words again are taken');
reset role;
select is(
  (select count(*) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'step_note_set'),
  1::bigint, 'and write no second line in the history');

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_note_set('fb000000-0000-0000-0000-0000000000a1', 2, 'Darker cedar on the counter; logo bigger.') $$,
  'an admin of the module changes it');
reset role;
select is(
  (select array[s.notes, (s.notes_by <> 'c0000000-0000-0000-0000-000000000022')::text] from wall_steps s
    where s.wall_id = 'fb000000-0000-0000-0000-0000000000a1' and s.step_no = 2),
  array['Darker cedar on the counter; logo bigger.', 'true'], 'the note is the new one, and the name on it is the admin''s');

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_note_set('fb000000-0000-0000-0000-0000000000a1', 2, '   ') $$,
  'a note is emptied');
reset role;
select is(
  (select notes from wall_steps where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and step_no = 2),
  null::text, 'and nothing is kept in its place');
select is(
  (select array[params ->> 'had', params ->> 'has'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'step_note_set'
      and params ->> 'has' = 'false'),
  array['true', 'false'], 'the history says it was cleared');

-- ── Who may, and what is refused ─────────────────────────────────────────────

select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_step_note_set('fb000000-0000-0000-0000-0000000000a1', 2, 'Mine') $$,
  '42501', null, 'somebody of another step writes nothing on this one');
reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_note_set('fb000000-0000-0000-0000-0000000000a1', 2, 'Rep') $$,
  '42501', null, 'nor does a rep who is not in the module');
reset role;
select tests.authenticate_as('alex@acme.test', 'acme-test');
select throws_ok(
  $$ select wall_step_note_set('fb000000-0000-0000-0000-0000000000a1', 2, 'Theirs') $$,
  '42501', null, 'nor the other organisation''s admin');

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_note_set('fb000000-0000-0000-0000-0000000000a1', 42, 'Nowhere') $$,
  '23514', null, 'a step the project has not takes no note');
select throws_ok(
  $$ select wall_step_note_set('fb000000-0000-0000-0000-0000000000a1', 2, repeat('x', 4001)) $$,
  '23514', null, 'a note has four thousand characters at most');
select throws_ok(
  $$ select wall_step_note_set('fb000000-0000-0000-0000-0000000000a3', 2, 'Late') $$,
  '23514', null, 'a finished wall''s steps take no note');

-- ── What the page is handed, and who may call ────────────────────────────────

select wall_step_note_set('fb000000-0000-0000-0000-0000000000a1', 4, 'Brochure approved by the store.');
select is(
  (select x ->> 'notes'
     from jsonb_array_elements(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'steps') x
    where x ->> 'step_no' = '4'),
  'Brochure approved by the store.', 'the page is handed each step''s note');

reset role;
select tests.clear_auth();
select is(
  has_function_privilege('anon', 'public.wall_step_note_set(uuid, int, text)', 'execute'),
  false, 'a visitor who is not signed in cannot call it');
select is(
  has_function_privilege('authenticated', 'public.wall_step_note_set(uuid, int, text)', 'execute'),
  true, 'a signed-in person can');

select * from finish();
rollback;
