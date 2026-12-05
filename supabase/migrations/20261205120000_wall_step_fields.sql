-- Display Walls: three steps get the fields their team works with.
--
-- Alexandre, 2026-12-04: "as outras etapas tá tudo igual". They were: outside
-- step 2 and Production, a step was a status, a clock and its drawers. The
-- design of 2026-12-03 says what each one keeps; this is the first part of it,
-- the three that are a field or two:
--
--   1 General & Intake     REQUEST NOTES — what the dealer asked for, in the
--                          rep's words. One of the general fields: the Sales
--                          team and admins, saved like the others.
--   3 Photos & Renderings  THE DEALER'S RESPONSE to the renderings: not sent,
--                          sent, approved, changes requested. Design and
--                          admins. The wall remembers who said it and when, so
--                          the page can tell a rendering added AFTER an
--                          approval from the ones that were approved.
--   9 Installation         THE DAY it was installed and WHO installed it (a
--                          crew or a company, so a name, not a member). Typed:
--                          it happens outside the system.
--
-- Every change is a line in the history. Nothing here blocks a step from
-- being completed. A finished or archived wall takes none of it.

alter table public.walls
  add column request_notes text,
  add column rendering_status text not null default 'not_sent'
    check (rendering_status in ('not_sent', 'sent', 'approved', 'changes_requested')),
  add column rendering_status_at timestamptz,
  add column rendering_status_by uuid references public.memberships (id);

-- One row a wall, and only once something was said.
create table public.wall_installations (
  wall_id      uuid primary key references public.walls (id) on delete cascade,
  org_id       uuid not null references public.organizations (id),
  installed_on date,
  installed_by text,
  updated_by   uuid references public.memberships (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger set_updated_at before update on public.wall_installations
  for each row execute function private.set_updated_at();
alter table public.wall_installations enable row level security;
create policy wall_installations_select on public.wall_installations
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));

-- ── Step 1: the request notes are one more general field ─────────────────────
-- The function of 20261202150000 with one name added to its list.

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
    elsif k in ('sales_rep_id', 'owner_id', 'display_type', 'target_deadline', 'next_action',
               'request_notes') then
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
    -- k is one of six names checked above; the cast is chosen from it.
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

-- ── Step 3: what the dealer said ─────────────────────────────────────────────

create or replace function public.wall_rendering_status(p_wall_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_status is null
     or p_status not in ('not_sent', 'sent', 'approved', 'changes_requested') then
    raise exception 'Unknown response' using errcode = '23514';
  end if;
  if not private.wall_can_write_key(w.org_id, 'renderings') then
    raise exception 'Only the renderings'' team or a Display Walls admin says what the dealer answered'
      using errcode = '42501';
  end if;
  if w.rendering_status = p_status then
    return;
  end if;
  update public.walls
     set rendering_status = p_status, rendering_status_at = now(),
         rendering_status_by = private.active_membership_id()
   where id = w.id;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'renderings'),
    'rendering_status_set', jsonb_build_object('from', w.rendering_status, 'to', p_status));
end;
$$;

-- ── Installation: the day and the crew ───────────────────────────────────────

create or replace function public.wall_installation_set(p_wall_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  i        public.wall_installations;
  v_on     date;
  v_by     text;
  v_fields jsonb := '{}'::jsonb;
  k        text;
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('installed_on', 'installed_by') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;
  if not private.wall_can_write_key(w.org_id, 'installation') then
    raise exception 'Only the Installation team or a Display Walls admin writes the installation'
      using errcode = '42501';
  end if;

  select * into i from public.wall_installations where wall_id = w.id for update;
  v_on := i.installed_on;
  v_by := i.installed_by;
  if p_patch ? 'installed_on' then
    begin
      v_on := nullif(btrim(p_patch ->> 'installed_on'), '')::date;
    exception when others then
      raise exception 'That is not a day' using errcode = '23514';
    end;
  end if;
  if p_patch ? 'installed_by' then
    v_by := nullif(btrim(p_patch ->> 'installed_by'), '');
  end if;

  if v_on is distinct from i.installed_on then
    v_fields := v_fields || jsonb_build_object(
      'installed_on', jsonb_build_object('from', i.installed_on, 'to', v_on));
  end if;
  if v_by is distinct from i.installed_by then
    v_fields := v_fields || jsonb_build_object(
      'installed_by', jsonb_build_object('from', i.installed_by, 'to', v_by));
  end if;
  if v_fields = '{}'::jsonb then
    return;
  end if;

  insert into public.wall_installations as x (wall_id, org_id, installed_on, installed_by, updated_by)
  values (w.id, w.org_id, v_on, v_by, private.active_membership_id())
  on conflict (wall_id) do update
    set installed_on = excluded.installed_on, installed_by = excluded.installed_by,
        updated_by = excluded.updated_by;

  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'installation'),
    'installation_changed', jsonb_build_object('fields', v_fields));
end;
$$;

revoke all on function
  public.wall_rendering_status(uuid, text), public.wall_installation_set(uuid, jsonb)
  from public, anon;
grant execute on function
  public.wall_rendering_status(uuid, text), public.wall_installation_set(uuid, jsonb)
  to authenticated;

-- ── One wall, now with what these steps keep ─────────────────────────────────
-- The function of 20261203150000 with the new fields added.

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
      from public.wall_installations i where i.wall_id = w.id))
  into v
  from public.walls w
  join public.accounts a on a.id = w.account_id
  left join public.accounts p on p.id = a.parent_account_id
  left join public.territories t on t.id = a.territory_id
  where w.id = p_wall_id and w.org_id = private.jwt_org_id();
  return v;
end;
$$;
