-- Display Walls · tests 38 (20261202120000_wall_only_isolation.sql).
--
-- A person whose role is `wall` has the module and NOTHING else. This signs in
-- as one (Kelcy) and counts the rows she can read in every table and view of
-- the public schema — discovered from the catalogue, so a table added later is
-- covered without anyone remembering to add it here — and in the functions
-- that hand out rows on their own authority.
--
-- Outside the module she may read exactly two rows: her own user and her own
-- membership. The shell needs both to know who she is.

begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create temp table _seen (rel text primary key, cnt bigint);
grant select, insert on _seen to authenticated;

do $$
declare
  r record;
  v bigint;
begin
  perform tests.set_claims('kelcy@maximowood.com', 'gmx-us');
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
  loop
    perform set_config('role', 'authenticated', true);
    begin
      execute format('select count(*) from public.%I', r.relname) into v;
    exception when insufficient_privilege then
      v := 0; -- refused outright is also "reads nothing"
    end;
    perform set_config('role', 'postgres', true);
    insert into _seen values (r.relname, v);
  end loop;
end;
$$;

select is(
  (select string_agg(rel || '=' || cnt, ', ' order by rel) from _seen
    where cnt > 0 and rel not like 'wall\_%' and rel <> 'walls'),
  'memberships=1, users=1',
  'outside the module a wall-only person reads her own user and membership, nothing else');
select cmp_ok((select cnt from _seen where rel = 'walls'), '>', 0::bigint,
  'the probe is not vacuous: she does read walls');
select cmp_ok((select count(*) from _seen), '>', 60::bigint,
  'the probe covered the schema');

select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select ok(not (select private.is_active_member()),
  'a wall-only person is not an active member of Maximo Channel');
select is((select role::text from memberships), 'wall', 'she reads her own membership');
select is((select count(*) from pk_board_items()), 0::bigint, 'pk_board_items hands her nothing');
select is((select count(*) from pk_board_visits()), 0::bigint, 'pk_board_visits hands her nothing');
select is((select count(*) from pk_member_names()), 0::bigint, 'pk_member_names hands her nothing');
select is(
  (select count(*) from pk_dealer_names(array(select id from activities limit 50))),
  0::bigint, 'pk_dealer_names hands her nothing');
select is((select count(*) from storage.objects), 0::bigint, 'she reads no stored file');

-- Controls: the same questions, asked by people the rest of the app is for.
reset role;
select tests.authenticate_as('deon@gmxgroup.com', 'gmx-us');
select ok((select private.is_active_member()), 'a rep is still an active member');
reset role;
select tests.authenticate_as('bianca@gmxgroup.com', 'gmx-us');
select cmp_ok((select count(*) from pk_member_names()), '>', 0::bigint,
  'an admin still gets the member names');

select is(
  (select count(*) from pk_member_names() where role = 'wall'),
  0::bigint, 'and the wall-only people are not offered as owners of sales work');

reset role;
select tests.clear_auth();
select * from finish();
rollback;
