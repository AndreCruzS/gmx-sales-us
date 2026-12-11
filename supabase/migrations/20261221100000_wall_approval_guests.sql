-- Display Walls — THE APPROVAL PAGE AND WHO IS INVITED TO IT (Andre, 11 Dec
-- 2026; design in docs/superpowers/specs/2026-12-11-display-walls-approval-page-design.md).
--
-- "Send for approval" now says who is invited: the dealer who ANSWERS, and
-- whoever only SEES. Each gets a personal link by e-mail; the link opens the
-- project's approval page and nothing else. Somebody who answers does it on
-- the page: it is the round's answer, signed with their name.
--
--   wall_approval_guests        who is invited, per project. CLOSED: no policy;
--                               read and written through the functions below.
--                               The link is kept as its sha-256 only.
--   wall_approval_rounds        + answered_guest / answered_name (a guest's
--                               answer is never nobody's). The page shows a
--                               round's RENDERINGS and nothing else: the
--                               technical drawings are the team's (Andre).
--
-- A member's side runs as the member (who may: whoever has Design & Rendering
-- or Dealer Approval, and the module's admins). A guest's side has no session:
-- the server's routes enter with the server's own key and the link's hash, and
-- those two functions are granted to nobody else.

-- ── Who is invited ───────────────────────────────────────────────────────────

create table public.wall_approval_guests (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id),
  wall_id      uuid not null references public.walls (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  -- Kept in small letters: one row per address per project.
  email        text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  role         text not null check (role in ('approver', 'viewer')),
  -- sha-256 of the link in the last e-mail; null until one was made.
  token_hash   text unique check (token_hash is null or token_hash ~ '^[0-9a-f]{64}$'),
  invited_by   uuid references public.memberships (id),
  invited_at   timestamptz not null default now(),
  emailed_at   timestamptz,
  email_error  text,
  last_seen_at timestamptz,
  removed_at   timestamptz,
  removed_by   uuid references public.memberships (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (wall_id, email)
);
create index wall_approval_guests_wall_idx on public.wall_approval_guests (wall_id);
create trigger set_updated_at before update on public.wall_approval_guests
  for each row execute function private.set_updated_at();
-- No policy: row level security lets no client read or write a row.
alter table public.wall_approval_guests enable row level security;

alter table public.wall_approval_rounds
  add column answered_guest uuid references public.wall_approval_guests (id) on delete set null,
  add column answered_name  text check (answered_name is null or char_length(answered_name) between 1 and 120),
  -- WHAT WAS SAID OF EACH RENDERING (Andre, 11 Dec: the dealer approves image
  -- by image): [{file_id, decision: approved|changes, note}]. The round's
  -- answer follows from them: one "changes" and the round is changes.
  add column decisions      jsonb not null default '[]'::jsonb check (jsonb_typeof(decisions) = 'array');

-- ── The answer, one body with two ways in ────────────────────────────────────

-- What wall_approval_answer did after its checks, word for word, with WHO
-- answered handed in: a member (p_me), or a guest (p_guest and their name).
-- The caller has locked the project and decided the person may answer.
create function private.wall_approval_answer_do(
  w public.walls, p_answer text, p_words text, p_me uuid, p_guest uuid, p_guest_name text,
  p_decisions jsonb default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  a        public.wall_steps;
  d        public.wall_steps;
  r        public.wall_approval_rounds;
  v_no     int;
  v_ap     int;
  v_files  jsonb;
  v_words  text := nullif(btrim(coalesce(p_words, '')), '');
  v_by     jsonb := case when p_guest is null then '{}'::jsonb
                         else jsonb_build_object('guest', p_guest_name) end;
  v_dec    jsonb := coalesce(p_decisions, '[]'::jsonb);
begin
  v_no := private.wall_step_no(w.org_id, 'renderings');
  v_ap := private.wall_step_no(w.org_id, 'approval');
  if v_no is null or v_ap is null then
    raise exception 'This organisation has no approval step' using errcode = '23514';
  end if;
  if p_answer is null or p_answer not in ('approved', 'changes') then
    raise exception 'An answer is approved or changes' using errcode = '23514';
  end if;

  select * into a from public.wall_steps
   where wall_id = w.id and step_no = v_ap
     for update;
  if not found or a.status <> 'in_progress' then
    raise exception 'Only a step in progress takes the dealer''s answer' using errcode = '23514';
  end if;
  if p_answer = 'changes' and v_words is null then
    raise exception 'Say what the dealer asked to change' using errcode = '23514';
  end if;
  if char_length(v_words) > 4000 then
    raise exception 'That is too long for the dealer''s words' using errcode = '23514';
  end if;

  select * into r from public.wall_approval_rounds
   where wall_id = w.id and answer is null
     for update;
  if not found then
    -- A guest answers a round that waits, never one made for the answer.
    if p_guest is not null then
      raise exception 'This round was already answered' using errcode = '23514';
    end if;
    -- The step was started out of turn, or reopened: nothing waits. The round
    -- is recorded now, from the renderings there are, so the answer is about
    -- something.
    v_files := private.wall_renderings_sent(w.id);
    if jsonb_array_length(v_files) = 0 then
      raise exception 'There is no rendering to answer for' using errcode = '23514';
    end if;
    insert into public.wall_approval_rounds (org_id, wall_id, round_no, sent_by, files)
    select w.org_id, w.id, coalesce(max(x.round_no), 0) + 1, p_me, v_files
      from public.wall_approval_rounds x where x.wall_id = w.id
    returning * into r;
  end if;

  -- What was said of each rendering: only of renderings THIS round sent, each
  -- approved or to change, and never a "changes" inside an approval.
  if jsonb_typeof(v_dec) <> 'array' or jsonb_array_length(v_dec) > 500 then
    raise exception 'The decisions are a list, one a rendering' using errcode = '23514';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_dec) dc
     where jsonb_typeof(dc) <> 'object'
        or dc ->> 'decision' is null or dc ->> 'decision' not in ('approved', 'changes')
        or char_length(coalesce(dc ->> 'note', '')) > 1000
        or not exists (select 1 from jsonb_array_elements(r.files) f where f ->> 'file_id' = dc ->> 'file_id')
  ) then
    raise exception 'A decision is approved or changes, on a rendering of this round' using errcode = '23514';
  end if;
  if p_answer = 'approved' and exists (
    select 1 from jsonb_array_elements(v_dec) dc where dc ->> 'decision' = 'changes') then
    raise exception 'A round with a rendering to change is not approved' using errcode = '23514';
  end if;

  update public.wall_approval_rounds
     set answer = p_answer, answered_at = now(), answered_by = p_me,
         answered_guest = p_guest, answered_name = p_guest_name, words = v_words,
         decisions = (select coalesce(jsonb_agg(jsonb_build_object(
                        'file_id', dc ->> 'file_id', 'decision', dc ->> 'decision',
                        'note', nullif(btrim(coalesce(dc ->> 'note', '')), ''))), '[]'::jsonb)
                        from jsonb_array_elements(v_dec) dc)
   where id = r.id;

  if p_answer = 'approved' then
    update public.wall_steps
       set status = 'completed', finished_at = now(), finished_by = p_me
     where id = a.id;
    perform private.wall_log(w.id, v_ap, 'approval_approved', v_by || jsonb_build_object(
      'round', r.round_no,
      'days', round((extract(epoch from now() - coalesce(a.started_at, now())) / 86400)::numeric, 1)));
    perform private.wall_advance(w.id, v_ap);
    return r.round_no;
  end if;

  -- Changes: Dealer Approval waits again, and Design & Rendering is open
  -- again BY THIS RULE — the designer needs no admin to go back to work.
  update public.wall_steps
     set status = 'pending', started_at = null, finished_at = null, finished_by = null
   where id = a.id;
  perform private.wall_log(w.id, v_ap, 'approval_changes',
    v_by || jsonb_build_object('round', r.round_no, 'words', v_words));

  select * into d from public.wall_steps
   where wall_id = w.id and step_no = v_no
     for update;
  if found and d.status <> 'in_progress' then
    update public.wall_steps
       set status = 'in_progress', started_at = now(), finished_at = null,
           finished_by = null, skip_reason = null
     where id = d.id;
    perform private.wall_log(w.id, v_no, 'step_reopened', '{"auto": true}'::jsonb);
  end if;
  return r.round_no;
end;
$$;
revoke all on function private.wall_approval_answer_do(public.walls, text, text, uuid, uuid, text, jsonb)
  from public, anon, authenticated;

-- The member's way in: as it was.
create or replace function public.wall_approval_answer(p_wall_id uuid, p_answer text, p_words text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.wall_approval_answer_each(p_wall_id, p_answer, p_words, null);
end;
$$;

-- The same, said rendering by rendering (the approval page): what was decided
-- of each goes with the round's answer.
create function public.wall_approval_answer_each(
  p_wall_id uuid, p_answer text, p_words text default null, p_decisions jsonb default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w    public.walls;
  v_ap int;
begin
  w := private.wall_open_for_write(p_wall_id);
  v_ap := private.wall_step_no(w.org_id, 'approval');
  if v_ap is null or private.wall_step_no(w.org_id, 'renderings') is null then
    raise exception 'This organisation has no approval step' using errcode = '23514';
  end if;
  if p_answer is null or p_answer not in ('approved', 'changes') then
    raise exception 'An answer is approved or changes' using errcode = '23514';
  end if;
  if not private.wall_step_mine(w.id, v_ap) then
    raise exception 'This step is with somebody else' using errcode = '42501';
  end if;
  perform private.wall_approval_answer_do(w, p_answer, p_words, private.active_membership_id(), null, null, p_decisions);
end;
$$;
revoke all on function public.wall_approval_answer_each(uuid, text, text, jsonb) from public, anon;
grant execute on function public.wall_approval_answer_each(uuid, text, text, jsonb) to authenticated;

-- ── The team's side: who is invited ──────────────────────────────────────────

-- Whoever may send the round or record its answer, and the module's admins.
create function private.wall_guest_manager(p_wall uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.wall_step_mine(w.id, private.wall_step_no(w.org_id, 'renderings'))
        or private.wall_step_mine(w.id, private.wall_step_no(w.org_id, 'approval'))
      from public.walls w
     where w.id = p_wall and w.org_id = private.jwt_org_id()), false);
$$;
revoke all on function private.wall_guest_manager(uuid) from public, anon, authenticated;

-- Adds somebody, or changes their name and role; somebody removed before is
-- invited again by the same act (a new link is needed: the old one died).
create function public.wall_approval_guest_save(p_wall_id uuid, p_name text, p_email text, p_role text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w       public.walls;
  v_name  text := nullif(btrim(coalesce(p_name, '')), '');
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id    uuid;
begin
  w := private.wall_for_write(p_wall_id);
  if w.archived_at is not null then
    raise exception 'An archived wall takes no edit' using errcode = '23514';
  end if;
  if not private.wall_guest_manager(w.id) then
    raise exception 'Only whoever has Design & Rendering or Dealer Approval invites people' using errcode = '42501';
  end if;
  if v_name is null or char_length(v_name) > 120 then
    raise exception 'Give the person''s name' using errcode = '23514';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'That is not an e-mail address' using errcode = '23514';
  end if;
  if p_role is null or p_role not in ('approver', 'viewer') then
    raise exception 'A person answers or only sees' using errcode = '23514';
  end if;

  insert into public.wall_approval_guests (org_id, wall_id, name, email, role, invited_by)
  values (w.org_id, w.id, v_name, v_email, p_role, private.active_membership_id())
  on conflict (wall_id, email) do update
     set name = excluded.name, role = excluded.role,
         token_hash = case when public.wall_approval_guests.removed_at is null
                           then public.wall_approval_guests.token_hash end,
         invited_by = case when public.wall_approval_guests.removed_at is null
                           then public.wall_approval_guests.invited_by else excluded.invited_by end,
         invited_at = case when public.wall_approval_guests.removed_at is null
                           then public.wall_approval_guests.invited_at else now() end,
         removed_at = null, removed_by = null
  returning id into v_id;
  return v_id;
end;
$$;

-- The link dies at once; the row stays, for the answers it signed.
create function public.wall_approval_guest_remove(p_guest_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.wall_approval_guests;
begin
  select * into g from public.wall_approval_guests
   where id = p_guest_id and org_id = private.jwt_org_id();
  if not found or not private.is_wall_member() then
    raise exception 'Nobody like that is invited' using errcode = '42501';
  end if;
  if not private.wall_guest_manager(g.wall_id) then
    raise exception 'Only whoever has Design & Rendering or Dealer Approval removes people' using errcode = '42501';
  end if;
  update public.wall_approval_guests
     set removed_at = coalesce(removed_at, now()),
         removed_by = coalesce(removed_by, private.active_membership_id()),
         token_hash = null
   where id = g.id;
end;
$$;

-- A FRESH LINK for one person: the server made the token and hands its hash;
-- the link before it stops working. Answers who to write to.
create function public.wall_approval_guest_link(p_guest_id uuid, p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.wall_approval_guests;
  w public.walls;
begin
  select * into g from public.wall_approval_guests
   where id = p_guest_id and org_id = private.jwt_org_id()
     for update;
  if not found or not private.is_wall_member() then
    raise exception 'Nobody like that is invited' using errcode = '42501';
  end if;
  if not private.wall_guest_manager(g.wall_id) then
    raise exception 'Only whoever has Design & Rendering or Dealer Approval invites people' using errcode = '42501';
  end if;
  if g.removed_at is not null then
    raise exception 'That person was removed; add them again first' using errcode = '23514';
  end if;
  select * into w from public.walls where id = g.wall_id;
  if w.archived_at is not null then
    raise exception 'An archived wall invites nobody' using errcode = '23514';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'A link is kept as its sha-256' using errcode = '23514';
  end if;
  update public.wall_approval_guests
     set token_hash = p_token_hash, invited_at = now(), invited_by = private.active_membership_id(),
         emailed_at = null, email_error = null
   where id = g.id;
  return jsonb_build_object('id', g.id, 'name', g.name, 'email', g.email, 'role', g.role, 'wall_id', g.wall_id);
end;
$$;

-- What the e-mail did, written down by whoever just asked for it.
create function public.wall_approval_guest_mailed(p_guest_id uuid, p_error text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  update public.wall_approval_guests g
     set emailed_at = case when p_error is null then now() else g.emailed_at end,
         email_error = left(nullif(btrim(coalesce(p_error, '')), ''), 300)
   where g.id = p_guest_id and g.org_id = private.jwt_org_id()
     and private.wall_guest_manager(g.wall_id);
end;
$$;

-- What the team's screens read: who is invited (never the link), whether the
-- reader may manage them, and what the rounds gained here.
create function public.wall_approval_guests(p_wall_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  w public.walls;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  select * into w from public.walls where id = p_wall_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Wall not found' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'can_manage', private.wall_guest_manager(w.id),
    'guests', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'name', g.name, 'email', g.email, 'role', g.role,
               'invited_at', g.invited_at, 'emailed_at', g.emailed_at, 'email_error', g.email_error,
               'last_seen_at', g.last_seen_at, 'removed_at', g.removed_at,
               'has_link', g.token_hash is not null)
             order by g.removed_at is not null, g.role, g.created_at)
        from public.wall_approval_guests g where g.wall_id = w.id), '[]'::jsonb),
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object(
               'round_no', r.round_no, 'answered_name', r.answered_name)
             order by r.round_no)
        from public.wall_approval_rounds r where r.wall_id = w.id), '[]'::jsonb));
