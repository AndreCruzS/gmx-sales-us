-- Display Walls: the link that lets an invited person in.
--
-- Design: docs/superpowers/specs/2026-12-07-display-walls-invitation-link-design.md
-- (Andre, 2026-12-07: of the two ways in he chose "2", the link in the e-mail).
--
-- An invitation is now E-MAILED, and the message carries a LINK. Whoever holds
-- the link holds the mailbox it was sent to, and that is the proof the
-- Google-only rule of 20261207110000 was standing in for. So the link lets the
-- owner of ANY address in: they continue with Google or set a password.
--
-- THE LINK (wall_access_links)
--   - The server makes 32 random bytes, mails them, and keeps here only their
--     SHA-256. Nothing in this table can rebuild a link, and no client reads it
--     (row security on, no policy).
--   - Good for 7 days, used once. One live link a target: a new one ends the
--     others; taking the invitation back or the person out ends theirs.
--   - Two kinds: an INVITATION (points at the wall_invitations row) and a
--     SIGN-IN link for somebody already in the module who forgot their
--     password (points at their membership; wall-only people only — a rep's
--     login is Maximo Channel's, not the module admin's to reset).
--
-- WHO CALLS WHAT
--   - The admin's page, as the admin: wall_link_issue (a hash in, the words
--     for the e-mail out), wall_link_mailed / wall_added_mailed (what the mail
--     server said). The token itself never reaches the database.
--   - The invited person's page has no session, so it speaks through server
--     routes that hold the service key: wall_link_peek (what is this link
--     for; spends nothing) and wall_link_take (lets the person in and spends
--     the link, in one transaction). Only the service role may call those.
--
-- A LOGIN THAT PROVES NOTHING IS NO LONGER REFUSED. wall_invite used to refuse
-- an address whose login was made with a password and belongs to nobody. It is
-- now invited like a new address: the link is the proof, and the server
-- replaces that login when the link is taken up (the route's work).

-- ── What happened to the e-mail ──────────────────────────────────────────────

alter table public.wall_invitations
  add column emailed_at  timestamptz,
  add column email_error text;

alter table public.wall_people_log drop constraint wall_people_log_kind_check;
alter table public.wall_people_log add constraint wall_people_log_kind_check
  check (kind in ('invited', 'invitation_cancelled', 'joined', 'added', 'roles_set', 'removed',
                  'invitation_emailed', 'added_emailed', 'email_failed', 'link_sent',
                  'signed_in_by_link'));

-- ── The links ────────────────────────────────────────────────────────────────

create table public.wall_access_links (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  kind          text not null check (kind in ('invitation', 'sign_in')),
  -- The address the link was mailed to: whoever takes it up must be that login.
  email         text not null,
  -- sha256 of the token, in hex. The token is in the e-mail and nowhere else.
  token_hash    text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  invitation_id uuid references public.wall_invitations (id) on delete cascade,
  membership_id uuid references public.memberships (id),
  created_by    uuid references public.memberships (id),
  expires_at    timestamptz not null,
  used_at       timestamptz,
  -- Replaced by a newer link, or its person was taken out.
  ended_at      timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check ((kind = 'invitation') = (invitation_id is not null)),
  check ((kind = 'sign_in') = (membership_id is not null))
);

create index wall_access_links_invitation_idx on public.wall_access_links (invitation_id);
create index wall_access_links_membership_idx on public.wall_access_links (membership_id);
create trigger set_updated_at before update on public.wall_access_links
  for each row execute function private.set_updated_at();
alter table public.wall_access_links enable row level security;

-- A link that still opens: not used, not ended, not expired.
create or replace function private.wall_link_live(l public.wall_access_links)
returns boolean
language sql
stable
set search_path = ''
as $$
  select l.used_at is null and l.ended_at is null and l.expires_at > now();
$$;

-- The name on file; failing that, the mailbox, capitalised (as wall_people).
create or replace function private.wall_person_name(p_membership uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
           nullif(btrim(u.full_name), ''),
           initcap(nullif(split_part(split_part(u.email, '@', 1), '.', 1), '')),
           'Someone')
    from public.memberships m join public.users u on u.id = m.user_id
   where m.id = p_membership;
$$;

create or replace function private.wall_team_names(p_team_ids uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(t.name order by t.sort, t.name), '[]'::jsonb)
    from public.wall_teams t
   where t.id = any (coalesce(p_team_ids, '{}'::uuid[]));
$$;

-- ── The admin makes a link (the hash of one) ─────────────────────────────────
-- Returns what the e-mail needs. The other live links of the same target end.

create or replace function public.wall_link_issue(p_kind text, p_target uuid, p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.jwt_org_id();
  v_me    uuid := private.active_membership_id();
  v_until timestamptz := now() + interval '7 days';
  v_id    uuid;
  inv     public.wall_invitations;
  v_email text;
  v_name  text;
  v_teams uuid[];
  v_admin boolean;
begin
  if not private.wall_can_manage_people() then
    raise exception 'Only a Display Walls admin sends a link' using errcode = '42501';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'That is not the hash of a link' using errcode = '23514';
  end if;

  if p_kind = 'invitation' then
    select * into inv from public.wall_invitations
     where id = p_target and org_id = v_org and accepted_at is null
       for update;
    if not found then
      raise exception 'That invitation is not open' using errcode = '23514';
    end if;
    update public.wall_access_links set ended_at = now()
     where invitation_id = inv.id and used_at is null and ended_at is null;
    insert into public.wall_access_links (org_id, kind, email, token_hash, invitation_id, created_by, expires_at)
    values (v_org, 'invitation', inv.email, p_token_hash, inv.id, v_me, v_until)
    returning id into v_id;
    v_email := inv.email; v_name := inv.full_name; v_teams := inv.team_ids; v_admin := inv.is_admin;

  elsif p_kind = 'sign_in' then
    select u.email, private.wall_person_name(m.id), wm.is_admin,
           coalesce(array(select t.team_id from public.wall_member_teams t where t.wall_member_id = wm.id), '{}'::uuid[])
      into v_email, v_name, v_admin, v_teams
      from public.wall_members wm
      join public.memberships m on m.id = wm.membership_id
      join public.users u on u.id = m.user_id
     where wm.membership_id = p_target and wm.org_id = v_org
       and m.role = 'wall' and m.status = 'active';
    if not found then
      raise exception 'A sign-in link is for a wall-only person in Display Walls' using errcode = '23514';
    end if;
    update public.wall_access_links set ended_at = now()
     where membership_id = p_target and kind = 'sign_in' and used_at is null and ended_at is null;
    insert into public.wall_access_links (org_id, kind, email, token_hash, membership_id, created_by, expires_at)
    values (v_org, 'sign_in', lower(v_email), p_token_hash, p_target, v_me, v_until)
    returning id into v_id;

  else
    raise exception 'Unknown kind of link' using errcode = '23514';
  end if;

  return jsonb_build_object(
    'link_id', v_id, 'kind', p_kind, 'email', lower(v_email), 'full_name', v_name,
    'teams', private.wall_team_names(v_teams), 'is_admin', coalesce(v_admin, false),
    'expires_at', v_until,
    'sender', private.wall_person_name(v_me),
    'sender_email', (select u.email from public.memberships m join public.users u on u.id = m.user_id where m.id = v_me));
end;
$$;

-- What the mail server said about a link's e-mail.
create or replace function public.wall_link_mailed(p_link_id uuid, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.jwt_org_id();
  v_err text := nullif(btrim(coalesce(p_error, '')), '');
  l     public.wall_access_links;
begin
  if not private.wall_can_manage_people() then
    raise exception 'Only a Display Walls admin sends a link' using errcode = '42501';
  end if;
  select * into l from public.wall_access_links where id = p_link_id and org_id = v_org;
  if not found then
    raise exception 'That link is not one of this organisation''s' using errcode = '23514';
  end if;
  if l.invitation_id is not null then
    update public.wall_invitations
       set emailed_at = case when v_err is null then now() else emailed_at end,
           email_error = left(v_err, 500)
     where id = l.invitation_id;
  end if;
  perform private.wall_people_note(v_org,
    case when v_err is not null then 'email_failed'
         when l.kind = 'invitation' then 'invitation_emailed' else 'link_sent' end,
    l.membership_id, l.email,
    case when v_err is null then jsonb_build_object('link', l.kind)
         else jsonb_build_object('link', l.kind, 'error', left(v_err, 500)) end);
end;
$$;

-- Somebody added at once: what the e-mail needs, and (called again with the
-- outcome) what the mail server said.
create or replace function public.wall_added_mail(p_membership_id uuid, p_outcome text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.jwt_org_id();
  v_me  uuid := private.active_membership_id();
  v     jsonb;
begin
  if not private.wall_can_manage_people() then
    raise exception 'Only a Display Walls admin writes to the people' using errcode = '42501';
  end if;
  select jsonb_build_object(
           'email', lower(u.email), 'full_name', private.wall_person_name(m.id),
           'is_admin', wm.is_admin,
           'teams', private.wall_team_names(array(select t.team_id from public.wall_member_teams t
                                                   where t.wall_member_id = wm.id)),
           'sender', private.wall_person_name(v_me),
           'sender_email', (select su.email from public.memberships sm join public.users su on su.id = sm.user_id
                             where sm.id = v_me))
    into v
    from public.wall_members wm
    join public.memberships m on m.id = wm.membership_id
    join public.users u on u.id = m.user_id
   where wm.membership_id = p_membership_id and wm.org_id = v_org;
  if v is null then
    raise exception 'That person is not in Display Walls' using errcode = '23514';
  end if;
  if p_outcome is not null then
    perform private.wall_people_note(v_org,
      case when p_outcome = '' then 'added_emailed' else 'email_failed' end,
      p_membership_id, v ->> 'email',
      case when p_outcome = '' then '{}'::jsonb
           else jsonb_build_object('added', true, 'error', left(p_outcome, 500)) end);
  end if;
  return v;
end;
$$;

-- ── The invited person's side (the service role only) ────────────────────────

-- What a link is for. Null for one that does not open: used, ended, expired,
-- unknown, or its invitation taken back — all the same to who asks.
create or replace function public.wall_link_peek(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  l       public.wall_access_links;
  inv     public.wall_invitations;
  v_user  uuid;
  v_login text;
  v_name  text;
  v_teams uuid[];
  v_admin boolean;
begin
  select * into l from public.wall_access_links where token_hash = p_token_hash;
  if not found or not private.wall_link_live(l) then
    return null;
  end if;

  if l.kind = 'invitation' then
    select * into inv from public.wall_invitations where id = l.invitation_id and accepted_at is null;
    if not found then
      return null;
    end if;
    v_name := inv.full_name; v_teams := inv.team_ids; v_admin := inv.is_admin;
    select u.id into v_user from auth.users u where lower(u.email) = l.email order by u.created_at limit 1;
    v_login := case
      when v_user is null then 'none'
      when exists (select 1 from public.memberships m where m.user_id = v_user and m.org_id = l.org_id) then 'member_here'
      when exists (select 1 from public.memberships m where m.user_id = v_user) then 'member_elsewhere'
      else 'nobody' end;
  else
    select m.user_id, private.wall_person_name(m.id), wm.is_admin,
           coalesce(array(select t.team_id from public.wall_member_teams t where t.wall_member_id = wm.id), '{}'::uuid[])
      into v_user, v_name, v_admin, v_teams
      from public.wall_members wm join public.memberships m on m.id = wm.membership_id
     where wm.membership_id = l.membership_id and m.status = 'active' and m.role = 'wall';
    if not found then
      return null;
    end if;
    v_login := 'member_here';
  end if;

  return jsonb_build_object(
    'kind', l.kind, 'org_id', l.org_id, 'email', l.email, 'full_name', v_name,
    'teams', private.wall_team_names(v_teams), 'is_admin', coalesce(v_admin, false),
    'expires_at', l.expires_at,
    'sender', coalesce(private.wall_person_name(l.created_by), 'An admin'),
    'login', v_login, 'user_id', v_user);
end;
$$;

-- Lets the person in and spends the link, together. The login must be the one
-- the link was mailed to. `p_keep_session` is the session the person is
-- taking a sign-in link up WITH (they came back from Google): every other
-- session of that login ends, that one stays.
create or replace function public.wall_link_take(
  p_token_hash text, p_user uuid, p_keep_session uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  l    public.wall_access_links;
  inv  public.wall_invitations;
  v_m  uuid;
  dead constant text := 'This link no longer works';
begin
  select * into l from public.wall_access_links where token_hash = p_token_hash for update;
  if not found or not private.wall_link_live(l) then
    raise exception '%', dead using errcode = '23514';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user and lower(u.email) = l.email) then
    raise exception 'That login is not the address this link was sent to' using errcode = '42501';
  end if;

  if l.kind = 'invitation' then
    select * into inv from public.wall_invitations
     where id = l.invitation_id and accepted_at is null
       for update;
    if not found then
      raise exception '%', dead using errcode = '23514';
    end if;
    insert into public.users (id, email) values (p_user, l.email) on conflict do nothing;
    select m.id into v_m from public.memberships m where m.user_id = p_user and m.org_id = l.org_id;
    if v_m is null then
      insert into public.memberships (org_id, user_id, role)
      values (l.org_id, p_user, 'wall')
      returning id into v_m;
    else
      update public.memberships set status = 'active'
       where id = v_m and role = 'wall' and status <> 'active';
    end if;
    perform private.wall_member_put(l.org_id, v_m, inv.team_ids, inv.is_admin);
    update public.users u
       set full_name = coalesce(nullif(btrim(u.full_name), ''), inv.full_name),
           last_active_org_id = coalesce(u.last_active_org_id, l.org_id)
     where u.id = p_user;
    update public.wall_invitations set accepted_at = now(), membership_id = v_m where id = inv.id;
    insert into public.wall_people_log (org_id, actor_id, kind, membership_id, email, params)
    values (l.org_id, null, 'joined', v_m, l.email,
            jsonb_build_object('via', 'link', 'teams', private.wall_team_keys(inv.team_ids),
                               'admin', inv.is_admin, 'invited_by', inv.invited_by));

  else
    select m.id into v_m
      from public.wall_members wm join public.memberships m on m.id = wm.membership_id
     where wm.membership_id = l.membership_id and m.user_id = p_user
       and m.status = 'active' and m.role = 'wall';
    if v_m is null then
      raise exception '%', dead using errcode = '23514';
    end if;
    -- Whoever was signed in with the old password is signed out.
    delete from auth.sessions s
     where s.user_id = p_user and (p_keep_session is null or s.id <> p_keep_session);
    insert into public.wall_people_log (org_id, actor_id, kind, membership_id, email, params)
    values (l.org_id, null, 'signed_in_by_link', v_m, l.email, jsonb_build_object('sent_by', l.created_by));
  end if;

  update public.wall_access_links set used_at = now() where id = l.id;
  return jsonb_build_object('kind', l.kind, 'org_id', l.org_id, 'membership_id', v_m, 'email', l.email);
end;
$$;

-- ── Invite: a login that proves nothing is invited, not refused ──────────────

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

  -- A login that is not one of the organisation's people and that Google does
  -- not vouch for proves nothing about whose the address is. It is invited
  -- like a new address: the link in the e-mail will be the proof.
  if v_user is not null
     and not exists (select 1 from public.memberships x where x.user_id = v_user and x.org_id = v_org)
     and not private.wall_login_proven(v_user, v_email) then
    v_user := null;
  end if;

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
    -- Not one of the organisation's people yet, and Google vouches for them
    -- (anything else was turned into an invitation above).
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

-- ── Out of the module: the person's sign-in links end with it ────────────────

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
  update public.wall_access_links set ended_at = now()
   where membership_id = wm.membership_id and used_at is null and ended_at is null;
  -- A wall-only person has nothing else here: out of the module is out.
  update public.memberships set status = 'suspended'
   where id = wm.membership_id and role = 'wall'
  returning role::text into v_role;
  perform private.wall_people_note(v_org, 'removed', wm.membership_id, null,
    jsonb_build_object('suspended', v_role is not null));
end;
$$;

-- ── The roster: what happened to each invitation's e-mail and link ───────────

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
               'created_at', i.created_at,
               'emailed_at', i.emailed_at, 'email_error', i.email_error,
               -- The newest link made for it, live or not: until when it is (or was) good.
               'link_expires_at', (select l.expires_at from public.wall_access_links l
                                    where l.invitation_id = i.id and l.ended_at is null
                                    order by l.created_at desc limit 1))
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
  private.wall_link_live(public.wall_access_links), private.wall_person_name(uuid),
  private.wall_team_names(uuid[])
  from public, anon, authenticated;
revoke all on function
  public.wall_link_issue(text, uuid, text), public.wall_link_mailed(uuid, text),
  public.wall_added_mail(uuid, text)
  from public, anon;
grant execute on function
  public.wall_link_issue(text, uuid, text), public.wall_link_mailed(uuid, text),
  public.wall_added_mail(uuid, text)
  to authenticated;
-- The invited person has no session: these are for the server's own key only.
revoke all on function public.wall_link_peek(text), public.wall_link_take(text, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.wall_link_peek(text), public.wall_link_take(text, uuid, uuid)
  to service_role;
