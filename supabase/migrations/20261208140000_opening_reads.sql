-- Account opening cards, slice 1: the reads.
--
-- Three functions the page and the agent connector call; none writes.
--
--   opening_board(p_owner_id, p_unassigned)  the cards of one rep (or of every
--                                            rep, or of nobody yet), one jsonb
--                                            object per opening
--   opening_summary()                        per rep: checks done of total,
--                                            dealers opening / opened / late
--   opening_for_account(p_account_id)        one dealer's cards, or null
--
-- Who reads what follows the table policy of account_openings: an opening is
-- read by whoever sees its owner (private.visible_membership_ids), an opening
-- with no owner by admins and managers only. A rep is always given his own.
--
-- An item's task is shown only while it is open (completed_at is null). The
-- dealer's NEXT STEP is its earliest open task dated today or later that is
-- not one of the opening's own, among the tasks the caller may read (the
-- next_actions policy: owner visible, or an admin).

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
      select jsonb_build_object('id', n.id, 'action', n.action,
                                'due_date', n.due_date, 'due_time', n.due_time)
      from public.next_actions n
      where n.org_id = o.org_id
        and n.account_id = o.account_id
        and n.completed_at is null
        and n.due_date >= current_date
        and n.opening_item_id is null
        and (n.owner_id in (select private.visible_membership_ids()) or private.is_admin())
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

-- The caller may read this opening (the account_openings policy, as a test).
create or replace function private.opening_can_read(p_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_owner_id is null then private.opening_can_manage()
    else coalesce(p_owner_id in (select private.visible_membership_ids()), false)
  end;
$$;

revoke all on function private.opening_can_read(uuid) from public;

-- ── The board ────────────────────────────────────────────────────────────────

-- A rep gets his own, whatever is passed. An admin or a manager names a member
-- he sees (or nobody: every opening he sees that has a rep), or asks for the
-- openings with no rep (p_unassigned). Anybody else is refused.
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

  if not private.opening_can_manage() then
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

-- ── The summary ──────────────────────────────────────────────────────────────

-- One row per rep the caller sees who owns at least one opening (a rep: only
-- himself), and how many openings have no rep (0 for a rep).
create or replace function public.opening_summary()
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
  if v_role = 'wall' then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'reps', coalesce((
      select jsonb_agg(jsonb_build_object(
               'membership_id', r.owner_id,
               'name',          r.full_name,
               'checks_done',   r.checks_done,
               'checks_total',  r.checks_total,
               'opening',       r.opening,
               'opened',        r.opened,
               'late',          r.late)
             order by r.full_name, r.owner_id)
      from (
        select o.owner_id,
               u.full_name,
               sum(c.done)::int                                   as checks_done,
               sum(c.total)::int                                  as checks_total,
               count(*) filter (where o.opened_at is null)::int     as opening,
               count(*) filter (where o.opened_at is not null)::int as opened,
               count(*) filter (where c.late)::int                as late
        from public.account_openings o
        join public.memberships m on m.id = o.owner_id
        left join public.users u on u.id = m.user_id
        cross join lateral (
          select count(*) filter (where i.done_at is not null) as done,
                 count(*)                                      as total,
                 coalesce(bool_or(i.done_at is null and i.due_at < now()), false) as late
          from public.account_opening_items i
          where i.opening_id = o.id
        ) c
        where o.org_id = v_org
          and o.owner_id is not null
          and (case when v_role = 'rep' then o.owner_id = v_me
                    else o.owner_id in (select private.visible_membership_ids()) end)
        group by o.owner_id, u.full_name
      ) r
    ), '[]'::jsonb),
    'unassigned', case
      when private.opening_can_manage() then (
        select count(*)::int from public.account_openings o
        where o.org_id = v_org and o.owner_id is null)
      else 0
    end
  );
end;
$$;

revoke all on function public.opening_summary() from public, anon;
grant execute on function public.opening_summary() to authenticated;

-- ── One dealer ───────────────────────────────────────────────────────────────

-- The cards of a dealer the caller sees, or null when it has none (or none the
-- caller may read).
create or replace function public.opening_for_account(p_account_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if private.active_membership_id() is null or not private.can_see_account(p_account_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select o.id into v_id
  from public.account_openings o
  where o.org_id = private.jwt_org_id()
    and o.account_id = p_account_id
    and private.opening_can_read(o.owner_id);

  if v_id is null then
    return null;
  end if;
  return private.opening_card(v_id);
end;
$$;

revoke all on function public.opening_for_account(uuid) from public, anon;
grant execute on function public.opening_for_account(uuid) to authenticated;
