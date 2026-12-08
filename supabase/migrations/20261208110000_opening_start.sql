-- Account opening cards, slice 1: a PK at a dealer starts its cards, and only
-- reps own them.
--
-- A PRODUCT-KNOWLEDGE session (activity PK_TRAINING) whose primary account is a
-- DEALER starts that dealer's opening: one row in account_openings, one item per
-- active step of the organisation's checklist. A dealer is opened once; a second
-- PK there changes nothing.
--
-- Who owns it: the dealer's owner if that is a rep; else the rep who logged the
-- PK; else nobody (an admin or manager gives it to a rep later).
--
-- An admin, a manager or a rep can also start the cards by hand
-- (opening_start), and an admin or manager can hand them to another rep
-- (opening_assign).
--
-- Later migrations REPLACE private.opening_create (rules, then tasks are added
-- at its end) and public.opening_assign (tasks move with the owner). Keep the
-- signatures.

-- ── Who owns an opening ──────────────────────────────────────────────────────

create or replace function private.opening_owner_for(p_account_id uuid, p_activity_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select a.owner_id from public.accounts a
      where a.id = p_account_id and private.opening_is_rep(a.owner_id)),
    (select v.owner_id from public.activities v
      where v.id = p_activity_id and private.opening_is_rep(v.owner_id))
  );
$$;

-- ── Making one ───────────────────────────────────────────────────────────────

-- Inserts the opening and its items. On a dealer that already has one, does
-- nothing and returns the existing id (two PKs at once both land here: the
-- unique key decides, nobody raises). Returns null, doing nothing, when the
-- organisation has no active step.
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

  return v_id;
end;
$$;

-- ── A PK starts it ───────────────────────────────────────────────────────────

-- Never makes the PK fail: the PK is the record that matters, the cards can be
-- started by hand. Anything unexpected is logged as a warning and swallowed.
create or replace function private.opening_on_pk()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.activity_type = 'PK_TRAINING' and exists (
    select 1 from public.accounts a
    where a.id = new.primary_account_id
      and a.org_id = new.org_id
      and a.account_type = 'DEALER'
  ) then
    begin
      perform private.opening_create(
        new.org_id,
        new.primary_account_id,
        new.id,
        new.occurred_at,
        private.opening_owner_for(new.primary_account_id, new.id),
        null
      );
    exception when others then
      raise warning 'opening_on_pk: no cards opened for activity % (%: %)',
        new.id, sqlstate, sqlerrm;
    end;
  end if;
  return null;
end;
$$;

create trigger opening_on_pk
  after insert or update of activity_type, primary_account_id on public.activities
  for each row execute function private.opening_on_pk();

-- ── By hand ──────────────────────────────────────────────────────────────────

-- A rep starts the cards of a dealer he can see, and owns them. An admin or a
-- manager starts them for a rep of the organisation, or for nobody yet.
create or replace function public.opening_start(p_account_id uuid, p_owner_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me    uuid := private.active_membership_id();
  v_org   uuid := private.jwt_org_id();
  v_role  text;
  v_type  public.account_type;
  v_owner uuid;
  v_id    uuid;
begin
  if v_me is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select m.role::text into v_role from public.memberships m where m.id = v_me;

  select a.account_type into v_type
  from public.accounts a
  where a.id = p_account_id and a.org_id = v_org;
  if not found then
    raise exception 'Account not found' using errcode = '42501';
  end if;

  if v_role = 'rep' then
    if not private.can_see_account(p_account_id) then
      raise exception 'Not allowed' using errcode = '42501';
    end if;
    if p_owner_id is not null and p_owner_id <> v_me then
      raise exception 'A rep starts the cards for himself' using errcode = '42501';
    end if;
    v_owner := v_me;
  elsif private.opening_can_manage() then
    if p_owner_id is not null and not (
      private.opening_is_rep(p_owner_id)
      and exists (select 1 from public.memberships m where m.id = p_owner_id and m.org_id = v_org)
    ) then
      raise exception 'Only a rep of the organisation owns an opening' using errcode = '23514';
    end if;
    v_owner := p_owner_id;
  else
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if v_type <> 'DEALER' then
    raise exception 'Only a dealer has these cards' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.account_openings o
    where o.org_id = v_org and o.account_id = p_account_id
  ) then
    raise exception 'This dealer already has its cards' using errcode = '23514';
  end if;

  v_id := private.opening_create(v_org, p_account_id, null, now(), v_owner, v_me);
  if v_id is null then
    raise exception 'This organisation has no checklist' using errcode = '23514';
  end if;
  return v_id;
end;
$$;

-- An admin or a manager hands an opening to a rep of the organisation.
create or replace function public.opening_assign(p_opening_id uuid, p_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.jwt_org_id();
begin
  if not private.opening_can_manage() then
    raise exception 'Only an admin or a manager assigns an opening' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.account_openings o where o.id = p_opening_id and o.org_id = v_org
  ) then
    raise exception 'Opening not found' using errcode = '42501';
  end if;
  if p_owner_id is null or not (
    private.opening_is_rep(p_owner_id)
    and exists (select 1 from public.memberships m where m.id = p_owner_id and m.org_id = v_org)
  ) then
    raise exception 'Only a rep of the organisation owns an opening' using errcode = '23514';
  end if;

  update public.account_openings
     set owner_id = p_owner_id
   where id = p_opening_id;
end;
$$;

-- ── The backfill ─────────────────────────────────────────────────────────────

-- Every dealer with a PK in the last p_days days and no opening is opened from
-- its EARLIEST such PK. Returns how many openings it made. Safe to re-run.
create or replace function private.opening_backfill(p_days int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r     record;
  v_n   int := 0;
begin
  for r in
    select distinct on (v.org_id, v.primary_account_id)
           v.id, v.org_id, v.primary_account_id, v.occurred_at
    from public.activities v
    join public.accounts a
      on a.id = v.primary_account_id and a.org_id = v.org_id and a.account_type = 'DEALER'
    where v.activity_type = 'PK_TRAINING'
      and v.occurred_at >= now() - make_interval(days => p_days)
      and not exists (
        select 1 from public.account_openings o
        where o.org_id = v.org_id and o.account_id = v.primary_account_id
      )
    order by v.org_id, v.primary_account_id, v.occurred_at, v.id
  loop
    if private.opening_create(
         r.org_id, r.primary_account_id, r.id, r.occurred_at,
         private.opening_owner_for(r.primary_account_id, r.id), null
       ) is not null then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end;
$$;

-- ── Grants ───────────────────────────────────────────────────────────────────

revoke all on function
  private.opening_owner_for(uuid, uuid),
  private.opening_create(uuid, uuid, uuid, timestamptz, uuid, uuid),
  private.opening_on_pk(),
  private.opening_backfill(int),
  public.opening_start(uuid, uuid),
  public.opening_assign(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  public.opening_start(uuid, uuid),
  public.opening_assign(uuid, uuid)
to authenticated;

-- ── Dealers trained in the last 90 days ──────────────────────────────────────

select private.opening_backfill(90);
