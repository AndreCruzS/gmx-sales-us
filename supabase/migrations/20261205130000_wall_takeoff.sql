-- Display Walls: step 5 keeps the take-off's status and its approval lines.
--
-- The second part of "each step its own fields" (design of 2026-12-03;
-- Alexandre, 2026-12-04: "as outras etapas tá tudo igual"). The prototype had
-- both: a take-off is being REVISED or is APPROVED, and under it a short list
-- somebody signs —
--
--   Approved by · Architecture        Approved by · Leadership
--   Approved by · Operations          Sent to Produce by · Marketing
--
-- Those four are the organisation's DEFAULTS (a table, so they can be changed
-- without a migration). A wall gets its own copy when its Take-Off step first
-- starts, once; from then on the lines are the wall's: the step's team (or an
-- admin) adds, edits and removes them, and names who signs each.
--
-- Rules:
--   the status    the Take-Off team, or an admin of the module
--   a tick        the member named on the line, or an admin; who and when are
--                 stamped by the system, never typed
--   taking back   who ticked it, or an admin
--   Revising      setting an approved take-off back clears every tick in the
--                 same transaction, and the history names whose approvals
--                 went: an approval of a take-off that is being redone is stale
--   files         adding or removing a take-off file touches no tick
--
-- `checked_name` is for the ticks the prototype already had: the person's
-- name as it was typed there, on a tick nobody made here (checked_by empty).
-- Nothing here blocks the step from being completed.

alter table public.walls
  add column takeoff_status text not null default 'revising'
    check (takeoff_status in ('revising', 'approved')),
  add column takeoff_status_at timestamptz,
  add column takeoff_status_by uuid references public.memberships (id),
  -- Set when the wall received its lines: they are given once.
  add column takeoff_lines_made_at timestamptz;

create table public.wall_takeoff_line_defaults (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations (id),
  position   int  not null,
  action     text not null default '',
  label      text not null check (length(btrim(label)) > 0),
  member_id  uuid references public.memberships (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, position)
);

create table public.wall_takeoff_lines (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id),
  wall_id      uuid not null references public.walls (id) on delete cascade,
  position     int  not null,
  action       text not null default '',
  label        text not null check (length(btrim(label)) > 0),
  member_id    uuid references public.memberships (id),
  checked_at   timestamptz,
  checked_by   uuid references public.memberships (id),
  checked_name text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Nobody is on a line that is not ticked.
  check (checked_at is not null or (checked_by is null and checked_name is null))
);

create index wall_takeoff_lines_wall_idx on public.wall_takeoff_lines (wall_id, position);

do $$
declare
  t text;
begin
  foreach t in array array['wall_takeoff_line_defaults', 'wall_takeoff_lines']
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function private.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated
         using (org_id = (select private.jwt_org_id())
                and (select private.is_wall_member()))',
      t || '_select', t);
  end loop;
end;
$$;

-- ── The defaults: every organisation there is, and every one to come ─────────

