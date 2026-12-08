-- Display Walls — the end of the line, as the team works it (meeting of 8 Dec
-- 2026; docs/superpowers/specs/2026-12-08-display-walls-flow-after-meeting-design.md,
-- "Delivery 2 — End of the line").
--
-- STEP 6 SAYS THE PRINT ORDER: the print shop's own number and the day it
-- promised the pieces. Without both the step is not completed — it is the one
-- rule in the module that blocks a completion — so Production is always handed
-- a project it can ask the printer about. (The expected delivery is NOT the
-- step's own "Deliver by": step 6 is done when the order is placed.)
--
-- PRODUCTION KEEPS A NOTE of what happened: where the wall wood came from,
-- what left Miami, what the store provides.
--
-- THE DELIVERY says what the freight cost and carries a link to follow it.
--
-- INSTALLATION IS OPTIONAL. It happens months later, or by the store's own
-- hands, out of the team's sight: a project is finished once every OTHER step
-- is closed, and a finished project stays open for Installation alone — its
-- day, its crew, its note, its photos, its people, its completion.

alter table public.walls
  add column print_order_no    text,
  add column print_expected_on date,
  add column production_notes  text;

alter table public.wall_deliveries
  add column freight_cost numeric(10, 2) check (freight_cost >= 0),
  add column tracking_url text check (tracking_url ~* '^https?://');

alter table public.wall_installations
  add column notes text;

-- The print order's own document: a drawer of step 6.
alter table public.wall_files drop constraint wall_files_kind_check;
alter table public.wall_files add constraint wall_files_kind_check check (kind = any (array[
  'surface_photo', 'drawing', 'rendering', 'final_rendering', 'before_photo', 'marketing',
  'final_marketing', 'takeoff', 'signage_art', 'print_order', 'shipping', 'during_photo',
  'completed_photo', 'additional']));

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
    when 'final_rendering' then 'renderings'
    when 'before_photo'    then 'renderings'
    when 'marketing'       then 'marketing'
    when 'final_marketing' then 'marketing'
    when 'takeoff'         then 'takeoff'
    when 'signage_art'     then 'signage'
    when 'print_order'     then 'signage'
    when 'shipping'        then 'shipping'
    when 'during_photo'    then 'installation'
    when 'completed_photo' then 'installation'
  end;
$$;

-- Finds the project for a write to ONE STEP'S things. A finished project takes
-- no edit, except Installation's; an archived one takes none at all.
create or replace function private.wall_open_for_key(p_wall uuid, p_key text)
returns public.walls
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
begin
  w := private.wall_for_write(p_wall);
  if w.archived_at is not null
     or (w.completed_at is not null and p_key is distinct from 'installation') then
    raise exception 'A finished or archived wall takes no edit' using errcode = '23514';
  end if;
  return w;
end;
$$;

-- ── Step 6: the print order ──────────────────────────────────────────────────

create or replace function public.wall_print_order_set(p_wall_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  v_no     text;
  v_on     date;
  v_fields jsonb := '{}'::jsonb;
  k        text;
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('print_order_no', 'print_expected_on') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;
  if not private.wall_can_write_key(w.org_id, 'signage') then
    raise exception 'The print order is said by the people step 6 is with' using errcode = '42501';
  end if;

  v_no := w.print_order_no;
  v_on := w.print_expected_on;
  if p_patch ? 'print_order_no' then
    v_no := nullif(btrim(p_patch ->> 'print_order_no'), '');
    if char_length(v_no) > 80 then
      raise exception 'That is too long for an order number' using errcode = '23514';
    end if;
  end if;
  if p_patch ? 'print_expected_on' then
    begin
      v_on := nullif(btrim(p_patch ->> 'print_expected_on'), '')::date;
    exception when others then
      raise exception 'That is not a day' using errcode = '23514';
    end;
  end if;

  if v_no is distinct from w.print_order_no then
    v_fields := v_fields || jsonb_build_object(
      'print_order_no', jsonb_build_object('from', w.print_order_no, 'to', v_no));
  end if;
  if v_on is distinct from w.print_expected_on then
    v_fields := v_fields || jsonb_build_object(
      'print_expected_on', jsonb_build_object('from', w.print_expected_on, 'to', v_on));
  end if;
  if v_fields = '{}'::jsonb then
    return;
  end if;
  -- Once step 6 is completed the order is corrected, never emptied: emptying
  -- it then would be the way round the rule that it is said first.
  if ((v_no is null and w.print_order_no is not null)
      or (v_on is null and w.print_expected_on is not null))
     and exists (select 1 from public.wall_steps s
                  where s.wall_id = w.id and s.status = 'completed'
                    and s.step_no = private.wall_step_no(w.org_id, 'signage')) then
    raise exception 'Step 6 is completed: its print order is corrected, not emptied'
      using errcode = '23514';
  end if;

  update public.walls set print_order_no = v_no, print_expected_on = v_on where id = w.id;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'signage'), 'print_order_set',
    jsonb_build_object('fields', v_fields));
