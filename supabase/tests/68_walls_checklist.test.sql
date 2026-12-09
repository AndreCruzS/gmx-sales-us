-- Display Walls · tests 68 (20261212100000_wall_checklist.sql).
--
-- MARKETING'S CHECKLIST. After the take-off is sent Marketing goes through
-- everything once more and writes it in a spreadsheet: that spreadsheet has
-- its own drawer on step 4, and beside it somebody records that it was seen
-- and APPROVED — by whom (a name: the people who approve are not all in the
-- module), who recorded it and when. The approval is of ONE VERSION: a new
-- version is not approved.
--
-- People: Alex and Gabriela (module admins), Kelcy (wall-only, Design; here
-- put with the Marketing step of the wall), David (wall-only, Installation),
-- TJ (rep, not in the module), the other organisation's admin.
-- Walls: a1 open, a3 finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

delete from wall_events
 where wall_id = 'fb000000-0000-0000-0000-0000000000a1'
   and (kind like 'file\_%' or kind like 'checklist\_%');

insert into storage.objects (bucket_id, name)
select 'walls', '11111111-1111-1111-1111-111111111111/fb000000-0000-0000-0000-0000000000a1/' || v.id || '/original.' || v.ext
from (values
  ('fd680000-0000-0000-0000-000000000001', 'xlsx'), ('fd680000-0000-0000-0000-000000000002', 'xlsx'),
  ('fd680000-0000-0000-0000-000000000003', 'png'), ('fd680000-0000-0000-0000-000000000004', 'xlsx'),
  ('fd680000-0000-0000-0000-000000000005', 'xlsx'), ('fd680000-0000-0000-0000-000000000006', 'xlsx')
) as v(id, ext);

-- A checklist on the FINISHED wall.
insert into wall_files (id, org_id, wall_id, kind, doc_id, storage_path, file_name, mime_type, size_bytes)
values ('fd680000-0000-0000-0000-0000000000a3', '11111111-1111-1111-1111-111111111111',
        'fb000000-0000-0000-0000-0000000000a3', 'checklist',
        'fd680000-0000-0000-0000-0000000000a3', 'done68/original.xlsx', 'Done.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 10);

-- Kelcy is given the Marketing step of the wall.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_step_people_set('fb000000-0000-0000-0000-0000000000a1', 4,
  array['c0000000-0000-0000-0000-000000000022']::uuid[]);
reset role;

-- ── The drawer ───────────────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_file_add('fd680000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-0000000000a1',
       'checklist', null, 'Checklist.xlsx',
       'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 9000, 'xlsx', false, null, null) $$,
  'whoever has the Marketing step adds the checklist');
select is(
  (select array[step_no::text, params ->> 'kind'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'file_added'
      and params ->> 'name' = 'Checklist.xlsx'),
  array['4', 'checklist'], 'the history has it on step 4, in its drawer');
select lives_ok(
  $$ select wall_folder_create('fb000000-0000-0000-0000-0000000000a1', 'checklist', null, 'Rounds') $$,
  'the drawer takes folders like any other');
select wall_file_add('fd680000-0000-0000-0000-000000000003', 'fb000000-0000-0000-0000-0000000000a1',
  'marketing', null, 'Brochure.png', 'image/png', 10, 'png', false, null, null);

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_file_add('fd680000-0000-0000-0000-000000000004', 'fb000000-0000-0000-0000-0000000000a1',
       'checklist', null, 'Mine.xlsx',
       'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 10, 'xlsx', false, null, null) $$,
  '42501', null, 'another team adds none');

-- ── Approving ────────────────────────────────────────────────────────────────

select throws_ok(
  $$ select wall_checklist_approve('fd680000-0000-0000-0000-000000000001', 'Alexandra') $$,
  '42501', null, 'another team records no approval');

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_checklist_approve('fd680000-0000-0000-0000-000000000001', 'Alexandra') $$,
  '42501', null, 'nor does a rep who is not in the module');

reset role;
select tests.authenticate_as('alex@acme.test', 'acme-test');
select throws_ok(
  $$ select wall_checklist_approve('fd680000-0000-0000-0000-000000000001', 'Alexandra') $$,
  '42501', null, 'nor the other organisation''s admin');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_checklist_approve('fd680000-0000-0000-0000-000000000001', '   ') $$,
  '23514', 'Say who approved it', 'an approval says who approved');
select throws_ok(
  $$ select wall_checklist_approve('fd680000-0000-0000-0000-000000000001', repeat('x', 121)) $$,
  '23514', null, 'in a name, not a paragraph');
select throws_ok(
  $$ select wall_checklist_approve('fd680000-0000-0000-0000-000000000003', 'Alexandra') $$,
  '23514', 'Only a checklist is approved here', 'a marketing sheet is not approved this way');
select lives_ok(
  $$ select wall_checklist_approve('fd680000-0000-0000-0000-000000000001', '  Alexandra ') $$,
  'whoever has the Marketing step records the approval');
select is(
  (select approved_name from wall_files where id = 'fd680000-0000-0000-0000-000000000001'),
  'Alexandra', 'by the name given, trimmed');
select is(
  (select approved_by from wall_files where id = 'fd680000-0000-0000-0000-000000000001'),
  (select (wall_me() ->> 'membership_id')::uuid), 'with who recorded it');
select ok(
  (select approved_at is not null from wall_files where id = 'fd680000-0000-0000-0000-000000000001'),
  'and when');
