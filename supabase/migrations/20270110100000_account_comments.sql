-- Who wrote each comment, for whoever may read it
--
-- A rep cannot read every colleague's membership, so a comment the office wrote
-- on their dealer came with no name (found in production, 2026-12-31). The notes
-- of one account with their writer, for the same readers as the notes themselves
-- (account_notes_select).

create or replace function public.account_comments(p_account_id uuid)
returns table (
  id          uuid,
  body        text,
  created_at  timestamptz,
  created_via text,
  by_name     text,
  mine        boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.body, n.created_at, n.created_via, u.full_name,
         coalesce(n.author_id = private.active_membership_id(), false)
    from public.account_notes n
    left join public.memberships m on m.id = n.author_id
    left join public.users u on u.id = m.user_id
   where n.account_id = p_account_id
     and n.org_id = private.jwt_org_id()
     and (select private.is_active_member())
     and n.account_id in (select private.visible_account_ids());
$$;
revoke all on function public.account_comments(uuid) from public, anon;
grant execute on function public.account_comments(uuid) to authenticated;
