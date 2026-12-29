-- What was recorded at a dealer, whoever recorded it
--
-- A rep reads their own visits and calls (activities_select). What an admin, or
-- a colleague, records at one of their dealers stayed out of sight: the rep's
-- Home went on saying "Visits 0" (Andre, 2026-12-29: "tem que ter visibilidade
-- do que está sendo feito lá").
--
-- The rule on the table is left as it is: the agenda, the week's review and the
-- dashboards read it as "my work", and only an owner edits. This is a reading of
-- its own, for the dealer: what the caller could read already, and everything
-- recorded at the accounts that are theirs. An account one only quoted or
-- visited does not open what its own rep wrote there.

create or replace function private.own_account_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with mine as materialized (
    select v.id from private.visible_membership_ids() as v(id)
  )
  select a.id
    from public.accounts a
   where a.org_id = private.jwt_org_id() and a.owner_id in (select id from mine)
  union
  select o.account_id
    from public.account_openings o
   where o.org_id = private.jwt_org_id() and o.owner_id in (select id from mine);
$$;
revoke all on function private.own_account_ids() from public;

create or replace function public.account_history(p_since timestamptz default null, p_account_id uuid default null)
returns table (
  id              uuid,
  account_id      uuid,
  activity_type   text,
  occurred_at     timestamptz,
  what_happened   text,
  key_information text,
  created_via     text,
  mine            boolean,
  by_name         text
)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.primary_account_id, v.activity_type::text, v.occurred_at,
         v.what_happened, v.key_information, v.created_via::text,
         v.owner_id = private.active_membership_id(),
         u.full_name
    from public.activities v
    left join public.memberships m on m.id = v.owner_id
    left join public.users u on u.id = m.user_id
   where v.org_id = private.jwt_org_id()
     and (select private.is_active_member())
     and v.primary_account_id is not null
     and (p_account_id is null or v.primary_account_id = p_account_id)
     and (p_since is null or v.occurred_at >= p_since)
     and (
       (select private.is_admin())
       or v.owner_id in (select private.visible_membership_ids())
       or v.primary_account_id in (select private.own_account_ids())
     );
$$;
revoke all on function public.account_history(timestamptz, uuid) from public, anon;
grant execute on function public.account_history(timestamptz, uuid) to authenticated;
