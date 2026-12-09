-- Display Walls — FOLDERS IN THE DRAWERS (Andre, 9 Dec 2026).
--
-- Since 5 Dec a drawer takes a whole folder from a computer, and flattened it:
-- "the drawer itself has no folders". That was wrong. The people who make the
-- files keep them in folders by room, by option, by round, and the names of
-- those folders are part of the work. So:
--
--   * a FOLDER is a row: one project, one drawer (`kind`), a parent or the top
--     of the drawer, a name. Two folders side by side never share a name,
--     whatever the capitals; folders go ten levels deep at most;
--   * a DOCUMENT says which folder it is in on its one row of wall_documents,
--     so every version is there with it;
--   * whoever may add to a drawer may make, rename, move and remove its
--     folders (the same right and the same lock as wall_file_add). Removing a
--     folder never removes what is in it: its contents move up one level;
--   * a folder handed over from a computer is made level by level and MERGED
--     into one of the same name that is already there (wall_folder_ensure).
--
-- Also here: the document drawers take the WORKING FORMATS (a .dwg, a .psd…),
-- stored as they are and handed back as a download; a drawer of photos still
-- takes pictures only.
--
-- ADDITIVE. An older client calls wall_file_add with twelve arguments and
-- knows nothing of folders: it keeps working and its files land at the top of
-- the drawer. Nothing that exists is changed.

-- ── The table ────────────────────────────────────────────────────────────────

create table public.wall_folders (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations (id),
  wall_id    uuid not null references public.walls (id) on delete cascade,
  -- The drawer. Never 'surface_photo': a surface's photos are shown on it.
  kind       text not null check (kind <> 'surface_photo'),
  -- Null at the top of the drawer. No cascade: a folder is taken away by
  -- wall_folder_remove, which moves what is in it up first.
  parent_id  uuid references public.wall_folders (id),
  name       text not null check (length(btrim(name)) between 1 and 80),
  created_by uuid references public.memberships (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index wall_folders_sibling_name_key on public.wall_folders
  (wall_id, kind, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
create index wall_folders_parent_idx on public.wall_folders (parent_id) where parent_id is not null;

create trigger set_updated_at before update on public.wall_folders
  for each row execute function private.set_updated_at();

alter table public.wall_folders enable row level security;
-- Read by the members of the module; written only through the functions below.
create policy wall_folders_select on public.wall_folders
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));

-- Where a document is. A folder's row going never takes a document with it.
alter table public.wall_documents
  add column folder_id uuid references public.wall_folders (id) on delete set null;
create index wall_documents_folder_idx on public.wall_documents (folder_id) where folder_id is not null;

-- ── What the functions rest on ───────────────────────────────────────────────

-- The working formats a document drawer takes beside pictures, PDF and sheets.
-- The browser gives most of them no type, so the extension is the guard.
create or replace function private.wall_work_exts()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['dwg', 'dxf', 'skp', 'ai', 'psd', 'eps', 'indd', 'docx', 'pptx', 'zip'];
$$;

-- A folder's name as it is kept, or the reason it cannot be one.
create or replace function private.wall_folder_name(p_name text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_name, ''));
begin
  if v = '' then
    raise exception 'A folder needs a name' using errcode = '23514';
  end if;
  if length(v) > 80 then
    raise exception 'A folder''s name has eighty characters at most' using errcode = '23514';
  end if;
  if v in ('.', '..') or v ~ '[/\\[:cntrl:]]' then
    raise exception 'A folder''s name cannot be dots, or have a slash in it' using errcode = '23514';
  end if;
  return v;
end;
$$;

