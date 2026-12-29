-- The cards ask who, and the deadline is the app's · tests 90
-- (20270102110000_opening_names_and_business_day.sql).
--
-- deon = rep, SoCal; anthony = another rep; bianca = admin.

begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- ── The next business day ────────────────────────────────────────────────────

select is(private.business_day_after('2026-12-29 15:00+00', 1), '2026-12-30 23:59 America/New_York'::timestamptz,
  'Tuesday: Wednesday, end of the day');
select is(private.business_day_after('2027-01-08 15:00+00', 1), '2027-01-11 23:59 America/New_York'::timestamptz,
  'Friday: Monday');
select is(private.business_day_after('2027-01-09 15:00+00', 1), '2027-01-11 23:59 America/New_York'::timestamptz,
  'Saturday: Monday');
select is(private.business_day_after('2027-01-06 15:00+00', 3), '2027-01-11 23:59 America/New_York'::timestamptz,
  'three days from a Wednesday: Monday');

-- ── Fixtures ─────────────────────────────────────────────────────────────────

create temp table _k (k text primary key, v uuid);
grant select, insert on _k to authenticated;
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T90 Lumber', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000004', 'EXISTING_RELATIONSHIP'),
  ('d9000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'T90 Other', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000004', 'EXISTING_RELATIONSHIP');
insert into contacts (id, org_id, account_id, name, job_title) values
  ('d9010000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'd9000000-0000-0000-0000-000000000001', 'Mike Torres', 'Manager'),
  ('d9010000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'd9000000-0000-0000-0000-000000000002', 'Someone Else', null);

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
insert into _k select 'op', opening_start('d9000000-0000-0000-0000-000000000001');
reset role;
insert into _k select i.step_key, i.id from account_opening_items i where i.opening_id = (select v from _k where k = 'op');

select is((select count(*)::int from next_actions n where n.opening_item_id in (select v from _k)), 2,
  'naming somebody is asked for on the card, not as a task: only the two e-mails are');

-- ── No tick without a name ───────────────────────────────────────────────────

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok($$ select opening_item_set((select v from _k where k = 'decision_maker'), true) $$,
  '23514', 'Add who the decision maker is first', 'the box alone is refused');
select throws_ok($$ select opening_name_contact((select v from _k where k = 'decision_maker'), p_name => '  ') $$,
  '23514', null, 'so is an empty name');
select throws_ok($$ select opening_name_contact((select v from _k where k = 'portal_registered'), p_name => 'X') $$,
  '23514', null, 'a step that is not a person takes none');
select throws_ok($$ select opening_name_contact((select v from _k where k = 'decision_maker'), 'd9010000-0000-0000-0000-000000000002') $$,
  '23514', null, 'nor somebody of another dealer');
reset role;
select tests.authenticate_as('anthony@gmxgroup.com', 'gmx-us');
select throws_ok($$ select opening_name_contact((select v from _k where k = 'decision_maker'), p_name => 'X') $$,
  '42501', null, 'another rep names nobody here');
reset role;

-- ── Naming ───────────────────────────────────────────────────────────────────

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
insert into _k select 'boss', opening_name_contact((select v from _k where k = 'decision_maker'),
  p_name => ' Ana Boss ', p_job_title => 'GM', p_email => 'ana@t90.test');
reset role;
select is((select row(name, job_title, email, phone, influence_level::text, is_champion)::text from contacts where id = (select v from _k where k = 'boss')),
  row('Ana Boss', 'GM', 'ana@t90.test', null::text, 'DECISION_MAKER', false)::text, 'a new person becomes a contact, marked');
select is((select row(done_at is not null, origin, done_by, evidence_kind, evidence_label)::text from account_opening_items
            where id = (select v from _k where k = 'decision_maker')),
  row(true, 'PERSON', 'c0000000-0000-0000-0000-000000000004'::uuid, 'CONTACT', 'contact Ana Boss, GM')::text,
  'and the step is done by the rep, with that name');

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select is(opening_name_contact((select v from _k where k = 'legend'), 'd9010000-0000-0000-0000-000000000001'),
  'd9010000-0000-0000-0000-000000000001'::uuid, 'somebody already at the dealer is picked');
select throws_ok($$ select opening_name_contact((select v from _k where k = 'legend'), p_name => 'Z') $$,
  '23514', null, 'a done step is not named again');
select lives_ok($$ select opening_item_set((select v from _k where k = 'legend'), false) $$, 'unticked, it can be');
select lives_ok($$ select opening_name_contact((select v from _k where k = 'legend'), p_name => 'ana boss') $$,
  'a name already there is the same person');
reset role;
select is((select count(*)::int from contacts where account_id = 'd9000000-0000-0000-0000-000000000001'), 2, 'nobody is made twice');
select is((select string_agg(name, ', ') from contacts where account_id = 'd9000000-0000-0000-0000-000000000001' and is_champion),
  'Ana Boss', 'and the dealer has one legend: the last named');
select is((select row(influence_level::text, email)::text from contacts where id = (select v from _k where k = 'boss')),
  row('DECISION_MAKER', 'ana@t90.test')::text, 'being the legend too takes nothing from her');

-- ── The deadline ─────────────────────────────────────────────────────────────

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok($$ select opening_item_due((select v from _k where k = 'mail_legend'), current_date + 9) $$,
  '42501', 'Only an admin moves a deadline', 'a rep does not move a deadline');
select throws_ok($$ select opening_item_due((select v from _k where k = 'portal_registered'), current_date + 9) $$,
  '42501', null, 'nor sets one');
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_item_due((select v from _k where k = 'mail_legend'), current_date + 9) $$, 'an admin does');
reset role;
select is((select due_date from next_actions where opening_item_id = (select v from _k where k = 'mail_legend')), current_date + 9,
  'and the rep''s task follows');

-- ── Done from the task list ──────────────────────────────────────────────────

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select lives_ok($$ update next_actions set progress = 'DONE' where opening_item_id = (select v from _k where k = 'mail_legend') $$,
  'the e-mail is done from the task list');
reset role;
select isnt((select done_at from account_opening_items where id = (select v from _k where k = 'mail_legend')), null, 'and on the card');

select * from finish();
rollback;
