-- Display Walls — WHO HAS SEEN THE CHAT (Andre, 11 Dec 2026).
--
-- The chat already keeps how far each person has read a project's chat, for
-- their own counts. The people of the module may now be told how far the
-- OTHERS have read, so a message can say "Seen by Kelcy". Nothing new is
-- stored: one function that reads what is there, for the module's members of
-- the project's org, never one's own line.

create or replace function public.wall_chat_seen(p_wall_id uuid)
returns table (membership_id uuid, last_read_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.membership_id, r.last_read_at
    from public.wall_chat_reads r
   where r.wall_id = private.wall_chat_wall(p_wall_id)
     and r.org_id = private.jwt_org_id()
     and r.membership_id <> private.active_membership_id();
$$;

revoke all on function public.wall_chat_seen(uuid) from public, anon;
grant execute on function public.wall_chat_seen(uuid) to authenticated;
