-- Display Walls · phase 2, migration 2: surfaces and documents are written
-- through functions, each change a line in the history.
--
-- Same shape as phase 1 (20261202130000): SECURITY DEFINER, the caller checked
-- inside, 42501 for "not yours to do" and 23514 for "the rule says no", and the
-- event written in the same transaction as the change.
--
-- WHO WRITES WHAT
--   surfaces      the team of the `measurements` step, and admins. The Sales
--                 team may ADD a surface (they are the ones on site first) and
--                 edit or remove only what they added themselves.
--   documents     the team of the drawer's step (private.wall_file_step_key),
--                 and admins. `additional` takes any member. Surface photos
--                 also take the Sales team.
--   removing      who writes the drawer, or whoever added that file.
--
-- A FILE IS REGISTERED, NEVER UPLOADED HERE. The browser puts the object in the
-- bucket first; wall_file_add builds the path ITSELF from org, wall and file id
-- and refuses unless the object is there. A caller never hands over a path, so
-- an object under another wall's folder cannot be claimed for this one.
--
-- VERSIONS. wall_file_add with p_replaces_id adds the next version of that
-- document: same drawer, same surface, a number one above the highest. The
-- older rows and their objects are not touched. wall_file_remove takes ONE
-- version away; numbers are never reused or shifted.

-- ── Helpers ──────────────────────────────────────────────────────────────────

create or replace function private.wall_can_write_key(p_org uuid, p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_wall_admin()
      or coalesce(private.on_wall_team(
           private.wall_step_team(p_org, private.wall_step_no(p_org, p_key))), false);
$$;

create or replace function private.wall_open_for_write(p_wall uuid)
returns public.walls
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
begin
  w := private.wall_for_write(p_wall);
  if w.completed_at is not null or w.archived_at is not null then
    raise exception 'A finished or archived wall takes no edit' using errcode = '23514';
  end if;
  return w;
end;
$$;

-- The objects of a set of files: original, light copy, thumbnail.
create or replace function private.wall_file_paths(p_ids uuid[])
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.path order by f.created_at, f.id, p.ord), '{}'::text[])
  from public.wall_files f
  cross join lateral (values (1, f.storage_path), (2, f.view_path), (3, f.thumb_path)) as p(ord, path)
  where f.id = any (p_ids) and p.path is not null;
$$;

-- ── Surfaces ─────────────────────────────────────────────────────────────────

