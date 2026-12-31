-- What each dealer is waiting for, for "Do now"
--
-- Bianca's order (2026-12-31): what we owe first, then buyers at risk, open
-- opportunities, new dealers and the routine. The list of dealers read only the
-- rep's own next steps, so Burton Lumber, with seven late promises in the
-- office's name, was not even on it. One row a dealer the caller answers for.
--
--   late, since, holders   next steps past their day, whoever has them;
--   samples_since          samples confirmed delivered, and nobody asked since;
--   display_since          a display agreed on, and not on the floor yet.

create or replace function public.dealer_priorities(p_today date)
returns table (
  account_id    uuid,
  late          integer,
  since         date,
  holders       text[],
  samples_since timestamptz,
  display_since timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as materialized (
    select o.id from private.own_account_ids() as o(id)
  ), dealers as (
    select a.id, a.has_display_wall
      from public.accounts a
     where a.org_id = private.jwt_org_id()
       and (select private.is_active_member())
       and a.account_type = 'DEALER'
       and ((select private.is_admin()) or a.id in (select id from mine))
  ), owed as (
    select n.account_id, count(*)::integer as late, min(n.due_date) as since,
           -- Whose they are, but the caller's own.
           array_agg(distinct u.full_name) filter (where n.owner_id is distinct from private.active_membership_id() and u.full_name is not null) as holders
      from public.next_actions n
      join dealers d on d.id = n.account_id
      left join public.memberships m on m.id = n.owner_id
      left join public.users u on u.id = m.user_id
     where n.completed_at is null
       and n.due_date < p_today
       and n.created_via is distinct from 'opening'
       and n.priority is distinct from 'ELIMINATE'
     group by n.account_id
  ), marks as (
    select k.account_id,
           max(k.created_at) filter (where k.step_key = 'sample_delivered') as delivered,
           max(k.created_at) filter (where k.step_key = 'display_agreed') as agreed
      from public.dealer_step_marks k
      join dealers d on d.id = k.account_id
     where k.step_key in ('sample_delivered', 'display_agreed')
     group by k.account_id
  )
  select d.id, coalesce(o.late, 0), o.since, coalesce(o.holders, '{}'),
         case when k.delivered is not null and not exists (
           select 1 from public.activities v
            where v.primary_account_id = d.id and v.activity_type = 'SAMPLE_FOLLOWUP' and v.occurred_at > k.delivered
         ) then k.delivered end,
         case when not d.has_display_wall then k.agreed end
    from dealers d
    left join owed o on o.account_id = d.id
    left join marks k on k.account_id = d.id
   where o.late > 0 or k.delivered is not null or (k.agreed is not null and not d.has_display_wall);
$$;
revoke all on function public.dealer_priorities(date) from public, anon;
grant execute on function public.dealer_priorities(date) to authenticated;
