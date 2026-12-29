-- THE CARDS ASK WHO, AND THE DEADLINE IS THE APP'S (Andre with Bianca's asks of
-- the 2026-12-29 meeting):
--
-- 1. "Decision maker identified" and "Legend identified" were boxes: a rep could
--    tick them and name nobody. They are now done by NAMING the person on the
--    card (opening_name_contact): the contact is made or marked, and the step is
--    ticked with that person as its evidence. No tick without somebody.
-- 2. The first step is due at the end of the next BUSINESS day ("D+1"), all four
--    of its checks. It was 24 hours, and only for the two e-mails.
-- 3. A rep no longer sets or moves a deadline. Admins, managers and support do.
--
-- Bodies restated from the live functions; only what is said above changed.

-- ── The deadline ─────────────────────────────────────────────────────────────

alter table public.opening_step_definitions
  add column due_business_days int check (due_business_days > 0);
comment on column public.opening_step_definitions.due_business_days is
  'Due at the end of that many business days after the start (office time). Wins over due_hours.';

update public.opening_step_definitions
   set due_business_days = 1, due_hours = null
 where card = 'DEALER';

-- The end (23:59, office time) of the p_days-th weekday after p_at. Holidays are
-- not known here.
create or replace function private.business_day_after(p_at timestamptz, p_days int)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (d.day + time '23:59') at time zone 'America/New_York'
    from (
      select g::date as day
        from generate_series(
               (p_at at time zone 'America/New_York')::date + 1,
               (p_at at time zone 'America/New_York')::date + p_days * 2 + 5,
               interval '1 day') as g
       where extract(isodow from g) < 6
       order by g
      offset p_days - 1
       limit 1
    ) d;
$$;

revoke all on function private.business_day_after(timestamptz, int) from public;

/* What a contact is called beside the step it ticked. */
create or replace function private.contact_evidence(p_name text, p_title text)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'contact ' || p_name || coalesce(', ' || nullif(btrim(p_title), ''), '');
$$;

revoke all on function private.contact_evidence(text, text) from public;

