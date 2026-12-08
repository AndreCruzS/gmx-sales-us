-- Account opening cards, slice 1: the final review's database fixes.
--
-- 1. An opening's task carries its priority from the moment it is made. Tasks
--    were inserted with important = true and no priority, which /tasks and
--    /visits/pk read as "no deadline" until the 09:00 UTC recompute. Both
--    inserts (opening_tasks_ensure, opening_item_due) now store
--    private.stored_priority(important, due, today, owner_gives_work) with
--    "today" as the nightly job reads it (America/Los_Angeles) and the owner
--    test it uses (admin or support gives work). A date moved by
--    opening_item_due moves the stored priority with it. The tasks already
--    made are put right at the end by private.recompute_priorities().
-- 5. A manager assigns only an opening whose owner he sees (or one with no
--    owner), and only to a rep he sees: private.visible_membership_ids(), as
--    opening_item_set and opening_item_due already do. Admins see everyone.
-- 6. A task left ELIMINATE and not DONE after a write lets go of its item,
--    whichever column the write moved (done + eliminated, then moved off Done,
--    used to keep the link to an open item).
-- 7. next_actions.opening_item_id can be written by a client. The task trigger
--    now acts only when the task's org and account are those of the item's
--    opening; otherwise it clears the link and does nothing else.
--
-- Locks (corrects the header of 20261208130000, which claimed one order):
-- the card's paths (mark, unmark, apply_rules, assign, due) lock the opening
-- row first, then items, then the linked task. A task written from /tasks
-- locks the task row first and then, through opening_task_sync, the opening.
-- The two orders can meet: Postgres then detects the deadlock and aborts one
-- of the two transactions, which the caller sees as an error and can retry.
-- Nothing is left half-done. The opening-first order still guarantees what it
-- was for: two ticks of the last two open items cannot both miss opened_at.
--
-- Replaces (same signatures, every other behaviour kept):
--   private.opening_tasks_ensure, private.opening_task_sync,
--   public.opening_assign, public.opening_item_due
--                                   (all 20261208130000_opening_tasks.sql)

-- ── Making the tasks, with their priority ────────────────────────────────────

