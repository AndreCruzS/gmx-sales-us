-- Display Walls — EVERY STEP KEEPS ITS NOTES THE SAME WAY (Andre, 17 Dec 2026:
-- "essa forma de adicionar notas está padronizada?").
--
-- Steps 2 to 6 and each surface of step 1 already keep a list of signed notes
-- with "Add note" (20261220100000, 20261225100000). Three boxes were left that
-- saved by themselves and that the next person wrote over: step 1's Request
-- notes, Production's and Installation's. They become the same list, and
-- Shipping, which had none, has one too: wall_step_note_add already takes any
-- step, so nothing is needed for it here.
--
-- What was written becomes the step's first note, signed by who last saved it
-- according to the history, or by nobody when the history does not say (then
-- whoever has the step may change it, and signs it). The old columns stay
-- where they are, no longer shown.

insert into public.wall_step_notes (org_id, wall_id, step_no, author_id, body, created_at)
select b.org_id, b.wall_id, private.wall_step_no(b.org_id, b.step_key),
       e.actor_id, btrim(b.body), coalesce(e.created_at, b.since)
  from (
    select w.org_id, w.id as wall_id, 'general' as step_key, w.request_notes as body, w.created_at as since
      from public.walls w
    union all
    select w.org_id, w.id, 'production', w.production_notes, w.created_at
      from public.walls w
    union all
    select i.org_id, i.wall_id, 'installation', i.notes, i.updated_at
      from public.wall_installations i) b
  left join lateral (
    select x.actor_id, x.created_at
      from public.wall_events x
     where x.wall_id = b.wall_id
       and case b.step_key
             when 'general' then x.kind = 'field_changed' and x.params ->> 'field' = 'request_notes'
             when 'production' then x.kind = 'production_note_set'
             else x.kind = 'installation_changed' and x.params -> 'fields' ? 'notes'
           end
     order by x.seq desc limit 1) e on true
 where btrim(coalesce(b.body, '')) <> '';

-- ── A page still open from before the change ────────────────────────────────
-- It saves the whole box. The text becomes a signed note, or the new words of
-- that person's own note when that is what the box held; emptying the box
-- removes nobody's note.

