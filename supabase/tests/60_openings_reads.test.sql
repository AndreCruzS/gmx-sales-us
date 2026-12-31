-- Account opening cards · tests 60: the reads (the board, the summary and one
-- dealer's cards).
--
-- People (seed): Bianca (admin, c…01), João (manager, c…02), TJ (rep, c…03),
-- Deon (rep, c…04); Riley (rep of acme-test, c…07). Every account, activity
-- and task is made here, inside the transaction. The local database may hold
-- other openings, so the summary is read as a difference: before and after.

begin;
create extension if not exists pgtap with schema extensions;
select plan(52);

create temp table _k (k text primary key, v text);
grant select, insert on _k to authenticated;
create temp table _gmx as
  select id from memberships where org_id = '11111111-1111-1111-1111-111111111111';
grant select on _gmx to authenticated;

-- One dealer's board object out of a board array.
create function pg_temp.card(p_board jsonb, p_account uuid)
returns jsonb
language sql
as $$
  select e from jsonb_array_elements(p_board) e where (e ->> 'account_id')::uuid = p_account;
$$;

-- One item of a board object, by step key.
create function pg_temp.item(p_card jsonb, p_key text)
returns jsonb
language sql
as $$
  select i from jsonb_array_elements(p_card -> 'items') i where i ->> 'step_key' = p_key;
$$;

-- The accounts of a board array, as a sorted uuid array (fixtures only).
create function pg_temp.mine(p_board jsonb)
returns uuid[]
language sql
as $$
  select coalesce(array_agg((e ->> 'account_id')::uuid order by e ->> 'account_id'), '{}')
    from jsonb_array_elements(p_board) e
   where (e ->> 'account_id')::uuid in (
           'e6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000002',
           'e6000000-0000-0000-0000-000000000004', 'e6000000-0000-0000-0000-000000000005');
$$;

-- A rep's row of a summary, zeros when absent.
create function pg_temp.rep_row(p_summary jsonb, p_rep uuid)
returns jsonb
language sql
as $$
  select coalesce(
    (select r from jsonb_array_elements(p_summary -> 'reps') r
      where (r ->> 'membership_id')::uuid = p_rep),
    '{"checks_done":0,"checks_total":0,"opening":0,"opened":0,"late":0}'::jsonb);
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────

-- Dealers 1 and 2 are TJ's, 4 is Deon's, 5 is Bianca's (no rep).
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source)
values
  ('e6000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T60 Dealer 1',
   'DEALER', 'Albany', 'NY', 'b0000000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000003', 'EXISTING_RELATIONSHIP'),
  ('e6000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'T60 Dealer 2',
   'DEALER', 'Troy', 'NY', 'b0000000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000003', 'EXISTING_RELATIONSHIP'),
  ('e6000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'T60 Dealer 4',
   'DEALER', 'Austin', 'TX', 'b0000000-0000-0000-0000-000000000002',
   'c0000000-0000-0000-0000-000000000004', 'EXISTING_RELATIONSHIP'),
  ('e6000000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', 'T60 Dealer 5',
   'DEALER', 'Buffalo', 'NY', 'b0000000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000001', 'EXISTING_RELATIONSHIP');

-- The summaries before any of this test's openings exist.
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
insert into _k select 'tj_before', opening_summary()::text;
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
insert into _k select 'bia_before', opening_summary()::text;
reset role;

-- The PKs open the dealers: 1 three days ago (its e-mails are late), 2 an
-- hour ago, 4 by Deon, 5 by Bianca (an admin: no rep).
insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at)
values
  ('e6010000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'PK_TRAINING',
   'e6000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', now() - interval '3 days'),
  ('e6010000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'PK_TRAINING',
   'e6000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000003', now() - interval '1 hour'),
  ('e6010000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'PK_TRAINING',
   'e6000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004', now() - interval '1 hour'),
  ('e6010000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', 'PK_TRAINING',
   'e6000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000001', now() - interval '1 hour');

insert into _k select 'op1', id::text from account_openings where account_id = 'e6000000-0000-0000-0000-000000000001';
insert into _k select 'mdm1', i.id::text from account_opening_items i
 where i.opening_id = (select v::uuid from _k where k = 'op1') and i.step_key = 'mail_decision_maker';
