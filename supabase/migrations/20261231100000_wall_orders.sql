-- Display Walls — THE PRINT ORDERS OF A PROJECT (Andre with Gabriela Traya,
-- Marketing, 23 Dec 2026; the design approved on the 24th).
--
-- Step 6 kept one number and one day. A project is ordered as two (the metal
-- plaques, the black signs), sometimes more, and what came short or broken is
-- ordered again: DW-007 read "14319 & 14316". Now a project lists its ORDERS:
--
--   * Named by the project's code and their number in it: DW-007-1.
--   * An order holds PIECES of the sign checklist, and how many of each. Until
--     it is sent it follows the piece's own quantity; sent, it is frozen, and
--     what is in it is no longer changed or removed anywhere.
--   * Where it stands is read from its facts, never chosen: not sent; sent and
--     awaiting the quote; quoted, once the quote's number and the day it is
--     ready are said; arrived.
--   * Step 6 is completed with at least one order, every one of them quoted.
--   * THE PRICE is for whoever writes step 6 (its team, who is with it, the
--     module's admins). Outsiders are invited to projects: an order's row is
--     read by those alone, wall_detail hands everybody the order without its
--     price, and the history says that a price was said, never how much.
--
-- walls.print_order_no and print_expected_on are read by nothing from here on.
-- They are left as they were, with what they held turned into an order.

create table public.wall_orders (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations (id),
  wall_id    uuid not null references public.walls (id) on delete cascade,
  order_no   int  not null check (order_no between 1 and 999),
  kind       text not null check (kind in ('metal', 'black', 'other')),
  -- A word on what it is, when its kind does not say it ("The three that were missing").
  name       text check (name is null or char_length(btrim(name)) between 1 and 120),
  -- How many pieces, for an order that lists none of the checklist's.
  pieces     int  check (pieces is null or pieces between 1 and 9999),
  sent_on    date,
  quote_no   text check (quote_no is null or char_length(btrim(quote_no)) between 1 and 80),
  ready_on   date,
  price      numeric(10, 2) check (price is null or price >= 0),
  arrived_on date,
  created_by uuid references public.memberships (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (wall_id, order_no)
);
create index wall_orders_org on public.wall_orders (org_id);
create trigger set_updated_at before update on public.wall_orders
  for each row execute function private.set_updated_at();

create table public.wall_order_items (
  order_id uuid not null references public.wall_orders (id) on delete cascade,
  item_id  uuid not null references public.wall_signage_items (id) on delete cascade,
  -- Null while the order is not sent and takes the piece's whole quantity.
  quantity int check (quantity is null or quantity between 1 and 9999),
  org_id     uuid not null references public.organizations (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (order_id, item_id)
);
create trigger set_updated_at before update on public.wall_order_items
  for each row execute function private.set_updated_at();
create index wall_order_items_item on public.wall_order_items (item_id);

create or replace function private.wall_sees_price(p_org uuid, p_wall uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_wall_admin()
      or coalesce(private.on_wall_team(
           private.wall_step_team(p_org, private.wall_step_no(p_org, 'signage'))), false)
      or private.wall_with_step(p_wall, private.wall_step_no(p_org, 'signage'));
$$;
revoke all on function private.wall_sees_price(uuid, uuid) from public, anon;
grant execute on function private.wall_sees_price(uuid, uuid) to authenticated;

-- A row carries its price, so an order's row is read only by those who may see
-- it; the rest of the module reads the orders from wall_detail. Written only
-- through the functions below.
alter table public.wall_orders enable row level security;
create policy wall_orders_select on public.wall_orders
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member())
         and private.wall_sees_price(org_id, wall_id));
alter table public.wall_order_items enable row level security;
create policy wall_order_items_select on public.wall_order_items
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));
revoke all on public.wall_orders, public.wall_order_items from anon;
revoke insert, update, delete, truncate on public.wall_orders, public.wall_order_items from authenticated;

-- How many pieces an order is of: what it lists, else what was said.
create or replace function private.wall_order_pieces(o public.wall_orders)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sum(coalesce(x.quantity, i.quantity))::int
                     from public.wall_order_items x
                     join public.wall_signage_items i on i.id = x.item_id
                    where x.order_id = o.id), o.pieces);
