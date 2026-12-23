-- Display Walls — THE SIGN CHECKLIST (Andre with Gabriela Traya, Marketing,
-- 23 Dec 2026).
--
-- Marketing kept, outside the module, a checklist of every sign a project
-- orders from the printer: the metal plaques (collection, species, profile,
-- coating, texture, how many) and the signs made for the store (what they
-- say, their size, how many). Everybody signed it, and only then was anything
-- ordered. That list now lives here, and it is THE SAME LIST as step 6's sign
-- pieces: one row a sign, built and signed on Marketing's step, ordered and
-- followed on Plaques & Signage.
--
--   * A PIECE says what plaque it is: plaque_species, plaque_profile,
--     plaque_coating, plaque_texture. `said` keeps the take-off's own words
--     for it, `needs_check` that the reading was a guess, `source` whether a
--     person wrote the row or the take-off was read, `art_file_id` the file
--     Design made for it.
--   * Marketing's team writes the pieces too, not only Signage's.
--   * THE LOCK. The lines everybody signs are the take-off's approval lines
--     (they were written from this very checklist). When the last of them is
--     signed and the project has signs listed, the list LOCKS: nothing is
--     added, removed or changed but where a piece stands on its way (arrival,
--     the store's label, the rendering). A signature taken back, a line added
--     or the take-off set back to Revising opens it again. A project signed
--     before today is not locked by this: nothing was listed when it was.
--   * wall_signs_read writes what the screen read from the take-off's own
--     "Sign / Size" table, in one go and one line of history.

alter table public.wall_signage_items
  add column plaque_species text check (plaque_species is null or length(btrim(plaque_species)) between 1 and 80),
  add column plaque_profile text check (plaque_profile is null or length(btrim(plaque_profile)) between 1 and 80),
  add column plaque_coating text check (plaque_coating is null or length(btrim(plaque_coating)) between 1 and 80),
  add column plaque_texture text check (plaque_texture is null or length(btrim(plaque_texture)) between 1 and 80),
  add column said           text check (said is null or length(said) <= 300),
  add column needs_check    boolean not null default false,
  add column source         text not null default 'hand' check (source in ('hand', 'takeoff')),
  add column art_file_id    uuid references public.wall_files (id) on delete set null;

alter table public.walls
  add column signs_locked_at timestamptz,
  add column signs_locked_by uuid references public.memberships (id);

-- What a plaque is called in the history when the store gave it no label.
create or replace function private.wall_plaque_name(i public.wall_signage_items)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(concat_ws(' · ', i.plaque_species, i.plaque_profile,
                          nullif(i.plaque_coating, 'None'), nullif(i.plaque_texture, 'None')), '');
$$;
revoke all on function private.wall_plaque_name(public.wall_signage_items) from public, anon, authenticated;

-- ── The lock follows the signatures ──────────────────────────────────────────
create or replace function private.wall_signs_lock_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wall  uuid := coalesce(new.wall_id, old.wall_id);
  w       public.walls;
  v_lines int;
  v_open  int;
  v_signs int;
begin
  select * into w from public.walls where id = v_wall;
  if not found then
    return null;  -- the project itself is going
  end if;
  select count(*), count(*) filter (where l.checked_at is null)
    into v_lines, v_open
    from public.wall_takeoff_lines l where l.wall_id = v_wall;
  if v_lines > 0 and v_open = 0 then
    if w.signs_locked_at is null then
      select count(*) into v_signs from public.wall_signage_items i where i.wall_id = v_wall;
      if v_signs > 0 then
        update public.walls
           set signs_locked_at = now(), signs_locked_by = private.active_membership_id()
         where id = v_wall;
        perform private.wall_log(v_wall, private.wall_step_no(w.org_id, 'marketing'), 'signs_locked',
          jsonb_build_object('signs', v_signs));
      end if;
    end if;
  elsif w.signs_locked_at is not null then
    update public.walls set signs_locked_at = null, signs_locked_by = null where id = v_wall;
    perform private.wall_log(v_wall, private.wall_step_no(w.org_id, 'marketing'), 'signs_unlocked', '{}'::jsonb);
  end if;
  return null;
end;
$$;
revoke all on function private.wall_signs_lock_sync() from public, anon, authenticated;

create trigger wall_signs_lock_sync
  after insert or delete or update of checked_at on public.wall_takeoff_lines
  for each row execute function private.wall_signs_lock_sync();

-- What a locked list answers.
create or replace function private.wall_signs_open(w public.walls)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if w.signs_locked_at is not null then
    raise exception 'The sign checklist is signed and locked. Take a signature back to change a sign.'
      using errcode = '55006';
  end if;
end;
$$;
revoke all on function private.wall_signs_open(public.walls) from public, anon, authenticated;

-- ── A piece is written: by Marketing too, with what plaque it is, unless the list is locked ──
CREATE OR REPLACE FUNCTION public.wall_signage_save(p_wall_id uuid, p_item_id uuid, p_patch jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
                 'arrival', 'quantity', 'plaque_species', 'plaque_profile', 'plaque_coating',
                 'plaque_texture', 'said', 'needs_check', 'art_file_id') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;
  if not (private.wall_can_write_key(w.org_id, 'signage')
          or private.wall_can_write_key(w.org_id, 'marketing')) then
    raise exception 'Only Marketing, the Signage team or a Display Walls admin writes the pieces'
      using errcode = '42501';
  end if;
  v_step := private.wall_step_no(w.org_id, 'signage');
  -- A signed list is locked: only where a piece stands on its way still changes.
  if p_item_id is null or exists (
       select 1 from jsonb_object_keys(p_patch) x where x not in ('arrival', 'store_label', 'render_no')) then
    perform private.wall_signs_open(w);
  end if;

  if p_item_id is not null then
    select * into i from public.wall_signage_items
     where id = p_item_id and wall_id = w.id
       for update;
    if not found then
      raise exception 'That piece is not on this wall' using errcode = '23514';
    end if;
  end if;
  n := i;
  foreach k in array array['store_label', 'render_no', 'content', 'plaque_species', 'plaque_profile',
                           'plaque_coating', 'plaque_texture', 'said'] loop
    if p_patch ? k then
      n := jsonb_populate_record(n, jsonb_build_object(k, nullif(btrim(p_patch ->> k), '')));
    end if;
  end loop;
  -- A reading that was a guess is marked; whoever looks at it clears the mark.
  if p_patch ? 'needs_check' then
    n.needs_check := coalesce((p_patch ->> 'needs_check')::boolean, false);
  end if;
  n.needs_check := coalesce(n.needs_check, false);
  n.source := coalesce(n.source, 'hand');
  -- The file Design made for it: one of this project's own.
  if p_patch ? 'art_file_id' then
    n.art_file_id := nullif(btrim(p_patch ->> 'art_file_id'), '')::uuid;
    if n.art_file_id is not null and not exists (
         select 1 from public.wall_files f where f.id = n.art_file_id and f.wall_id = w.id) then
      raise exception 'That file is not on this wall' using errcode = '23514';
    end if;
  end if;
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
  -- How many of it: a whole number from 1; emptied, it is one again.
  if p_patch ? 'quantity' then
    v_txt := nullif(btrim(p_patch ->> 'quantity'), '');
    if v_txt is not null and v_txt !~ '^[0-9]{1,4}$' then
      raise exception 'A quantity is a whole number from 1 to 9999' using errcode = '23514';
    end if;
    n.quantity := coalesce(v_txt::int, 1);
    if n.quantity < 1 then
      raise exception 'A quantity is a whole number from 1 to 9999' using errcode = '23514';
    end if;
  end if;
  n.quantity := coalesce(n.quantity, 1);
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
       arrival, quantity, plaque_species, plaque_profile, plaque_coating, plaque_texture, said,
       needs_check, source, art_file_id, created_by)
    values (w.org_id, w.id,
            (select coalesce(max(x.position), 0) + 1 from public.wall_signage_items x where x.wall_id = w.id),
            n.store_label, n.render_no, n.type_id, n.width_in, n.height_in, n.content, n.arrival,
            n.quantity, n.plaque_species, n.plaque_profile, n.plaque_coating, n.plaque_texture, n.said,
            n.needs_check, n.source, n.art_file_id, private.active_membership_id())
    returning id, position into n.id, n.position;
    perform private.wall_log(w.id, v_step, 'signage_added', jsonb_build_object(
      'item_id', n.id, 'label', coalesce(n.store_label, private.wall_plaque_name(n)), 'type', v_type,
      'position', n.position));
    return n.id;
  end if;

  select t.name into v_was from public.wall_signage_types t where t.id = i.type_id;
  foreach k in array array['store_label', 'render_no', 'width_in', 'height_in', 'content', 'arrival',
                             'quantity', 'plaque_species', 'plaque_profile', 'plaque_coating',
                             'plaque_texture', 'needs_check', 'art_file_id'] loop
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
         width_in = n.width_in, height_in = n.height_in, content = n.content, arrival = n.arrival,
         quantity = n.quantity, plaque_species = n.plaque_species, plaque_profile = n.plaque_profile,
         plaque_coating = n.plaque_coating, plaque_texture = n.plaque_texture, said = n.said,
         needs_check = n.needs_check, art_file_id = n.art_file_id
   where id = i.id;
  -- Named as it was before the change, so the line in the history can be found.
  perform private.wall_log(w.id, v_step, 'signage_changed', jsonb_build_object(
    'item_id', i.id, 'label', coalesce(i.store_label, private.wall_plaque_name(i)), 'type', v_was,
    'position', i.position, 'fields', v_fields));
  return i.id;