insert into _k select 'mlg1_task', n.id::text from next_actions n
  join account_opening_items i on i.id = n.opening_item_id
 where i.opening_id = (select v::uuid from _k where k = 'op1') and i.step_key = 'mail_legend';

-- ── The shape ───────────────────────────────────────────────────────────────

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
insert into _k select 'b_tj', opening_board()::text;

select is((select array_agg(k order by k) from jsonb_object_keys(
             pg_temp.card((select v::jsonb from _k where k = 'b_tj'), 'e6000000-0000-0000-0000-000000000001')) k),
          array['account_id', 'account_name', 'city', 'items', 'next_step', 'opened_at', 'opening_id',
                'owner_id', 'pk_activity_id', 'reopened_at', 'started_at', 'state'],
          'a board object has exactly the agreed keys');
select is((select array_agg(k order by k) from jsonb_object_keys(pg_temp.item(
             pg_temp.card((select v::jsonb from _k where k = 'b_tj'), 'e6000000-0000-0000-0000-000000000001'),
             'mail_legend')) k),
          array['card', 'done_at', 'done_by_name', 'due_at', 'evidence_kind', 'evidence_label', 'help', 'id',
                'label', 'origin', 'position', 'rule', 'step_key', 'task'],
          'an item has exactly the agreed keys');
select is((select array_agg(k order by k) from jsonb_object_keys(pg_temp.item(
             pg_temp.card((select v::jsonb from _k where k = 'b_tj'), 'e6000000-0000-0000-0000-000000000001'),
             'mail_legend') -> 'task') k),
          array['due_date', 'due_time', 'id', 'time_zone'],
          'a task has exactly the agreed keys');

select is(pg_temp.card((select v::jsonb from _k where k = 'b_tj'), 'e6000000-0000-0000-0000-000000000001')
            - 'items' - 'next_step' - 'started_at' - 'opening_id',
          jsonb_build_object('account_id', 'e6000000-0000-0000-0000-000000000001',
                             'account_name', 'T60 Dealer 1', 'city', 'Albany', 'state', 'NY',
                             'owner_id', 'c0000000-0000-0000-0000-000000000003',
                             'pk_activity_id', 'e6010000-0000-0000-0000-000000000001',
                             'opened_at', null, 'reopened_at', null),
          'the dealer, its rep and its PK');
select is((pg_temp.card((select v::jsonb from _k where k = 'b_tj'), 'e6000000-0000-0000-0000-000000000001')
            ->> 'opening_id')::uuid,
          (select v::uuid from _k where k = 'op1'), 'and the opening''s id');

select is((select array_agg(i ->> 'step_key' order by ord)
             from jsonb_array_elements(pg_temp.card((select v::jsonb from _k where k = 'b_tj'),
                                                    'e6000000-0000-0000-0000-000000000001') -> 'items')
                  with ordinality as t(i, ord)),
          array['decision_maker', 'legend', 'mail_decision_maker', 'mail_legend', 'mail_distributor',
                'mail_distributor_next', 'portal_registered', 'marketing_presented'],
          'the items come in position order');
select is((select count(*)::int
             from jsonb_array_elements(pg_temp.card((select v::jsonb from _k where k = 'b_tj'),
                                                    'e6000000-0000-0000-0000-000000000001') -> 'items') i
             join opening_step_definitions d
               on d.org_id = '11111111-1111-1111-1111-111111111111' and d.key = i ->> 'step_key'
            where d.card = i ->> 'card' and d.label = i ->> 'label' and d.rule = i ->> 'rule'
              and d.position = (i ->> 'position')::int),
          8, 'card, label, rule and position come from the definition');

-- ── The task: there while open, gone once ticked ────────────────────────────

select is((pg_temp.item(pg_temp.card((select v::jsonb from _k where k = 'b_tj'),
             'e6000000-0000-0000-0000-000000000001'), 'mail_legend') -> 'task' ->> 'id')::uuid,
          (select v::uuid from _k where k = 'mlg1_task'),
          'an open mail item carries its task');
select is(pg_temp.item(pg_temp.card((select v::jsonb from _k where k = 'b_tj'),
             'e6000000-0000-0000-0000-000000000001'), 'portal_registered') -> 'task',
          'null'::jsonb, 'an item with no deadline has no task');

