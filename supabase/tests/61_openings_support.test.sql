-- Account opening cards · tests 61: a support member ticks and dates the
-- cards of the reps they support (Andre, 2026-12-08), and nothing more.
--
-- People (seed): Bianca (admin, c…01), TJ (rep, c…03), Deon (rep, c…04),
-- Eric (support → TJ, c…05). Every account and activity is made here, inside
-- the transaction.

begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

create temp table _k (k text primary key, v text);
grant select, insert on _k to authenticated;

create function pg_temp.item(p_account uuid, p_key text)
returns public.account_opening_items
language sql
as $$
  select i.* from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where o.account_id = p_account and i.step_key = p_key;
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────

-- Dealer 1 is TJ's, dealer 2 Deon's, dealer 3 Bianca's (no rep), dealer 4
-- TJ's with no cards yet.
insert into accounts (id, org_id, name, account_type, state, territory_id, owner_id, lead_source)
select ('e6100000-0000-0000-0000-00000000000' || n)::uuid, '11111111-1111-1111-1111-111111111111',
       'T61 Dealer ' || n, 'DEALER', 'NY', 'b0000000-0000-0000-0000-000000000001',
       case n when 2 then 'c0000000-0000-0000-0000-000000000004'
              when 3 then 'c0000000-0000-0000-0000-000000000001'
              else 'c0000000-0000-0000-0000-000000000003' end::uuid,
       'EXISTING_RELATIONSHIP'
  from generate_series(1, 4) n;

-- A PK at each of the first three, by the dealer's own person.
insert into activities (org_id, activity_type, primary_account_id, owner_id, occurred_at)
select '11111111-1111-1111-1111-111111111111', 'PK_TRAINING',
       ('e6100000-0000-0000-0000-00000000000' || n)::uuid,
       case n when 1 then 'c0000000-0000-0000-0000-000000000003'
              when 2 then 'c0000000-0000-0000-0000-000000000004'
              else 'c0000000-0000-0000-0000-000000000001' end::uuid,
       now() - interval '2 hours'
  from generate_series(1, 3) n;

insert into _k values
  ('tj_portal',   (pg_temp.item('e6100000-0000-0000-0000-000000000001', 'portal_registered')).id::text),
  ('tj_mail',     (pg_temp.item('e6100000-0000-0000-0000-000000000001', 'mail_decision_maker')).id::text),
  ('deon_portal', (pg_temp.item('e6100000-0000-0000-0000-000000000002', 'portal_registered')).id::text),
  ('none_portal', (pg_temp.item('e6100000-0000-0000-0000-000000000003', 'portal_registered')).id::text);
insert into _k select 'deon_op', id::text from account_openings
 where account_id = 'e6100000-0000-0000-0000-000000000002';

select is((select array_agg(o.owner_id::text order by o.account_id)
             from account_openings o where o.account_id::text like 'e6100000-%'),
          array['c0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000004', null],
          'fixtures: TJ''s opening, Deon''s, and one with no rep');

-- ── Eric works TJ's cards ───────────────────────────────────────────────────

select tests.authenticate_as('eric@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_item_set((select v::uuid from _k where k = 'tj_portal'), true) $$,
                'Eric ticks an item of TJ''s opening');
reset role;
select is((select row(i.origin, i.done_by)::text
             from account_opening_items i where i.id = (select v::uuid from _k where k = 'tj_portal')),
          row('PERSON', 'c0000000-0000-0000-0000-000000000005'::uuid)::text,
          'a person''s tick, by Eric');

select tests.authenticate_as('eric@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_item_set((select v::uuid from _k where k = 'tj_portal'), false) $$,
                'Eric unticks it');
reset role;
select is((select done_at from account_opening_items where id = (select v::uuid from _k where k = 'tj_portal')),
          null, 'it is open again');

select tests.authenticate_as('eric@gmxgroup.com', 'gmx-us');
select lives_ok($$ insert into _k select 'eric_task',
                     opening_item_due((select v::uuid from _k where k = 'tj_portal'),
                                      (current_date + 5), '10:00')::text $$,
                'Eric sets a date on an item of TJ''s opening');
reset role;
select is((select row(n.owner_id, n.due_date, n.due_time)::text from next_actions n
            where n.id = (select v::uuid from _k where k = 'eric_task')
              and n.opening_item_id = (select v::uuid from _k where k = 'tj_portal')),
          row('c0000000-0000-0000-0000-000000000003'::uuid, current_date + 5, '10:00'::time)::text,
          'the task is TJ''s, on that day and time');

select tests.authenticate_as('eric@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_item_due((select v::uuid from _k where k = 'tj_mail'), (current_date + 2)) $$,
                'Eric moves the date of an item that already has its task');
reset role;
select is((select n.due_date from next_actions n
            where n.opening_item_id = (select v::uuid from _k where k = 'tj_mail')),
          current_date + 2, 'its task moved');

-- ── Not a rep he does not support, not an opening with no rep ───────────────

select tests.authenticate_as('eric@gmxgroup.com', 'gmx-us');
select throws_ok($$ select opening_item_set((select v::uuid from _k where k = 'deon_portal'), true) $$,
                 '42501', null, 'Eric cannot tick Deon''s opening');
select throws_ok($$ select opening_item_due((select v::uuid from _k where k = 'deon_portal'), (current_date + 5)) $$,
                 '42501', null, 'nor date it');
select throws_ok($$ select opening_item_set((select v::uuid from _k where k = 'none_portal'), true) $$,
                 '42501', null, 'nor tick an opening with no rep');
select throws_ok($$ select opening_item_due((select v::uuid from _k where k = 'none_portal'), (current_date + 5)) $$,
                 '42501', null, 'nor date it');

-- ── Support does not start cards or move dealers ────────────────────────────

select throws_ok($$ select opening_start('e6100000-0000-0000-0000-000000000004') $$,
                 '42501', null, 'Eric cannot start the cards, not even at a dealer of TJ''s');
select throws_ok($$ select opening_assign((select v::uuid from _k where k = 'deon_op'),
                                          'c0000000-0000-0000-0000-000000000003') $$,
                 '42501', null, 'nor move a dealer to another rep');
reset role;

select is((select done_at from account_opening_items where id = (select v::uuid from _k where k = 'deon_portal')),
          null, 'Deon''s item is untouched');
select is((select count(*)::int from account_openings where account_id = 'e6100000-0000-0000-0000-000000000004'),
          0, 'no cards were started');
select is((select owner_id from account_openings where id = (select v::uuid from _k where k = 'deon_op')),
          'c0000000-0000-0000-0000-000000000004'::uuid, 'Deon''s dealer is still Deon''s');

-- ── A rep still works only his own ──────────────────────────────────────────

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok($$ select opening_item_set((select v::uuid from _k where k = 'tj_portal'), true) $$,
                 '42501', null, 'Deon still cannot tick TJ''s opening');
reset role;

select * from finish();
rollback;