end;
$function$;

-- ── A piece is removed: the same two rules ──
CREATE OR REPLACE FUNCTION public.wall_signage_remove(p_item_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if not (private.wall_can_write_key(w.org_id, 'signage')
          or private.wall_can_write_key(w.org_id, 'marketing')) then
    raise exception 'Only Marketing, the Signage team or a Display Walls admin writes the pieces'
      using errcode = '42501';
  end if;
  perform private.wall_signs_open(w);
  select t.name into v_type from public.wall_signage_types t where t.id = i.type_id;
  select count(distinct f.doc_id) into v_art from public.wall_files f where f.signage_item_id = i.id;
  delete from public.wall_signage_items where id = i.id;  -- its artwork goes back to the drawer
  if not found then
    raise exception 'Piece not found' using errcode = '42501';
  end if;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'signage'), 'signage_removed',
    jsonb_build_object('label', coalesce(i.store_label, private.wall_plaque_name(i)), 'type', v_type,
                       'position', i.position,
                       'artwork', v_art));
end;
$function$;

-- ── What the take-off says, written in one go ────────────────────────────────
-- The screen reads the take-off's "Sign / Size" table (takeoff-read.ts) and
-- hands the rows over: each a plaque (species, profile, coating, texture) or a
-- sign (what it says, its size), how many, the take-off's own words, and
-- whether the reading was a guess. Nothing is read into a locked list.
create or replace function public.wall_signs_read(p_wall_id uuid, p_rows jsonb, p_file text default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  r        jsonb;
  v_pos    int;
  v_metal  uuid;
  v_n      int := 0;
  v_plaque int := 0;
  v_qty    int;
  v_w      numeric;
  v_h      numeric;
  v_txt    text;
  v_isp    boolean;
begin
  w := private.wall_open_for_write(p_wall_id);
  if not (private.wall_can_write_key(w.org_id, 'signage')
          or private.wall_can_write_key(w.org_id, 'marketing')) then
    raise exception 'Only Marketing, the Signage team or a Display Walls admin writes the pieces'
      using errcode = '42501';
  end if;
  perform private.wall_signs_open(w);
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'Nothing was read' using errcode = '23514';
  end if;
  if jsonb_array_length(p_rows) > 200 then
    raise exception 'That is more signs than one take-off holds' using errcode = '23514';
  end if;
  select t.id into v_metal from public.wall_signage_types t
   where t.org_id = w.org_id and t.name = 'Metal Plaque';
  select coalesce(max(x.position), 0) into v_pos from public.wall_signage_items x where x.wall_id = w.id;

  for r in select * from jsonb_array_elements(p_rows) loop
    if jsonb_typeof(r) <> 'object' then
      raise exception 'A sign is not read like that' using errcode = '23514';
    end if;
    v_isp := nullif(btrim(r ->> 'plaque_species'), '') is not null;
    v_txt := nullif(btrim(r ->> 'quantity'), '');
    if v_txt is not null and v_txt !~ '^[0-9]{1,4}$' then
      raise exception 'A quantity is a whole number from 1 to 9999' using errcode = '23514';
    end if;
    v_qty := greatest(coalesce(v_txt::int, 1), 1);
    v_w := null;
    v_h := null;
    v_txt := nullif(btrim(r ->> 'width_in'), '');
    if v_txt is not null then
      if v_txt !~ '^[0-9]{0,5}[.]?[0-9]{1,6}$' or round(v_txt::numeric, 2) <= 0 then
        raise exception 'A measure is a number of inches above zero' using errcode = '23514';
      end if;
      v_w := round(v_txt::numeric, 2);
    end if;
    v_txt := nullif(btrim(r ->> 'height_in'), '');
    if v_txt is not null then
      if v_txt !~ '^[0-9]{0,5}[.]?[0-9]{1,6}$' or round(v_txt::numeric, 2) <= 0 then
        raise exception 'A measure is a number of inches above zero' using errcode = '23514';
      end if;
      v_h := round(v_txt::numeric, 2);
    end if;
    v_pos := v_pos + 1;
    insert into public.wall_signage_items
      (org_id, wall_id, position, type_id, width_in, height_in, content, quantity,
       plaque_species, plaque_profile, plaque_coating, plaque_texture, said, needs_check, source,
       created_by)
    values
      (w.org_id, w.id, v_pos, case when v_isp then v_metal end, v_w, v_h,
       nullif(btrim(r ->> 'content'), ''), v_qty,
       nullif(btrim(r ->> 'plaque_species'), ''), nullif(btrim(r ->> 'plaque_profile'), ''),
       nullif(btrim(r ->> 'plaque_coating'), ''), nullif(btrim(r ->> 'plaque_texture'), ''),
       left(nullif(btrim(r ->> 'said'), ''), 300), coalesce((r ->> 'needs_check')::boolean, false),
       'takeoff', private.active_membership_id());
    v_n := v_n + 1;
    if v_isp then
      v_plaque := v_plaque + 1;
    end if;
  end loop;

  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'marketing'), 'signs_read',
    jsonb_build_object('count', v_n, 'plaques', v_plaque, 'signs', v_n - v_plaque,
                       'file', nullif(btrim(p_file), '')));
  return v_n;
end;
$$;
revoke all on function public.wall_signs_read(uuid, jsonb, text) from public, anon;
grant execute on function public.wall_signs_read(uuid, jsonb, text) to authenticated;

-- ── The project's detail says what plaque each piece is, and whether the list is locked ──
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
      'signs_locked_at', w.signs_locked_at, 'signs_locked_by', w.signs_locked_by,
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
               'due_date', s.due_date,
               'notes', s.notes, 'notes_by', s.notes_by, 'notes_at', s.notes_at)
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
               'approved_at', f.approved_at, 'approved_by', f.approved_by,
               'approved_name', f.approved_name,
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
               'plaque_species', i.plaque_species, 'plaque_profile', i.plaque_profile,
               'plaque_coating', i.plaque_coating, 'plaque_texture', i.plaque_texture,
               'said', i.said, 'needs_check', i.needs_check, 'source', i.source,
               'art_file_id', i.art_file_id,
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
$function$;