select lives_ok($$ select opening_item_set((select v::uuid from _k where k = 'mdm1'), true) $$,
                'TJ ticks the decision maker''s e-mail');
select is(pg_temp.item(pg_temp.card(opening_board(), 'e6000000-0000-0000-0000-000000000001'),
                       'mail_decision_maker') -> 'task',
          'null'::jsonb, 'once ticked, the item shows no task');
select is(pg_temp.item(pg_temp.card(opening_board(), 'e6000000-0000-0000-0000-000000000001'),
                       'mail_decision_maker') ->> 'done_by_name',
          (select u.full_name from public.users u
             join public.memberships m on m.user_id = u.id
            where m.id = 'c0000000-0000-0000-0000-000000000003'),
          'done_by_name is TJ''s name');
select is(pg_temp.item(pg_temp.card(opening_board(), 'e6000000-0000-0000-0000-000000000001'),
                       'mail_decision_maker') ->> 'origin',
          'PERSON', 'by a person');
select is(pg_temp.item(pg_temp.card(opening_board(), 'e6000000-0000-0000-0000-000000000001'),
                       'mail_legend') ->> 'done_by_name',
          null, 'an open item has nobody who did it');

-- ── next_step ───────────────────────────────────────────────────────────────

select is(pg_temp.card(opening_board(), 'e6000000-0000-0000-0000-000000000001') -> 'next_step',
          'null'::jsonb, 'the opening''s own tasks are not a next step');

reset role;
insert into next_actions (id, org_id, owner_id, account_id, action, due_date, due_time, time_zone)
values ('e6020000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'c0000000-0000-0000-0000-000000000003', 'e6000000-0000-0000-0000-000000000001',
        'T60 visit the yard', current_date + 2, '10:00', 'America/New_York'),
       ('e6020000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
        'c0000000-0000-0000-0000-000000000003', 'e6000000-0000-0000-0000-000000000001',
        'T60 later call', current_date + 5, null, null);
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');

select is(pg_temp.card(opening_board(), 'e6000000-0000-0000-0000-000000000001') -> 'next_step',
          jsonb_build_object('id', 'e6020000-0000-0000-0000-000000000001', 'action', 'T60 visit the yard',
                             'due_date', current_date + 2, 'due_time', '10:00:00'),
          'a dated visit is the next step: the earliest one');

reset role;
delete from next_actions where id = 'e6020000-0000-0000-0000-000000000002';
update next_actions set due_date = current_date - 1 where id = 'e6020000-0000-0000-0000-000000000001';
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(pg_temp.card(opening_board(), 'e6000000-0000-0000-0000-000000000001') -> 'next_step',
          'null'::jsonb, 'a visit due yesterday is no next step');

-- A visit João booked at TJ's dealer: the dealer has a next step, and TJ is
-- told when, but not what (the task is not his to read).
reset role;
insert into next_actions (id, org_id, owner_id, account_id, action, due_date)
values ('e6020000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
        'c0000000-0000-0000-0000-000000000002', 'e6000000-0000-0000-0000-000000000001',
        'T60 manager visit', current_date + 3);
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(pg_temp.card(opening_board(), 'e6000000-0000-0000-0000-000000000001') -> 'next_step',
          jsonb_build_object('id', 'e6020000-0000-0000-0000-000000000003', 'action', null,
                             'due_date', current_date + 3, 'due_time', null),
          'a manager''s visit is TJ''s dealer''s next step: its date, not its text');
reset role;
select tests.authenticate_as('joao@gmxgroup.com', 'gmx-us');
select is(opening_for_account('e6000000-0000-0000-0000-000000000001') -> 'next_step' ->> 'action',
          'T60 manager visit', 'João reads the text of his own visit');
reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');

-- ── Who gets which board ────────────────────────────────────────────────────

select is(pg_temp.mine(opening_board()),
          array['e6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000002']::uuid[],
          'TJ gets his two dealers');
select is(pg_temp.mine(opening_board('c0000000-0000-0000-0000-000000000004')),
          array['e6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000002']::uuid[],
          'TJ passing Deon''s id still gets his own dealers');