end;
$$;

-- ── The guest's side: the server only ────────────────────────────────────────

-- Everything the approval page shows, for one project. Shared by the guest's
-- way in (by the link) and the team's (by the project).
create function private.wall_approval_page(w public.walls)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'wall', jsonb_build_object(
      'id', w.id, 'org_id', w.org_id, 'code', w.code,
      'account_name', (select a.name from public.accounts a where a.id = w.account_id),
      'store_city', w.store_city, 'store_state', w.store_state,
      'closed', w.archived_at is not null or w.completed_at is not null),
    -- The answer is open while Dealer Approval is in progress and a round waits.
    'open', exists (
      select 1 from public.wall_steps s
       where s.wall_id = w.id and s.step_no = private.wall_step_no(w.org_id, 'approval')
         and s.status = 'in_progress')
      and w.archived_at is null and w.completed_at is null
      and exists (select 1 from public.wall_approval_rounds r where r.wall_id = w.id and r.answer is null),
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object(
               'round_no', r.round_no, 'sent_at', r.sent_at,
               'sent_name', (select u.full_name from public.memberships m
                               join public.users u on u.id = m.user_id where m.id = r.sent_by),
               'files', r.files, 'decisions', r.decisions, 'brought_over', r.brought_over,
               'answer', r.answer, 'answered_at', r.answered_at, 'words', r.words,
               'answered_name', coalesce(r.answered_name,
                 (select u.full_name from public.memberships m
                    join public.users u on u.id = m.user_id where m.id = r.answered_by)),
               'answered_by_guest', r.answered_guest is not null or r.answered_name is not null)
             order by r.round_no)
        from public.wall_approval_rounds r where r.wall_id = w.id), '[]'::jsonb));
