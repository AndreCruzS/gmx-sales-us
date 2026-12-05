-- Display Walls: Plaques & Signage keeps the wall's pieces.
--
-- The last part of "each step its own fields" (design of 2026-12-03). A
-- wall's signs are PIECES, one row each, as the prototype's table had them:
--
--   store label      where in the store it goes, as the store calls it
--   render number    the rendering that shows it
--   type             one of the organisation's kinds of piece (a table, seeded
--                    with the prototype's six)
--   size             TWO MEASURES, never one text: width_in and height_in,
--                    inches to two decimals, exactly as a surface's measures
--                    are kept (20261203100000). The prototype had one text
--                    ("20ft x 1ft 2,9375in"), which each person wrote their
--                    own way and nothing could compare. The page reads what
--                    is typed off the tape (240, 20ft, 1' 2.94") into inches.
--   content & specs  what it says
--   arrival          in production · not arrived · arrived · arrived with
--                    error · shipped to client. "Arrived" is arrival AT THE
--                    MIAMI WAREHOUSE from the printer, before the pallet
--                    ships; "shipped to client" is the piece leaving Miami.
--
-- The step's team (Marketing / Production) and module admins add, edit and
-- remove pieces; every change is a line in the history.
--
-- THE ARTWORK OF A PIECE. An artwork is a document of the step's Artwork
-- drawer (kind `signage_art`), as before. It can now be put ON a piece
-- (wall_files.signage_item_id): the whole document, its later versions with
-- it. Removing a piece does not remove its artwork — the documents go back to
-- the drawer — so a file is never lost with a row, and nothing in the bucket
-- is orphaned.
--
-- Nothing here blocks the step from being completed.

create table public.wall_signage_types (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations (id),
  name       text not null check (length(btrim(name)) > 0),
  sort       int  not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, name)
);

