-- Account opening cards · tests 57: a PK at a dealer starts its cards, and
-- only reps own them.
--
-- People (seed): Bianca (admin, c…01), João (manager, c…02), TJ (rep, c…03),
-- Deon (rep, c…04), Eric (support, c…05); Riley (rep of acme-test, c…07).
-- Every account and activity is made here, inside the transaction.

begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

create temp table _k (k text primary key, v text);
grant select, insert on _k to authenticated;

-- ── Fixtures ────────────────────────────────────────────────────────────────

insert into accounts (id, org_id, name, account_type, state, territory_id, owner_id, lead_source) values
  -- a dealer Bianca owns: TJ's PK there makes TJ the owner
  ('e5700000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   'T57 Dealer of Bianca', 'DEALER', 'NY', 'b0000000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000001', 'EXISTING_RELATIONSHIP'),
  -- a dealer Deon owns: TJ's PK there leaves Deon the owner
  ('e5700000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
   'T57 Dealer of Deon', 'DEALER', 'CA', 'b0000000-0000-0000-0000-000000000002',
   'c0000000-0000-0000-0000-000000000004', 'EXISTING_RELATIONSHIP'),
  -- a second dealer of Bianca's: her own PK, no rep anywhere
  ('e5700000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
   'T57 Dealer of Bianca 2', 'DEALER', 'NY', 'b0000000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000001', 'EXISTING_RELATIONSHIP'),
  -- a distributor
  ('e5700000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111',
   'T57 Distributor of TJ', 'DISTRIBUTOR', 'NY', 'b0000000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000003', 'EXISTING_RELATIONSHIP'),
  -- dealers for opening_start
  ('e5700000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111',
   'T57 Dealer of TJ', 'DEALER', 'NY', 'b0000000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000003', 'EXISTING_RELATIONSHIP'),
  ('e5700000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111',
   'T57 Dealer TJ cannot see', 'DEALER', 'CA', 'b0000000-0000-0000-0000-000000000002',
   'c0000000-0000-0000-0000-000000000004', 'EXISTING_RELATIONSHIP'),
  ('e5700000-0000-0000-0000-000000000007', '11111111-1111-1111-1111-111111111111',
   'T57 Free dealer 1', 'DEALER', 'NY', 'b0000000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000001', 'EXISTING_RELATIONSHIP'),
  ('e5700000-0000-0000-0000-000000000008', '11111111-1111-1111-1111-111111111111',
   'T57 Free dealer 2', 'DEALER', 'NY', 'b0000000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000001', 'EXISTING_RELATIONSHIP'),
  -- a dealer whose PK lands while the trigger is off: the backfill's job
  ('e5700000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
   'T57 Dealer for the backfill', 'DEALER', 'NY', 'b0000000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000001', 'EXISTING_RELATIONSHIP'),
  -- the other organisation
  ('e5700000-0000-0000-0000-000000000010', '22222222-2222-2222-2222-222222222222',
   'T57 Acme dealer', 'DEALER', 'IL', 'b0000000-0000-0000-0000-000000000003',
   'c0000000-0000-0000-0000-000000000007', 'EXISTING_RELATIONSHIP');

-- ── A PK at a dealer starts its cards ───────────────────────────────────────

insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at)
values ('e5710000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'PK_TRAINING', 'e5700000-0000-0000-0000-000000000001',
        'c0000000-0000-0000-0000-000000000003', '2026-12-01 15:00+00');

