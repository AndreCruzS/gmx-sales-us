-- "NEED HELP" ON A STEP OF THE CARDS (João, meeting of 2026-12-29: "se ele
-- travar em algum momento precisar de ajuda"; built as agreed with Andre the
-- same day).
--
--   · A rep asks on the step that is stuck, with a reason from a short list and
--     a line of words. One open request per step.
--   · Bianca and João are told (in the app, and by e-mail: the page asks the
--     server right after). Whoever takes it is named on the step.
--   · While somebody else owes the answer the step is not the rep's delay: it
--     does not count as late.
--   · It is closed by an ANSWER. The rep then has a new business day for the step.
--   · Ticking the step, or taking the request back, closes it too.

create table public.opening_help (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id),
  item_id      uuid not null references public.account_opening_items(id) on delete cascade,
  reason       text not null check (reason in (
                 'DECIDER_UNKNOWN', 'DECIDER_UNREACHABLE', 'NOT_INTERESTED',
                 'DISTRIBUTOR_CONTACT', 'DISTRIBUTOR_SILENT',
                 'PORTAL', 'MARKETING_MATERIAL', 'OTHER')),
  note         text check (length(note) <= 1000),
  asked_by     uuid not null references public.memberships(id),
  asked_at     timestamptz not null default now(),
  taken_by     uuid references public.memberships(id),
  taken_at     timestamptz,
  answer       text check (length(answer) <= 2000),
  closed_by    uuid references public.memberships(id),
  closed_at    timestamptz,
  closed_how   text check (closed_how in ('ANSWERED', 'WITHDRAWN', 'DONE')),
  -- When each e-mail went; written by the server only.
  asked_mail_at  timestamptz,
  answer_mail_at timestamptz,
  updated_at   timestamptz not null default now(),
  constraint opening_help_other_says_what check (reason <> 'OTHER' or nullif(btrim(note), '') is not null),
  constraint opening_help_closed_whole check ((closed_at is null) = (closed_how is null)),
  constraint opening_help_answered_with_words check (closed_how is distinct from 'ANSWERED' or nullif(btrim(answer), '') is not null)
);
comment on table public.opening_help is
  'A rep stuck on a step of the account-opening cards: why, who took it, and the answer. Written by the opening_help_* functions only.';

create unique index opening_help_one_open on public.opening_help (item_id) where closed_at is null;
create index opening_help_item_idx on public.opening_help (item_id, asked_at desc);
create index opening_help_org_open_idx on public.opening_help (org_id, asked_at) where closed_at is null;

create trigger set_updated_at before update on public.opening_help
  for each row execute function private.set_updated_at();

alter table public.opening_help enable row level security;
-- Whoever reads the step (its own policy) reads what was asked on it.
create policy opening_help_select on public.opening_help
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
    and exists (select 1 from public.account_opening_items i where i.id = item_id)
  );
revoke all on public.opening_help from anon, authenticated;
grant select on public.opening_help to authenticated;
grant all on public.opening_help to service_role;

-- ── Who is told ──────────────────────────────────────────────────────────────

alter table public.memberships
  add column gets_help_requests boolean not null default false;
comment on column public.memberships.gets_help_requests is
  'Told when a rep asks for help on a card. With nobody marked in an organisation, its admins are told.';

update public.memberships m
   set gets_help_requests = true
  from public.users u
 where u.id = m.user_id
   and m.role in ('admin', 'manager')
   and lower(u.email) in ('bianca@gmxgroup.us', 'joao@gmxgroup.us');

-- ── Reads ────────────────────────────────────────────────────────────────────

create or replace function private.opening_help_waiting(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.opening_help h where h.item_id = p_item_id and h.closed_at is null);
$$;
revoke all on function private.opening_help_waiting(uuid) from public;

