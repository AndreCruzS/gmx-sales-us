-- Account opening cards · tests 59: an item with a deadline is a task, and
-- the two are done and reopened together.
--
-- People (seed): Bianca (admin, c…01), João (manager, c…02), TJ (rep, c…03),
-- Deon (rep, c…04). Every account, activity and task is made here, inside
-- the transaction.

begin;
create extension if not exists pgtap with schema extensions;
select plan(66);

create temp table _k (k text primary key, v text);
grant select, insert on _k to authenticated;

-- The item of a dealer's opening, by step key (read as postgres only).
create function pg_temp.item(p_account uuid, p_key text)
returns public.account_opening_items
language sql
as $$
  select i.* from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where o.account_id = p_account and i.step_key = p_key;
$$;

-- The task linked to that item, if any.
create function pg_temp.task(p_account uuid, p_key text)
returns public.next_actions
language sql
as $$
  select n.* from public.next_actions n
   where n.opening_item_id = (pg_temp.item(p_account, p_key)).id;
$$;

-- How many tasks are linked to the items of a dealer's opening.
create function pg_temp.tasks(p_account uuid)
returns int
language sql
as $$
  select count(*)::int from public.next_actions n
    join public.account_opening_items i on i.id = n.opening_item_id
    join public.account_openings o on o.id = i.opening_id
   where o.account_id = p_account;
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────

-- Dealers 1, 2 and 4 belong to Bianca (an admin, not a rep); dealer 3 to TJ.
insert into accounts (id, org_id, name, account_type, state, territory_id, owner_id, lead_source)
select ('e5900000-0000-0000-0000-00000000000' || n)::uuid, '11111111-1111-1111-1111-111111111111',
       'T59 Dealer ' || n, 'DEALER', 'NY', 'b0000000-0000-0000-0000-000000000001',
       case when n = 3 then 'c0000000-0000-0000-0000-000000000003'
            else 'c0000000-0000-0000-0000-000000000001' end::uuid,
       'EXISTING_RELATIONSHIP'
  from generate_series(1, 4) n;

-- Dealer 1: TJ's PK, so TJ owns the opening.
insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at)
values ('e5910000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'PK_TRAINING', 'e5900000-0000-0000-0000-000000000001',
        'c0000000-0000-0000-0000-000000000003', '2026-12-01 15:00+00');

-- ── A PK by TJ: two tasks, for the two e-mails ──────────────────────────────

select is(pg_temp.tasks('e5900000-0000-0000-0000-000000000001'), 2,
          'a PK by TJ: exactly two tasks are linked to the opening');
select is((select array_agg(i.step_key order by i.step_key)
             from next_actions n join account_opening_items i on i.id = n.opening_item_id
             join account_openings o on o.id = i.opening_id
            where o.account_id = 'e5900000-0000-0000-0000-000000000001'),
          array['mail_decision_maker', 'mail_legend'],
          'they belong to the two mail items; the other six have none');
select is((select count(*)::int
             from next_actions n join account_opening_items i on i.id = n.opening_item_id
             join account_openings o on o.id = i.opening_id
             join opening_step_definitions d on d.org_id = i.org_id and d.key = i.step_key
            where o.account_id = 'e5900000-0000-0000-0000-000000000001'
              and n.owner_id = 'c0000000-0000-0000-0000-000000000003'
              and n.account_id = 'e5900000-0000-0000-0000-000000000001'
              and n.activity_id = 'e5910000-0000-0000-0000-000000000001'
              and n.action = d.label
              and n.important
              and n.created_via = 'opening'
              and n.source = 'MANUAL'
              and n.org_id = o.org_id),
          2, 'owner TJ, account the dealer, activity the PK, the label, important, via opening');
select is((select count(*)::int
             from next_actions n join account_opening_items i on i.id = n.opening_item_id
             join account_openings o on o.id = i.opening_id
            where o.account_id = 'e5900000-0000-0000-0000-000000000001'
              and n.time_zone = 'America/New_York'
              and (n.due_date + n.due_time) at time zone n.time_zone = '2026-12-02 15:00+00'::timestamptz),
          2, 'both are due 24 hours after the PK');
select is((select array_agg(distinct row(n.kind, n.item_type, n.progress, n.completed_at is null)::text)
             from next_actions n join account_opening_items i on i.id = n.opening_item_id
             join account_openings o on o.id = i.opening_id
            where o.account_id = 'e5900000-0000-0000-0000-000000000001'),
          array[row('OTHER'::next_action_kind, 'FOLLOW_UP'::next_action_type,
                    'NOT_STARTED'::next_action_progress, true)::text],
          'an open follow-up, like a task booked by voice');

