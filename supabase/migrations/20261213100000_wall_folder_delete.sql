-- Display Walls — REMOVING A FOLDER REMOVES WHAT IS IN IT (Alex Mattos, 9 Dec 2026).
--
-- The day folders went live, taking a folder away moved what was in it up one
-- level: "nothing inside is ever removed with it". That was a call made here,
-- and the person who uses it said it is wrong: he had handed a folder to the
-- wrong drawer, removed it, and its five pictures stayed behind to be removed
-- one by one — "it ends up duplicating the file".
--
-- So a folder goes WITH everything in it: the folders inside it and every
-- document in them, every version. The screen asks first and says how much.
--
--   * WHO: whoever may remove each of those files (the rule of
--     wall_file_remove): the drawer's people and admins of the module any
--     folder; anybody else only one that holds nothing but what they added.
--   * It hands back the stored objects to take out of the bucket, as
--     wall_file_remove does for one file.
--   * ONE line in the history, with the names of what went.
--   * ONLY WHAT THE SCREEN SHOWED. The call says how many documents and how
--     many folders inside the screen counted when it asked. A page is read
--     when it opens; a colleague may have added to the folder since. If the
--     numbers are not the folder's by now, nothing is removed and the person
--     is told to look again: nobody removes what they were not told about,
--     and a folder that only LOOKED empty does not go at once.
--
-- A NEW function, not a new body for wall_folder_remove: a page opened before
-- this still says "its documents move up; nothing is removed with it" and
-- calls that one. It keeps doing what that page says. Nothing else changes.

-- (An earlier draft of this function took the folder alone; it never left the
-- development database.)
drop function if exists public.wall_folder_delete(uuid);

create or replace function public.wall_folder_delete(p_folder_id uuid, p_docs int, p_folders int)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  w         public.walls;
  fo        public.wall_folders;
  v_key     text;
  v_folders uuid[];
  v_docs    uuid[];
  v_files   uuid[];
  v_names   jsonb;
  v_paths   text[];
begin
  select * into fo from public.wall_folders
   where id = p_folder_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Folder not found' using errcode = '42501';
  end if;
  -- The project locked, the drawer one the caller may add to (and so organise).
  w := private.wall_drawer_open(fo.wall_id, fo.kind);
  -- Read again under the wall's lock: somebody may have removed or moved it.
  select * into fo from public.wall_folders where id = p_folder_id;
  if not found then
    raise exception 'Folder not found' using errcode = '42501';
  end if;
  v_key := private.wall_file_step_key(fo.kind);

  -- The folder and every folder under it.
  with recursive down as (
    select f.id, 1 as lvl from public.wall_folders f where f.id = fo.id
    union all
    select f.id, down.lvl + 1
      from public.wall_folders f join down on f.parent_id = down.id
     where down.lvl < 50
  )
  select array_agg(id) into v_folders from down;

  select coalesce(array_agg(d.id), '{}'::uuid[]) into v_docs
    from public.wall_documents d
   where d.wall_id = w.id and d.folder_id = any (v_folders);
  select coalesce(array_agg(f.id), '{}'::uuid[]) into v_files
    from public.wall_files f
   where f.wall_id = w.id and f.doc_id = any (v_docs);

  -- Every file in it must be the caller's to remove: the drawer's people and
  -- admins remove any, anybody else what they added themselves.
  if not private.wall_can_write_key(w.org_id, v_key) and exists (
    select 1 from public.wall_files f
     where f.id = any (v_files)
       and f.created_by is distinct from private.active_membership_id()
  ) then
    raise exception 'This folder holds files that others added: only the drawer''s team or an admin removes it'
      using errcode = '42501';
  end if;

  -- A folder holds documents of its own drawer, none shown on a surface or a
  -- sign piece. Nothing puts another kind there; if something ever did, it is
  -- not removed by this.
  if exists (
    select 1 from public.wall_files f
     where f.id = any (v_files)
       and (f.kind <> fo.kind or f.surface_id is not null or f.signage_item_id is not null)
  ) then
    raise exception 'This folder holds a document of another drawer: it is not removed' using errcode = '23514';
  end if;

  -- Only what the screen showed.
  if cardinality(v_docs) is distinct from p_docs
     or cardinality(v_folders) - 1 is distinct from p_folders then
    raise exception 'This folder changed since the page was read: look at it again' using errcode = '23514';
  end if;

  v_paths := private.wall_file_paths(v_files);
  -- The documents by the name each has now, for the history (the first forty).
  select coalesce(jsonb_agg(x.file_name order by x.file_name), '[]'::jsonb) into v_names
    from (
      select distinct on (f.doc_id) f.doc_id, f.file_name
        from public.wall_files f
       where f.id = any (v_files)
       order by f.doc_id, f.version_no desc
    ) x
   where x.doc_id = any (v_docs[1:40]);

  delete from public.wall_files where id = any (v_files);
  delete from public.wall_documents where id = any (v_docs);
  delete from public.wall_folders where id = any (v_folders);

  perform private.wall_log(w.id, private.wall_step_no(w.org_id, v_key), 'folder_deleted',
    jsonb_build_object('kind', fo.kind, 'name', fo.name, 'path', private.wall_folder_path(fo.parent_id),
                       'docs', cardinality(v_docs), 'folders', cardinality(v_folders) - 1,
                       'names', v_names));
  return v_paths;
end;
$$;

revoke all on function public.wall_folder_delete(uuid, int, int) from public, anon;
grant execute on function public.wall_folder_delete(uuid, int, int) to authenticated;
