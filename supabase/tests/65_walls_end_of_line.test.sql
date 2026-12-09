-- Display Walls · tests 65 (20261209100000_wall_end_of_line.sql).
--
-- THE END OF THE LINE, as Gabriela works it (meeting of 8 Dec 2026):
--
-- · Step 6 says THE PRINT ORDER — the print shop's own number and the day it
--   promises the pieces — and cannot be completed without both: Production is
--   handed a project it can ask the printer about.
-- · Production keeps a note of what happened (where the wood came from).
-- · The delivery says what the freight cost and carries a tracking link.
-- · Installation is OPTIONAL: a project is finished once every other step is
--   closed, and a finished project stays open for Installation alone — its
--   day, its crew, its photos, its notes, its people — and for nothing else.
--
-- People: Gabriela (module admin), Kelcy (Design), David (Installation),
-- Bianca (in the module, on no team).

begin;
create extension if not exists pgtap with schema extensions;
select plan(63);

create temp table _w (k text primary key, id uuid);
grant select, insert on _w to authenticated;
create or replace function pg_temp.w(text) returns uuid language sql as $$ select id from _w where k = $1 $$;
create or replace function pg_temp.status(p_wall uuid, p_step int) returns text language sql as $$
  select status::text from public.wall_steps where wall_id = p_wall and step_no = p_step $$;
-- Completes steps 1..n in turn, saying the print order on the way when it passes step 6.
-- Dealer Approval is skipped on the way (no dealer to ask here; file 66 has the
-- rounds), which lets step 2 be completed like any step.
create or replace function pg_temp.upto(p_wall uuid, p_n int) returns void language plpgsql as $$
begin
  for i in 1..p_n loop
    if i = 2 then
      perform public.wall_step_action(p_wall, 3, 'skip', 'No dealer to ask');
    end if;
    continue when i = 3;
    if i = 6 then
      perform public.wall_print_order_set(p_wall, '{"print_order_no": "1523", "print_expected_on": "2026-12-20"}');
    end if;
    perform public.wall_step_action(p_wall, i, 'complete');
  end loop;
end $$;

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _w select k, wall_create('d0000000-0000-0000-0000-000000000001') from unnest(array['a', 'b', 'c', 'e']) k;
select pg_temp.upto(pg_temp.w('a'), 5);
select pg_temp.upto(pg_temp.w('b'), 5);
select pg_temp.upto(pg_temp.w('c'), 5);
reset role;

-- ── The print order ──────────────────────────────────────────────────────────

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok(
  $$ select wall_print_order_set(pg_temp.w('a'), '{"print_order_no": "1730"}') $$,
  '42501', null, 'somebody who has no part in step 6 does not say the print order');
reset role;

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_print_order_set(pg_temp.w('a'), '{"print_order_no": "  1730 ", "print_expected_on": "2026-12-16"}') $$,
  'the print shop''s number and the day it promised are said');
select is(
  (select print_order_no || ' / ' || print_expected_on from walls where id = pg_temp.w('a')),
  '1730 / 2026-12-16', 'kept, tidied');
select is(
  (select (select string_agg(key, ',' order by key) from jsonb_object_keys(params -> 'fields') key)
     from wall_events where wall_id = pg_temp.w('a') and kind = 'print_order_set'),
  'print_expected_on,print_order_no', 'and in the history of step 6');
select wall_print_order_set(pg_temp.w('a'), '{"print_order_no": "1730", "print_expected_on": "2026-12-16"}');
select is(
  (select count(*) from wall_events where wall_id = pg_temp.w('a') and kind = 'print_order_set'),
  1::bigint, 'saying the same again leaves no second line');
select throws_ok(
  $$ select wall_print_order_set(pg_temp.w('a'), '{"print_colour": "red"}') $$,
  '23514', null, 'an unknown field is refused');
select throws_ok(
  $$ select wall_print_order_set(pg_temp.w('a'), '{"print_expected_on": "next Wednesday"}') $$,
  '23514', null, 'and a day that is not one');