-- "Lobby / Option A": the names from the top of the drawer down. Null for the top.
create or replace function private.wall_folder_path(p_folder uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  with recursive up as (
    select f.id, f.parent_id, f.name, 1 as n from public.wall_folders f where f.id = p_folder
    union all
    select f.id, f.parent_id, f.name, up.n + 1
      from public.wall_folders f join up on f.id = up.parent_id
     where up.n < 50
  )
  select string_agg(up.name, ' / ' order by up.n desc) from up;
$$;

-- How deep a folder is: 1 at the top of the drawer, 0 for the top itself.
create or replace function private.wall_folder_depth(p_folder uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  with recursive up as (
    select f.id, f.parent_id, 1 as n from public.wall_folders f where f.id = p_folder
    union all
    select f.id, f.parent_id, up.n + 1
      from public.wall_folders f join up on f.id = up.parent_id
     where up.n < 50
  )
  select count(*)::int from up;
$$;

-- The drawer, opened for organising: the project locked, the drawer one that
-- has folders, the caller one who may add to it. Same right and same lock as
-- adding a file (a finished project still takes Installation's drawers).
create or replace function private.wall_drawer_open(p_wall uuid, p_kind text)
returns public.walls
language plpgsql
security definer
set search_path = ''
as $$
declare
  w     public.walls;
  v_key text := private.wall_file_step_key(p_kind);
begin
  if p_kind is null or p_kind = 'surface_photo'
     or (v_key is null and p_kind <> 'additional') then
    raise exception 'That drawer has no folders' using errcode = '23514';
  end if;
  w := private.wall_open_for_key(p_wall, v_key);
  if not (p_kind = 'additional' or private.wall_can_write_key(w.org_id, v_key)) then
    raise exception 'That drawer belongs to another team' using errcode = '42501';
  end if;
  return w;
end;
$$;

-- A place inside the drawer: the top (null) or one of its own folders.
create or replace function private.wall_folder_place(p_wall uuid, p_kind text, p_folder uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_folder is not null and not exists (
    select 1 from public.wall_folders f
     where f.id = p_folder and f.wall_id = p_wall and f.kind = p_kind
  ) then
    raise exception 'That folder is in another drawer' using errcode = '23514';
  end if;
end;
$$;

-- ── Making a folder ──────────────────────────────────────────────────────────

create or replace function public.wall_folder_create(
  p_wall_id uuid, p_kind text, p_parent_id uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w      public.walls;
  v_name text := private.wall_folder_name(p_name);
  v_id   uuid;
begin
  w := private.wall_drawer_open(p_wall_id, p_kind);
  perform private.wall_folder_place(w.id, p_kind, p_parent_id);
  if private.wall_folder_depth(p_parent_id) + 1 > 10 then
    raise exception 'Folders go ten levels deep at most' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.wall_folders f
     where f.wall_id = w.id and f.kind = p_kind
       and f.parent_id is not distinct from p_parent_id and lower(f.name) = lower(v_name)
  ) then
    raise exception 'Two folders here cannot have the same name' using errcode = '23514';
  end if;
  insert into public.wall_folders (org_id, wall_id, kind, parent_id, name, created_by)
  values (w.org_id, w.id, p_kind, p_parent_id, v_name, private.active_membership_id())
  returning id into v_id;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, private.wall_file_step_key(p_kind)),
    'folder_created',
    jsonb_build_object('folder_id', v_id, 'kind', p_kind, 'name', v_name,
                       'path', private.wall_folder_path(p_parent_id)));
  return v_id;
end;
$$;

-- A folder handed over from a computer: the folders of a path, made where
-- they are missing and USED where they are there (whatever the capitals), and
-- the last of them handed back for the files to go into. No line in the
-- history: each file's own line says where it went.
create or replace function public.wall_folder_ensure(
  p_wall_id uuid, p_kind text, p_parent_id uuid, p_path text[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w       public.walls;
  v_at    uuid := p_parent_id;
  v_name  text;
  v_found uuid;
begin
  w := private.wall_drawer_open(p_wall_id, p_kind);
  perform private.wall_folder_place(w.id, p_kind, p_parent_id);
  if private.wall_folder_depth(p_parent_id) + coalesce(cardinality(p_path), 0) > 10 then
    raise exception 'Folders go ten levels deep at most' using errcode = '23514';
  end if;
  foreach v_name in array coalesce(p_path, '{}'::text[]) loop
    v_name := private.wall_folder_name(v_name);
    select f.id into v_found from public.wall_folders f
     where f.wall_id = w.id and f.kind = p_kind
       and f.parent_id is not distinct from v_at and lower(f.name) = lower(v_name);
    if not found then
      insert into public.wall_folders (org_id, wall_id, kind, parent_id, name, created_by)
      values (w.org_id, w.id, p_kind, v_at, v_name, private.active_membership_id())
      returning id into v_found;
    end if;
    v_at := v_found;
  end loop;
  return v_at;
end;
$$;

-- ── A new name ───────────────────────────────────────────────────────────────

create or replace function public.wall_folder_rename(p_folder_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w      public.walls;
  fo     public.wall_folders;
  v_name text := private.wall_folder_name(p_name);
begin
  select * into fo from public.wall_folders
   where id = p_folder_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Folder not found' using errcode = '42501';
  end if;
  w := private.wall_drawer_open(fo.wall_id, fo.kind);
  -- Read again under the wall's lock: somebody may have renamed or removed it.
  select * into fo from public.wall_folders where id = p_folder_id;
  if not found then
    raise exception 'Folder not found' using errcode = '42501';
  end if;
  if fo.name = v_name then
    return;
  end if;
  if exists (
    select 1 from public.wall_folders f
     where f.wall_id = w.id and f.kind = fo.kind and f.id <> fo.id
       and f.parent_id is not distinct from fo.parent_id and lower(f.name) = lower(v_name)
  ) then
    raise exception 'Two folders here cannot have the same name' using errcode = '23514';
  end if;
  update public.wall_folders set name = v_name where id = fo.id;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, private.wall_file_step_key(fo.kind)),
    'folder_renamed',
    jsonb_build_object('folder_id', fo.id, 'kind', fo.kind, 'from', fo.name, 'to', v_name,
                       'path', private.wall_folder_path(fo.parent_id)));
end;
$$;

-- ── Moving ───────────────────────────────────────────────────────────────────

-- Documents and folders of ONE drawer, to another place in it: a folder, or
-- the top (p_to null). What is already there stays and is not counted; one
-- line in the history says the whole move. Hands back how many changed place.
create or replace function public.wall_folder_move(
  p_wall_id uuid, p_kind text, p_doc_ids uuid[], p_folder_ids uuid[], p_to uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  w         public.walls;
  v_docs    uuid[] := coalesce(p_doc_ids, '{}'::uuid[]);
  v_folders uuid[] := coalesce(p_folder_ids, '{}'::uuid[]);
  v_tall    int;
  v_name    text;
begin
  w := private.wall_drawer_open(p_wall_id, p_kind);
  perform private.wall_folder_place(w.id, p_kind, p_to);

  -- A document of this drawer; one on a surface or on a sign piece is shown
  -- there and is in no folder.
  if exists (
    select 1 from unnest(v_docs) d(id)
     where not exists (
       select 1 from public.wall_files f
        where f.doc_id = d.id and f.wall_id = w.id and f.kind = p_kind
          and f.surface_id is null and f.signage_item_id is null)
  ) then
    raise exception 'That document is in another drawer' using errcode = '23514';
  end if;
  if exists (
    select 1 from unnest(v_folders) x(id)
     where not exists (
       select 1 from public.wall_folders f
        where f.id = x.id and f.wall_id = w.id and f.kind = p_kind)
  ) then
    raise exception 'That folder is in another drawer' using errcode = '23514';
  end if;

  -- The place is not one of the folders being moved, nor under one of them.
  if p_to is not null and exists (
    with recursive up as (
      select f.id, f.parent_id, 1 as n from public.wall_folders f where f.id = p_to
      union all
      select f.id, f.parent_id, up.n + 1
        from public.wall_folders f join up on f.id = up.parent_id
       where up.n < 50
    )
    select 1 from up where up.id = any (v_folders)
  ) then
    raise exception 'A folder cannot go into itself' using errcode = '23514';
  end if;

  -- Only what changes place.
  v_docs := array(select d.id from public.wall_documents d
                   where d.id = any (v_docs) and d.folder_id is distinct from p_to);
  v_folders := array(select f.id from public.wall_folders f
                      where f.id = any (v_folders) and f.parent_id is distinct from p_to);
  if cardinality(v_docs) + cardinality(v_folders) = 0 then
    return 0;
  end if;

  -- No two folders of one name side by side: not with what is there, not
  -- among the ones arriving together. Moving never merges.
  if exists (
       select 1 from public.wall_folders m
         join public.wall_folders s
           on s.wall_id = m.wall_id and s.kind = m.kind
          and s.parent_id is not distinct from p_to
          and s.id <> m.id and lower(s.name) = lower(m.name)
        where m.id = any (v_folders) and not (s.id = any (v_folders)))
     or (select count(*) <> count(distinct lower(f.name))
           from public.wall_folders f where f.id = any (v_folders)) then
    raise exception 'Two folders here cannot have the same name' using errcode = '23514';
  end if;

  -- Ten levels, counted to the bottom of the tallest folder moved.
  with recursive down as (
    select f.id, 1 as lvl from public.wall_folders f where f.id = any (v_folders)
    union all
    select f.id, down.lvl + 1
      from public.wall_folders f join down on f.parent_id = down.id
     where down.lvl < 50
  )
  select coalesce(max(lvl), 0) into v_tall from down;
  if private.wall_folder_depth(p_to) + v_tall > 10 then
    raise exception 'Folders go ten levels deep at most' using errcode = '23514';
  end if;

  update public.wall_documents set folder_id = p_to where id = any (v_docs);
  update public.wall_folders set parent_id = p_to where id = any (v_folders);

  -- One thing moved is named; several are counted.
  if cardinality(v_docs) = 1 and cardinality(v_folders) = 0 then
    select x.file_name into v_name from public.wall_files x
     where x.doc_id = v_docs[1] order by x.version_no desc limit 1;
  elsif cardinality(v_docs) = 0 and cardinality(v_folders) = 1 then
    select f.name into v_name from public.wall_folders f where f.id = v_folders[1];
  end if;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, private.wall_file_step_key(p_kind)),
    'filed',
    jsonb_build_object('kind', p_kind, 'docs', cardinality(v_docs), 'folders', cardinality(v_folders),
                       'name', v_name, 'to', private.wall_folder_path(p_to)));
  return cardinality(v_docs) + cardinality(v_folders);
end;
$$;

-- ── Taking a folder away ─────────────────────────────────────────────────────

-- The folder goes; what is in it moves up one level. Nothing inside is ever
-- removed with it.
create or replace function public.wall_folder_remove(p_folder_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w         public.walls;
  fo        public.wall_folders;
  v_docs    int;
  v_folders int;
begin
  select * into fo from public.wall_folders
   where id = p_folder_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Folder not found' using errcode = '42501';
  end if;
  w := private.wall_drawer_open(fo.wall_id, fo.kind);
  select * into fo from public.wall_folders where id = p_folder_id;
  if not found then
    raise exception 'Folder not found' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.wall_folders c
      join public.wall_folders s
        on s.wall_id = c.wall_id and s.kind = c.kind
       and s.parent_id is not distinct from fo.parent_id
       and s.id <> fo.id and lower(s.name) = lower(c.name)
     where c.parent_id = fo.id
  ) then
    raise exception 'Two folders here cannot have the same name' using errcode = '23514';
  end if;
  -- A folder inside it may have ITS name (the same folder handed over twice):
  -- that one is about to stand where this one stands. The folder that is going
  -- gives its name up first, so the two are never side by side under one name.
  update public.wall_folders set name = fo.id::text where id = fo.id;
  update public.wall_folders set parent_id = fo.parent_id where parent_id = fo.id;
  get diagnostics v_folders = row_count;
  update public.wall_documents set folder_id = fo.parent_id where folder_id = fo.id;
  get diagnostics v_docs = row_count;
  delete from public.wall_folders where id = fo.id;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, private.wall_file_step_key(fo.kind)),
    'folder_removed',
    jsonb_build_object('kind', fo.kind, 'name', fo.name, 'path', private.wall_folder_path(fo.parent_id),
                       'docs', v_docs, 'folders', v_folders));
