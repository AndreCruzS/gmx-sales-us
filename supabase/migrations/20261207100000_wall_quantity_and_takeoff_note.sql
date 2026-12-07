-- Display Walls: how many of a piece, and a word on where the take-off stands.
--
-- Two things the prototype kept in free text and the module had no place for,
-- found when its step data was brought over (2026-12-07):
--
-- HOW MANY OF A PIECE. The prototype's sign table had no quantity either; the
-- team wrote it in a box of its own ("12" plaques, "16 MAXIMO SIGNAGE") beside
-- a list of four rows. Whoever produces the pieces has to know how many. A
-- piece now has a QUANTITY: a whole number from 1 to 9999, one unless somebody
-- says otherwise. It is written as the piece's other fields are
-- (wall_signage_save), by the same people, and a change is a line in the
-- history ("quantity 1 → 12").
--
-- A WORD ON WHERE THE TAKE-OFF STANDS. The approval lines are the house's
-- teams; nothing said "approved by the client", which is what the prototype
-- had written on one take-off. The status now carries an optional NOTE of up
-- to 500 characters, written by who may say the status (the Take-Off team or
-- a module admin). It belongs to the status it was written under: a take-off
-- that changes status loses it, and the history line of that change keeps
-- what it said.
--
-- Nothing here blocks a step from being completed.

alter table public.wall_signage_items
  add column quantity int not null default 1 check (quantity between 1 and 9999);

alter table public.walls
  add column takeoff_status_note text
    check (takeoff_status_note is null or char_length(takeoff_status_note) between 1 and 500);

-- What the import of the prototype's step data could only keep in its own
-- history record finds its field: the word written beside an approval.
update public.walls w
   set takeoff_status_note = left(btrim(e.params ->> 'approved_note'), 500)
  from public.wall_events e
 where e.wall_id = w.id
   and e.kind = 'steps_imported'
   and nullif(btrim(e.params ->> 'approved_note'), '') is not null
   and w.takeoff_status = 'approved'
   and w.takeoff_status_note is null;

-- ── The note ─────────────────────────────────────────────────────────────────

create or replace function public.wall_takeoff_note(p_wall_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w      public.walls;
  v_note text := nullif(btrim(p_note), '');
begin
  w := private.wall_open_for_write(p_wall_id);
  if not private.wall_can_write_key(w.org_id, 'takeoff') then
    raise exception 'Only the Take-Off team or a Display Walls admin writes a note on the take-off'
      using errcode = '42501';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'A note is 500 characters at most' using errcode = '23514';
  end if;
  if w.takeoff_status_note is not distinct from v_note then
    return;
  end if;
  update public.walls set takeoff_status_note = v_note where id = w.id;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'takeoff'), 'takeoff_note_set',
    jsonb_build_object('note', v_note, 'status', w.takeoff_status));
end;
$$;

revoke all on function public.wall_takeoff_note(uuid, text) from public, anon;
grant execute on function public.wall_takeoff_note(uuid, text) to authenticated;

-- ── The status: as it was (20261205130000), and the note goes with the status
--    it was written under ─────────────────────────────────────────────────────

create or replace function public.wall_takeoff_status(p_wall_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w         public.walls;
  v_cleared jsonb := '[]'::jsonb;
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_status is null or p_status not in ('revising', 'approved') then
    raise exception 'Unknown status' using errcode = '23514';
  end if;
  if not private.wall_can_write_key(w.org_id, 'takeoff') then
    raise exception 'Only the Take-Off team or a Display Walls admin says where the take-off stands'
      using errcode = '42501';
  end if;
  if w.takeoff_status = p_status then
    return;
  end if;

  if p_status = 'revising' then
    select coalesce(jsonb_agg(jsonb_build_object('label', l.label, 'by', l.checked_by)
                              order by l.position, l.created_at), '[]'::jsonb)
      into v_cleared
      from public.wall_takeoff_lines l
     where l.wall_id = w.id and l.checked_at is not null;
    update public.wall_takeoff_lines
       set checked_at = null, checked_by = null, checked_name = null
     where wall_id = w.id and checked_at is not null;
  end if;

  update public.walls
     set takeoff_status = p_status, takeoff_status_at = now(),
         takeoff_status_by = private.active_membership_id(),
         takeoff_status_note = null  -- a word on the status that was
   where id = w.id;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'takeoff'), 'takeoff_status_set',
    jsonb_build_object('from', w.takeoff_status, 'to', p_status, 'cleared', v_cleared)
      || case when w.takeoff_status_note is null then '{}'::jsonb
              else jsonb_build_object('note', w.takeoff_status_note) end);
end;
$$;

-- ── A piece: as it was (20261205150000), with its quantity ───────────────────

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
                 'arrival', 'quantity') then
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
       arrival, quantity, created_by)
    values (w.org_id, w.id,
            (select coalesce(max(x.position), 0) + 1 from public.wall_signage_items x where x.wall_id = w.id),
            n.store_label, n.render_no, n.type_id, n.width_in, n.height_in, n.content, n.arrival,
            n.quantity, private.active_membership_id())
    returning id, position into n.id, n.position;
    perform private.wall_log(w.id, v_step, 'signage_added', jsonb_build_object(
      'item_id', n.id, 'label', n.store_label, 'type', v_type, 'position', n.position));
    return n.id;
  end if;

  select t.name into v_was from public.wall_signage_types t where t.id = i.type_id;
  foreach k in array array['store_label', 'render_no', 'width_in', 'height_in', 'content', 'arrival',
                             'quantity'] loop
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
         quantity = n.quantity
   where id = i.id;
  -- Named as it was before the change, so the line in the history can be found.
  perform private.wall_log(w.id, v_step, 'signage_changed', jsonb_build_object(
    'item_id', i.id, 'label', i.store_label, 'type', v_was, 'position', i.position,
    'fields', v_fields));
  return i.id;
end;
$$;

-- ── One wall: as it was (20261205150000), with the note and the quantities ───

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
$$;