insert into _k select 'op1', id::text from account_openings
 where account_id = 'e5900000-0000-0000-0000-000000000001';
select lives_ok($$ select private.opening_tasks_ensure((select v::uuid from _k where k = 'op1')) $$,
                'ensuring the tasks again');
select is(pg_temp.tasks('e5900000-0000-0000-0000-000000000001'), 2, 'makes no new one');

-- ── No rep, no task; tasks follow the rep ───────────────────────────────────

insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at)
values ('e5910000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
        'PK_TRAINING', 'e5900000-0000-0000-0000-000000000002',
        'c0000000-0000-0000-0000-000000000001', '2026-12-02 15:00+00');
insert into _k select 'op2', id::text from account_openings
 where account_id = 'e5900000-0000-0000-0000-000000000002';

select is((select owner_id from account_openings where id = (select v::uuid from _k where k = 'op2')),
          null, 'Bianca''s PK at Bianca''s dealer: no rep');
select is(pg_temp.tasks('e5900000-0000-0000-0000-000000000002'), 0, 'and no task');

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_assign((select v::uuid from _k where k = 'op2'),
                                         'c0000000-0000-0000-0000-000000000004') $$,
                'Bianca gives it to Deon');
reset role;
select is((select count(*)::int from next_actions n
             join account_opening_items i on i.id = n.opening_item_id
            where i.opening_id = (select v::uuid from _k where k = 'op2')
              and n.owner_id = 'c0000000-0000-0000-0000-000000000004'),
          2, 'Deon gets the two tasks');
select is((select count(*)::int from next_actions n
             join account_opening_items i on i.id = n.opening_item_id
            where i.opening_id = (select v::uuid from _k where k = 'op2')
              and (n.due_date + n.due_time) at time zone n.time_zone = '2026-12-03 15:00+00'::timestamptz),
          2, 'still due 24 hours after the start, not after the assignment');

insert into _k select 'op2_tasks', array_agg(n.id order by n.id)::text from next_actions n
  join account_opening_items i on i.id = n.opening_item_id
 where i.opening_id = (select v::uuid from _k where k = 'op2');

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_assign((select v::uuid from _k where k = 'op2'),
                                         'c0000000-0000-0000-0000-000000000003') $$,
                'Bianca moves it on to TJ');
reset role;
select is((select array_agg(n.id order by n.id)::text from next_actions n
             join account_opening_items i on i.id = n.opening_item_id
            where i.opening_id = (select v::uuid from _k where k = 'op2')
              and n.owner_id = 'c0000000-0000-0000-0000-000000000003'),
          (select v from _k where k = 'op2_tasks'),
          'the same two tasks move to TJ, none is made');

-- ── The card moves the task ─────────────────────────────────────────────────

insert into _k select 'legend1', (pg_temp.item('e5900000-0000-0000-0000-000000000001', 'mail_legend')).id::text;
insert into _k select 'dm1', (pg_temp.item('e5900000-0000-0000-0000-000000000001', 'mail_decision_maker')).id::text;
insert into _k select 'dm1_task', (pg_temp.task('e5900000-0000-0000-0000-000000000001', 'mail_decision_maker')).id::text;

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_item_set((select v::uuid from _k where k = 'legend1'), true) $$,
                'TJ ticks the legend e-mail on the card');
reset role;
select is((select row(progress, completed_at is not null)::text
             from pg_temp.task('e5900000-0000-0000-0000-000000000001', 'mail_legend')),
          row('DONE'::next_action_progress, true)::text, 'its task is done');
select is((pg_temp.item('e5900000-0000-0000-0000-000000000001', 'mail_legend')).evidence_kind,
          null, 'the item keeps the card''s tick (no task evidence)');

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_item_set((select v::uuid from _k where k = 'legend1'), false) $$,
                'TJ unticks it');
reset role;
select is((select row(progress, completed_at is null)::text
             from pg_temp.task('e5900000-0000-0000-0000-000000000001', 'mail_legend')),
          row('NOT_STARTED'::next_action_progress, true)::text, 'its task is open again');

-- ── The task moves the card (Review Focus 4) ────────────────────────────────

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok($$ update next_actions set progress = 'DONE'
                    where id = (select v::uuid from _k where k = 'dm1_task') $$,
                'Bianca sets the decision maker e-mail task to Done on /tasks');
