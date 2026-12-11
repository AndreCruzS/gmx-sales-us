-- Display Walls — A CHAT FOR EACH PROJECT (Alex Mattos and Gabriela, 10 Dec
-- 2026; settled with Andre on the 11th).
--
-- The people on a project talk all day, on WhatsApp. They want that talk in
-- the project, whatever step it is on. Comments stay what they are (the
-- pointed, formal remark); the chat is the casual flow, with its own store.
--
-- Every member of Display Walls reads and writes every project's chat, the
-- rule Comments have. A message is signed and clocked here, never by the
-- sender, and is neither edited nor deleted. It may call people (their
-- membership ids, kept beside the words) and carry reactions (six emoji).
-- What each person has read is kept per project, so the page can count what
-- is new and who was called.
--
-- Live: the messages table joins the realtime publication (row security
-- applies to what is sent), and "is typing" travels on a private broadcast
-- topic per project that only the module's members of that org may join.
--
-- Additive: two tables, six functions, two policies on realtime.messages.

create table public.wall_chat_messages (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations (id),
  wall_id    uuid not null references public.walls (id) on delete cascade,
  author_id  uuid not null references public.memberships (id),
  body       text not null check (length(btrim(body)) > 0 and length(body) <= 4000),
  -- The people called with @, by membership.
  mentions   uuid[] not null default '{}',
  -- {"👍": ["<membership id>", …]}; an emoji nobody holds has no key.
  reactions  jsonb not null default '{}'::jsonb check (jsonb_typeof(reactions) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index wall_chat_messages_wall_idx on public.wall_chat_messages (wall_id, created_at);

create trigger set_updated_at before update on public.wall_chat_messages
  for each row execute function private.set_updated_at();

alter table public.wall_chat_messages enable row level security;
-- Read by the members of the module; written only through the functions below.
create policy wall_chat_messages_select on public.wall_chat_messages
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));

create table public.wall_chat_reads (
  wall_id       uuid not null references public.walls (id) on delete cascade,
  membership_id uuid not null references public.memberships (id) on delete cascade,
  org_id        uuid not null references public.organizations (id),
  last_read_at  timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (wall_id, membership_id)
);

create trigger set_updated_at before update on public.wall_chat_reads
  for each row execute function private.set_updated_at();

alter table public.wall_chat_reads enable row level security;
-- One's own rows only.
create policy wall_chat_reads_select on public.wall_chat_reads
  for select to authenticated
  using (org_id = (select private.jwt_org_id())
         and membership_id = (select private.active_membership_id()));

-- ── The project, if it is one I may talk in ──────────────────────────────────

