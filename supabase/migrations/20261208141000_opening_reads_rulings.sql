-- Account opening cards, slice 1: two rulings on the reads (20261208140000).
--
-- 1. A dealer's NEXT STEP is the dealer's, not the viewer's: the earliest open
--    task of the account dated today or later that is not one of the
--    opening's own, whoever owns it. A rep is never told "no next step" while
--    his manager's visit is booked. Its id, date and time are always given;
--    its text (action) only to a caller who may read that task under the
--    next_actions policy (owner visible, or an admin), else null.
-- 2. SUPPORT reads the board of the reps it supports: opening_board takes any
--    member in private.visible_membership_ids() from a manager, an admin or a
--    support member; with nobody named, the openings of the reps they see.
--    The openings with no rep stay admin and manager only. Ticking is
--    unchanged.
--
-- Replaces (same signatures): private.opening_card, public.opening_board.

-- ── One opening as a board object ────────────────────────────────────────────

create or replace function private.opening_card(p_opening_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'opening_id',     o.id,
    'account_id',     a.id,
    'account_name',   a.name,
    'city',           a.city,
    'state',          a.state,
    'owner_id',       o.owner_id,
    'pk_activity_id', o.pk_activity_id,
    'started_at',     o.started_at,
    'opened_at',      o.opened_at,
    'next_step', (
      select jsonb_build_object(
               'id',       n.id,
               'action',   case when n.owner_id in (select private.visible_membership_ids())
                                  or private.is_admin()
                                then n.action end,
               'due_date', n.due_date,
               'due_time', n.due_time)
      from public.next_actions n
      where n.org_id = o.org_id
        and n.account_id = o.account_id
        and n.completed_at is null
        and n.due_date >= current_date
        and n.opening_item_id is null
      order by n.due_date, n.due_time nulls last, n.created_at, n.id
      limit 1
    ),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id',             i.id,
               'step_key',       i.step_key,
               'card',           d.card,
               'position',       d.position,
               'label',          d.label,
               'rule',           d.rule,
               'done_at',        i.done_at,
               'origin',         i.origin,
               'done_by_name',   u.full_name,
               'evidence_kind',  i.evidence_kind,
               'evidence_label', i.evidence_label,
               'due_at',         i.due_at,
               'task', (
                 select jsonb_build_object('id', n.id, 'due_date', n.due_date,
                                           'due_time', n.due_time, 'time_zone', n.time_zone)
                 from public.next_actions n
                 where n.opening_item_id = i.id
                   and n.completed_at is null
               ))
             order by d.position, i.step_key)
      from public.account_opening_items i
      left join public.opening_step_definitions d
        on d.org_id = i.org_id and d.key = i.step_key
      left join public.memberships m on m.id = i.done_by
      left join public.users u on u.id = m.user_id
      where i.opening_id = o.id
    ), '[]'::jsonb)
  )
  from public.account_openings o
  join public.accounts a on a.id = o.account_id
  where o.id = p_opening_id;
$$;

revoke all on function private.opening_card(uuid) from public;

-- ── The board ────────────────────────────────────────────────────────────────

-- A rep gets his own, whatever is passed. An admin, a manager or a support
-- member names a member he sees (or nobody: every opening he sees that has a
-- rep). Only an admin or a manager asks for the openings with no rep
-- (p_unassigned). Anybody else is refused.
create or replace function public.opening_board(
  p_owner_id   uuid default null,
  p_unassigned boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me   uuid := private.active_membership_id();
  v_org  uuid := private.jwt_org_id();
  v_role text;
begin
  if v_me is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select m.role::text into v_role from public.memberships m where m.id = v_me;

  if coalesce(p_unassigned, false) then
    if not private.opening_can_manage() then
      raise exception 'Only an admin or a manager sees the openings with no rep' using errcode = '42501';
    end if;
    return coalesce((
      select jsonb_agg(private.opening_card(o.id) order by o.started_at desc, o.id)
      from public.account_openings o
      where o.org_id = v_org and o.owner_id is null
    ), '[]'::jsonb);
  end if;

  if v_role = 'rep' then
    return coalesce((
      select jsonb_agg(private.opening_card(o.id) order by o.started_at desc, o.id)
      from public.account_openings o
      where o.org_id = v_org and o.owner_id = v_me
    ), '[]'::jsonb);
  end if;

  if v_role not in ('admin', 'manager', 'support') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_owner_id is not null
     and not coalesce(p_owner_id in (select private.visible_membership_ids()), false) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(private.opening_card(o.id) order by o.started_at desc, o.id)
    from public.account_openings o
    where o.org_id = v_org
      and o.owner_id is not null
      and o.owner_id in (select private.visible_membership_ids())
      and (p_owner_id is null or o.owner_id = p_owner_id)
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.opening_board(uuid, boolean) from public, anon;
grant execute on function public.opening_board(uuid, boolean) to authenticated;