-- The request a step shows: the open one, or the last one answered.
create or replace function private.opening_help_of(p_item_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'id', h.id, 'reason', h.reason, 'note', h.note, 'asked_at', h.asked_at,
           'asked_by_name', ua.full_name,
           'taken_by_name', ut.full_name,
           'answer', h.answer, 'answered_by_name', uc.full_name, 'closed_at', h.closed_at)
    from public.opening_help h
    left join public.memberships ma on ma.id = h.asked_by
    left join public.users ua on ua.id = ma.user_id
    left join public.memberships mt on mt.id = h.taken_by
    left join public.users ut on ut.id = mt.user_id
    left join public.memberships mc on mc.id = h.closed_by
    left join public.users uc on uc.id = mc.user_id
   where h.item_id = p_item_id
     and (h.closed_at is null or h.closed_how = 'ANSWERED')
   order by h.closed_at is null desc, h.asked_at desc
   limit 1;
$$;
revoke all on function private.opening_help_of(uuid) from public;

create or replace function private.opening_card(p_opening_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
as $function$
  select jsonb_build_object(
    'opening_id',     o.id,
    'account_id',     a.id,
    'account_name',   a.name,
    'city',           a.city,
    'state',          a.state,
    'owner_id',       o.owner_id,
    'pk_activity_id', o.pk_activity_id,
    'started_at',     o.started_at,
    'opened_at',      o.opened_at,
    'next_step', (
      select jsonb_build_object(
               'id',       n.id,
               'action',   case when n.owner_id in (select private.visible_membership_ids())
                                  or private.is_admin()
                                then n.action end,
               'due_date', n.due_date,
               'due_time', n.due_time)
      from public.next_actions n
      where n.org_id = o.org_id
        and n.account_id = o.account_id
        and n.completed_at is null
        and n.due_date >= current_date
        and n.opening_item_id is null
      order by n.due_date, n.due_time nulls last, n.created_at, n.id
      limit 1
    ),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id',             i.id,
               'step_key',       i.step_key,
               'card',           d.card,
               'position',       d.position,
               'label',          d.label,
               'rule',           d.rule,
               'done_at',        i.done_at,
               'origin',         i.origin,
               'done_by_name',   u.full_name,
               'evidence_kind',  i.evidence_kind,
               'evidence_label', i.evidence_label,
               'due_at',         i.due_at,
               'help',           private.opening_help_of(i.id),
               'task', (
                 select jsonb_build_object('id', n.id, 'due_date', n.due_date,
                                           'due_time', n.due_time, 'time_zone', n.time_zone)
                 from public.next_actions n
                 where n.opening_item_id = i.id
                   and n.completed_at is null
               ))
             order by d.position, i.step_key)
      from public.account_opening_items i
      left join public.opening_step_definitions d
        on d.org_id = i.org_id and d.key = i.step_key
      left join public.memberships m on m.id = i.done_by
      left join public.users u on u.id = m.user_id
      where i.opening_id = o.id
    ), '[]'::jsonb)
  )
  from public.account_openings o
  join public.accounts a on a.id = o.account_id
  where o.id = p_opening_id;
$function$
;

create or replace function public.opening_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
as $function$
declare
  v_me   uuid := private.active_membership_id();
  v_org  uuid := private.jwt_org_id();
  v_role text;
begin
  if v_me is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select m.role::text into v_role from public.memberships m where m.id = v_me;
  if v_role = 'wall' then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'reps', coalesce((
      select jsonb_agg(jsonb_build_object(
               'membership_id', r.owner_id,
               'name',          r.full_name,
               'checks_done',   r.checks_done,
               'checks_total',  r.checks_total,
               'opening',       r.opening,
               'opened',        r.opened,
               'late',          r.late)
             order by r.full_name, r.owner_id)
      from (
        select o.owner_id,
               u.full_name,
               sum(c.done)::int                                   as checks_done,
               sum(c.total)::int                                  as checks_total,
               count(*) filter (where o.opened_at is null)::int     as opening,
               count(*) filter (where o.opened_at is not null)::int as opened,
               count(*) filter (where c.late)::int                as late
        from public.account_openings o
        join public.memberships m on m.id = o.owner_id
        left join public.users u on u.id = m.user_id
        cross join lateral (
          select count(*) filter (where i.done_at is not null) as done,
                 count(*)                                      as total,
                 coalesce(bool_or(i.done_at is null and i.due_at < now()
                                  and not private.opening_help_waiting(i.id)), false) as late
          from public.account_opening_items i
          where i.opening_id = o.id
        ) c
        where o.org_id = v_org
          and o.owner_id is not null
          and (case when v_role = 'rep' then o.owner_id = v_me
                    else o.owner_id in (select private.visible_membership_ids()) end)
        group by o.owner_id, u.full_name
      ) r
    ), '[]'::jsonb),
    'unassigned', case
      when private.opening_can_manage() then (
        select count(*)::int from public.account_openings o
        where o.org_id = v_org and o.owner_id is null)
      else 0
    end
  );
