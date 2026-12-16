-- Display Walls — A SURFACE'S SITE NOTES ARE SIGNED TOO (Alex Mattos through
-- Andre, 15 and 16 Dec 2026: on step 1 "a mesma coisa que tá na etapa 2 … um
-- botão de adicionar, e ele fica fixo").
--
-- A surface kept ONE note in a two-line box that whoever had step 1 overwrote,
-- and a long one was read by scrolling inside it. It now keeps a LIST, as a
-- step does (20261220100000): each note stays in sight with who wrote it and
-- when, and only its author changes or removes it. They are the same notes in
-- the same table, with the surface they are about; removing the surface
-- removes them, as it removed the box.
--
-- What was written becomes the surface's first note, signed by who last saved
-- it according to the history. Notes brought over with the old list have no
-- writer on record: whoever has the step may change or remove THOSE, and who
-- changes one signs it, so that nothing is stuck.

alter table public.wall_step_notes
  add column surface_id uuid references public.wall_surfaces (id) on delete cascade;
comment on column public.wall_step_notes.surface_id is
  'The surface a site note is about; null on a note of the step itself.';
create index wall_step_notes_surface_idx on public.wall_step_notes (surface_id)
  where surface_id is not null;

insert into public.wall_step_notes (org_id, wall_id, step_no, surface_id, author_id, body, created_at)
select s.org_id, s.wall_id, private.wall_step_no(s.org_id, 'general'), s.id,
       e.actor_id, btrim(s.notes), coalesce(e.created_at, s.created_at)
  from public.wall_surfaces s
  left join lateral (
    select x.actor_id, x.created_at
      from public.wall_events x
     where x.wall_id = s.wall_id and x.kind = 'surface_changed'
       and x.params ->> 'surface_id' = s.id::text
       and x.params -> 'fields' ? 'notes'
     order by x.seq desc limit 1) e on true
 where btrim(coalesce(s.notes, '')) <> '';

-- ── Adding one ───────────────────────────────────────────────────────────────