create or replace function public.wall_surface_save(
  p_wall_id uuid, p_surface_id uuid, p_patch jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  s        public.wall_surfaces;
  n        public.wall_surfaces;
  v_me     uuid := private.active_membership_id();
  v_writer boolean;
  v_sales  boolean;
  v_step   int;
  v_fields jsonb := '{}'::jsonb;
  k        text;
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('name', 'kind', 'width_in', 'height_in', 'depth_in', 'notes') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;

  v_writer := private.wall_can_write_key(w.org_id, 'measurements');
  v_sales  := private.wall_can_write_key(w.org_id, 'general');
  v_step   := private.wall_step_no(w.org_id, 'measurements');

  if p_surface_id is null then
    if not (v_writer or v_sales) then
      raise exception 'Only Architecture, the Sales team or a Display Walls admin adds a surface'
        using errcode = '42501';
    end if;
    if length(btrim(coalesce(p_patch ->> 'name', ''))) = 0 then
      raise exception 'A surface needs a name' using errcode = '23514';
    end if;
    insert into public.wall_surfaces
      (org_id, wall_id, position, name, kind, width_in, height_in, depth_in, notes, created_by)
    values (
      w.org_id, w.id,
      (select coalesce(max(x.position), 0) + 1 from public.wall_surfaces x where x.wall_id = w.id),
      btrim(p_patch ->> 'name'),
      coalesce(p_patch ->> 'kind', 'custom'),
      round((p_patch ->> 'width_in')::numeric, 2),
      round((p_patch ->> 'height_in')::numeric, 2),
      round((p_patch ->> 'depth_in')::numeric, 2),
      nullif(btrim(p_patch ->> 'notes'), ''),
      v_me)
    returning * into s;
    perform private.wall_log(w.id, v_step, 'surface_added',
      jsonb_build_object('surface_id', s.id, 'name', s.name));
    return s.id;
  end if;

  select * into s from public.wall_surfaces
   where id = p_surface_id and wall_id = w.id
     for update;
  if not found then
    raise exception 'Surface not found' using errcode = '42501';
  end if;
  if not (v_writer or (v_sales and s.created_by = v_me)) then
    raise exception 'Only Architecture or a Display Walls admin edits this surface'
      using errcode = '42501';
  end if;

  n := s;
  if p_patch ? 'name' then
    n.name := btrim(coalesce(p_patch ->> 'name', ''));
    if n.name = '' then
      raise exception 'A surface needs a name' using errcode = '23514';
    end if;
  end if;
  if p_patch ? 'kind' then
    n.kind := coalesce(p_patch ->> 'kind', 'custom');
  end if;
  if p_patch ? 'width_in' then
    n.width_in := round((p_patch ->> 'width_in')::numeric, 2);
  end if;
  if p_patch ? 'height_in' then
    n.height_in := round((p_patch ->> 'height_in')::numeric, 2);
  end if;
  if p_patch ? 'depth_in' then
    n.depth_in := round((p_patch ->> 'depth_in')::numeric, 2);
  end if;
  if p_patch ? 'notes' then
    n.notes := nullif(btrim(p_patch ->> 'notes'), '');
  end if;

  -- Only what really changed goes in the line; a save that changes nothing
  -- writes nothing.
  foreach k in array array['name', 'kind', 'width_in', 'height_in', 'depth_in', 'notes'] loop
    if (to_jsonb(s) -> k) is distinct from (to_jsonb(n) -> k) then
      v_fields := v_fields || jsonb_build_object(
        k, jsonb_build_object('from', to_jsonb(s) -> k, 'to', to_jsonb(n) -> k));
    end if;
  end loop;
  if v_fields = '{}'::jsonb then
    return s.id;
  end if;

  update public.wall_surfaces
     set name = n.name, kind = n.kind, width_in = n.width_in, height_in = n.height_in,
         depth_in = n.depth_in, notes = n.notes
   where id = s.id;
  perform private.wall_log(w.id, v_step, 'surface_changed',
    jsonb_build_object('surface_id', s.id, 'name', n.name, 'fields', v_fields));
  return s.id;
end;
$$;

create or replace function public.wall_surface_remove(p_surface_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  s        public.wall_surfaces;
  v_me     uuid := private.active_membership_id();
  v_paths  text[];
  v_photos int;
begin
  select * into s from public.wall_surfaces
   where id = p_surface_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Surface not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_write(s.wall_id);

  if not (
    private.wall_can_write_key(w.org_id, 'measurements')
    or (private.wall_can_write_key(w.org_id, 'general')
        and s.created_by = v_me
        and not exists (
          select 1 from public.wall_files f
          where f.surface_id = s.id and f.created_by is distinct from v_me))
  ) then
    raise exception 'Only Architecture or a Display Walls admin removes this surface'
      using errcode = '42501';
  end if;

  select private.wall_file_paths(coalesce(array_agg(f.id), '{}'::uuid[])),
         count(distinct f.doc_id)
    into v_paths, v_photos
    from public.wall_files f where f.surface_id = s.id;

  delete from public.wall_surfaces where id = s.id;  -- its photos' rows go with it
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'measurements'),
    'surface_removed', jsonb_build_object('name', s.name, 'photos', v_photos));
  return v_paths;
end;
$$;

-- ── Documents ────────────────────────────────────────────────────────────────

