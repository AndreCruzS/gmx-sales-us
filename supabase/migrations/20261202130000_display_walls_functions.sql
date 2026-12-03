-- Display Walls, phase 1: the workflow.
--
-- Every change to a wall is one of these functions. Each checks who is asking,
-- makes the change and writes the history line IN THE SAME TRANSACTION — the
-- import-orders system writes its timeline from application code and never
-- checks the insert, and it has status changes with no event to show for them.
-- Here the log cannot be skipped because there is no other way in: the tables
-- have no client write policy (20261202110000).
--
-- Refusals: 42501 = you may not do this; 23514 = nobody may, as things stand.
--
-- THE RULES (spec, 2026-12-02):
--   complete   the step's team, or an admin      from in_progress
--   skip       an admin, with a reason           from pending or in_progress
--   reopen     an admin                          from completed or skipped
--   start      an admin (out of order)           from pending
--   After any close, if nothing is in progress the lowest pending step starts.
--   Only an admin finishes a wall, and only with every step closed.

-- Two events of one click share now(), so the history is ordered by this.
alter table wall_events add column seq bigint generated always as identity;
create index wall_events_wall_seq_idx on wall_events (wall_id, seq);

-- ── Inside ───────────────────────────────────────────────────────────────────

create or replace function private.wall_log(
  p_wall uuid, p_step int, p_kind text, p_params jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.wall_events (org_id, wall_id, step_no, kind, params, actor_id)
  select w.org_id, w.id, p_step, p_kind, coalesce(p_params, '{}'::jsonb),
         private.active_membership_id()
  from public.walls w
  where w.id = p_wall;
$$;

create or replace function private.wall_step_team(p_org uuid, p_step int)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.team_id from public.wall_step_definitions d
  where d.org_id = p_org and d.step_no = p_step;
$$;

-- The wall, locked, for a module member of its org. Everything that writes
-- starts here, so two clicks on the same wall queue up instead of racing.
create or replace function private.wall_for_write(p_wall uuid)
returns public.walls
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  select * into w from public.walls
   where id = p_wall and org_id = private.jwt_org_id()
     for update;
  if not found then
    raise exception 'Wall not found' using errcode = '42501';
  end if;
  return w;
end;
$$;

-- With nothing in progress, the lowest pending step starts.
create or replace function private.wall_advance(p_wall uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_no int;
begin
  if exists (select 1 from public.wall_steps
              where wall_id = p_wall and status = 'in_progress') then
    return;
  end if;
  select min(step_no) into v_no from public.wall_steps
   where wall_id = p_wall and status = 'pending';
  if v_no is null then
    return;
  end if;
  update public.wall_steps
     set status = 'in_progress', started_at = now()
   where wall_id = p_wall and step_no = v_no;
  perform private.wall_log(p_wall, v_no, 'step_started', '{"auto": true}'::jsonb);
end;
$$;

create or replace function private.is_org_member(p_membership uuid, p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.id = p_membership and m.org_id = p_org and m.status = 'active'
  );
$$;

-- ── Starting a wall ──────────────────────────────────────────────────────────

create or replace function public.wall_create(
  p_account_id      uuid,
  p_sales_rep_id    uuid default null,
  p_priority        boolean default false,
  p_target_deadline date default null,
  p_display_type    text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.jwt_org_id();
  v_admin boolean := private.is_wall_admin();
  v_owner uuid;
  v_id    uuid;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  -- Step 1 is the Sales team's, so starting a wall is too.
  if not (v_admin or private.on_wall_team(private.wall_step_team(v_org, 1))) then
    raise exception 'Only the Sales team or a Display Walls admin starts a wall'
      using errcode = '42501';
  end if;
  if coalesce(p_priority, false) and not v_admin then
    raise exception 'Only a Display Walls admin sets priority' using errcode = '42501';
  end if;

  select a.owner_id into v_owner from public.accounts a
   where a.id = p_account_id and a.org_id = v_org;
  -- An admin runs every wall of the org; a rep starts one where he sells.
  if not found or not (v_admin or private.can_see_account(p_account_id)) then
    raise exception 'Account not found' using errcode = '42501';
  end if;
  if p_sales_rep_id is not null and not private.is_org_member(p_sales_rep_id, v_org) then
    raise exception 'The sales rep must be a member of this organisation'
      using errcode = '23514';
  end if;

  insert into public.walls (org_id, account_id, sales_rep_id, priority, target_deadline,
                            display_type, created_by)
  values (v_org, p_account_id, coalesce(p_sales_rep_id, v_owner), coalesce(p_priority, false),
          p_target_deadline, nullif(btrim(p_display_type), ''), private.active_membership_id())
  returning id into v_id;

  insert into public.wall_steps (org_id, wall_id, step_no)
  select v_org, v_id, d.step_no
  from public.wall_step_definitions d
  where d.org_id = v_org;

  perform private.wall_log(v_id, null, 'wall_created');
  perform private.wall_advance(v_id);
  return v_id;
end;
$$;

-- ── Steps ────────────────────────────────────────────────────────────────────

create or replace function public.wall_step_action(
  p_wall_id uuid, p_step_no int, p_action text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  s        public.wall_steps;
  v_admin  boolean;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  w := private.wall_for_write(p_wall_id);
  v_admin := private.is_wall_admin();

  select * into s from public.wall_steps
   where wall_id = w.id and step_no = p_step_no
     for update;
  if not found then
    raise exception 'This wall has no step %', p_step_no using errcode = '23514';
  end if;

  if p_action = 'complete' then
    if not (v_admin or private.on_wall_team(private.wall_step_team(w.org_id, p_step_no))) then
      raise exception 'This step belongs to another team' using errcode = '42501';
    end if;
  elsif p_action in ('skip', 'reopen', 'start') then
    if not v_admin then
      raise exception 'Only a Display Walls admin can % a step', p_action
        using errcode = '42501';
    end if;
  else
    raise exception 'Unknown action: %', p_action using errcode = '23514';
  end if;

  if w.archived_at is not null then
    raise exception 'This wall is archived' using errcode = '23514';
  end if;
  if w.completed_at is not null and p_action <> 'reopen' then
    raise exception 'This wall is finished; reopen a step first' using errcode = '23514';
  end if;

  if p_action = 'complete' then
    if s.status <> 'in_progress' then
      raise exception 'Only a step in progress can be completed' using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'completed', finished_at = now(),
           finished_by = private.active_membership_id()
     where id = s.id;
    perform private.wall_log(w.id, p_step_no, 'step_completed', jsonb_build_object(
      'days', round((extract(epoch from now() - coalesce(s.started_at, now())) / 86400)::numeric, 1)));
    perform private.wall_advance(w.id);

  elsif p_action = 'skip' then
    if s.status not in ('pending', 'in_progress') then
      raise exception 'This step is already closed' using errcode = '23514';
    end if;
    if v_reason is null then
      raise exception 'Say why this step is skipped' using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'skipped', finished_at = now(),
           finished_by = private.active_membership_id(), skip_reason = v_reason
     where id = s.id;
    perform private.wall_log(w.id, p_step_no, 'step_skipped',
                             jsonb_build_object('reason', v_reason));
    perform private.wall_advance(w.id);

  elsif p_action = 'reopen' then
    if s.status not in ('completed', 'skipped') then
      raise exception 'Only a closed step can be reopened' using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'in_progress', finished_at = null, finished_by = null,
           skip_reason = null, started_at = coalesce(started_at, now())
     where id = s.id;
    perform private.wall_log(w.id, p_step_no, 'step_reopened');
    if w.completed_at is not null then
      update public.walls set completed_at = null, completed_by = null where id = w.id;
      perform private.wall_log(w.id, null, 'wall_reopened');
    end if;

  else -- start
    if s.status <> 'pending' then
      raise exception 'Only a step that has not started can be started' using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'in_progress', started_at = now()
     where id = s.id;
    perform private.wall_log(w.id, p_step_no, 'step_started', '{"auto": false}'::jsonb);
  end if;
end;
$$;

create or replace function public.wall_step_assign(
  p_wall_id uuid, p_step_no int, p_assignee_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
  s public.wall_steps;
begin
  w := private.wall_for_write(p_wall_id);
  select * into s from public.wall_steps
   where wall_id = w.id and step_no = p_step_no
     for update;
  if not found then
    raise exception 'This wall has no step %', p_step_no using errcode = '23514';
  end if;
  if not (private.is_wall_admin()
          or private.on_wall_team(private.wall_step_team(w.org_id, p_step_no))) then
    raise exception 'This step belongs to another team' using errcode = '42501';
  end if;
  if w.archived_at is not null then
    raise exception 'This wall is archived' using errcode = '23514';
  end if;
  if p_assignee_id is not null and not exists (
    select 1
    from public.wall_members wm
    join public.memberships m on m.id = wm.membership_id
    where wm.membership_id = p_assignee_id and wm.org_id = w.org_id and m.status = 'active'
  ) then
    raise exception 'The assignee must be in Display Walls' using errcode = '23514';
  end if;
  if s.assignee_id is not distinct from p_assignee_id then
    return;
  end if;
  update public.wall_steps set assignee_id = p_assignee_id where id = s.id;
  perform private.wall_log(w.id, p_step_no, 'step_assigned',
                           jsonb_build_object('assignee_id', p_assignee_id));
end;
$$;

-- ── Finishing ────────────────────────────────────────────────────────────────

create or replace function public.wall_finish(p_wall_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
begin
  w := private.wall_for_write(p_wall_id);
  if not private.is_wall_admin() then
    raise exception 'Only a Display Walls admin finishes a wall' using errcode = '42501';
  end if;
  if w.archived_at is not null then
    raise exception 'This wall is archived' using errcode = '23514';
  end if;
  if w.completed_at is not null then
    raise exception 'This wall is already finished' using errcode = '23514';
  end if;
  if exists (select 1 from public.wall_steps
              where wall_id = w.id and status not in ('completed', 'skipped')) then
    raise exception 'Close or skip every step first' using errcode = '23514';
  end if;
  update public.walls
     set completed_at = now(), completed_by = private.active_membership_id()
   where id = w.id;
  perform private.wall_log(w.id, null, 'wall_completed');
end;
$$;

-- ── General fields, priority, archive ────────────────────────────────────────

-- One field at a time or several: each is checked, and each that really
-- changed leaves its own line. Nothing here is "save the whole wall" — that is
-- how two people overwrote each other in the prototype.
create or replace function public.wall_update(p_wall_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  v_admin  boolean;
  v_sales  boolean;
  k        text;
  v_old    text;
  v_new    text;
  v_flag   boolean;
begin
  w := private.wall_for_write(p_wall_id);
  v_admin := private.is_wall_admin();
  v_sales := private.on_wall_team(private.wall_step_team(w.org_id, 1));

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;

  for k in select jsonb_object_keys(p_patch) loop
    if k in ('priority', 'archived') then
      if not v_admin then
        raise exception 'Only a Display Walls admin changes %', k using errcode = '42501';
      end if;
    elsif k in ('sales_rep_id', 'owner_id', 'display_type', 'target_deadline', 'next_action') then
      if not (v_admin or v_sales) then
        raise exception 'Only the Sales team or a Display Walls admin edits the general fields'
          using errcode = '42501';
      end if;
    else
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;

  if w.archived_at is not null and not (p_patch ? 'archived') then
    raise exception 'This wall is archived' using errcode = '23514';
  end if;

  if p_patch ? 'archived' then
    v_flag := (p_patch ->> 'archived')::boolean;
    if v_flag and w.archived_at is null then
      update public.walls
         set archived_at = now(), archived_by = private.active_membership_id()
       where id = w.id;
      perform private.wall_log(w.id, null, 'wall_archived');
    elsif not v_flag and w.archived_at is not null then
      update public.walls set archived_at = null, archived_by = null where id = w.id;
      perform private.wall_log(w.id, null, 'wall_unarchived');
    end if;
  end if;

  if p_patch ? 'priority' then
    v_flag := (p_patch ->> 'priority')::boolean;
    if v_flag is distinct from w.priority then
      update public.walls set priority = v_flag where id = w.id;
      perform private.wall_log(w.id, null, 'priority_set', jsonb_build_object('value', v_flag));
    end if;
  end if;

  for k in select jsonb_object_keys(p_patch) loop
    continue when k in ('priority', 'archived');
    v_old := to_jsonb(w) ->> k;
    v_new := nullif(btrim(p_patch ->> k), '');
    if k in ('sales_rep_id', 'owner_id') and v_new is not null
       and not private.is_org_member(v_new::uuid, w.org_id) then
      raise exception 'That person is not a member of this organisation'
        using errcode = '23514';
    end if;
    continue when v_old is not distinct from v_new;
    -- k is one of five names checked above; the cast is chosen from it.
    execute format(
      'update public.walls set %I = $1::%s where id = $2', k,
      case when k = 'target_deadline' then 'date'
           when k in ('sales_rep_id', 'owner_id') then 'uuid'
           else 'text' end)
      using v_new, w.id;
    perform private.wall_log(w.id, null, 'field_changed',
      jsonb_build_object('field', k, 'from', v_old, 'to', v_new));
  end loop;
end;
$$;

revoke all on function
  private.wall_log(uuid, int, text, jsonb), private.wall_step_team(uuid, int),
  private.wall_for_write(uuid), private.wall_advance(uuid), private.is_org_member(uuid, uuid)
  from public, anon, authenticated;

revoke all on function
  public.wall_create(uuid, uuid, boolean, date, text),
  public.wall_step_action(uuid, int, text, text),
  public.wall_step_assign(uuid, int, uuid),
  public.wall_finish(uuid),
  public.wall_update(uuid, jsonb)
  from public, anon;
grant execute on function
  public.wall_create(uuid, uuid, boolean, date, text),
  public.wall_step_action(uuid, int, text, text),
  public.wall_step_assign(uuid, int, uuid),
  public.wall_finish(uuid),
  public.wall_update(uuid, jsonb)
  to authenticated;
