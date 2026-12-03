-- Display Walls, phase 1: what the screens read.
--
-- A wall-only person reads no account, no user and no territory (tests 38).
-- But a wall is "the wall at Ganahl Anaheim", its region is the account's, and
-- every line of its history has a person on it. So the module hands out those
-- few facts itself, through functions that check the caller is in the module —
-- the pk_board_* pattern (20261103140000): the table policies are NOT widened.
--
-- What crosses over from an account is its name, town, state, banner, region
-- and owner. Never its lead source, its strategy, its sales.

-- ── Who am I here ────────────────────────────────────────────────────────────

-- For the shell: is there a Display Walls item in this person's menu, and is
-- it the only one. Anyone signed in may ask; outside the module the answer is
-- simply "not a member".
create or replace function public.wall_me()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'member',        private.is_wall_member(),
    'admin',         private.is_wall_admin(),
    'wall_only',     coalesce((select m.role = 'wall' from public.memberships m
                                where m.id = private.active_membership_id()), false),
    'membership_id', private.active_membership_id(),
    'team_ids',      coalesce((select jsonb_agg(t.team_id)
                                 from public.wall_member_teams t
                                where t.wall_member_id = private.wall_member_id()),
                              '[]'::jsonb)
  );
$$;

-- ── People ───────────────────────────────────────────────────────────────────

-- Names for the history, the assignee picker and the rep picker: every active
-- member of the org, flagged for whether they are in the module.
create or replace function public.wall_people()
returns table (
  membership_id uuid,
  full_name     text,
  email         text,
  role          text,
  is_member     boolean,
  is_admin      boolean,
  team_ids      uuid[]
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
    select m.id, u.full_name, u.email, m.role::text,
           wm.id is not null, coalesce(wm.is_admin, false),
           coalesce(array(select t.team_id from public.wall_member_teams t
                           where t.wall_member_id = wm.id), '{}'::uuid[])
    from public.memberships m
    join public.users u on u.id = m.user_id
    left join public.wall_members wm on wm.membership_id = m.id
    where m.org_id = private.jwt_org_id() and m.status = 'active';
end;
$$;

-- ── The board ────────────────────────────────────────────────────────────────

-- One row per wall with what a list needs: the yard, where it stands, who has
-- it and since when. The current step is the lowest one in progress; with
-- none in progress, the lowest still pending; a finished wall has none.
create or replace function public.wall_board(p_include_archived boolean default false)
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
  steps                   jsonb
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
           coalesce((select jsonb_agg(jsonb_build_object('no', s.step_no, 'status', s.status)
                                      order by s.step_no)
                       from public.wall_steps s where s.wall_id = w.id), '[]'::jsonb)
    from public.walls w
    join public.accounts a on a.id = w.account_id
    left join public.accounts p on p.id = a.parent_account_id
    left join public.territories t on t.id = a.territory_id
    left join lateral (
      select s.step_no, s.started_at, s.assignee_id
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

-- ── One wall ─────────────────────────────────────────────────────────────────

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
               'finished_by', s.finished_by, 'skip_reason', s.skip_reason)
             order by s.step_no)
      from public.wall_steps s where s.wall_id = w.id), '[]'::jsonb))
  into v
  from public.walls w
  join public.accounts a on a.id = w.account_id
  left join public.accounts p on p.id = a.parent_account_id
  left join public.territories t on t.id = a.territory_id
  where w.id = p_wall_id and w.org_id = private.jwt_org_id();
  return v;
end;
$$;

-- ── Picking the account for a new wall ───────────────────────────────────────

-- For whoever may start a wall: an admin searches the org, the Sales team the
-- accounts it already sees.
create or replace function public.wall_account_search(p_q text)
returns table (
  id          uuid,
  name        text,
  city        text,
  state       text,
  parent_name text,
  region      text,
  owner_id    uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.jwt_org_id();
  v_admin boolean := private.is_wall_admin();
  v_pat   text := '%' || replace(replace(btrim(coalesce(p_q, '')), '%', '\%'), '_', '\_') || '%';
begin
  if not (v_admin or private.on_wall_team(private.wall_step_team(v_org, 1))) then
    raise exception 'Only the Sales team or a Display Walls admin starts a wall'
      using errcode = '42501';
  end if;
  return query
    select a.id, a.name, a.city, a.state, p.name, t.name, a.owner_id
    from public.accounts a
    left join public.accounts p on p.id = a.parent_account_id
    left join public.territories t on t.id = a.territory_id
    where a.org_id = v_org
      and (a.name ilike v_pat or a.city ilike v_pat)
      and (v_admin or private.can_see_account(a.id))
    order by a.name
    limit 20;
end;
$$;

revoke all on function
  public.wall_me(), public.wall_people(), public.wall_board(boolean),
  public.wall_detail(uuid), public.wall_account_search(text)
  from public, anon;
grant execute on function
  public.wall_me(), public.wall_people(), public.wall_board(boolean),
  public.wall_detail(uuid), public.wall_account_search(text)
  to authenticated;
