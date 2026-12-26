-- Display Walls — THE PRINTER'S QUOTE, kept where only step 6 sees it (Andre,
-- 26 Dec 2026).
--
-- A quote shows its price, and the Print order drawer is read by everybody in
-- the project, outsiders too. So the PDF has a bucket and a table of its own,
-- read by those alone who may see a price (private.wall_sees_price). One paper
-- may cover two orders: the orders point at it.
--
-- wall_detail is not touched and the history does not speak of the PDF: who may
-- not see it cannot tell that there is one.

create table public.wall_quotes (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id),
  wall_id      uuid not null references public.walls (id) on delete cascade,
  storage_path text not null unique,
  file_name    text not null check (char_length(btrim(file_name)) between 1 and 200),
  created_by   uuid references public.memberships (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index wall_quotes_wall on public.wall_quotes (wall_id);
create index wall_quotes_org on public.wall_quotes (org_id);
create trigger set_updated_at before update on public.wall_quotes
  for each row execute function private.set_updated_at();

alter table public.wall_quotes enable row level security;
create policy wall_quotes_select on public.wall_quotes
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member())
         and private.wall_sees_price(org_id, wall_id));
revoke all on public.wall_quotes from anon;
revoke insert, update, delete, truncate on public.wall_quotes from authenticated;

alter table public.wall_orders
  add column quote_id uuid references public.wall_quotes (id) on delete set null;
create index wall_orders_quote on public.wall_orders (quote_id) where quote_id is not null;

-- An order emptied of what its quote said is awaiting one again, and lets go of the PDF.
create or replace function private.wall_order_quote_let_go()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.quote_id := null;
  return new;
end;
$$;
revoke all on function private.wall_order_quote_let_go() from public, anon, authenticated;
create trigger wall_order_quote_let_go before update on public.wall_orders
  for each row
  when (new.quote_id is not null and new.quote_no is null and new.ready_on is null and new.price is null)
  execute function private.wall_order_quote_let_go();

-- ── The bucket ───────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wall-quotes', 'wall-quotes', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

-- "<org>/<wall>/<uuid>.pdf", of the caller's organisation and of a project whose
-- prices they see. A name of any other shape is nobody's.
create or replace function private.wall_quote_mine(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]pdf$'
     and split_part(p_name, '/', 1) = private.jwt_org_id()::text
    then private.is_wall_member()
     and private.wall_sees_price(split_part(p_name, '/', 1)::uuid, split_part(p_name, '/', 2)::uuid)
    else false end;
$$;
create or replace function private.wall_quote_in_use(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.wall_quotes q where q.storage_path = p_name);
$$;
revoke all on function private.wall_quote_mine(text), private.wall_quote_in_use(text) from public, anon;
grant execute on function private.wall_quote_mine(text), private.wall_quote_in_use(text) to authenticated;

create policy storage_wall_quotes_select on storage.objects
  for select to authenticated
  using (bucket_id = 'wall-quotes' and private.wall_quote_mine(name));
create policy storage_wall_quotes_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'wall-quotes' and private.wall_quote_mine(name));
-- Only a PDF that was never saved, or whose project is gone.
create policy storage_wall_quotes_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'wall-quotes' and private.wall_quote_mine(name) and not private.wall_quote_in_use(name));

-- ── The paper and the orders it covers, in one go ────────────────────────────
-- p_orders: [{"id": …, "price": "74.00"}]. Each order is written by
-- wall_order_save: the same rules, the same lines in the history.
create or replace function public.wall_quote_save(
  p_wall_id uuid, p_path text, p_file_name text, p_quote_no text, p_ready_on text, p_orders jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w    public.walls;
  v_id uuid;
  e    jsonb;
begin
  w := private.wall_orders_write(p_wall_id);
  if not coalesce(private.wall_quote_mine(p_path), false) or split_part(p_path, '/', 2) <> w.id::text
     or not exists (select 1 from storage.objects x where x.bucket_id = 'wall-quotes' and x.name = p_path) then
    raise exception 'That PDF is not on this project' using errcode = '23514';
  end if;
  if private.wall_quote_in_use(p_path) then
    raise exception 'That PDF was saved already' using errcode = '23514';
  end if;
  if nullif(btrim(p_quote_no), '') is null then
    raise exception 'Say the quote''s number' using errcode = '23514';
  end if;
  if p_orders is null or jsonb_typeof(p_orders) <> 'array' or jsonb_array_length(p_orders) = 0 then
    raise exception 'Say which order the quote is for' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_array_elements(p_orders) x
              where jsonb_typeof(x) <> 'object'
                 or not exists (select 1 from public.wall_orders o where o.wall_id = w.id and o.id::text = x ->> 'id'))
     or (select count(distinct x ->> 'id') from jsonb_array_elements(p_orders) x) <> jsonb_array_length(p_orders) then
    raise exception 'An order of that list is not on this project' using errcode = '23514';
  end if;

  insert into public.wall_quotes (org_id, wall_id, storage_path, file_name, created_by)
  values (w.org_id, w.id, p_path, left(coalesce(nullif(btrim(p_file_name), ''), 'quote.pdf'), 200),
          private.active_membership_id())
  returning id into v_id;
  for e in select x from jsonb_array_elements(p_orders) x loop
    perform public.wall_order_save(w.id, (e ->> 'id')::uuid,
      jsonb_build_object('quote_no', p_quote_no, 'ready_on', p_ready_on, 'price', e ->> 'price'));
    update public.wall_orders set quote_id = v_id where id = (e ->> 'id')::uuid;
  end loop;
  return v_id;
end;
$$;
revoke all on function public.wall_quote_save(uuid, text, text, text, text, jsonb) from public, anon;
grant execute on function public.wall_quote_save(uuid, text, text, text, text, jsonb) to authenticated;
