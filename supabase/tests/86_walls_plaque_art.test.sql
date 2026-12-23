-- Display Walls · tests 86 (20261230100000_wall_plaques.sql).
--
-- THE PLAQUES' ART is a library the module reads and nobody writes from the
-- app: members of the module see their own organisation's, a rep outside the
-- module sees none, and no signed-in person adds, changes or removes one.

begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

delete from wall_plaques;
insert into wall_plaques (org_id, species, profile, coating, texture, file_name, art_path, thumb_path, size_bytes)
values
  ('11111111-1111-1111-1111-111111111111', 'Ayous', 'Shiplap', 'Ebony', 'None', 'a.pdf',
   '11111111-1111-1111-1111-111111111111/t86.pdf', '11111111-1111-1111-1111-111111111111/t86.webp', 10),
  ('22222222-2222-2222-2222-222222222222', 'Ayous', 'Shiplap', 'Ebony', 'None', 'b.pdf',
   '22222222-2222-2222-2222-222222222222/t86.pdf', '22222222-2222-2222-2222-222222222222/t86.webp', 10);
insert into storage.objects (bucket_id, name) values
  ('plaques', '11111111-1111-1111-1111-111111111111/t86.pdf'),
  ('plaques', '22222222-2222-2222-2222-222222222222/t86.pdf');

select throws_ok(
  $$ insert into wall_plaques (org_id, species, profile, coating, texture, file_name, art_path, thumb_path, size_bytes)
     values ('11111111-1111-1111-1111-111111111111', 'Ayous', 'Shiplap', 'Ebony', 'None', 'c.pdf', 'x', 'y', 1) $$,
  '23505', null, 'a plaque has one art');
select is((select public from storage.buckets where id = 'plaques'), false, 'the bucket is private');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is((select array_agg(file_name) from wall_plaques), array['a.pdf'],
  'a member reads the organisation''s own plaques, and only those');
select is((select count(*) from storage.objects where bucket_id = 'plaques' and name like '%/t86.pdf'), 1::bigint,
  'and opens only its own art');
select throws_ok(
  $$ insert into wall_plaques (org_id, species, profile, file_name, art_path, thumb_path, size_bytes)
     values ('11111111-1111-1111-1111-111111111111', 'Ash', 'Wave', 'c.pdf', 'x', 'y', 1) $$,
  '42501', null, 'a member adds none');
select throws_ok($$ update wall_plaques set art_path = 'z' $$, '42501', null, 'changes none');
select throws_ok($$ delete from wall_plaques $$, '42501', null, 'and removes none');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('plaques', '11111111-1111-1111-1111-111111111111/new.pdf') $$,
  '42501', null, 'nor puts a file in the bucket');
reset role;
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok($$ delete from wall_plaques $$, '42501', null, 'not even an admin of the module');
reset role;
select tests.authenticate_as('tj@gmxgroup.com', 'gmx-us');
select is((select count(*) from wall_plaques), 0::bigint, 'a rep outside the module sees no plaque');
select is((select count(*) from storage.objects where bucket_id = 'plaques'), 0::bigint, 'and no art');
reset role;

select * from finish();
rollback;