reset role;
select is((select row(done_at is not null, origin, done_by, evidence_kind, evidence_ref, evidence_label)::text
             from pg_temp.item('e5900000-0000-0000-0000-000000000001', 'mail_decision_maker')),
          row(true, 'PERSON', 'c0000000-0000-0000-0000-000000000001'::uuid, 'TASK',
              (select v::uuid from _k where k = 'dm1_task'), 'task done')::text,
          'the item is done, by Bianca, the task its evidence');

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok($$ update next_actions set progress = 'NOT_STARTED'
                    where id = (select v::uuid from _k where k = 'dm1_task') $$,
                'Bianca reopens the task');
reset role;
select is((pg_temp.item('e5900000-0000-0000-0000-000000000001', 'mail_decision_maker')).done_at,
          null, 'the item is open again');
select is((select row(e.origin, e.by, e.reason)::text from account_opening_events e
            where e.item_id = (select v::uuid from _k where k = 'dm1') and e.action = 'UNMARK'),
          row('PERSON', 'c0000000-0000-0000-0000-000000000001'::uuid, null::text)::text,
          'the untick is Bianca''s, not a rule''s');

-- Closed by its timestamp alone (the Home "done" button).
insert into _k select 'legend2_task', (pg_temp.task('e5900000-0000-0000-0000-000000000002', 'mail_legend')).id::text;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok($$ update next_actions set completed_at = now()
                    where id = (select v::uuid from _k where k = 'legend2_task') $$,
                'TJ closes dealer 2''s legend task by its completed_at alone');
reset role;
select is((pg_temp.task('e5900000-0000-0000-0000-000000000002', 'mail_legend')).progress,
          'DONE', 'the task reads Done');
select is((select row(origin, done_by, evidence_kind)::text
             from pg_temp.item('e5900000-0000-0000-0000-000000000002', 'mail_legend')),
          row('PERSON', 'c0000000-0000-0000-0000-000000000003'::uuid, 'TASK')::text,
          'and the item is done by TJ');

-- ── Eliminated or deleted: the item stays as it was (Review Focus 4) ────────

insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at)
values ('e5910000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
        'PK_TRAINING', 'e5900000-0000-0000-0000-000000000003',
        'c0000000-0000-0000-0000-000000000003', '2026-12-03 15:00+00');
insert into _k select 'dm3', (pg_temp.item('e5900000-0000-0000-0000-000000000003', 'mail_decision_maker')).id::text;
insert into _k select 'dm3_task', (pg_temp.task('e5900000-0000-0000-0000-000000000003', 'mail_decision_maker')).id::text;
insert into _k select 'legend3', (pg_temp.item('e5900000-0000-0000-0000-000000000003', 'mail_legend')).id::text;
insert into _k select 'portal3', (pg_temp.item('e5900000-0000-0000-0000-000000000003', 'portal_registered')).id::text;

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok($$ update next_actions set priority = 'ELIMINATE'
                    where id = (select v::uuid from _k where k = 'dm3_task') $$,
                'TJ eliminates the decision maker e-mail task');
reset role;
select is((pg_temp.item('e5900000-0000-0000-0000-000000000003', 'mail_decision_maker')).done_at,
          null, 'the item stays open: the e-mail was not sent');
select is((select row(opening_item_id, progress)::text from next_actions
            where id = (select v::uuid from _k where k = 'dm3_task')),
          row(null::uuid, 'NOT_STARTED'::next_action_progress)::text,
          'the task lets go of the item');

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_item_set((select v::uuid from _k where k = 'dm3'), true) $$,
                'TJ ticks the item afterwards');
reset role;
select is((select row(progress, opening_item_id)::text from next_actions
            where id = (select v::uuid from _k where k = 'dm3_task')),
          row('NOT_STARTED'::next_action_progress, null::uuid)::text,
          'the eliminated task is not touched');

insert into _k select 'legend3_events', count(*)::text from account_opening_events
 where item_id = (select v::uuid from _k where k = 'legend3');
delete from next_actions where opening_item_id = (select v::uuid from _k where k = 'legend3');
select is((select row(done_at, due_at)::text
             from pg_temp.item('e5900000-0000-0000-0000-000000000003', 'mail_legend')),
          row(null::timestamptz, '2026-12-04 15:00+00'::timestamptz)::text,
          'deleting a linked task leaves the item as it was');
select is((select count(*)::text from account_opening_events
            where item_id = (select v::uuid from _k where k = 'legend3')),
          (select v from _k where k = 'legend3_events'), 'and logs nothing on it');

-- ── A date set from the card ────────────────────────────────────────────────

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
insert into _k select 'portal3_task',
       opening_item_due((select v::uuid from _k where k = 'portal3'), '2026-12-20')::text;
