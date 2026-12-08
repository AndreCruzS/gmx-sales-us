-- Account opening cards, slice 1: a support member ticks and dates the cards
-- of the reps they support (Andre, 2026-12-08: Eric "will act ticking things
-- for the reps"). This supersedes "support reads only".
--
-- Who may work an opening's items (tick, untick, set a date) is now one rule,
-- private.opening_can_work(owner):
--   · the opening's owner;
--   · an admin or a manager, on an opening with no rep or of a rep they see;
--   · a support member, on an opening WITH a rep that is in
--     private.visible_membership_ids() (a rep they support).
-- An opening with no rep stays admin/manager only. opening_start and
-- opening_assign are NOT widened: support does not start cards or move
-- dealers. A tick by a support member is a PERSON tick done by that member.
--
-- Replaces (same signatures, every other behaviour kept, grants restated):
--   public.opening_item_set  (live body in 20261208122000_opening_set_no_rep.sql)
--   public.opening_item_due  (live body in 20261208150000_opening_review_fixes.sql)

-- ── The rule ─────────────────────────────────────────────────────────────────

create or replace function private.opening_can_work(p_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(p_owner_id = private.active_membership_id(), false)
    or (
      private.opening_can_manage()
      and (p_owner_id is null or p_owner_id in (select private.visible_membership_ids()))
    )
    or (
      p_owner_id is not null
      and exists (
        select 1 from public.memberships m
        where m.id = private.active_membership_id()
          and m.role = 'support'
      )
      and p_owner_id in (select private.visible_membership_ids())
    );
$$;

revoke all on function private.opening_can_work(uuid) from public;
grant execute on function private.opening_can_work(uuid) to authenticated, service_role;

-- ── A tick ───────────────────────────────────────────────────────────────────

create or replace function public.opening_item_set(p_item_id uuid, p_done boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me      uuid := private.active_membership_id();
  v_org     uuid := private.jwt_org_id();
  v_owner   uuid;
  v_account uuid;
  v_item    public.account_opening_items;
begin
  if v_me is null or p_done is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select o.owner_id, o.account_id into v_owner, v_account
    from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where i.id = p_item_id and i.org_id = v_org;
  if not found then
    raise exception 'Item not found' using errcode = '42501';
  end if;

  if not private.opening_can_work(v_owner) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if p_done then
    perform private.opening_item_mark(p_item_id, 'PERSON', v_me, null, null, null);
  elsif private.opening_item_unmark(p_item_id, v_me) then
    perform private.opening_apply_rules(v_account);
  end if;

  select * into v_item from public.account_opening_items i where i.id = p_item_id;
  return jsonb_build_object(
    'id',             v_item.id,
    'step_key',       v_item.step_key,
    'done_at',        v_item.done_at,
    'origin',         v_item.origin,
    'done_by',        v_item.done_by,
    'evidence_kind',  v_item.evidence_kind,
    'evidence_label', v_item.evidence_label
  );
end;
$$;

revoke all on function public.opening_item_set(uuid, boolean) from public, anon, authenticated;
grant execute on function public.opening_item_set(uuid, boolean) to authenticated;

-- ── A date from the card ─────────────────────────────────────────────────────

create or replace function public.opening_item_due(
  p_item_id  uuid,
  p_due_date date,
  p_due_time time default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_zone    constant text := 'America/New_York';
  v_today   constant date := (now() at time zone 'America/Los_Angeles')::date;
  v_me      uuid := private.active_membership_id();
  v_org     uuid := private.jwt_org_id();
  v_opening uuid;
  v_o       record;
  v_item    public.account_opening_items;
  v_task    uuid;
  v_gives   boolean;
begin
  if v_me is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select i.opening_id into v_opening
    from public.account_opening_items i
   where i.id = p_item_id and i.org_id = v_org;
  if not found then
    raise exception 'Item not found' using errcode = '42501';
  end if;

  select o.org_id, o.account_id, o.pk_activity_id, o.owner_id into v_o
    from public.account_openings o
   where o.id = v_opening
     for update;

  if not private.opening_can_work(v_o.owner_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if p_due_date is null then
    raise exception 'A date is needed' using errcode = '23514';
  end if;
  if v_o.owner_id is null then
    raise exception 'Give the opening to a rep first' using errcode = '23514';
  end if;

  select * into v_item from public.account_opening_items i where i.id = p_item_id for update;
  if v_item.done_at is not null then
    raise exception 'This item is done' using errcode = '23514';
  end if;

  update public.account_opening_items i
     set due_at = (p_due_date + coalesce(p_due_time, time '23:59')) at time zone v_zone
   where i.id = p_item_id;

  -- The owner test the nightly recompute uses, on the task's own owner.
  update public.next_actions n
     set due_date  = p_due_date,
         due_time  = p_due_time,
         time_zone = case when p_due_time is null then null else v_zone end,
         priority  = case
                       when n.priority = 'ELIMINATE' then n.priority
                       else private.stored_priority(
                              n.important, p_due_date, v_today,
                              coalesce((select m.role in ('admin', 'support')
                                          from public.memberships m where m.id = n.owner_id), false))
                     end
   where n.opening_item_id = p_item_id
  returning n.id into v_task;

  if v_task is null then
    v_gives := coalesce((select m.role in ('admin', 'support')
                           from public.memberships m where m.id = v_o.owner_id), false);
    insert into public.next_actions
      (org_id, owner_id, account_id, activity_id, action, due_date, due_time, time_zone,
       opening_item_id, created_via, important, priority, source)
    select v_o.org_id, v_o.owner_id, v_o.account_id, v_o.pk_activity_id,
           coalesce(d.label, v_item.step_key),
           p_due_date, p_due_time,
           case when p_due_time is null then null else v_zone end,
           p_item_id, 'opening', true,
           private.stored_priority(true, p_due_date, v_today, v_gives),
           'MANUAL'
      from (select 1) one
      left join public.opening_step_definitions d
        on d.org_id = v_item.org_id and d.key = v_item.step_key
    returning id into v_task;
  end if;

  return v_task;
end;
$$;

revoke all on function public.opening_item_due(uuid, date, time) from public, anon, authenticated;
grant execute on function public.opening_item_due(uuid, date, time) to authenticated;
