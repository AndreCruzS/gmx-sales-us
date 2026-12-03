-- Display Walls · phase 2, migration 3: a document remembers the highest
-- version number it has given out.
--
-- Review of 2026-12-03. wall_file_add took the next number as max + 1 over the
-- versions STILL THERE. Remove the newest (v3), add another, and the new file
-- was v3 again — so the history read "added version 3", "removed version 3",
-- "added version 3" for two different files, and "approved on v3" (steps 3 and
-- 5, later) would not say which. The design says a number is never reused.
--
-- wall_documents is that memory: one row per document (id = wall_files.doc_id),
-- with last_version. It goes when the document's last version goes. There is
-- still no foreign key from wall_files.doc_id: a version row never depends on
-- this row to be read, and version 1 may leave while version 2 stays.
--
-- Also here: removing something twice at the same moment logged it twice (the
-- row was read before the wall was locked). Both removals now check that they
-- really deleted a row.

create table wall_documents (
  id           uuid primary key,
  org_id       uuid not null references organizations (id),
  wall_id      uuid not null references walls (id) on delete cascade,
  last_version int  not null default 1 check (last_version > 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index wall_documents_wall_idx on wall_documents (wall_id);

create trigger set_updated_at before update on wall_documents
  for each row execute function private.set_updated_at();
alter table wall_documents enable row level security;
create policy wall_documents_select on wall_documents
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));

-- Documents registered before this table existed.
insert into wall_documents (id, org_id, wall_id, last_version)
select f.doc_id, min(f.org_id::text)::uuid, min(f.wall_id::text)::uuid, max(f.version_no)
from wall_files f
group by f.doc_id
on conflict (id) do nothing;

-- The copies' paths are asked about on every delete from the bucket.
create index wall_files_view_path_idx on wall_files (view_path) where view_path is not null;
create index wall_files_thumb_path_idx on wall_files (thumb_path) where thumb_path is not null;

-- ── Adding: the number comes from the document, not from what is left ────────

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

  if p_replaces_id is null then
    insert into public.wall_documents (id, org_id, wall_id, last_version)
    values (v_doc, w.org_id, w.id, 1);
  else
    -- The wall's row is locked (wall_for_write), so two versions added at the
    -- same moment queue here. The number is one above the highest EVER given,
    -- so a removed version's number is never handed out again.
    insert into public.wall_documents as d (id, org_id, wall_id, last_version)
    values (v_doc, w.org_id, w.id,
            (select coalesce(max(f.version_no), 0) + 1 from public.wall_files f where f.doc_id = v_doc))
    on conflict (id) do update set last_version = d.last_version + 1
    returning d.last_version into v_version;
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

-- ── Removing ─────────────────────────────────────────────────────────────────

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
  delete from public.wall_files where id = f.id;
  if not found then
    -- Somebody removed it while this call waited for the wall.
    raise exception 'File not found' using errcode = '42501';
  end if;
  select count(*) into v_others from public.wall_files x where x.doc_id = f.doc_id;
  if v_others = 0 then
    delete from public.wall_documents where id = f.doc_id;
  end if;

  perform private.wall_log(w.id,
    private.wall_step_no(w.org_id, private.wall_file_step_key(f.kind)), 'file_removed',
    jsonb_build_object('kind', f.kind, 'name', f.file_name, 'version', f.version_no,
                       'others', v_others));
  return v_paths;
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
  v_docs   uuid[];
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
         coalesce(array_agg(distinct f.doc_id), '{}'::uuid[])
    into v_paths, v_docs
    from public.wall_files f where f.surface_id = s.id;

  delete from public.wall_surfaces where id = s.id;  -- its photos' rows go with it
  if not found then
    raise exception 'Surface not found' using errcode = '42501';
  end if;
  delete from public.wall_documents where id = any (v_docs);
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'measurements'),
    'surface_removed',
    jsonb_build_object('name', s.name, 'photos', coalesce(array_length(v_docs, 1), 0)));
  return v_paths;
end;
$$;
