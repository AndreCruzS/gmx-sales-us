-- Display Walls · tests 76 (20261220100000_wall_step_notes_signed.sql).
--
-- A STEP'S NOTES ARE SIGNED (11 Dec 2026): a step keeps a list of notes, each
-- with who wrote it; only its author changes or removes it. Who may add one
-- is who has the step.
--
-- People: Alex and Gabriela (module admins), Kelcy (Design: step 2 is hers),
-- David (Installation), TJ (rep, not in the module). Walls: a1 open, a3
-- finished, a4 the other organisation's.

begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

delete from wall_step_notes;
delete from wall_events where kind = 'step_note_set';

-- ── Adding ───────────────────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_note_add('fb000000-0000-0000-0000-0000000000a1', 2, '  Dealer wants the darker cedar.  ') $$,
  'whoever has the step adds a note');
reset role;
select is(
  (select array[body, author_id::text, step_no::text, (edited_at is null)::text] from wall_step_notes),
  array['Dealer wants the darker cedar.', 'c0000000-0000-0000-0000-000000000022', '2', 'true'],
  'it is kept trimmed, signed by the session, on its step, not edited');

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_note_add('fb000000-0000-0000-0000-0000000000a1', 2, 'Logo bigger on the header.') $$,
  'an admin of the module adds another');
reset role;
select is(
  (select count(*) from wall_step_notes
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and step_no = 2),
  2::bigint, 'the step keeps both: one does not overwrite the other');

select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_step_note_add('fb000000-0000-0000-0000-0000000000a1', 2, 'mine too') $$,
  '42501', 'This step is with somebody else', 'somebody the step is not with adds none');
select is(
  (select count(*) from wall_step_notes), 2::bigint, 'but reads them, as every member does');
reset role;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_note_add('fb000000-0000-0000-0000-0000000000a1', 2, '   ') $$,
  '23514', 'A note needs words', 'an empty note is refused');
select throws_ok(
  $$ select wall_step_note_add('fb000000-0000-0000-0000-0000000000a1', 2, repeat('a', 4001)) $$,
  '23514', 'A note has four thousand characters at most', 'so is one too long');
select throws_ok(
  $$ insert into wall_step_notes (org_id, wall_id, step_no, author_id, body)
     values ('11111111-1111-1111-1111-111111111111', 'fb000000-0000-0000-0000-0000000000a1', 2,
             'c0000000-0000-0000-0000-000000000021', 'signed as Alex') $$,
  '42501', null, 'a note is not inserted by hand');
reset role;

-- ── Changing: the author, nobody else ────────────────────────────────────────

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_note_edit((select id from wall_step_notes where body like 'Dealer wants%'), 'changed by the admin') $$,
  '42501', 'Only who wrote a note changes it', 'an admin of the module does not change somebody else''s note');
select throws_ok(
  $$ select wall_step_note_remove((select id from wall_step_notes where body like 'Dealer wants%')) $$,
  '42501', 'Only who wrote a note changes it', 'nor removes it');
reset role;

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_note_edit((select id from wall_step_notes where body like 'Dealer wants%'), 'Dealer wants the darker cedar on the counter.') $$,
  'its author changes it');
reset role;
select is(
  (select array[body, author_id::text, (edited_at is not null)::text] from wall_step_notes where body like 'Dealer wants%'),
  array['Dealer wants the darker cedar on the counter.', 'c0000000-0000-0000-0000-000000000022', 'true'],
  'the words are the new ones, the name is still hers, and it says it was edited');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_note_edit((select id from wall_step_notes where body like 'Dealer wants%'), '  ') $$,
  '23514', 'A note needs words', 'a note is not changed into nothing');
select lives_ok(
  $$ select wall_step_note_edit((select id from wall_step_notes where body like 'Dealer wants%'), 'Dealer wants the darker cedar on the counter.') $$,
  'the same words again are taken');
reset role;
select is(
  (select array_agg((params ->> 'had') || '>' || (params ->> 'has') order by seq) from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'step_note_set'),
  array['false>true', 'false>true', 'true>true'],
  'the history has two notes written and one changed, and no line for the same words');

-- ── Removing ─────────────────────────────────────────────────────────────────

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_note_remove((select id from wall_step_notes where body like 'Logo bigger%')) $$,
  'its author removes a note');
reset role;
select is(
  (select array_agg(body) from wall_step_notes where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  array['Dealer wants the darker cedar on the counter.'], 'the other one stays');

-- ── A finished project, another organisation, somebody outside ───────────────

update walls set completed_at = now(), completed_by = 'c0000000-0000-0000-0000-000000000021'
 where id = 'fb000000-0000-0000-0000-0000000000a1';
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_note_edit((select id from wall_step_notes where body like 'Dealer wants%'), 'after the end') $$,
  null, null, 'a finished project''s note is not changed, even by its author');
reset role;
update walls set completed_at = null, completed_by = null
 where id = 'fb000000-0000-0000-0000-0000000000a1';

select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_note_add('fb000000-0000-0000-0000-0000000000a4', 2, 'hello') $$,
  null, null, 'another organisation''s project takes no note');
reset role;

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(
  (select count(*) from wall_step_notes), 0::bigint, 'somebody outside the module reads no note');
select throws_ok(
  $$ select wall_step_note_add('fb000000-0000-0000-0000-0000000000a1', 2, 'hello') $$,
  null, null, 'and adds none');
reset role;

-- ── A page still open from before the change ─────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_step_note_set('fb000000-0000-0000-0000-0000000000a1', 2, 'Saved from an old page.') $$,
  'the old single-note save still passes');
reset role;
select is(
  (select array_agg(body order by created_at) from wall_step_notes where wall_id = 'fb000000-0000-0000-0000-0000000000a1'),
  array['Dealer wants the darker cedar on the counter.', 'Saved from an old page.'],
  'and becomes one more signed note: nothing is overwritten');

select * from finish();
rollback;
