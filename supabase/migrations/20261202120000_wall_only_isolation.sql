-- Display Walls: a wall-only person reaches nothing else in Maximo Channel.
--
-- Installers, the printer and Gabriela's own team get a membership with the
-- role `wall` (20261202100000). Until now "an active member" meant "somebody
-- who works with the sales book", and about a dozen tables are readable by any
-- active member: the order mirror, the sell-through uploads, the territory
-- targets. An installer must not read those.
--
-- So the question every one of those policies asks — is_active_member() — now
-- answers NO for the role `wall`. One function, ninety-seven policies. What the
-- module itself needs it asks through its own helpers (is_wall_member and
-- friends), which never consult this one.
--
-- Proved by tests/38: signed in as a wall-only person, every table and view in
-- the schema is counted.

create or replace function private.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.id = private.active_membership_id()
      and m.role <> 'wall'
  );
$$;

-- A person always reads their OWN membership: the shell asks it who they are,
-- and for a wall-only person the answer ("wall") is what closes every other
-- door. Everybody else's rows stay behind is_active_member, as before.
drop policy memberships_select on memberships;
create policy memberships_select on memberships
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.active_membership_id()) is not null
    and (
      user_id = (select auth.uid())
      or (
        (select private.is_active_member())
        and (
          id in (select private.visible_membership_ids())
          or (select private.is_admin())
        )
      )
    )
  );

-- The one table whose read rule asked only "same org?" (the state-to-region
-- map, reference data for the account pages). Test 38 found it.
drop policy territory_states_read on territory_states;
create policy territory_states_read on territory_states
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
  );

-- The names the boards offer as owners of sales work (PK board, voice, the
-- offline cache) leave the wall-only people out: they own none of it.
create or replace function public.pk_member_names()
returns table (id uuid, full_name text, role text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, u.full_name, m.role::text, m.status::text
  from public.memberships m
  join public.users u on u.id = m.user_id
  where m.org_id = private.jwt_org_id()
    and private.is_active_member()
    and m.role <> 'wall';
$$;

-- THE TOKEN SAYS SO TOO. The route gate runs before any page and must not pay
-- a database round trip to learn that this session belongs inside /walls. It is
-- a convenience for the gate, never the permission: RLS above is the refusal.
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  claims  jsonb := coalesce(event -> 'claims', '{}'::jsonb) - 'wall_only';
  v_user  uuid  := (event ->> 'user_id')::uuid;
  v_org   uuid;
begin
  select u.last_active_org_id into v_org
  from public.users u
  where u.id = v_user;

  if v_org is not null and not exists (
    select 1 from public.memberships m
    where m.user_id = v_user and m.org_id = v_org and m.status = 'active'
  ) then
    v_org := null;
  end if;

  if v_org is null then
    select m.org_id into v_org
    from public.memberships m
    where m.user_id = v_user and m.status = 'active'
    order by m.joined_at
    limit 1;
  end if;

  if v_org is not null then
    claims := jsonb_set(claims, '{org_id}', to_jsonb(v_org::text));
    if exists (
      select 1 from public.memberships m
      where m.user_id = v_user and m.org_id = v_org
        and m.status = 'active' and m.role = 'wall'
    ) then
      claims := jsonb_set(claims, '{wall_only}', 'true'::jsonb);
    end if;
  end if;

  return jsonb_set(event, '{claims}', claims);
end;
$$;

revoke execute on function public.custom_access_token_hook(jsonb)
  from public, anon, authenticated;
grant execute on function public.custom_access_token_hook(jsonb)
  to supabase_auth_admin;
