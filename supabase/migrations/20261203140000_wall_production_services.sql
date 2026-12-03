-- Display Walls · inside Production: Milling and Painting.
--
-- Production (step 7, the Warehouse's) is there to be timed. Andre, 3 Dec:
-- "painting, milling" — the work done there should be named the way the orders
-- system already names it. Asked of that system the same day, it grades two
-- optional SERVICES on an order:
--
--   milling, painting     each  not_required | pending | in_progress | completed
--                         done  internal | third_party  (and the shop's name)
--
-- The same two, the same four statuses and the same two providers live here,
-- one row per wall and service. A wall starts with NO row: nothing has been
-- said yet, which is neither "not required" nor "pending". Like everything in
-- the module the rows are written by a function, and each change is a line in
-- the history on the Production step. Completing the step is never blocked by
-- them.

create table wall_services (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organizations (id),
  wall_id       uuid not null references walls (id) on delete cascade,
  service       text not null check (service in ('milling', 'painting')),
  status        text not null
                check (status in ('not_required', 'pending', 'in_progress', 'completed')),
  provider      text check (provider in ('internal', 'third_party')),
  provider_name text,
  updated_by    uuid references memberships (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (wall_id, service),
  -- Only an outside shop has a name.
  check (provider_name is null or provider = 'third_party')
);

create trigger set_updated_at before update on wall_services
  for each row execute function private.set_updated_at();
alter table wall_services enable row level security;
create policy wall_services_select on wall_services
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));

-- One call, one service: its status, who does it, the shop's name. Allowed:
-- the team of the `production` step (the Warehouse), and admins.
create or replace function public.wall_service_set(
  p_wall_id uuid, p_service text, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  s        public.wall_services;
  n        public.wall_services;
  v_fields jsonb := '{}'::jsonb;
  k        text;
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_service is null or p_service not in ('milling', 'painting') then
    raise exception 'Unknown service' using errcode = '23514';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('status', 'provider', 'provider_name') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;
  if not private.wall_can_write_key(w.org_id, 'production') then
    raise exception 'Only the Warehouse or a Display Walls admin grades production'
      using errcode = '42501';
  end if;

  select * into s from public.wall_services
   where wall_id = w.id and service = p_service
     for update;
  n := s;
  n.service := p_service;
  if p_patch ? 'status' then
    n.status := p_patch ->> 'status';
  end if;
  if p_patch ? 'provider' then
    n.provider := p_patch ->> 'provider';
  end if;
  if p_patch ? 'provider_name' then
    n.provider_name := nullif(btrim(p_patch ->> 'provider_name'), '');
  end if;
  -- A status has to be said before anything else about the service is.
  if n.status is null then
    raise exception 'Say where the service stands first' using errcode = '23514';
  end if;
  if n.status not in ('not_required', 'pending', 'in_progress', 'completed') then
    raise exception 'Unknown status' using errcode = '23514';
  end if;
  if n.provider is not null and n.provider not in ('internal', 'third_party') then
    raise exception 'Unknown provider' using errcode = '23514';
  end if;
  if n.provider is distinct from 'third_party' then
    n.provider_name := null;
  end if;

  foreach k in array array['status', 'provider', 'provider_name'] loop
    if (to_jsonb(s) -> k) is distinct from (to_jsonb(n) -> k)
       and not ((to_jsonb(s) -> k) is null and (to_jsonb(n) -> k) = 'null'::jsonb) then
      v_fields := v_fields || jsonb_build_object(
        k, jsonb_build_object('from', coalesce(to_jsonb(s) -> k, 'null'::jsonb), 'to', to_jsonb(n) -> k));
    end if;
  end loop;
  if v_fields = '{}'::jsonb then
    return;
  end if;

  insert into public.wall_services as x
    (org_id, wall_id, service, status, provider, provider_name, updated_by)
  values (w.org_id, w.id, p_service, n.status, n.provider, n.provider_name,
          private.active_membership_id())
  on conflict (wall_id, service) do update
    set status = excluded.status, provider = excluded.provider,
        provider_name = excluded.provider_name, updated_by = excluded.updated_by;

  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'production'), 'service_changed',
    jsonb_build_object('service', p_service, 'fields', v_fields));
end;
$$;

revoke all on function public.wall_service_set(uuid, text, jsonb) from public, anon;
grant execute on function public.wall_service_set(uuid, text, jsonb) to authenticated;

-- ── One wall, now with its production services ───────────────────────────────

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
      'sales_rep_id', w.sales_rep_id, 'owner_id', w.owner_id,
      'account_id', a.id, 'account_name', a.name, 'account_address', a.address,
      'account_city', a.city, 'account_state', a.state,
      'parent_name', p.name, 'region', t.name),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object(
               'step_no', s.step_no, 'status', s.status, 'assignee_id', s.assignee_id,
               'started_at', s.started_at, 'finished_at', s.finished_at,
               'finished_by', s.finished_by, 'skip_reason', s.skip_reason)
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
      from public.wall_services x where x.wall_id = w.id), '[]'::jsonb))
  into v
  from public.walls w
  join public.accounts a on a.id = w.account_id
  left join public.accounts p on p.id = a.parent_account_id
  left join public.territories t on t.id = a.territory_id
  where w.id = p_wall_id and w.org_id = private.jwt_org_id();
  return v;
end;
$$;

