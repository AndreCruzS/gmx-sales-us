-- Display Walls — COMMENTS ON A RENDERING (Alex, through Andre, 15 Dec 2026:
-- "pra cada foto fazer um note individual ... nessa foto eu gostaria que
-- tivesse placas").
--
-- What is said about one picture is kept WITH that picture, at the version it
-- was said of: signed and clocked, as a step's notes are. Any member of the
-- module may say something; only its author changes or removes it. They are
-- the team's own: the approval page (wall_approval_guest_peek) does not read
-- this table, so the dealer never sees them.
--
-- Renderings only. A version that is removed takes what was said of it along.

create table public.wall_file_comments (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations (id),
  wall_id    uuid not null references public.walls (id) on delete cascade,
  file_id    uuid not null references public.wall_files (id) on delete cascade,
  author_id  uuid not null references public.memberships (id),
  body       text not null check (length(btrim(body)) > 0 and length(body) <= 4000),
  -- When its author last changed it; null while it is as first written.
  edited_at  timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index wall_file_comments_wall_idx on public.wall_file_comments (wall_id, created_at);
create index wall_file_comments_file_idx on public.wall_file_comments (file_id);

create trigger set_updated_at before update on public.wall_file_comments
  for each row execute function private.set_updated_at();

alter table public.wall_file_comments enable row level security;
-- Read by the members of the module; written only through the functions below.
create policy wall_file_comments_select on public.wall_file_comments
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));

-- What was typed, trimmed, or the reason it is not taken.
create or replace function private.wall_file_comment_words(p_body text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_body, ''), E' \t\r\n');
begin
  if v = '' then
    raise exception 'A comment needs words' using errcode = '23514';
  end if;
  if length(v) > 4000 then
    raise exception 'A comment has four thousand characters at most' using errcode = '23514';
  end if;
  return v;
end;
$$;

-- One line of the project's history, on Design & Rendering's step.
create or replace function private.wall_file_comment_log(p_file public.wall_files, p_did text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.wall_log(p_file.wall_id,
    (select d.step_no from public.wall_step_definitions d
      where d.org_id = p_file.org_id and d.key = 'renderings'),
    'file_comment', jsonb_build_object('did', p_did, 'file', p_file.file_name));
end;
$$;

create or replace function public.wall_file_comment_add(p_file_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  f    public.wall_files;
  v_id uuid;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  select * into f from public.wall_files
   where id = p_file_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'No such file' using errcode = '23514';
  end if;
  if f.kind::text <> 'rendering' then
    raise exception 'Comments are kept on renderings' using errcode = '23514';
  end if;
  perform private.wall_open_for_write(f.wall_id);
  insert into public.wall_file_comments (org_id, wall_id, file_id, author_id, body)
  values (f.org_id, f.wall_id, f.id, private.active_membership_id(), private.wall_file_comment_words(p_body))
  returning id into v_id;
  perform private.wall_file_comment_log(f, 'added');
  return v_id;
end;
$$;

-- The comment, when it is this session's to change; else the reason it is not.
create or replace function private.wall_file_comment_mine(p_comment_id uuid)
returns public.wall_file_comments
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.wall_file_comments;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  select * into c from public.wall_file_comments
   where id = p_comment_id and org_id = private.jwt_org_id()
     for update;
  if not found then
    raise exception 'No such comment' using errcode = '23514';
  end if;
  if c.author_id is distinct from private.active_membership_id() then
    raise exception 'Only who wrote a comment changes it' using errcode = '42501';
  end if;
  perform private.wall_open_for_write(c.wall_id);
  return c;
end;
$$;

create or replace function public.wall_file_comment_edit(p_comment_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.wall_file_comments := private.wall_file_comment_mine(p_comment_id);
  v text := private.wall_file_comment_words(p_body);
  f public.wall_files;
begin
  if c.body = v then
    return;
  end if;
  update public.wall_file_comments set body = v, edited_at = now() where id = c.id;
  select * into f from public.wall_files where id = c.file_id;
  perform private.wall_file_comment_log(f, 'changed');
end;
$$;

create or replace function public.wall_file_comment_remove(p_comment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.wall_file_comments := private.wall_file_comment_mine(p_comment_id);
  f public.wall_files;
begin
  select * into f from public.wall_files where id = c.file_id;
  delete from public.wall_file_comments where id = c.id;
  perform private.wall_file_comment_log(f, 'removed');
end;
$$;

revoke all on function
  private.wall_file_comment_words(text),
  private.wall_file_comment_log(public.wall_files, text),
  private.wall_file_comment_mine(uuid)
  from public, anon, authenticated;
revoke all on function
  public.wall_file_comment_add(uuid, text),
  public.wall_file_comment_edit(uuid, text),
  public.wall_file_comment_remove(uuid)
  from public, anon;
grant execute on function
  public.wall_file_comment_add(uuid, text),
  public.wall_file_comment_edit(uuid, text),
  public.wall_file_comment_remove(uuid)
  to authenticated;