create or replace function public.wall_file_add(
  p_id uuid, p_wall_id uuid, p_kind text, p_surface_id uuid,
  p_file_name text, p_mime_type text, p_size_bytes bigint, p_ext text,
  p_has_view boolean, p_width_px int, p_height_px int,
  p_replaces_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w         public.walls;
  r         public.wall_files;
  v_key     text := private.wall_file_step_key(p_kind);
  v_surface uuid := p_surface_id;
  v_doc     uuid := p_id;
  v_version int  := 1;
  v_base    text;
  v_path    text;
  v_view    text;
  v_thumb   text;
begin
  w := private.wall_open_for_write(p_wall_id);

  if p_id is null then
    raise exception 'A file needs its id' using errcode = '23514';
  end if;
  if v_key is null and p_kind is distinct from 'additional' then
    raise exception 'Unknown kind of document' using errcode = '23514';
  end if;
  if p_ext is null or p_ext !~ '^[a-z0-9]{1,5}$' then
    raise exception 'That file extension is not accepted' using errcode = '23514';
  end if;

  if p_replaces_id is not null then
    select * into r from public.wall_files where id = p_replaces_id;
    if not found or r.wall_id <> w.id then
      raise exception 'That file is not on this wall' using errcode = '23514';
    end if;
    if r.kind <> p_kind then
      raise exception 'A new version stays in the same drawer' using errcode = '23514';
    end if;
    v_surface := r.surface_id;
    v_doc := r.doc_id;
  elsif p_kind = 'surface_photo' then
    if v_surface is null then
      raise exception 'A surface photo names its surface' using errcode = '23514';
    end if;
  elsif v_surface is not null then
    raise exception 'Only a surface photo belongs to a surface' using errcode = '23514';
  end if;
  if v_surface is not null and not exists (
    select 1 from public.wall_surfaces s where s.id = v_surface and s.wall_id = w.id
  ) then
    raise exception 'That surface is not on this wall' using errcode = '23514';
  end if;

  if not (
    p_kind = 'additional'
    or private.wall_can_write_key(w.org_id, v_key)
    or (p_kind = 'surface_photo' and private.wall_can_write_key(w.org_id, 'general'))
  ) then
    raise exception 'That drawer belongs to another team' using errcode = '42501';
  end if;

  if exists (select 1 from public.wall_files f where f.id = p_id) then
    raise exception 'That file is already on the wall' using errcode = '23514';
  end if;

  v_base := w.org_id::text || '/' || w.id::text || '/' || p_id::text || '/';
  v_path := v_base || 'original.' || p_ext;
  if coalesce(p_has_view, false) then
    v_view  := v_base || 'view.jpg';
    v_thumb := v_base || 'thumb.jpg';
  end if;
  if (select count(*) from storage.objects o
       where o.bucket_id = 'walls' and o.name in (v_path, v_view, v_thumb))
     <> (case when v_view is null then 1 else 3 end) then
    raise exception 'Upload the file first' using errcode = '23514';
  end if;

  if p_replaces_id is not null then
    -- The wall's row is locked (wall_for_write), so two versions added at the
    -- same moment queue here and take two different numbers.
    select max(f.version_no) + 1 into v_version
      from public.wall_files f where f.doc_id = v_doc;
  end if;

  insert into public.wall_files
    (id, org_id, wall_id, kind, surface_id, doc_id, version_no, storage_path, view_path,
     thumb_path, file_name, mime_type, size_bytes, width_px, height_px, created_by)
  values
    (p_id, w.org_id, w.id, p_kind, v_surface, v_doc, v_version, v_path, v_view,
     v_thumb, btrim(p_file_name), p_mime_type, p_size_bytes, p_width_px, p_height_px,
     private.active_membership_id());

  if p_replaces_id is null then
    perform private.wall_log(w.id, private.wall_step_no(w.org_id, v_key), 'file_added',
      jsonb_build_object('file_id', p_id, 'kind', p_kind, 'name', btrim(p_file_name)));
  else
    perform private.wall_log(w.id, private.wall_step_no(w.org_id, v_key), 'file_versioned',
      jsonb_build_object('file_id', p_id, 'kind', p_kind, 'name', btrim(p_file_name),
                         'version', v_version));
  end if;
  return p_id;
end;
$$;

create or replace function public.wall_file_remove(p_file_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  f        public.wall_files;
  v_paths  text[];
  v_others int;
begin
  select * into f from public.wall_files
   where id = p_file_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'File not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_write(f.wall_id);

  if not (
    private.wall_can_write_key(w.org_id, private.wall_file_step_key(f.kind))
    or f.created_by = private.active_membership_id()
  ) then
    raise exception 'Only who added that file, or the drawer''s team, removes it'
      using errcode = '42501';
  end if;

  v_paths := private.wall_file_paths(array[f.id]);
  select count(*) into v_others from public.wall_files x
   where x.doc_id = f.doc_id and x.id <> f.id;

  delete from public.wall_files where id = f.id;
  perform private.wall_log(w.id,
    private.wall_step_no(w.org_id, private.wall_file_step_key(f.kind)), 'file_removed',
    jsonb_build_object('kind', f.kind, 'name', f.file_name, 'version', f.version_no,
                       'others', v_others));
  return v_paths;
end;
$$;

-- ── One wall, now with its surfaces and documents ────────────────────────────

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
      from public.wall_files f where f.wall_id = w.id), '[]'::jsonb))
  into v
  from public.walls w
  join public.accounts a on a.id = w.account_id
  left join public.accounts p on p.id = a.parent_account_id
  left join public.territories t on t.id = a.territory_id
  where w.id = p_wall_id and w.org_id = private.jwt_org_id();
  return v;
end;
$$;

revoke all on function
  private.wall_can_write_key(uuid, text), private.wall_open_for_write(uuid),
  private.wall_file_paths(uuid[])
  from public, anon, authenticated;

revoke all on function
  public.wall_surface_save(uuid, uuid, jsonb),
  public.wall_surface_remove(uuid),
  public.wall_file_add(uuid, uuid, text, uuid, text, text, bigint, text, boolean, int, int, uuid),
  public.wall_file_remove(uuid),
  public.wall_detail(uuid)
  from public, anon;
grant execute on function
  public.wall_surface_save(uuid, uuid, jsonb),
  public.wall_surface_remove(uuid),
  public.wall_file_add(uuid, uuid, text, uuid, text, text, bigint, text, boolean, int, int, uuid),
  public.wall_file_remove(uuid),
  public.wall_detail(uuid)
  to authenticated;
