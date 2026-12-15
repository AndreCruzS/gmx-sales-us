-- Display Walls — THE PEN (Alex, 15 Dec 2026: "uma caneta ... desenhar de
-- cima, pra dizer, olha, isso aqui tem medida tal").
--
-- A drawing over a rendering belongs to a COMMENT on it: signed, kept with the
-- version it was drawn on, the team's own. It is not painted into the picture:
-- it is kept beside it as lines and short texts, each point a fraction of the
-- picture's width and height, so the file itself is never touched.
--
--   [{"kind":"line","points":[[0.1,0.2],[0.3,0.2]]},
--    {"kind":"text","at":[0.2,0.18],"text":"96 in"}]
--
-- A comment now needs words OR a drawing. Its words can be changed; a drawing
-- is made once, and goes with its comment.

alter table public.wall_file_comments add column marks jsonb;
alter table public.wall_file_comments drop constraint wall_file_comments_body_check;
alter table public.wall_file_comments add constraint wall_file_comments_body_check
  check (length(body) <= 4000 and (length(btrim(body)) > 0 or marks is not null));

-- A point of a picture: two numbers from 0 to 1.
create or replace function private.wall_mark_point_ok(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    case when jsonb_typeof(p) = 'array' then
      case when jsonb_array_length(p) = 2
            and jsonb_typeof(p -> 0) = 'number' and jsonb_typeof(p -> 1) = 'number'
        then (p ->> 0)::numeric between 0 and 1 and (p ->> 1)::numeric between 0 and 1
      end
    end, false);
$$;

-- The drawing as it is kept, null when there is none, or the reason it is not taken.
create or replace function private.wall_file_comment_marks(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  m   jsonb;
  t   text;
  v   jsonb := '[]'::jsonb;
begin
  if p is null or jsonb_typeof(p) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p) <> 'array' then
    raise exception 'That is not a drawing' using errcode = '23514';
  end if;
  if jsonb_array_length(p) = 0 then
    return null;
  end if;
  if jsonb_array_length(p) > 200 or length(p::text) > 300000 then
    raise exception 'There is too much on this drawing' using errcode = '23514';
  end if;
  for m in select e from jsonb_array_elements(p) e loop
    if m ->> 'kind' = 'line' and jsonb_typeof(m -> 'points') = 'array' then
      if jsonb_array_length(m -> 'points') = 0
         or exists (select 1 from jsonb_array_elements(m -> 'points') q
                     where not private.wall_mark_point_ok(q)) then
        raise exception 'That is not a drawing' using errcode = '23514';
      end if;
      v := v || jsonb_build_array(jsonb_build_object('kind', 'line', 'points', m -> 'points'));
    elsif m ->> 'kind' = 'text' and private.wall_mark_point_ok(m -> 'at') then
      t := btrim(coalesce(m ->> 'text', ''), E' \t\r\n');
      if t = '' or length(t) > 30 then
        raise exception 'A text on the picture has one to thirty characters' using errcode = '23514';
      end if;
      v := v || jsonb_build_array(jsonb_build_object('kind', 'text', 'at', m -> 'at', 'text', t));
    else
      raise exception 'That is not a drawing' using errcode = '23514';
    end if;
  end loop;
  return v;
end;
$$;

-- What was typed, trimmed. Empty is taken only when a drawing speaks for it.
drop function private.wall_file_comment_words(text);
create function private.wall_file_comment_words(p_body text, p_drawn boolean)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_body, ''), E' \t\r\n');
begin
  if v = '' and not p_drawn then
    raise exception 'A comment needs words' using errcode = '23514';
  end if;
  if length(v) > 4000 then
    raise exception 'A comment has four thousand characters at most' using errcode = '23514';
  end if;
  return v;
end;
$$;

-- One function, not two of the same name: the page that is already open calls
-- it without a drawing and is answered as before.
drop function public.wall_file_comment_add(uuid, text);
create function public.wall_file_comment_add(p_file_id uuid, p_body text, p_marks jsonb default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  f    public.wall_files;
  v_id uuid;
  v_marks jsonb;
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
  v_marks := private.wall_file_comment_marks(p_marks);
  insert into public.wall_file_comments (org_id, wall_id, file_id, author_id, body, marks)
  values (f.org_id, f.wall_id, f.id, private.active_membership_id(),
          private.wall_file_comment_words(p_body, v_marks is not null), v_marks)
  returning id into v_id;
  perform private.wall_file_comment_log(f, case when v_marks is null then 'added' else 'drew' end);
  return v_id;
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
  v text := private.wall_file_comment_words(p_body, c.marks is not null);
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

revoke all on function
  private.wall_mark_point_ok(jsonb),
  private.wall_file_comment_marks(jsonb),
  private.wall_file_comment_words(text, boolean)
  from public, anon, authenticated;
revoke all on function public.wall_file_comment_add(uuid, text, jsonb) from public, anon;
grant execute on function public.wall_file_comment_add(uuid, text, jsonb) to authenticated;

notify pgrst, 'reload schema';
