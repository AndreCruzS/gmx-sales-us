-- Account opening cards, slice 1: a person ticks, the contacts tick, an untick
-- is kept.
--
-- An item is open or done. It is ticked by a PERSON (opening_item_set) or by a
-- RULE over the dealer's contacts:
--   CONTACT_DECISION_MAKER  a contact with influence_level DECISION_MAKER
--   CONTACT_LEGEND          the contact flagged is_champion
-- The first matching contact (oldest created_at) becomes the evidence.
--
-- Unticking keeps a record: an UNMARK event carrying the evidence that was
-- rejected, and a rule never uses that (item, evidence) pair again. When a
-- RULE takes its own tick back (the contact stopped matching) the UNMARK has
-- nobody (by null) and reason 'rule': that is not a rejection.
--
-- A PERSON tick is never touched by a rule.
--
-- Later migrations REPLACE private.opening_item_mark and
-- private.opening_item_unmark (a linked task moves with the item). Keep the
-- signatures; every tick and untick goes through those two.

-- ── Mark and unmark ──────────────────────────────────────────────────────────

-- Ticks an open item. Returns false, doing nothing, when it is already done.
-- When the last open item of the opening is ticked, the dealer is opened.
create or replace function private.opening_item_mark(
  p_item_id uuid,
  p_origin  text,
  p_by      uuid,
  p_kind    text,
  p_ref     uuid,
  p_label   text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org     uuid;
  v_opening uuid;
begin
  update public.account_opening_items i
     set done_at        = now(),
         origin         = p_origin,
         done_by        = p_by,
         evidence_kind  = p_kind,
         evidence_ref   = p_ref,
         evidence_label = p_label
   where i.id = p_item_id
     and i.done_at is null
  returning i.org_id, i.opening_id into v_org, v_opening;

  if v_opening is null then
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

  return true;
end;
$$;

-- Unticks a done item. Returns false, doing nothing, when it is already open.
-- p_by is who rejected the evidence; null means the rule took its own tick
-- back (reason 'rule'), which is not a rejection.
create or replace function private.opening_item_unmark(p_item_id uuid, p_by uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.account_opening_items;
begin
  select * into v_item
    from public.account_opening_items i
   where i.id = p_item_id and i.done_at is not null
   for update;

  if not found then
    return false;
  end if;

  insert into public.account_opening_events
    (org_id, item_id, action, origin, by, evidence_kind, evidence_ref, reason)
  values
    (v_item.org_id, p_item_id, 'UNMARK',
     case when p_by is null then 'AUTO' else 'PERSON' end,
     p_by, v_item.evidence_kind, v_item.evidence_ref,
     case when p_by is null then 'rule' end);

  update public.account_opening_items i
     set done_at        = null,
         origin         = null,
         done_by        = null,
         evidence_kind  = null,
         evidence_ref   = null,
         evidence_label = null
   where i.id = p_item_id;

  update public.account_openings o
     set opened_at = null
   where o.id = v_item.opening_id
     and o.opened_at is not null;

  return true;
end;
$$;

-- Somebody unticked this item while it carried this evidence. A rule's own
-- untick (reason 'rule') does not count.
create or replace function private.opening_evidence_rejected(p_item_id uuid, p_ref uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.account_opening_events e
     where e.item_id = p_item_id
       and e.action = 'UNMARK'
       and e.evidence_ref = p_ref
       and e.reason is distinct from 'rule'
  );
$$;

-- ── The two contact rules ────────────────────────────────────────────────────

-- Brings the dealer's two contact items in line with its contacts. Does
-- nothing when the account has no opening.
create or replace function private.opening_apply_rules(p_account_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_opening uuid;
  v_org     uuid;
  r         record;
  v_c       record;
begin
  select o.id, o.org_id into v_opening, v_org
    from public.accounts a
    join public.account_openings o on o.org_id = a.org_id and o.account_id = a.id
   where a.id = p_account_id;
  if v_opening is null then
    return;
  end if;

  for r in
    select i.id, i.done_at, i.origin, i.evidence_kind, i.evidence_ref, i.evidence_label, d.rule
      from public.account_opening_items i
      join public.opening_step_definitions d
        on d.org_id = i.org_id and d.key = i.step_key
     where i.opening_id = v_opening
       and d.rule in ('CONTACT_DECISION_MAKER', 'CONTACT_LEGEND')
     order by i.step_key
       for update of i
  loop
    -- A tick this rule made: keep it while its contact still matches (the
    -- label follows a name or title change); else take it back.
    if r.done_at is not null and r.origin = 'AUTO' and r.evidence_kind = 'CONTACT' then
      select c.name, c.job_title into v_c
        from public.contacts c
       where c.id = r.evidence_ref
         and c.org_id = v_org
         and c.account_id = p_account_id
         and case r.rule
               when 'CONTACT_DECISION_MAKER' then c.influence_level = 'DECISION_MAKER'
               else c.is_champion
             end;
      if found then
        update public.account_opening_items i
           set evidence_label = 'contact ' || v_c.name || coalesce(', ' || nullif(btrim(v_c.job_title), ''), '')
         where i.id = r.id
           and i.evidence_label is distinct from
               'contact ' || v_c.name || coalesce(', ' || nullif(btrim(v_c.job_title), ''), '');
        continue;
      end if;
      perform private.opening_item_unmark(r.id, null);
    elsif r.done_at is not null then
      -- A person's tick (or any other evidence): never the rule's to touch.
      continue;
    end if;

    -- The item is open: the first matching contact not rejected for it.
    select c.id, c.name, c.job_title into v_c
      from public.contacts c
     where c.org_id = v_org
       and c.account_id = p_account_id
       and case r.rule
             when 'CONTACT_DECISION_MAKER' then c.influence_level = 'DECISION_MAKER'
             else c.is_champion
           end
       and not private.opening_evidence_rejected(r.id, c.id)
     order by c.created_at, c.id
     limit 1;
    if found then
      perform private.opening_item_mark(
        r.id, 'AUTO', null, 'CONTACT', v_c.id,
        'contact ' || v_c.name || coalesce(', ' || nullif(btrim(v_c.job_title), ''), '')
      );
    end if;
  end loop;
end;
$$;

-- Every write to contacts passes here, from every path (forms, HubSpot sync,
-- the agent connector, offline sync). It costs one index lookup when the
-- account has no opening, and it never makes a contact write fail: anything
-- unexpected is logged as a warning and swallowed.
create or replace function private.opening_on_contact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_acc uuid;
begin
  if tg_op = 'UPDATE'
     and new.account_id is not distinct from old.account_id
     and new.influence_level is not distinct from old.influence_level
     and new.is_champion is not distinct from old.is_champion
     and new.name is not distinct from old.name
     and new.job_title is not distinct from old.job_title then
    return null;
  end if;

  foreach v_acc in array
    case tg_op
      when 'INSERT' then array[new.account_id]
      when 'DELETE' then array[old.account_id]
      else case when new.account_id is distinct from old.account_id
                then array[old.account_id, new.account_id]
                else array[new.account_id] end
    end
  loop
    if exists (
      select 1 from public.account_openings o
       where o.org_id = case when tg_op = 'DELETE' then old.org_id else new.org_id end
         and o.account_id = v_acc
    ) then
      begin
        perform private.opening_apply_rules(v_acc);
      exception when others then
        raise warning 'opening_on_contact: rules not applied for account % (%: %)',
          v_acc, sqlstate, sqlerrm;
      end;
    end if;
  end loop;
  return null;
end;
$$;

create trigger opening_on_contact
  after insert or delete or update of influence_level, is_champion, account_id, name, job_title
  on public.contacts
  for each row execute function private.opening_on_contact();

-- ── Making an opening applies the rules (replaces Task 2's) ──────────────────

create or replace function private.opening_create(
  p_org        uuid,
  p_account_id uuid,
  p_activity_id uuid,
  p_started_at timestamptz,
  p_owner_id   uuid,
  p_created_by uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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
  select p_org, v_id, d.key, p_started_at + make_interval(hours => d.due_hours)
  from public.opening_step_definitions d
  where d.org_id = p_org and d.active;

  perform private.opening_apply_rules(p_account_id);

  return v_id;
end;
$$;

-- ── A person ticks or unticks ────────────────────────────────────────────────

-- The opening's owner, or an admin or manager who sees it, ticks (p_done) or
-- unticks an item. Idempotent: an item already in that state is returned as is.
create or replace function public.opening_item_set(p_item_id uuid, p_done boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me    uuid := private.active_membership_id();
  v_org   uuid := private.jwt_org_id();
  v_owner uuid;
  v_item  public.account_opening_items;
begin
  if v_me is null or p_done is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select o.owner_id into v_owner
    from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where i.id = p_item_id and i.org_id = v_org;
  if not found then
    raise exception 'Item not found' using errcode = '42501';
  end if;

  if not (
    v_owner = v_me
    or (
      private.opening_can_manage()
      and (v_owner is null or v_owner in (select private.visible_membership_ids()))
    )
  ) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if p_done then
    perform private.opening_item_mark(p_item_id, 'PERSON', v_me, null, null, null);
  else
    perform private.opening_item_unmark(p_item_id, v_me);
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
$$;

-- ── Grants ───────────────────────────────────────────────────────────────────

revoke all on function
  private.opening_item_mark(uuid, text, uuid, text, uuid, text),
  private.opening_item_unmark(uuid, uuid),
  private.opening_evidence_rejected(uuid, uuid),
  private.opening_apply_rules(uuid),
  private.opening_on_contact(),
  private.opening_create(uuid, uuid, uuid, timestamptz, uuid, uuid),
  public.opening_item_set(uuid, boolean)
from public, anon, authenticated;

grant execute on function public.opening_item_set(uuid, boolean) to authenticated;

-- ── The openings that already exist ──────────────────────────────────────────

select private.opening_apply_rules(o.account_id) from public.account_openings o;
