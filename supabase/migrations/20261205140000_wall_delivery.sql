-- Display Walls: Shipping & Delivery keeps where the pallet goes.
--
-- The third part of "each step its own fields" (design of 2026-12-03). The
-- prototype's shipping tab, one row a wall:
--
--   to        recipient, street, city, state, ZIP
--   contact   name, phone, e-mail, receiving hours
--   freight   carrier, BOL number, tracking number, date shipped, delivery
--             date, special instructions
--   through   the distributor's BRANCH the pallet goes through
--
-- Written field by field by the Logistics team (or a module admin); every
-- change is a line in the history, from what to what. The two dates are
-- typed: the truck moves outside the system.
--
-- The distributor is a row of distributor_branches, picked from a list. The
-- list is "distributor · branch, city" and an id, nothing else, and it is
-- handed only to who may write this step. That is a deliberate, narrow
-- widening of what a person who sees only Display Walls can read: a name
-- list, no figures. Everyone in the module reads the name on the wall.
--
-- Nothing here blocks the step from being completed, and the shipping alert
-- is untouched.

create table public.wall_deliveries (
  wall_id         uuid primary key references public.walls (id) on delete cascade,
  org_id          uuid not null references public.organizations (id),
  recipient       text,
  street          text,
  city            text,
  state           text,
  zip             text,
  contact_name    text,
  contact_phone   text,
  contact_email   text,
  receiving_hours text,
  carrier         text,
  bol_number      text,
  tracking_number text,
  shipped_on      date,
  delivery_on     date,
  instructions    text,
  distributor_branch_id uuid references public.distributor_branches (id) on delete set null,
  updated_by      uuid references public.memberships (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger set_updated_at before update on public.wall_deliveries
  for each row execute function private.set_updated_at();
alter table public.wall_deliveries enable row level security;
create policy wall_deliveries_select on public.wall_deliveries
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));

-- "Hardwoods Inc · Stockton, Stockton": a branch as it reads.
create or replace function private.wall_branch_label(p_branch uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select a.name || ' · ' || b.name || coalesce(', ' || b.city, '')
  from public.distributor_branches b
  join public.accounts a on a.id = b.distributor_id
  where b.id = p_branch;
$$;

-- The branches to pick from: names only, and only for who may write the step.
create or replace function public.wall_distributor_branches()
returns table (id uuid, label text)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, private.wall_branch_label(b.id)
  from public.distributor_branches b
  where b.org_id = private.jwt_org_id()
    and private.wall_can_write_key(private.jwt_org_id(), 'shipping')
  order by 2;
$$;

create or replace function public.wall_delivery_set(p_wall_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  d        public.wall_deliveries;
  n        public.wall_deliveries;
  v_next   jsonb := '{}'::jsonb;
  v_fields jsonb := '{}'::jsonb;
  v_text   text;
  k        text;
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('recipient', 'street', 'city', 'state', 'zip',
                 'contact_name', 'contact_phone', 'contact_email', 'receiving_hours',
                 'carrier', 'bol_number', 'tracking_number',
                 'shipped_on', 'delivery_on', 'instructions', 'distributor_branch_id') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;
  if not private.wall_can_write_key(w.org_id, 'shipping') then
    raise exception 'Only the Logistics team or a Display Walls admin writes the delivery'
      using errcode = '42501';
  end if;

  select * into d from public.wall_deliveries where wall_id = w.id for update;

  for k in select jsonb_object_keys(p_patch) loop
    v_text := nullif(btrim(p_patch ->> k), '');
    if k in ('shipped_on', 'delivery_on') then
      begin
        v_next := v_next || jsonb_build_object(k, v_text::date);
      exception when others then
        raise exception 'That is not a day' using errcode = '23514';
      end;
    elsif k = 'distributor_branch_id' then
      if v_text is not null and not exists (
        select 1 from public.distributor_branches b
         where b.id::text = v_text and b.org_id = w.org_id
      ) then
        raise exception 'That branch is not one of this organisation''s' using errcode = '23514';
      end if;
      v_next := v_next || jsonb_build_object(k, v_text);
    else
      v_next := v_next || jsonb_build_object(k, v_text);
    end if;
  end loop;
  n := jsonb_populate_record(d, v_next);

  foreach k in array array['recipient', 'street', 'city', 'state', 'zip', 'contact_name', 'contact_phone', 'contact_email',
                           'receiving_hours', 'carrier', 'bol_number', 'tracking_number', 'shipped_on', 'delivery_on', 'instructions'] loop
    if (to_jsonb(d) -> k) is distinct from (to_jsonb(n) -> k) then
      v_fields := v_fields || jsonb_build_object(
        k, jsonb_build_object('from', to_jsonb(d) -> k, 'to', to_jsonb(n) -> k));
    end if;
  end loop;
  -- The branch goes into the history by its name: an id says nothing a year on.
  if d.distributor_branch_id is distinct from n.distributor_branch_id then
    v_fields := v_fields || jsonb_build_object('distributor', jsonb_build_object(
      'from', private.wall_branch_label(d.distributor_branch_id),
      'to', private.wall_branch_label(n.distributor_branch_id)));
  end if;
  if v_fields = '{}'::jsonb then
    return;
  end if;

  insert into public.wall_deliveries
    (wall_id, org_id, recipient, street, city, state, zip, contact_name,
     contact_phone, contact_email, receiving_hours, carrier, bol_number, tracking_number,
     shipped_on, delivery_on, instructions, distributor_branch_id, updated_by)
  values
    (w.id, w.org_id, n.recipient, n.street, n.city, n.state, n.zip, n.contact_name,
     n.contact_phone, n.contact_email, n.receiving_hours, n.carrier, n.bol_number, n.tracking_number,
     n.shipped_on, n.delivery_on, n.instructions, n.distributor_branch_id,
     private.active_membership_id())
  on conflict (wall_id) do update set
    recipient = excluded.recipient,
    street = excluded.street,
    city = excluded.city,
    state = excluded.state,
    zip = excluded.zip,
    contact_name = excluded.contact_name,
    contact_phone = excluded.contact_phone,
    contact_email = excluded.contact_email,
    receiving_hours = excluded.receiving_hours,
    carrier = excluded.carrier,
    bol_number = excluded.bol_number,
    tracking_number = excluded.tracking_number,
    shipped_on = excluded.shipped_on,
    delivery_on = excluded.delivery_on,
    instructions = excluded.instructions,
    distributor_branch_id = excluded.distributor_branch_id,
    updated_by = excluded.updated_by;

  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'shipping'), 'delivery_changed',
    jsonb_build_object('fields', v_fields));
end;
$$;

revoke all on function private.wall_branch_label(uuid) from public, anon, authenticated;
revoke all on function
  public.wall_delivery_set(uuid, jsonb), public.wall_distributor_branches()
  from public, anon;
grant execute on function
  public.wall_delivery_set(uuid, jsonb), public.wall_distributor_branches()
  to authenticated;

-- ── One wall, now with its delivery ──────────────────────────────────────────
-- The function of 20261205130000 with the delivery added.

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
      from public.wall_deliveries d where d.wall_id = w.id))
  into v
  from public.walls w
  join public.accounts a on a.id = w.account_id
  left join public.accounts p on p.id = a.parent_account_id
  left join public.territories t on t.id = a.territory_id
  where w.id = p_wall_id and w.org_id = private.jwt_org_id();
  return v;
end;
$$;