create or replace function private.wall_takeoff_setup_org(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Only for an organisation that has none: one that has them may have
  -- changed them.
  if exists (select 1 from public.wall_takeoff_line_defaults d where d.org_id = p_org) then
    return;
  end if;
  insert into public.wall_takeoff_line_defaults (org_id, position, action, label)
  values
    (p_org, 1, 'Approved by',        'Architecture'),
    (p_org, 2, 'Approved by',        'Operations'),
    (p_org, 3, 'Approved by',        'Leadership'),
    (p_org, 4, 'Sent to Produce by', 'Marketing');
end;
$$;

create or replace function private.wall_setup_new_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.wall_setup_org(new.id);
  perform private.wall_takeoff_setup_org(new.id);
  return new;
end;
$$;

select private.wall_takeoff_setup_org(o.id) from public.organizations o;

-- ── A wall gets its lines when the Take-Off step first starts ────────────────

create or replace function private.wall_takeoff_make_lines(p_wall uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  update public.walls set takeoff_lines_made_at = now()
   where id = p_wall and takeoff_lines_made_at is null
  returning org_id into v_org;
  if not found then
    return;  -- it has had them already, whatever became of them since
  end if;
  insert into public.wall_takeoff_lines (org_id, wall_id, position, action, label, member_id)
  select v_org, p_wall, d.position, d.action, d.label, d.member_id
  from public.wall_takeoff_line_defaults d
  where d.org_id = v_org
  order by d.position;
end;
$$;

create or replace function private.wall_takeoff_on_start()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.step_no = private.wall_step_no(new.org_id, 'takeoff') then
    perform private.wall_takeoff_make_lines(new.wall_id);
  end if;
  return new;
end;
$$;

create trigger wall_takeoff_on_start
  after insert or update of status on public.wall_steps
  for each row when (new.status = 'in_progress')
  execute function private.wall_takeoff_on_start();

-- The walls whose Take-Off step started before today.
select private.wall_takeoff_make_lines(s.wall_id)
from public.wall_steps s
where s.status in ('in_progress', 'completed')
  and s.step_no = private.wall_step_no(s.org_id, 'takeoff');

-- ── The status ───────────────────────────────────────────────────────────────

create or replace function public.wall_takeoff_status(p_wall_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w         public.walls;
  v_cleared jsonb := '[]'::jsonb;
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_status is null or p_status not in ('revising', 'approved') then
    raise exception 'Unknown status' using errcode = '23514';
  end if;
  if not private.wall_can_write_key(w.org_id, 'takeoff') then
    raise exception 'Only the Take-Off team or a Display Walls admin says where the take-off stands'
      using errcode = '42501';
  end if;
  if w.takeoff_status = p_status then
    return;
  end if;

  if p_status = 'revising' then
    select coalesce(jsonb_agg(jsonb_build_object('label', l.label, 'by', l.checked_by)
                              order by l.position, l.created_at), '[]'::jsonb)
      into v_cleared
      from public.wall_takeoff_lines l
     where l.wall_id = w.id and l.checked_at is not null;
    update public.wall_takeoff_lines
       set checked_at = null, checked_by = null, checked_name = null
     where wall_id = w.id and checked_at is not null;
  end if;

  update public.walls
     set takeoff_status = p_status, takeoff_status_at = now(),
         takeoff_status_by = private.active_membership_id()
   where id = w.id;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'takeoff'), 'takeoff_status_set',
    jsonb_build_object('from', w.takeoff_status, 'to', p_status, 'cleared', v_cleared));
end;
$$;

-- ── A tick ───────────────────────────────────────────────────────────────────

create or replace function public.wall_takeoff_tick(p_line_id uuid, p_checked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w    public.walls;
  l    public.wall_takeoff_lines;
  v_me uuid := private.active_membership_id();
begin
  select * into l from public.wall_takeoff_lines
   where id = p_line_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Line not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_write(l.wall_id);
  -- Read again under the wall's lock: somebody may have ticked or removed it.
  select * into l from public.wall_takeoff_lines where id = p_line_id for update;
  if not found then
    raise exception 'Line not found' using errcode = '42501';
  end if;

  if coalesce(p_checked, false) then
    if l.checked_at is not null then
      return;
    end if;
    if not (private.is_wall_admin() or l.member_id is not distinct from v_me and v_me is not null) then
      raise exception 'Only the person named on the line, or a Display Walls admin, ticks it'
        using errcode = '42501';
    end if;
    update public.wall_takeoff_lines
       set checked_at = now(), checked_by = v_me, checked_name = null
     where id = l.id;
    perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'takeoff'), 'takeoff_ticked',
      jsonb_build_object('line_id', l.id, 'action', l.action, 'label', l.label));
  else
    if l.checked_at is null then
      return;
    end if;
    if not (private.is_wall_admin() or l.checked_by is not distinct from v_me and v_me is not null) then
      raise exception 'Only who ticked the line, or a Display Walls admin, takes it back'
        using errcode = '42501';
    end if;
    update public.wall_takeoff_lines
       set checked_at = null, checked_by = null, checked_name = null
     where id = l.id;
    perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'takeoff'), 'takeoff_unticked',
      jsonb_build_object('line_id', l.id, 'action', l.action, 'label', l.label, 'by', l.checked_by));
  end if;
end;
$$;

-- ── The list: add, edit, remove ──────────────────────────────────────────────

