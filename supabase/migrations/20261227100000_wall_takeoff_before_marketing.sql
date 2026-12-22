-- Display Walls — TAKE-OFF COMES BEFORE MARKETING (the team's ask to Andre,
-- 22 Dec 2026: "colocar o marketing para o 5 e o takeoff para o 4").
--
-- The two steps trade numbers: 4 · Take-Off, 5 · Marketing. Everything that
-- says which step it belongs to by NUMBER moves with them (the definitions,
-- each project's steps, who they are with, their notes, the history), so a
-- project keeps what it had, where it had it, under the new number. Files,
-- the checklist and the take-off's approvals go by the step's key and do not
-- move at all.
--
-- A page left open from before still believes 4 is Marketing. So the calls
-- that take a step's number now also take its KEY, and a call that names the
-- wrong step, or names none for a step that has moved, is refused with a word
-- to reload. private.wall_steps_moved remembers which steps moved, and where.

create table private.wall_steps_moved (
  org_id   uuid not null references public.organizations (id) on delete cascade,
  key      text not null,
  moved_at timestamptz not null default now(),
  primary key (org_id, key)
);
alter table private.wall_steps_moved enable row level security;
revoke all on private.wall_steps_moved from public, anon, authenticated;

do $swap$
declare
  o record;
begin
  for o in
    select m.org_id, m.step_no as a, t.step_no as b
      from public.wall_step_definitions m
      join public.wall_step_definitions t on t.org_id = m.org_id and t.key = 'takeoff'
     where m.key = 'marketing' and t.step_no = m.step_no + 1
  loop
    -- (org_id, step_no), (wall_id, step_no) and (wall_id, step_no, membership_id)
    -- are unique and checked row by row: the numbers step aside before they trade.
    update public.wall_step_definitions set step_no = step_no + 1000
     where org_id = o.org_id and step_no in (o.a, o.b);
    update public.wall_step_definitions
       set step_no = case step_no when o.a + 1000 then o.b else o.a end
     where org_id = o.org_id and step_no >= 1000;

    update public.wall_steps set step_no = step_no + 1000
     where org_id = o.org_id and step_no in (o.a, o.b);
    update public.wall_steps
       set step_no = case step_no when o.a + 1000 then o.b else o.a end
     where org_id = o.org_id and step_no >= 1000;

    update public.wall_step_people set step_no = step_no + 1000
     where org_id = o.org_id and step_no in (o.a, o.b);
    update public.wall_step_people
       set step_no = case step_no when o.a + 1000 then o.b else o.a end
     where org_id = o.org_id and step_no >= 1000;

    update public.wall_step_notes
       set step_no = case step_no when o.a then o.b else o.a end
     where org_id = o.org_id and step_no in (o.a, o.b);

    update public.wall_events
       set step_no = case step_no when o.a then o.b else o.a end
     where org_id = o.org_id and step_no in (o.a, o.b);

    insert into private.wall_steps_moved (org_id, key)
    values (o.org_id, 'marketing'), (o.org_id, 'takeoff')
    on conflict do nothing;
  end loop;
end;
$swap$;

-- Is this the step the caller means? Nothing to say of a number no step has:
-- each function has its own word for that.
create function private.wall_step_meant(p_wall_id uuid, p_step_no int, p_key text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_key text;
begin
  select x.org_id, d.key into v_org, v_key
    from public.walls x
    join public.wall_step_definitions d on d.org_id = x.org_id and d.step_no = p_step_no
   where x.id = p_wall_id and x.org_id = private.jwt_org_id();
  if v_key is null then
    return;
  end if;
  if (p_key is not null and p_key <> v_key)
     or (p_key is null and exists (select 1 from private.wall_steps_moved m
                                    where m.org_id = v_org and m.key = v_key)) then
    raise exception 'The steps changed order. Reload the page and try again.' using errcode = '55000';
  end if;
end;
$$;
revoke all on function private.wall_step_meant(uuid, int, text) from public, anon, authenticated;

-- A new organisation starts in the new order.
CREATE OR REPLACE FUNCTION private.wall_setup_org(p_org uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Eight teams: Architecture had the step that is now part of step 1.
  insert into public.wall_teams (org_id, key, name, sort)
  select p_org, v.key, v.name, v.sort
  from (values
    ('sales',                'Sales',                  1),
    ('design',               'Design / Rendering',     3),
    ('marketing',            'Marketing',              4),
    ('technical_ops',        'Technical / Ops',        5),
    ('marketing_production', 'Marketing / Production', 6),
    ('warehouse',            'Warehouse',              7),
    ('logistics',            'Logistics',              8),
    ('installation',         'Installation',           9)
  ) as v(key, name, sort)
  on conflict (org_id, key) do nothing;

  -- Steps only for an organisation that has none: one that has them may have
  -- reordered them, and a step number is taken or it is not.
  if not exists (select 1 from public.wall_step_definitions d where d.org_id = p_org) then
    insert into public.wall_step_definitions (org_id, step_no, key, name, team_id)
    select p_org, v.step_no, v.key, v.name, t.id
    from (values
      (1, 'general',      'General & Intake',    'sales'),
      (2, 'renderings',   'Design & Rendering',  'design'),
      -- The project's owner talks to the dealer: step 1's team has it.
      (3, 'approval',     'Dealer Approval',     'sales'),
      (4, 'takeoff',      'Take-Off',            'technical_ops'),
      (5, 'marketing',    'Marketing',           'marketing'),
      (6, 'signage',      'Plaques & Signage',   'marketing_production'),
      (7, 'production',   'Production',          'warehouse'),
      (8, 'shipping',     'Shipping & Delivery', 'logistics'),
      (9, 'installation', 'Installation',        'installation')
    ) as v(step_no, key, name, team_key)
    join public.wall_teams t on t.org_id = p_org and t.key = v.team_key;
  end if;
end;
$function$;

-- The calls that take a step's number: they take its key too.

drop function public.wall_step_action(uuid, integer, text, text);
CREATE FUNCTION public.wall_step_action(p_wall_id uuid, p_step_no integer, p_action text, p_reason text DEFAULT NULL::text, p_key text DEFAULT NULL::text)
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
  perform private.wall_step_meant(p_wall_id, p_step_no, p_key);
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
    -- Dealer Approval closes by the dealer's answer (wall_approval_answer), and
    -- while it has not, Design & Rendering closes by being sent for approval
    -- (wall_approval_send). Once the dealer answered, or an admin skipped the
    -- asking, step 2 is a step like any other.
    if p_step_no is not distinct from private.wall_step_no(w.org_id, 'approval') then
      raise exception 'Say what the dealer answered instead' using errcode = '23514';
    end if;
    if p_step_no is not distinct from private.wall_step_no(w.org_id, 'renderings')
       and exists (select 1 from public.wall_steps a
                    where a.wall_id = w.id
                      and a.step_no = private.wall_step_no(w.org_id, 'approval')
                      and a.status not in ('completed', 'skipped')) then
      raise exception 'Send the renderings for approval instead' using errcode = '23514';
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
    -- Dealer Approval skipped with a round waiting: nobody will answer it.
    if p_step_no is not distinct from private.wall_step_no(w.org_id, 'approval') then
      update public.wall_approval_rounds
         set answer = 'withdrawn', answered_at = now(), answered_by = v_me
       where wall_id = w.id and answer is null;
    end if;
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
revoke all on function public.wall_step_action(uuid, integer, text, text, text) from public, anon;
grant execute on function public.wall_step_action(uuid, integer, text, text, text) to authenticated;

drop function public.wall_step_due(uuid, integer, date);
CREATE FUNCTION public.wall_step_due(p_wall_id uuid, p_step_no integer, p_due date, p_key text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w public.walls;
  s public.wall_steps;
begin
  perform private.wall_step_meant(p_wall_id, p_step_no, p_key);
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
revoke all on function public.wall_step_due(uuid, integer, date, text) from public, anon;
grant execute on function public.wall_step_due(uuid, integer, date, text) to authenticated;

drop function public.wall_step_people_set(uuid, integer, uuid[]);
CREATE FUNCTION public.wall_step_people_set(p_wall_id uuid, p_step_no integer, p_people uuid[], p_key text DEFAULT NULL::text)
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
  perform private.wall_step_meant(p_wall_id, p_step_no, p_key);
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
revoke all on function public.wall_step_people_set(uuid, integer, uuid[], text) from public, anon;
grant execute on function public.wall_step_people_set(uuid, integer, uuid[], text) to authenticated;

drop function public.wall_step_note_add(uuid, integer, text);
CREATE FUNCTION public.wall_step_note_add(p_wall_id uuid, p_step_no integer, p_note text, p_key text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w      public.walls;
  v_key  text;
  v_note text := btrim(coalesce(p_note, ''));
  v_id   uuid;
begin
  perform private.wall_step_meant(p_wall_id, p_step_no, p_key);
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
$function$;
revoke all on function public.wall_step_note_add(uuid, integer, text, text) from public, anon;
grant execute on function public.wall_step_note_add(uuid, integer, text, text) to authenticated;

-- An old page's box: it says no key, so it is refused where the steps moved.
CREATE OR REPLACE FUNCTION public.wall_step_note_set(p_wall_id uuid, p_step_no integer, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if btrim(coalesce(p_note, '')) = '' then
    return;
  end if;
  perform public.wall_step_note_add(p_wall_id, p_step_no, p_note);
end;
$function$;