$$;
revoke all on function private.wall_order_pieces(public.wall_orders) from public, anon, authenticated;

-- The project, open and locked for this write, and only for step 6's people.
create or replace function private.wall_orders_write(p_wall uuid)
returns public.walls
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
begin
  w := private.wall_open_for_write(p_wall);
  if not private.wall_can_write_key(w.org_id, 'signage') then
    raise exception 'The print orders are written by the people step 6 is with' using errcode = '42501';
  end if;
  return w;
end;
$$;
revoke all on function private.wall_orders_write(uuid) from public, anon, authenticated;

create or replace function private.wall_order_day(p_text text)
returns date
language plpgsql
immutable
set search_path = ''
as $$
begin
  if nullif(btrim(p_text), '') is null then
    return null;
  end if;
  if btrim(p_text) !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'That is not a day' using errcode = '23514';
  end if;
  return btrim(p_text)::date;
exception when datetime_field_overflow or invalid_datetime_format then
  raise exception 'That is not a day' using errcode = '23514';
end;
$$;
revoke all on function private.wall_order_day(text) from public, anon, authenticated;

-- ── The orders of a signed checklist ─────────────────────────────────────────
-- Every piece that is in no order goes to one of its kind: the one that was
-- not sent yet, when there is one, else a new one. Returns how many pieces went.
create or replace function public.wall_orders_make(p_wall_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  w       public.walls;
  o       public.wall_orders;
  v_kind  text;
  v_n     int;
  v_all   int := 0;
  v_made  jsonb := '[]'::jsonb;
begin
  w := private.wall_orders_write(p_wall_id);
  if w.signs_locked_at is null then
    raise exception 'The sign checklist is not signed yet: what is signed is what is ordered'
      using errcode = '55006';
  end if;
  foreach v_kind in array array['metal', 'black'] loop
    select count(*) into v_n from public.wall_signage_items i
     where i.wall_id = w.id and (i.plaque_species is not null) = (v_kind = 'metal')
       and not exists (select 1 from public.wall_order_items x where x.item_id = i.id);
    continue when v_n = 0;
    select * into o from public.wall_orders x
     where x.wall_id = w.id and x.kind = v_kind and x.sent_on is null
     order by x.order_no limit 1;
    if not found then
      insert into public.wall_orders (org_id, wall_id, order_no, kind, created_by)
      values (w.org_id, w.id,
              (select coalesce(max(x.order_no), 0) + 1 from public.wall_orders x where x.wall_id = w.id),
              v_kind, private.active_membership_id())
      returning * into o;
    end if;
    insert into public.wall_order_items (order_id, item_id, org_id)
    select o.id, i.id, w.org_id from public.wall_signage_items i
     where i.wall_id = w.id and (i.plaque_species is not null) = (v_kind = 'metal')
       and not exists (select 1 from public.wall_order_items x where x.item_id = i.id);
    v_all := v_all + v_n;
    v_made := v_made || jsonb_build_object('order', w.code || '-' || o.order_no, 'kind', v_kind,
                                           'pieces', private.wall_order_pieces(o));
  end loop;
  if v_all = 0 then
    raise exception 'Every piece of the checklist is in an order already' using errcode = '23514';
  end if;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'signage'), 'orders_made',
    jsonb_build_object('orders', v_made));
  return v_all;
end;
$$;