$$;
revoke all on function private.wall_approval_page(public.walls) from public, anon, authenticated;

-- The same page for somebody of the module, by the project.
create function public.wall_approval_view(p_wall_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  w public.walls;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  select * into w from public.walls where id = p_wall_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Wall not found' using errcode = '42501';
  end if;
  -- Whoever has Dealer Approval records the dealer's answer from the page too.
  return private.wall_approval_page(w) || jsonb_build_object(
    'approval_step', private.wall_step_no(w.org_id, 'approval'),
    'can_record', private.wall_step_mine(w.id, private.wall_step_no(w.org_id, 'approval')));
end;
$$;

-- By the link: who holds it and the page, or null when the link opens nothing
-- (unknown, replaced, its person removed). Says the page was opened.
create function public.wall_approval_guest_peek(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.wall_approval_guests;
  w public.walls;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  select * into g from public.wall_approval_guests
   where token_hash = p_token_hash and removed_at is null;
  if not found then
    return null;
  end if;
  select * into w from public.walls where id = g.wall_id and org_id = g.org_id;
  if not found then
    return null;
  end if;
  update public.wall_approval_guests set last_seen_at = now() where id = g.id;
  return private.wall_approval_page(w)
      || jsonb_build_object('guest', jsonb_build_object('id', g.id, 'name', g.name, 'role', g.role));
end;
$$;

-- By the link: the answer of somebody invited to answer. The first answer
-- wins; a second is told the round was already answered.
create function public.wall_approval_guest_answer(
  p_token_hash text, p_answer text, p_words text default null, p_decisions jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  g       public.wall_approval_guests;
  w       public.walls;
  v_round int;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'This link no longer works' using errcode = '42501';
  end if;
  select * into g from public.wall_approval_guests
   where token_hash = p_token_hash and removed_at is null;
  if not found then
    raise exception 'This link no longer works' using errcode = '42501';
  end if;
  if g.role <> 'approver' then
    raise exception 'This link is to see, not to answer' using errcode = '42501';
  end if;
  select * into w from public.walls
   where id = g.wall_id and org_id = g.org_id
     for update;
  if not found then
    raise exception 'This link no longer works' using errcode = '42501';
  end if;
  if w.completed_at is not null or w.archived_at is not null then
    raise exception 'This project is closed' using errcode = '23514';
  end if;
  perform set_config('walls.wall', w.id::text, true);
  v_round := private.wall_approval_answer_do(w, p_answer, p_words, null, g.id, g.name, p_decisions);
  return jsonb_build_object('round', v_round, 'wall_id', w.id, 'org_id', w.org_id,
                            'guest_id', g.id, 'guest_name', g.name);
end;
$$;

-- Who is told when a step starts or opens again, for an act nobody of the
-- module did (a guest's answer): whoever is with the step; with nobody on it,
-- its team. The module's own rule (with.ts, turnAudience), for the server.
create function public.wall_step_audience(p_wall_id uuid, p_step_no int)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with on_it as (
    select sp.membership_id from public.wall_step_people sp
     where sp.wall_id = p_wall_id and sp.step_no = p_step_no and sp.removed_at is null
  ), team as (
    select wm.membership_id
      from public.walls w
      join public.wall_step_definitions d on d.org_id = w.org_id and d.step_no = p_step_no
      join public.wall_member_teams mt on mt.team_id = d.team_id
      join public.wall_members wm on wm.id = mt.wall_member_id
      join public.memberships m on m.id = wm.membership_id and m.status = 'active'
     where w.id = p_wall_id
  )
  select case when exists (select 1 from on_it)
    then jsonb_build_object('team', false, 'ids', (select jsonb_agg(membership_id) from on_it))
    else jsonb_build_object('team', true, 'ids', coalesce((select jsonb_agg(membership_id) from team), '[]'::jsonb))
  end;
$$;

revoke all on function
  public.wall_approval_guest_save(uuid, text, text, text), public.wall_approval_guest_remove(uuid),
  public.wall_approval_guest_link(uuid, text), public.wall_approval_guest_mailed(uuid, text),
  public.wall_approval_guests(uuid), public.wall_approval_view(uuid), public.wall_approval_guest_peek(text),
  public.wall_approval_guest_answer(text, text, text, jsonb), public.wall_step_audience(uuid, int)
  from public, anon, authenticated;
grant execute on function
  public.wall_approval_guest_save(uuid, text, text, text), public.wall_approval_guest_remove(uuid),
  public.wall_approval_guest_link(uuid, text), public.wall_approval_guest_mailed(uuid, text),
  public.wall_approval_guests(uuid), public.wall_approval_view(uuid)
  to authenticated;
-- The guest's side and the audience: the server's own key, nobody else.
grant execute on function
  public.wall_approval_guest_peek(text), public.wall_approval_guest_answer(text, text, text, jsonb),
  public.wall_step_audience(uuid, int)
  to service_role;
