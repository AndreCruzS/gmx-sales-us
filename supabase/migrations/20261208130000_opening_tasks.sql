-- Account opening cards, slice 1: an item with a deadline is a task, and they
-- move together.
--
-- When an opening has a rep, each open item with a deadline (due_at) gets a
-- row in next_actions linked by next_actions.opening_item_id: owner the rep,
-- account the dealer, activity the PK, action the item's label, due at the
-- item's due_at. No rep, no task; tasks are made when a rep is given the
-- opening, and move with it to the next rep. A date set on an item from the
-- card (opening_item_due) makes its task, or moves it.
--
-- The invariant: an item and its linked task are done together and reopened
-- together, whichever side is touched and by whatever path. "Done" for a task
-- is progress = 'DONE' (private.sync_next_action_progress, a BEFORE trigger,
-- turns a completed_at stamp into DONE; the AFTER trigger here reads its
-- result). Deleting the task, or eliminating it (priority ELIMINATE, which
-- closes it without DONE), leaves the item as it was and drops the link.
--
-- No recursion: the item side (mark/unmark) changes a task only when it is not
-- already in that state, and the task side calls mark/unmark, which do nothing
-- when the item already is.
--
-- Time zone: a task booked by the server carries no member zone (the app takes
-- the device's), so these use America/New_York, the company's office.
--
-- Locks: every function that ticks or unticks locks the opening row first,
-- then items (mark, unmark, apply_rules, assign, due), so two ticks of the
-- last two open items cannot both miss stamping opened_at.
--
-- Replaces (same signatures, every earlier behaviour kept):
--   private.opening_item_mark, private.opening_item_unmark,
--   private.opening_apply_rules     (20261208120000_opening_ticks.sql)
--   private.opening_create          (20261208120000_opening_ticks.sql)
--   public.opening_assign           (20261208110000_opening_start.sql)

-- ── The task's mark ──────────────────────────────────────────────────────────

-- created_via said which agent wrote a row ('claude', 'muse'); the opening's
-- own tasks say 'opening'. The app shows no "via" line for it.
alter table public.next_actions
  drop constraint next_actions_created_via_check,
  add constraint next_actions_created_via_check
    check (created_via in ('claude', 'muse', 'opening'));

-- ── Making the tasks ─────────────────────────────────────────────────────────

-- For an opening with a rep: a task for every open item with a deadline that
-- has none. Does nothing for an opening with no rep. Safe to re-run.
create or replace function private.opening_tasks_ensure(p_opening_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_zone constant text := 'America/New_York';
  v_o    record;
begin
  select o.org_id, o.account_id, o.pk_activity_id, o.owner_id into v_o
    from public.account_openings o
   where o.id = p_opening_id;
  if not found or v_o.owner_id is null then
    return;
  end if;

  insert into public.next_actions
    (org_id, owner_id, account_id, activity_id, action, due_date, due_time, time_zone,
     opening_item_id, created_via, important, source)
  select v_o.org_id, v_o.owner_id, v_o.account_id, v_o.pk_activity_id,
         coalesce(d.label, i.step_key),
         (i.due_at at time zone v_zone)::date,
         date_trunc('minute', i.due_at at time zone v_zone)::time,
         v_zone, i.id, 'opening', true, 'MANUAL'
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

-- ── Mark and unmark move the task (replace Task 3's) ─────────────────────────

-- Ticks an open item. Returns false, doing nothing, when it is already done.
-- When the last open item of the opening is ticked, the dealer is opened.
-- Its linked task, if any, is set Done.
create or replace function private.opening_item_mark(
  p_item_id uuid,
  p_origin  text,
  p_by      uuid,
  p_kind    text,
  p_ref     uuid,
  p_label   text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org     uuid;
  v_opening uuid;
begin
  select i.opening_id into v_opening
    from public.account_opening_items i
   where i.id = p_item_id;
  if v_opening is null then
    return false;
  end if;
  -- The opening first, then the item: the opened_at stamp below sees every
  -- concurrent tick.
  perform 1 from public.account_openings o where o.id = v_opening for update;

  update public.account_opening_items i
     set done_at        = now(),
         origin         = p_origin,
         done_by        = p_by,
         evidence_kind  = p_kind,
         evidence_ref   = p_ref,
         evidence_label = p_label
   where i.id = p_item_id
     and i.done_at is null
  returning i.org_id into v_org;

  if v_org is null then
    return false;
  end if;

  insert into public.account_opening_events
    (org_id, item_id, action, origin, by, evidence_kind, evidence_ref)
  values
    (v_org, p_item_id, 'MARK', p_origin, p_by, p_kind, p_ref);

  update public.account_openings o
     set opened_at = now()
   where o.id = v_opening
     and o.opened_at is null
     and not exists (
       select 1 from public.account_opening_items i
        where i.opening_id = v_opening and i.done_at is null
     );

  update public.next_actions n
     set progress = 'DONE'
   where n.opening_item_id = p_item_id
     and n.progress <> 'DONE';

  return true;
end;
$$;

-- Unticks a done item. Returns false, doing nothing, when it is already open.
-- p_by is who rejected the evidence; null means the rule took its own tick
-- back (reason 'rule'), which is not a rejection. Its linked task, if any, is
-- reopened.
create or replace function private.opening_item_unmark(p_item_id uuid, p_by uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_opening uuid;
  v_item    public.account_opening_items;
begin
  select i.opening_id into v_opening
    from public.account_opening_items i
   where i.id = p_item_id;
  if v_opening is null then
    return false;
  end if;
  perform 1 from public.account_openings o where o.id = v_opening for update;

  select * into v_item
    from public.account_opening_items i
   where i.id = p_item_id and i.done_at is not null
   for update;

  if not found then
    return false;
  end if;

  insert into public.account_opening_events
    (org_id, item_id, action, origin, by, evidence_kind, evidence_ref, reason)
  values
    (v_item.org_id, p_item_id, 'UNMARK',
     case when p_by is null then 'AUTO' else 'PERSON' end,
     p_by, v_item.evidence_kind, v_item.evidence_ref,
     case when p_by is null then 'rule' end);

  update public.account_opening_items i
     set done_at        = null,
         origin         = null,
         done_by        = null,
         evidence_kind  = null,
         evidence_ref   = null,
         evidence_label = null
   where i.id = p_item_id;

  update public.account_openings o
     set opened_at = null
   where o.id = v_item.opening_id
     and o.opened_at is not null;

  update public.next_actions n
     set progress = 'NOT_STARTED'
   where n.opening_item_id = p_item_id
     and n.progress = 'DONE';

  return true;
end;
$$;

-- ── The contact rules lock the opening first (replaces Task 3's) ─────────────

-- Brings the dealer's two contact items in line with its contacts. Does
-- nothing when the account has no opening.
create or replace function private.opening_apply_rules(p_account_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_opening uuid;
  v_org     uuid;
  r         record;
  v_c       record;
begin
  -- The opening row first, then its items (the order mark and unmark use).
  select o.id, o.org_id into v_opening, v_org
    from public.accounts a
    join public.account_openings o on o.org_id = a.org_id and o.account_id = a.id
   where a.id = p_account_id
     for update of o;
  if v_opening is null then
    return;
  end if;

  for r in
    select i.id, i.done_at, i.origin, i.evidence_kind, i.evidence_ref, i.evidence_label, d.rule
      from public.account_opening_items i
      join public.opening_step_definitions d
        on d.org_id = i.org_id and d.key = i.step_key
     where i.opening_id = v_opening
       and d.rule in ('CONTACT_DECISION_MAKER', 'CONTACT_LEGEND')
     order by i.step_key
       for update of i
  loop
    -- A tick this rule made: keep it while its contact still matches (the
    -- label follows a name or title change); else take it back.
    if r.done_at is not null and r.origin = 'AUTO' and r.evidence_kind = 'CONTACT' then
      select c.name, c.job_title into v_c
        from public.contacts c
       where c.id = r.evidence_ref
         and c.org_id = v_org
         and c.account_id = p_account_id
         and case r.rule
               when 'CONTACT_DECISION_MAKER' then c.influence_level = 'DECISION_MAKER'
               else c.is_champion
             end;
      if found then
        update public.account_opening_items i
           set evidence_label = 'contact ' || v_c.name || coalesce(', ' || nullif(btrim(v_c.job_title), ''), '')
         where i.id = r.id
           and i.evidence_label is distinct from
               'contact ' || v_c.name || coalesce(', ' || nullif(btrim(v_c.job_title), ''), '');
        continue;
      end if;
      perform private.opening_item_unmark(r.id, null);
    elsif r.done_at is not null then
      -- A person's tick (or any other evidence): never the rule's to touch.
      continue;
    end if;

    -- The item is open: the first matching contact not rejected for it.
    select c.id, c.name, c.job_title into v_c
      from public.contacts c
     where c.org_id = v_org
       and c.account_id = p_account_id
       and case r.rule
             when 'CONTACT_DECISION_MAKER' then c.influence_level = 'DECISION_MAKER'
             else c.is_champion
           end
       and not private.opening_evidence_rejected(r.id, c.id)
     order by c.created_at, c.id
     limit 1;
    if found then
      perform private.opening_item_mark(
        r.id, 'AUTO', null, 'CONTACT', v_c.id,
        'contact ' || v_c.name || coalesce(', ' || nullif(btrim(v_c.job_title), ''), '')
      );
    end if;
  end loop;
end;
$$;

-- ── The task moves the item ──────────────────────────────────────────────────

-- Fires only for a linked task whose progress or priority changed (the WHEN
-- clause on the trigger): every other write to next_actions pays one check.
--   progress became DONE  → the item is ticked, the task its evidence
--   progress left DONE    → the item is unticked
--   eliminated, not done  → the link is dropped; the item is left as it is
create or replace function private.opening_task_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_by uuid := coalesce(private.active_membership_id(), new.owner_id);
begin
  if new.progress = 'DONE' and old.progress is distinct from 'DONE' then
    perform private.opening_item_mark(new.opening_item_id, 'PERSON', v_by, 'TASK', new.id, 'task done');
  elsif old.progress = 'DONE' and new.progress is distinct from 'DONE' then
    perform private.opening_item_unmark(new.opening_item_id, v_by);
  end if;

  if new.priority = 'ELIMINATE' and old.priority is distinct from 'ELIMINATE'
     and new.progress <> 'DONE' then
    update public.next_actions n
       set opening_item_id = null
     where n.id = new.id;
  end if;
  return null;
end;
$$;

create trigger opening_task_sync
  after update on public.next_actions
  for each row
  when (new.opening_item_id is not null
        and (new.progress is distinct from old.progress
             or new.priority is distinct from old.priority))
  execute function private.opening_task_sync();

-- ── Making an opening makes its tasks (replaces Task 3's) ────────────────────

create or replace function private.opening_create(
  p_org        uuid,
  p_account_id uuid,
  p_activity_id uuid,
  p_started_at timestamptz,
  p_owner_id   uuid,
  p_created_by uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not exists (
    select 1 from public.opening_step_definitions d
    where d.org_id = p_org and d.active
  ) then
    return null;
  end if;

  if p_owner_id is not null and not private.opening_is_rep(p_owner_id) then
    raise exception 'Only a rep owns an opening' using errcode = '23514';
  end if;

  insert into public.account_openings
    (org_id, account_id, pk_activity_id, started_at, owner_id, created_by)
  values
    (p_org, p_account_id, p_activity_id, p_started_at, p_owner_id, p_created_by)
  on conflict (org_id, account_id) do nothing
  returning id into v_id;

  if v_id is null then
    select o.id into v_id
    from public.account_openings o
    where o.org_id = p_org and o.account_id = p_account_id;
    return v_id;
  end if;

  insert into public.account_opening_items (org_id, opening_id, step_key, due_at)
  select p_org, v_id, d.key, p_started_at + make_interval(hours => d.due_hours)
  from public.opening_step_definitions d
  where d.org_id = p_org and d.active;

  perform private.opening_apply_rules(p_account_id);
  perform private.opening_tasks_ensure(v_id);

  return v_id;
end;
$$;

-- ── Assigning moves the tasks (replaces Task 2's) ────────────────────────────

-- An admin or a manager hands an opening to a rep of the organisation. Its
-- open linked tasks go to the new rep; items that still need one get it.
create or replace function public.opening_assign(p_opening_id uuid, p_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.jwt_org_id();
begin
  if not private.opening_can_manage() then
    raise exception 'Only an admin or a manager assigns an opening' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.account_openings o where o.id = p_opening_id and o.org_id = v_org
  ) then
    raise exception 'Opening not found' using errcode = '42501';
  end if;
  if p_owner_id is null or not (
    private.opening_is_rep(p_owner_id)
    and exists (select 1 from public.memberships m where m.id = p_owner_id and m.org_id = v_org)
  ) then
    raise exception 'Only a rep of the organisation owns an opening' using errcode = '23514';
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

-- ── A date from the card ─────────────────────────────────────────────────────

-- The opening's owner, or an admin or manager who sees it, sets a date (and
-- optionally a time) on an open item of an opening that has a rep. The item's
-- due_at follows; its task is made, or moved. Returns the task's id. A date
-- with no time is an all-day task; the item is then due at 23:59 that day.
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
  v_me      uuid := private.active_membership_id();
  v_org     uuid := private.jwt_org_id();
  v_opening uuid;
  v_o       record;
  v_item    public.account_opening_items;
  v_task    uuid;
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

  update public.next_actions n
     set due_date  = p_due_date,
         due_time  = p_due_time,
         time_zone = case when p_due_time is null then null else v_zone end
   where n.opening_item_id = p_item_id
  returning n.id into v_task;

  if v_task is null then
    insert into public.next_actions
      (org_id, owner_id, account_id, activity_id, action, due_date, due_time, time_zone,
       opening_item_id, created_via, important, source)
    select v_o.org_id, v_o.owner_id, v_o.account_id, v_o.pk_activity_id,
           coalesce(d.label, v_item.step_key),
           p_due_date, p_due_time,
           case when p_due_time is null then null else v_zone end,
           p_item_id, 'opening', true, 'MANUAL'
      from (select 1) one
      left join public.opening_step_definitions d
        on d.org_id = v_item.org_id and d.key = v_item.step_key
    returning id into v_task;
  end if;

  return v_task;
end;
$$;

-- ── Grants ───────────────────────────────────────────────────────────────────

revoke all on function
  private.opening_tasks_ensure(uuid),
  private.opening_item_mark(uuid, text, uuid, text, uuid, text),
  private.opening_item_unmark(uuid, uuid),
  private.opening_apply_rules(uuid),
  private.opening_task_sync(),
  private.opening_create(uuid, uuid, uuid, timestamptz, uuid, uuid),
  public.opening_assign(uuid, uuid),
  public.opening_item_due(uuid, date, time)
from public, anon, authenticated;

grant execute on function
  public.opening_assign(uuid, uuid),
  public.opening_item_due(uuid, date, time)
to authenticated;

-- ── The openings that already exist ──────────────────────────────────────────

select private.opening_tasks_ensure(o.id) from public.account_openings o;
