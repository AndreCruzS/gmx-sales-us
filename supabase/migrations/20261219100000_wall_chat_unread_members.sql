-- Display Walls — THE CHAT COUNTS ARE FOR THE PEOPLE OF THE MODULE (Andre, 11
-- Dec 2026: the chat must not bother whoever is not meant to follow it — the
-- org's admins who only oversee, the sales reps).
--
-- An org admin reads everything in Display Walls without being one of its
-- people. They could never be called in a chat (only the module's people
-- can), so no notice and no notification ever reached them; but the counts
-- of new messages did, on every project of the list. They no longer do:
-- "new for me" is now counted only for somebody with a place in the module.
-- Such an admin still opens and reads any chat.
--
-- One function replaced; nothing stored changes.

create or replace function public.wall_chat_unread()
returns table (wall_id uuid, unread int, mentions int, code text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.wall_id,
         count(*)::int,
         (count(*) filter (where wm.membership_id = any (m.mentions)))::int,
         -- what the notice of a mention calls the project
         min(w.code),
         (select a.name from public.accounts a where a.id = min(w.account_id::text)::uuid)
    from public.wall_members wm
    join public.wall_chat_messages m on m.org_id = wm.org_id and m.author_id <> wm.membership_id
    join public.walls w on w.id = m.wall_id and w.archived_at is null
    left join public.wall_chat_reads r on r.wall_id = m.wall_id and r.membership_id = wm.membership_id
   where wm.membership_id = private.active_membership_id()
     and wm.org_id = private.jwt_org_id()
     and m.created_at > coalesce(r.last_read_at, wm.created_at)
   group by m.wall_id;
$$;

revoke all on function public.wall_chat_unread() from public, anon;
grant execute on function public.wall_chat_unread() to authenticated;
