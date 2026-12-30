-- What is checked off in Develop and Retain · tests 94 (20270105100000_stage_marks.sql).

begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

create temp table _who as
  select split_part(u.email, '@', 1) as who, m.id from memberships m join users u on u.id = m.user_id where u.email like '%@gmxgroup.com';
grant select on _who to authenticated;
insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source) values
  ('d9400000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'T94 of Deon', 'DEALER', 'Irvine', 'CA',
   'b0000000-0000-0000-0000-000000000002', (select id from _who where who = 'deon'), 'EXISTING_RELATIONSHIP');

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
select lives_ok($$ insert into dealer_step_marks (id, org_id, account_id, step_key) values
  ('e9400000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'd9400000-0000-0000-0000-000000000001', 'sample_delivered') $$, 'a rep checks a step of his dealer');
select throws_ok($$ insert into dealer_step_marks (org_id, account_id, step_key) values
  ('11111111-1111-1111-1111-111111111111', 'd9400000-0000-0000-0000-000000000001', 'visit_report') $$, '23514', null, 'not a step that is read from what was recorded');
select throws_ok($$ insert into dealer_step_marks (org_id, account_id, step_key) values
  ('11111111-1111-1111-1111-111111111111', 'd0000000-0000-0000-0000-000000000005', 'sample_delivered') $$, '23514', 'Only a dealer has these steps', 'only a dealer');
select throws_ok($$ insert into dealer_step_marks (org_id, account_id, step_key, created_by) values
  ('11111111-1111-1111-1111-111111111111', 'd9400000-0000-0000-0000-000000000001', 'display_agreed', (select id from _who where who = 'bianca')) $$, '42501', null, 'never in somebody else''s name');
select throws_ok($$ insert into dealer_step_marks (org_id, account_id, step_key) values
  ('11111111-1111-1111-1111-111111111111', 'd9400000-0000-0000-0000-000000000001', 'display_installed') $$, '23514', null, 'the display is confirmed with a photo');
select throws_ok($$ insert into dealer_step_marks (org_id, account_id, step_key, photo_path) values
  ('11111111-1111-1111-1111-111111111111', 'd9400000-0000-0000-0000-000000000001', 'display_installed', '11111111-1111-1111-1111-111111111111/d0000000-0000-0000-0000-000000000005/a.jpg') $$, '23514', 'That photo is of another dealer', 'a photo of this dealer');
select lives_ok($$ insert into dealer_step_marks (id, org_id, account_id, step_key, photo_path) values
  ('e9400000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'd9400000-0000-0000-0000-000000000001', 'display_installed', '11111111-1111-1111-1111-111111111111/d9400000-0000-0000-0000-000000000001/a.jpg') $$, 'with it, it is on the floor');
select lives_ok($$ insert into dealer_step_marks (org_id, account_id, step_key) values
  ('11111111-1111-1111-1111-111111111111', 'd9400000-0000-0000-0000-000000000001', 'display_checked') $$, 'one that is up can be checked without a photo');
select is((select has_display_wall and display_last_verified_at is not null from accounts where id = 'd9400000-0000-0000-0000-000000000001'), true, 'and the account says so');
delete from dealer_step_marks where id = 'e9400000-0000-0000-0000-000000000002';
select is((select has_display_wall from accounts where id = 'd9400000-0000-0000-0000-000000000001'), false, 'taken back, it is not');
select throws_ok($$ insert into dealer_step_marks (org_id, account_id, step_key) values
  ('11111111-1111-1111-1111-111111111111', 'd9400000-0000-0000-0000-000000000001', 'display_checked') $$, '23514', 'There is no display wall there yet', 'and none there cannot be checked');
select throws_ok($$ insert into dealer_step_marks (org_id, account_id, step_key) values
  ('11111111-1111-1111-1111-111111111111', 'd9400000-0000-0000-0000-000000000001', 'new_product') $$, '23514', null, 'the product they do not buy yet has a name');
reset role;

select tests.set_claims('bianca@gmxgroup.com', 'gmx-us');
set local role authenticated;
select lives_ok($$ insert into dealer_step_marks (id, org_id, account_id, step_key) values
  ('e9400000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'd9400000-0000-0000-0000-000000000001', 'display_agreed') $$, 'an admin checks one on a rep''s dealer');
reset role;

select tests.set_claims('anthony@gmxgroup.com', 'gmx-us');
set local role authenticated;
select is((select count(*) from dealer_step_marks), 0::bigint, 'a colleague reads none');
select throws_ok($$ insert into dealer_step_marks (org_id, account_id, step_key) values
  ('11111111-1111-1111-1111-111111111111', 'd9400000-0000-0000-0000-000000000001', 'sample_delivered') $$, '42501', 'That account is with somebody else', 'nor checks one');
select is(private.dealer_photo_mine('11111111-1111-1111-1111-111111111111/d9400000-0000-0000-0000-000000000001/a.jpg'), false, 'nor sees its photo');
reset role;

select tests.set_claims('deon@gmxgroup.com', 'gmx-us');
set local role authenticated;
with u as (delete from dealer_step_marks where id = 'e9400000-0000-0000-0000-000000000003' returning 1) select is((select count(*) from u), 1::bigint, 'the rep takes back what the office checked');
select is(private.dealer_photo_mine('11111111-1111-1111-1111-111111111111/d9400000-0000-0000-0000-000000000001/a.jpg'), true, 'and sees the photos of his dealer');
select is(private.dealer_photo_mine('11111111-1111-1111-1111-111111111111/x/a.jpg'), false, 'and nothing that is not a dealer''s');
reset role;
select is(has_table_privilege('anon', 'public.dealer_step_marks', 'select'), false, 'nobody signed out reads them');

select * from finish();
rollback;