select wall_step_people_set(pg_temp.w('a'), 6, array['c0000000-0000-0000-0000-000000000001']::uuid[]);
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_print_order_set(pg_temp.w('a'), '{"print_expected_on": "2026-12-18"}') $$,
  'somebody with step 6 corrects the day');
reset role;

-- Step 6 is not completed without it.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_step_action(pg_temp.w('b'), 6, 'complete') $$,
  '23514', null, 'step 6 is not completed with no print order said');
select wall_print_order_set(pg_temp.w('b'), '{"print_order_no": "1731"}');
select throws_ok(
  $$ select wall_step_action(pg_temp.w('b'), 6, 'complete') $$,
  '23514', null, 'nor with its number alone');
select wall_print_order_set(pg_temp.w('b'), '{"print_expected_on": "2026-12-17"}');
select lives_ok(
  $$ select wall_step_action(pg_temp.w('b'), 6, 'complete') $$,
  'with the number and the day, it is');
select is(pg_temp.status(pg_temp.w('b'), 7), 'in_progress', 'and Production starts');
-- Once the step is completed the order is corrected, never emptied: that
-- would be the way round the rule.
select throws_ok(
  $$ select wall_print_order_set(pg_temp.w('b'), '{"print_order_no": ""}') $$,
  '23514', null, 'the number of a completed step 6 is not emptied');
select throws_ok(
  $$ select wall_print_order_set(pg_temp.w('b'), '{"print_expected_on": null}') $$,
  '23514', null, 'nor its day');
select lives_ok(
  $$ select wall_print_order_set(pg_temp.w('b'), '{"print_order_no": "1731-B"}') $$,
  'but corrected, when the print shop renumbers it');
select wall_print_order_set(pg_temp.w('b'), '{"print_order_no": "1731"}');
select lives_ok(
  $$ select wall_step_action(pg_temp.w('c'), 6, 'skip', 'This wall has no signage') $$,
  'a project with no signage still skips step 6, with no print order');
select is(
  (select array[d ->> 'print_order_no', d ->> 'print_expected_on']
     from (select wall_detail(pg_temp.w('b')) -> 'wall' as d) x),
  array['1731', '2026-12-17'], 'the page reads the print order');

-- The order's own document has a drawer on step 6.
select is(private.wall_file_step_key('print_order'), 'signage', 'the print order''s document belongs to step 6');
select throws_ok(
  $$ select wall_file_add('fd650000-0000-0000-0000-000000000001', pg_temp.w('b'),
       'print_order', null, 'order-1731.pdf', 'application/pdf', 1000, 'pdf', false, null, null) $$,
  '23514', 'Upload the file first', 'and is taken as a document (it only wants its file uploaded first)');

-- ── Production's note ────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('david@installer.test', 'gmx-us');
select throws_ok(
  $$ select wall_production_note(pg_temp.w('b'), 'mine') $$,
  '42501', null, 'somebody who has no part in Production writes no note there');
reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_production_note(pg_temp.w('b'), '  Wall wood left Houston; the prefinished went from Miami.  ') $$,
  'Production writes what happened');
select is(
  (select wall_detail(pg_temp.w('b')) -> 'wall' ->> 'production_notes'),
  'Wall wood left Houston; the prefinished went from Miami.', 'the page reads it, tidied');
select is(
  (select count(*) from wall_events where wall_id = pg_temp.w('b') and kind = 'production_note_set'),
  1::bigint, 'and the history says it was written');
select wall_production_note(pg_temp.w('b'), '   ');
select is((select production_notes from walls where id = pg_temp.w('b')), null, 'emptied, it is empty');

-- ── The delivery: what the freight cost, and a link to follow it ─────────────

select lives_ok(
  $$ select wall_delivery_set(pg_temp.w('b'), '{"freight_cost": " 1000.5 ", "tracking_url": "https://www.estes-express.com/track?pro=221955967"}') $$,
  'the freight''s cost and a tracking link are written');
select is(
  (select freight_cost::text || ' | ' || tracking_url from wall_deliveries where wall_id = pg_temp.w('b')),
  '1000.50 | https://www.estes-express.com/track?pro=221955967', 'the cost as money, the link as it is');