-- ── An order is written ──────────────────────────────────────────────────────
create or replace function public.wall_order_save(p_wall_id uuid, p_order_id uuid, p_patch jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w        public.walls;
  o        public.wall_orders;
  n        public.wall_orders;
  v_step   int;
  v_fields jsonb := '{}'::jsonb;
  v_txt    text;
  v_was    int;
  v_items  boolean := false;
  k        text;
begin
  w := private.wall_orders_write(p_wall_id);
  v_step := private.wall_step_no(w.org_id, 'signage');
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('kind', 'name', 'pieces', 'sent_on', 'quote_no', 'ready_on', 'price', 'items') then
      raise exception 'Unknown field: %', k using errcode = '23514';
    end if;
  end loop;
  if p_order_id is not null then
    select * into o from public.wall_orders where id = p_order_id and wall_id = w.id for update;
    if not found then
      raise exception 'That order is not on this project' using errcode = '23514';
    end if;
  end if;
  n := o;

  if p_patch ? 'kind' then
    n.kind := p_patch ->> 'kind';
  end if;
  if n.kind is null or n.kind not in ('metal', 'black', 'other') then
    raise exception 'Say what kind of order it is' using errcode = '23514';
  end if;
  if p_patch ? 'name' then
    n.name := nullif(btrim(p_patch ->> 'name'), '');
    if char_length(n.name) > 120 then
      raise exception 'That name is too long' using errcode = '23514';
    end if;
  end if;
  if p_patch ? 'pieces' then
    v_txt := nullif(btrim(p_patch ->> 'pieces'), '');
    if v_txt is not null and v_txt !~ '^[1-9][0-9]{0,3}$' then
      raise exception 'A quantity is a whole number from 1 to 9999' using errcode = '23514';
    end if;
    n.pieces := v_txt::int;
  end if;
  if p_patch ? 'quote_no' then
    n.quote_no := nullif(btrim(p_patch ->> 'quote_no'), '');
    if char_length(n.quote_no) > 80 then
      raise exception 'That is too long for a quote number' using errcode = '23514';
    end if;
  end if;
  if p_patch ? 'sent_on' then
    n.sent_on := private.wall_order_day(p_patch ->> 'sent_on');
  end if;
  if p_patch ? 'ready_on' then
    n.ready_on := private.wall_order_day(p_patch ->> 'ready_on');
  end if;
  if p_patch ? 'price' then
    v_txt := nullif(btrim(p_patch ->> 'price'), '');
    if v_txt is not null and v_txt !~ '^[0-9]{1,8}([.][0-9]{1,2})?$' then
      raise exception 'A price is an amount in dollars, like 145.52' using errcode = '23514';
    end if;
    n.price := v_txt::numeric;
  end if;

  if n.sent_on is null and (n.quote_no is not null or n.ready_on is not null or n.price is not null
                            or n.arrived_on is not null) then
    raise exception 'It has a quote: say the day it was sent' using errcode = '23514';
  end if;
  if n.ready_on < n.sent_on then
    raise exception 'It cannot be ready before the day it was sent' using errcode = '23514';
  end if;
  -- Once step 6 is completed a quote is corrected, never emptied: emptying it
  -- would be the way round the rule that every order is quoted first.
  if ((n.quote_no is null and o.quote_no is not null) or (n.ready_on is null and o.ready_on is not null))
     and exists (select 1 from public.wall_steps s
                  where s.wall_id = w.id and s.step_no = v_step and s.status = 'completed') then
    raise exception 'Step 6 is completed: its quotes are corrected, not emptied' using errcode = '23514';
  end if;

  if p_order_id is null then
    insert into public.wall_orders
      (org_id, wall_id, order_no, kind, name, pieces, sent_on, quote_no, ready_on, price, created_by)
    values (w.org_id, w.id,
            (select coalesce(max(x.order_no), 0) + 1 from public.wall_orders x where x.wall_id = w.id),
            n.kind, n.name, n.pieces, n.sent_on, n.quote_no, n.ready_on, n.price,
            private.active_membership_id())
    returning * into n;
  else
    v_was := private.wall_order_pieces(o);
    update public.wall_orders
       set kind = n.kind, name = n.name, pieces = n.pieces, sent_on = n.sent_on,
           quote_no = n.quote_no, ready_on = n.ready_on, price = n.price
     where id = o.id;
  end if;

  if p_patch ? 'items' then
    if o.sent_on is not null then
      raise exception 'What was sent does not change. Say it was not sent first, or make a new order.'
        using errcode = '55006';
    end if;
    if jsonb_typeof(p_patch -> 'items') <> 'array' then
      raise exception 'The pieces are a list' using errcode = '23514';
    end if;
    if exists (select 1 from jsonb_array_elements(p_patch -> 'items') e
                where jsonb_typeof(e) <> 'object'
                   or coalesce(e ->> 'quantity', '1') !~ '^[1-9][0-9]{0,3}$'
                   or not exists (select 1 from public.wall_signage_items i
                                   where i.wall_id = w.id and i.id::text = e ->> 'id')) then
      raise exception 'A piece of that list is not on this project, or its quantity is not a whole number from 1'
        using errcode = '23514';
    end if;
    v_items := exists (
      (select x.item_id, coalesce(x.quantity, i.quantity) from public.wall_order_items x
         join public.wall_signage_items i on i.id = x.item_id where x.order_id = n.id)
      except
      (select i.id, coalesce((e ->> 'quantity')::int, i.quantity)
         from jsonb_array_elements(p_patch -> 'items') e
         join public.wall_signage_items i on i.id::text = e ->> 'id'))
      or (select count(*) from public.wall_order_items x where x.order_id = n.id)
         <> (select count(distinct e ->> 'id') from jsonb_array_elements(p_patch -> 'items') e);
    delete from public.wall_order_items where order_id = n.id;
    insert into public.wall_order_items (order_id, item_id, org_id, quantity)
    select distinct on (i.id) n.id, i.id, w.org_id, nullif((e ->> 'quantity')::int, i.quantity)
      from jsonb_array_elements(p_patch -> 'items') e
      join public.wall_signage_items i on i.id::text = e ->> 'id'
     order by i.id;
  end if;

  -- Sent now: what it holds is frozen, and a piece that had not come, or came
  -- broken, is being made again.
  if o.sent_on is null and n.sent_on is not null then
    update public.wall_order_items x set quantity = coalesce(x.quantity, i.quantity)
      from public.wall_signage_items i where i.id = x.item_id and x.order_id = n.id;
    update public.wall_signage_items i set arrival = 'in_production'
      from public.wall_order_items x
     where x.order_id = n.id and x.item_id = i.id and i.arrival in ('not_arrived', 'arrived_with_error');
  end if;

  if p_order_id is null then
    perform private.wall_log(w.id, v_step, 'order_added', jsonb_build_object(
      'order', w.code || '-' || n.order_no, 'kind', n.kind, 'name', n.name,
      'pieces', private.wall_order_pieces(n), 'sent_on', n.sent_on));
    return n.id;
  end if;
  foreach k in array array['kind', 'name', 'sent_on', 'quote_no', 'ready_on'] loop
    if (to_jsonb(o) -> k) is distinct from (to_jsonb(n) -> k) then
      v_fields := v_fields || jsonb_build_object(
        k, jsonb_build_object('from', to_jsonb(o) -> k, 'to', to_jsonb(n) -> k));
    end if;
  end loop;
  if v_items or n.pieces is distinct from o.pieces then
    v_fields := v_fields || jsonb_build_object(
      'pieces', jsonb_build_object('from', v_was, 'to', private.wall_order_pieces(n)));
  end if;
  -- That a price was said, never how much: everybody in the module reads the history.
  if n.price is distinct from o.price then
    v_fields := v_fields || jsonb_build_object('price', jsonb_build_object('said', n.price is not null));
  end if;
  if v_fields <> '{}'::jsonb then
    perform private.wall_log(w.id, v_step, 'order_changed', jsonb_build_object(
      'order', w.code || '-' || o.order_no, 'kind', o.kind, 'fields', v_fields));
  end if;
  return n.id;
end;
$$;

-- ── It arrived, or it did not after all ──────────────────────────────────────
create or replace function public.wall_order_arrived(p_order_id uuid, p_on date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
  o public.wall_orders;
  v_n int;
begin
  select * into o from public.wall_orders where id = p_order_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Order not found' using errcode = '42501';
  end if;
  w := private.wall_orders_write(o.wall_id);
  select * into o from public.wall_orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = '42501';
  end if;
  if o.sent_on is null then
    raise exception 'It was not sent to the printer yet' using errcode = '23514';
  end if;
  if p_on < o.sent_on then
    raise exception 'It cannot arrive before the day it was sent' using errcode = '23514';
  end if;
  if o.arrived_on is not distinct from p_on then
    return;
  end if;
  update public.wall_orders set arrived_on = p_on where id = o.id;
  -- A piece marked with an error, or already shipped, keeps what it says.
  if p_on is not null then
    update public.wall_signage_items i set arrival = 'arrived'
      from public.wall_order_items x
     where x.order_id = o.id and x.item_id = i.id and i.arrival in ('in_production', 'not_arrived');
  else
    update public.wall_signage_items i set arrival = 'in_production'
      from public.wall_order_items x
     where x.order_id = o.id and x.item_id = i.id and i.arrival = 'arrived';
  end if;
  get diagnostics v_n = row_count;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'signage'), 'order_arrived',
    jsonb_build_object('order', w.code || '-' || o.order_no, 'kind', o.kind, 'on', p_on, 'marked', v_n));
