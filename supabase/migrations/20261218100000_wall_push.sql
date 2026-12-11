-- Display Walls — A NOTIFICATION ON THE DEVICE when somebody calls me in a
-- chat (Andre, 11 Dec 2026: "apenas uma notificação push para quem for
-- mencionado"; the second delivery of the chat).
--
-- The notice inside the app only reaches somebody with Maximo open. A person
-- may now turn notifications on for a device (a browser, a phone with the app
-- on its home screen): the browser hands us an address to push to, kept here.
-- When a message calls them, the server pushes to every device they turned on.
--
-- A device's address is the person's own: read by them alone, written only
-- through the functions below. The server (its own key) reads the addresses
-- of the people called and stamps the message once pushed, so a message is
-- never pushed twice.
--
-- Additive: one table, one column, two functions.

create table public.wall_push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  membership_id uuid not null references public.memberships (id) on delete cascade,
  -- The push service's address for this device. One device, one row.
  endpoint      text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 2000),
  p256dh        text not null check (length(p256dh) between 20 and 200),
  auth          text not null check (length(auth) between 8 and 100),
  user_agent    text check (user_agent is null or length(user_agent) <= 400),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index wall_push_subscriptions_member_idx on public.wall_push_subscriptions (membership_id);

create trigger set_updated_at before update on public.wall_push_subscriptions
  for each row execute function private.set_updated_at();

alter table public.wall_push_subscriptions enable row level security;
-- One's own devices only.
create policy wall_push_subscriptions_select on public.wall_push_subscriptions
  for select to authenticated
  using (org_id = (select private.jwt_org_id())
         and membership_id = (select private.active_membership_id()));

-- Pushed once: stamped by the server when it has told the people called.
alter table public.wall_chat_messages add column pushed_at timestamptz;

-- This device takes my notifications. The same device signed in as somebody
-- else becomes theirs: a device has one address.
create or replace function public.wall_push_subscribe(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 2000
     or p_p256dh is null or length(p_p256dh) not between 20 and 200
     or p_auth is null or length(p_auth) not between 8 and 100 then
    raise exception 'That is not a device we can notify' using errcode = '23514';
  end if;
  insert into public.wall_push_subscriptions (org_id, membership_id, endpoint, p256dh, auth, user_agent)
  values (private.jwt_org_id(), private.active_membership_id(), p_endpoint, p_p256dh, p_auth,
          left(p_user_agent, 400))
  on conflict (endpoint) do update
    set org_id = excluded.org_id, membership_id = excluded.membership_id,
        p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent;
end;
$$;

-- This device stops taking my notifications. Somebody else's device is not mine to stop.
create or replace function public.wall_push_unsubscribe(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.wall_push_subscriptions
   where endpoint = p_endpoint
     and membership_id = private.active_membership_id()
     and org_id = private.jwt_org_id();
$$;

revoke all on function
  public.wall_push_subscribe(text, text, text, text),
  public.wall_push_unsubscribe(text)
  from public, anon;
grant execute on function
  public.wall_push_subscribe(text, text, text, text),
  public.wall_push_unsubscribe(text)
  to authenticated;