reset role;
select is((select row(id, due_date, due_time, time_zone, owner_id)::text
             from pg_temp.task('e5900000-0000-0000-0000-000000000003', 'portal_registered')),
          row((select v::uuid from _k where k = 'portal3_task'), '2026-12-20'::date,
              null::time, null::text, 'c0000000-0000-0000-0000-000000000003'::uuid)::text,
          'a date on the portal item makes its task, owned by the rep, on that day');
select isnt((pg_temp.item('e5900000-0000-0000-0000-000000000003', 'portal_registered')).due_at,
            null, 'the item now has a deadline');

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(opening_item_due((select v::uuid from _k where k = 'portal3'), '2026-12-22', '09:30'),
          (select v::uuid from _k where k = 'portal3_task'), 'a new date returns the same task');
reset role;
select is((select row(count(*), min(due_date), min(due_time), min(time_zone))::text
             from next_actions where opening_item_id = (select v::uuid from _k where k = 'portal3')),
          row(1::bigint, '2026-12-22'::date, '09:30'::time, 'America/New_York')::text,
          'the task moved; none was made');
select is((pg_temp.item('e5900000-0000-0000-0000-000000000003', 'portal_registered')).due_at,
          '2026-12-22 09:30 America/New_York'::timestamptz, 'the item''s deadline moved with it');

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select throws_ok($$ select opening_item_due((select v::uuid from _k where k = 'dm3'), '2026-12-20') $$,
                 '23514', null, 'a done item takes no date');
reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok($$ select opening_item_due((select v::uuid from _k where k = 'portal3'), '2026-12-20') $$,
                 '42501', null, 'Deon cannot date TJ''s item');
reset role;

insert into _k select 'portal4', (pg_temp.item('e5900000-0000-0000-0000-000000000004', 'portal_registered')).id::text
  from (select private.opening_create('11111111-1111-1111-1111-111111111111',
                                      'e5900000-0000-0000-0000-000000000004',
                                      null, now(), null, null)) s;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select throws_ok($$ select opening_item_due((select v::uuid from _k where k = 'portal4'), '2026-12-20') $$,
                 '23514', null, 'an opening with no rep takes no date');
reset role;

-- ── A task no opening owns is untouched ─────────────────────────────────────

insert into next_actions (id, org_id, action, owner_id, due_date, account_id)
values ('e5930000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'T59 plain task', 'c0000000-0000-0000-0000-000000000003', '2026-12-10',
        'e5900000-0000-0000-0000-000000000001');
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok($$ update next_actions set progress = 'DONE'
                    where id = 'e5930000-0000-0000-0000-000000000001' $$,
                'a plain task is closed as before');
select lives_ok($$ update next_actions set priority = 'ELIMINATE'
                    where id = 'e5930000-0000-0000-0000-000000000001' $$,
                'and eliminated as before');
reset role;
select is((pg_temp.item('e5900000-0000-0000-0000-000000000001', 'mail_legend')).done_at,
          null, 'and no item of the dealer moves');

-- ── Final review 1: an opening's task carries its priority ──────────────────

-- "Today" as the nightly recompute reads it.
create function pg_temp.today_la()
returns date
language sql
as $$ select (now() at time zone 'America/Los_Angeles')::date $$;

select is((select row(n.priority, n.priority <> 'ELIMINATE' and n.completed_at is null
                                  and n.due_date < pg_temp.today_la())::text
             from pg_temp.task('e5900000-0000-0000-0000-000000000001', 'mail_decision_maker') n),
          row('DO_NOW'::next_action_priority, true)::text,
          'a task whose 24 hours are gone is Do now, and late by the rule /tasks uses');

insert into _k select 'mkt1', (pg_temp.item('e5900000-0000-0000-0000-000000000001', 'marketing_presented')).id::text;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_item_due((select v::uuid from _k where k = 'mkt1'), current_date + 60) $$,
                'TJ dates the marketing item two months out');
reset role;
select is((pg_temp.task('e5900000-0000-0000-0000-000000000001', 'marketing_presented')).priority,
          'PLAN', 'its new task is Plan');
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_item_due((select v::uuid from _k where k = 'mkt1'), '2026-12-01') $$,
                'TJ moves it to a day already gone');
reset role;
select is((pg_temp.task('e5900000-0000-0000-0000-000000000001', 'marketing_presented')).priority,
          'DO_NOW', 'the priority follows the date: Do now');

select is((select count(*)::int from next_actions n
            where n.opening_item_id is not null
              and n.completed_at is null
              and n.important is not null
              and n.priority is null),
          0, 'no open opening task in the database is left without a priority');

-- ── Final review 6: done, eliminated, then reopened ─────────────────────────