select is((select count(*)::int from jsonb_array_elements(opening_board('c0000000-0000-0000-0000-000000000004')) e
            where (e ->> 'owner_id')::uuid is distinct from 'c0000000-0000-0000-0000-000000000003'),
          0, 'and nothing that is not his');
select throws_ok($$ select opening_board(null, true) $$, '42501', null,
                 'TJ cannot ask for the openings with no rep');

reset role;
select tests.authenticate_as('joao@gmxgroup.com', 'gmx-us');
select is(pg_temp.mine(opening_board('c0000000-0000-0000-0000-000000000004')),
          array['e6000000-0000-0000-0000-000000000004']::uuid[],
          'João passing Deon''s id gets Deon''s dealer');
select is((select count(*)::int from jsonb_array_elements(opening_board('c0000000-0000-0000-0000-000000000004')) e
            where (e ->> 'owner_id')::uuid is distinct from 'c0000000-0000-0000-0000-000000000004'),
          0, 'and only Deon''s');
select throws_ok($$ select opening_board('c0000000-0000-0000-0000-000000000007') $$, '42501', null,
                 'João cannot pass a member he does not see (Riley, of another organisation)');
select is(pg_temp.mine(opening_board()),
          array['e6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000002',
                'e6000000-0000-0000-0000-000000000004']::uuid[],
          'João with nobody named gets every opening that has a rep');

reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select is(pg_temp.mine(opening_board(null, true)),
          array['e6000000-0000-0000-0000-000000000005']::uuid[],
          'Bianca with p_unassigned gets the one with no rep');
select is((select count(*)::int from jsonb_array_elements(opening_board(null, true)) e
            where e ->> 'owner_id' is not null),
          0, 'and only openings with no rep');
select is(pg_temp.mine(opening_board('c0000000-0000-0000-0000-000000000003')),
          array['e6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000002']::uuid[],
          'Bianca passing TJ''s id gets TJ''s dealers');
select is(pg_temp.mine(opening_board()),
          array['e6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000002',
                'e6000000-0000-0000-0000-000000000004']::uuid[],
          'Bianca with nobody named gets every opening that has a rep');

-- Eric supports TJ: he reads TJ's board, and nobody else's.
reset role;
select tests.authenticate_as('eric@gmxgroup.com', 'gmx-us');
select is(pg_temp.mine(opening_board('c0000000-0000-0000-0000-000000000003')),
          array['e6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000002']::uuid[],
          'Eric (support for TJ) reads TJ''s board');
select is(pg_temp.mine(opening_board()),
          array['e6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000002']::uuid[],
          'Eric with nobody named gets the openings of the reps he supports');
select throws_ok($$ select opening_board('c0000000-0000-0000-0000-000000000004') $$, '42501', null,
                 'Eric cannot read Deon''s board');
select throws_ok($$ select opening_board(null, true) $$, '42501', null,
                 'Eric cannot ask for the openings with no rep');

-- ── The summary ─────────────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
-- Dealer 2: TJ ticks all eight, so it is opened.
select opening_name_contact(i.id, p_name => 'T60 ' || i.step_key)
  from account_opening_items i
 where i.opening_id = (select o.id from account_openings o
                        where o.account_id = 'e6000000-0000-0000-0000-000000000002')
   and i.step_key in ('decision_maker', 'legend') and i.done_at is null;
select is((select count(*)::int from account_opening_items i,
                  lateral opening_item_set(i.id, true) r
            where i.opening_id = (select o.id from account_openings o
                                   where o.account_id = 'e6000000-0000-0000-0000-000000000002')),
          8, 'TJ ticks every item of dealer 2');
insert into _k select 'tj_after', opening_summary()::text;

select is((select jsonb_build_object(
                    'checks_done',  (a ->> 'checks_done')::int  - (b ->> 'checks_done')::int,
                    'checks_total', (a ->> 'checks_total')::int - (b ->> 'checks_total')::int,
                    'opening',      (a ->> 'opening')::int      - (b ->> 'opening')::int,
                    'opened',       (a ->> 'opened')::int       - (b ->> 'opened')::int,
                    'late',         (a ->> 'late')::int         - (b ->> 'late')::int)
             from (select pg_temp.rep_row((select v::jsonb from _k where k = 'tj_after'),
                                          'c0000000-0000-0000-0000-000000000003') a,
                          pg_temp.rep_row((select v::jsonb from _k where k = 'tj_before'),
                                          'c0000000-0000-0000-0000-000000000003') b) x),
          jsonb_build_object('checks_done', 9, 'checks_total', 16, 'opening', 1, 'opened', 1, 'late', 1),
          'two dealers: 9 of 16 checks, one still opening (and late), one opened');
