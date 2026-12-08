-- Display Walls: a yard that is not in Accounts yet, and a project deleted for good.
--
-- Two things the team asked for on its first evening in the module (7 Dec):
--
-- THE YARD THAT IS NOT IN ACCOUNTS YET (Alexandre). A project starts on an
-- account, and somebody who is only in Display Walls keeps no accounts: when
-- the search did not find the yard, the form said "ask the rep to add it
-- first" and that was the end of it. A project is STILL started on an account
-- — the dealer, the region and the rep are read from it, never typed — but
-- whoever starts the project may now add the yard there and then
-- (wall_account_add): its name, its town, its state.
--
--   · A name already in Accounts, however it was typed (case, spaces,
--     punctuation), is that account; no second one is made.
--   · The new account is a DEALER, placed in its region as every account is:
--     by its state, or town by town where the state is placed that way, and in
--     no region when the town is not on the map. Nothing is guessed.
--   · It is given to somebody, as every account must be: to the person who
--     added it when they keep accounts in the app (a rep on the Sales team,
--     exactly as the app's own form does); else to whoever keeps most of that
--     region's accounts; else to the organisation's admin who keeps the most.
--   · It says where it came from (source_detail).
--
-- A PROJECT DELETED FOR GOOD (Gabriela). Archiving puts a project away; a test
-- or a mistake should be able to go. A module admin deletes a project by
-- typing its code (wall_delete checks the code too, not only the screen). Its
-- steps, documents, comments and history go with it; the paths of its objects
-- in the bucket are handed back for the caller to remove, as wall_file_remove
-- does. One line stays (wall_deletions): what was deleted, by whom, when, and
-- what it held — nobody reads it but the database. The number is never given
-- again: codes come from a sequence.

-- ── Adding the yard ──────────────────────────────────────────────────────────

create or replace function public.wall_account_add(p_name text, p_city text, p_state text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
  -- Whoever starts a project. A wall-only person on the Sales team who is not
  -- an admin starts none today (no account is theirs to see), and adds none.
  if not (v_admin or (v_keeps and private.on_wall_team(private.wall_step_team(v_org, 1)))) then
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

  if v_id is not null then
    if not (v_admin or private.can_see_account(v_id)) then
      raise exception '“%” is already in Accounts, outside the accounts you sell to. Ask a Display Walls admin to start this project.', v_name
        using errcode = '42501';
    end if;
  else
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
$$;

revoke all on function public.wall_account_add(text, text, text) from public, anon;
grant execute on function public.wall_account_add(text, text, text) to authenticated;

-- ── Deleting a project ───────────────────────────────────────────────────────

create table public.wall_deletions (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id),
  -- The project's own id and code, kept as words: the row they named is gone.
  wall_id      uuid not null,
  code         text not null,
  legacy_label text,
  account_id   uuid references public.accounts (id) on delete set null,
  account_name text not null,
  deleted_by   uuid references public.memberships (id),
  deleted_at   timestamptz not null default now(),
  -- How much went with it: documents, files, comments, events, steps closed.
  counts       jsonb not null default '{}'::jsonb,
  -- The objects it had in the bucket, should one be left behind.
  paths        text[] not null default '{}',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index wall_deletions_org_idx on public.wall_deletions (org_id, deleted_at);
create trigger set_updated_at before update on public.wall_deletions
  for each row execute function private.set_updated_at();

-- No policy, as wall_people_log: read and written by the functions here; to
-- anybody's own query the table is empty.
alter table public.wall_deletions enable row level security;

create or replace function public.wall_delete(p_wall_id uuid, p_code text)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  w       public.walls;
  v_paths text[];
begin
  if not private.is_wall_admin() then
    raise exception 'Only a Display Walls admin deletes a project' using errcode = '42501';
  end if;
  w := private.wall_for_write(p_wall_id);
  if upper(btrim(coalesce(p_code, ''))) <> upper(w.code) then
    raise exception 'Type the project''s code, %, to delete it', w.code using errcode = '23514';
  end if;

  select coalesce(array_agg(distinct x.path), '{}') into v_paths
    from public.wall_files f
    cross join lateral (values (f.storage_path), (f.view_path), (f.thumb_path)) as x(path)
   where f.wall_id = w.id and x.path is not null;

  insert into public.wall_deletions (org_id, wall_id, code, legacy_label, account_id, account_name,
                                     deleted_by, counts, paths)
  select w.org_id, w.id, w.code, w.legacy_label, w.account_id, a.name,
         private.active_membership_id(),
         jsonb_build_object(
           'documents', (select count(distinct f.doc_id) from public.wall_files f where f.wall_id = w.id),
           'files', (select count(*) from public.wall_files f where f.wall_id = w.id),
           'comments', (select count(*) from public.wall_comments c where c.wall_id = w.id),
           'events', (select count(*) from public.wall_events e where e.wall_id = w.id),
           'steps_closed', (select count(*) from public.wall_steps s
                             where s.wall_id = w.id and s.status in ('completed', 'skipped')),
           'archived', w.archived_at is not null,
           'finished', w.completed_at is not null),
         v_paths
    from public.accounts a
   where a.id = w.account_id;

  delete from public.walls where id = w.id;
  return v_paths;
end;
$$;

revoke all on function public.wall_delete(uuid, text) from public, anon;
grant execute on function public.wall_delete(uuid, text) to authenticated;