create or replace function private.wall_chat_wall(p_wall_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  select w.id into v_id from public.walls w
   where w.id = p_wall_id and w.org_id = private.jwt_org_id();
  if v_id is null then
    raise exception 'No such project' using errcode = '23514';
  end if;
  return v_id;
end;
$$;

-- ── Saying something ─────────────────────────────────────────────────────────

create or replace function public.wall_chat_send(p_wall_id uuid, p_body text, p_mentions uuid[] default '{}')
returns public.wall_chat_messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wall uuid := private.wall_chat_wall(p_wall_id);
  v_me   uuid := private.active_membership_id();
  v_body text := btrim(coalesce(p_body, ''));
  v_ids  uuid[];
  m      public.wall_chat_messages;
begin
  if v_body = '' then
    raise exception 'A message needs words' using errcode = '23514';
  end if;
  if length(v_body) > 4000 then
    raise exception 'A message has four thousand characters at most' using errcode = '23514';
  end if;
  -- Only people of the module, of this org, still active, and never oneself.
  select coalesce(array_agg(x.id order by x.id), '{}') into v_ids
    from (
      select distinct mb.id
        from unnest(coalesce(p_mentions, '{}')) as u (id)
        join public.memberships mb on mb.id = u.id
        join public.wall_members wm on wm.membership_id = mb.id
       where mb.org_id = private.jwt_org_id()
         and wm.org_id = private.jwt_org_id()
         and mb.status = 'active'
         and mb.id <> v_me
    ) x;
  insert into public.wall_chat_messages (org_id, wall_id, author_id, body, mentions, created_at)
  values (private.jwt_org_id(), v_wall, v_me, v_body, v_ids, clock_timestamp())
  returning * into m;
  -- Whoever writes has read what came before.
  insert into public.wall_chat_reads (wall_id, membership_id, org_id, last_read_at)
  values (v_wall, v_me, private.jwt_org_id(), clock_timestamp())
  on conflict (wall_id, membership_id) do update set last_read_at = excluded.last_read_at;
  return m;
end;
$$;

-- ── A reaction: pressed once it is mine, pressed again it is taken back ──────

create or replace function public.wall_chat_react(p_message_id uuid, p_emoji text)
returns public.wall_chat_messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me  text := private.active_membership_id()::text;
  m     public.wall_chat_messages;
  v_now jsonb;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  if p_emoji is null or p_emoji not in ('👍', '❤️', '😂', '😮', '🙏', '✅') then
    raise exception 'Not one of the reactions' using errcode = '23514';
  end if;
  -- Locked: two people reacting at the same moment both count.
  select * into m from public.wall_chat_messages
   where id = p_message_id and org_id = private.jwt_org_id()
     for update;
  if not found then
    raise exception 'No such message' using errcode = '23514';
  end if;
  v_now := coalesce(m.reactions -> p_emoji, '[]'::jsonb);
  if v_now ? v_me then
    v_now := v_now - v_me;
  else
    v_now := v_now || to_jsonb(v_me);
  end if;
  update public.wall_chat_messages
     set reactions = case when jsonb_array_length(v_now) = 0 then m.reactions - p_emoji
                          else jsonb_set(m.reactions, array[p_emoji], v_now) end
   where id = m.id
  returning * into m;
  return m;
end;
$$;

-- ── What I have read ─────────────────────────────────────────────────────────

-- Says where my reading stood BEFORE this call, so the panel can draw its
-- "New" line: what I had read, or, the first time, the day I joined the
-- module (an org admin with no place in it: the org).
create or replace function public.wall_chat_mark_read(p_wall_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wall   uuid := private.wall_chat_wall(p_wall_id);
  v_me     uuid := private.active_membership_id();
  v_before timestamptz;
begin
  select coalesce(r.last_read_at, wm.created_at, mb.created_at) into v_before
    from public.memberships mb
    left join public.wall_members wm on wm.membership_id = mb.id
    left join public.wall_chat_reads r on r.membership_id = mb.id and r.wall_id = v_wall
   where mb.id = v_me;
  insert into public.wall_chat_reads (wall_id, membership_id, org_id, last_read_at)
  values (v_wall, v_me, private.jwt_org_id(), clock_timestamp())
  on conflict (wall_id, membership_id) do update set last_read_at = excluded.last_read_at;
  return v_before;
end;
$$;

-- One row per project with something new for me, said by somebody else.
-- Somebody who never opened a project's chat starts from the day they joined
-- the module (an org admin with no place in it: the day they joined the org):
-- what was said before is not "unread" for them. Archived projects are left
-- out (their chat still opens).
create or replace function public.wall_chat_unread()
returns table (wall_id uuid, unread int, mentions int, code text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.wall_id,
         count(*)::int,
         (count(*) filter (where mb.id = any (m.mentions)))::int,
         -- what the notice of a mention calls the project
         min(w.code),
         (select a.name from public.accounts a where a.id = min(w.account_id::text)::uuid)
    from public.memberships mb
    left join public.wall_members wm on wm.membership_id = mb.id
    join public.wall_chat_messages m on m.org_id = mb.org_id and m.author_id <> mb.id
    join public.walls w on w.id = m.wall_id and w.archived_at is null
    left join public.wall_chat_reads r on r.wall_id = m.wall_id and r.membership_id = mb.id
   where mb.id = private.active_membership_id()
     and mb.org_id = private.jwt_org_id()
     and private.is_wall_member()
     and m.created_at > coalesce(r.last_read_at, wm.created_at, mb.created_at)
   group by m.wall_id;
$$;

-- Called only from the functions below, which run as their owner.
revoke all on function private.wall_chat_wall(uuid) from public, anon, authenticated;

revoke all on function
  public.wall_chat_send(uuid, text, uuid[]),
  public.wall_chat_react(uuid, text),
  public.wall_chat_mark_read(uuid),
  public.wall_chat_unread()
  from public, anon;
grant execute on function
  public.wall_chat_send(uuid, text, uuid[]),
  public.wall_chat_react(uuid, text),
  public.wall_chat_mark_read(uuid),
  public.wall_chat_unread()
  to authenticated;

-- ── Live ─────────────────────────────────────────────────────────────────────

-- New messages and changed reactions are sent to whoever may read them.
alter publication supabase_realtime add table public.wall_chat_messages;

-- "Is typing": a private broadcast topic per project, wall-chat:<wall id>.
-- Joined and heard (select) and written to (insert) only by the module's
-- members of the project's org; any other topic is untouched by these.
create or replace function private.wall_chat_topic_mine()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_wall_member()
     and exists (
       select 1 from public.walls w
        where w.id::text = split_part(realtime.topic(), ':', 2)
          and w.org_id = private.jwt_org_id());
$$;

revoke all on function private.wall_chat_topic_mine() from public, anon;
grant execute on function private.wall_chat_topic_mine() to authenticated;

create policy wall_chat_typing_read on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) like 'wall-chat:%'
    and (select private.wall_chat_topic_mine())
  );

create policy wall_chat_typing_write on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) like 'wall-chat:%'
    and (select private.wall_chat_topic_mine())
  );