create or replace function public.wall_takeoff_line_save(
  p_wall_id uuid, p_line_id uuid, p_patch jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  l        public.wall_takeoff_lines;
  n        public.wall_takeoff_lines;
  v_fields jsonb := '{}'::jsonb;
  v_step   int;
  k        text;
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('action', 'label', 'member_id') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;
  if not private.wall_can_write_key(w.org_id, 'takeoff') then
    raise exception 'Only the Take-Off team or a Display Walls admin edits the approval lines'
      using errcode = '42501';
  end if;
  v_step := private.wall_step_no(w.org_id, 'takeoff');

  if p_line_id is not null then
    select * into l from public.wall_takeoff_lines
     where id = p_line_id and wall_id = w.id
       for update;
    if not found then
      raise exception 'That line is not on this wall' using errcode = '23514';
    end if;
  end if;
  n := l;
  if p_patch ? 'action' then
    n.action := btrim(coalesce(p_patch ->> 'action', ''));
  end if;
  if p_patch ? 'label' then
    n.label := btrim(coalesce(p_patch ->> 'label', ''));
  end if;
  if p_patch ? 'member_id' then
    n.member_id := nullif(btrim(p_patch ->> 'member_id'), '')::uuid;
  end if;
  n.action := coalesce(n.action, '');
  if length(coalesce(n.label, '')) = 0 then
    raise exception 'A line needs to say who signs it' using errcode = '23514';
  end if;
  if n.member_id is not null and n.member_id is distinct from l.member_id and not exists (
    select 1
    from public.wall_members wm
    join public.memberships m on m.id = wm.membership_id
    where wm.membership_id = n.member_id and wm.org_id = w.org_id and m.status = 'active'
  ) then
    raise exception 'The signer must be in Display Walls' using errcode = '23514';
  end if;

  if p_line_id is null then
    insert into public.wall_takeoff_lines (org_id, wall_id, position, action, label, member_id)
    values (w.org_id, w.id,
            (select coalesce(max(x.position), 0) + 1 from public.wall_takeoff_lines x where x.wall_id = w.id),
            n.action, n.label, n.member_id)
    returning id into n.id;
    perform private.wall_log(w.id, v_step, 'takeoff_line_added',
      jsonb_build_object('line_id', n.id, 'action', n.action, 'label', n.label));
    return n.id;
  end if;

  foreach k in array array['action', 'label', 'member_id'] loop
    if (to_jsonb(l) -> k) is distinct from (to_jsonb(n) -> k) then
      v_fields := v_fields || jsonb_build_object(
        k, jsonb_build_object('from', to_jsonb(l) -> k, 'to', to_jsonb(n) -> k));
    end if;
  end loop;
  if v_fields = '{}'::jsonb then
    return l.id;
  end if;
  update public.wall_takeoff_lines
     set action = n.action, label = n.label, member_id = n.member_id
   where id = l.id;
  -- Named as it was before the change, so the line in the history can be found.
  perform private.wall_log(w.id, v_step, 'takeoff_line_changed',
    jsonb_build_object('line_id', l.id, 'action', l.action, 'label', l.label, 'fields', v_fields));
  return l.id;
end;
$$;

create or replace function public.wall_takeoff_line_remove(p_line_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
  l public.wall_takeoff_lines;
begin
  select * into l from public.wall_takeoff_lines
   where id = p_line_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Line not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_write(l.wall_id);
  if not private.wall_can_write_key(w.org_id, 'takeoff') then
    raise exception 'Only the Take-Off team or a Display Walls admin edits the approval lines'
      using errcode = '42501';
  end if;
  delete from public.wall_takeoff_lines where id = l.id;
  if not found then
    raise exception 'Line not found' using errcode = '42501';
  end if;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'takeoff'), 'takeoff_line_removed',
    jsonb_build_object('action', l.action, 'label', l.label));
end;
$$;

revoke all on function
  private.wall_takeoff_setup_org(uuid), private.wall_takeoff_make_lines(uuid),
  private.wall_takeoff_on_start(), private.wall_setup_new_org()
  from public, anon, authenticated;

revoke all on function
  public.wall_takeoff_status(uuid, text), public.wall_takeoff_tick(uuid, boolean),
  public.wall_takeoff_line_save(uuid, uuid, jsonb), public.wall_takeoff_line_remove(uuid)
  from public, anon;
