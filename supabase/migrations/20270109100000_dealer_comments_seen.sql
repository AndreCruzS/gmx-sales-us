-- Who has read what was written about a dealer
--
-- Andre, 2026-12-31: a rep's comment reached nobody unless the office happened
-- to open that dealer. The closed line of a dealer now says its last comment, and
-- marks it new for each person until they open the dealer: one admin reading it
-- does not clear it for another.
--
-- One row a person and dealer, with the moment of the newest comment they saw.

create table public.dealer_comment_reads (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id),
  membership_id uuid not null references public.memberships(id) on delete cascade,
  account_id    uuid not null references public.accounts(id) on delete cascade,
  seen_at       timestamptz not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (membership_id, account_id)
);
create index dealer_comment_reads_account_idx on public.dealer_comment_reads (account_id);

create trigger set_updated_at before update on public.dealer_comment_reads
  for each row execute function private.set_updated_at();

-- One's own rows are read; they are written only by the function below.
alter table public.dealer_comment_reads enable row level security;
create policy dealer_comment_reads_select on public.dealer_comment_reads
  for select to authenticated
  using (
    org_id = (select private.jwt_org_id())
    and (select private.is_active_member())
    and membership_id = (select private.active_membership_id())
  );
revoke all on public.dealer_comment_reads from anon, authenticated;
grant select on public.dealer_comment_reads to authenticated;
grant all on public.dealer_comment_reads to service_role;

-- The last comment on each dealer the caller may see, how many there are, and how
-- many of the others' the caller has not read. What was written before there was a
-- mark counts as read. The writer's name comes from here because a rep cannot
-- read every colleague's membership.
create or replace function public.dealer_comments()
returns table (
  account_id uuid,
  id         uuid,
  body       text,
  created_at timestamptz,
  by_name    text,
  mine       boolean,
  total      integer,
  unread     integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as materialized (
    select private.active_membership_id() as id
  ), notes as (
    select n.account_id, n.id, n.body, n.created_at, n.author_id,
           row_number() over (partition by n.account_id order by n.created_at desc, n.id) as nth,
           count(*) over (partition by n.account_id) as total,
           count(*) filter (
             where n.author_id is distinct from me.id
               and n.created_at > coalesce(r.seen_at, timestamptz '2026-12-31 00:00:00+00')
           ) over (partition by n.account_id) as unread
      from public.account_notes n
      cross join me
      join public.accounts a on a.id = n.account_id and a.account_type = 'DEALER'
      left join public.dealer_comment_reads r on r.account_id = n.account_id and r.membership_id = me.id
     where me.id is not null
       and n.org_id = private.jwt_org_id()
       and n.account_id in (select private.visible_account_ids())
  )
  select n.account_id, n.id, left(n.body, 240), n.created_at, u.full_name,
         coalesce(n.author_id = (select me.id from me), false), n.total::integer, n.unread::integer
    from notes n
    left join public.memberships m on m.id = n.author_id
    left join public.users u on u.id = m.user_id
   where n.nth = 1;
$$;
revoke all on function public.dealer_comments() from public, anon;
grant execute on function public.dealer_comments() to authenticated;

-- The caller read the comments of a dealer, up to this one.
create or replace function public.dealer_comments_seen(p_note_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.active_membership_id();
  v    record;
begin
  select n.org_id, n.account_id, n.created_at into v
    from public.account_notes n
   where n.id = p_note_id
     and n.org_id = private.jwt_org_id()
     and n.account_id in (select private.visible_account_ids());
  if v_me is null or not found then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.dealer_comment_reads as r (org_id, membership_id, account_id, seen_at)
  values (v.org_id, v_me, v.account_id, v.created_at)
  on conflict (membership_id, account_id) do update
    set seen_at = excluded.seen_at
    where r.seen_at < excluded.seen_at;
end;
$$;
revoke all on function public.dealer_comments_seen(uuid) from public, anon;
grant execute on function public.dealer_comments_seen(uuid) to authenticated;