select is(
  (select array[step_no::text, params ->> 'name', params ->> 'by', params ->> 'version'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'checklist_approved'),
  array['4', 'Checklist.xlsx', 'Alexandra', '1'], 'the history says which checklist, and by whom');
select throws_ok(
  $$ select wall_checklist_approve('fd680000-0000-0000-0000-000000000001', 'Keicyane') $$,
  '23514', 'This version is already approved', 'a version is approved once');
select is(
  (select x ->> 'approved_name'
     from jsonb_array_elements(wall_detail('fb000000-0000-0000-0000-0000000000a1') -> 'files') x
    where x ->> 'id' = 'fd680000-0000-0000-0000-000000000001'),
  'Alexandra', 'the page is handed who approved');

-- ── A new version is not approved ────────────────────────────────────────────

select wall_file_add('fd680000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-0000000000a1',
  'checklist', null, 'Checklist rev.xlsx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 9100, 'xlsx', false, null, null,
  'fd680000-0000-0000-0000-000000000001');
select is(
  (select approved_at from wall_files where id = 'fd680000-0000-0000-0000-000000000002'),
  null::timestamptz, 'a new version of the checklist starts not approved');
select ok(
  (select approved_at is not null from wall_files where id = 'fd680000-0000-0000-0000-000000000001'),
  'the version before it keeps the approval it had');

-- A second checklist, replaced before anybody said yes to its first version.
select wall_file_add('fd680000-0000-0000-0000-000000000005', 'fb000000-0000-0000-0000-0000000000a1',
  'checklist', null, 'Signs.xlsx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 10, 'xlsx', false, null, null);
select wall_file_add('fd680000-0000-0000-0000-000000000006', 'fb000000-0000-0000-0000-0000000000a1',
  'checklist', null, 'Signs rev.xlsx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 10, 'xlsx', false, null, null,
  'fd680000-0000-0000-0000-000000000005');
select throws_ok(
  $$ select wall_checklist_approve('fd680000-0000-0000-0000-000000000005', 'Alexandra') $$,
  '23514', 'A newer version of this checklist was added: approve that one',
  'a version that was replaced is not what gets approved');
select is(
  (select approved_at from wall_files where id = 'fd680000-0000-0000-0000-000000000005'),
  null::timestamptz, 'and it stays not approved');

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_checklist_approve('fd680000-0000-0000-0000-000000000002', 'Alex Mattos') $$,
  'an admin of the module approves the new version');
select is(
  (select params ->> 'version' from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'checklist_approved'
      and params ->> 'by' = 'Alex Mattos'),
  '2', 'and the history says which version');

-- ── Taking it back ───────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_checklist_unapprove('fd680000-0000-0000-0000-000000000002') $$,
  '42501', null, 'another team takes no approval back');

reset role;
select tests.authenticate_as('alex@acme.test', 'acme-test');
select throws_ok(
  $$ select wall_checklist_unapprove('fd680000-0000-0000-0000-000000000002') $$,
  '42501', null, 'nor does the other organisation''s admin');

reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select lives_ok(
  $$ select wall_checklist_unapprove('fd680000-0000-0000-0000-000000000002') $$,
  'whoever may record an approval takes one back');
select is(
  (select array[approved_at::text, approved_by::text, approved_name] from wall_files
    where id = 'fd680000-0000-0000-0000-000000000002'),
  array[null, null, null]::text[], 'and nothing of it is left on the version');
select is(
  (select array[params ->> 'name', params ->> 'by', params ->> 'version'] from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind = 'checklist_approval_removed'),
  array['Checklist rev.xlsx', 'Alex Mattos', '2'], 'the history says whose approval was taken back');
select throws_ok(
  $$ select wall_checklist_unapprove('fd680000-0000-0000-0000-000000000002') $$,
  '23514', 'This version is not approved', 'what is not approved is not taken back');

-- ── A finished wall ──────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('alexm@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_checklist_approve('fd680000-0000-0000-0000-0000000000a3', 'Alex Mattos') $$,
  '23514', null, 'a finished wall records no approval');
select throws_ok(
  $$ select wall_checklist_unapprove('fd680000-0000-0000-0000-0000000000a3') $$,
  '23514', null, 'and takes none back');
select throws_ok(
  $$ select wall_file_move('fd680000-0000-0000-0000-000000000002', 'marketing') $$,
  '23514', null, 'a checklist is not moved to another drawer');

-- ── What the table holds, and who may call what ──────────────────────────────

reset role;
select tests.clear_auth();
select throws_ok(
  $$ update wall_files set approved_name = 'Nobody' where id = 'fd680000-0000-0000-0000-000000000003' $$,
  '23514', null, 'a name with no day is not an approval');
select throws_ok(
  $$ update wall_files set approved_at = now(), approved_name = 'Somebody',
            approved_by = 'c0000000-0000-0000-0000-000000000022'
      where id = 'fd680000-0000-0000-0000-000000000003' $$,
  '23514', null, 'and only a checklist carries one');
select is(private.wall_file_step_key('checklist'), 'marketing', 'the checklist is Marketing''s drawer');
select is(
  (select bool_or(has_function_privilege('anon', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('wall_checklist_approve', 'wall_checklist_unapprove')),
  false, 'a visitor who is not signed in calls neither');
select is(
  (select bool_and(has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('wall_checklist_approve', 'wall_checklist_unapprove')),
  true, 'a signed-in person can');
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'wall\_checklist\_%'),
  2::bigint, 'two functions, to approve and to take back');
select is(
  (select count(*) from wall_files where approved_at is not null and kind <> 'checklist'),
  0::bigint, 'and no other kind of document is approved');

select * from finish();
rollback;
