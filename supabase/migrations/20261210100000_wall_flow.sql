-- Display Walls — the flow as the team works it (meeting of 8 Dec 2026;
-- docs/superpowers/specs/2026-12-08-display-walls-flow-after-meeting-design.md,
-- "Delivery 3 — Flow").
--
-- THE NINE STEPS CHANGE. Whoever asks for a wall already has the photos and
-- the measures, so the surfaces are step 1's; the old step 2 is gone. Design &
-- Rendering is step 2. The dealer's yes or no is a step of its own, DEALER
-- APPROVAL, step 3, with rounds: what was sent, what the dealer answered, in
-- the dealer's words when the answer is "change this".
--
--   1 general       General & Intake     surfaces, their photos, "before" photos
--   2 renderings    Design & Rendering   technical drawings, renderings
--   3 approval      Dealer Approval      the rounds
--   4–9             as they were
--
-- STEP 2 IS SENT FOR APPROVAL, not marked complete, while the dealer has not
-- answered: that needs a rendering — with step 6's print order, the only rules
-- in the module that block closing a step. STEP 3 CLOSES BY THE ANSWER.
-- "Changes requested" opens step 2 again by rule, no admin needed.
--
-- THE PROJECTS THAT EXIST come through private.wall_flow_convert, once an
-- organisation: nothing is lost, the old step rows are kept aside
-- (wall_flow_backup), and a history line written before still names its step
-- as it was called then (params.step_label).

-- ── A round of approval ──────────────────────────────────────────────────────

create table public.wall_approval_rounds (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id),
  wall_id      uuid not null references public.walls (id) on delete cascade,
  round_no     int  not null check (round_no > 0),
  sent_at      timestamptz not null default now(),
  -- Null on a round brought over whose sender nobody recorded.
  sent_by      uuid references public.memberships (id),
  -- What was sent, as it was that day: [{file_id, doc_id, version_no,
  -- file_name}]. A snapshot, so a rendering removed or replaced afterwards
  -- does not change what the dealer was shown.
  files        jsonb not null default '[]'::jsonb check (jsonb_typeof(files) = 'array'),
  -- Null while the dealer has not answered. "replaced": sent again before an
  -- answer. "withdrawn": Dealer Approval was skipped while it waited.
  answer       text check (answer in ('approved', 'changes', 'replaced', 'withdrawn')),
  answered_at  timestamptz,
  answered_by  uuid references public.memberships (id),
  -- The dealer's words: required for "changes" by the function that records
  -- them, absent on a request brought over from before.
  words        text check (words is null or char_length(words) between 1 and 4000),
  -- Made by the conversion from the old four-state dealer response.
  brought_over boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (wall_id, round_no),
  check ((answer is null) = (answered_at is null))
);
-- One round waits for an answer at a time.
create unique index wall_approval_rounds_waiting_idx
  on public.wall_approval_rounds (wall_id) where answer is null;
create trigger set_updated_at before update on public.wall_approval_rounds
  for each row execute function private.set_updated_at();
alter table public.wall_approval_rounds enable row level security;
create policy wall_approval_rounds_select on public.wall_approval_rounds
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));

