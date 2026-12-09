-- Display Walls — people on a step, the project's owner, the store's contact.
--
-- The team that runs the module said on 8 December how the work really goes
-- (docs/superpowers/specs/2026-12-08-display-walls-flow-after-meeting-design.md,
-- "Delivery 1 — People"):
--
-- A STEP IS WITH PEOPLE. Work is given to persons, several at a time, and
-- whoever has a step may work it: write its fields, add its documents,
-- complete it, pass it on. `wall_steps.assignee_id` named one; the people are
-- now rows of `wall_step_people`. A row STAYS when the person is taken off
-- (`removed_at`), because `told_at` — the day the "this step is yours" e-mail
-- went — must be remembered: nobody is told twice, even put back later.
--
-- THE RIGHT TO WORK A STEP is: a module admin, or on the step's team, or with
-- the step on that project. Sixteen functions ask `private.wall_can_write_key
-- (org, key)`, which never knew the project. Every one of them finds the
-- project first through `private.wall_for_write`, so that function now leaves
-- the project's id in a setting that lasts the transaction ('walls.wall'), and
-- the key check reads it. A caller cannot aim it at another project: the id is
-- written from the row the function itself locked.
--
-- A PROJECT HAS AN OWNER, NOT A SALES REP. A display wall is a sample
-- coordinated by whoever asks for it. The owner is chosen when the project is
-- started and is the first person with step 1. `sales_rep_id` stays, filled as
-- before with the account's keeper, and nothing reads it.
--
-- WHOEVER ASKS FOR WALLS STARTS HER OWN: step 1's team searches every account
-- of the organisation and may add a yard, whatever the person may see in the
-- rest of Maximo Channel.
--
-- THE NEXT STEP STARTS BY ITSELF even with another one open: the first step
-- after the one closed that is not closed starts if it is waiting and no step
-- before it is still open. So two open steps both have to close before the
-- one after them starts, in whichever order; and skipping a step further on
-- starts nothing while the work is still behind it.

-- ── Who is with a step ───────────────────────────────────────────────────────

create table public.wall_step_people (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  wall_id       uuid not null references public.walls (id) on delete cascade,
  step_no       int  not null check (step_no > 0),
  membership_id uuid not null references public.memberships (id),
  added_by      uuid references public.memberships (id),
  added_at      timestamptz not null default now(),
  -- Off the step. The row is kept for what it remembers.
  removed_at    timestamptz,
  -- When the e-mail saying "this step is yours" went (or when the person put
  -- themself on it, or started it: nobody e-mails themself).
  told_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (wall_id, step_no, membership_id)
);
create index wall_step_people_member_idx
  on public.wall_step_people (membership_id) where removed_at is null;
create trigger set_updated_at before update on public.wall_step_people
  for each row execute function private.set_updated_at();
alter table public.wall_step_people enable row level security;
create policy wall_step_people_select on public.wall_step_people
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));

-- The one assignee a step had, carried over. Nobody was e-mailed about it and
-- nobody will be now: it is old news.
insert into public.wall_step_people (org_id, wall_id, step_no, membership_id, added_at, told_at)
select s.org_id, s.wall_id, s.step_no, s.assignee_id, coalesce(s.started_at, s.created_at), now()
  from public.wall_steps s
 where s.assignee_id is not null;

-- Somebody taken out of the module is taken off every step.
create or replace function private.wall_step_people_on_leave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.wall_step_people
     set removed_at = now()
   where membership_id = old.membership_id and removed_at is null;
  return old;
end;
$$;
create trigger wall_step_people_on_leave after delete on public.wall_members
  for each row execute function private.wall_step_people_on_leave();

-- ── The right to work a step ─────────────────────────────────────────────────

create or replace function private.wall_is_person(p_org uuid, p_membership uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.wall_members wm
      join public.memberships m on m.id = wm.membership_id
     where wm.membership_id = p_membership and wm.org_id = p_org and m.status = 'active');
$$;

create or replace function private.wall_with_step(p_wall uuid, p_step_no int)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_wall is not null and p_step_no is not null and exists (
    select 1 from public.wall_step_people p
     where p.wall_id = p_wall and p.step_no = p_step_no
       and p.membership_id = private.active_membership_id()
       and p.removed_at is null);
$$;