end;
$$;

-- ── An order that was never sent is removed ──────────────────────────────────
create or replace function public.wall_order_remove(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
  o public.wall_orders;
begin
  select * into o from public.wall_orders where id = p_order_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'Order not found' using errcode = '42501';
  end if;
  w := private.wall_orders_write(o.wall_id);
  select * into o from public.wall_orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = '42501';
  end if;
  if o.sent_on is not null then
    raise exception 'It was sent to the printer. Say it was not sent first.' using errcode = '55006';
  end if;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'signage'), 'order_removed',
    jsonb_build_object('order', w.code || '-' || o.order_no, 'kind', o.kind,
                       'pieces', private.wall_order_pieces(o)));
  delete from public.wall_orders where id = o.id;
end;
$$;

revoke all on function public.wall_orders_make(uuid), public.wall_order_save(uuid, uuid, jsonb),
  public.wall_order_arrived(uuid, date), public.wall_order_remove(uuid) from public, anon;
grant execute on function public.wall_orders_make(uuid), public.wall_order_save(uuid, uuid, jsonb),
  public.wall_order_arrived(uuid, date), public.wall_order_remove(uuid) to authenticated;

-- ── What was ordered is what was ordered ─────────────────────────────────────
-- A checklist opened again after an order went out: a piece of that order is
-- not changed into another, nor removed. (The project itself going takes all.)
create or replace function private.wall_ordered_piece_stays()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order text;
begin
  if tg_op = 'UPDATE'
     and (old.type_id, old.width_in, old.height_in, old.content, old.quantity, old.plaque_species,
          old.plaque_profile, old.plaque_coating, old.plaque_texture)
         is not distinct from
         (new.type_id, new.width_in, new.height_in, new.content, new.quantity, new.plaque_species,
          new.plaque_profile, new.plaque_coating, new.plaque_texture) then
    return new;
  end if;
  select w.code || '-' || o.order_no into v_order
    from public.wall_order_items x
    join public.wall_orders o on o.id = x.order_id and o.sent_on is not null
    join public.walls w on w.id = o.wall_id
   where x.item_id = old.id
   order by o.order_no limit 1;
  if v_order is not null then
    raise exception 'This piece was sent to the printer in order %. Add a new piece instead.', v_order
      using errcode = '55006';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function private.wall_ordered_piece_stays() from public, anon, authenticated;