select is((select count(*)::int from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000001'),
          1, 'a PK at a dealer makes one opening');
select is((select owner_id from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000001'),
          'c0000000-0000-0000-0000-000000000003'::uuid,
          'the dealer''s owner is not a rep, so the rep who logged the PK owns it');
select is((select started_at from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000001'),
          '2026-12-01 15:00+00'::timestamptz, 'started_at is the PK''s occurred_at');
select is((select pk_activity_id from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000001'),
          'e5710000-0000-0000-0000-000000000001'::uuid, 'the opening points at its PK');
select is((select count(*)::int from account_opening_items i
             join account_openings o on o.id = i.opening_id
            where o.account_id = 'e5700000-0000-0000-0000-000000000001'),
          8, 'eight items, one per active definition');
select is((select array_agg(i.step_key order by i.step_key) from account_opening_items i
             join account_openings o on o.id = i.opening_id
            where o.account_id = 'e5700000-0000-0000-0000-000000000001'
              and i.due_at = private.business_day_after(o.started_at, 1)),
          array['decision_maker', 'legend', 'mail_decision_maker', 'mail_legend'],
          'the four Dealer checks are due at the end of the next business day');
select is((select count(*)::int from account_opening_items i
             join account_openings o on o.id = i.opening_id
            where o.account_id = 'e5700000-0000-0000-0000-000000000001'
              and i.due_at is null),
          4, 'the other four carry no deadline');
select is((select count(*)::int from account_opening_items i
             join account_openings o on o.id = i.opening_id
            where o.account_id = 'e5700000-0000-0000-0000-000000000001'
              and i.done_at is null),
          8, 'every item starts open');

insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at)
values ('e5710000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
        'PK_TRAINING', 'e5700000-0000-0000-0000-000000000002',
        'c0000000-0000-0000-0000-000000000003', '2026-12-02 15:00+00');
select is((select owner_id from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000002'),
          'c0000000-0000-0000-0000-000000000004'::uuid,
          'the dealer''s owner is a rep (Deon): Deon owns it, whoever logged the PK');

insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at)
values ('e5710000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
        'PK_TRAINING', 'e5700000-0000-0000-0000-000000000003',
        'c0000000-0000-0000-0000-000000000001', '2026-12-02 15:00+00');
select is((select count(*)::int from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000003' and owner_id is null),
          1, 'Bianca''s PK at Bianca''s dealer: an opening with no owner');

-- A second PK at the same dealer (Review Focus 1).
select lives_ok(
  $$ insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at)
     values ('e5710000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111',
             'PK_TRAINING', 'e5700000-0000-0000-0000-000000000001',
             'c0000000-0000-0000-0000-000000000004', '2026-12-05 15:00+00') $$,
  'a second PK at the same dealer is saved');
select is((select count(*)::int from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000001'),
          1, 'still one opening');
select is((select started_at from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000001'),
          '2026-12-01 15:00+00'::timestamptz, 'started_at is unchanged');
select is((select count(*)::int from account_opening_items i
             join account_openings o on o.id = i.opening_id
            where o.account_id = 'e5700000-0000-0000-0000-000000000001'),
          8, 'and still eight items');

-- Not a dealer, or no template (Review Focus 2).
select lives_ok(
  $$ insert into activities (org_id, activity_type, primary_account_id, owner_id)
     values ('11111111-1111-1111-1111-111111111111', 'PK_TRAINING',
             'e5700000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000003') $$,
  'a PK at a distributor is saved');
select is((select count(*)::int from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000004'),
          0, 'and opens nothing');

delete from opening_step_definitions where org_id = '22222222-2222-2222-2222-222222222222';
select lives_ok(
  $$ insert into activities (org_id, activity_type, primary_account_id, owner_id)
     values ('22222222-2222-2222-2222-222222222222', 'PK_TRAINING',
             'e5700000-0000-0000-0000-000000000010', 'c0000000-0000-0000-0000-000000000007') $$,
  'a PK in an organisation with no checklist is saved');
select is((select count(*)::int from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000010'),
          0, 'and opens nothing');

insert into activities (org_id, activity_type, primary_account_id, owner_id)
values ('11111111-1111-1111-1111-111111111111', 'DEALER_VISIT',
        'e5700000-0000-0000-0000-000000000007', 'c0000000-0000-0000-0000-000000000003');
select is((select count(*)::int from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000007'),
          0, 'a dealer visit opens nothing');

-- ── opening_start ───────────────────────────────────────────────────────────

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
insert into _k select 'tj_start', opening_start('e5700000-0000-0000-0000-000000000005')::text;
select throws_ok(
  $$ select opening_start('e5700000-0000-0000-0000-000000000006') $$,
  '42501', null, 'a rep cannot start the cards of a dealer he cannot see');
select throws_ok(
  $$ select opening_start('e5700000-0000-0000-0000-000000000005') $$,
  '23514', 'This dealer already has its cards', 'a dealer with cards cannot start again');
select throws_ok(
  $$ select opening_start('e5700000-0000-0000-0000-000000000004') $$,
  '23514', null, 'a distributor has no cards');
select throws_ok(
  $$ select opening_start('e5700000-0000-0000-0000-000000000007', 'c0000000-0000-0000-0000-000000000004') $$,
  '42501', null, 'a rep cannot give the cards to somebody else');
select throws_ok(
  $$ select opening_assign((select v::uuid from _k where k = 'tj_start'),
                           'c0000000-0000-0000-0000-000000000004') $$,
  '42501', null, 'a rep cannot reassign an opening');
reset role;

select is((select owner_id from account_openings where id = (select v::uuid from _k where k = 'tj_start')),
          'c0000000-0000-0000-0000-000000000003'::uuid, 'the rep who starts the cards owns them');
select is((select pk_activity_id is null and created_by = 'c0000000-0000-0000-0000-000000000003'
                  and started_at = now()
             from account_openings where id = (select v::uuid from _k where k = 'tj_start')),
          true, 'started by hand: no PK, started now, created by TJ');
select is((select count(*)::int from account_opening_items
            where opening_id = (select v::uuid from _k where k = 'tj_start')),
          8, 'with its eight items');

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
insert into _k select 'bia_start',
  opening_start('e5700000-0000-0000-0000-000000000007', 'c0000000-0000-0000-0000-000000000004')::text;
select throws_ok(
  $$ select opening_start('e5700000-0000-0000-0000-000000000008', 'c0000000-0000-0000-0000-000000000005') $$,
  '23514', null, 'support (Eric) cannot own an opening');
reset role;
select is((select owner_id from account_openings where id = (select v::uuid from _k where k = 'bia_start')),
          'c0000000-0000-0000-0000-000000000004'::uuid, 'an admin gives the cards to Deon');

-- ── opening_assign ──────────────────────────────────────────────────────────

insert into _k select 'pk_opening', id::text from account_openings
 where account_id = 'e5700000-0000-0000-0000-000000000001';

select tests.authenticate_as('joao@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ select opening_assign((select v::uuid from _k where k = 'pk_opening'),
                           'c0000000-0000-0000-0000-000000000004') $$,
  'a manager reassigns an opening');
select throws_ok(
  $$ select opening_assign((select v::uuid from _k where k = 'pk_opening'),
                           'c0000000-0000-0000-0000-000000000001') $$,
  '23514', null, 'an admin is not a rep: no opening is hers');
reset role;
select is((select owner_id from account_openings where id = (select v::uuid from _k where k = 'pk_opening')),
          'c0000000-0000-0000-0000-000000000004'::uuid, 'the opening is Deon''s now');

-- ── The backfill ────────────────────────────────────────────────────────────

alter table activities disable trigger opening_on_pk;
insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at) values
  ('e5710000-0000-0000-0000-000000000010', '11111111-1111-1111-1111-111111111111',
   'PK_TRAINING', 'e5700000-0000-0000-0000-000000000009',
   'c0000000-0000-0000-0000-000000000004', now() - interval '10 days'),
  ('e5710000-0000-0000-0000-000000000011', '11111111-1111-1111-1111-111111111111',
   'PK_TRAINING', 'e5700000-0000-0000-0000-000000000009',
   'c0000000-0000-0000-0000-000000000003', now() - interval '20 days'),
  ('e5710000-0000-0000-0000-000000000012', '11111111-1111-1111-1111-111111111111',
   'PK_TRAINING', 'e5700000-0000-0000-0000-000000000009',
   'c0000000-0000-0000-0000-000000000003', now() - interval '200 days');
alter table activities enable trigger opening_on_pk;

select is(private.opening_backfill(90), 1, 'the backfill opens the dealer whose PK it missed');
select is((select pk_activity_id from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000009'),
          'e5710000-0000-0000-0000-000000000011'::uuid,
          'from its earliest PK inside the window');
select is((select owner_id from account_openings
            where account_id = 'e5700000-0000-0000-0000-000000000009'),
          'c0000000-0000-0000-0000-000000000003'::uuid, 'owned by the rep of that PK');

create temp table _before as select count(*)::int n from account_openings;
select is(private.opening_backfill(90), 0, 're-running the backfill creates nothing');
select is((select count(*)::int from account_openings), (select n from _before),
          'the number of openings is unchanged');

select * from finish();
rollback;
