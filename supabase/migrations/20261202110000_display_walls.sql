-- Display Walls, phase 1: the module's tables.
--
-- A display wall is a Maximo-branded wall of product at a dealer's yard. This
-- tracks one from the day a rep identifies the location until it is installed:
-- eight steps, each owned by a team, each timed from the click that closes it.
-- (Spec: docs/superpowers/specs/2026-12-02-display-walls-phase-1-design.md.)
--
-- THE MODULE SITS BESIDE THE MEMBERSHIP, NOT INSIDE ITS ROLE. memberships.role
-- holds one value per person, and a rep stays a rep while sitting on the
-- module's Sales team. So: wall_members says who is in the module (and who
-- runs it), wall_member_teams says which steps are theirs.
--
-- CLIENTS READ THESE TABLES AND WRITE NONE OF THEM, comments aside. Every
-- change goes through the wall_* functions (20261202130000), which check the
-- caller and write the event in the same transaction. A table that can only be
-- written by a function cannot be written around the log.

create type wall_step_status as enum ('pending', 'in_progress', 'completed', 'skipped');

-- Teams -----------------------------------------------------------------------

create table wall_teams (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizations (id),
  key        text not null,
  name       text not null,
  sort       int  not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, key)
);

create table wall_members (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organizations (id),
  membership_id uuid not null unique references memberships (id),
  -- Finishes a wall, skips or reopens a step, sets priority, archives.
  is_admin      boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table wall_member_teams (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references organizations (id),
  wall_member_id uuid not null references wall_members (id) on delete cascade,
  team_id        uuid not null references wall_teams (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (wall_member_id, team_id)
);

-- Steps -----------------------------------------------------------------------

-- The workflow, once per org. A step is known by its NUMBER everywhere; the
-- name is what people read and may be changed without breaking anything.
create table wall_step_definitions (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizations (id),
  step_no    int  not null check (step_no > 0),
  key        text not null,
  name       text not null,
  team_id    uuid not null references wall_teams (id),
  -- Days a wall may sit on this step before it reads as overdue. 14 is the
  -- prototype's own fallback; Gabriela and Alex set theirs later.
  sla_days   int  not null default 14 check (sla_days > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, step_no),
  unique (org_id, key)
);

-- Walls -----------------------------------------------------------------------

-- From a sequence, never from a count: the prototype numbered a wall "count +
-- 1" and has two #020s to show for it.
create sequence wall_code_seq;

create or replace function private.next_wall_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'DW-' || lpad(nextval('public.wall_code_seq')::text, 3, '0');
$$;

create table walls (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references organizations (id),
  code            text not null default private.next_wall_code(),
  -- What the prototype called it ("Display Wall #020", "ORDER #003") and its
  -- row id there, kept so an imported wall can be traced back.
  legacy_label    text,
  legacy_id       text,
  -- The dealer's yard. Dealer, branch, region and rep are READ from here; none
  -- of them is typed on a wall.
  account_id      uuid not null references accounts (id),
  sales_rep_id    uuid references memberships (id),
  owner_id        uuid references memberships (id),
  display_type    text,
  priority        boolean not null default false,
  target_deadline date,
  next_action     text,
  archived_at     timestamptz,
  archived_by     uuid references memberships (id),
  completed_at    timestamptz,
  completed_by    uuid references memberships (id),
  created_by      uuid references memberships (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (org_id, code)
);

create index walls_account_idx on walls (org_id, account_id);

create table wall_steps (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizations (id),
  wall_id     uuid not null references walls (id) on delete cascade,
  step_no     int  not null check (step_no > 0),
  status      wall_step_status not null default 'pending',
  assignee_id uuid references memberships (id),
  -- Stamped by wall_step_action, never typed.
  started_at  timestamptz,
  finished_at timestamptz,
  finished_by uuid references memberships (id),
  skip_reason text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (wall_id, step_no),
  check (status <> 'skipped' or length(btrim(coalesce(skip_reason, ''))) > 0)
);

-- The history. A KIND and its PARAMS, never a sentence: the screen writes the
-- line, in the reader's language.
create table wall_events (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizations (id),
  wall_id    uuid not null references walls (id) on delete cascade,
  step_no    int,
  kind       text not null,
  params     jsonb not null default '{}'::jsonb,
  -- Null for what the system did by itself (an import).
  actor_id   uuid references memberships (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index wall_events_wall_idx on wall_events (wall_id, created_at);

create table wall_comments (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizations (id),
  wall_id    uuid not null references walls (id) on delete cascade,
  author_id  uuid not null references memberships (id),
  body       text not null check (length(btrim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index wall_comments_wall_idx on wall_comments (wall_id, created_at);

do $$
declare
  t text;
begin
  foreach t in array array['wall_teams', 'wall_members', 'wall_member_teams',
                           'wall_step_definitions', 'walls', 'wall_steps',
                           'wall_events', 'wall_comments']
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function private.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end;
$$;

-- Who am I in the module -------------------------------------------------------

create or replace function private.wall_member_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select wm.id
  from public.wall_members wm
  where wm.membership_id = private.active_membership_id()
    and wm.org_id = private.jwt_org_id();
$$;

create or replace function private.is_wall_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.wall_member_id() is not null;
$$;

create or replace function private.is_wall_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.wall_members wm
    where wm.id = private.wall_member_id() and wm.is_admin
  );
$$;

create or replace function private.on_wall_team(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.wall_member_teams t
    where t.wall_member_id = private.wall_member_id() and t.team_id = p_team_id
  );
$$;

revoke all on function private.next_wall_code(), private.wall_member_id(),
  private.is_wall_member(), private.is_wall_admin(), private.on_wall_team(uuid)
  from public, anon;
grant execute on function private.wall_member_id(), private.is_wall_member(),
  private.is_wall_admin(), private.on_wall_team(uuid)
  to authenticated, service_role;

-- Reading: any module member, the whole org's walls ------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['wall_teams', 'wall_members', 'wall_member_teams',
                           'wall_step_definitions', 'walls', 'wall_steps',
                           'wall_events', 'wall_comments']
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated
         using (org_id = (select private.jwt_org_id())
                and (select private.is_wall_member()))',
      t || '_select', t);
  end loop;
end;
$$;

-- Comments: the one thing a member writes directly. Signed by the session,
-- clocked by us, never edited, never deleted (no policy for either).
create policy wall_comments_insert on wall_comments
  for insert to authenticated
  with check (
    org_id = (select private.jwt_org_id())
    and (select private.is_wall_member())
    and exists (
      select 1 from public.walls w
      where w.id = wall_id and w.org_id = (select private.jwt_org_id())
    )
  );

create or replace function private.stamp_wall_comment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Without a membership (service role: the import) the supplied author and
  -- time stand.
  if private.active_membership_id() is not null then
    new.author_id := private.active_membership_id();
    new.created_at := now();
  end if;
  return new;
end;
$$;

create trigger stamp_wall_comment
  before insert on wall_comments
  for each row execute function private.stamp_wall_comment();

-- The teams and the eight steps, for every org ------------------------------------
-- (Decided with Gabriela on 2 Dec: no separate pipeline; these ARE the status.)

insert into wall_teams (org_id, key, name, sort)
select o.id, v.key, v.name, v.sort
from organizations o
cross join (values
  ('sales',                'Sales',                  1),
  ('architecture',         'Architecture',           2),
  ('design',               'Design / Rendering',     3),
  ('marketing',            'Marketing',              4),
  ('technical_ops',        'Technical / Ops',        5),
  ('marketing_production', 'Marketing / Production', 6),
  ('logistics',            'Logistics',              7),
  ('installation',         'Installation',           8)
) as v(key, name, sort);

insert into wall_step_definitions (org_id, step_no, key, name, team_id)
select t.org_id, v.step_no, v.key, v.name, t.id
from (values
  (1, 'general',      'General & Intake',     'sales'),
  (2, 'measurements', 'Surfaces & Measurements', 'architecture'),
  (3, 'renderings',   'Photos & Renderings',  'design'),
  (4, 'marketing',    'Marketing',            'marketing'),
  (5, 'takeoff',      'Take-Off',             'technical_ops'),
  (6, 'signage',      'Plaques & Signage',    'marketing_production'),
  (7, 'shipping',     'Shipping & Delivery',  'logistics'),
  (8, 'installation', 'Installation',         'installation')
) as v(step_no, key, name, team_key)
join wall_teams t on t.key = v.team_key;
