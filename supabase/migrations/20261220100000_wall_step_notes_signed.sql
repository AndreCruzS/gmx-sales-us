-- Display Walls — A STEP'S NOTES ARE SIGNED (the team through Andre, 11 Dec
-- 2026: "as notas se comportem como comment: fixar com o nome e possível
-- edição da nota apenas pelo autor").
--
-- A step kept ONE note that whoever had the step overwrote, with only "last
-- changed by". It now keeps a LIST: each note stays with the name of who
-- wrote it and when, as a comment does, and only its author changes or
-- removes it (nobody else, an admin of the module included). Who may ADD a
-- note is who could write the step's note before: its team, whoever is with
-- it on the project, an admin of the module, on a project that still takes
-- changes.
--
-- The notes already written become the first note of their step, signed by
-- who changed them last. The old single note stays where it was, unread: the
-- function that wrote it now adds a signed note instead, so a page still open
-- from before the change loses nothing.

create table public.wall_step_notes (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations (id),
  wall_id    uuid not null references public.walls (id) on delete cascade,
  step_no    int  not null,
  -- Null only on a note brought over whose writer nobody recorded.
  author_id  uuid references public.memberships (id),
  body       text not null check (length(btrim(body)) > 0 and length(body) <= 4000),
  -- When its author last changed it; null while it is as first written.
  edited_at  timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index wall_step_notes_wall_idx on public.wall_step_notes (wall_id, step_no, created_at);

create trigger set_updated_at before update on public.wall_step_notes
  for each row execute function private.set_updated_at();

alter table public.wall_step_notes enable row level security;
-- Read by the members of the module; written only through the functions below.
create policy wall_step_notes_select on public.wall_step_notes
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));

-- What was written before, as the first note of its step.
insert into public.wall_step_notes (org_id, wall_id, step_no, author_id, body, created_at)
select w.org_id, s.wall_id, s.step_no, s.notes_by, s.notes, coalesce(s.notes_at, now())
  from public.wall_steps s
  join public.walls w on w.id = s.wall_id
 where s.notes is not null and length(btrim(s.notes)) > 0;

-- ── Adding one ───────────────────────────────────────────────────────────────

create or replace function public.wall_step_note_add(p_wall_id uuid, p_step_no int, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w      public.walls;
  v_key  text;
  v_note text := btrim(coalesce(p_note, ''));
  v_id   uuid;
begin
  -- The step's key decides the lock: a finished project still takes Installation's.
  select d.key into v_key
    from public.walls x
    join public.wall_step_definitions d on d.org_id = x.org_id and d.step_no = p_step_no
   where x.id = p_wall_id and x.org_id = private.jwt_org_id();
  w := private.wall_open_for_key(p_wall_id, v_key);
  if not exists (select 1 from public.wall_steps s where s.wall_id = w.id and s.step_no = p_step_no) then
    raise exception 'This project has no such step' using errcode = '23514';
  end if;
  if not private.wall_step_mine(w.id, p_step_no) then
    raise exception 'This step is with somebody else' using errcode = '42501';
  end if;
  if v_note = '' then
    raise exception 'A note needs words' using errcode = '23514';
  end if;
  if length(v_note) > 4000 then
    raise exception 'A note has four thousand characters at most' using errcode = '23514';
  end if;
  insert into public.wall_step_notes (org_id, wall_id, step_no, author_id, body)
  values (w.org_id, w.id, p_step_no, private.active_membership_id(), v_note)
  returning id into v_id;
  perform private.wall_log(w.id, p_step_no, 'step_note_set',
    jsonb_build_object('had', false, 'has', true, 'one', true));
  return v_id;
end;
$$;

-- ── Changing or removing one: its author, nobody else ───────────────────────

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
  if n.author_id is distinct from private.active_membership_id() then
    raise exception 'Only who wrote a note changes it' using errcode = '42501';
  end if;
  select d.key into v_key from public.wall_step_definitions d
   where d.org_id = n.org_id and d.step_no = n.step_no;
  perform private.wall_open_for_key(n.wall_id, v_key);
  return n;
end;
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
  update public.wall_step_notes set body = v_note, edited_at = now() where id = n.id;
  perform private.wall_log(n.wall_id, n.step_no, 'step_note_set',
    jsonb_build_object('had', true, 'has', true, 'one', true));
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
  perform private.wall_log(n.wall_id, n.step_no, 'step_note_set',
    jsonb_build_object('had', true, 'has', false, 'one', true));
end;
$$;

-- The single note's function, for a page still open from before: what it is
-- given becomes a signed note; being given nothing changes nothing.
create or replace function public.wall_step_note_set(p_wall_id uuid, p_step_no int, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if btrim(coalesce(p_note, '')) = '' then
    return;
  end if;
  perform public.wall_step_note_add(p_wall_id, p_step_no, p_note);
end;
$$;

revoke all on function private.wall_step_note_mine(uuid) from public, anon, authenticated;
revoke all on function
  public.wall_step_note_add(uuid, int, text),
  public.wall_step_note_edit(uuid, text),
  public.wall_step_note_remove(uuid),
  public.wall_step_note_set(uuid, int, text)
  from public, anon;
grant execute on function
  public.wall_step_note_add(uuid, int, text),
  public.wall_step_note_edit(uuid, text),
  public.wall_step_note_remove(uuid),
  public.wall_step_note_set(uuid, int, text)
  to authenticated;