create trigger wall_ordered_piece_stays before update or delete on public.wall_signage_items
  for each row execute function private.wall_ordered_piece_stays();

-- ── What the two fields held becomes an order ────────────────────────────────
insert into public.wall_orders (org_id, wall_id, order_no, kind, sent_on, quote_no, ready_on)
select w.org_id, w.id, 1, 'other',
       least(coalesce((select (min(e.created_at) at time zone 'America/New_York')::date from public.wall_events e
                        where e.wall_id = w.id and e.kind = 'print_order_set'),
                      (now() at time zone 'America/New_York')::date), w.print_expected_on),
       nullif(btrim(w.print_order_no), ''), w.print_expected_on
  from public.walls w
 where nullif(btrim(w.print_order_no), '') is not null or w.print_expected_on is not null;

drop function public.wall_print_order_set(uuid, jsonb);
comment on column public.walls.print_order_no is 'Read by nothing any more: see wall_orders.quote_no';
comment on column public.walls.print_expected_on is 'Read by nothing any more: see wall_orders.ready_on';

-- ── A step is closed: step 6 with every order quoted ─────────────────────────
CREATE OR REPLACE FUNCTION public.wall_step_action(p_wall_id uuid, p_step_no integer, p_action text, p_reason text DEFAULT NULL::text, p_key text DEFAULT NULL::text)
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
  v_waits  text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform private.wall_step_meant(p_wall_id, p_step_no, p_key);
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
    -- Step 6 hands Production a project it can ask the printer about: every
    -- order quoted, by the quote's number and the day it is ready.
    if p_step_no is not distinct from private.wall_step_no(w.org_id, 'signage') then
      if not exists (select 1 from public.wall_orders o where o.wall_id = w.id) then
        raise exception 'Say the print orders first: none is listed yet' using errcode = '23514';
      end if;
      select string_agg(w.code || '-' || o.order_no, ', ' order by o.order_no) into v_waits
        from public.wall_orders o
       where o.wall_id = w.id and (o.quote_no is null or o.ready_on is null);
      if v_waits is not null then
        raise exception 'Not quoted yet: %', v_waits using errcode = '23514';
      end if;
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

