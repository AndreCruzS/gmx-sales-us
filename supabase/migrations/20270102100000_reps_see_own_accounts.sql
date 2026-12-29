-- A REP SEES THE DEALERS THAT ARE THEIRS, NOT THE WHOLE REGION (Andre,
-- 2026-12-29: "eu, enquanto rep, tenho que ter visibilidade apenas das contas
-- que estão vinculadas a mim").
--
-- Until now an account was seen by its owner's line AND by everybody who holds
-- its region, so two reps of one region read each other's whole book in
-- Accounts and in "Start the cards". The region no longer opens a dealer.
--
-- An account is linked to a rep when:
--   · it is theirs (accounts.owner_id), or
--   · they have work on it: its opening cards, a quote or deal, or a task or a
--     visit of theirs that is open or not three months old. Without this, a rep
--     with a quote on a dealer kept by an admin would read a quote with no
--     dealer name; and closing the last task there would shut the door before
--     the contacts of that same visit were saved.
-- Work opens a dealer only when it could be put there in the first place: a
-- person books, quotes and records on accounts they can already see (the
-- trigger only_on_my_accounts below). Otherwise a to-do on a peer's dealer
-- would be a key to it.
-- "They" is still private.visible_membership_ids(): a manager reads the reps
-- below, a support member the reps they support, an admin everybody.
--
-- What stays exactly as it was:
--   · a DISTRIBUTOR is readable by every member, and what hangs on it (notes,
--     quote items…) still opens by region: distributors serve a region, they
--     are nobody's own dealer;
--   · a distributor's people follow the branch's region (can_see_contact);
--   · Display Walls: none of its live functions reads these rules.

-- ── What a person has work on ────────────────────────────────────────────────

create or replace function private.worked_account_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with mine as materialized (
    select v.id from private.visible_membership_ids() as v(id)
  )
  select o.account_id
    from public.account_openings o
   where o.org_id = private.jwt_org_id()
     and (
       o.owner_id in (select id from mine)
       -- Cards with no rep yet are read by whoever hands them out.
       or (o.owner_id is null and private.opening_can_manage())
     )
  union
  select d.primary_account_id
    from public.opportunities d
   where d.org_id = private.jwt_org_id()
     and d.primary_account_id is not null
     and d.owner_id in (select id from mine)
  union
  select n.account_id
    from public.next_actions n
   where n.org_id = private.jwt_org_id()
     and n.account_id is not null
     and (n.completed_at is null or n.completed_at > now() - interval '90 days')
     and n.owner_id in (select id from mine)
  union
  select v.primary_account_id
    from public.activities v
   where v.org_id = private.jwt_org_id()
     and v.primary_account_id is not null
     and v.occurred_at > now() - interval '90 days'
     and v.owner_id in (select id from mine);
$$;

revoke all on function private.worked_account_ids() from public;
grant execute on function private.worked_account_ids() to authenticated;

-- ── The one rule everything on an account asks ───────────────────────────────

create or replace function private.can_see_account(p_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.accounts a
    where a.id = p_account_id
      and a.org_id = private.jwt_org_id()
      and (
        a.owner_id in (select private.visible_membership_ids())
        or (
          a.account_type = 'DISTRIBUTOR'
          and a.territory_id in (select private.visible_territory_ids())
        )
        or a.id in (select private.worked_account_ids())
      )
  );
$$;

-- The same rule as a SET. A policy that calls can_see_account asks it once per
-- row; over a table the size of sell_through that is thousands of times the same
-- question (8,000 rows took 5 seconds). "In this set" is worked out once.
create or replace function private.visible_account_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with mine as materialized (
    select v.id from private.visible_membership_ids() as v(id)
  ), regions as materialized (
    select t.id from private.visible_territory_ids() as t(id)
  ), worked as materialized (
    select w.id from private.worked_account_ids() as w(id)
  )
  select a.id
    from public.accounts a
   where a.org_id = private.jwt_org_id()
     and (
       a.owner_id in (select id from mine)
       or (a.account_type = 'DISTRIBUTOR' and a.territory_id in (select id from regions))
       or a.id in (select id from worked)
     );
$$;

revoke all on function private.visible_account_ids() from public;
grant execute on function private.visible_account_ids() to authenticated;

drop policy sell_through_select on public.sell_through;
create policy sell_through_select on public.sell_through
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
    and (
      (select private.is_admin())
      or dealer_id in (select private.visible_account_ids())
    )
  );

drop policy account_notes_select on public.account_notes;
create policy account_notes_select on public.account_notes
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
    and account_id in (select private.visible_account_ids())
  );

drop policy quote_items_select on public.quote_items;
create policy quote_items_select on public.quote_items
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
    and account_id in (select private.visible_account_ids())
  );

-- can_see_contact, as sets: a dealer's person with the dealer; a distributor's
-- by the branch's region, and the house's own people for everybody.
create or replace function private.distributor_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.id from public.accounts a
   where a.org_id = private.jwt_org_id() and a.account_type = 'DISTRIBUTOR';
$$;
create or replace function private.visible_branch_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select b.id from public.distributor_branches b
   where b.org_id = private.jwt_org_id()
     and b.territory_id in (select private.visible_territory_ids());
$$;
revoke all on function private.distributor_ids(), private.visible_branch_ids() from public;
grant execute on function private.distributor_ids(), private.visible_branch_ids() to authenticated;

drop policy contacts_select on public.contacts;
create policy contacts_select on public.contacts
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
    and case
      when account_id in (select private.distributor_ids()) then
        branch_id is null
        or (select private.is_admin())
        or branch_id in (select private.visible_branch_ids())
      else account_id in (select private.visible_account_ids())
    end
  );

