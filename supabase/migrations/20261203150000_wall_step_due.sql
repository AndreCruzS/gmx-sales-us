-- Display Walls · a step's own deadline.
--
-- Andre, 3 Dec: "no passo de production precisamos de um deadline próprio pra
-- ele… e não só ele mas praticamente todos que entram em produção (render etc.)
-- precisam indicar quando vão fazer a entrega."
--
-- Until now a step was late only by the stopwatch (days open against its SLA),
-- and the one date on a wall was the project's target deadline. Now any open
-- step can carry the date its team PROMISES to deliver by:
--
--   who says it    the step's team, or an admin — ahead of the step's turn too
--   what it does   the board calls a step late by its own date when it has one
--                  (and by the SLA only when it has none)
--   what it keeps  every date said, moved or taken back is a line in the history
--
-- A closed step takes no date; a date already on it stays as what was promised.

alter table wall_steps add column due_date date;

create or replace function public.wall_step_due(p_wall_id uuid, p_step_no int, p_due date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
  s public.wall_steps;
begin
  w := private.wall_open_for_write(p_wall_id);
  select * into s from public.wall_steps
   where wall_id = w.id and step_no = p_step_no
     for update;
  if not found then
    raise exception 'This wall has no step %', p_step_no using errcode = '23514';
  end if;
  if not (private.is_wall_admin()
          or coalesce(private.on_wall_team(private.wall_step_team(w.org_id, p_step_no)), false)) then
    raise exception 'This step belongs to another team' using errcode = '42501';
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
$$;

revoke all on function public.wall_step_due(uuid, int, date) from public, anon;
grant execute on function public.wall_step_due(uuid, int, date) to authenticated;

-- ── The board: each step's date, and the current step's ──────────────────────

drop function public.wall_board(boolean);

create function public.wall_board(p_include_archived boolean default false)
returns table (
  id                      uuid,
  code                    text,
  legacy_label            text,
  priority                boolean,
  archived_at             timestamptz,
  completed_at            timestamptz,
  target_deadline         date,
  created_at              timestamptz,
  account_id              uuid,
  account_name            text,
  account_city            text,
  account_state           text,
  parent_name             text,
  region                  text,
  sales_rep_id            uuid,
  current_step_no         int,
  current_step_started_at timestamptz,
  current_assignee_id     uuid,
  steps                   jsonb,
  current_step_due        date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  return query
    select w.id, w.code, w.legacy_label, w.priority, w.archived_at, w.completed_at,
           w.target_deadline, w.created_at,
           a.id, a.name, a.city, a.state, p.name, t.name,
           w.sales_rep_id,
           cur.step_no, cur.started_at, cur.assignee_id,
           coalesce((select jsonb_agg(jsonb_build_object('no', s.step_no, 'status', s.status,
                                                         'due', s.due_date)
                                      order by s.step_no)
                       from public.wall_steps s where s.wall_id = w.id), '[]'::jsonb),
           cur.due_date
    from public.walls w
    join public.accounts a on a.id = w.account_id
    left join public.accounts p on p.id = a.parent_account_id
    left join public.territories t on t.id = a.territory_id
    left join lateral (
      select s.step_no, s.started_at, s.assignee_id, s.due_date
      from public.wall_steps s
      where s.wall_id = w.id and s.status in ('in_progress', 'pending')
        and w.completed_at is null
      order by (s.status = 'in_progress') desc, s.step_no
      limit 1
    ) cur on true
    where w.org_id = private.jwt_org_id()
      and (p_include_archived or w.archived_at is null);
end;
$$;

revoke all on function public.wall_board(boolean) from public, anon;
grant execute on function public.wall_board(boolean) to authenticated;

-- ── One wall: its steps now say their date ───────────────────────────────────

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
      from public.wall_services x where x.wall_id = w.id), '[]'::jsonb))
  into v
  from public.walls w
  join public.accounts a on a.id = w.account_id
  left join public.accounts p on p.id = a.parent_account_id
  left join public.territories t on t.id = a.territory_id
  where w.id = p_wall_id and w.org_id = private.jwt_org_id();
  return v;
end;
$$;

