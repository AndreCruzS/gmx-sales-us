-- What a rep checks off in Develop and Retain that nothing else records
--
-- Bianca's checklists of 2026-12-30: five columns each, every step a card. Most
-- steps are read from what is already written down: a visit booked or reported,
-- a quote and its result, an order, a call. This table holds the others, one row
-- per tick: samples delivered, the display agreed, its photo, the product a
-- dealer is offered next.
--
-- 'sample_again' opens a new round of the Samples column and 'new_product' of
-- Something new: the ticks before belong to the round before. Rows are added and
-- taken back, never changed.

create table public.dealer_step_marks (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id),
  account_id  uuid not null references public.accounts(id) on delete cascade,
  step_key    text not null check (step_key in (
                'visit_promised', 'quote_requested', 'quote_details', 'sample_requested', 'sample_delivered', 'sample_again',
                'display_agreed', 'display_installed',
                'order_no_extra', 'order_fulfilled', 'visit_sold', 'visit_no_new_staff', 'new_product',
                'display_checked', 'display_samples')),
  -- The product, by its name.
  note        text check (length(btrim(note)) > 0),
  photo_path  text,
  -- The display was not on the floor before this mark: taken back, it is not again.
  put_up      boolean not null default false,
  created_by  uuid references public.memberships(id) on delete set null default private.active_membership_id(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint photo_is_of_the_display check ((photo_path is not null) = (step_key = 'display_installed')),
  constraint note_is_the_product check ((note is not null) = (step_key = 'new_product'))
);
create index dealer_step_marks_account_idx on public.dealer_step_marks (account_id, created_at desc);
create index dealer_step_marks_org_idx on public.dealer_step_marks (org_id);

create or replace function private.step_mark_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.accounts a
                  where a.id = new.account_id and a.org_id = new.org_id and a.account_type = 'DEALER') then
    raise exception 'Only a dealer has these steps' using errcode = '23514';
  end if;
  new.put_up := false;
  if new.step_key = 'display_installed' then
    if new.photo_path not like new.org_id::text || '/' || new.account_id::text || '/%' then
      raise exception 'That photo is of another dealer' using errcode = '23514';
    end if;
    select not a.has_display_wall into new.put_up from public.accounts a where a.id = new.account_id for update;
    update public.accounts
       set has_display_wall = true, display_last_verified_at = now()
     where id = new.account_id;
  elsif new.step_key = 'display_checked' then
    update public.accounts set display_last_verified_at = now() where id = new.account_id and has_display_wall;
    if not found then
      raise exception 'There is no display wall there yet' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.step_mark_check() from public;

create or replace function private.step_mark_undone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.put_up and not exists (
       select 1 from public.dealer_step_marks m
        where m.account_id = old.account_id and m.step_key = 'display_installed') then
    update public.accounts
       set has_display_wall = false, display_last_verified_at = null
     where id = old.account_id;
  end if;
  return null;
end;
$$;
revoke all on function private.step_mark_undone() from public;

create trigger set_updated_at before update on public.dealer_step_marks
  for each row execute function private.set_updated_at();
-- By name: whose account it is comes before anything is touched.
create trigger a_only_on_my_accounts before insert on public.dealer_step_marks
  for each row execute function private.only_on_my_accounts('account_id');
create trigger step_mark_check before insert on public.dealer_step_marks
  for each row execute function private.step_mark_check();
create trigger step_mark_undone after delete on public.dealer_step_marks
  for each row execute function private.step_mark_undone();

-- ── Who reads and writes: whoever works the dealer ───────────────────────────

alter table public.dealer_step_marks enable row level security;

create policy dealer_step_marks_select on public.dealer_step_marks for select to authenticated using (
  org_id = (select private.jwt_org_id())
  and (select private.is_active_member())
  and ((select private.is_admin())
       or created_by in (select private.visible_membership_ids())
       or account_id in (select private.own_account_ids())));
create policy dealer_step_marks_insert on public.dealer_step_marks for insert to authenticated with check (
  org_id = (select private.jwt_org_id())
  and (select private.is_active_member())
  and created_by = (select private.active_membership_id()));
-- A tick is of the dealer, not of who made it: its rep takes back the office's too.
create policy dealer_step_marks_delete on public.dealer_step_marks for delete to authenticated using (
  org_id = (select private.jwt_org_id())
  and (select private.is_active_member())
  and ((select private.is_admin())
       or created_by = (select private.active_membership_id())
       or account_id in (select private.own_account_ids())));

revoke all on public.dealer_step_marks from anon, authenticated;
grant select, insert, delete on public.dealer_step_marks to authenticated;
grant all on public.dealer_step_marks to service_role;

-- ── The photo of the display: <org>/<dealer>/<file>.jpg ──────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dealer-photos', 'dealer-photos', false, 10485760, array['image/jpeg'])
on conflict (id) do nothing;

create or replace function private.dealer_photo_mine(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_dir text[] := storage.foldername(p_name);
begin
  return (select private.is_active_member())
     and v_dir[1] = (select private.jwt_org_id())::text
     and ((select private.is_admin()) or private.can_see_account(v_dir[2]::uuid));
exception when invalid_text_representation then
  return false;
end;
$$;
revoke all on function private.dealer_photo_mine(text) from public;
grant execute on function private.dealer_photo_mine(text) to authenticated;

create policy storage_dealer_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'dealer-photos' and private.dealer_photo_mine(name));
create policy storage_dealer_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'dealer-photos' and private.dealer_photo_mine(name));