create or replace function public.wall_surface_note_add(p_surface_id uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w      public.walls;
  s      public.wall_surfaces;
  v_step int;
  v_note text := btrim(coalesce(p_note, ''));
  v_id   uuid;
begin
  select * into s from public.wall_surfaces
   where id = p_surface_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Surface not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_key(s.wall_id, 'general');
  v_step := private.wall_step_no(w.org_id, 'general');
  if not private.wall_step_mine(w.id, v_step) then
    raise exception 'This step is with somebody else' using errcode = '42501';
  end if;
  if v_note = '' then
    raise exception 'A note needs words' using errcode = '23514';
  end if;
  if length(v_note) > 4000 then
    raise exception 'A note has four thousand characters at most' using errcode = '23514';
  end if;
  insert into public.wall_step_notes (org_id, wall_id, step_no, surface_id, author_id, body)
  values (w.org_id, w.id, v_step, s.id, private.active_membership_id(), v_note)
  returning id into v_id;
  perform private.wall_log(w.id, v_step, 'step_note_set',
    jsonb_build_object('had', false, 'has', true, 'one', true, 'surface', s.name));
  return v_id;
end;
$$;

-- ── Changing or removing one: its author; one with no author, who has the step

create or replace function private.wall_step_note_mine(p_note_id uuid)
returns public.wall_step_notes
language plpgsql
security definer
set search_path = ''
as $$
declare
  n     public.wall_step_notes;
  v_key text;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  select * into n from public.wall_step_notes
   where id = p_note_id and org_id = private.jwt_org_id()
     for update;
  if not found then
    raise exception 'No such note' using errcode = '23514';
  end if;
  if n.author_id is null then
    if not private.wall_step_mine(n.wall_id, n.step_no) then
      raise exception 'This step is with somebody else' using errcode = '42501';
    end if;
  elsif n.author_id is distinct from private.active_membership_id() then
    raise exception 'Only who wrote a note changes it' using errcode = '42501';
  end if;
  select d.key into v_key from public.wall_step_definitions d
   where d.org_id = n.org_id and d.step_no = n.step_no;
  perform private.wall_open_for_key(n.wall_id, v_key);
  return n;
end;
$$;

-- The history's line of a note: with the surface's name when it is about one.
create or replace function private.wall_step_note_line(n public.wall_step_notes, p_has boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('had', true, 'has', p_has, 'one', true)
      || coalesce((select jsonb_build_object('surface', s.name)
                     from public.wall_surfaces s where s.id = n.surface_id), '{}'::jsonb);
$$;

create or replace function public.wall_step_note_edit(p_note_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n      public.wall_step_notes := private.wall_step_note_mine(p_note_id);
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_note = '' then
    raise exception 'A note needs words' using errcode = '23514';
  end if;
  if length(v_note) > 4000 then
    raise exception 'A note has four thousand characters at most' using errcode = '23514';
  end if;
  if n.body = v_note then
    return;
  end if;
  update public.wall_step_notes
     set body = v_note, edited_at = now(),
         author_id = coalesce(author_id, private.active_membership_id())
   where id = n.id;
  perform private.wall_log(n.wall_id, n.step_no, 'step_note_set', private.wall_step_note_line(n, true));
end;
$$;

create or replace function public.wall_step_note_remove(p_note_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n public.wall_step_notes := private.wall_step_note_mine(p_note_id);
begin
  delete from public.wall_step_notes where id = n.id;
  perform private.wall_log(n.wall_id, n.step_no, 'step_note_set', private.wall_step_note_line(n, false));
end;
$$;

-- ── A page still open from before the change ────────────────────────────────
-- It saves the whole box with the surface. The text it sends becomes a signed
-- note, or the new words of that person's own note when that is what the box
-- held; emptying the box removes nobody's note.

create or replace function private.wall_surface_note_put(s public.wall_surfaces, p_was text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.active_membership_id();
begin
  if length(p_note) > 4000 then
    raise exception 'A note has four thousand characters at most' using errcode = '23514';
  end if;
  update public.wall_step_notes set body = p_note, edited_at = now()
   where id = (select n.id from public.wall_step_notes n
                where n.surface_id = s.id and n.author_id = v_me and n.body = btrim(p_was)
                order by n.created_at desc limit 1);
  if not found then
    insert into public.wall_step_notes (org_id, wall_id, step_no, surface_id, author_id, body)
    values (s.org_id, s.wall_id, private.wall_step_no(s.org_id, 'general'), s.id, v_me, p_note);
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.wall_surface_save(p_wall_id uuid, p_surface_id uuid, p_patch jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w        public.walls;
  s        public.wall_surfaces;
  n        public.wall_surfaces;
  v_me     uuid := private.active_membership_id();
  v_writer boolean;
  v_sales  boolean;
  v_step   int;
  v_fields jsonb := '{}'::jsonb;
  k        text;
  v_note   text := btrim(coalesce(p_patch ->> 'notes', ''));
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('name', 'kind', 'width_in', 'height_in', 'depth_in', 'notes') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;

  v_writer := private.wall_can_write_key(w.org_id, 'general');
  v_sales  := private.wall_can_write_key(w.org_id, 'general');
  v_step   := private.wall_step_no(w.org_id, 'general');

  if p_surface_id is null then
    if not (v_writer or v_sales) then
      raise exception 'Only step 1''s people or a Display Walls admin add a surface'
        using errcode = '42501';
    end if;
    if length(btrim(coalesce(p_patch ->> 'name', ''))) = 0 then
      raise exception 'A surface needs a name' using errcode = '23514';
    end if;
    insert into public.wall_surfaces
      (org_id, wall_id, position, name, kind, width_in, height_in, depth_in, notes, created_by)
    values (
      w.org_id, w.id,
      (select coalesce(max(x.position), 0) + 1 from public.wall_surfaces x where x.wall_id = w.id),
      btrim(p_patch ->> 'name'),
      coalesce(p_patch ->> 'kind', 'custom'),
      round((p_patch ->> 'width_in')::numeric, 2),
      round((p_patch ->> 'height_in')::numeric, 2),
      round((p_patch ->> 'depth_in')::numeric, 2),
      nullif(btrim(p_patch ->> 'notes'), ''),
      v_me)
    returning * into s;
    if v_note <> '' then
      perform private.wall_surface_note_put(s, null, v_note);
    end if;
    perform private.wall_log(w.id, v_step, 'surface_added',
      jsonb_build_object('surface_id', s.id, 'name', s.name));
    return s.id;
  end if;

  select * into s from public.wall_surfaces
   where id = p_surface_id and wall_id = w.id
     for update;
  if not found then
    raise exception 'Surface not found' using errcode = '42501';
  end if;
  if not (v_writer or (v_sales and s.created_by = v_me)) then
    raise exception 'Only step 1''s people or a Display Walls admin edit this surface'
      using errcode = '42501';
  end if;

  n := s;
  if p_patch ? 'name' then
    n.name := btrim(coalesce(p_patch ->> 'name', ''));
    if n.name = '' then
      raise exception 'A surface needs a name' using errcode = '23514';
    end if;
  end if;
  if p_patch ? 'kind' then
    n.kind := coalesce(p_patch ->> 'kind', 'custom');
  end if;
  if p_patch ? 'width_in' then
    n.width_in := round((p_patch ->> 'width_in')::numeric, 2);
  end if;
  if p_patch ? 'height_in' then
    n.height_in := round((p_patch ->> 'height_in')::numeric, 2);
  end if;
  if p_patch ? 'depth_in' then
    n.depth_in := round((p_patch ->> 'depth_in')::numeric, 2);
  end if;
  if p_patch ? 'notes' then
    n.notes := nullif(btrim(p_patch ->> 'notes'), '');
  end if;

  -- Only what really changed goes in the line; a save that changes nothing
  -- writes nothing.
  foreach k in array array['name', 'kind', 'width_in', 'height_in', 'depth_in', 'notes'] loop
    if (to_jsonb(s) -> k) is distinct from (to_jsonb(n) -> k) then
      v_fields := v_fields || jsonb_build_object(
        k, jsonb_build_object('from', to_jsonb(s) -> k, 'to', to_jsonb(n) -> k));
    end if;
  end loop;
  if v_fields = '{}'::jsonb then
    return s.id;
  end if;

  update public.wall_surfaces
     set name = n.name, kind = n.kind, width_in = n.width_in, height_in = n.height_in,
         depth_in = n.depth_in, notes = n.notes
   where id = s.id;
  if v_fields ? 'notes' and v_note <> '' then
    perform private.wall_surface_note_put(s, s.notes, v_note);
  end if;
  perform private.wall_log(w.id, v_step, 'surface_changed',
    jsonb_build_object('surface_id', s.id, 'name', n.name, 'fields', v_fields));
  return s.id;
end;
$function$;

revoke all on function
  private.wall_step_note_line(public.wall_step_notes, boolean),
  private.wall_surface_note_put(public.wall_surfaces, text, text)
  from public, anon, authenticated;
revoke all on function public.wall_surface_note_add(uuid, text) from public, anon;
grant execute on function public.wall_surface_note_add(uuid, text) to authenticated;
