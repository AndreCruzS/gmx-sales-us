-- Display Walls: whoever starts a step by hand has it.
--
-- "Start now" (a module admin starting a step out of order) put the step in
-- progress and left it with nobody: the line under the step's name still read
-- "nobody assigned", and the name had to be picked a second time in "With".
-- Gabriela, 2026-12-04, expected the name to be there after the click.
--
-- So the start takes the step for who pressed it — only when nobody has it; a
-- step already given to somebody stays with them. One line in the history
-- says both ("started … out of order and has it"). A step that starts BY
-- ITSELF, because the one before it was closed, is still nobody's: nobody
-- pressed anything.
--
-- The function is the one of 20261202150000 with its last branch changed.

create or replace function public.wall_step_action(
  p_wall_id uuid, p_step_no int, p_action text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  s        public.wall_steps;
  v_admin  boolean;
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
    if not (v_admin or private.on_wall_team(private.wall_step_team(w.org_id, p_step_no))) then
      raise exception 'This step belongs to another team' using errcode = '42501';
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
  if w.completed_at is not null and p_action <> 'reopen' then
    raise exception 'This wall is finished; reopen a step first' using errcode = '23514';
  end if;

  if p_action = 'complete' then
    if s.status <> 'in_progress' then
      raise exception 'Only a step in progress can be completed' using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'completed', finished_at = now(),
           finished_by = private.active_membership_id()
     where id = s.id;
    perform private.wall_log(w.id, p_step_no, 'step_completed', jsonb_build_object(
      'days', round((extract(epoch from now() - coalesce(s.started_at, now())) / 86400)::numeric, 1)));
    perform private.wall_advance(w.id);

  elsif p_action = 'skip' then
    if s.status not in ('pending', 'in_progress') then
      raise exception 'This step is already closed' using errcode = '23514';
    end if;
    if v_reason is null then
      raise exception 'Say why this step is skipped' using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'skipped', finished_at = now(),
           finished_by = private.active_membership_id(), skip_reason = v_reason
     where id = s.id;
    perform private.wall_log(w.id, p_step_no, 'step_skipped',
                             jsonb_build_object('reason', v_reason));
    perform private.wall_advance(w.id);

  elsif p_action = 'reopen' then
    if s.status not in ('completed', 'skipped') then
      raise exception 'Only a closed step can be reopened' using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'in_progress', finished_at = null, finished_by = null,
           skip_reason = null, started_at = now()
     where id = s.id;
    perform private.wall_log(w.id, p_step_no, 'step_reopened');
    if w.completed_at is not null then
      update public.walls set completed_at = null, completed_by = null where id = w.id;
      perform private.wall_log(w.id, null, 'wall_reopened');
    end if;

  else -- start
    if s.status <> 'pending' then
      raise exception 'Only a step that has not started can be started' using errcode = '23514';
    end if;
    -- Whoever starts it has it, unless somebody already does.
    update public.wall_steps
       set status = 'in_progress', started_at = now(),
           assignee_id = coalesce(assignee_id, private.active_membership_id())
     where id = s.id;
    perform private.wall_log(w.id, p_step_no, 'step_started',
      case when s.assignee_id is null and private.active_membership_id() is not null
           then '{"auto": false, "took": true}'::jsonb
           else '{"auto": false}'::jsonb end);
  end if;
end;
$$;