-- ── What the page is handed ──────────────────────────────────────────────────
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
      'signs_locked_at', w.signs_locked_at, 'signs_locked_by', w.signs_locked_by,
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
               'due_date', s.due_date,
               'notes', s.notes, 'notes_by', s.notes_by, 'notes_at', s.notes_at)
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
               'created_by', f.created_by, 'created_at', f.created_at,
               'approved_at', f.approved_at, 'approved_by', f.approved_by,
               'approved_name', f.approved_name,
               'folder_id', (select d.folder_id from public.wall_documents d where d.id = f.doc_id))
             order by f.created_at, f.id)
      from public.wall_files f where f.wall_id = w.id), '[]'::jsonb),
    -- The folders of every drawer; the page puts the tree together.
    'folders', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', fo.id, 'kind', fo.kind, 'parent_id', fo.parent_id, 'name', fo.name,
               'created_by', fo.created_by, 'created_at', fo.created_at)
             order by fo.created_at, fo.id)
      from public.wall_folders fo where fo.wall_id = w.id), '[]'::jsonb),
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
               'plaque_species', i.plaque_species, 'plaque_profile', i.plaque_profile,
               'plaque_coating', i.plaque_coating, 'plaque_texture', i.plaque_texture,
               'said', i.said, 'needs_check', i.needs_check, 'source', i.source,
               'art_file_id', i.art_file_id,
               'created_by', i.created_by, 'created_at', i.created_at)
             order by i.position, i.created_at)
      from public.wall_signage_items i
      left join public.wall_signage_types ty on ty.id = i.type_id
      where i.wall_id = w.id), '[]'::jsonb),
    -- Step 6's print orders. The price only for whoever writes the step.
    'sees_price', private.wall_sees_price(w.org_id, w.id),
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', o.id, 'order_no', o.order_no, 'kind', o.kind, 'name', o.name,
               'pieces', o.pieces, 'sent_on', o.sent_on, 'quote_no', o.quote_no,
               'ready_on', o.ready_on, 'arrived_on', o.arrived_on,
               'price', case when private.wall_sees_price(w.org_id, w.id) then o.price end,
               'items', coalesce((
                 select jsonb_agg(jsonb_build_object('id', x.item_id,
                                                     'quantity', coalesce(x.quantity, i.quantity))
                                  order by i.position, i.created_at)
                   from public.wall_order_items x
                   join public.wall_signage_items i on i.id = x.item_id
                  where x.order_id = o.id), '[]'::jsonb),
               'created_by', o.created_by, 'created_at', o.created_at)
             order by o.order_no)
      from public.wall_orders o where o.wall_id = w.id), '[]'::jsonb))
  into v
  from public.walls w
  join public.accounts a on a.id = w.account_id
  left join public.accounts p on p.id = a.parent_account_id
  left join public.territories t on t.id = a.territory_id
  where w.id = p_wall_id and w.org_id = private.jwt_org_id();
  return v;
end;
$function$;
