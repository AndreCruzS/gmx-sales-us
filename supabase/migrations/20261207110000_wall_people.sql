-- Display Walls: the module's admin keeps its people herself.
--
-- Until now somebody was put in the module by hand, in the database (Andre,
-- 2026-12-07: "permita que a Gabriela faça convites e atribua papéis"). An
-- admin of the module now:
--
--   INVITES somebody by e-mail, with the teams they are on and whether they
--   are an admin of the module too.
--     - Somebody who already has a login (a rep of Maximo Channel, or somebody
--       who signed in once and was nobody yet) is in AT ONCE.
--     - Somebody with no login gets an INVITATION. It becomes their place in
--       the module the first time they sign in WITH GOOGLE at that address.
--       No e-mail is sent from here: the page hands the admin the words to
--       send.
--   CHANGES the teams and the admin's key of somebody in the module.
--   TAKES somebody OUT of the module, and takes an invitation back.
--
-- WHAT AN INVITATION CAN GIVE. A membership with the role `wall` and nothing
-- else: Display Walls, and no other page or table of Maximo Channel
-- (20261202120000, tests 38). Nobody becomes a rep, a manager or an admin of
-- Maximo Channel through this, and somebody who is one keeps their role and is
-- only added to the module. Taking a wall-only person out suspends their
-- membership (they sign in to nothing); taking a rep out leaves the rep as he
-- was.
--
-- WHOSE ADDRESS IT IS. An invitation is worth a way in, so it is handed only
-- to a login that PROVES the address is its own: one Google vouches for
-- (auth.identities, a provider other than e-mail, `email_verified`). A login
-- made with a password proves nothing here — this project lets anybody sign
-- up with any address and confirms it unseen (mailer_autoconfirm) — so a
-- password login takes up no invitation, and neither does an account that has
-- a password on it even once Google is linked to it: whoever set that password
-- could still walk in. Such an account is refused, in words, when invited.
-- Somebody who is already a member of the organisation was put there by its
-- people and is trusted as they are.
--
-- WHO MAY. An admin of the module (wall_members.is_admin) or an admin of
-- Maximo Channel. The module is never left without an admin, and nobody takes
-- themself out.
--
-- Every one of those is a line in wall_people_log, with who did it. The two
-- tables here are read and written by the functions only.

-- ── Tables ───────────────────────────────────────────────────────────────────

