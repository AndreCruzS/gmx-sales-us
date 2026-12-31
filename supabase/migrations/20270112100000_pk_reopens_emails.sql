-- A new PK asks for its e-mails again
--
-- Andre, 2026-12-31: "essas coisas não acontecem apenas uma vez". Bianca's SOP is
-- "after a PK", and a dealer can have several: the second one left the cards as
-- they were, with the e-mails of the first still ticked. A later PK now reopens
-- the e-mail steps, with a new deadline, and nothing else: the decision maker and
-- the legend stay named, and a dealer that was past Connect stays past it.

alter table public.account_openings
  add column reopened_at    timestamptz,
  add column reopened_pk_id uuid references public.activities (id) on delete set null;

create or replace function private.opening_reopen_emails(p_opening_id uuid, p_pk_id uuid, p_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_zone constant text := 'America/New_York';
  v_o    public.account_openings;
  r      record;
begin
  -- The opening first, then its items, as everywhere.
  select * into v_o from public.account_openings o where o.id = p_opening_id for update;
  -- Only one later than what the cards already answer to: an old PK written down
  -- late, or the same one saved again, reopens nothing.
  if not found
     or p_pk_id is not distinct from v_o.pk_activity_id
     or p_pk_id is not distinct from v_o.reopened_pk_id
     or p_at <= greatest(v_o.started_at, coalesce(v_o.reopened_at, v_o.started_at)) then
    return;
  end if;

  for r in
    select i.id, i.org_id, i.done_at, i.evidence_kind, i.evidence_ref,
           case
             when d.due_business_days is not null then private.business_day_after(p_at, d.due_business_days)
             else p_at + make_interval(hours => d.due_hours)
           end as due_at
      from public.account_opening_items i
      join public.opening_step_definitions d on d.org_id = i.org_id and d.key = i.step_key
     where i.opening_id = p_opening_id and d.rule = 'EMAIL' and d.active
     order by i.step_key
       for update of i
  loop
    if r.done_at is not null then
      insert into public.account_opening_events (org_id, item_id, action, origin, evidence_kind, evidence_ref, reason)
      values (r.org_id, r.id, 'UNMARK', 'AUTO', r.evidence_kind, r.evidence_ref, 'new PK');
      -- The e-mail of the last PK stays done, and is no longer this step's task.
      update public.next_actions n
         set opening_item_id = null
       where n.opening_item_id = r.id and n.completed_at is not null;
    end if;
    -- opened_at is left alone: past Connect, the dealer does not go back to it.
    update public.account_opening_items i
       set done_at = null, origin = null, done_by = null,
           evidence_kind = null, evidence_ref = null, evidence_label = null,
           due_at = r.due_at
     where i.id = r.id;
    -- One that was still to be sent is now about this PK.
    if r.due_at is not null then
      update public.next_actions n
         set due_date  = (r.due_at at time zone v_zone)::date,
             due_time  = nullif(date_trunc('minute', r.due_at at time zone v_zone)::time, time '23:59'),
             time_zone = case when date_trunc('minute', r.due_at at time zone v_zone)::time <> time '23:59' then v_zone end
       where n.opening_item_id = r.id and n.completed_at is null;
    end if;
  end loop;

  perform private.opening_tasks_ensure(p_opening_id);

  update public.next_actions n
     set activity_id = p_pk_id
    from public.account_opening_items i
    join public.opening_step_definitions d on d.org_id = i.org_id and d.key = i.step_key
   where i.opening_id = p_opening_id and d.rule = 'EMAIL'
     and n.opening_item_id = i.id and n.completed_at is null;

  update public.account_openings o
     set reopened_at = p_at, reopened_pk_id = p_pk_id
   where o.id = p_opening_id;
end;
$$;
revoke all on function private.opening_reopen_emails(uuid, uuid, timestamptz) from public;

create or replace function private.opening_on_pk()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if new.activity_type = 'PK_TRAINING' and exists (
    select 1 from public.accounts a
    where a.id = new.primary_account_id
      and a.org_id = new.org_id
      and a.account_type = 'DEALER'
  ) then
    begin
      v_id := private.opening_create(
        new.org_id,
        new.primary_account_id,
        new.id,
        new.occurred_at,
        private.opening_owner_for(new.primary_account_id, new.id),
        null
      );
      -- It had its cards already: this is another PK there.
      if v_id is not null then
        perform private.opening_reopen_emails(v_id, new.id, new.occurred_at);
      end if;
    exception when others then
      raise warning 'opening_on_pk: no cards opened for activity % (%: %)',
        new.id, sqlstate, sqlerrm;
    end;
  end if;
  return null;
end;
$$;

-- As in 20270102120000, and when a later PK reopened it.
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
    'reopened_at',    o.reopened_at,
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