end;
$$;

-- ── Adding a file: into a folder, and the working formats ────────────────────

-- One more argument, optional. The function with the old list is DROPPED and
-- replaced, not kept beside this one: with two of them an older client's call
-- (twelve named arguments) would match both.
drop function public.wall_file_add(uuid, uuid, text, uuid, text, text, bigint, text, boolean, int, int, uuid);

CREATE OR REPLACE FUNCTION public.wall_file_add(p_id uuid, p_wall_id uuid, p_kind text, p_surface_id uuid, p_file_name text, p_mime_type text, p_size_bytes bigint, p_ext text, p_has_view boolean, p_width_px integer, p_height_px integer, p_replaces_id uuid DEFAULT NULL::uuid, p_folder_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w         public.walls;
  r         public.wall_files;
  v_key     text := private.wall_file_step_key(p_kind);
  v_surface uuid := p_surface_id;
  v_item    uuid;
  v_folder  uuid;
  v_doc     uuid := p_id;
  v_version int  := 1;
  v_base    text;
  v_path    text;
  v_view    text;
  v_thumb   text;
begin
  -- By the drawer's step: a finished project still takes Installation's photos.
  w := private.wall_open_for_key(p_wall_id, v_key);

  if p_id is null then
    raise exception 'A file needs its id' using errcode = '23514';
  end if;
  if v_key is null and p_kind is distinct from 'additional' then
    raise exception 'Unknown kind of document' using errcode = '23514';
  end if;
  if p_ext is null or p_ext !~ '^[a-z0-9]{1,5}$' then
    raise exception 'That file extension is not accepted' using errcode = '23514';
  end if;
  -- A file with no type of its own is one of the working formats, by its
  -- extension, and goes into a drawer of documents.
  if p_mime_type = 'application/octet-stream' then
    if p_kind in ('surface_photo', 'before_photo', 'during_photo', 'completed_photo') then
      raise exception 'That drawer takes pictures only' using errcode = '23514';
    end if;
    if not (p_ext = any (private.wall_work_exts())) then
      raise exception 'That kind of file is not accepted' using errcode = '23514';
    end if;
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
    v_item := r.signage_item_id;  -- a new version stays on the piece its document is on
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

  -- A NEW document may go into a folder of its drawer. A new version changes
  -- nothing about where its document is, whatever the call names.
  if p_replaces_id is null and p_folder_id is not null then
    perform private.wall_folder_place(w.id, p_kind, p_folder_id);
    v_folder := p_folder_id;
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
    insert into public.wall_documents (id, org_id, wall_id, last_version, folder_id)
    values (v_doc, w.org_id, w.id, 1, v_folder);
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
    (id, org_id, wall_id, kind, surface_id, signage_item_id, doc_id, version_no, storage_path, view_path,
     thumb_path, file_name, mime_type, size_bytes, width_px, height_px, created_by)
  values
    (p_id, w.org_id, w.id, p_kind, v_surface, v_item, v_doc, v_version, v_path, v_view,
     v_thumb, btrim(p_file_name), p_mime_type, p_size_bytes, p_width_px, p_height_px,
     private.active_membership_id());

  if p_replaces_id is null then
    perform private.wall_log(w.id, private.wall_step_no(w.org_id, v_key), 'file_added',
      jsonb_build_object('file_id', p_id, 'kind', p_kind, 'name', btrim(p_file_name),
                         'path', private.wall_folder_path(v_folder)));
  else
    perform private.wall_log(w.id, private.wall_step_no(w.org_id, v_key), 'file_versioned',
      jsonb_build_object('file_id', p_id, 'kind', p_kind, 'name', btrim(p_file_name),
                         'version', v_version));
  end if;
  return p_id;
end;
$function$
;

-- ── The other ways a document changes place ──────────────────────────────────

-- Marketing's initial and final drawers trade documents (5 Dec): one that was
-- in a folder lands at the top of the other drawer.

CREATE OR REPLACE FUNCTION public.wall_file_move(p_file_id uuid, p_kind text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w      public.walls;
  f      public.wall_files;
  v_name text;
begin
  select * into f from public.wall_files
   where id = p_file_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'File not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_write(f.wall_id);
  -- Read again under the wall's lock: somebody may have moved or removed it.
  select * into f from public.wall_files where id = p_file_id;
  if not found then
    raise exception 'File not found' using errcode = '42501';
  end if;

  -- A drawer named by nothing (null) is no drawer either.
  if p_kind is null or p_kind is distinct from private.wall_file_move_target(f.kind) then
    raise exception 'That document stays in its drawer' using errcode = '23514';
  end if;
  if not private.wall_can_write_key(w.org_id, private.wall_file_step_key(f.kind)) then
    raise exception 'Only the drawer''s team moves a document' using errcode = '42501';
  end if;

  update public.wall_files set kind = p_kind where doc_id = f.doc_id;
  -- Its folder is a folder of the drawer it leaves: it lands at the top of the other.
  update public.wall_documents set folder_id = null where id = f.doc_id;
  select x.file_name into v_name from public.wall_files x
   where x.doc_id = f.doc_id order by x.version_no desc limit 1;

  perform private.wall_log(w.id,
    private.wall_step_no(w.org_id, private.wall_file_step_key(p_kind)), 'file_moved',
    jsonb_build_object('doc_id', f.doc_id, 'name', v_name, 'from', f.kind, 'to', p_kind));
end;
$function$
;

-- An artwork put on a sign piece leaves the folder it was in.

CREATE OR REPLACE FUNCTION public.wall_signage_file_link(p_file_id uuid, p_item_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w public.walls;
  f public.wall_files;
begin
  select * into f from public.wall_files
   where id = p_file_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'File not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_write(f.wall_id);
  if not private.wall_can_write_key(w.org_id, 'signage') then
    raise exception 'Only the Signage team or a Display Walls admin ties an artwork to a piece'
      using errcode = '42501';
  end if;
  if f.kind <> 'signage_art' then
    raise exception 'Only an artwork goes on a piece' using errcode = '23514';
  end if;
  if p_item_id is not null and not exists (
    select 1 from public.wall_signage_items x where x.id = p_item_id and x.wall_id = w.id
  ) then
    raise exception 'That piece is not on this wall' using errcode = '23514';
  end if;
  update public.wall_files set signage_item_id = p_item_id where doc_id = f.doc_id;
  -- On a piece it is shown on the piece, and is in no folder of the drawer.
  if p_item_id is not null then
    update public.wall_documents set folder_id = null where id = f.doc_id;
  end if;
end;
$function$
;

-- ── What a round of approval keeps ───────────────────────────────────────────

-- Each rendering as it was sent, now with WHERE it was ("Lobby / Option A").

CREATE OR REPLACE FUNCTION private.wall_renderings_sent(p_wall uuid, p_asof timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'file_id', x.id, 'doc_id', x.doc_id, 'version_no', x.version_no, 'file_name', x.file_name,
           'path', private.wall_folder_path(x.folder_id))
           order by x.first_at, x.doc_id), '[]'::jsonb)
  from (
    select distinct on (f.doc_id) f.id, f.doc_id, f.version_no, f.file_name,
           (select d.folder_id from public.wall_documents d where d.id = f.doc_id) as folder_id,
           min(f.created_at) over (partition by f.doc_id) as first_at
      from public.wall_files f
     where f.wall_id = p_wall and f.kind = 'rendering'
       and (p_asof is null or f.created_at <= p_asof)
     order by f.doc_id, f.version_no desc
  ) x;
$function$
;

-- ── What the page is handed ──────────────────────────────────────────────────

-- Each file with the folder its document is in, and the folders themselves.

CREATE OR REPLACE FUNCTION public.wall_detail(p_wall_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      'request_notes', w.request_notes,
      'owner_id', w.owner_id,
      'print_order_no', w.print_order_no, 'print_expected_on', w.print_expected_on,
      'production_notes', w.production_notes,
      'contact_name', w.contact_name, 'contact_phone', w.contact_phone,
      'contact_email', w.contact_email, 'store_street', w.store_street,
      'store_city', w.store_city, 'store_state', w.store_state, 'store_zip', w.store_zip,
      'account_id', a.id, 'account_name', a.name, 'account_address', a.address,
      'account_city', a.city, 'account_state', a.state,
      'parent_name', p.name, 'region', t.name),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object(
               'step_no', s.step_no, 'status', s.status,
               -- Who is with the step, oldest first, and whether each was told.
               'people', coalesce((
                 select jsonb_agg(jsonb_build_object('id', sp.membership_id,
                                                     'told', sp.told_at is not null)
                                  order by sp.added_at, sp.membership_id)
                   from public.wall_step_people sp
                  where sp.wall_id = s.wall_id and sp.step_no = s.step_no
                    and sp.removed_at is null), '[]'::jsonb),
               -- Off the step now, but told when they were on it: put back, they
               -- are not told again, and the confirmation can say so.
               'told_before', coalesce((
                 select jsonb_agg(sp.membership_id order by sp.membership_id)
                   from public.wall_step_people sp
                  where sp.wall_id = s.wall_id and sp.step_no = s.step_no
                    and sp.removed_at is not null and sp.told_at is not null), '[]'::jsonb),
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
               'surface_id', f.surface_id, 'signage_item_id', f.signage_item_id,
               'file_name', f.file_name, 'mime_type', f.mime_type,
               'size_bytes', f.size_bytes, 'storage_path', f.storage_path,
               'view_path', f.view_path, 'thumb_path', f.thumb_path,
               'width_px', f.width_px, 'height_px', f.height_px,
               'created_by', f.created_by, 'created_at', f.created_at,
               'folder_id', (select d.folder_id from public.wall_documents d where d.id = f.doc_id))
             order by f.created_at, f.id)
      from public.wall_files f where f.wall_id = w.id), '[]'::jsonb),
    -- The folders of every drawer; the page puts the tree together.
    'folders', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', fo.id, 'kind', fo.kind, 'parent_id', fo.parent_id, 'name', fo.name,
               'created_by', fo.created_by, 'created_at', fo.created_at)
             order by fo.created_at, fo.id)
      from public.wall_folders fo where fo.wall_id = w.id), '[]'::jsonb),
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
                                'notes', i.notes,
                                'updated_by', i.updated_by, 'updated_at', i.updated_at)
      from public.wall_installations i where i.wall_id = w.id),
    'takeoff', jsonb_build_object(
      'status', w.takeoff_status, 'status_at', w.takeoff_status_at,
      'status_by', w.takeoff_status_by, 'status_note', w.takeoff_status_note,
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', l.id, 'position', l.position, 'action', l.action, 'label', l.label,
                 'member_id', l.member_id, 'checked_at', l.checked_at,
                 'checked_by', l.checked_by, 'checked_name', l.checked_name)
               order by l.position, l.created_at)
        from public.wall_takeoff_lines l where l.wall_id = w.id), '[]'::jsonb)),
    -- Null until somebody writes something of the delivery.
    'delivery', (
      select (to_jsonb(d) - 'wall_id' - 'org_id' - 'created_at')
             || jsonb_build_object('distributor', private.wall_branch_label(d.distributor_branch_id))
      from public.wall_deliveries d where d.wall_id = w.id),
    -- The rounds of approval, oldest first: what was sent, what the dealer answered.
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'round_no', r.round_no, 'sent_at', r.sent_at, 'sent_by', r.sent_by,
               'files', r.files, 'answer', r.answer, 'answered_at', r.answered_at,
               'answered_by', r.answered_by, 'words', r.words, 'brought_over', r.brought_over)
             order by r.round_no)
      from public.wall_approval_rounds r where r.wall_id = w.id), '[]'::jsonb),
    'signage', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', i.id, 'position', i.position, 'store_label', i.store_label,
               'render_no', i.render_no, 'type_id', i.type_id, 'type', ty.name,
               'width_in', i.width_in, 'height_in', i.height_in, 'content', i.content,
               'arrival', i.arrival, 'quantity', i.quantity,
               'created_by', i.created_by, 'created_at', i.created_at)
             order by i.position, i.created_at)
      from public.wall_signage_items i
      left join public.wall_signage_types ty on ty.id = i.type_id
      where i.wall_id = w.id), '[]'::jsonb))
  into v
  from public.walls w
  join public.accounts a on a.id = w.account_id
  left join public.accounts p on p.id = a.parent_account_id
  left join public.territories t on t.id = a.territory_id
  where w.id = p_wall_id and w.org_id = private.jwt_org_id();
  return v;
