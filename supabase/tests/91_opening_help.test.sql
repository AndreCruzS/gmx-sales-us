-- "Need help" on a step of the cards · tests 91 (20270102120000_opening_help.sql).
--
-- deon = the rep; anthony = another rep; eric = support, for TJ only;
-- joao = manager; bianca = admin.

begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

create temp table _k (k text primary key, v uuid);
grant select, insert on _k to authenticated;
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9100000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T91 Lumber', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000004', 'EXISTING_RELATIONSHIP');
insert into _k select 'op', private.opening_create('11111111-1111-1111-1111-111111111111', 'd9100000-0000-0000-0000-000000000001',
  null, now() - interval '30 days', 'c0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004');
insert into _k select i.step_key, i.id from account_opening_items i where i.opening_id = (select v from _k where k = 'op');

create function pg_temp.help(p_key text) returns jsonb language sql as $$
  select i -> 'help' from jsonb_array_elements(opening_for_account('d9100000-0000-0000-0000-000000000001') -> 'items') i
   where i ->> 'step_key' = p_key;
$$;
create function pg_temp.late_of(p_rep uuid) returns int language sql as $$
  select coalesce((select (r ->> 'late')::int from jsonb_array_elements(opening_summary() -> 'reps') r
                    where (r ->> 'membership_id')::uuid = p_rep), 0);
$$;
create temp table _n (k text primary key, v int);
grant select, insert on _n to authenticated;

-- ── Asking ───────────────────────────────────────────────────────────────────

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
insert into _n select 'late before', pg_temp.late_of('c0000000-0000-0000-0000-000000000004');
select throws_ok($$ select opening_help_ask((select v from _k where k = 'decision_maker'), 'OTHER', ' ') $$, '23514', 'Say what you need',
  'something else needs words');
select throws_ok($$ select opening_help_ask((select v from _k where k = 'decision_maker'), 'NONSENSE') $$, '23514', null, 'a reason is one of the list');
insert into _k select 'h1', opening_help_ask((select v from _k where k = 'decision_maker'), 'DECIDER_UNREACHABLE', 'He never picks up');
select isnt((select v from _k where k = 'h1'), null, 'the rep asks for help on a step');
select is((select row(x ->> 'reason', x ->> 'note', x ->> 'taken_by_name', x ->> 'closed_at')::text from pg_temp.help('decision_maker') x),
  row('DECIDER_UNREACHABLE', 'He never picks up', null::text, null::text)::text, 'the card shows it on that step');
select is(pg_temp.help('legend'), 'null'::jsonb, 'and on no other');
select throws_ok($$ select opening_help_ask((select v from _k where k = 'decision_maker'), 'PORTAL') $$, '23514', null, 'one open request a step');
select throws_ok($$ select opening_help_open() $$, '42501', null, 'the desk''s list is not a rep''s');
select throws_ok($$ select opening_help_take((select v from _k where k = 'h1')) $$, '42501', null, 'nor does a rep take one');
select throws_ok($$ select opening_help_answer((select v from _k where k = 'h1'), 'x') $$, '42501', null, 'or answer it');
select throws_ok($$ update opening_help set answer = 'x' $$, '42501', null, 'the table is not written by hand');

-- Every late step waits for somebody: the dealer is not late.
insert into _k select 'h2', opening_help_ask((select v from _k where k = 'legend'), 'DECIDER_UNKNOWN');
insert into _k select 'h3', opening_help_ask((select v from _k where k = 'mail_decision_maker'), 'DECIDER_UNKNOWN');
select is(pg_temp.late_of('c0000000-0000-0000-0000-000000000004'), (select v from _n where k = 'late before'), 'one late step not asked about: still late');
insert into _k select 'h4', opening_help_ask((select v from _k where k = 'mail_legend'), 'DECIDER_UNKNOWN');
select is(pg_temp.late_of('c0000000-0000-0000-0000-000000000004'), (select v - 1 from _n where k = 'late before'), 'all of them asked about: not the rep''s delay');
reset role;