-- For an opening with a rep: a task for every open item with a deadline that
-- has none. Does nothing for an opening with no rep. Safe to re-run.
create or replace function private.opening_tasks_ensure(p_opening_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_zone  constant text := 'America/New_York';
  v_today constant date := (now() at time zone 'America/Los_Angeles')::date;
  v_o     record;
  v_gives boolean;
begin
  select o.org_id, o.account_id, o.pk_activity_id, o.owner_id into v_o
    from public.account_openings o
   where o.id = p_opening_id;
  if not found or v_o.owner_id is null then
    return;
  end if;

  v_gives := coalesce((select m.role in ('admin', 'support')
                         from public.memberships m where m.id = v_o.owner_id), false);

  insert into public.next_actions
    (org_id, owner_id, account_id, activity_id, action, due_date, due_time, time_zone,
     opening_item_id, created_via, important, priority, source)
  select v_o.org_id, v_o.owner_id, v_o.account_id, v_o.pk_activity_id,
         coalesce(d.label, i.step_key),
         (i.due_at at time zone v_zone)::date,
         date_trunc('minute', i.due_at at time zone v_zone)::time,
         v_zone, i.id, 'opening', true,
         private.stored_priority(true, (i.due_at at time zone v_zone)::date, v_today, v_gives),
         'MANUAL'
    from public.account_opening_items i
    left join public.opening_step_definitions d
      on d.org_id = i.org_id and d.key = i.step_key
   where i.opening_id = p_opening_id
     and i.done_at is null
     and i.due_at is not null
     and not exists (select 1 from public.next_actions n where n.opening_item_id = i.id)
   order by d.position, i.step_key
  on conflict (opening_item_id) where opening_item_id is not null do nothing;
end;
$$;

-- ── The task moves the item, only its own ────────────────────────────────────

-- Fires only for a linked task whose progress or priority changed (the WHEN
-- clause on the trigger): every other write to next_actions pays one check.
--   the task is not of the item's org and dealer → the link is cleared, nothing else
--   progress became DONE  → the item is ticked, the task its evidence
--   progress left DONE    → the item is unticked
--   eliminated and not done after the write → the link is dropped; the item
--                           is left as it is
create or replace function private.opening_task_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_by uuid := coalesce(private.active_membership_id(), new.owner_id);
  v_ok boolean;
begin
  select o.org_id = new.org_id and o.account_id = new.account_id into v_ok
    from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where i.id = new.opening_item_id;
  if not coalesce(v_ok, false) then
    update public.next_actions n
       set opening_item_id = null
     where n.id = new.id;
    return null;
  end if;

  if new.progress = 'DONE' and old.progress is distinct from 'DONE' then
    perform private.opening_item_mark(new.opening_item_id, 'PERSON', v_by, 'TASK', new.id, 'task done');
  elsif old.progress = 'DONE' and new.progress is distinct from 'DONE' then
    perform private.opening_item_unmark(new.opening_item_id, v_by);
  end if;

  if new.priority = 'ELIMINATE' and new.progress <> 'DONE' then
    update public.next_actions n
       set opening_item_id = null
     where n.id = new.id;
  end if;
  return null;
end;
$$;

-- ── Assigning: a manager moves only what he sees ─────────────────────────────

-- An admin or a manager hands an opening to a rep of the organisation. A
-- manager only moves an opening with no rep or of a rep he sees, and only to
-- a rep he sees. Its open linked tasks go to the new rep; items that still
-- need one get it.
create or replace function public.opening_assign(p_opening_id uuid, p_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.jwt_org_id();
  v_owner uuid;
begin
  if not private.opening_can_manage() then
    raise exception 'Only an admin or a manager assigns an opening' using errcode = '42501';
  end if;
  select o.owner_id into v_owner
    from public.account_openings o
   where o.id = p_opening_id and o.org_id = v_org;
  if not found then
    raise exception 'Opening not found' using errcode = '42501';
  end if;
  if p_owner_id is null or not (
    private.opening_is_rep(p_owner_id)
    and exists (select 1 from public.memberships m where m.id = p_owner_id and m.org_id = v_org)
  ) then
    raise exception 'Only a rep of the organisation owns an opening' using errcode = '23514';
  end if;
  -- An admin sees every member, so this binds only a manager.
  if not (v_owner is null or v_owner in (select private.visible_membership_ids()))
     or p_owner_id not in (select private.visible_membership_ids()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  perform 1 from public.account_openings o where o.id = p_opening_id for update;

  update public.next_actions n
     set owner_id = p_owner_id
   where n.opening_item_id in (
           select i.id from public.account_opening_items i where i.opening_id = p_opening_id
         )
     and n.progress <> 'DONE'
     and n.completed_at is null
     and n.owner_id is distinct from p_owner_id;

  update public.account_openings
     set owner_id = p_owner_id
   where id = p_opening_id;

  perform private.opening_tasks_ensure(p_opening_id);
end;
$$;

-- ── A date from the card, with its priority ──────────────────────────────────

-- The opening's owner, or an admin or manager who sees it, sets a date (and
-- optionally a time) on an open item of an opening that has a rep. The item's
-- due_at follows; its task is made, or moved, and its stored priority follows
-- the new date. Returns the task's id. A date with no time is an all-day
-- task; the item is then due at 23:59 that day.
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

  if not (
    coalesce(v_o.owner_id = v_me, false)
    or (
      private.opening_can_manage()
      and (v_o.owner_id is null or v_o.owner_id in (select private.visible_membership_ids()))
    )
  ) then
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

-- ── Grants (as before) ───────────────────────────────────────────────────────

revoke all on function
  private.opening_tasks_ensure(uuid),
  private.opening_task_sync(),
  public.opening_assign(uuid, uuid),
  public.opening_item_due(uuid, date, time)
from public, anon, authenticated;

grant execute on function
  public.opening_assign(uuid, uuid),
  public.opening_item_due(uuid, date, time)
to authenticated;

-- ── The tasks already made get their priority now, not at 09:00 UTC ─────────

select private.recompute_priorities();
