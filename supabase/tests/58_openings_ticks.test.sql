-- Account opening cards · tests 58: a person ticks, the contacts tick, an
-- untick is kept.
--
-- People (seed): Bianca (admin, c…01), João (manager, c…02), TJ (rep, c…03),
-- Deon (rep, c…04); Riley (rep of acme-test). Every account, contact and
-- activity is made here, inside the transaction.

begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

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

create function pg_temp.events(p_account uuid, p_action text)
returns int
language sql
as $$
  select count(*)::int from public.account_opening_events e
    join public.account_opening_items i on i.id = e.item_id
    join public.account_openings o on o.id = i.opening_id
   where o.account_id = p_account and e.action = p_action;
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────

insert into accounts (id, org_id, name, account_type, state, territory_id, owner_id, lead_source)
select ('e5800000-0000-0000-0000-00000000000' || n)::uuid, '11111111-1111-1111-1111-111111111111',
       'T58 Dealer ' || n, 'DEALER', 'NY', 'b0000000-0000-0000-0000-000000000001',
       'c0000000-0000-0000-0000-000000000003', 'EXISTING_RELATIONSHIP'
  from generate_series(1, 5) n;

-- Dealer 1 already has its people when the PK lands. Two decision makers:
-- the older one (Amby) is the evidence.
insert into contacts (id, org_id, account_id, name, job_title, influence_level, is_champion, created_at) values
  ('e5820000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   'e5800000-0000-0000-0000-000000000001', 'Amby Espinal', 'Branch Manager',
   'DECISION_MAKER', false, now() - interval '3 days'),
  ('e5820000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
   'e5800000-0000-0000-0000-000000000001', 'Leo Legend', null,
   'HIGH', true, now() - interval '2 days'),
  ('e5820000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
   'e5800000-0000-0000-0000-000000000001', 'Zed Later', 'Owner',
   'DECISION_MAKER', false, now() - interval '1 day');

-- Dealer 4 has a decision maker; TJ records its PK himself (below).
insert into contacts (id, org_id, account_id, name, job_title, influence_level) values
  ('e5820000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
   'e5800000-0000-0000-0000-000000000004', 'Rae Boss', 'Owner', 'DECISION_MAKER');

