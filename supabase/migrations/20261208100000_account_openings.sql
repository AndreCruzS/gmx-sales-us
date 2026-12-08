-- Account opening cards, slice 1: the tables, the checklist and who may read.
--
-- After a product-knowledge session (PK) a dealer is "opened": three cards of
-- items (Dealer, Distributor, Marketing) the rep sees through. One OPENING per
-- dealer account, one ITEM per opening per step of the template, and an EVENT
-- log of every tick and untick (the sample later slices calibrate on).
--
-- The template (opening_step_definitions) is per organisation, so Bianca can
-- change a label without a deploy; keys are stable. Slice 1 seeds the four
-- e-mail items with rule EMAIL, which nothing reads yet: a person ticks them.
--
-- Everything is written by functions (later migrations); clients only READ.
-- No INSERT, UPDATE or DELETE policy exists on any of the four tables.
--
-- Who reads an opening: its owner, and whoever sees the owner through the
-- hierarchy (private.visible_membership_ids: an admin sees everybody). An
-- opening with no owner (no rep yet) is read by admins and managers only.

-- ── Tables ───────────────────────────────────────────────────────────────────

create table public.opening_step_definitions (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations (id),
  key         text not null check (key ~ '^[a-z][a-z0-9_]*$'),
  card        text not null check (card in ('DEALER', 'DISTRIBUTOR', 'MARKETING')),
  position    int  not null,
  label       text not null check (btrim(label) <> ''),
  rule        text not null check (rule in ('CONTACT_DECISION_MAKER', 'CONTACT_LEGEND', 'EMAIL', 'PERSON')),
  due_hours   int  check (due_hours > 0),
  -- What the e-mail reader is told to recognise this step by (slice 2).
  reader_hint text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (org_id, key)
);
create trigger set_updated_at before update on public.opening_step_definitions
  for each row execute function private.set_updated_at();
alter table public.opening_step_definitions enable row level security;

create table public.account_openings (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations (id),
  account_id     uuid not null references public.accounts (id),
  -- The PK that started it; null when started by hand.
  pk_activity_id uuid references public.activities (id),
  started_at     timestamptz not null,
  -- A rep. Null means no rep yet.
  owner_id       uuid references public.memberships (id),
  opened_at      timestamptz,
  created_by     uuid references public.memberships (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (org_id, account_id)
);
create index account_openings_owner_idx on public.account_openings (owner_id);
create trigger set_updated_at before update on public.account_openings
  for each row execute function private.set_updated_at();
alter table public.account_openings enable row level security;

create table public.account_opening_items (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations (id),
  opening_id     uuid not null references public.account_openings (id) on delete cascade,
  step_key       text not null,
  done_at        timestamptz,
  origin         text check (origin in ('AUTO', 'PERSON')),
  done_by        uuid references public.memberships (id),
  evidence_kind  text check (evidence_kind in ('EMAIL', 'CONTACT', 'TASK')),
  evidence_ref   uuid,
  evidence_label text,
  due_at         timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (opening_id, step_key),
  -- Done and "how it got done" go together.
  check ((done_at is null) = (origin is null)),
  -- A tick made by a rule has nobody who did it.
  check (origin is distinct from 'AUTO' or done_by is null)
);
create trigger set_updated_at before update on public.account_opening_items
  for each row execute function private.set_updated_at();
alter table public.account_opening_items enable row level security;

create table public.account_opening_events (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  item_id       uuid not null references public.account_opening_items (id) on delete cascade,
  action        text not null check (action in ('MARK', 'UNMARK', 'SEEN')),
  origin        text,
  by            uuid references public.memberships (id),
  evidence_kind text,
  evidence_ref  uuid,
  -- The e-mail reader's own confidence, 0 to 1; null for everybody else.
  confidence    numeric(3, 2),
  -- The reader's one line of why; never the text of an e-mail.
  reason        text,
  at            timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index account_opening_events_item_idx on public.account_opening_events (item_id, at);
create trigger set_updated_at before update on public.account_opening_events
  for each row execute function private.set_updated_at();
alter table public.account_opening_events enable row level security;

-- A task can belong to an item (the opening's own tasks).
alter table public.next_actions
  add column opening_item_id uuid references public.account_opening_items (id) on delete set null;
create unique index next_actions_opening_item_idx
  on public.next_actions (opening_item_id) where opening_item_id is not null;

-- ── Helpers ──────────────────────────────────────────────────────────────────

-- The caller may manage openings: an admin or a manager of the active org.
create or replace function private.opening_can_manage()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.id = private.active_membership_id()
      and m.role in ('admin', 'manager')
  );
$$;

-- Only reps own openings: the membership has the role rep and is active.
create or replace function private.opening_is_rep(p_membership uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.id = p_membership
      and m.role = 'rep'
      and m.status = 'active'
  );
$$;

revoke all on function private.opening_can_manage(), private.opening_is_rep(uuid) from public;
grant execute on function private.opening_can_manage(), private.opening_is_rep(uuid)
  to authenticated, service_role;

-- ── The checklist, version 1 (every organisation that exists) ────────────────

insert into public.opening_step_definitions (org_id, key, card, position, label, rule, due_hours)
select o.id, d.key, d.card, d.position, d.label, d.rule, d.due_hours
from public.organizations o
cross join (values
  ('decision_maker',        'DEALER',      1, 'Decision maker identified',                                       'CONTACT_DECISION_MAKER', null::int),
  ('legend',                'DEALER',      2, 'Legend identified',                                               'CONTACT_LEGEND',         null),
  ('mail_decision_maker',   'DEALER',      3, 'Email the decision maker: the 4 steps of the program',            'EMAIL',                  24),
  ('mail_legend',           'DEALER',      4, 'Email the legend: visit, PK with builders, projects',             'EMAIL',                  24),
  ('mail_distributor',      'DISTRIBUTOR', 5, 'Email the distributor''s rep and manager: where the account stands', 'EMAIL',                null),
  ('mail_distributor_next', 'DISTRIBUTOR', 6, 'Next steps written in that email',                                'EMAIL',                  null),
  ('portal_registered',     'MARKETING',   7, 'Registered in the dealer portal',                                 'PERSON',                 null),
  ('marketing_presented',   'MARKETING',   8, 'Marketing tools presented, or support turned on',                 'PERSON',                 null)
) as d(key, card, position, label, rule, due_hours)
on conflict (org_id, key) do nothing;

-- ── Read policies ────────────────────────────────────────────────────────────

create policy opening_step_definitions_select on public.opening_step_definitions
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_active_member()));

create policy account_openings_select on public.account_openings
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (
      owner_id in (select private.visible_membership_ids())
      or (owner_id is null and (select private.opening_can_manage()))
    )
  );

-- Items and events are read through their opening (which applies its own rule).
-- Every policy also asks for an active member: a wall-only person (Display
-- Walls) reads none of this (tests 38).
create policy account_opening_items_select on public.account_opening_items
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
    and exists (select 1 from public.account_openings o where o.id = opening_id)
  );

create policy account_opening_events_select on public.account_opening_events
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
    and exists (select 1 from public.account_opening_items i where i.id = item_id)
  );
