-- Display Walls: the INITIAL renderings and the FINAL ones apart; the same in
-- Marketing.
--
-- Until now every rendering of a wall sat in one drawer (`rendering`). Design
-- makes a first round, the dealer answers, and a final round follows; with one
-- drawer nobody could tell which picture was the one that was settled on
-- (Gabriela, 2026-12-04: "se não vai ficar os renders todos juntos").
-- Alexandre asked the same of Marketing the same day: the first material and
-- the final one, apart.
--
-- So each of the two steps has a second drawer, `final_rendering` and
-- `final_marketing`, on the same step and for the same team. What is already
-- stored stays in `rendering` and `marketing`, which the screen now calls
-- "Initial renderings" and "Initial marketing material": no row changes here.
--
-- And a document can be MOVED between an initial drawer and its final one —
-- the whole document, every version with it — so what was approved becomes
-- final without being uploaded again, and goes back if that was a mistake.
-- Nothing else moves: a drawer decides the step and the team, and a document
-- changing those would be a different document. The history says what moved,
-- from where to where.

alter table public.wall_files drop constraint wall_files_kind_check;
alter table public.wall_files add constraint wall_files_kind_check
  check (kind in ('surface_photo', 'drawing', 'rendering', 'final_rendering', 'before_photo',
                  'marketing', 'final_marketing', 'takeoff', 'signage_art', 'shipping',
                  'during_photo', 'completed_photo', 'additional'));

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
    when 'shipping'        then 'shipping'
    when 'during_photo'    then 'installation'
    when 'completed_photo' then 'installation'
  end;
$$;

-- The one drawer a document may be moved to: its initial drawer's final one,
-- or back. Null for every drawer that has no such pair.
create or replace function private.wall_file_move_target(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'rendering'       then 'final_rendering'
    when 'final_rendering' then 'rendering'
    when 'marketing'       then 'final_marketing'
    when 'final_marketing' then 'marketing'
  end;
$$;

-- Named by ANY of its versions (the screen holds the newest), the document
-- goes to the other drawer of its pair with every version it has.
create or replace function public.wall_file_move(p_file_id uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w      public.walls;
  f      public.wall_files;
  v_name text;
begin
  select * into f from public.wall_files
   where id = p_file_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'File not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_write(f.wall_id);
  -- Read again under the wall's lock: somebody may have moved or removed it.
  select * into f from public.wall_files where id = p_file_id;
  if not found then
    raise exception 'File not found' using errcode = '42501';
  end if;

  -- A drawer named by nothing (null) is no drawer either.
  if p_kind is null or p_kind is distinct from private.wall_file_move_target(f.kind) then
    raise exception 'That document stays in its drawer' using errcode = '23514';
  end if;
  if not private.wall_can_write_key(w.org_id, private.wall_file_step_key(f.kind)) then
    raise exception 'Only the drawer''s team moves a document' using errcode = '42501';
  end if;

  update public.wall_files set kind = p_kind where doc_id = f.doc_id;
  select x.file_name into v_name from public.wall_files x
   where x.doc_id = f.doc_id order by x.version_no desc limit 1;

  perform private.wall_log(w.id,
    private.wall_step_no(w.org_id, private.wall_file_step_key(p_kind)), 'file_moved',
    jsonb_build_object('doc_id', f.doc_id, 'name', v_name, 'from', f.kind, 'to', p_kind));
end;
$$;

revoke all on function private.wall_file_move_target(text) from public, anon, authenticated;
revoke all on function public.wall_file_move(uuid, text) from public, anon;
grant execute on function public.wall_file_move(uuid, text) to authenticated;
