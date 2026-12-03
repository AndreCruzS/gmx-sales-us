-- Display Walls, phase 1: what the whole-branch review found (2026-12-03).
--
-- Seven things, each pinned by a test that failed first (tests 37-40):
--
--   1. territory_cities was readable by a wall-only person. Its read rule asked
--      only "same org?"; the table is empty on a clean seed, so counting rows
--      (test 38) could not see it. In production it holds every California town.
--   2. wall_people() handed every module member the e-mail of every employee.
--      It was only ever a fallback for a missing name; the name is now worked
--      out here and no address leaves the database.
--   3. ...and it dropped whoever was no longer active, so a suspended installer
--      became "Someone" on every history line he had written. Everybody is
--      listed now, marked active or not; the pickers offer the active ones.
--   4. Reopening a step kept its first start, so it was overdue the moment it
--      reopened and its second pass was charged the first one again.
--   5. wall_update let a field through on an archived wall when the archive key
--      rode along, and on a finished wall always. wall_step_assign likewise.
--   6. lpad() truncates: wall 1000 would have been coded DW-100 and collided.
--   7. The import runs as the service role, which could not mint a code.

-- 1 ---------------------------------------------------------------------------

drop policy territory_cities_read on territory_cities;
create policy territory_cities_read on territory_cities
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
  );

-- 6, 7 ------------------------------------------------------------------------

create or replace function private.wall_code(p_n bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'DW-' || lpad(p_n::text, greatest(3, length(p_n::text)), '0');
$$;

create or replace function private.next_wall_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select private.wall_code(nextval('public.wall_code_seq'));
$$;

revoke all on function private.wall_code(bigint) from public, anon;
grant execute on function private.wall_code(bigint), private.next_wall_code()
  to authenticated, service_role;

-- 2, 3 ------------------------------------------------------------------------

drop function public.wall_people();
create function public.wall_people()
returns table (
  membership_id uuid,
  full_name     text,
  role          text,
  active        boolean,
  is_member     boolean,
  is_admin      boolean,
  team_ids      uuid[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  return query
    select m.id,
           -- the name on file; failing that, the mailbox, capitalised
           coalesce(
             nullif(btrim(u.full_name), ''),
             initcap(nullif(split_part(split_part(u.email, '@', 1), '.', 1), '')),
             'Someone'),
           m.role::text,
           m.status = 'active',
           wm.id is not null, coalesce(wm.is_admin, false),
           coalesce(array(select t.team_id from public.wall_member_teams t
                           where t.wall_member_id = wm.id), '{}'::uuid[])
    from public.memberships m
    join public.users u on u.id = m.user_id
    left join public.wall_members wm on wm.membership_id = m.id
    where m.org_id = private.jwt_org_id();
end;
$$;

revoke all on function public.wall_people() from public, anon;
grant execute on function public.wall_people() to authenticated;

-- 4 ---------------------------------------------------------------------------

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
           skip_reason = null, started_at = now()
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

-- 5 ---------------------------------------------------------------------------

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
  if w.completed_at is not null then
    raise exception 'This wall is finished; reopen a step first' using errcode = '23514';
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

  -- An archived wall takes ONE thing: being restored, alone. A finished wall
  -- takes one too: being archived. Anything else means reopening a step first.
  if w.archived_at is not null and p_patch <> '{"archived": false}'::jsonb then
    raise exception 'This wall is archived; restore it first' using errcode = '23514';
  end if;
  if w.completed_at is not null and exists (
    select 1 from jsonb_object_keys(p_patch) as j(key) where j.key <> 'archived'
  ) then
    raise exception 'This wall is finished; reopen a step first' using errcode = '23514';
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