create table public.wall_invitations (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  -- As it is compared: small letters, no space around it.
  email         text not null
                check (email = lower(btrim(email))
                       and char_length(email) <= 254
                       and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  full_name     text,
  is_admin      boolean not null default false,
  team_ids      uuid[] not null default '{}',
  invited_by    uuid references public.memberships (id),
  -- Set when the person signs in: the invitation is spent, and says who it became.
  accepted_at   timestamptz,
  membership_id uuid references public.memberships (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- One open invitation an address, in an organisation.
create unique index wall_invitations_open_idx
  on public.wall_invitations (org_id, email) where accepted_at is null;
create index wall_invitations_email_idx on public.wall_invitations (email) where accepted_at is null;

create trigger set_updated_at before update on public.wall_invitations
  for each row execute function private.set_updated_at();
alter table public.wall_invitations enable row level security;

create table public.wall_people_log (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  -- Null for `joined`: the person came in themself, by signing in.
  actor_id      uuid references public.memberships (id),
  kind          text not null
                check (kind in ('invited', 'invitation_cancelled', 'joined', 'added', 'roles_set', 'removed')),
  membership_id uuid references public.memberships (id),
  email         text,
  params        jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index wall_people_log_org_idx on public.wall_people_log (org_id, created_at);
create trigger set_updated_at before update on public.wall_people_log
  for each row execute function private.set_updated_at();
alter table public.wall_people_log enable row level security;

-- ── Helpers ──────────────────────────────────────────────────────────────────

create or replace function private.wall_can_manage_people()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_wall_admin() or private.is_admin();
$$;

create or replace function private.wall_people_note(
  p_org uuid, p_kind text, p_membership uuid, p_email text, p_params jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.wall_people_log (org_id, actor_id, kind, membership_id, email, params)
  values (p_org, private.active_membership_id(), p_kind, p_membership, p_email,
          coalesce(p_params, '{}'::jsonb));
$$;

-- The teams as given, each once, and every one of them the organisation's.
create or replace function private.wall_teams_checked(p_org uuid, p_team_ids uuid[])
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  select coalesce(array_agg(distinct x), '{}'::uuid[]) into v_ids
    from unnest(coalesce(p_team_ids, '{}'::uuid[])) as x
   where x is not null;
  if exists (
    select 1 from unnest(v_ids) as x
     where not exists (select 1 from public.wall_teams t where t.id = x and t.org_id = p_org)
  ) then
    raise exception 'That team is not one of this organisation''s' using errcode = '23514';
  end if;
  return v_ids;
end;
$$;

-- The keys of some teams, for the log: what a person reads, not ids.
create or replace function private.wall_team_keys(p_team_ids uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(t.key order by t.sort), '[]'::jsonb)
    from public.wall_teams t
   where t.id = any (coalesce(p_team_ids, '{}'::uuid[]));
$$;

-- Puts a membership in the module with exactly these teams and this key.
create or replace function private.wall_member_put(
  p_org uuid, p_membership uuid, p_team_ids uuid[], p_is_admin boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.wall_members (org_id, membership_id, is_admin)
  values (p_org, p_membership, coalesce(p_is_admin, false))
  on conflict (membership_id) do update set is_admin = excluded.is_admin
  returning id into v_id;
  delete from public.wall_member_teams t
   where t.wall_member_id = v_id and not (t.team_id = any (coalesce(p_team_ids, '{}'::uuid[])));
  insert into public.wall_member_teams (org_id, wall_member_id, team_id)
  select p_org, v_id, t.id
    from public.wall_teams t
   where t.org_id = p_org and t.id = any (coalesce(p_team_ids, '{}'::uuid[]))
  on conflict (wall_member_id, team_id) do nothing;
  return v_id;
end;
$$;

-- ── Whose address it is ──────────────────────────────────────────────────────
-- A provider other than e-mail vouches for exactly this address, and nobody
-- has a password on the account.

create or replace function private.wall_login_proven(p_user uuid, p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from auth.identities i
            where i.user_id = p_user
              and i.provider not in ('email', 'phone')
              and lower(i.identity_data ->> 'email') = lower(btrim(p_email))
              and i.identity_data ->> 'email_verified' = 'true')
     and not exists (
           select 1 from auth.identities i
            where i.user_id = p_user and i.provider = 'email');
$$;

-- ── An invitation taken up ───────────────────────────────────────────────────
-- For a login that proves the address: every open invitation to it becomes a
-- wall-only membership of its organisation, in the module.

create or replace function private.wall_invitation_accept(p_user uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.wall_invitations;
  v_m uuid;
begin
  for inv in
    select * from public.wall_invitations i
     where i.email = lower(btrim(p_email)) and i.accepted_at is null
     order by i.created_at
       for update
  loop
    -- Asked only when there is an invitation to hand over: nearly every
    -- sign-in stops at the line above.
    if not private.wall_login_proven(p_user, p_email) then
      return;
    end if;
    -- The profile row is made by the trigger that runs before this one; made
    -- here too, so that the order of two triggers is never what this hangs on.
    insert into public.users (id, email) values (p_user, lower(btrim(p_email)))
    on conflict do nothing;

    select m.id into v_m from public.memberships m
     where m.user_id = p_user and m.org_id = inv.org_id;
    if v_m is null then
      insert into public.memberships (org_id, user_id, role)
      values (inv.org_id, p_user, 'wall')
      returning id into v_m;
    else
      update public.memberships set status = 'active'
       where id = v_m and role = 'wall' and status <> 'active';
    end if;
    perform private.wall_member_put(inv.org_id, v_m, inv.team_ids, inv.is_admin);

    update public.users u
       set full_name = coalesce(nullif(btrim(u.full_name), ''), inv.full_name),
           last_active_org_id = coalesce(u.last_active_org_id, inv.org_id)
     where u.id = p_user;
    update public.wall_invitations
       set accepted_at = now(), membership_id = v_m
     where id = inv.id;
    insert into public.wall_people_log (org_id, actor_id, kind, membership_id, email, params)
    values (inv.org_id, null, 'joined', v_m, inv.email,
            jsonb_build_object('teams', private.wall_team_keys(inv.team_ids), 'admin', inv.is_admin,
                               'invited_by', inv.invited_by));
  end loop;
end;
$$;

-- A sign-in is never refused because an invitation could not be taken up:
-- the person arrives as nobody, and the admin invites again.

-- Google's word arrives: an identity is added to the login.
create or replace function private.wall_invitation_on_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.provider not in ('email', 'phone') and new.identity_data ->> 'email' is not null then
    begin
      perform private.wall_invitation_accept(new.user_id, new.identity_data ->> 'email');
    exception when others then
      raise warning 'Display Walls invitation for % was not taken up: %', new.user_id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

create trigger on_auth_identity_wall_invited
  after insert on auth.identities
  for each row execute function private.wall_invitation_on_identity();

-- And at every sign-in, so that nothing hangs on the order in which the
-- sign-in service writes a new login and its identity.
create or replace function private.wall_invitation_on_sign_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and new.last_sign_in_at is distinct from old.last_sign_in_at then
    begin
      perform private.wall_invitation_accept(new.id, new.email);
    exception when others then
      raise warning 'Display Walls invitation for % was not taken up: %', new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_wall_invited
  after update of last_sign_in_at on auth.users
  for each row execute function private.wall_invitation_on_sign_in();

-- ── Invite ───────────────────────────────────────────────────────────────────

create or replace function public.wall_invite(
  p_email text, p_full_name text, p_team_ids uuid[], p_is_admin boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.jwt_org_id();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name  text := nullif(btrim(coalesce(p_full_name, '')), '');
  v_admin boolean := coalesce(p_is_admin, false);
  v_teams uuid[];
  v_user  uuid;
  v_inv   uuid;
  m       public.memberships;
begin
  if not private.wall_can_manage_people() then
    raise exception 'Only a Display Walls admin invites people' using errcode = '42501';
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'That is not an e-mail address' using errcode = '23514';
  end if;
  if char_length(v_name) > 120 then
    raise exception 'A name is 120 characters at most' using errcode = '23514';
  end if;
  v_teams := private.wall_teams_checked(v_org, p_team_ids);

  select u.id into v_user from auth.users u
   where lower(u.email) = v_email
   order by u.created_at
   limit 1;

  if v_user is null then
    insert into public.wall_invitations (org_id, email, full_name, is_admin, team_ids, invited_by)
    values (v_org, v_email, v_name, v_admin, v_teams, private.active_membership_id())
    on conflict (org_id, email) where accepted_at is null
    do update set full_name = coalesce(excluded.full_name, public.wall_invitations.full_name),
                  is_admin = excluded.is_admin, team_ids = excluded.team_ids,
                  invited_by = excluded.invited_by
    returning id into v_inv;
    perform private.wall_people_note(v_org, 'invited', null, v_email,
      jsonb_build_object('teams', private.wall_team_keys(v_teams), 'admin', v_admin, 'name', v_name));
    return jsonb_build_object('status', 'invited', 'invitation_id', v_inv);
  end if;

  insert into public.users (id, email) values (v_user, v_email) on conflict do nothing;
  select * into m from public.memberships
   where user_id = v_user and org_id = v_org
     for update;
  if not found then
    -- Not one of the organisation's people yet: the login has to prove the
    -- address is its own before it is given a way in.
    if not private.wall_login_proven(v_user, v_email) then
      raise exception 'That address already has a login made with a password, which does not prove whose it is. It cannot be invited until that login is cleared.'
        using errcode = '23514';
    end if;
    insert into public.memberships (org_id, user_id, role)
    values (v_org, v_user, 'wall')
    returning * into m;
  elsif exists (select 1 from public.wall_members wm where wm.membership_id = m.id) then
    raise exception '% is already in Display Walls', v_email using errcode = '23505';
  elsif m.status <> 'active' then
    if m.role <> 'wall' then
      raise exception 'That person''s access to Maximo Channel is suspended; an admin of Maximo Channel restores it'
        using errcode = '23514';
    end if;
    update public.memberships set status = 'active' where id = m.id;
  end if;
  perform private.wall_member_put(v_org, m.id, v_teams, v_admin);
  update public.users u
     set full_name = coalesce(nullif(btrim(u.full_name), ''), v_name),
         last_active_org_id = coalesce(u.last_active_org_id, v_org)
   where u.id = v_user;
  -- An invitation left open for the same address is spent.
  delete from public.wall_invitations
   where org_id = v_org and email = v_email and accepted_at is null;
  perform private.wall_people_note(v_org, 'added', m.id, v_email,
    jsonb_build_object('teams', private.wall_team_keys(v_teams), 'admin', v_admin, 'role', m.role));
  return jsonb_build_object('status', 'added', 'membership_id', m.id);
end;
$$;

create or replace function public.wall_invitation_cancel(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.jwt_org_id();
  v_email text;
begin
  if not private.wall_can_manage_people() then
    raise exception 'Only a Display Walls admin takes an invitation back' using errcode = '42501';
  end if;
  delete from public.wall_invitations
   where id = p_invitation_id and org_id = v_org and accepted_at is null
  returning email into v_email;
  if v_email is null then
    raise exception 'That invitation is not open' using errcode = '23514';
  end if;
  perform private.wall_people_note(v_org, 'invitation_cancelled', null, v_email, '{}'::jsonb);
end;
$$;

-- ── Teams and the admin's key ────────────────────────────────────────────────

-- Is there an admin of the module left, other than this one?
create or replace function private.wall_other_admin(p_org uuid, p_wall_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.wall_members x
      join public.memberships m on m.id = x.membership_id
     where x.org_id = p_org and x.is_admin and x.id <> p_wall_member and m.status = 'active');
$$;

create or replace function public.wall_member_set(
  p_membership_id uuid, p_team_ids uuid[], p_is_admin boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.jwt_org_id();
  v_admin boolean := coalesce(p_is_admin, false);
  v_teams uuid[];
  v_was   uuid[];
  wm      public.wall_members;
begin
  if not private.wall_can_manage_people() then
    raise exception 'Only a Display Walls admin sets somebody''s teams' using errcode = '42501';
  end if;
  select * into wm from public.wall_members
   where membership_id = p_membership_id and org_id = v_org
     for update;
  if not found then
    raise exception 'That person is not in Display Walls' using errcode = '23514';
  end if;
  v_teams := private.wall_teams_checked(v_org, p_team_ids);
  if wm.is_admin and not v_admin and not private.wall_other_admin(v_org, wm.id) then
    raise exception 'Display Walls needs at least one admin' using errcode = '23514';
  end if;
  select coalesce(array_agg(t.team_id), '{}'::uuid[]) into v_was
    from public.wall_member_teams t where t.wall_member_id = wm.id;
  if wm.is_admin = v_admin and v_was @> v_teams and v_teams @> v_was then
    return;
  end if;
  perform private.wall_member_put(v_org, wm.membership_id, v_teams, v_admin);
  perform private.wall_people_note(v_org, 'roles_set', wm.membership_id, null, jsonb_build_object(
    'teams', jsonb_build_object('from', private.wall_team_keys(v_was), 'to', private.wall_team_keys(v_teams)),
    'admin', jsonb_build_object('from', wm.is_admin, 'to', v_admin)));
end;
$$;

-- ── Out of the module ────────────────────────────────────────────────────────

create or replace function public.wall_member_remove(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org  uuid := private.jwt_org_id();
  v_role text;
  wm     public.wall_members;
begin
  if not private.wall_can_manage_people() then
    raise exception 'Only a Display Walls admin takes somebody out' using errcode = '42501';
  end if;
  select * into wm from public.wall_members
   where membership_id = p_membership_id and org_id = v_org
     for update;
  if not found then
    raise exception 'That person is not in Display Walls' using errcode = '23514';
  end if;
  if wm.membership_id = private.active_membership_id() then
    raise exception 'Nobody takes themself out of Display Walls; another admin does' using errcode = '23514';
  end if;
  if wm.is_admin and not private.wall_other_admin(v_org, wm.id) then
    raise exception 'Display Walls needs at least one admin' using errcode = '23514';
  end if;
  delete from public.wall_members where id = wm.id;
  -- A wall-only person has nothing else here: out of the module is out.
  update public.memberships set status = 'suspended'
   where id = wm.membership_id and role = 'wall'
  returning role::text into v_role;
  perform private.wall_people_note(v_org, 'removed', wm.membership_id, null,
    jsonb_build_object('suspended', v_role is not null));
end;
$$;

-- ── The roster ───────────────────────────────────────────────────────────────
-- For who keeps the people: the module's people by the address they sign in
-- with, the invitations still open, and the teams.

create or replace function public.wall_roster()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.jwt_org_id();
  v     jsonb;
begin
  if not private.wall_can_manage_people() then
    raise exception 'Only a Display Walls admin reads the roster' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
               'membership_id', m.id,
               'full_name', coalesce(
                 nullif(btrim(u.full_name), ''),
                 initcap(nullif(split_part(split_part(u.email, '@', 1), '.', 1), '')),
                 'Someone'),
               'email', u.email, 'role', m.role, 'active', m.status = 'active',
               'is_admin', wm.is_admin,
               'team_ids', coalesce((select jsonb_agg(t.team_id) from public.wall_member_teams t
                                      where t.wall_member_id = wm.id), '[]'::jsonb),
               'signed_in_at', au.last_sign_in_at,
               'you', m.id = private.active_membership_id())
             order by lower(coalesce(nullif(btrim(u.full_name), ''), u.email)), m.id)
        from public.wall_members wm
        join public.memberships m on m.id = wm.membership_id
        join public.users u on u.id = m.user_id
        left join auth.users au on au.id = u.id
       where wm.org_id = v_org), '[]'::jsonb),
    'invitations', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', i.id, 'email', i.email, 'full_name', i.full_name, 'is_admin', i.is_admin,
               'team_ids', to_jsonb(i.team_ids), 'invited_by', i.invited_by,
               'created_at', i.created_at)
             order by i.created_at, i.id)
        from public.wall_invitations i
       where i.org_id = v_org and i.accepted_at is null), '[]'::jsonb),
    'teams', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.sort, t.name)
        from public.wall_teams t where t.org_id = v_org), '[]'::jsonb))
  into v;
  return v;
end;
$$;

-- ── Who may call ─────────────────────────────────────────────────────────────

revoke all on function
  private.wall_can_manage_people(), private.wall_people_note(uuid, text, uuid, text, jsonb),
  private.wall_teams_checked(uuid, uuid[]), private.wall_team_keys(uuid[]),
  private.wall_member_put(uuid, uuid, uuid[], boolean),
  private.wall_login_proven(uuid, text), private.wall_invitation_accept(uuid, text),
  private.wall_invitation_on_identity(), private.wall_invitation_on_sign_in(),
  private.wall_other_admin(uuid, uuid)
  from public, anon, authenticated;
revoke all on function
  public.wall_invite(text, text, uuid[], boolean), public.wall_invitation_cancel(uuid),
  public.wall_member_set(uuid, uuid[], boolean), public.wall_member_remove(uuid),
  public.wall_roster()
  from public, anon;
grant execute on function
  public.wall_invite(text, text, uuid[], boolean), public.wall_invitation_cancel(uuid),
  public.wall_member_set(uuid, uuid[], boolean), public.wall_member_remove(uuid),
  public.wall_roster()
  to authenticated;