-- PKs at dealers 1, 2 and 3 (TJ, the dealers' owner, owns the three openings).
insert into activities (org_id, activity_type, primary_account_id, owner_id, occurred_at)
select '11111111-1111-1111-1111-111111111111', 'PK_TRAINING',
       ('e5800000-0000-0000-0000-00000000000' || n)::uuid,
       'c0000000-0000-0000-0000-000000000003', '2026-12-01 15:00+00'
  from generate_series(1, 3) n;

insert into _k select 'dm2', (pg_temp.item('e5800000-0000-0000-0000-000000000002', 'decision_maker')).id::text;
insert into _k select 'legend2', (pg_temp.item('e5800000-0000-0000-0000-000000000002', 'legend')).id::text;
insert into _k select 'portal2', (pg_temp.item('e5800000-0000-0000-0000-000000000002', 'portal_registered')).id::text;
insert into _k select 'dm3', (pg_temp.item('e5800000-0000-0000-0000-000000000003', 'decision_maker')).id::text;
insert into _k select 'op2', id::text from account_openings
 where account_id = 'e5800000-0000-0000-0000-000000000002';

-- ── The contacts tick when the opening is made ──────────────────────────────

select is((select row(origin, done_by, evidence_kind, evidence_ref)::text
             from pg_temp.item('e5800000-0000-0000-0000-000000000001', 'decision_maker')),
          row('AUTO', null::uuid, 'CONTACT', 'e5820000-0000-0000-0000-000000000001'::uuid)::text,
          'decision maker: ticked by the rule, from the oldest decision maker');
select is((pg_temp.item('e5800000-0000-0000-0000-000000000001', 'decision_maker')).evidence_label,
          'contact Amby Espinal, Branch Manager', 'its label names the contact and the title');
select is((select row(origin, done_by, evidence_kind, evidence_ref)::text
             from pg_temp.item('e5800000-0000-0000-0000-000000000001', 'legend')),
          row('AUTO', null::uuid, 'CONTACT', 'e5820000-0000-0000-0000-000000000002'::uuid)::text,
          'legend: ticked by the rule, from the champion');
select is((pg_temp.item('e5800000-0000-0000-0000-000000000001', 'legend')).evidence_label,
          'contact Leo Legend', 'no title: the name alone');
select is(pg_temp.events('e5800000-0000-0000-0000-000000000001', 'MARK'), 2, 'two MARK events');

-- ── Two decision makers: an untick re-reads the rules at once ───────────────

insert into _k select 'dm1', (pg_temp.item('e5800000-0000-0000-0000-000000000001', 'decision_maker')).id::text;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((select row(r ->> 'origin', r ->> 'evidence_label')::text
             from opening_item_set((select v::uuid from _k where k = 'dm1'), false) r),
          row('AUTO', 'contact Zed Later, Owner')::text,
          'TJ rejects Amby: the item is done again at once, from the second decision maker');
reset role;
select is((pg_temp.item('e5800000-0000-0000-0000-000000000001', 'decision_maker')).evidence_ref,
          'e5820000-0000-0000-0000-000000000003'::uuid, 'its evidence is Zed');
select is(private.opening_evidence_rejected((select v::uuid from _k where k = 'dm1'),
                                            'e5820000-0000-0000-0000-000000000001'),
          true, 'the Amby pair stays rejected');

-- ── Flagging a contact after the opening ────────────────────────────────────

select is((pg_temp.item('e5800000-0000-0000-0000-000000000002', 'decision_maker')).done_at,
          null, 'a dealer with no contacts: the decision maker item is open');

insert into contacts (id, org_id, account_id, name, job_title, influence_level) values
  ('e5820000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111',
   'e5800000-0000-0000-0000-000000000002', 'Dana First', 'Purchasing', 'HIGH');
select is((pg_temp.item('e5800000-0000-0000-0000-000000000002', 'decision_maker')).done_at,
          null, 'a contact who is not a decision maker ticks nothing');

update contacts set influence_level = 'DECISION_MAKER' where id = 'e5820000-0000-0000-0000-000000000004';
select is((pg_temp.item('e5800000-0000-0000-0000-000000000002', 'decision_maker')).evidence_ref,
          'e5820000-0000-0000-0000-000000000004'::uuid, 'flagging her a decision maker ticks the item');

-- ── TJ unticks it: that contact is never used again ─────────────────────────

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(opening_item_set((select v::uuid from _k where k = 'dm2'), false) ->> 'done_at',
          null, 'TJ unticks it');
reset role;

select is((pg_temp.item('e5800000-0000-0000-0000-000000000002', 'decision_maker')).origin,
          null, 'the item is open, nothing of the tick is left');
select is((select row(e.by, e.evidence_ref)::text from account_opening_events e
            where e.item_id = (select v::uuid from _k where k = 'dm2') and e.action = 'UNMARK'),
          row('c0000000-0000-0000-0000-000000000003'::uuid,
              'e5820000-0000-0000-0000-000000000004'::uuid)::text,
          'one UNMARK event, by TJ, carrying the contact he rejected');
select is(private.opening_evidence_rejected((select v::uuid from _k where k = 'dm2'),
                                            'e5820000-0000-0000-0000-000000000004'),
          true, 'that pair counts as rejected');

update contacts set job_title = 'Head of Purchasing' where id = 'e5820000-0000-0000-0000-000000000004';
select is((pg_temp.item('e5800000-0000-0000-0000-000000000002', 'decision_maker')).done_at,
          null, 'editing the rejected contact leaves the item open');

insert into contacts (id, org_id, account_id, name, job_title, influence_level) values
  ('e5820000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111',
   'e5800000-0000-0000-0000-000000000002', 'Evan Second', 'Owner', 'DECISION_MAKER');
select is((pg_temp.item('e5800000-0000-0000-0000-000000000002', 'decision_maker')).evidence_ref,
          'e5820000-0000-0000-0000-000000000005'::uuid, 'a second decision maker ticks it');

-- A name change on the evidence refreshes the label, and only the label.
create temp table _ev as
select count(*)::int n from account_opening_events where item_id = (select v::uuid from _k where k = 'dm2');
update contacts set name = 'Evan Second-Smith', job_title = null
 where id = 'e5820000-0000-0000-0000-000000000005';
select is((select row(evidence_ref, evidence_label)::text
             from pg_temp.item('e5800000-0000-0000-0000-000000000002', 'decision_maker')),
          row('e5820000-0000-0000-0000-000000000005'::uuid, 'contact Evan Second-Smith')::text,
          'renaming the evidence contact refreshes its label');
select is((select count(*)::int from account_opening_events
            where item_id = (select v::uuid from _k where k = 'dm2')),
          (select n from _ev), 'and logs nothing');

-- ── A rule removal is not a rejection ───────────────────────────────────────

insert into contacts (id, org_id, account_id, name, job_title, is_champion) values
  ('e5820000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111',
   'e5800000-0000-0000-0000-000000000002', 'Gia Legend', 'Installer', true);
select is((pg_temp.item('e5800000-0000-0000-0000-000000000002', 'legend')).evidence_ref,
          'e5820000-0000-0000-0000-000000000006'::uuid, 'flagging a legend ticks the legend item');

update contacts set is_champion = false where id = 'e5820000-0000-0000-0000-000000000006';
select is((pg_temp.item('e5800000-0000-0000-0000-000000000002', 'legend')).done_at,
          null, 'un-flagging the evidence contact of an AUTO tick opens the item');
select is((select row(e.by, e.evidence_ref, e.reason)::text from account_opening_events e
            where e.item_id = (select v::uuid from _k where k = 'legend2') and e.action = 'UNMARK'),
          row(null::uuid, 'e5820000-0000-0000-0000-000000000006'::uuid, 'rule')::text,
          'the rule''s UNMARK has nobody and the reason rule');
select is(private.opening_evidence_rejected((select v::uuid from _k where k = 'legend2'),
                                            'e5820000-0000-0000-0000-000000000006'),
          false, 'it does not count as a rejection');

update contacts set is_champion = true where id = 'e5820000-0000-0000-0000-000000000006';
select is((select row(origin, evidence_ref)::text
             from pg_temp.item('e5800000-0000-0000-0000-000000000002', 'legend')),
          row('AUTO', 'e5820000-0000-0000-0000-000000000006'::uuid)::text,
          're-flagging the same contact ticks it again');

-- ── The evidence contact moves to another dealer (Review Focus 6) ───────────

update contacts set account_id = 'e5800000-0000-0000-0000-000000000003'
 where id = 'e5820000-0000-0000-0000-000000000006';
select is((pg_temp.item('e5800000-0000-0000-0000-000000000002', 'legend')).done_at,
          null, 'the old dealer''s legend item is open');
select is((pg_temp.item('e5800000-0000-0000-0000-000000000003', 'legend')).evidence_ref,
          'e5820000-0000-0000-0000-000000000006'::uuid, 'the new dealer''s is ticked from her');

-- ── A person's tick ─────────────────────────────────────────────────────────

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((select row(r ->> 'step_key', r ->> 'origin', r ->> 'done_by', r ->> 'evidence_kind')::text
             from opening_item_set((select v::uuid from _k where k = 'portal2'), true) r),
          row('portal_registered', 'PERSON', 'c0000000-0000-0000-0000-000000000003', null::text)::text,
          'TJ ticks portal_registered: origin PERSON, done by TJ');
select isnt(opening_name_contact((select v::uuid from _k where k = 'dm3'), p_name => 'Gil Hand'), null,
            'TJ names the decision maker by hand');
reset role;

update contacts set influence_level = null where id = 'e5820000-0000-0000-0000-000000000005';
select is((pg_temp.item('e5800000-0000-0000-0000-000000000002', 'portal_registered')).origin,
          'PERSON', 'un-flagging contacts never touches a person''s tick');

insert into contacts (id, org_id, account_id, name, influence_level) values
  ('e5820000-0000-0000-0000-000000000007', '11111111-1111-1111-1111-111111111111',
   'e5800000-0000-0000-0000-000000000003', 'Hal Boss', 'DECISION_MAKER');
delete from contacts where id = 'e5820000-0000-0000-0000-000000000007';
select is((select row(origin, done_by)::text
             from pg_temp.item('e5800000-0000-0000-0000-000000000003', 'decision_maker')),
          row('PERSON', 'c0000000-0000-0000-0000-000000000003'::uuid)::text,
          'a decision maker added then deleted leaves the hand tick alone');

-- ── Idempotent (Review Focus 5) ─────────────────────────────────────────────

create temp table _ev2 as
select (select count(*)::int from account_opening_events
         where item_id = (select v::uuid from _k where k = 'portal2')) n,
       (select count(*)::int from account_opening_events
         where item_id = (select v::uuid from _k where k = 'dm2')) dm;
insert into _k select 'portal_done', done_at::text
  from pg_temp.item('e5800000-0000-0000-0000-000000000002', 'portal_registered');
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((opening_item_set((select v::uuid from _k where k = 'portal2'), true) ->> 'done_at')::timestamptz,
          (select v::timestamptz from _k where k = 'portal_done'),
          'ticking a ticked item returns it unchanged');
select is(opening_item_set((select v::uuid from _k where k = 'dm2'), false) ->> 'id',
          (select v from _k where k = 'dm2'), 'unticking an open item returns it');
reset role;
select is((select count(*)::int from account_opening_events
            where item_id = (select v::uuid from _k where k = 'portal2')),
          (select n from _ev2), 'and adds no event');
select is((select count(*)::int from account_opening_events
            where item_id = (select v::uuid from _k where k = 'dm2')),
          (select dm from _ev2), 'the open item gained no UNMARK either');

-- ── All eight: the dealer is opened ─────────────────────────────────────────

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
-- The two people first: those steps are ticked by naming somebody.
select opening_name_contact(i.id, p_name => 'T58 ' || i.step_key)
  from account_opening_items i
 where i.opening_id = (select v::uuid from _k where k = 'op2')
   and i.step_key in ('decision_maker', 'legend') and i.done_at is null;
select is((select count(*)::int from account_opening_items i,
                  lateral opening_item_set(i.id, true) r
            where i.opening_id = (select v::uuid from _k where k = 'op2')),
          8, 'TJ ticks every item');
reset role;
select isnt((select opened_at from account_openings where id = (select v::uuid from _k where k = 'op2')),
            null, 'all eight ticked: opened_at is set');

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is(opening_item_set((select v::uuid from _k where k = 'portal2'), false) ->> 'done_at',
          null, 'TJ unticks one');
reset role;
select is((select opened_at from account_openings where id = (select v::uuid from _k where k = 'op2')),
          null, 'opened_at is cleared');

-- ── Who may tick ────────────────────────────────────────────────────────────

-- An opening with no rep yet (dealer 5): only an admin or a manager ticks it.
insert into _k select 'op5', private.opening_create(
  '11111111-1111-1111-1111-111111111111', 'e5800000-0000-0000-0000-000000000005',
  null, now(), null, null)::text;
insert into _k select 'portal5', (pg_temp.item('e5800000-0000-0000-0000-000000000005', 'portal_registered')).id::text;
select is((select owner_id from account_openings where id = (select v::uuid from _k where k = 'op5')),
          null, 'dealer 5''s opening has no rep');
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok($$ select opening_item_set((select v::uuid from _k where k = 'portal5'), true) $$,
                 '42501', null, 'a rep cannot tick an item of an opening with no rep');
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select is(opening_item_set((select v::uuid from _k where k = 'portal5'), true) ->> 'origin',
          'PERSON', 'Bianca (admin) can');
reset role;

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select throws_ok($$ select opening_item_set((select v::uuid from _k where k = 'portal2'), true) $$,
                 '42501', null, 'Deon cannot tick TJ''s item');
reset role;
select tests.authenticate_as('joao@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_item_set((select v::uuid from _k where k = 'portal2'), true) $$,
                'João (manager) can');
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_item_set((select v::uuid from _k where k = 'portal2'), false) $$,
                'Bianca (admin) can');
reset role;
select tests.authenticate_as('riley@acme.test', 'acme-test');
select throws_ok($$ select opening_item_set((select v::uuid from _k where k = 'portal2'), true) $$,
                 '42501', null, 'Riley (another organisation) cannot');
reset role;

-- ── A PK recorded by a rep through the app's own role ───────────────────────

select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select lives_ok(
  $$ insert into activities (org_id, activity_type, primary_account_id, owner_id, occurred_at)
     values ('11111111-1111-1111-1111-111111111111', 'PK_TRAINING',
             'e5800000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000003',
             '2026-12-03 15:00+00') $$,
  'TJ records a PK as himself');
reset role;
select is((select row(origin, evidence_ref)::text
             from pg_temp.item('e5800000-0000-0000-0000-000000000004', 'decision_maker')),
          row('AUTO', 'e5820000-0000-0000-0000-000000000009'::uuid)::text,
          'the opening is made and its rules applied');

select * from finish();
rollback;