select throws_ok(
  $$ select wall_delivery_set(pg_temp.w('b'), '{"freight_cost": "about a thousand"}') $$,
  '23514', null, 'a cost is an amount');
select throws_ok(
  $$ select wall_delivery_set(pg_temp.w('b'), '{"freight_cost": "-5"}') $$,
  '23514', null, 'and not below zero');
select throws_ok(
  $$ select wall_delivery_set(pg_temp.w('b'), '{"tracking_url": "javascript:alert(1)"}') $$,
  '23514', null, 'a link that is not a web address is refused');
select throws_ok(
  $$ select wall_delivery_set(pg_temp.w('b'), '{"tracking_url": "estes-express.com/track"}') $$,
  '23514', null, 'and one with no http in front');
select is(
  (select (params -> 'fields') ? 'freight_cost' and (params -> 'fields') ? 'tracking_url'
     from wall_events where wall_id = pg_temp.w('b') and kind = 'delivery_changed' order by seq limit 1),
  true, 'both are in the delivery''s history');
select is(
  (select array[d ->> 'freight_cost', d ->> 'tracking_url']
     from (select wall_detail(pg_temp.w('b')) -> 'delivery' as d) x),
  array['1000.50', 'https://www.estes-express.com/track?pro=221955967'], 'and the page reads them');
select wall_delivery_set(pg_temp.w('b'), '{"freight_cost": "", "tracking_url": " "}');
select is(
  (select coalesce(freight_cost::text, 'none') || ' | ' || coalesce(tracking_url, 'none')
     from wall_deliveries where wall_id = pg_temp.w('b')),
  'none | none', 'emptied, both are empty');

-- ── Installation's note ──────────────────────────────────────────────────────

select lives_ok(
  $$ select wall_installation_set(pg_temp.w('b'), '{"notes": "  Jorge installs it in January  "}') $$,
  'Installation takes a note');
select is(
  (select wall_detail(pg_temp.w('b')) -> 'installation' ->> 'notes'),
  'Jorge installs it in January', 'the page reads it, tidied');

-- ── Finishing with Installation still open ───────────────────────────────────

select throws_ok(
  $$ select wall_finish(pg_temp.w('b')) $$,
  '23514', null, 'a project with Production and Shipping open is not finished');
select wall_step_action(pg_temp.w('b'), 7, 'complete');
select wall_step_action(pg_temp.w('b'), 8, 'complete');
select is(pg_temp.status(pg_temp.w('b'), 9), 'in_progress', 'after Shipping, Installation is open');
select lives_ok(
  $$ select wall_finish(pg_temp.w('b')) $$,
  'the project is finished with Installation still in progress');
reset role;
-- … and with Installation not started at all.
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select pg_temp.upto(pg_temp.w('e'), 8);
reset role;
update wall_steps set status = 'pending', started_at = null where wall_id = pg_temp.w('e') and step_no = 9;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select wall_finish(pg_temp.w('e')) $$, 'and with Installation not started');

-- A finished project is open for Installation, and for nothing else.
select lives_ok(
  $$ select wall_installation_set(pg_temp.w('b'), '{"installed_by": "The store''s own crew", "notes": "They put it up themselves"}') $$,
  'on a finished project, Installation still says its crew and its note');
select lives_ok(
  $$ select wall_step_people_set(pg_temp.w('b'), 9, array['c0000000-0000-0000-0000-000000000023']::uuid[]) $$,
  'and who it is with');
select throws_ok(
  $$ select wall_step_people_set(pg_temp.w('b'), 8, array['c0000000-0000-0000-0000-000000000023']::uuid[]) $$,
  '23514', null, 'another step takes nobody new');
select lives_ok(
  $$ select wall_step_due(pg_temp.w('b'), 9, current_date + 30) $$,
  'Installation says the day it expects to deliver, on the finished project');
select throws_ok(
  $$ select wall_step_due(pg_temp.w('b'), 8, current_date + 30) $$,
  '23514', null, 'no other step does');
