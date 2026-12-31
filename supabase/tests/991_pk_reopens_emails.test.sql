-- A new PK asks for its e-mails again · tests 991 (20270112100000_pk_reopens_emails.sql).

begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id from memberships m join users u on u.id = m.user_id where u.email like '%@gmxgroup.com';
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9a00000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T991 of Deon', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP');
insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at) values
  ('e9a00000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'PK_TRAINING', 'd9a00000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), now() - interval '60 days');
create temp view _i as
  select d.key, d.rule, i.done_at, i.due_at, i.id, o.opened_at, o.reopened_at, o.reopened_pk_id
    from account_openings o join account_opening_items i on i.opening_id = o.id
    join opening_step_definitions d on d.org_id = i.org_id and d.key = i.step_key
   where o.account_id = 'd9a00000-0000-0000-0000-000000000001';
select is((select count(*) from _i), 8::bigint, 'the first PK starts the eight steps');

insert into contacts (org_id, account_id, name, influence_level, is_champion) values
  ('11111111-1111-1111-1111-111111111111', 'd9a00000-0000-0000-0000-000000000001', 'Ana', 'DECISION_MAKER', true);
do $$ declare r record; begin
  for r in select id from _i where done_at is null loop
    perform private.opening_item_mark(r.id, 'PERSON', (select id from _who where who = 'deon'), 'TASK', null, 'x');
  end loop;
end $$;
select isnt((select max(opened_at) from _i), null, 'all of them done, the dealer is past Connect');

-- One written down late is not a new one.
insert into activities (org_id, activity_type, primary_account_id, owner_id, occurred_at) values
  ('11111111-1111-1111-1111-111111111111', 'PK_TRAINING', 'd9a00000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), now() - interval '90 days');
select is((select count(*) from _i where done_at is null), 0::bigint, 'an older PK reopens nothing');

insert into activities (id, org_id, activity_type, primary_account_id, owner_id, occurred_at) values
  ('e9a00000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'PK_TRAINING', 'd9a00000-0000-0000-0000-000000000001', (select id from _who where who = 'deon'), now());
select is((select array_agg(key order by key) from _i where done_at is null), (select array_agg(key order by key) from _i where rule = 'EMAIL'), 'a later one reopens the e-mails, and only them');
select isnt((select max(opened_at) from _i), null, 'and the dealer stays past Connect');
select is((select max(reopened_pk_id::text) from _i), 'e9a00000-0000-0000-0000-000000000002', 'it says which PK');
select is((select bool_and(due_at > now()) from _i where key in ('mail_decision_maker', 'mail_legend')), true, 'with a new deadline');
select is((select count(*) from next_actions n join _i on _i.id = n.opening_item_id where n.completed_at is null and n.activity_id = 'e9a00000-0000-0000-0000-000000000002'), 2::bigint, 'and a new task for each that has one');
select is((select count(*) from next_actions n join _i on _i.id = n.opening_item_id where n.completed_at is not null), 0::bigint, 'the old ones let go');
select is((select private.opening_card(o.id) ? 'reopened_at' from account_openings o where o.account_id = 'd9a00000-0000-0000-0000-000000000001'), true, 'the card says so');

-- Sent again, and the same PK saved again.
do $$ declare r record; begin
  for r in select id from _i where done_at is null loop
    perform private.opening_item_mark(r.id, 'PERSON', (select id from _who where who = 'deon'), 'TASK', null, 'x');
  end loop;
end $$;
update activities set activity_type = 'DEALER_VISIT' where id = 'e9a00000-0000-0000-0000-000000000002';
update activities set activity_type = 'PK_TRAINING' where id = 'e9a00000-0000-0000-0000-000000000002';
select is((select count(*) from _i where done_at is null), 0::bigint, 'the same PK does not ask twice');
select is((select count(*) from account_opening_events e join _i on _i.id = e.item_id where e.reason = 'new PK'), 4::bigint, 'what was undone is on record');
select is(has_function_privilege('authenticated', 'private.opening_reopen_emails(uuid, uuid, timestamptz)', 'EXECUTE'), false, 'nobody calls it by hand');

select * from finish();
rollback;
