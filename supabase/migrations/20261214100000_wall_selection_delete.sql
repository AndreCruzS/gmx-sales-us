-- Display Walls — REMOVING WHAT IS TICKED (Andre, 9 Dec 2026).
--
-- Alex removed a folder and was left with five pictures to remove one at a
-- time: open, Remove, Yes, five times. A drawer's Select mode already moves
-- and downloads several things at once; it now removes them too.
--
-- What is ticked is documents and folders of ONE drawer. A ticked document
-- goes with every version; a ticked folder goes with the folders inside it
-- and every document in them (as wall_folder_delete does for one folder).
--
--   * WHO: whoever may remove each of the files — the drawer's people and
--     admins of the module any, anybody else only what they added.
--   * ONLY WHAT THE SCREEN SHOWED. The call says how many documents and how
--     many folders go in all. A page is read when it opens; if what is ticked
--     is something else by now (a colleague added to a ticked folder, or one
--     of the ticked things is gone), NOTHING is removed and the person is
--     told to look again.
--   * ONLY THIS DRAWER. Every ticked id must be a document or a folder of the
--     project and drawer named; a document of another drawer, on a surface or
--     on a sign piece counts as "not what the screen showed".
--   * ONE line in the history, with the names of what went and the place.
--
-- Additive: one new function. Nothing that exists changes.

create or replace function public.wall_selection_delete(
  p_wall_id uuid, p_kind text, p_doc_ids uuid[], p_folder_ids uuid[], p_docs int, p_folders int)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  w              public.walls;
  v_key          text;
  v_pick_docs    uuid[];
  v_pick_folders uuid[];
  v_top_docs     uuid[];
  v_top_folders  uuid[];
  v_folders      uuid[];
  v_docs         uuid[];
  v_files        uuid[];
  v_from         uuid;
  v_names        jsonb;
  v_paths        text[];
begin
  -- The project locked, the drawer one the caller may add to (and so organise).
  w := private.wall_drawer_open(p_wall_id, p_kind);
  v_key := private.wall_file_step_key(p_kind);

  v_pick_docs := array(select distinct x from unnest(coalesce(p_doc_ids, '{}'::uuid[])) x where x is not null);
  v_pick_folders := array(select distinct x from unnest(coalesce(p_folder_ids, '{}'::uuid[])) x where x is not null);
  if cardinality(v_pick_docs) + cardinality(v_pick_folders) = 0 then
    raise exception 'Nothing is ticked' using errcode = '23514';
  end if;

  -- The ticked documents that ARE documents of this project and drawer: every
  -- version of this kind, none on a surface or a sign piece.
  v_top_docs := array(
    select d.id from public.wall_documents d
     where d.wall_id = w.id and d.id = any (v_pick_docs)
       and exists (select 1 from public.wall_files f where f.doc_id = d.id)
       and not exists (
         select 1 from public.wall_files f
          where f.doc_id = d.id
            and (f.wall_id <> w.id or f.kind <> p_kind
                 or f.surface_id is not null or f.signage_item_id is not null)));
  -- The ticked folders that are folders of this project and drawer.
  v_top_folders := array(
    select f.id from public.wall_folders f
     where f.wall_id = w.id and f.kind = p_kind and f.id = any (v_pick_folders));
  if cardinality(v_top_docs) <> cardinality(v_pick_docs)
     or cardinality(v_top_folders) <> cardinality(v_pick_folders) then
    raise exception 'What is ticked changed since the page was read: look at it again' using errcode = '23514';
  end if;

  -- The ticked folders and every folder under them.
  with recursive down as (
    select f.id, 1 as lvl from public.wall_folders f where f.id = any (v_top_folders)
    union all
    select f.id, down.lvl + 1
      from public.wall_folders f join down on f.parent_id = down.id
     where down.lvl < 50
  )
  select coalesce(array_agg(distinct id), '{}'::uuid[]) into v_folders from down;

  -- Everything that goes: the ticked documents, and the ones in those folders.
  select coalesce(array_agg(distinct d.id), '{}'::uuid[]) into v_docs
    from public.wall_documents d
   where d.wall_id = w.id
     and (d.id = any (v_top_docs) or d.folder_id = any (v_folders));
  select coalesce(array_agg(f.id), '{}'::uuid[]) into v_files
    from public.wall_files f
   where f.wall_id = w.id and f.doc_id = any (v_docs);

  -- Every file must be the caller's to remove.
  if not private.wall_can_write_key(w.org_id, v_key) and exists (
    select 1 from public.wall_files f
     where f.id = any (v_files)
       and f.created_by is distinct from private.active_membership_id()
  ) then
    raise exception 'Some of what is ticked was added by others: only the drawer''s team or an admin removes it'
      using errcode = '42501';
  end if;

  -- A folder holds documents of its own drawer. If something ever put another
  -- kind there, it is not removed by this.
  if exists (
    select 1 from public.wall_files f
     where f.id = any (v_files)
       and (f.kind <> p_kind or f.surface_id is not null or f.signage_item_id is not null)
  ) then
    raise exception 'What is ticked holds a document of another drawer: it is not removed' using errcode = '23514';
  end if;

  -- Only what the screen showed.
  if cardinality(v_docs) is distinct from p_docs
     or cardinality(v_folders) is distinct from p_folders then
    raise exception 'What is ticked changed since the page was read: look at it again' using errcode = '23514';
  end if;

  -- Where it all was: the place the ticking was done in.
  if cardinality(v_top_docs) > 0 then
    select d.folder_id into v_from from public.wall_documents d where d.id = v_top_docs[1];
  else
    select f.parent_id into v_from from public.wall_folders f where f.id = v_top_folders[1];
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

  perform private.wall_log(w.id, private.wall_step_no(w.org_id, v_key), 'selection_removed',
    jsonb_build_object('kind', p_kind, 'path', private.wall_folder_path(v_from),
                       'docs', cardinality(v_docs), 'folders', cardinality(v_folders),
                       'names', v_names));
  return v_paths;
end;
$$;

revoke all on function public.wall_selection_delete(uuid, text, uuid[], uuid[], int, int) from public, anon;
grant execute on function public.wall_selection_delete(uuid, text, uuid[], uuid[], int, int) to authenticated;