-- ── Work goes on accounts one can see ────────────────────────────────────────

create or replace function private.only_on_my_accounts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account uuid := (to_jsonb(new) ->> tg_argv[0])::uuid;
begin
  -- Only a person using the app: a server job has its own rules.
  if v_account is null
     or current_setting('role', true) is distinct from 'authenticated'
     or private.active_membership_id() is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and v_account is not distinct from (to_jsonb(old) ->> tg_argv[0])::uuid then
    return new;
  end if;
  if private.is_admin()
     or private.can_see_account(v_account)
     or v_account in (select private.distributor_ids()) then
    return new;
  end if;
  raise exception 'That account is with somebody else' using errcode = '42501';
end;
$$;
revoke all on function private.only_on_my_accounts() from public;

create trigger only_on_my_accounts before insert or update of account_id on public.next_actions
  for each row execute function private.only_on_my_accounts('account_id');
create trigger only_on_my_accounts before insert or update of primary_account_id on public.opportunities
  for each row execute function private.only_on_my_accounts('primary_account_id');
create trigger only_on_my_accounts before insert or update of primary_account_id on public.activities
  for each row execute function private.only_on_my_accounts('primary_account_id');

drop policy accounts_select on public.accounts;
create policy accounts_select on public.accounts
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
    and (
      owner_id in (select private.visible_membership_ids())
      or (select private.is_admin())
      or account_type = 'DISTRIBUTOR'
      or id in (select private.worked_account_ids())
    )
  );

-- The region used to let a peer reach the row for writing too; the check then
-- refused anything but taking the account over. That door closes with it.
drop policy accounts_update on public.accounts;
create policy accounts_update on public.accounts
  for update to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
    and (
      owner_id in (select private.visible_membership_ids())
      or (select private.is_admin())
    )
  )
  with check (
    org_id = (select private.jwt_org_id())
    and (
      owner_id in (select private.visible_membership_ids())
      or (select private.is_admin())
    )
  );

-- ── "Is this dealer already here?" ───────────────────────────────────────────
-- A rep who cannot see a peer's dealer would register it a second time. This
-- answers only for the name being registered — the same name, with or without
-- the city in it — and says who has it. It is not a search: a part of a name
-- finds nothing.

create or replace function private.name_key(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(lower(coalesce(p_text, '')), '[^a-z0-9]+', '', 'g');
$$;

revoke all on function private.name_key(text) from public;
grant execute on function private.name_key(text) to authenticated;

create or replace function public.account_already_here(
  p_name text,
  p_city text default null,
  p_state text default null
)
returns table (name text, city text, state text, rep_name text, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with asked as (
    select private.name_key(p_name) as n,
           private.name_key(p_name) || private.name_key(p_city) as nc,
           private.name_key(p_city) as c,
           upper(nullif(btrim(p_state), '')) as s
  )
  select a.name, a.city, a.state, u.full_name,
         a.owner_id = private.active_membership_id()
    from public.accounts a
    cross join asked q
    left join public.memberships m on m.id = a.owner_id
    left join public.users u on u.id = m.user_id
   where a.org_id = private.jwt_org_id()
     and private.is_active_member()
     and length(q.n) >= 3
     and (
       private.name_key(a.name) in (q.n, q.nc)
       or private.name_key(a.name) || private.name_key(a.city) = q.n
     )
     -- One name in two places is two dealers.
     and (q.c = '' or a.city is null or private.name_key(a.city) = q.c)
     and (q.s is null or a.state is null or upper(a.state) = q.s)
   order by a.name
   limit 5;
$$;

revoke all on function public.account_already_here(text, text, text) from public, anon;
grant execute on function public.account_already_here(text, text, text) to authenticated;

-- ── An admin gives an account to somebody ────────────────────────────────────
-- No screen could change whose account it is. The opening cards go along: to
-- the same rep, or under "No rep yet" when the account goes to an admin (only a
-- rep holds cards), with their open tasks kept by the new owner. Everything
-- else a person did there — quotes, visits, other tasks — stays theirs.

create or replace function public.account_give_to(p_account_id uuid, p_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org     uuid := private.jwt_org_id();
  v_opening uuid;
begin
  if not private.is_admin() then
    raise exception 'Only an admin changes whose account it is' using errcode = '42501';
  end if;
  if p_owner_id is null or not exists (
    select 1 from public.memberships m
     where m.id = p_owner_id and m.org_id = v_org
       and m.status = 'active' and m.role in ('rep', 'manager', 'admin')
  ) then
    raise exception 'An account goes to an active member of the team' using errcode = '23514';
  end if;

  update public.accounts a
     set owner_id = p_owner_id
   where a.id = p_account_id and a.org_id = v_org;
  if not found then
    raise exception 'Account not found' using errcode = '42501';
  end if;

  select o.id into v_opening
    from public.account_openings o
   where o.account_id = p_account_id and o.org_id = v_org
     for update;
  if not found then
    return;
  end if;

  if private.opening_is_rep(p_owner_id) then
    perform public.opening_assign(v_opening, p_owner_id);
  else
    update public.next_actions n
       set owner_id = p_owner_id
     where n.opening_item_id in (
             select i.id from public.account_opening_items i where i.opening_id = v_opening
           )
       and n.progress <> 'DONE'
       and n.completed_at is null
       and n.owner_id is distinct from p_owner_id;
    update public.account_openings set owner_id = null where id = v_opening;
  end if;
end;
$$;

revoke all on function public.account_give_to(uuid, uuid) from public, anon;
grant execute on function public.account_give_to(uuid, uuid) to authenticated;