select tests.authenticate_as('anthony@gmxgroup.com', 'gmx-us');
select is((select count(*)::int from opening_help), 0, 'another rep sees none of it');
select throws_ok($$ select opening_help_ask((select v from _k where k = 'portal_registered'), 'PORTAL') $$, '42501', null, 'and asks nothing there');
select is(opening_help_mail((select v from _k where k = 'h1')), null, 'nor reads what the e-mail says');
select throws_ok($$ select opening_help_withdraw((select v from _k where k = 'h1')) $$, '23514', null, 'nor takes it back');
reset role;

-- ── Taking and answering ─────────────────────────────────────────────────────

select tests.authenticate_as('joao@gmxgroup.com', 'gmx-us');
select is((select count(*)::int from jsonb_array_elements(opening_help_open()) h where h ->> 'account_name' = 'T91 Lumber'), 4, 'a manager reads the open ones');
select lives_ok($$ select opening_help_take((select v from _k where k = 'h1')) $$, 'and takes one');
reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select isnt(pg_temp.help('decision_maker') ->> 'taken_by_name', null, 'the rep sees who has it');
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_help_take((select v from _k where k = 'h1')) $$, 'an admin may take it over');
select throws_ok($$ select opening_help_answer((select v from _k where k = 'h1'), '  ') $$, '23514', 'Write the answer', 'it closes with words');
select lives_ok($$ select opening_help_answer((select v from _k where k = 'h1'), ' Ask for Jim at the counter ') $$, 'the answer');
select throws_ok($$ select opening_help_answer((select v from _k where k = 'h1'), 'again') $$, '23514', null, 'is given once');
reset role;

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select is(pg_temp.help('decision_maker') ->> 'answer', 'Ask for Jim at the counter', 'the rep reads it on the step');
reset role;
select is((select due_at from account_opening_items where id = (select v from _k where k = 'decision_maker')), private.business_day_after(now(), 1),
  'and has a new business day');

select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select opening_help_answer((select v from _k where k = 'h3'), 'It is Jim');
reset role;
select is((select n.due_date from next_actions n where n.opening_item_id = (select v from _k where k = 'mail_decision_maker')),
  (private.business_day_after(now(), 1) at time zone 'America/New_York')::date, 'a step''s task moves with it');

-- ── Other ways it ends ───────────────────────────────────────────────────────

select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select isnt(opening_help_ask((select v from _k where k = 'decision_maker'), 'NOT_INTERESTED'), null, 'an answered step may be asked about again');
select lives_ok($$ select opening_name_contact((select v from _k where k = 'decision_maker'), p_name => 'Jim') $$, 'done after all');
reset role;
select is((select closed_how from opening_help where item_id = (select v from _k where k = 'decision_maker') order by asked_at desc, closed_how = 'DONE' desc limit 1), 'DONE',
  'doing the step closes what was asked');
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select lives_ok($$ select opening_help_withdraw((select v from _k where k = 'h2')) $$, 'the rep takes a request back');
select is(pg_temp.help('legend'), 'null'::jsonb, 'and the step no longer shows it');
reset role;

-- ── Who is told ──────────────────────────────────────────────────────────────

update memberships set gets_help_requests = false where org_id = '11111111-1111-1111-1111-111111111111';
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select is(opening_help_mail((select v from _k where k = 'h4')) -> 'team', jsonb_build_array('c0000000-0000-0000-0000-000000000001'),
  'with nobody marked, the admins');
reset role;
update memberships set gets_help_requests = true where id = 'c0000000-0000-0000-0000-000000000002';
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select is(opening_help_mail((select v from _k where k = 'h4')) -> 'team', jsonb_build_array('c0000000-0000-0000-0000-000000000002'),
  'otherwise whoever is marked');
reset role;

select is((opening_help_mail((select v from _k where k = 'h4')) ->> 'rep')::uuid, 'c0000000-0000-0000-0000-000000000004'::uuid,
  'the mail knows who has the cards') from (select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us')) s;
reset role;

-- ── Another organisation ─────────────────────────────────────────────────────

select tests.authenticate_as('alex@acme.test', 'acme-test');
select is(opening_help_open(), '[]'::jsonb, 'another organisation''s admin reads none');
select throws_ok($$ select opening_help_answer((select v from _k where k = 'h4'), 'x') $$, '23514', null, 'and answers none');
reset role;

select * from finish();
rollback;
