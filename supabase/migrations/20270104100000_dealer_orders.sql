-- The dealer's own orders, and what was found on its floor
--
-- Bianca's rules of 2026-12-29: how often a dealer orders says where the account
-- is, how much says its priority. "Count the dealer's own orders, even when they
-- buy through a distributor. Tag each order as stock or project."
--
-- No source had them: orders_mirror is what distributors buy from GMX, and the
-- distributors' files are a total per month. So an order is written down here by
-- whoever knows of it: the rep, the office, or their agent.
--
-- dealer_stock_checks is the answer to the 45 and 60 day check-in: it is selling
-- through (with the day a reorder is expected), or it is not moving, which is
-- "At risk" and needs a plan. Rows are added, the last one counts.

create table public.dealer_orders (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id),
  account_id     uuid not null references public.accounts(id) on delete cascade,
  ordered_on     date not null,
  kind           text not null check (kind in ('STOCK', 'PROJECT')),
  lf             numeric(12, 2) check (lf > 0),
  distributor_id uuid references public.accounts(id) on delete set null,
  note           text check (length(btrim(note)) > 0),
  created_by     uuid references public.memberships(id) on delete set null default private.active_membership_id(),
  created_via    text check (created_via in ('claude', 'muse')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index dealer_orders_account_idx on public.dealer_orders (account_id, ordered_on desc);
create index dealer_orders_org_idx on public.dealer_orders (org_id, ordered_on desc);

create table public.dealer_stock_checks (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id),
  account_id  uuid not null references public.accounts(id) on delete cascade,
  checked_on  date not null,
  outcome     text not null check (outcome in ('SELLING', 'NOT_MOVING')),
  reorder_on  date,
  note        text check (length(btrim(note)) > 0),
  created_by  uuid references public.memberships(id) on delete set null default private.active_membership_id(),
  created_via text check (created_via in ('claude', 'muse')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Not moving is only useful with the plan to win it back.
  constraint not_moving_has_a_plan check (outcome = 'SELLING' or note is not null),
  constraint only_selling_reorders check (reorder_on is null or outcome = 'SELLING')
);
create index dealer_stock_checks_account_idx on public.dealer_stock_checks (account_id, checked_on desc, created_at desc);
create index dealer_stock_checks_org_idx on public.dealer_stock_checks (org_id);

create trigger set_updated_at before update on public.dealer_orders
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.dealer_stock_checks
  for each row execute function private.set_updated_at();

-- ── What the rows must be about ──────────────────────────────────────────────

create or replace function private.dealer_record_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v    jsonb := to_jsonb(new);
  v_on date := coalesce(v ->> 'ordered_on', v ->> 'checked_on')::date;
begin
  if not exists (select 1 from public.accounts a
                  where a.id = new.account_id and a.org_id = new.org_id and a.account_type = 'DEALER') then
    raise exception 'Only a dealer has orders here' using errcode = '23514';
  end if;
  if v ->> 'distributor_id' is not null and not exists (
       select 1 from public.accounts a
        where a.id = (v ->> 'distributor_id')::uuid and a.org_id = new.org_id and a.account_type = 'DISTRIBUTOR') then
    raise exception 'That is not a distributor' using errcode = '23514';
  end if;
  -- One day of grace: the reader's day can be ahead of the server's.
  if v_on > current_date + 1 then
    raise exception 'That day has not come yet' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.dealer_record_check() from public;

create trigger dealer_record_check before insert or update on public.dealer_orders
  for each row execute function private.dealer_record_check();
create trigger dealer_record_check before insert or update on public.dealer_stock_checks
  for each row execute function private.dealer_record_check();
-- Work goes on accounts one can see (20270102100000).
create trigger only_on_my_accounts before insert or update of account_id on public.dealer_orders
  for each row execute function private.only_on_my_accounts('account_id');
create trigger only_on_my_accounts before insert or update of account_id on public.dealer_stock_checks
  for each row execute function private.only_on_my_accounts('account_id');

-- ── Who reads and writes ─────────────────────────────────────────────────────
-- Read with the dealer's history (account_history): the dealers that are one's
-- own, whoever wrote it, and what one wrote elsewhere. Corrected or removed by
-- whoever wrote it, or an admin.

grant execute on function private.own_account_ids() to authenticated;

alter table public.dealer_orders enable row level security;
alter table public.dealer_stock_checks enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['dealer_orders', 'dealer_stock_checks'] loop
    execute format($p$
      create policy %1$s_select on public.%1$s for select to authenticated using (
        org_id = (select private.jwt_org_id())
        and (select private.is_active_member())
        and (
          (select private.is_admin())
          or created_by in (select private.visible_membership_ids())
          or account_id in (select private.own_account_ids())
        ));
      create policy %1$s_insert on public.%1$s for insert to authenticated with check (
        org_id = (select private.jwt_org_id())
        and (select private.is_active_member())
        and created_by = (select private.active_membership_id()));
      create policy %1$s_update on public.%1$s for update to authenticated using (
        org_id = (select private.jwt_org_id())
        and (select private.is_active_member())
        and (created_by = (select private.active_membership_id()) or (select private.is_admin()))
      ) with check (
        org_id = (select private.jwt_org_id())
        and (select private.is_active_member())
        and (created_by = (select private.active_membership_id()) or (select private.is_admin())));
      create policy %1$s_delete on public.%1$s for delete to authenticated using (
        org_id = (select private.jwt_org_id())
        and (select private.is_active_member())
        and (created_by = (select private.active_membership_id()) or (select private.is_admin())));
    $p$, t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- ── Until when the files speak ───────────────────────────────────────────────
-- A dealer that is not in a month's file did not buy that month; a month whose
-- file is not in says nothing. The last month each house's own file named its
-- dealers. A single branch's sheet says nothing of the other branches.

create or replace function public.dealer_file_coverage()
returns table (distributor_id uuid, last_period date)
language sql
stable
security definer
set search_path = ''
as $$
  select u.distributor_id, max(u.period)
    from public.sell_through_uploads u
   where u.org_id = private.jwt_org_id()
     and (select private.is_active_member())
     and u.period_kind = 'MONTH' and u.detail = 'dealer' and u.branch_id is null
   group by u.distributor_id;
$$;
revoke all on function public.dealer_file_coverage() from public, anon;
grant execute on function public.dealer_file_coverage() to authenticated;