select is((select array_agg(r ->> 'membership_id')
             from jsonb_array_elements((select v::jsonb from _k where k = 'tj_after') -> 'reps') r),
          array['c0000000-0000-0000-0000-000000000003'],
          'a rep gets only his own row');
select is((select v::jsonb from _k where k = 'tj_after') -> 'unassigned', '0'::jsonb,
          'and unassigned 0');
select is(pg_temp.rep_row((select v::jsonb from _k where k = 'tj_after'),
                          'c0000000-0000-0000-0000-000000000003') ->> 'name',
          (select u.full_name from public.users u
             join public.memberships m on m.user_id = u.id
            where m.id = 'c0000000-0000-0000-0000-000000000003'),
          'the row carries the rep''s name');

reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
insert into _k select 'bia_after', opening_summary()::text;
select is(((select v::jsonb from _k where k = 'bia_after') ->> 'unassigned')::int
            - ((select v::jsonb from _k where k = 'bia_before') ->> 'unassigned')::int,
          1, 'Bianca sees one more opening with no rep');
select ok(pg_temp.rep_row((select v::jsonb from _k where k = 'bia_after'),
                          'c0000000-0000-0000-0000-000000000004') ->> 'membership_id' is not null
          and pg_temp.rep_row((select v::jsonb from _k where k = 'bia_after'),
                              'c0000000-0000-0000-0000-000000000003') ->> 'membership_id' is not null,
          'and a row for each rep who owns an opening');
select is((select count(*)::int
             from jsonb_array_elements((select v::jsonb from _k where k = 'bia_after') -> 'reps') r
            where not exists (select 1 from account_openings o
                               where o.owner_id = (r ->> 'membership_id')::uuid)),
          0, 'and none for a member who owns none');

-- ── One dealer's cards ──────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((opening_for_account('e6000000-0000-0000-0000-000000000001') ->> 'opening_id')::uuid,
          (select v::uuid from _k where k = 'op1'), 'TJ reads his dealer''s cards');
select is(opening_for_account('e6000000-0000-0000-0000-000000000001'),
          pg_temp.card(opening_board(), 'e6000000-0000-0000-0000-000000000001'),
          'the same object as on the board');
select throws_ok($$ select opening_for_account('e6000000-0000-0000-0000-000000000004') $$, '42501', null,
                 'TJ cannot read a dealer he does not see');

reset role;
insert into accounts (id, org_id, name, account_type, state, territory_id, owner_id, lead_source)
values ('e6000000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', 'T60 Dealer 6',
        'DEALER', 'NY', 'b0000000-0000-0000-0000-000000000001',
        'c0000000-0000-0000-0000-000000000003', 'EXISTING_RELATIONSHIP');
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(opening_for_account('e6000000-0000-0000-0000-000000000006'), null,
          'a dealer with no cards: null');

reset role;
select tests.authenticate_as('joao@gmxgroup.com', 'gmx-us');
select is((opening_for_account('e6000000-0000-0000-0000-000000000005') ->> 'owner_id'), null,
          'João reads the cards of a dealer with no rep');

-- ── Another organisation ────────────────────────────────────────────────────

reset role;
select tests.authenticate_as('riley@acme.test', 'acme-test');
select is(pg_temp.mine(opening_board()), '{}'::uuid[], 'Riley''s board holds nothing of gmx-us');
select is((select count(*)::int
             from jsonb_array_elements(opening_summary() -> 'reps') r
            where (r ->> 'membership_id')::uuid in (select id from _gmx)), 0,
          'Riley''s summary names nobody of gmx-us');
select is(opening_summary() -> 'unassigned', '0'::jsonb, 'and counts no opening of theirs');
select throws_ok($$ select opening_for_account('e6000000-0000-0000-0000-000000000001') $$, '42501', null,
                 'Riley cannot read a gmx-us dealer');

reset role;
select * from finish();
rollback;