end;
$function$
;

-- Every open request the caller may answer, the longest waiting first.
create or replace function public.opening_help_open()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.active_membership_id() is null or not private.opening_can_manage() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', h.id, 'account_id', a.id, 'account_name', a.name, 'city', a.city,
             'step', coalesce(d.label, i.step_key), 'reason', h.reason, 'note', h.note,
             'asked_at', h.asked_at, 'asked_by_name', ua.full_name,
             'answer_due', private.business_day_after(h.asked_at, 1),
             'taken_by', h.taken_by, 'taken_by_name', ut.full_name)
           order by h.asked_at, h.id)
      from public.opening_help h
      join public.account_opening_items i on i.id = h.item_id
      join public.account_openings o on o.id = i.opening_id
      join public.accounts a on a.id = o.account_id
      left join public.opening_step_definitions d on d.org_id = i.org_id and d.key = i.step_key
      left join public.memberships ma on ma.id = h.asked_by
      left join public.users ua on ua.id = ma.user_id
      left join public.memberships mt on mt.id = h.taken_by
      left join public.users ut on ut.id = mt.user_id
     where h.org_id = private.jwt_org_id()
       and h.closed_at is null
       and private.opening_can_read(o.owner_id)
  ), '[]'::jsonb);
end;
$$;

-- ── Writes ───────────────────────────────────────────────────────────────────