end;
$$;

-- ── Step 7: what happened in Production ──────────────────────────────────────

create or replace function public.wall_production_note(p_wall_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w      public.walls;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  w := private.wall_open_for_write(p_wall_id);
  if not private.wall_can_write_key(w.org_id, 'production') then
    raise exception 'Production''s note is written by the people the step is with' using errcode = '42501';
  end if;
  if char_length(v_note) > 4000 then
    raise exception 'That note is too long' using errcode = '23514';
  end if;
  if v_note is not distinct from w.production_notes then
    return;
  end if;
  update public.walls set production_notes = v_note where id = w.id;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'production'), 'production_note_set',
    jsonb_build_object('cleared', v_note is null));
end;
$$;

-- ── Step 9: Installation, its day, its crew, its note ────────────────────────

create or replace function public.wall_installation_set(p_wall_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  i        public.wall_installations;
  v_on     date;
  v_by     text;
  v_notes  text;
  v_fields jsonb := '{}'::jsonb;
  k        text;
begin
  -- Open on a finished project too: Installation is the one step that is.
  w := private.wall_open_for_key(p_wall_id, 'installation');
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('installed_on', 'installed_by', 'notes') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;
  if not private.wall_can_write_key(w.org_id, 'installation') then
    raise exception 'Only the Installation team or a Display Walls admin writes the installation'
      using errcode = '42501';
  end if;

  select * into i from public.wall_installations where wall_id = w.id for update;
  v_on := i.installed_on;
  v_by := i.installed_by;
  v_notes := i.notes;
  if p_patch ? 'installed_on' then
    begin
      v_on := nullif(btrim(p_patch ->> 'installed_on'), '')::date;
    exception when others then
      raise exception 'That is not a day' using errcode = '23514';
    end;
  end if;
  if p_patch ? 'installed_by' then
    v_by := nullif(btrim(p_patch ->> 'installed_by'), '');
  end if;
  if p_patch ? 'notes' then
    v_notes := nullif(btrim(p_patch ->> 'notes'), '');
    if char_length(v_notes) > 4000 then
      raise exception 'That note is too long' using errcode = '23514';
    end if;
  end if;

  if v_on is distinct from i.installed_on then
    v_fields := v_fields || jsonb_build_object(
      'installed_on', jsonb_build_object('from', i.installed_on, 'to', v_on));
  end if;
  if v_by is distinct from i.installed_by then
    v_fields := v_fields || jsonb_build_object(
      'installed_by', jsonb_build_object('from', i.installed_by, 'to', v_by));
  end if;
  if v_notes is distinct from i.notes then
    v_fields := v_fields || jsonb_build_object(
      'notes', jsonb_build_object('from', i.notes, 'to', v_notes));
  end if;
  if v_fields = '{}'::jsonb then
    return;
  end if;

  insert into public.wall_installations as x (wall_id, org_id, installed_on, installed_by, notes, updated_by)
  values (w.id, w.org_id, v_on, v_by, v_notes, private.active_membership_id())
  on conflict (wall_id) do update
    set installed_on = excluded.installed_on, installed_by = excluded.installed_by,
        notes = excluded.notes, updated_by = excluded.updated_by;

  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'installation'), 'installation_changed',
    jsonb_build_object('fields', v_fields));
end;
$$;

-- ── Finishing: every step closed but Installation ────────────────────────────