create table public.wall_signage_items (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations (id),
  wall_id     uuid not null references public.walls (id) on delete cascade,
  position    int  not null,
  store_label text,
  render_no   text,
  type_id     uuid references public.wall_signage_types (id),
  width_in    numeric(7,2) check (width_in  is null or width_in  > 0),
  height_in   numeric(7,2) check (height_in is null or height_in > 0),
  content     text,
  arrival     text not null default 'in_production'
              check (arrival in ('in_production', 'not_arrived', 'arrived',
                                 'arrived_with_error', 'shipped_to_client')),
  created_by  uuid references public.memberships (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index wall_signage_items_wall_idx on public.wall_signage_items (wall_id, position);

do $$
declare
  t text;
begin
  foreach t in array array['wall_signage_types', 'wall_signage_items']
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

-- An artwork may sit on a piece; nothing else does. The piece going takes the
-- tie with it, never the document.
alter table public.wall_files
  add column signage_item_id uuid references public.wall_signage_items (id) on delete set null,
  add constraint wall_files_signage_item_check
    check (signage_item_id is null or kind = 'signage_art');
create index wall_files_signage_item_idx on public.wall_files (signage_item_id)
  where signage_item_id is not null;

-- ── The kinds of piece: every organisation there is, and every one to come ───

create or replace function private.wall_signage_setup_org(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.wall_signage_types t where t.org_id = p_org) then
    return;
  end if;
  insert into public.wall_signage_types (org_id, name, sort)
  values
    (p_org, 'Metal Plaque',              1),
    (p_org, 'New Cutout Sign',           2),
    (p_org, 'Credit Card Material Sign', 3),
    (p_org, 'Header / Banner',           4),
    (p_org, 'Floor Sticker',             5),
    (p_org, 'QR / Spec Sign',            6);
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
  perform private.wall_signage_setup_org(new.id);
  return new;
end;
$$;

select private.wall_signage_setup_org(o.id) from public.organizations o;

-- ── A piece: add (no id) or change ───────────────────────────────────────────

create or replace function public.wall_signage_save(
  p_wall_id uuid, p_item_id uuid, p_patch jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  i        public.wall_signage_items;
  n        public.wall_signage_items;
  v_fields jsonb := '{}'::jsonb;
  v_step   int;
  v_type   text;
  v_was    text;
  v_txt    text;
  k        text;
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('store_label', 'render_no', 'type_id', 'width_in', 'height_in', 'content',
                 'arrival') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;
  if not private.wall_can_write_key(w.org_id, 'signage') then
    raise exception 'Only the Signage team or a Display Walls admin writes the pieces'
      using errcode = '42501';
  end if;
  v_step := private.wall_step_no(w.org_id, 'signage');

  if p_item_id is not null then
    select * into i from public.wall_signage_items
     where id = p_item_id and wall_id = w.id
       for update;
    if not found then
      raise exception 'That piece is not on this wall' using errcode = '23514';
    end if;
  end if;
  n := i;
  foreach k in array array['store_label', 'render_no', 'content'] loop
    if p_patch ? k then
      n := jsonb_populate_record(n, jsonb_build_object(k, nullif(btrim(p_patch ->> k), '')));
    end if;
  end loop;
  -- The size: two measures in inches, above zero, to two decimals.
  foreach k in array array['width_in', 'height_in'] loop
    if p_patch ? k then
      v_txt := nullif(btrim(p_patch ->> k), '');
      -- The shape first, on its own: the cast below must never see a text
      -- that is not a number.
      if v_txt is not null and v_txt !~ '^[0-9]{0,5}[.]?[0-9]{1,6}$' then
        raise exception 'A measure is a number of inches above zero' using errcode = '23514';
      end if;
      if round(v_txt::numeric, 2) <= 0 or round(v_txt::numeric, 2) > 99999.99 then
        raise exception 'A measure is a number of inches above zero' using errcode = '23514';
      end if;
      n := jsonb_populate_record(n, jsonb_build_object(k, round(v_txt::numeric, 2)));
    end if;
  end loop;
  if p_patch ? 'type_id' then
    n.type_id := nullif(btrim(p_patch ->> 'type_id'), '')::uuid;
  end if;
  if p_patch ? 'arrival' then
    n.arrival := p_patch ->> 'arrival';
  end if;
  n.arrival := coalesce(n.arrival, 'in_production');
  if n.arrival not in ('in_production', 'not_arrived', 'arrived', 'arrived_with_error',
                       'shipped_to_client') then
    raise exception 'Unknown arrival status' using errcode = '23514';
  end if;
  if n.type_id is not null then
    select t.name into v_type from public.wall_signage_types t
     where t.id = n.type_id and t.org_id = w.org_id;
    if not found then
      raise exception 'That kind of piece is not one of this organisation''s' using errcode = '23514';
    end if;
  end if;

  if p_item_id is null then
    insert into public.wall_signage_items
      (org_id, wall_id, position, store_label, render_no, type_id, width_in, height_in, content,
       arrival, created_by)
    values (w.org_id, w.id,
            (select coalesce(max(x.position), 0) + 1 from public.wall_signage_items x where x.wall_id = w.id),
            n.store_label, n.render_no, n.type_id, n.width_in, n.height_in, n.content, n.arrival,
            private.active_membership_id())
    returning id, position into n.id, n.position;
    perform private.wall_log(w.id, v_step, 'signage_added', jsonb_build_object(
      'item_id', n.id, 'label', n.store_label, 'type', v_type, 'position', n.position));
    return n.id;
  end if;

  select t.name into v_was from public.wall_signage_types t where t.id = i.type_id;
  foreach k in array array['store_label', 'render_no', 'width_in', 'height_in', 'content', 'arrival'] loop
    if (to_jsonb(i) -> k) is distinct from (to_jsonb(n) -> k) then
      v_fields := v_fields || jsonb_build_object(
        k, jsonb_build_object('from', to_jsonb(i) -> k, 'to', to_jsonb(n) -> k));
    end if;
  end loop;
  -- The kind goes into the history by its name.
  if i.type_id is distinct from n.type_id then
    v_fields := v_fields || jsonb_build_object('type', jsonb_build_object('from', v_was, 'to', v_type));
  end if;
  if v_fields = '{}'::jsonb then
    return i.id;
  end if;
  update public.wall_signage_items
     set store_label = n.store_label, render_no = n.render_no, type_id = n.type_id,
         width_in = n.width_in, height_in = n.height_in, content = n.content, arrival = n.arrival
   where id = i.id;
  -- Named as it was before the change, so the line in the history can be found.
  perform private.wall_log(w.id, v_step, 'signage_changed', jsonb_build_object(
    'item_id', i.id, 'label', i.store_label, 'type', v_was, 'position', i.position,
    'fields', v_fields));
  return i.id;
end;
$$;

create or replace function public.wall_signage_remove(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w      public.walls;
  i      public.wall_signage_items;
  v_type text;
  v_art  int;
begin
  select * into i from public.wall_signage_items
   where id = p_item_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Piece not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_write(i.wall_id);
  if not private.wall_can_write_key(w.org_id, 'signage') then
    raise exception 'Only the Signage team or a Display Walls admin writes the pieces'
      using errcode = '42501';
  end if;
  select t.name into v_type from public.wall_signage_types t where t.id = i.type_id;
  select count(distinct f.doc_id) into v_art from public.wall_files f where f.signage_item_id = i.id;
  delete from public.wall_signage_items where id = i.id;  -- its artwork goes back to the drawer
  if not found then
    raise exception 'Piece not found' using errcode = '42501';
  end if;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'signage'), 'signage_removed',
    jsonb_build_object('label', i.store_label, 'type', v_type, 'position', i.position,
                       'artwork', v_art));
end;
$$;

-- An artwork goes on a piece, moves to another, or comes off (null): the whole
-- document, named by any of its versions.
create or replace function public.wall_signage_file_link(p_file_id uuid, p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
end;
$$;

-- ── Adding a document: a new version stays on its piece ──────────────────────
-- The function of 20261203120000 with one thing added.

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
  v_item    uuid;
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
    (id, org_id, wall_id, kind, surface_id, signage_item_id, doc_id, version_no, storage_path, view_path,
     thumb_path, file_name, mime_type, size_bytes, width_px, height_px, created_by)
  values
    (p_id, w.org_id, w.id, p_kind, v_surface, v_item, v_doc, v_version, v_path, v_view,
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

revoke all on function private.wall_signage_setup_org(uuid), private.wall_setup_new_org()
  from public, anon, authenticated;
revoke all on function
  public.wall_signage_save(uuid, uuid, jsonb), public.wall_signage_remove(uuid),
  public.wall_signage_file_link(uuid, uuid)
  from public, anon;
grant execute on function
  public.wall_signage_save(uuid, uuid, jsonb), public.wall_signage_remove(uuid),
  public.wall_signage_file_link(uuid, uuid)
  to authenticated;

-- ── One wall, now with its pieces ────────────────────────────────────────────
-- The function of 20261205140000 with the pieces added, and each document's
-- piece.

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
               'surface_id', f.surface_id, 'signage_item_id', f.signage_item_id,
               'file_name', f.file_name, 'mime_type', f.mime_type,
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
        from public.wall_takeoff_lines l where l.wall_id = w.id), '[]'::jsonb)),
    -- Null until somebody writes something of the delivery.
    'delivery', (
      select (to_jsonb(d) - 'wall_id' - 'org_id' - 'created_at')
             || jsonb_build_object('distributor', private.wall_branch_label(d.distributor_branch_id))
      from public.wall_deliveries d where d.wall_id = w.id),
    'signage', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', i.id, 'position', i.position, 'store_label', i.store_label,
               'render_no', i.render_no, 'type_id', i.type_id, 'type', ty.name,
               'width_in', i.width_in, 'height_in', i.height_in, 'content', i.content,
               'arrival', i.arrival,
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
$$;