create or replace function public.opening_help_ask(p_item_id uuid, p_reason text, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me    uuid := private.active_membership_id();
  v_org   uuid := private.jwt_org_id();
  v_owner uuid;
  v_done  timestamptz;
  v_id    uuid;
begin
  if v_me is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select o.owner_id, i.done_at into v_owner, v_done
    from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where i.id = p_item_id and i.org_id = v_org
     for update of o;
  if not found or not private.opening_can_work(v_owner) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v_done is not null then
    raise exception 'This step is done' using errcode = '23514';
  end if;
  if private.opening_help_waiting(p_item_id) then
    raise exception 'Help was already asked for on this step' using errcode = '23514';
  end if;
  if p_reason = 'OTHER' and nullif(btrim(p_note), '') is null then
    raise exception 'Say what you need' using errcode = '23514';
  end if;
  insert into public.opening_help (org_id, item_id, reason, note, asked_by)
  values (v_org, p_item_id, p_reason, nullif(btrim(p_note), ''), v_me)
  returning id into v_id;
  return v_id;
end;
$$;

-- An admin or a manager says "it is with me". Somebody else may take it over.
create or replace function public.opening_help_take(p_help_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.opening_can_manage() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.opening_help h
     set taken_by = private.active_membership_id(), taken_at = now()
    from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where h.id = p_help_id and h.org_id = private.jwt_org_id() and h.closed_at is null
     and i.id = h.item_id and private.opening_can_read(o.owner_id);
  if not found then
    raise exception 'This request is not open any more' using errcode = '23514';
  end if;
end;
$$;

create or replace function public.opening_help_answer(p_help_id uuid, p_answer text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me   uuid := private.active_membership_id();
  v_item uuid;
  v_due  timestamptz := private.business_day_after(now(), 1);
begin
  if not private.opening_can_manage() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if nullif(btrim(p_answer), '') is null then
    raise exception 'Write the answer' using errcode = '23514';
  end if;
  -- The opening first, as a tick does: the two never wait on each other.
  perform 1
    from public.account_openings o
    join public.account_opening_items i on i.opening_id = o.id
    join public.opening_help h on h.item_id = i.id
   where h.id = p_help_id and h.org_id = private.jwt_org_id()
     for update of o;
  update public.opening_help h
     set answer = btrim(p_answer), closed_at = now(), closed_how = 'ANSWERED', closed_by = v_me,
         taken_by = coalesce(h.taken_by, v_me), taken_at = coalesce(h.taken_at, now())
    from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where h.id = p_help_id and h.org_id = private.jwt_org_id() and h.closed_at is null
     and i.id = h.item_id and private.opening_can_read(o.owner_id)
  returning h.item_id into v_item;
  if v_item is null then
    raise exception 'This request is not open any more' using errcode = '23514';
  end if;
  -- The wait was not the rep's: the step has a new business day from here.
  update public.account_opening_items i
     set due_at = v_due
   where i.id = v_item and i.done_at is null and i.due_at < v_due;
  if found then
    update public.next_actions n
       set due_date = (v_due at time zone 'America/New_York')::date, due_time = null, time_zone = null
     where n.opening_item_id = v_item and n.completed_at is null
       and n.due_date < (v_due at time zone 'America/New_York')::date;
  end if;
end;
$$;

-- Not needed any more: whoever works the card, or an admin, takes it back.
create or replace function public.opening_help_withdraw(p_help_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.opening_help h
     set closed_at = now(), closed_how = 'WITHDRAWN', closed_by = private.active_membership_id()
    from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where h.id = p_help_id and h.org_id = private.jwt_org_id() and h.closed_at is null
     and i.id = h.item_id and private.opening_can_work(o.owner_id);
  if not found then
    raise exception 'This request is not open any more' using errcode = '23514';
  end if;
end;
$$;

-- The step got done: nobody needs an answer.
create or replace function private.opening_help_on_done()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.opening_help h
     set closed_at = now(), closed_how = 'DONE', closed_by = new.done_by
   where h.item_id = new.id and h.closed_at is null;
  return null;
end;
$$;
create trigger opening_help_on_done
  after update of done_at on public.account_opening_items
  for each row when (old.done_at is null and new.done_at is not null)
  execute function private.opening_help_on_done();

-- ── What the e-mail needs ────────────────────────────────────────────────────
-- Read AS THE CALLER by the server route: the words and who is owed. The
-- addresses are read by the server with its own key.
create or replace function public.opening_help_mail(p_help_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'id', h.id, 'account_id', a.id, 'dealer', a.name, 'city', a.city, 'state', a.state,
           'step', coalesce(d.label, i.step_key), 'reason', h.reason, 'note', h.note,
           'asked_by', h.asked_by, 'asked_by_name', ua.full_name, 'rep', o.owner_id,
           'answer', h.answer, 'closed_by', h.closed_by, 'closed_by_name', uc.full_name,
           'closed_how', h.closed_how,
           'asked_mail_at', h.asked_mail_at, 'answer_mail_at', h.answer_mail_at,
           'team', (
             select coalesce(jsonb_agg(m.id), '[]'::jsonb)
               from public.memberships m
              where m.org_id = h.org_id and m.status = 'active'
                and m.role in ('admin', 'manager')
                and (m.gets_help_requests
                     or (m.role = 'admin' and not exists (
                       select 1 from public.memberships x
                        where x.org_id = h.org_id and x.status = 'active' and x.gets_help_requests)))))
    from public.opening_help h
    join public.account_opening_items i on i.id = h.item_id
    join public.account_openings o on o.id = i.opening_id
    join public.accounts a on a.id = o.account_id
    left join public.opening_step_definitions d on d.org_id = i.org_id and d.key = i.step_key
    left join public.memberships ma on ma.id = h.asked_by
    left join public.users ua on ua.id = ma.user_id
    left join public.memberships mc on mc.id = h.closed_by
    left join public.users uc on uc.id = mc.user_id
   where h.id = p_help_id
     and h.org_id = private.jwt_org_id()
     and private.active_membership_id() is not null
     and private.opening_can_read(o.owner_id);
$$;

revoke all on function
  public.opening_help_open(), public.opening_help_ask(uuid, text, text), public.opening_help_take(uuid),
  public.opening_help_answer(uuid, text), public.opening_help_withdraw(uuid), public.opening_help_mail(uuid)
  from public, anon;
grant execute on function
  public.opening_help_open(), public.opening_help_ask(uuid, text, text), public.opening_help_take(uuid),
  public.opening_help_answer(uuid, text), public.opening_help_withdraw(uuid), public.opening_help_mail(uuid)
  to authenticated;
revoke all on function private.opening_help_on_done() from public;