end;
$function$
;


-- ── The bucket takes a file with no type of its own ──────────────────────────

-- A .dwg or a .skp reaches the browser with no type, so it is stored as
-- "application/octet-stream" (and handed back as a download, never shown).
-- Which of them a drawer takes is wall_file_add's to say, by the extension.
update storage.buckets
   set allowed_mime_types = allowed_mime_types || array['application/octet-stream']
 where id = 'walls' and not ('application/octet-stream' = any (allowed_mime_types));

-- ── Who may call what ────────────────────────────────────────────────────────

revoke all on function
  private.wall_work_exts(), private.wall_folder_name(text), private.wall_folder_path(uuid),
  private.wall_folder_depth(uuid), private.wall_drawer_open(uuid, text),
  private.wall_folder_place(uuid, text, uuid)
  from public, anon, authenticated;
revoke all on function
  public.wall_folder_create(uuid, text, uuid, text),
  public.wall_folder_ensure(uuid, text, uuid, text[]),
  public.wall_folder_rename(uuid, text),
  public.wall_folder_move(uuid, text, uuid[], uuid[], uuid),
  public.wall_folder_remove(uuid),
  public.wall_file_add(uuid, uuid, text, uuid, text, text, bigint, text, boolean, int, int, uuid, uuid)
  from public, anon;
grant execute on function
  public.wall_folder_create(uuid, text, uuid, text),
  public.wall_folder_ensure(uuid, text, uuid, text[]),
  public.wall_folder_rename(uuid, text),
  public.wall_folder_move(uuid, text, uuid[], uuid[], uuid),
  public.wall_folder_remove(uuid),
  public.wall_file_add(uuid, uuid, text, uuid, text, text, bigint, text, boolean, int, int, uuid, uuid)
  to authenticated;