insert into _k select 'legend1_task', (pg_temp.task('e5900000-0000-0000-0000-000000000001', 'mail_legend')).id::text;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok($$ update next_actions set progress = 'DONE'
                    where id = (select v::uuid from _k where k = 'legend1_task') $$,
                'TJ closes the legend e-mail task');
select lives_ok($$ update next_actions set priority = 'ELIMINATE'
                    where id = (select v::uuid from _k where k = 'legend1_task') $$,
                'and eliminates it');
reset role;
select is((select row(i.done_at is not null, n.opening_item_id = i.id)::text
             from next_actions n, account_opening_items i
            where n.id = (select v::uuid from _k where k = 'legend1_task')
              and i.id = (select v::uuid from _k where k = 'legend1')),
          row(true, true)::text, 'done and eliminated: the item stays ticked, the link kept');
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok($$ update next_actions set progress = 'NOT_STARTED'
                    where id = (select v::uuid from _k where k = 'legend1_task') $$,
                'TJ moves it off Done, still eliminated');
reset role;
select is((select row(opening_item_id, priority)::text from next_actions
            where id = (select v::uuid from _k where k = 'legend1_task')),
          row(null::uuid, 'ELIMINATE'::next_action_priority)::text,
          'eliminated and not done: the task lets go of the item');
select is((pg_temp.item('e5900000-0000-0000-0000-000000000001', 'mail_legend')).done_at,
          null, 'the item is open, held by no closed task');

-- ── Final review 7: a link made by hand to another dealer's item ────────────

insert into _k select 'portal1', (pg_temp.item('e5900000-0000-0000-0000-000000000001', 'portal_registered')).id::text;
insert into next_actions (id, org_id, action, owner_id, due_date, account_id, opening_item_id)
values ('e5930000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
        'T59 hand-linked task', 'c0000000-0000-0000-0000-000000000003', '2026-12-10',
        'e5900000-0000-0000-0000-000000000003', (select v::uuid from _k where k = 'portal1'));
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok($$ update next_actions set progress = 'DONE'
                    where id = 'e5930000-0000-0000-0000-000000000002' $$,
                'TJ closes a dealer 3 task linked by hand to dealer 1''s portal item');
reset role;
select is((pg_temp.item('e5900000-0000-0000-0000-000000000001', 'portal_registered')).done_at,
          null, 'the other dealer''s item is not ticked');
select is((select opening_item_id from next_actions where id = 'e5930000-0000-0000-0000-000000000002'),
          null, 'and the stray link is cleared');

-- ── Final review 5: a manager moves only what he sees ───────────────────────

-- For this test TJ leaves João's team, so João no longer sees him.
update memberships set manager_id = null where id = 'c0000000-0000-0000-0000-000000000003';
insert into _k select 'op4', opening_id::text from account_opening_items
 where id = (select v::uuid from _k where k = 'portal4');

select tests.authenticate_as('joao@gmxgroup.com', 'gmx-us');
select throws_ok($$ select opening_assign((select v::uuid from _k where k = 'op2'),
                                          'c0000000-0000-0000-0000-000000000004') $$,
                 '42501', null, 'João cannot move an opening of a rep he does not see');
select throws_ok($$ select opening_assign((select v::uuid from _k where k = 'op4'),
                                          'c0000000-0000-0000-0000-000000000003') $$,
                 '42501', null, 'nor give one to a rep he does not see');
select lives_ok($$ select opening_assign((select v::uuid from _k where k = 'op4'),
                                         'c0000000-0000-0000-0000-000000000004') $$,
                'an opening with no rep is still his to give, to a rep he sees');
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_assign((select v::uuid from _k where k = 'op4'),
                                         'c0000000-0000-0000-0000-000000000003') $$,
                'an admin moves any opening to any rep');
reset role;

-- Every open task this file left linked carries the priority the nightly job
-- would give it.
select is((select count(*)::int
             from next_actions n
             join account_opening_items i on i.id = n.opening_item_id
             join account_openings o on o.id = i.opening_id
            where o.account_id::text like 'e5900000-%'
              and n.completed_at is null
              and n.priority is distinct from private.stored_priority(
                    n.important, n.due_date, pg_temp.today_la(), false)),
          0, 'every open opening task carries the priority its deadline gives');

-- ── The invariant ───────────────────────────────────────────────────────────

select is((select count(*)::int
             from next_actions n
             join account_opening_items i on i.id = n.opening_item_id
             join account_openings o on o.id = i.opening_id
            where o.account_id::text like 'e5900000-%'
              and ((i.done_at is not null) <> (n.progress = 'DONE'))),
          0, 'no item and linked task disagree');

select * from finish();
rollback;