-- What the conversion found, kept aside so it can be put back. Closed: no
-- policy, so no client reads or writes it.
create table public.wall_flow_backup (
  id         bigint generated always as identity primary key,
  org_id     uuid not null references public.organizations (id),
  -- definition, step, step_person, file, team, team_member, invitation
  what       text not null,
  data       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index wall_flow_backup_org_idx on public.wall_flow_backup (org_id, what);
create trigger set_updated_at before update on public.wall_flow_backup
  for each row execute function private.set_updated_at();
alter table public.wall_flow_backup enable row level security;

-- ── A new organisation's teams and steps ─────────────────────────────────────

create or replace function private.wall_setup_org(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
      (4, 'marketing',    'Marketing',           'marketing'),
      (5, 'takeoff',      'Take-Off',            'technical_ops'),
      (6, 'signage',      'Plaques & Signage',   'marketing_production'),
      (7, 'production',   'Production',          'warehouse'),
      (8, 'shipping',     'Shipping & Delivery', 'logistics'),
      (9, 'installation', 'Installation',        'installation')
    ) as v(step_no, key, name, team_key)
    join public.wall_teams t on t.org_id = p_org and t.key = v.team_key;
  end if;
end;
$$;

-- ── The drawers follow the steps ─────────────────────────────────────────────

-- Surface photos and "before installation" photos are step 1's; the technical
-- drawings are Design's. The split of renderings into initial and final gives
-- way to the rounds: there is one drawer of renderings, and none of final ones.
create or replace function private.wall_file_step_key(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'surface_photo'   then 'general'
    when 'before_photo'    then 'general'
    when 'drawing'         then 'renderings'
    when 'rendering'       then 'renderings'
    when 'marketing'       then 'marketing'
    when 'final_marketing' then 'marketing'
    when 'takeoff'         then 'takeoff'
    when 'signage_art'     then 'signage'
    when 'print_order'     then 'signage'
    when 'shipping'        then 'shipping'
    when 'during_photo'    then 'installation'
    when 'completed_photo' then 'installation'
  end;
$$;

create or replace function private.wall_file_move_target(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'marketing'       then 'final_marketing'
    when 'final_marketing' then 'marketing'
  end;
$$;

-- ── What is sent, and the two acts ───────────────────────────────────────────

-- The project's renderings as they stand (or stood at a moment): one entry a
-- document, at its newest version, in the order each first arrived.
create function private.wall_renderings_sent(p_wall uuid, p_asof timestamptz default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'file_id', x.id, 'doc_id', x.doc_id, 'version_no', x.version_no, 'file_name', x.file_name)
           order by x.first_at, x.doc_id), '[]'::jsonb)
  from (
    select distinct on (f.doc_id) f.id, f.doc_id, f.version_no, f.file_name,
           min(f.created_at) over (partition by f.doc_id) as first_at
      from public.wall_files f
     where f.wall_id = p_wall and f.kind = 'rendering'
       and (p_asof is null or f.created_at <= p_asof)
     order by f.doc_id, f.version_no desc
  ) x;
$$;

-- SEND FOR APPROVAL: step 2's closing act while the dealer has not answered.
create function public.wall_approval_send(p_wall_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  s        public.wall_steps;
  v_me     uuid := private.active_membership_id();
  v_no     int;
  v_ap     int;
  v_files  jsonb;
  v_round  int;
begin
  w := private.wall_open_for_write(p_wall_id);
  v_no := private.wall_step_no(w.org_id, 'renderings');
  v_ap := private.wall_step_no(w.org_id, 'approval');
  if v_no is null or v_ap is null then
    raise exception 'This organisation has no approval step' using errcode = '23514';
  end if;
  if not private.wall_step_mine(w.id, v_no) then
    raise exception 'This step is with somebody else' using errcode = '42501';
  end if;

  select * into s from public.wall_steps
   where wall_id = w.id and step_no = v_no
     for update;
  if not found or s.status <> 'in_progress' then
    raise exception 'Only a step in progress is sent for approval' using errcode = '23514';
  end if;
  if exists (select 1 from public.wall_steps a
              where a.wall_id = w.id and a.step_no = v_ap
                and a.status in ('completed', 'skipped')) then
    raise exception 'The dealer''s answer is already closed; complete the step instead'
      using errcode = '23514';
  end if;

  v_files := private.wall_renderings_sent(w.id);
  if jsonb_array_length(v_files) = 0 then
    raise exception 'There is no rendering to send yet' using errcode = '23514';
  end if;

  -- Sent again before an answer: the round that waited is replaced by this one.
  update public.wall_approval_rounds
     set answer = 'replaced', answered_at = now(), answered_by = v_me
   where wall_id = w.id and answer is null;

  insert into public.wall_approval_rounds (org_id, wall_id, round_no, sent_by, files)
  select w.org_id, w.id, coalesce(max(r.round_no), 0) + 1, v_me, v_files
    from public.wall_approval_rounds r where r.wall_id = w.id
  returning round_no into v_round;

  update public.wall_steps
     set status = 'completed', finished_at = now(), finished_by = v_me
   where id = s.id;
  perform private.wall_log(w.id, v_no, 'approval_sent', jsonb_build_object(
    'round', v_round, 'files', jsonb_array_length(v_files),
    'days', round((extract(epoch from now() - coalesce(s.started_at, now())) / 86400)::numeric, 1)));
  perform private.wall_advance(w.id, v_no);
  return v_round;
end;
$$;

-- THE DEALER'S ANSWER: step 3's closing act.
create function public.wall_approval_answer(p_wall_id uuid, p_answer text, p_words text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  a        public.wall_steps;
  d        public.wall_steps;
  r        public.wall_approval_rounds;
  v_me     uuid := private.active_membership_id();
  v_no     int;
  v_ap     int;
  v_files  jsonb;
  v_words  text := nullif(btrim(coalesce(p_words, '')), '');
begin
  w := private.wall_open_for_write(p_wall_id);
  v_no := private.wall_step_no(w.org_id, 'renderings');
  v_ap := private.wall_step_no(w.org_id, 'approval');
  if v_no is null or v_ap is null then
    raise exception 'This organisation has no approval step' using errcode = '23514';
  end if;
  if p_answer is null or p_answer not in ('approved', 'changes') then
    raise exception 'An answer is approved or changes' using errcode = '23514';
  end if;
  if not private.wall_step_mine(w.id, v_ap) then
    raise exception 'This step is with somebody else' using errcode = '42501';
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
    -- The step was started out of turn, or reopened: nothing waits. The round
    -- is recorded now, from the renderings there are, so the answer is about
    -- something.
    v_files := private.wall_renderings_sent(w.id);
    if jsonb_array_length(v_files) = 0 then
      raise exception 'There is no rendering to answer for' using errcode = '23514';
    end if;
    insert into public.wall_approval_rounds (org_id, wall_id, round_no, sent_by, files)
    select w.org_id, w.id, coalesce(max(x.round_no), 0) + 1, v_me, v_files
      from public.wall_approval_rounds x where x.wall_id = w.id
    returning * into r;
  end if;

  update public.wall_approval_rounds
     set answer = p_answer, answered_at = now(), answered_by = v_me, words = v_words
   where id = r.id;

  if p_answer = 'approved' then
    update public.wall_steps
       set status = 'completed', finished_at = now(), finished_by = v_me
     where id = a.id;
    perform private.wall_log(w.id, v_ap, 'approval_approved', jsonb_build_object(
      'round', r.round_no,
      'days', round((extract(epoch from now() - coalesce(a.started_at, now())) / 86400)::numeric, 1)));
    perform private.wall_advance(w.id, v_ap);
    return;
  end if;

  -- Changes: Dealer Approval waits again, and Design & Rendering is open
  -- again BY THIS RULE — the designer needs no admin to go back to work.
  update public.wall_steps
     set status = 'pending', started_at = null, finished_at = null, finished_by = null
   where id = a.id;
  perform private.wall_log(w.id, v_ap, 'approval_changes',
    jsonb_build_object('round', r.round_no, 'words', v_words));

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
end;
$$;

-- The four-state "dealer response" gives way to the rounds. The columns it
-- wrote (walls.rendering_status…) stay where they are, unread.
drop function public.wall_rendering_status(uuid, text);

-- ── Functions that learn the new steps ───────────────────────────────────────

-- Step 2 is sent, step 3 is answered: neither is plainly "completed" while the dealer has not answered.
CREATE OR REPLACE FUNCTION public.wall_step_action(p_wall_id uuid, p_step_no integer, p_action text, p_reason text DEFAULT NULL::text)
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

-- The owner is put with Dealer Approval too.
CREATE OR REPLACE FUNCTION public.wall_create(p_account_id uuid, p_owner_id uuid DEFAULT NULL::uuid, p_priority boolean DEFAULT false, p_target_deadline date DEFAULT NULL::date, p_display_type text DEFAULT NULL::text, p_contact jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- …and with Dealer Approval: she is the one who talks to the dealer.
  insert into public.wall_step_people (org_id, wall_id, step_no, membership_id, added_by, told_at)
  select v_org, v_id, d.step_no, v_owner, v_me, case when v_owner = v_me then now() end
    from public.wall_step_definitions d
   where d.org_id = v_org and d.key = 'approval'
  on conflict (wall_id, step_no, membership_id) do nothing;

  perform private.wall_log(v_id, null, 'wall_created');
  perform private.wall_advance(v_id, 0);
  return v_id;
end;
$function$;

-- A new owner joins Dealer Approval while it is not closed.
CREATE OR REPLACE FUNCTION public.wall_update(p_wall_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    -- And Dealer Approval, while it is not closed: the owner talks to the dealer.
    if k = 'owner_id' and exists (
         select 1 from public.wall_steps s
          where s.wall_id = w.id and s.step_no = private.wall_step_no(w.org_id, 'approval')
            and s.status not in ('completed', 'skipped')) then
      insert into public.wall_step_people (org_id, wall_id, step_no, membership_id, added_by, told_at)
      values (w.org_id, w.id, private.wall_step_no(w.org_id, 'approval'), v_new::uuid, v_me,
              case when v_new::uuid = v_me then now() end)
      on conflict (wall_id, step_no, membership_id) do update
         set removed_at = null, added_by = excluded.added_by, added_at = now(),
             told_at = coalesce(public.wall_step_people.told_at, excluded.told_at);
    end if;
  end loop;
end;
$function$;

-- The surfaces are step 1's: whoever may write step 1 writes every surface.
CREATE OR REPLACE FUNCTION public.wall_surface_save(p_wall_id uuid, p_surface_id uuid, p_patch jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w        public.walls;
  s        public.wall_surfaces;
  n        public.wall_surfaces;
  v_me     uuid := private.active_membership_id();
  v_writer boolean;
  v_sales  boolean;
  v_step   int;
  v_fields jsonb := '{}'::jsonb;
  k        text;
begin
  w := private.wall_open_for_write(p_wall_id);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('name', 'kind', 'width_in', 'height_in', 'depth_in', 'notes') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;

  v_writer := private.wall_can_write_key(w.org_id, 'general');
  v_sales  := private.wall_can_write_key(w.org_id, 'general');
  v_step   := private.wall_step_no(w.org_id, 'general');

  if p_surface_id is null then
    if not (v_writer or v_sales) then
      raise exception 'Only step 1''s people or a Display Walls admin add a surface'
        using errcode = '42501';
    end if;
    if length(btrim(coalesce(p_patch ->> 'name', ''))) = 0 then
      raise exception 'A surface needs a name' using errcode = '23514';
    end if;
    insert into public.wall_surfaces
      (org_id, wall_id, position, name, kind, width_in, height_in, depth_in, notes, created_by)
    values (
      w.org_id, w.id,
      (select coalesce(max(x.position), 0) + 1 from public.wall_surfaces x where x.wall_id = w.id),
      btrim(p_patch ->> 'name'),
      coalesce(p_patch ->> 'kind', 'custom'),
      round((p_patch ->> 'width_in')::numeric, 2),
      round((p_patch ->> 'height_in')::numeric, 2),
      round((p_patch ->> 'depth_in')::numeric, 2),
      nullif(btrim(p_patch ->> 'notes'), ''),
      v_me)
    returning * into s;
    perform private.wall_log(w.id, v_step, 'surface_added',
      jsonb_build_object('surface_id', s.id, 'name', s.name));
    return s.id;
  end if;

  select * into s from public.wall_surfaces
   where id = p_surface_id and wall_id = w.id
     for update;
  if not found then
    raise exception 'Surface not found' using errcode = '42501';
  end if;
  if not (v_writer or (v_sales and s.created_by = v_me)) then
    raise exception 'Only step 1''s people or a Display Walls admin edit this surface'
      using errcode = '42501';
  end if;

  n := s;
  if p_patch ? 'name' then
    n.name := btrim(coalesce(p_patch ->> 'name', ''));
    if n.name = '' then
      raise exception 'A surface needs a name' using errcode = '23514';
    end if;
  end if;
  if p_patch ? 'kind' then
    n.kind := coalesce(p_patch ->> 'kind', 'custom');
  end if;
  if p_patch ? 'width_in' then
    n.width_in := round((p_patch ->> 'width_in')::numeric, 2);
  end if;
  if p_patch ? 'height_in' then
    n.height_in := round((p_patch ->> 'height_in')::numeric, 2);
  end if;
  if p_patch ? 'depth_in' then
    n.depth_in := round((p_patch ->> 'depth_in')::numeric, 2);
  end if;
  if p_patch ? 'notes' then
    n.notes := nullif(btrim(p_patch ->> 'notes'), '');
  end if;

  -- Only what really changed goes in the line; a save that changes nothing
  -- writes nothing.
  foreach k in array array['name', 'kind', 'width_in', 'height_in', 'depth_in', 'notes'] loop
    if (to_jsonb(s) -> k) is distinct from (to_jsonb(n) -> k) then
      v_fields := v_fields || jsonb_build_object(
        k, jsonb_build_object('from', to_jsonb(s) -> k, 'to', to_jsonb(n) -> k));
    end if;
  end loop;
  if v_fields = '{}'::jsonb then
    return s.id;
  end if;

  update public.wall_surfaces
     set name = n.name, kind = n.kind, width_in = n.width_in, height_in = n.height_in,
         depth_in = n.depth_in, notes = n.notes
   where id = s.id;
  perform private.wall_log(w.id, v_step, 'surface_changed',
    jsonb_build_object('surface_id', s.id, 'name', n.name, 'fields', v_fields));
  return s.id;
end;
$function$;

-- The same for removing one.
CREATE OR REPLACE FUNCTION public.wall_surface_remove(p_surface_id uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  w        public.walls;
  s        public.wall_surfaces;
  v_me     uuid := private.active_membership_id();
  v_paths  text[];
  v_docs   uuid[];
begin
  select * into s from public.wall_surfaces
   where id = p_surface_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Surface not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_write(s.wall_id);

  if not (
    private.wall_can_write_key(w.org_id, 'general')
    or (private.wall_can_write_key(w.org_id, 'general')
        and s.created_by = v_me
        and not exists (
          select 1 from public.wall_files f
          where f.surface_id = s.id and f.created_by is distinct from v_me))
  ) then
    raise exception 'Only step 1''s people or a Display Walls admin remove this surface'
      using errcode = '42501';
  end if;

  select private.wall_file_paths(coalesce(array_agg(f.id), '{}'::uuid[])),
         coalesce(array_agg(distinct f.doc_id), '{}'::uuid[])
    into v_paths, v_docs
    from public.wall_files f where f.surface_id = s.id;

  delete from public.wall_surfaces where id = s.id;  -- its photos' rows go with it
  if not found then
    raise exception 'Surface not found' using errcode = '42501';
  end if;
  delete from public.wall_documents where id = any (v_docs);
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'general'),
    'surface_removed',
    jsonb_build_object('name', s.name, 'photos', coalesce(array_length(v_docs, 1), 0)));
  return v_paths;
end;
$function$;

-- The project's read carries its rounds, and no longer the four-state dealer response.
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
      'request_notes', w.request_notes,
      'owner_id', w.owner_id,
      'print_order_no', w.print_order_no, 'print_expected_on', w.print_expected_on,
      'production_notes', w.production_notes,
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
                                'notes', i.notes,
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
    -- The rounds of approval, oldest first: what was sent, what the dealer answered.
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'round_no', r.round_no, 'sent_at', r.sent_at, 'sent_by', r.sent_by,
               'files', r.files, 'answer', r.answer, 'answered_at', r.answered_at,
               'answered_by', r.answered_by, 'words', r.words, 'brought_over', r.brought_over)
             order by r.round_no)
      from public.wall_approval_rounds r where r.wall_id = w.id), '[]'::jsonb),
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

-- "Last change" does not count the reorganisation.
CREATE OR REPLACE FUNCTION public.wall_board(p_include_archived boolean DEFAULT false)
 RETURNS TABLE(id uuid, code text, legacy_label text, priority boolean, archived_at timestamp with time zone, completed_at timestamp with time zone, target_deadline date, created_at timestamp with time zone, account_id uuid, account_name text, account_city text, account_state text, parent_name text, region text, owner_id uuid, current_step_no integer, current_step_started_at timestamp with time zone, current_people jsonb, steps jsonb, current_step_due date, with_me boolean, last_change_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
             -- The line saying the steps were reorganised is not the project's own movement.
             (select max(e.created_at) from public.wall_events e
               where e.wall_id = w.id and e.kind <> 'steps_reorganised'),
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
$function$;

-- ── Bringing the existing projects over ──────────────────────────────────────
--
-- Once an organisation, and only one that still has the old nine as they were
-- set up (1 general, 2 measurements, 3 renderings). Asked again, it does
-- nothing.
--
--   new step 1 = old 1 and 2: closed when both were (skipped only if both
--                were), in progress if either had started, else waiting; the
--                earliest start, the later finish, both steps' people, the
--                later "deliver by".
--   new step 2 = old step 3 as it stood.
--   new step 3 = by the dealer response that was recorded:
--                approved  → completed that day by that person, a round approved
--                            holding the renderings there were; step 2 closed.
--                sent      → in progress, a round waiting that holds the
--                            renderings there are; step 2 closed.
--                changes   → waiting, a round closed (the words were never
--                            written); step 2 in progress.
--                none      → closed with the old renderings step where that
--                            was closed (by nobody: brought over), else waiting.
create function private.wall_flow_convert(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_arch    uuid;
  v_design  uuid;
  v_first   uuid;
  v_name2   text;
  v_name3   text;
  w         public.walls;
  s1        public.wall_steps;
  s2        public.wall_steps;
  s3        public.wall_steps;
  n1        public.wall_steps;
  n2        public.wall_steps;
  n3        public.wall_steps;
  v_answer  text;
  v_round   boolean;
  v_advance boolean;
  v_at      timestamptz;
  v_files   jsonb;
begin
  if not exists (select 1 from public.wall_step_definitions d
                  where d.org_id = p_org and d.step_no = 1 and d.key = 'general')
     or not exists (select 1 from public.wall_step_definitions d
                     where d.org_id = p_org and d.step_no = 2 and d.key = 'measurements')
     or not exists (select 1 from public.wall_step_definitions d
                     where d.org_id = p_org and d.step_no = 3 and d.key = 'renderings')
     or exists (select 1 from public.wall_step_definitions d
                 where d.org_id = p_org and d.key = 'approval') then
    return;
  end if;

  select d.team_id into v_first from public.wall_step_definitions d where d.org_id = p_org and d.step_no = 1;
  select d.name into v_name2 from public.wall_step_definitions d where d.org_id = p_org and d.step_no = 2;
  select d.name into v_name3 from public.wall_step_definitions d where d.org_id = p_org and d.step_no = 3;
  select t.id into v_arch from public.wall_teams t where t.org_id = p_org and t.key = 'architecture';
  select t.id into v_design from public.wall_teams t where t.org_id = p_org and t.key = 'design';

  -- What is about to change, kept aside.
  insert into public.wall_flow_backup (org_id, what, data)
  select p_org, 'definition', to_jsonb(d) from public.wall_step_definitions d
   where d.org_id = p_org and d.step_no in (1, 2, 3)
  union all
  select p_org, 'step', to_jsonb(s) from public.wall_steps s
   where s.org_id = p_org and s.step_no in (1, 2, 3)
  union all
  select p_org, 'step_person', to_jsonb(p) from public.wall_step_people p
   where p.org_id = p_org and p.step_no in (1, 2, 3)
  union all
  select p_org, 'file', jsonb_build_object('id', f.id, 'kind', f.kind) from public.wall_files f
   where f.org_id = p_org and f.kind = 'final_rendering'
  union all
  select p_org, 'team', to_jsonb(t) from public.wall_teams t where t.id = v_arch
  union all
  select p_org, 'team_member', to_jsonb(mt) from public.wall_member_teams mt where mt.team_id = v_arch
  union all
  select p_org, 'invitation', jsonb_build_object('id', i.id, 'team_ids', i.team_ids)
    from public.wall_invitations i where i.org_id = p_org and v_arch = any (i.team_ids);

  -- One drawer of renderings.
  update public.wall_files set kind = 'rendering'
   where org_id = p_org and kind = 'final_rendering';

  -- A line written before still names its step as it was called then.
  update public.wall_events e
     set params = e.params || jsonb_build_object('step_label',
           e.step_no || ' · ' || case e.step_no when 2 then v_name2 else v_name3 end)
   where e.org_id = p_org and e.step_no in (2, 3);

  for w in select * from public.walls x where x.org_id = p_org order by x.created_at, x.id loop
    select * into s1 from public.wall_steps where wall_id = w.id and step_no = 1;
    select * into s2 from public.wall_steps where wall_id = w.id and step_no = 2;
    select * into s3 from public.wall_steps where wall_id = w.id and step_no = 3;
    -- A project without the three rows is not one this knows how to read.
    continue when s1.id is null or s2.id is null or s3.id is null;

    -- Step 1: the old 1 and 2 together.
    n1 := s1;
    if s1.status in ('completed', 'skipped') and s2.status in ('completed', 'skipped') then
      n1.status := case when s1.status = 'skipped' and s2.status = 'skipped'
                        then 'skipped' else 'completed' end;
      n1.started_at := least(s1.started_at, s2.started_at);
      n1.finished_at := greatest(s1.finished_at, s2.finished_at);
      n1.finished_by := case when coalesce(s2.finished_at, '-infinity') >= coalesce(s1.finished_at, '-infinity')
                             then s2.finished_by else s1.finished_by end;
      n1.skip_reason := case when n1.status = 'skipped' then
        case when s1.skip_reason = s2.skip_reason then s1.skip_reason
             else concat_ws(' · ', s1.skip_reason, s2.skip_reason) end end;
    elsif s1.status <> 'pending' or s2.status <> 'pending' then
      n1.status := 'in_progress';
      n1.started_at := coalesce(least(s1.started_at, s2.started_at),
                                least(s1.finished_at, s2.finished_at), now());
      n1.finished_at := null;
      n1.finished_by := null;
      n1.skip_reason := null;
    else
      n1.status := 'pending';
      n1.started_at := null;
      n1.finished_at := null;
      n1.finished_by := null;
      n1.skip_reason := null;
    end if;
    n1.due_date := greatest(s1.due_date, s2.due_date);

    -- Step 2: the old step 3 as it stood. Step 3: by the dealer response.
    n2 := s3;
    n3 := s3;
    n3.status := 'pending';
    n3.started_at := null;
    n3.finished_at := null;
    n3.finished_by := null;
    n3.skip_reason := null;
    n3.due_date := null;
    v_at := coalesce(w.rendering_status_at, now());
    v_round := w.rendering_status in ('approved', 'sent', 'changes_requested');
    v_answer := null;
    v_advance := false;

    if w.rendering_status in ('approved', 'sent') then
      if n2.status not in ('completed', 'skipped') then
        n2.status := 'completed';
        n2.started_at := coalesce(n2.started_at, v_at);
        n2.finished_at := v_at;
        n2.finished_by := w.rendering_status_by;
        v_advance := w.rendering_status = 'approved';
      end if;
      if w.rendering_status = 'approved' then
        v_answer := 'approved';
        n3.status := 'completed';
        n3.started_at := v_at;
        n3.finished_at := v_at;
        n3.finished_by := w.rendering_status_by;
      else
        n3.status := 'in_progress';
        n3.started_at := v_at;
      end if;
    elsif w.rendering_status = 'changes_requested' then
      v_answer := 'changes';
      if n2.status <> 'in_progress' then
        n2.status := 'in_progress';
        n2.started_at := v_at;
        n2.finished_at := null;
        n2.finished_by := null;
        n2.skip_reason := null;
      end if;
    elsif s3.status = 'completed' then
      -- Closed with the renderings, by nobody: what the dealer said was not
      -- recorded here.
      n3.status := 'completed';
      n3.started_at := s3.finished_at;
      n3.finished_at := s3.finished_at;
    elsif s3.status = 'skipped' then
      -- No renderings were made: nothing to approve, for the same reason.
      n3.status := 'skipped';
      n3.finished_at := s3.finished_at;
      n3.finished_by := s3.finished_by;
      n3.skip_reason := s3.skip_reason;
    end if;

    update public.wall_steps
       set status = n1.status, started_at = n1.started_at, finished_at = n1.finished_at,
           finished_by = n1.finished_by, skip_reason = n1.skip_reason, due_date = n1.due_date
     where id = s1.id;
    update public.wall_steps
       set status = n2.status, started_at = n2.started_at, finished_at = n2.finished_at,
           finished_by = n2.finished_by, skip_reason = n2.skip_reason, due_date = n2.due_date
     where id = s2.id;
    update public.wall_steps
       set status = n3.status, started_at = n3.started_at, finished_at = n3.finished_at,
           finished_by = n3.finished_by, skip_reason = n3.skip_reason, due_date = n3.due_date
     where id = s3.id;

    if v_round then
      -- What the round holds. Still waiting: the renderings there are (what
      -- the dealer is looking at). Answered: the renderings there were at the
      -- answer — unless there were none, which in a module two weeks old means
      -- the response was marked BEFORE the files were uploaded (production's
      -- DW-013: marked at 21:04, five renderings at 21:05): then the ones
      -- there are.
      v_files := private.wall_renderings_sent(
        w.id, case when w.rendering_status = 'sent' then null else v_at end);
      if jsonb_array_length(v_files) = 0 then
        v_files := private.wall_renderings_sent(w.id);
      end if;
      insert into public.wall_approval_rounds
        (org_id, wall_id, round_no, sent_at, sent_by, files, answer, answered_at, answered_by, brought_over)
      values (p_org, w.id, 1, v_at,
              case when w.rendering_status = 'sent' then w.rendering_status_by end,
              v_files,
              v_answer,
              case when v_answer is not null then v_at end,
              case when v_answer is not null then w.rendering_status_by end,
              true);
    end if;

    perform private.wall_log(w.id, null, 'steps_reorganised',
      jsonb_build_object('was', jsonb_build_array(v_name2, v_name3)));
    -- An approval that closed steps the project was still on: what comes next
    -- starts, as it would have.
    if v_advance and w.archived_at is null and w.completed_at is null then
      perform private.wall_advance(w.id, 3);
    end if;
  end loop;

  -- Who the steps are with: old 2's people join step 1 (told once is told),
  -- old 3's become step 2's.
  insert into public.wall_step_people
    (org_id, wall_id, step_no, membership_id, added_by, added_at, removed_at, told_at)
  select p.org_id, p.wall_id, 1, p.membership_id, p.added_by, p.added_at, p.removed_at, p.told_at
    from public.wall_step_people p
   where p.org_id = p_org and p.step_no = 2
  on conflict (wall_id, step_no, membership_id) do update
     set removed_at = case when public.wall_step_people.removed_at is null or excluded.removed_at is null
                           then null
                           else greatest(public.wall_step_people.removed_at, excluded.removed_at) end,
         told_at = least(public.wall_step_people.told_at, excluded.told_at),
         added_at = least(public.wall_step_people.added_at, excluded.added_at);
  delete from public.wall_step_people p where p.org_id = p_org and p.step_no = 2;
  update public.wall_step_people p set step_no = 2 where p.org_id = p_org and p.step_no = 3;
  -- The owner is with Dealer Approval while it is not closed. Old news, as
  -- the people carried over on 8 Dec were: she is owed no e-mail for it, and
  -- is told when the step starts.
  insert into public.wall_step_people (org_id, wall_id, step_no, membership_id, told_at)
  select x.org_id, x.id, 3, x.owner_id, now()
    from public.walls x
    join public.wall_steps s on s.wall_id = x.id and s.step_no = 3
   where x.org_id = p_org and x.owner_id is not null
     and s.status not in ('completed', 'skipped')
     and private.wall_is_person(p_org, x.owner_id)
  on conflict (wall_id, step_no, membership_id) do update set removed_at = null;

  -- The definitions.
  delete from public.wall_step_definitions d where d.org_id = p_org and d.key = 'measurements';
  update public.wall_step_definitions d
     set step_no = 2, name = 'Design & Rendering'
   where d.org_id = p_org and d.key = 'renderings';
  insert into public.wall_step_definitions (org_id, step_no, key, name, team_id)
  values (p_org, 3, 'approval', 'Dealer Approval', v_first);

  -- Architecture's people are Design's; the team goes when nothing points at it.
  if v_arch is not null then
    if v_design is not null then
      insert into public.wall_member_teams (org_id, wall_member_id, team_id)
      select mt.org_id, mt.wall_member_id, v_design
        from public.wall_member_teams mt where mt.team_id = v_arch
      on conflict (wall_member_id, team_id) do nothing;
      update public.wall_invitations i
         set team_ids = array(select distinct case when x = v_arch then v_design else x end
                                from unnest(i.team_ids) x)
       where i.org_id = p_org and v_arch = any (i.team_ids);
      delete from public.wall_member_teams mt where mt.team_id = v_arch;
    end if;
    if not exists (select 1 from public.wall_member_teams mt where mt.team_id = v_arch)
       and not exists (select 1 from public.wall_step_definitions d where d.team_id = v_arch)
       and not exists (select 1 from public.wall_invitations i where v_arch = any (i.team_ids)) then
      delete from public.wall_teams t where t.id = v_arch;
    end if;
  end if;
end;
$$;

select private.wall_flow_convert(o.id) from public.organizations o;

-- ── Who may call what ────────────────────────────────────────────────────────

revoke all on function
  private.wall_renderings_sent(uuid, timestamptz), private.wall_flow_convert(uuid)
  from public, anon, authenticated;
revoke all on function
  public.wall_approval_send(uuid), public.wall_approval_answer(uuid, text, text)
  from public, anon;
grant execute on function
  public.wall_approval_send(uuid), public.wall_approval_answer(uuid, text, text)
  to authenticated;