select throws_ok(
  $$ select wall_file_add('fd650000-0000-0000-0000-000000000002', pg_temp.w('b'),
       'completed_photo', null, 'done.jpg', 'image/jpeg', 1000, 'jpg', false, null, null) $$,
  '23514', 'Upload the file first', 'a photo of the finished display is taken (once its file is uploaded)');
select throws_ok(
  $$ select wall_file_add('fd650000-0000-0000-0000-000000000003', pg_temp.w('b'),
       'shipping', null, 'pallet.jpg', 'image/jpeg', 1000, 'jpg', false, null, null) $$,
  '23514', 'A finished or archived wall takes no edit', 'a pallet photo is not');
select throws_ok(
  $$ select wall_file_add('fd650000-0000-0000-0000-000000000004', pg_temp.w('b'),
       'additional', null, 'memo.pdf', 'application/pdf', 1000, 'pdf', false, null, null) $$,
  '23514', 'A finished or archived wall takes no edit', 'nor an additional document');
select throws_ok(
  $$ select wall_delivery_set(pg_temp.w('b'), '{"carrier": "Saia"}') $$,
  '23514', null, 'the delivery is closed');
select throws_ok(
  $$ select wall_signage_save(pg_temp.w('b'), null, '{}') $$,
  '23514', null, 'so are the sign pieces');
select throws_ok(
  $$ select wall_print_order_set(pg_temp.w('b'), '{"print_order_no": "9"}') $$,
  '23514', null, 'the print order');
select throws_ok(
  $$ select wall_production_note(pg_temp.w('b'), 'too late') $$,
  '23514', null, 'Production''s note');
select throws_ok(
  $$ select wall_update(pg_temp.w('b'), '{"next_action": "too late"}') $$,
  '23514', null, 'and the general fields');
reset role;

select tests.authenticate_as('david@installer.test', 'gmx-us');
select lives_ok(
  $$ select wall_step_action(pg_temp.w('b'), 9, 'complete') $$,
  'Installation is completed later, by who it is with, on the finished project');
reset role;
select is(
  (select (completed_at is not null)::text || '/' || pg_temp.status(id, 9) from walls where id = pg_temp.w('b')),
  'true/completed', 'the project stays finished, now installed');

select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
-- Reopening Installation, or skipping it, leaves the project finished: it is optional.
select wall_step_action(pg_temp.w('b'), 9, 'reopen');
select is(
  (select (completed_at is not null)::text || '/' || pg_temp.status(id, 9) from walls where id = pg_temp.w('b')),
  'true/in_progress', 'Installation reopened, the project stays finished');
select lives_ok(
  $$ select wall_step_action(pg_temp.w('b'), 9, 'skip', 'The store put it up itself') $$,
  'an admin says there will be no installation by us');
select is(
  (select (completed_at is not null)::text || '/' || pg_temp.status(id, 9) from walls where id = pg_temp.w('b')),
  'true/skipped', 'and the project is still finished');
select lives_ok(
  $$ select wall_installation_set(pg_temp.w('e'), '{"installed_on": "2027-02-10"}') $$,
  'on a project finished before Installation started, its day is said when it comes');
-- Nobody "started" it in the app: it happened out of sight. It is completed all the same.
select lives_ok(
  $$ select wall_step_action(pg_temp.w('e'), 9, 'complete') $$,
  'and Installation is completed straight from waiting');
select is(pg_temp.status(pg_temp.w('e'), 9), 'completed', 'it is');
select throws_ok(
  $$ select wall_step_action(pg_temp.w('e'), 7, 'start') $$,
  '23514', null, 'no other step of the finished project moves');
select wall_step_action(pg_temp.w('e'), 8, 'reopen');
reset role;
select is(
  (select completed_at from walls where id = pg_temp.w('e')), null,
  'reopening a step un-finishes the project, as it always did');

select ok(not has_function_privilege('anon', 'public.wall_print_order_set(uuid, jsonb)', 'execute')
      and not has_function_privilege('anon', 'public.wall_production_note(uuid, text)', 'execute'),
  'nobody signed out says a print order or a note');

select tests.clear_auth();
select * from finish();
rollback;