create or replace function private.wall_step_note_put(
  p_org uuid, p_wall uuid, p_key text, p_was text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me   uuid := private.active_membership_id();
  v_step int  := private.wall_step_no(p_org, p_key);
begin
  if length(p_note) > 4000 then
    raise exception 'A note has four thousand characters at most' using errcode = '23514';
  end if;
  update public.wall_step_notes set body = p_note, edited_at = now()
   where id = (select n.id from public.wall_step_notes n
                where n.wall_id = p_wall and n.step_no = v_step and n.surface_id is null
                  and n.author_id = v_me and n.body = btrim(p_was)
                order by n.created_at desc limit 1);
  if not found then
    insert into public.wall_step_notes (org_id, wall_id, step_no, author_id, body)
    values (p_org, p_wall, v_step, v_me, p_note);
  end if;
end;
$$;
revoke all on function private.wall_step_note_put(uuid, uuid, text, text, text)
  from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.wall_update(p_wall_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w        public.walls;
  v_admin  boolean;
  v_mine   boolean;
  v_me     uuid := private.active_membership_id();
  k        text;
  v_old    text;
  v_new    text;
  v_flag   boolean;
begin
  w := private.wall_for_write(p_wall_id);
  v_admin := private.is_wall_admin();
  -- Step 1's fields: its team, or whoever is with step 1 of this project.
  v_mine := private.wall_step_mine(w.id, 1);

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;

  for k in select jsonb_object_keys(p_patch) loop
    if k in ('priority', 'archived') then
      if not v_admin then
        raise exception 'Only a Display Walls admin changes %', k using errcode = '42501';
      end if;
    elsif k in ('owner_id', 'display_type', 'target_deadline', 'next_action', 'request_notes',
               'contact_name', 'contact_phone', 'contact_email',
               'store_street', 'store_city', 'store_state', 'store_zip') then
      if not v_mine then
        raise exception 'The general fields are with step 1''s people' using errcode = '42501';
      end if;
    else
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;

  -- An archived wall takes ONE thing: being restored, alone. A finished wall
  -- takes one too: being archived. Anything else means reopening a step first.
  if w.archived_at is not null and p_patch <> '{"archived": false}'::jsonb then
    raise exception 'This wall is archived; restore it first' using errcode = '23514';
  end if;
  if w.completed_at is not null and exists (
    select 1 from jsonb_object_keys(p_patch) as j(key) where j.key <> 'archived'
  ) then
    raise exception 'This wall is finished; reopen a step first' using errcode = '23514';
  end if;

  if p_patch ? 'archived' then
    v_flag := (p_patch ->> 'archived')::boolean;
    if v_flag and w.archived_at is null then
      update public.walls
         set archived_at = now(), archived_by = v_me
       where id = w.id;
      perform private.wall_log(w.id, null, 'wall_archived');
    elsif not v_flag and w.archived_at is not null then
      update public.walls set archived_at = null, archived_by = null where id = w.id;
      perform private.wall_log(w.id, null, 'wall_unarchived');
    end if;
  end if;

  if p_patch ? 'priority' then
    v_flag := (p_patch ->> 'priority')::boolean;
    if v_flag is distinct from w.priority then
      update public.walls set priority = v_flag where id = w.id;
      perform private.wall_log(w.id, null, 'priority_set', jsonb_build_object('value', v_flag));
    end if;
  end if;

  for k in select jsonb_object_keys(p_patch) loop
    continue when k in ('priority', 'archived');
    v_old := to_jsonb(w) ->> k;
    v_new := nullif(btrim(p_patch ->> k), '');
    if k = 'owner_id' then
      if v_new is null then
        raise exception 'A project has an owner' using errcode = '23514';
      end if;
      if not private.wall_is_person(w.org_id, v_new::uuid) then
        raise exception 'The project owner must be in Display Walls' using errcode = '23514';
      end if;
    elsif k like 'contact_%' or k like 'store_%' then
      if char_length(v_new) > 200 then
        raise exception 'That is too long for the point of contact' using errcode = '23514';
      end if;
    end if;
    continue when v_old is not distinct from v_new;
    -- k is one of the names checked above; the cast is chosen from it.
    execute format(
      'update public.walls set %I = $1::%s where id = $2', k,
      case when k = 'target_deadline' then 'date'
           when k = 'owner_id' then 'uuid'
           else 'text' end)
      using v_new, w.id;
    perform private.wall_log(w.id, null, 'field_changed',
      jsonb_build_object('field', k, 'from', v_old, 'to', v_new));
    -- The box a page open from before still has: its words are a signed note now.
    if k = 'request_notes' and v_new is not null then
      perform private.wall_step_note_put(w.org_id, w.id, 'general', v_old, v_new);
    end if;

    -- A new owner joins step 1 while it is open; nobody is taken off.
    if k = 'owner_id' and exists (
         select 1 from public.wall_steps s
          where s.wall_id = w.id and s.step_no = 1
            and s.status not in ('completed', 'skipped')) then
      insert into public.wall_step_people (org_id, wall_id, step_no, membership_id, added_by, told_at)
      values (w.org_id, w.id, 1, v_new::uuid, v_me, case when v_new::uuid = v_me then now() end)
      on conflict (wall_id, step_no, membership_id) do update
         set removed_at = null, added_by = excluded.added_by, added_at = now(),
             told_at = coalesce(public.wall_step_people.told_at, excluded.told_at);
    end if;
    -- And Dealer Approval, while it is not closed: the owner talks to the dealer.
    if k = 'owner_id' and exists (
         select 1 from public.wall_steps s
          where s.wall_id = w.id and s.step_no = private.wall_step_no(w.org_id, 'approval')
            and s.status not in ('completed', 'skipped')) then
      insert into public.wall_step_people (org_id, wall_id, step_no, membership_id, added_by, told_at)
      values (w.org_id, w.id, private.wall_step_no(w.org_id, 'approval'), v_new::uuid, v_me,
              case when v_new::uuid = v_me then now() end)
      on conflict (wall_id, step_no, membership_id) do update
         set removed_at = null, added_by = excluded.added_by, added_at = now(),
             told_at = coalesce(public.wall_step_people.told_at, excluded.told_at);
    end if;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION public.wall_production_note(p_wall_id uuid, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if v_note is not null then
    perform private.wall_step_note_put(w.org_id, w.id, 'production', w.production_notes, v_note);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.wall_installation_set(p_wall_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if v_fields ? 'notes' and v_notes is not null then
    perform private.wall_step_note_put(w.org_id, w.id, 'installation', i.notes, v_notes);
  end if;
end;
$function$;
