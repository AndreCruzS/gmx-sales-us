-- What is owed to a dealer, whoever has it
--
-- Andre, 2026-12-31: seven things were promised to Burton Lumber at a PK, all in
-- Bianca's name and all late, and the dealer's own rep read "Nothing owed": a rep
-- reads only the next steps in their own name. Whoever has a dealer now reads
-- everything booked with it, and with whom it is.
--
-- A function, and not a wider policy: the agenda, the weekly review and the
-- dashboards read next_actions as "my work", and it stays that. It changes
-- nobody's right to write: `may_write` says who still can.

create or replace function public.dealer_next_actions(p_account_id uuid, p_since timestamptz default null)
returns table (
  id             uuid,
  action         text,
  due_date       date,
  due_time       time,
  account_id     uuid,
  completed_at   timestamptz,
  owner_id       uuid,
  created_via    text,
  kind           text,
  objective      text,
  created_at     timestamptz,
  updated_at     timestamptz,
  activity_id    uuid,
  opportunity_id uuid,
  priority       text,
  owner_name     text,
  mine           boolean,
  may_write      boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.action, n.due_date, n.due_time, n.account_id, n.completed_at, n.owner_id,
         n.created_via::text, n.kind::text, n.objective::text, n.created_at, n.updated_at,
         n.activity_id, n.opportunity_id, n.priority::text, u.full_name,
         coalesce(n.owner_id = private.active_membership_id(), false),
         -- next_actions_update, in the same words.
         (select private.is_admin()) or n.owner_id in (select private.visible_membership_ids())
    from public.next_actions n
    left join public.memberships m on m.id = n.owner_id
    left join public.users u on u.id = m.user_id
   where n.account_id = p_account_id
     and n.org_id = private.jwt_org_id()
     and (select private.is_active_member())
     and (n.completed_at is null or p_since is null or n.completed_at >= p_since)
     and (
       (select private.is_admin())
       or n.owner_id in (select private.visible_membership_ids())
       or n.account_id in (select private.own_account_ids())
     );
$$;
revoke all on function public.dealer_next_actions(uuid, timestamptz) from public, anon;
grant execute on function public.dealer_next_actions(uuid, timestamptz) to authenticated;