/* The rule of a step that names a person; null for every other step. */
create or replace function private.opening_contact_rule(p_item_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select d.rule
    from public.account_opening_items i
    join public.opening_step_definitions d on d.org_id = i.org_id and d.key = i.step_key
   where i.id = p_item_id
     and d.rule in ('CONTACT_DECISION_MAKER', 'CONTACT_LEGEND');
$$;

revoke all on function private.opening_contact_rule(uuid) from public;

create or replace function private.opening_seed_definitions(p_org uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
as $function$
  insert into public.opening_step_definitions (org_id, key, card, position, label, rule, due_hours, due_business_days)
  select p_org, d.key, d.card, d.position, d.label, d.rule, null, d.due_business_days
  from (values
    ('decision_maker',        'DEALER',      1, 'Decision maker identified',                                       'CONTACT_DECISION_MAKER', 1),
    ('legend',                'DEALER',      2, 'Legend identified',                                               'CONTACT_LEGEND',         1),
    ('mail_decision_maker',   'DEALER',      3, 'Email the decision maker: the 4 steps of the program',            'EMAIL',                  1),
    ('mail_legend',           'DEALER',      4, 'Email the legend: visit, PK with builders, projects',             'EMAIL',                  1),
    ('mail_distributor',      'DISTRIBUTOR', 5, 'Email the distributor''s rep and manager: where the account stands', 'EMAIL',                null),
    ('mail_distributor_next', 'DISTRIBUTOR', 6, 'Next steps written in that email',                                'EMAIL',                  null),
    ('portal_registered',     'MARKETING',   7, 'Registered in the dealer portal',                                 'PERSON',                 null),
    ('marketing_presented',   'MARKETING',   8, 'Marketing tools presented, or support turned on',                 'PERSON',                 null)
  ) as d(key, card, position, label, rule, due_business_days)
  on conflict (org_id, key) do nothing;
$function$
;

create or replace function private.opening_create(p_org uuid, p_account_id uuid, p_activity_id uuid, p_started_at timestamp with time zone, p_owner_id uuid, p_created_by uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $function$
declare
  v_id uuid;
begin
  if not exists (
    select 1 from public.opening_step_definitions d
    where d.org_id = p_org and d.active
  ) then
    return null;
  end if;

  if p_owner_id is not null and not private.opening_is_rep(p_owner_id) then
    raise exception 'Only a rep owns an opening' using errcode = '23514';
  end if;

  insert into public.account_openings
    (org_id, account_id, pk_activity_id, started_at, owner_id, created_by)
  values
    (p_org, p_account_id, p_activity_id, p_started_at, p_owner_id, p_created_by)
  on conflict (org_id, account_id) do nothing
  returning id into v_id;

  if v_id is null then
    select o.id into v_id
    from public.account_openings o
    where o.org_id = p_org and o.account_id = p_account_id;
    return v_id;
  end if;

  insert into public.account_opening_items (org_id, opening_id, step_key, due_at)
  select p_org, v_id, d.key, case
           when d.due_business_days is not null then private.business_day_after(p_started_at, d.due_business_days)
           else p_started_at + make_interval(hours => d.due_hours)
         end
  from public.opening_step_definitions d
  where d.org_id = p_org and d.active;

  perform private.opening_apply_rules(p_account_id);
  perform private.opening_tasks_ensure(v_id);

  return v_id;
end;
$function$
;

create or replace function private.opening_tasks_ensure(p_opening_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $function$
declare
  v_zone  constant text := 'America/New_York';
  v_today constant date := (now() at time zone 'America/Los_Angeles')::date;
  v_o     record;
  v_gives boolean;
begin
  select o.org_id, o.account_id, o.pk_activity_id, o.owner_id into v_o
    from public.account_openings o
   where o.id = p_opening_id;
  if not found or v_o.owner_id is null then
    return;
  end if;

  v_gives := coalesce((select m.role in ('admin', 'support')
                         from public.memberships m where m.id = v_o.owner_id), false);

  insert into public.next_actions
    (org_id, owner_id, account_id, activity_id, action, due_date, due_time, time_zone,
     opening_item_id, created_via, important, priority, source)
  select v_o.org_id, v_o.owner_id, v_o.account_id, v_o.pk_activity_id,
         coalesce(d.label, i.step_key),
         (i.due_at at time zone v_zone)::date,
         -- The end of the day is "that day", not a meeting at 23:59.
         nullif(date_trunc('minute', i.due_at at time zone v_zone)::time, time '23:59'),
         case when date_trunc('minute', i.due_at at time zone v_zone)::time <> time '23:59' then v_zone end,
         i.id, 'opening', true,
         private.stored_priority(true, (i.due_at at time zone v_zone)::date, v_today, v_gives),
         'MANUAL'
    from public.account_opening_items i
    left join public.opening_step_definitions d
      on d.org_id = i.org_id and d.key = i.step_key
   where i.opening_id = p_opening_id
     and i.done_at is null
     and i.due_at is not null
     -- A person is named on the card, not ticked off a to-do list.
     and coalesce(d.rule, '') not like 'CONTACT\_%'
     and not exists (select 1 from public.next_actions n where n.opening_item_id = i.id)
   order by d.position, i.step_key
  on conflict (opening_item_id) where opening_item_id is not null do nothing;
end;
$function$
;

-- ── No tick without a name ───────────────────────────────────────────────────

create or replace function private.opening_item_mark(p_item_id uuid, p_origin text, p_by uuid, p_kind text, p_ref uuid, p_label text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $function$
declare
  v_org     uuid;
  v_opening uuid;
begin
  select i.opening_id into v_opening
    from public.account_opening_items i
   where i.id = p_item_id;
  if v_opening is null then
    return false;
  end if;
  -- "Identified" needs somebody: no tick without the contact it names.
  if p_kind is distinct from 'CONTACT' and private.opening_contact_rule(p_item_id) is not null then
    return false;
  end if;
  -- The opening first, then the item: the opened_at stamp below sees every
  -- concurrent tick.
  perform 1 from public.account_openings o where o.id = v_opening for update;

  update public.account_opening_items i
     set done_at        = now(),
         origin         = p_origin,
         done_by        = p_by,
         evidence_kind  = p_kind,
         evidence_ref   = p_ref,
         evidence_label = p_label
   where i.id = p_item_id
     and i.done_at is null
  returning i.org_id into v_org;

  if v_org is null then
    return false;
  end if;

  insert into public.account_opening_events
    (org_id, item_id, action, origin, by, evidence_kind, evidence_ref)
  values
    (v_org, p_item_id, 'MARK', p_origin, p_by, p_kind, p_ref);

  update public.account_openings o
     set opened_at = now()
   where o.id = v_opening
     and o.opened_at is null
     and not exists (
       select 1 from public.account_opening_items i
        where i.opening_id = v_opening and i.done_at is null
     );

  update public.next_actions n
     set progress = 'DONE'
   where n.opening_item_id = p_item_id
     and n.progress <> 'DONE';

  return true;
end;
$function$
;

create or replace function public.opening_item_set(p_item_id uuid, p_done boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $function$
declare
  v_me      uuid := private.active_membership_id();
  v_org     uuid := private.jwt_org_id();
  v_owner   uuid;
  v_account uuid;
  v_item    public.account_opening_items;
  v_rule    text;
  v_c       record;
begin
  if v_me is null or p_done is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select o.owner_id, o.account_id into v_owner, v_account
    from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where i.id = p_item_id and i.org_id = v_org;
  if not found then
    raise exception 'Item not found' using errcode = '42501';
  end if;

  if not private.opening_can_work(v_owner) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  v_rule := private.opening_contact_rule(p_item_id);
  if p_done and v_rule is not null then
    select c.id, private.contact_evidence(c.name, c.job_title) as label into v_c
      from public.contacts c
     where c.org_id = v_org
       and c.account_id = v_account
       and case v_rule
             when 'CONTACT_DECISION_MAKER' then c.influence_level = 'DECISION_MAKER'
             else c.is_champion
           end
     order by c.created_at, c.id
     limit 1;
    if not found then
      raise exception '%', case v_rule
        when 'CONTACT_DECISION_MAKER' then 'Add who the decision maker is first'
        else 'Add who the legend is first' end using errcode = '23514';
    end if;
    perform private.opening_item_mark(p_item_id, 'PERSON', v_me, 'CONTACT', v_c.id, v_c.label);
  elsif p_done then
    perform private.opening_item_mark(p_item_id, 'PERSON', v_me, null, null, null);
  elsif private.opening_item_unmark(p_item_id, v_me) then
    perform private.opening_apply_rules(v_account);
  end if;

  select * into v_item from public.account_opening_items i where i.id = p_item_id;
  return jsonb_build_object(
    'id',             v_item.id,
    'step_key',       v_item.step_key,
    'done_at',        v_item.done_at,
    'origin',         v_item.origin,
    'done_by',        v_item.done_by,
    'evidence_kind',  v_item.evidence_kind,
    'evidence_label', v_item.evidence_label
  );
end;
$function$
;

-- ── Naming the person ────────────────────────────────────────────────────────
-- p_contact_id: somebody already on the dealer. Otherwise p_name: a person of
-- that name on the dealer is used, or a new contact is made.

create or replace function public.opening_name_contact(
  p_item_id    uuid,
  p_contact_id uuid default null,
  p_name       text default null,
  p_job_title  text default null,
  p_email      text default null,
  p_phone      text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me      uuid := private.active_membership_id();
  v_org     uuid := private.jwt_org_id();
  v_rule    text;
  v_owner   uuid;
  v_account uuid;
  v_done    timestamptz;
  v_name    text := nullif(btrim(p_name), '');
  v_title   text := nullif(btrim(p_job_title), '');
  v_c       public.contacts;
begin
  if v_me is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select o.owner_id, o.account_id, i.done_at into v_owner, v_account, v_done
    from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where i.id = p_item_id and i.org_id = v_org
     for update of o;
  if not found then
    raise exception 'Item not found' using errcode = '42501';
  end if;
  if not private.opening_can_work(v_owner) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  v_rule := private.opening_contact_rule(p_item_id);
  if v_rule is null then
    raise exception 'This step does not name a person' using errcode = '23514';
  end if;
  if v_done is not null then
    raise exception 'This step is done' using errcode = '23514';
  end if;

  if p_contact_id is not null then
    select * into v_c from public.contacts c
     where c.id = p_contact_id and c.org_id = v_org and c.account_id = v_account
       for update;
    if not found then
      raise exception 'That person is not at this dealer' using errcode = '23514';
    end if;
  elsif v_name is null then
    raise exception 'A name is needed' using errcode = '23514';
  else
    select * into v_c from public.contacts c
     where c.org_id = v_org and c.account_id = v_account
       and lower(btrim(c.name)) = lower(v_name)
     order by c.created_at, c.id
     limit 1
       for update;
  end if;

  -- The tick first: the contact's own trigger then finds the step done and
  -- leaves it as this person's, not as an automatic one.
  if v_c.id is null then
    v_c.id := gen_random_uuid();
    v_c.name := v_name;
  end if;
  perform private.opening_item_mark(
    p_item_id, 'PERSON', v_me, 'CONTACT', v_c.id,
    private.contact_evidence(v_c.name, coalesce(v_title, v_c.job_title)));

  -- A dealer has one legend (contacts_one_champion_per_account).
  if v_rule = 'CONTACT_LEGEND' then
    update public.contacts c
       set is_champion = false
     where c.org_id = v_org and c.account_id = v_account and c.is_champion and c.id <> v_c.id;
  end if;

  insert into public.contacts (id, org_id, account_id, name, job_title, email, phone, is_champion, influence_level)
  values (v_c.id, v_org, v_account, v_c.name, v_title,
          nullif(btrim(p_email), ''), nullif(btrim(p_phone), ''),
          v_rule = 'CONTACT_LEGEND',
          case when v_rule = 'CONTACT_DECISION_MAKER' then 'DECISION_MAKER'::public.influence_level end)
  on conflict (id) do update
     set job_title       = coalesce(excluded.job_title, contacts.job_title),
         email           = coalesce(excluded.email, contacts.email),
         phone           = coalesce(excluded.phone, contacts.phone),
         is_champion     = contacts.is_champion or excluded.is_champion,
         influence_level = coalesce(excluded.influence_level, contacts.influence_level);

  return v_c.id;
end;
$$;

revoke all on function public.opening_name_contact(uuid, uuid, text, text, text, text) from public, anon;
grant execute on function public.opening_name_contact(uuid, uuid, text, text, text, text) to authenticated;

-- ── A deadline is not the rep's to move ──────────────────────────────────────

create or replace function public.opening_item_due(p_item_id uuid, p_due_date date, p_due_time time without time zone DEFAULT NULL::time without time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $function$
declare
  v_zone    constant text := 'America/New_York';
  v_today   constant date := (now() at time zone 'America/Los_Angeles')::date;
  v_me      uuid := private.active_membership_id();
  v_org     uuid := private.jwt_org_id();
  v_opening uuid;
  v_o       record;
  v_item    public.account_opening_items;
  v_task    uuid;
  v_gives   boolean;
begin
  if v_me is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select i.opening_id into v_opening
    from public.account_opening_items i
   where i.id = p_item_id and i.org_id = v_org;
  if not found then
    raise exception 'Item not found' using errcode = '42501';
  end if;

  select o.org_id, o.account_id, o.pk_activity_id, o.owner_id into v_o
    from public.account_openings o
   where o.id = v_opening
     for update;

  if not private.opening_can_work(v_o.owner_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if exists (select 1 from public.memberships m where m.id = v_me and m.role = 'rep') then
    raise exception 'Only an admin moves a deadline' using errcode = '42501';
  end if;

  if p_due_date is null then
    raise exception 'A date is needed' using errcode = '23514';
  end if;
  if v_o.owner_id is null then
    raise exception 'Give the opening to a rep first' using errcode = '23514';
  end if;

  select * into v_item from public.account_opening_items i where i.id = p_item_id for update;
  if v_item.done_at is not null then
    raise exception 'This item is done' using errcode = '23514';
  end if;

  update public.account_opening_items i
     set due_at = (p_due_date + coalesce(p_due_time, time '23:59')) at time zone v_zone
   where i.id = p_item_id;

  -- The owner test the nightly recompute uses, on the task's own owner.
  update public.next_actions n
     set due_date  = p_due_date,
         due_time  = p_due_time,
         time_zone = case when p_due_time is null then null else v_zone end,
         priority  = case
                       when n.priority = 'ELIMINATE' then n.priority
                       else private.stored_priority(
                              n.important, p_due_date, v_today,
                              coalesce((select m.role in ('admin', 'support')
                                          from public.memberships m where m.id = n.owner_id), false))
                     end
   where n.opening_item_id = p_item_id
  returning n.id into v_task;

  if v_task is null and private.opening_contact_rule(p_item_id) is null then
    v_gives := coalesce((select m.role in ('admin', 'support')
                           from public.memberships m where m.id = v_o.owner_id), false);
    insert into public.next_actions
      (org_id, owner_id, account_id, activity_id, action, due_date, due_time, time_zone,
       opening_item_id, created_via, important, priority, source)
    select v_o.org_id, v_o.owner_id, v_o.account_id, v_o.pk_activity_id,
           coalesce(d.label, v_item.step_key),
           p_due_date, p_due_time,
           case when p_due_time is null then null else v_zone end,
           p_item_id, 'opening', true,
           private.stored_priority(true, p_due_date, v_today, v_gives),
           'MANUAL'
      from (select 1) one
      left join public.opening_step_definitions d
        on d.org_id = v_item.org_id and d.key = v_item.step_key
    returning id into v_task;
  end if;

  return v_task;
end;
$function$
;

-- ── The openings already running ─────────────────────────────────────────────
-- Their first step gets the same rule: what still stood at "24 hours after the
-- start", or had no date. A date somebody chose is kept, and so is a task moved
-- by hand. The nightly recompute reads the priorities again.

with moved as (
  update public.account_opening_items i
     set due_at = private.business_day_after(o.started_at, d.due_business_days)
    from public.account_openings o, public.opening_step_definitions d
   where o.id = i.opening_id
     and d.org_id = i.org_id and d.key = i.step_key
     and d.due_business_days is not null
     and i.done_at is null
     and (i.due_at is null or i.due_at = o.started_at + interval '24 hours')
  returning i.id, i.due_at, o.started_at
)
update public.next_actions n
   set due_date  = (m.due_at at time zone 'America/New_York')::date,
       due_time  = null,
       time_zone = null
  from moved m
 where n.opening_item_id = m.id
   and n.completed_at is null
   and n.due_date = ((m.started_at + interval '24 hours') at time zone 'America/New_York')::date;

-- A to-do once made for "decision maker" or "legend" by giving it a date cannot
-- tick that step any more. It stays the rep's to-do, on its own.
update public.next_actions n
   set opening_item_id = null
  from public.account_opening_items i
  join public.opening_step_definitions d on d.org_id = i.org_id and d.key = i.step_key
 where n.opening_item_id = i.id
   and n.completed_at is null
   and d.rule in ('CONTACT_DECISION_MAKER', 'CONTACT_LEGEND');