grant execute on function
  public.wall_takeoff_status(uuid, text), public.wall_takeoff_tick(uuid, boolean),
  public.wall_takeoff_line_save(uuid, uuid, jsonb), public.wall_takeoff_line_remove(uuid)
  to authenticated;

-- ── One wall, now with its take-off ──────────────────────────────────────────
-- The function of 20261205120000 with the take-off added.

create or replace function public.wall_detail(p_wall_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'wall', jsonb_build_object(
      'id', w.id, 'code', w.code, 'legacy_label', w.legacy_label,
      'priority', w.priority, 'archived_at', w.archived_at,
      'completed_at', w.completed_at, 'completed_by', w.completed_by,
      'target_deadline', w.target_deadline, 'next_action', w.next_action,
      'display_type', w.display_type, 'created_at', w.created_at, 'created_by', w.created_by,
      'request_notes', w.request_notes, 'rendering_status', w.rendering_status,
      'rendering_status_at', w.rendering_status_at, 'rendering_status_by', w.rendering_status_by,
      'sales_rep_id', w.sales_rep_id, 'owner_id', w.owner_id,
      'account_id', a.id, 'account_name', a.name, 'account_address', a.address,
      'account_city', a.city, 'account_state', a.state,
      'parent_name', p.name, 'region', t.name),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object(
               'step_no', s.step_no, 'status', s.status, 'assignee_id', s.assignee_id,
               'started_at', s.started_at, 'finished_at', s.finished_at,
               'finished_by', s.finished_by, 'skip_reason', s.skip_reason,
               'due_date', s.due_date)
             order by s.step_no)
      from public.wall_steps s where s.wall_id = w.id), '[]'::jsonb),
    'surfaces', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'position', s.position, 'name', s.name, 'kind', s.kind,
               'width_in', s.width_in, 'height_in', s.height_in, 'depth_in', s.depth_in,
               'notes', s.notes, 'created_by', s.created_by, 'created_at', s.created_at)
             order by s.position, s.created_at)
      from public.wall_surfaces s where s.wall_id = w.id), '[]'::jsonb),
    -- Every version; the client groups them by doc_id and shows the newest.
    'files', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'doc_id', f.doc_id, 'version_no', f.version_no, 'kind', f.kind,
               'surface_id', f.surface_id, 'file_name', f.file_name, 'mime_type', f.mime_type,
               'size_bytes', f.size_bytes, 'storage_path', f.storage_path,
               'view_path', f.view_path, 'thumb_path', f.thumb_path,
               'width_px', f.width_px, 'height_px', f.height_px,
               'created_by', f.created_by, 'created_at', f.created_at)
             order by f.created_at, f.id)
      from public.wall_files f where f.wall_id = w.id), '[]'::jsonb),
    -- Only the services something has been said about.
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
               'service', x.service, 'status', x.status, 'provider', x.provider,
               'provider_name', x.provider_name, 'updated_by', x.updated_by,
               'updated_at', x.updated_at)
             order by x.service)
      from public.wall_services x where x.wall_id = w.id), '[]'::jsonb),
    -- Null until somebody says a day or a crew.
    'installation', (
      select jsonb_build_object('installed_on', i.installed_on, 'installed_by', i.installed_by,
                                'updated_by', i.updated_by, 'updated_at', i.updated_at)
      from public.wall_installations i where i.wall_id = w.id),
    'takeoff', jsonb_build_object(
      'status', w.takeoff_status, 'status_at', w.takeoff_status_at,
      'status_by', w.takeoff_status_by,
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', l.id, 'position', l.position, 'action', l.action, 'label', l.label,
                 'member_id', l.member_id, 'checked_at', l.checked_at,
                 'checked_by', l.checked_by, 'checked_name', l.checked_name)
               order by l.position, l.created_at)
        from public.wall_takeoff_lines l where l.wall_id = w.id), '[]'::jsonb)))
  into v
  from public.walls w
  join public.accounts a on a.id = w.account_id
  left join public.accounts p on p.id = a.parent_account_id
  left join public.territories t on t.id = a.territory_id
  where w.id = p_wall_id and w.org_id = private.jwt_org_id();
  return v;
end;
$$;