create or replace function public.wall_finish(p_wall_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
begin
  w := private.wall_for_write(p_wall_id);
  if not private.is_wall_admin() then
    raise exception 'Only a Display Walls admin finishes a wall' using errcode = '42501';
  end if;
  if w.archived_at is not null then
    raise exception 'This wall is archived' using errcode = '23514';
  end if;
  if w.completed_at is not null then
    raise exception 'This wall is already finished' using errcode = '23514';
  end if;
  -- Installation may still be waiting or under way: it happens out of the
  -- team's sight, and is said when it is known.
  if exists (select 1 from public.wall_steps s
              where s.wall_id = w.id and s.status not in ('completed', 'skipped')
                and s.step_no is distinct from private.wall_step_no(w.org_id, 'installation')) then
    raise exception 'Close or skip every step before Installation first' using errcode = '23514';
  end if;
  update public.walls
     set completed_at = now(), completed_by = private.active_membership_id()
   where id = w.id;
  perform private.wall_log(w.id, null, 'wall_completed', jsonb_build_object(
    'installation_open', exists (
      select 1 from public.wall_steps s
       where s.wall_id = w.id and s.status not in ('completed', 'skipped'))));
end;
$$;

-- ── Moving a step: the print order before step 6 closes; Installation after the finish ────

CREATE OR REPLACE FUNCTION public.wall_step_action(p_wall_id uuid, p_step_no integer, p_action text, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w        public.walls;
  s        public.wall_steps;
  v_admin  boolean;
  v_me     uuid := private.active_membership_id();
  v_took   boolean := false;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  w := private.wall_for_write(p_wall_id);
  v_admin := private.is_wall_admin();

  select * into s from public.wall_steps
   where wall_id = w.id and step_no = p_step_no
     for update;
  if not found then
    raise exception 'This wall has no step %', p_step_no using errcode = '23514';
  end if;

  if p_action = 'complete' then
    if not private.wall_step_mine(w.id, p_step_no) then
      raise exception 'This step is with somebody else' using errcode = '42501';
    end if;
  elsif p_action in ('skip', 'reopen', 'start') then
    if not v_admin then
      raise exception 'Only a Display Walls admin can % a step', p_action
        using errcode = '42501';
    end if;
  else
    raise exception 'Unknown action: %', p_action using errcode = '23514';
  end if;

  if w.archived_at is not null then
    raise exception 'This wall is archived' using errcode = '23514';
  end if;
  -- A finished project takes, besides a reopening, what closes Installation:
  -- its completion when it comes, or an admin saying there will be none by us.
  if w.completed_at is not null and p_action <> 'reopen'
     and not (p_action in ('complete', 'skip')
              and p_step_no is not distinct from private.wall_step_no(w.org_id, 'installation')) then
    raise exception 'This wall is finished; reopen a step first' using errcode = '23514';
  end if;

  if p_action = 'complete' then
    -- Installation on a finished project happened out of sight: nobody
    -- "started" it here, and it is completed straight from waiting.
    if s.status <> 'in_progress'
       and not (s.status = 'pending' and w.completed_at is not null
                and p_step_no is not distinct from private.wall_step_no(w.org_id, 'installation')) then
      raise exception 'Only a step in progress can be completed' using errcode = '23514';
    end if;
    -- Step 6 hands Production a project it can ask the printer about: the
    -- print shop's number and the day it promised. The one rule that blocks.
    if p_step_no is not distinct from private.wall_step_no(w.org_id, 'signage')
       and (w.print_order_no is null or w.print_expected_on is null) then
      raise exception 'Say the print order first: %',
        case when w.print_order_no is null and w.print_expected_on is null
               then 'its number and its expected delivery'
             when w.print_order_no is null then 'its number'
             else 'its expected delivery' end
        using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'completed', finished_at = now(), finished_by = v_me,
           started_at = coalesce(started_at, now())
     where id = s.id;
    perform private.wall_log(w.id, p_step_no, 'step_completed', jsonb_build_object(
      'days', round((extract(epoch from now() - coalesce(s.started_at, now())) / 86400)::numeric, 1)));
    perform private.wall_advance(w.id, p_step_no);

  elsif p_action = 'skip' then
    if s.status not in ('pending', 'in_progress') then
      raise exception 'This step is already closed' using errcode = '23514';
    end if;
    if v_reason is null then
      raise exception 'Say why this step is skipped' using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'skipped', finished_at = now(), finished_by = v_me, skip_reason = v_reason
     where id = s.id;
    perform private.wall_log(w.id, p_step_no, 'step_skipped',
                             jsonb_build_object('reason', v_reason));
    perform private.wall_advance(w.id, p_step_no);

  elsif p_action = 'reopen' then
    if s.status not in ('completed', 'skipped') then
      raise exception 'Only a closed step can be reopened' using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'in_progress', finished_at = null, finished_by = null,
           skip_reason = null, started_at = now()
     where id = s.id;
    perform private.wall_log(w.id, p_step_no, 'step_reopened');
    -- Reopening Installation leaves the project finished: it is optional.
    if w.completed_at is not null
       and p_step_no is distinct from private.wall_step_no(w.org_id, 'installation') then
      update public.walls set completed_at = null, completed_by = null where id = w.id;
      perform private.wall_log(w.id, null, 'wall_reopened');
    end if;

  else -- start
    if s.status <> 'pending' then
      raise exception 'Only a step that has not started can be started' using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'in_progress', started_at = now()
     where id = s.id;
    -- Whoever starts it has it, when nobody does. Nobody e-mails themself.
    if v_me is not null and not exists (
         select 1 from public.wall_step_people p
          where p.wall_id = w.id and p.step_no = p_step_no and p.removed_at is null) then
      insert into public.wall_step_people (org_id, wall_id, step_no, membership_id, added_by, told_at)
      values (w.org_id, w.id, p_step_no, v_me, v_me, now())
      on conflict (wall_id, step_no, membership_id) do update
         set removed_at = null, added_by = excluded.added_by, added_at = now(),
             told_at = coalesce(public.wall_step_people.told_at, excluded.told_at);
      v_took := true;
    end if;
    perform private.wall_log(w.id, p_step_no, 'step_started',
      case when v_took then '{"auto": false, "took": true}'::jsonb
           else '{"auto": false}'::jsonb end);
  end if;
end;
$function$;

-- ── Who a step is with: Installation's people on a finished project ───────────

CREATE OR REPLACE FUNCTION public.wall_step_people_set(p_wall_id uuid, p_step_no integer, p_people uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w         public.walls;
  v_me      uuid := private.active_membership_id();
  v_ids     uuid[];
  v_added   uuid[];
  v_removed uuid[];
begin
  w := private.wall_for_write(p_wall_id);
  if not exists (select 1 from public.wall_steps s
                  where s.wall_id = w.id and s.step_no = p_step_no) then
    raise exception 'This wall has no step %', p_step_no using errcode = '23514';
  end if;
  if not private.wall_step_mine(w.id, p_step_no) then
    raise exception 'This step is with somebody else' using errcode = '42501';
  end if;
  if w.archived_at is not null then
    raise exception 'This wall is archived' using errcode = '23514';
  end if;
  -- A finished project is open for Installation alone.
  if w.completed_at is not null
     and p_step_no is distinct from private.wall_step_no(w.org_id, 'installation') then
    raise exception 'This wall is finished; reopen a step first' using errcode = '23514';
  end if;

  select coalesce(array_agg(distinct x), '{}') into v_ids
    from unnest(coalesce(p_people, '{}'::uuid[])) x where x is not null;

  select coalesce(array_agg(x), '{}') into v_added
    from unnest(v_ids) x
   where not exists (select 1 from public.wall_step_people p
                      where p.wall_id = w.id and p.step_no = p_step_no
                        and p.membership_id = x and p.removed_at is null);
  select coalesce(array_agg(p.membership_id), '{}') into v_removed
    from public.wall_step_people p
   where p.wall_id = w.id and p.step_no = p_step_no and p.removed_at is null
     and p.membership_id <> all (v_ids);
  if cardinality(v_added) = 0 and cardinality(v_removed) = 0 then
    return;
  end if;
  -- Whoever is PUT on the step is somebody of the module, active. Somebody
  -- already on it who has since left stays until taken off: they are no
  -- reason to refuse the others.
  if exists (select 1 from unnest(v_added) x where not private.wall_is_person(w.org_id, x)) then
    raise exception 'Whoever is given a step must be in Display Walls' using errcode = '23514';
  end if;

  update public.wall_step_people
     set removed_at = now()
   where wall_id = w.id and step_no = p_step_no and removed_at is null
     and membership_id = any (v_removed);

  insert into public.wall_step_people (org_id, wall_id, step_no, membership_id, added_by, told_at)
  select w.org_id, w.id, p_step_no, x, v_me, case when x = v_me then now() end
    from unnest(v_added) x
  on conflict (wall_id, step_no, membership_id) do update
     set removed_at = null, added_by = excluded.added_by, added_at = now(),
         -- Put back: what was told stays told. Putting oneself on counts as told.
         told_at = coalesce(public.wall_step_people.told_at, excluded.told_at);

  perform private.wall_log(w.id, p_step_no, 'step_people_set',
    jsonb_build_object('added', to_jsonb(v_added), 'removed', to_jsonb(v_removed)));
end;
$function$;

-- ── A step's own day: Installation's too, on a finished project ───────────────

CREATE OR REPLACE FUNCTION public.wall_step_due(p_wall_id uuid, p_step_no integer, p_due date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w public.walls;
  s public.wall_steps;
begin
  -- By the step's own key: Installation still says its day on a finished project.
  w := private.wall_open_for_key(p_wall_id, (
    select d.key from public.wall_step_definitions d
     where d.org_id = private.jwt_org_id() and d.step_no = p_step_no));
  select * into s from public.wall_steps
   where wall_id = w.id and step_no = p_step_no
     for update;
  if not found then
    raise exception 'This wall has no step %', p_step_no using errcode = '23514';
  end if;
  if not private.wall_step_mine(w.id, p_step_no) then
    raise exception 'This step is with somebody else' using errcode = '42501';
  end if;
  if s.status in ('completed', 'skipped') then
    raise exception 'This step is closed' using errcode = '23514';
  end if;
  if s.due_date is not distinct from p_due then
    return;
  end if;
  update public.wall_steps set due_date = p_due where id = s.id;
  perform private.wall_log(w.id, p_step_no, 'step_due_set',
    jsonb_build_object('from', s.due_date, 'to', p_due));
end;
$function$;

-- ── The delivery: the freight's cost, a tracking link ─────────────────────────

CREATE OR REPLACE FUNCTION public.wall_delivery_set(p_wall_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
                 'shipped_on', 'delivery_on', 'instructions', 'distributor_branch_id',
                 'freight_cost', 'tracking_url') then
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
    elsif k = 'freight_cost' then
      -- What the freight cost, in dollars and cents.
      if v_text is not null and v_text !~ '^\d{1,8}(\.\d{1,2})?$' then
        raise exception 'The freight cost is an amount, like 1000 or 1000.50' using errcode = '23514';
      end if;
      v_next := v_next || jsonb_build_object(k, v_text);
    elsif k = 'tracking_url' then
      -- A link somebody will press in an e-mail: a web address and nothing else.
      if v_text is not null and (v_text !~* '^https?://[^\s]+$' or char_length(v_text) > 500) then
        raise exception 'A tracking link starts with http:// or https://' using errcode = '23514';
      end if;
      v_next := v_next || jsonb_build_object(k, v_text);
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
                           'receiving_hours', 'carrier', 'bol_number', 'tracking_number', 'shipped_on', 'delivery_on', 'instructions',
                           'freight_cost', 'tracking_url'] loop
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
     shipped_on, delivery_on, instructions, distributor_branch_id, freight_cost, tracking_url, updated_by)
  values
    (w.id, w.org_id, n.recipient, n.street, n.city, n.state, n.zip, n.contact_name,
     n.contact_phone, n.contact_email, n.receiving_hours, n.carrier, n.bol_number, n.tracking_number,
     n.shipped_on, n.delivery_on, n.instructions, n.distributor_branch_id, n.freight_cost, n.tracking_url,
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
    freight_cost = excluded.freight_cost,
    tracking_url = excluded.tracking_url,
    updated_by = excluded.updated_by;

  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'shipping'), 'delivery_changed',
    jsonb_build_object('fields', v_fields));
end;
$function$;

-- ── Documents: a finished project still takes Installation's ──────────────────

CREATE OR REPLACE FUNCTION public.wall_file_add(p_id uuid, p_wall_id uuid, p_kind text, p_surface_id uuid, p_file_name text, p_mime_type text, p_size_bytes bigint, p_ext text, p_has_view boolean, p_width_px integer, p_height_px integer, p_replaces_id uuid DEFAULT NULL::uuid)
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
$function$;

CREATE OR REPLACE FUNCTION public.wall_file_remove(p_file_id uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  w := private.wall_open_for_key(f.wall_id, private.wall_file_step_key(f.kind));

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
$function$;

-- ── What the project page reads ───────────────────────────────────────────────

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
      'request_notes', w.request_notes, 'rendering_status', w.rendering_status,
      'rendering_status_at', w.rendering_status_at, 'rendering_status_by', w.rendering_status_by,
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
$function$;

-- ── Who may call what ────────────────────────────────────────────────────────

-- (private.wall_file_step_key keeps the grants it had: it is replaced, not made anew.)
revoke all on function private.wall_open_for_key(uuid, text) from public, anon, authenticated;
revoke all on function
  public.wall_print_order_set(uuid, jsonb), public.wall_production_note(uuid, text)
  from public, anon;
grant execute on function
  public.wall_print_order_set(uuid, jsonb), public.wall_production_note(uuid, text)
  to authenticated;