create or replace function private.wall_step_mine(p_wall uuid, p_step_no int)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_wall_admin()
      or coalesce((select private.on_wall_team(private.wall_step_team(w.org_id, p_step_no))
                     from public.walls w where w.id = p_wall), false)
      or private.wall_with_step(p_wall, p_step_no);
$$;

-- Finds the project for a write, and says which one it is to the checks that
-- follow in the same transaction.
create or replace function private.wall_for_write(p_wall uuid)
returns public.walls
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  select * into w from public.walls
   where id = p_wall and org_id = private.jwt_org_id()
     for update;
  if not found then
    raise exception 'Wall not found' using errcode = '42501';
  end if;
  perform set_config('walls.wall', w.id::text, true);
  return w;
end;
$$;

create or replace function private.wall_can_write_key(p_org uuid, p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_wall_admin()
      or coalesce(private.on_wall_team(
           private.wall_step_team(p_org, private.wall_step_no(p_org, p_key))), false)
      or private.wall_with_step(
           nullif(current_setting('walls.wall', true), '')::uuid,
           private.wall_step_no(p_org, p_key));
$$;

-- ── The next step starts by itself ───────────────────────────────────────────

drop function private.wall_advance(uuid);
create function private.wall_advance(p_wall uuid, p_after int default 0)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_no     int;
  v_status text;
begin
  -- The first step after the one just closed that is not closed.
  select s.step_no, s.status::text into v_no, v_status
    from public.wall_steps s
   where s.wall_id = p_wall and s.step_no > coalesce(p_after, 0)
     and s.status not in ('completed', 'skipped')
   order by s.step_no
   limit 1;
  -- Nothing left, or it is already open: nothing starts.
  if not found or v_status <> 'pending' then
    return;
  end if;
  -- Work is still open before it: it waits for that.
  if exists (select 1 from public.wall_steps s
              where s.wall_id = p_wall and s.step_no < v_no and s.status = 'in_progress') then
    return;
  end if;
  update public.wall_steps
     set status = 'in_progress', started_at = now()
   where wall_id = p_wall and step_no = v_no;
  perform private.wall_log(p_wall, v_no, 'step_started', '{"auto": true}'::jsonb);
end;
$$;

-- ── Giving a step ────────────────────────────────────────────────────────────

create or replace function public.wall_step_people_set(
  p_wall_id uuid, p_step_no int, p_people uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
  if w.completed_at is not null then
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
$$;

drop function public.wall_step_assign(uuid, int, uuid);

-- ── Moving a step ────────────────────────────────────────────────────────────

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
  if w.completed_at is not null and p_action <> 'reopen' then
    raise exception 'This wall is finished; reopen a step first' using errcode = '23514';
  end if;

  if p_action = 'complete' then
    if s.status <> 'in_progress' then
      raise exception 'Only a step in progress can be completed' using errcode = '23514';
    end if;
    update public.wall_steps
       set status = 'completed', finished_at = now(), finished_by = v_me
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
    if w.completed_at is not null then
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
$$;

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
$$;

-- The distributors' branches, for whoever may write a delivery: the step's
-- team, an admin, or somebody with a shipping step on any project.
create or replace function public.wall_distributor_branches()
returns table (id uuid, label text)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, private.wall_branch_label(b.id)
  from public.distributor_branches b
  where b.org_id = private.jwt_org_id()
    and (private.wall_can_write_key(private.jwt_org_id(), 'shipping')
         or exists (
           select 1 from public.wall_step_people p
            where p.org_id = private.jwt_org_id()
              and p.membership_id = private.active_membership_id()
              and p.removed_at is null
              and p.step_no = private.wall_step_no(private.jwt_org_id(), 'shipping')))
  order by 2;
$$;

-- ── The store's point of contact ─────────────────────────────────────────────

alter table public.walls
  add column contact_name  text,
  add column contact_phone text,
  add column contact_email text,
  add column store_street  text,
  add column store_city    text,
  add column store_state   text,
  add column store_zip     text;

-- ── Starting a project ───────────────────────────────────────────────────────

drop function public.wall_create(uuid, uuid, boolean, date, text);
create function public.wall_create(
  p_account_id      uuid,
  p_owner_id        uuid default null,
  p_priority        boolean default false,
  p_target_deadline date default null,
  p_display_type    text default null,
  p_contact         jsonb default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org     uuid := private.jwt_org_id();
  v_me      uuid := private.active_membership_id();
  v_admin   boolean := private.is_wall_admin();
  v_owner   uuid := coalesce(p_owner_id, private.active_membership_id());
  v_keeper  uuid;
  v_contact jsonb := coalesce(p_contact, '{}'::jsonb);
  v_id      uuid;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  if not (v_admin or private.on_wall_team(private.wall_step_team(v_org, 1))) then
    raise exception 'Only the Sales team or a Display Walls admin starts a wall'
      using errcode = '42501';
  end if;
  if coalesce(p_priority, false) and not v_admin then
    raise exception 'Only a Display Walls admin sets priority' using errcode = '42501';
  end if;

  -- Any account of the organisation: whoever starts projects is not asked what
  -- they may see in the rest of the app.
  select a.owner_id into v_keeper from public.accounts a
   where a.id = p_account_id and a.org_id = v_org;
  if not found then
    raise exception 'Account not found' using errcode = '42501';
  end if;
  if v_owner is null or not private.wall_is_person(v_org, v_owner) then
    raise exception 'The project owner must be in Display Walls' using errcode = '23514';
  end if;
  if jsonb_typeof(v_contact) <> 'object' or exists (
       select 1 from jsonb_object_keys(v_contact) as j(key)
        where j.key <> all (array['contact_name', 'contact_phone', 'contact_email',
                                  'store_street', 'store_city', 'store_state', 'store_zip'])) then
    raise exception 'Unknown field in the point of contact' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_each_text(v_contact) e where char_length(e.value) > 200) then
    raise exception 'That is too long for the point of contact' using errcode = '23514';
  end if;

  insert into public.walls (org_id, account_id, sales_rep_id, owner_id, priority, target_deadline,
                            display_type, created_by,
                            contact_name, contact_phone, contact_email,
                            store_street, store_city, store_state, store_zip)
  values (v_org, p_account_id, v_keeper, v_owner, coalesce(p_priority, false),
          p_target_deadline, nullif(btrim(p_display_type), ''), v_me,
          nullif(btrim(v_contact ->> 'contact_name'), ''),
          nullif(btrim(v_contact ->> 'contact_phone'), ''),
          nullif(btrim(v_contact ->> 'contact_email'), ''),
          nullif(btrim(v_contact ->> 'store_street'), ''),
          nullif(btrim(v_contact ->> 'store_city'), ''),
          nullif(btrim(v_contact ->> 'store_state'), ''),
          nullif(btrim(v_contact ->> 'store_zip'), ''))
  returning id into v_id;

  insert into public.wall_steps (org_id, wall_id, step_no)
  select v_org, v_id, d.step_no
  from public.wall_step_definitions d
  where d.org_id = v_org;

  -- The owner is the first person with step 1; she is owed an e-mail unless
  -- she is the one starting the project.
  insert into public.wall_step_people (org_id, wall_id, step_no, membership_id, added_by, told_at)
  select v_org, v_id, min(d.step_no), v_owner, v_me, case when v_owner = v_me then now() end
    from public.wall_step_definitions d
   where d.org_id = v_org
  having min(d.step_no) is not null;

  perform private.wall_log(v_id, null, 'wall_created');
  perform private.wall_advance(v_id, 0);
  return v_id;
end;
$$;

-- ── The general fields ───────────────────────────────────────────────────────

create or replace function public.wall_update(p_wall_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
  end loop;
end;
$$;

-- ── Which account ────────────────────────────────────────────────────────────

drop function public.wall_account_search(text);
create function public.wall_account_search(p_q text)
returns table (
  id          uuid,
  name        text,
  city        text,
  state       text,
  parent_name text,
  region      text,
  owner_id    uuid,
  -- The account's own street, for the store's address to start from. The
  -- project page already shows it to every member of the module.
  address     text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.jwt_org_id();
  v_pat   text := '%' || replace(replace(btrim(coalesce(p_q, '')), '%', '\%'), '_', '\_') || '%';
begin
  if not (private.is_wall_admin() or private.on_wall_team(private.wall_step_team(v_org, 1))) then
    raise exception 'Only the Sales team or a Display Walls admin starts a wall'
      using errcode = '42501';
  end if;
  -- Every account of the organisation, by its name and its town, and no more
  -- of it than the name, the address, the banner and the region.
  return query
    select a.id, a.name, a.city, a.state, p.name, t.name, a.owner_id, a.address
    from public.accounts a
    left join public.accounts p on p.id = a.parent_account_id
    left join public.territories t on t.id = a.territory_id
    where a.org_id = v_org
      and (a.name ilike v_pat or a.city ilike v_pat)
    order by a.name
    limit 20;
end;
$$;

-- ── What the list reads ──────────────────────────────────────────────────────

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
  owner_id                uuid,
  current_step_no         int,
  current_step_started_at timestamptz,
  -- Everybody with the step the project stands on, oldest first.
  current_people          jsonb,
  steps                   jsonb,
  current_step_due        date,
  -- The caller is with a step of it that is not closed.
  with_me                 boolean,
  -- The newest of its history and its comments.
  last_change_at          timestamptz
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
           w.owner_id,
           cur.step_no, cur.started_at,
           coalesce((select jsonb_agg(sp.membership_id order by sp.added_at, sp.membership_id)
                       from public.wall_step_people sp
                      where sp.wall_id = w.id and sp.step_no = cur.step_no
                        and sp.removed_at is null), '[]'::jsonb),
           coalesce((select jsonb_agg(jsonb_build_object('no', s.step_no, 'status', s.status,
                                                         'due', s.due_date)
                                      order by s.step_no)
                       from public.wall_steps s where s.wall_id = w.id), '[]'::jsonb),
           cur.due_date,
           exists (select 1
                     from public.wall_step_people sp
                     join public.wall_steps s on s.wall_id = sp.wall_id and s.step_no = sp.step_no
                    where sp.wall_id = w.id and sp.removed_at is null
                      and sp.membership_id = private.active_membership_id()
                      and s.status in ('pending', 'in_progress')),
           coalesce(greatest(
             (select max(e.created_at) from public.wall_events e where e.wall_id = w.id),
             (select max(c.created_at) from public.wall_comments c where c.wall_id = w.id)),
             w.created_at)
    from public.walls w
    join public.accounts a on a.id = w.account_id
    left join public.accounts p on p.id = a.parent_account_id
    left join public.territories t on t.id = a.territory_id
    left join lateral (
      select s.step_no, s.started_at, s.due_date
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

-- ── What the project page reads ──────────────────────────────────────────────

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

-- ── Adding a yard ────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.wall_account_add(p_name text, p_city text, p_state text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_org    uuid := private.jwt_org_id();
  v_me     uuid := private.active_membership_id();
  v_admin  boolean := private.is_wall_admin();
  -- Keeps accounts in the app already; a wall-only person does not.
  v_keeps  boolean := private.is_active_member();
  v_name   text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_city   text := regexp_replace(btrim(coalesce(p_city, '')), '\s+', ' ', 'g');
  v_state  text := upper(btrim(coalesce(p_state, '')));
  v_key    text := regexp_replace(lower(v_name), '[^a-z0-9]+', '', 'g');
  v_id     uuid;
  v_region uuid;
  v_owner  uuid;
  v_status text := 'existing';
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  -- Whoever starts a project: an admin or step 1's team, whatever they may see
  -- in the rest of the app.
  if not (v_admin or private.on_wall_team(private.wall_step_team(v_org, 1))) then
    raise exception 'Only the Sales team or a Display Walls admin adds a yard'
      using errcode = '42501';
  end if;
  if char_length(v_name) not between 2 and 120 or char_length(v_key) < 2 then
    raise exception 'Give the yard its name: the company and its town' using errcode = '23514';
  end if;
  if char_length(v_city) not between 1 and 80 then
    raise exception 'Say the town the yard is in' using errcode = '23514';
  end if;
  if v_state <> all (array[
    'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
    'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD',
    'TN','TX','UT','VT','VA','WA','WV','WI','WY']) then
    raise exception 'Pick the state the yard is in' using errcode = '23514';
  end if;

  -- Two people adding the same yard at once make one account.
  perform pg_advisory_xact_lock(hashtextextended('wall_account_add:' || v_org::text || ':' || v_key, 0));

  select a.id into v_id
    from public.accounts a
   where a.org_id = v_org
     and regexp_replace(lower(a.name), '[^a-z0-9]+', '', 'g') = v_key
   order by a.created_at
   limit 1;

  -- A name already in Accounts is that account, whoever keeps it.
  if v_id is null then
    -- The region, as placeAddress places it (lib/domain/placement.ts).
    if exists (select 1 from public.territory_cities c where c.org_id = v_org and upper(c.state) = v_state) then
      select c.territory_id into v_region
        from public.territory_cities c
       where c.org_id = v_org and upper(c.state) = v_state
         and upper(regexp_replace(btrim(c.city), '\s+', ' ', 'g')) = upper(v_city)
       limit 1;
    else
      select s.territory_id into v_region
        from public.territory_states s
       where s.org_id = v_org and upper(s.state) = v_state
       limit 1;
    end if;

    if v_keeps then
      v_owner := v_me;
    else
      if v_region is not null then
        select a.owner_id into v_owner
          from public.accounts a
          join public.memberships m on m.id = a.owner_id and m.status = 'active'
         where a.org_id = v_org and a.territory_id = v_region
         group by a.owner_id
         order by count(*) desc, a.owner_id
         limit 1;
      end if;
      if v_owner is null then
        select m.id into v_owner
          from public.memberships m
         where m.org_id = v_org and m.role = 'admin' and m.status = 'active'
         order by (select count(*) from public.accounts a where a.owner_id = m.id) desc, m.created_at, m.id
         limit 1;
      end if;
      if v_owner is null then
        raise exception 'This organisation has nobody to keep a new account' using errcode = '23514';
      end if;
    end if;

    insert into public.accounts (org_id, name, account_type, city, state, territory_id, owner_id,
                                 lead_source, source_detail)
    values (v_org, v_name, 'DEALER', v_city, v_state, v_region, v_owner, 'EXISTING_RELATIONSHIP',
            'Added from Display Walls by '
              || coalesce((select u.full_name from public.memberships m
                             join public.users u on u.id = m.user_id where m.id = v_me), 'a member')
              || ' on ' || to_char(now(), 'YYYY-MM-DD'))
    returning id into v_id;
    v_status := 'created';
  end if;

  -- As wall_account_search gives a hit, with whether it was made just now.
  return (
    select jsonb_build_object(
      'status', v_status, 'id', a.id, 'name', a.name, 'city', a.city, 'state', a.state,
      'parent_name', p.name, 'region', t.name, 'owner_id', a.owner_id)
    from public.accounts a
    left join public.accounts p on p.id = a.parent_account_id
    left join public.territories t on t.id = a.territory_id
    where a.id = v_id);
end;
$function$;

-- ── Data ─────────────────────────────────────────────────────────────────────

-- Whoever started a project owns it, where that is known and the owner is not
-- said. The projects brought over from the prototype have neither.
update public.walls w
   set owner_id = w.created_by
 where w.owner_id is null and w.created_by is not null
   and private.wall_is_person(w.org_id, w.created_by);

alter table public.wall_steps drop column assignee_id;

-- ── Who may call what ────────────────────────────────────────────────────────

revoke all on function
  private.wall_is_person(uuid, uuid), private.wall_with_step(uuid, int),
  private.wall_step_mine(uuid, int), private.wall_for_write(uuid),
  private.wall_can_write_key(uuid, text), private.wall_advance(uuid, int),
  private.wall_step_people_on_leave()
  from public, anon, authenticated;

revoke all on function
  public.wall_step_people_set(uuid, int, uuid[]),
  public.wall_step_action(uuid, int, text, text),
  public.wall_step_due(uuid, int, date),
  public.wall_distributor_branches(),
  public.wall_create(uuid, uuid, boolean, date, text, jsonb),
  public.wall_update(uuid, jsonb),
  public.wall_account_search(text),
  public.wall_account_add(text, text, text),
  public.wall_board(boolean),
  public.wall_detail(uuid)
  from public, anon;
grant execute on function
  public.wall_step_people_set(uuid, int, uuid[]),
  public.wall_step_action(uuid, int, text, text),
  public.wall_step_due(uuid, int, date),
  public.wall_distributor_branches(),
  public.wall_create(uuid, uuid, boolean, date, text, jsonb),
  public.wall_update(uuid, jsonb),
  public.wall_account_search(text),
  public.wall_account_add(text, text, text),
  public.wall_board(boolean),
  public.wall_detail(uuid)
  to authenticated;
