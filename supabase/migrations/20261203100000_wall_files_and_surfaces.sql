-- Display Walls · phase 2, migration 1: a wall's surfaces and its documents.
--
-- Phase 1 tracked the eight steps and nothing of what each one produces. This
-- is where the material starts to live in the app:
--
--   wall_surfaces — what step 2 measures: a wall, a counter, a facade, with
--                   three measures in INCHES (the prototype kept them as text).
--   wall_files    — every document of a wall, one table. `kind` is the drawer
--                   it sits in, and the drawer decides the step (the function
--                   below — a function, not a lookup table, because every
--                   public table here carries org_id and this map has none).
--
-- A ROW OF wall_files IS ONE VERSION of a document. `doc_id` groups the
-- versions of the same document and `version_no` orders them; nothing is ever
-- overwritten, so an older version stays reachable. The first version's doc_id
-- is its own id. There is no foreign key on doc_id on purpose: version 1 can
-- be removed while version 2 stays.
--
-- The files themselves are in the PRIVATE bucket `walls`:
--   {org_id}/{wall_id}/{file_id}/original.<ext>
--   {org_id}/{wall_id}/{file_id}/view.jpg    the light copy   (images only)
--   {org_id}/{wall_id}/{file_id}/thumb.jpg   the thumbnail    (images only)
-- The two copies are made in the browser; Supabase's image transformation is
-- never called. The browser puts the object in the bucket and then asks
-- wall_file_add to register it — so no client writes these tables.

create table wall_surfaces (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizations (id),
  wall_id    uuid not null references walls (id) on delete cascade,
  position   int  not null,
  name       text not null check (length(btrim(name)) > 0),
  kind       text not null default 'custom'
             check (kind in ('wall', 'counter', 'facade', 'custom')),
  width_in   numeric(7,2) check (width_in  is null or width_in  > 0),
  height_in  numeric(7,2) check (height_in is null or height_in > 0),
  depth_in   numeric(7,2) check (depth_in  is null or depth_in  > 0),
  notes      text,
  created_by uuid references memberships (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index wall_surfaces_wall_idx on wall_surfaces (wall_id, position);

create table wall_files (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizations (id),
  wall_id      uuid not null references walls (id) on delete cascade,
  kind         text not null
               check (kind in ('surface_photo', 'drawing', 'rendering', 'before_photo',
                               'marketing', 'takeoff', 'signage_art', 'shipping',
                               'during_photo', 'completed_photo', 'additional')),
  surface_id   uuid references wall_surfaces (id) on delete cascade,
  doc_id       uuid not null,
  version_no   int  not null default 1 check (version_no > 0),
  storage_path text not null unique,
  view_path    text,
  thumb_path   text,
  file_name    text not null check (length(btrim(file_name)) > 0),
  mime_type    text not null,
  size_bytes   bigint not null check (size_bytes > 0),
  width_px     int,
  height_px    int,
  created_by   uuid references memberships (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (doc_id, version_no),
  -- A photo of a surface names its surface; nothing else does.
  check ((kind = 'surface_photo') = (surface_id is not null))
);

create index wall_files_wall_idx on wall_files (wall_id, created_at);
create index wall_files_surface_idx on wall_files (surface_id) where surface_id is not null;

do $$
declare
  t text;
begin
  foreach t in array array['wall_surfaces', 'wall_files']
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

-- ── A drawer knows its step ──────────────────────────────────────────────────

-- By step KEY, never by number or name: an organisation may reorder or rename
-- its steps and the documents stay where they belong.
create or replace function private.wall_file_step_key(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'surface_photo'   then 'measurements'
    when 'drawing'         then 'measurements'
    when 'rendering'       then 'renderings'
    when 'before_photo'    then 'renderings'
    when 'marketing'       then 'marketing'
    when 'takeoff'         then 'takeoff'
    when 'signage_art'     then 'signage'
    when 'shipping'        then 'shipping'
    when 'during_photo'    then 'installation'
    when 'completed_photo' then 'installation'
  end;
$$;

create or replace function private.wall_step_no(p_org uuid, p_key text)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select d.step_no from public.wall_step_definitions d
  where d.org_id = p_org and d.key = p_key;
$$;

-- Is this object one a registered document still points at? Asked by the
-- storage policy below; definer, so the answer does not depend on what the
-- asker may read.
create or replace function private.wall_object_in_use(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.wall_files f
    where f.storage_path = p_name or f.view_path = p_name or f.thumb_path = p_name
  );
$$;

revoke all on function private.wall_file_step_key(text), private.wall_step_no(uuid, text),
  private.wall_object_in_use(text)
  from public, anon;
grant execute on function private.wall_file_step_key(text), private.wall_step_no(uuid, text),
  private.wall_object_in_use(text)
  to authenticated, service_role;

-- ── The bucket ───────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'walls', 'walls', false, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-excel', 'text/csv'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- A module member, inside the organisation's own prefix. No UPDATE policy: an
-- object is never overwritten (a change is a new version, a new object).
create policy storage_walls_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'walls'
    and (select private.is_wall_member())
    and (storage.foldername(name))[1] = (select private.jwt_org_id())::text
  );

create policy storage_walls_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'walls'
    and (select private.is_wall_member())
    and (storage.foldername(name))[1] = (select private.jwt_org_id())::text
  );

-- Only what no document points at: an upload whose registration failed, or the
-- objects of a row wall_file_remove has just deleted. A registered file cannot
-- be pulled from under its row.
create policy storage_walls_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'walls'
    and (select private.is_wall_member())
    and (storage.foldername(name))[1] = (select private.jwt_org_id())::text
    and not private.wall_object_in_use(name)
  );
